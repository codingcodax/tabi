# Release

Signed APKs ship from GitHub Actions. Push a `vX.Y.Z` tag and
`.github/workflows/release.yml` verifies the repo, prebuilds Android, signs
with the release keystore, and attaches `tabi-vX.Y.Z.apk` to a GitHub Release.
No Play Store, no local Android toolchain. Android only for v1; see the iOS
checklist below.

## Version numbers

`app.json` owns both numbers: `expo.version` becomes the Android
`versionName` and `expo.android.versionCode` becomes the `versionCode`.
`versionCode` is derived from the version —
`major * 10000 + minor * 100 + patch` — so `0.1.0` is `100`, every later
release gets a strictly higher code, and consecutive releases can never share
one. Bounds: `major <= 210000`, `minor` and `patch` `<= 99`, and the derived
code must stay `<= 2100000000` (and `>= 1`, so `0.0.0` is not releasable).
`package.json` mirrors `expo.version`.

`bun run release:check vX.Y.Z` fails when:

- the tag is not `vMAJOR.MINOR.PATCH`;
- tag, `app.json` version, and `package.json` version disagree;
- `versionCode` is not the code derived from the version;
- `CHANGELOG.md` has no non-empty `## [X.Y.Z]` section for the tag.

## Cut a release

```bash
bun run release:bump patch        # or minor / major; writes app.json + package.json + a CHANGELOG.md stub
# fill in the new ## [X.Y.Z] section in CHANGELOG.md (below ## [Unreleased])
git add app.json package.json CHANGELOG.md
GIT_EDITOR=true git commit -m "release: v0.1.1"
git tag v0.1.1
git push origin v0.1.1            # this starts the release workflow
```

`release:bump` refuses to run when `app.json`, `package.json`, or
`CHANGELOG.md` already has uncommitted changes (`git status --porcelain`), so
the bump commit contains only the version change. It validates every file in
memory before writing anything.

The workflow, in order: tag check (`release:check`, early) → changelog
extraction to the release notes (early) → verify gate (`biome`, `tsc`,
`bun test`) → keystore decode + `keytool` preflight → prebuild with the
signing environment → `./gradlew assembleRelease` → asserts the APK exists,
is signed with the release certificate (never the debug key), and carries the
expected package, `versionName`, and `versionCode` → renamed to
`tabi-vX.Y.Z.apk` and published to the GitHub Release for the tag. Publishing
is idempotent: re-running against an existing release replaces the APK
(`--clobber`) and notes instead of failing.

**Never move a published tag.** A tag that already shipped an APK cannot be
re-pointed at new work: users who installed that version keep its
`versionCode`, and Android will refuse the replacement as a downgrade or a
signature mismatch. Cut the next version instead.

## 1. Create the keystore (once)

Run this outside the repo; the file must live outside the repo tree forever
(`.gitignore` blocks `*.keystore`, `*.jks`, and `keystore.properties`, but
never rely on that alone):

```bash
keytool -genkeypair -v \
  -keystore release.keystore \
  -alias tabi \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Tabi, O=CodingCodax, C=MX"
```

`-validity 10000` is ~27 years. `keytool` on Java 9+ defaults to PKCS12,
which does not support different store and key passwords and ignores a
distinct key password at creation (the `Different store and key passwords
not supported...` warning). Choose ONE password and enter it at both
prompts, noting it down as you choose it. If generating with
`openssl rand -hex 32`, generate BEFORE `keytool` and save it in your
password manager first (a random value invented afterwards is
unrecoverable). Distinct store/key passwords are only possible via
`-storetype JKS`, which is deprecated and explicitly not recommended; the
workflows keep store/key passwords as separate secrets only for JKS
compatibility.

Before the first release tag, complete the backup ceremony — the first
release is gated on every box:

- [ ] Keystore file copied to a password manager (as a file attachment).
- [ ] Keystore file copied to an offline backup (encrypted drive or printed
      recovery copy), kept somewhere other than the machine that made it.
- [ ] All four secrets below stored in the password manager alongside it.
- [ ] A second person/process can locate the backup without asking the author.
- [ ] Restored once: decoded the base64 into a scratch directory and opened
      it with `keytool -list` to prove the backup is readable.

> **Losing the keystore means losing updates.** Android only updates an app
> when the new APK carries the same signing key. If `release.keystore` or its
> passwords are lost, the phone must uninstall and reinstall Tabi, which
> deletes all local data. There is no recovery path.

## 2. Store the secrets and variables (once)

Repository → Settings → Secrets and variables → Actions:

| Kind     | Name                          | Value                                                                                                                                                                                                                               |
| -------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Secret   | `ANDROID_KEYSTORE_BASE64`     | `base64 --wrap=0 release.keystore` (one long line) — the base64 encoding of the file, never a random string generated independently                                                                                                 |
| Secret   | `ANDROID_KEYSTORE_PASSWORD`   | keystore password — for PKCS12, the same value as `ANDROID_KEY_PASSWORD` (the workflows keep them as separate secrets for JKS compatibility)                                                                                        |
| Secret   | `ANDROID_KEY_ALIAS`           | `tabi` (the alias from step 1) — set with `gh secret set ANDROID_KEY_ALIAS -R codingcodax/tabi --body "tabi"` (the `--body` flag avoids prompt-paste trailing whitespace corruption — learned from the real v0.1.0 release failure) |
| Secret   | `ANDROID_KEY_PASSWORD`        | key password — for PKCS12, the same value as `ANDROID_KEYSTORE_PASSWORD` (the workflows keep them as separate secrets for JKS compatibility)                                                                                        |
| Variable | `ANDROID_RELEASE_CERT_SHA256` | certificate SHA256 fingerprint (see below)                                                                                                                                                                                          |
| Variable | `EXPECTED_BUNDLED_ASSETS`     | optional; newline-separated substrings asserted in `aapt2 dump resources`                                                                                                                                                           |

Get the certificate fingerprint from the keystore you just made:

```bash
keytool -list -v -keystore release.keystore -alias tabi | grep SHA256:
```

Paste it with or without colons — the workflows normalize both sides before
comparing. The release and dev-build workflows fail loud when this variable
is unset, so set it before the first run.

The workflows decode `ANDROID_KEYSTORE_BASE64` into
`$RUNNER_TEMP/keystore/release.keystore`. Signing is then applied by the
config plugin `plugins/with-android-release-signing.js`, which runs during
prebuild: when `ANDROID_KEYSTORE_FILE` is present it adds a `release`
signing config reading the four `ANDROID_*` environment values and points
both the debug and release build types at it. When the variable is unset the
plugin is a no-op and the Expo template's debug signing stays untouched.

## 3. Install on a phone

Download `tabi-vX.Y.Z.apk` from the Release, open it on the phone, and allow
installs from the browser or file manager.

Dev APKs from the `Dev build` workflow (Actions → Dev build → Run workflow)
use the same keystore, so dev and release APKs upgrade each other.

> **Signing keys are not interchangeable.** An APK signed with the GitHub
> release key cannot update an install made with the local/EAS debug key (and
> vice versa): Android reports a signature mismatch and the install fails
> until the old app is uninstalled. Local `expo run:android` and EAS dev
> builds use the debug key; uninstall those before installing a CI APK, and
> expect data loss on that one switch.

## 4. Local signed build (one-off)

To reproduce a CI build locally, decode or point at the keystore outside the
repo and run, with the four values in the environment for both prebuild and
Gradle:

```bash
export ANDROID_KEYSTORE_FILE=/path/outside/repo/release.keystore \
  ANDROID_KEYSTORE_PASSWORD='…' ANDROID_KEY_ALIAS=tabi ANDROID_KEY_PASSWORD='…'
bunx expo prebuild --platform android --clean --no-install
cd android && ./gradlew assembleRelease --no-daemon
```

These must be shell env — a `.env` file is gitignored and never reaches the
Gradle process.

The APK lands in `android/app/build/outputs/apk/release/`. Delete the
generated `android/` tree afterwards if you do not want it around (it is
gitignored).

## 5. EAS dev builds

`eas.json` defines a single `development` profile (development client, APK,
internal distribution) — EAS is for local development builds only, never for
release signing. GitHub Actions owns versions and releases above.

To use it, each developer runs `eas init` once per app checkout (app-specific;
it links the project to the Expo account). No `EXPO_TOKEN` is set in CI: the
workflows never call EAS.

## 6. iOS (future)

Tabi v1 is Android-only. Before an iOS release exists:

- [ ] Decide distribution (TestFlight/App Store vs sideload) and signing
      identity (Apple Development vs Distribution certificate).
- [ ] Mirror the Android guarantees: version derived from `app.json`, tag
      check before build, certificate assert after build.
- [ ] Add the iOS job to `release.yml` (or a sibling workflow) without
      touching the Android path.
- [ ] Extend this document with the iOS secrets/variables table.

## Troubleshooting

| Symptom                                                                  | Cause / fix                                                                                                                                                                                |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `release:check` — tag does not match                                     | Bump, fill the changelog section, commit all three files, then tag. Never tag code whose `app.json` disagrees.                                                                             |
| `CHANGELOG.md has no non-empty section`                                  | `release:bump` only inserts the stub; write the section body before tagging.                                                                                                               |
| `ANDROID_KEYSTORE_BASE64 secret is not set`                              | Secret missing or empty in repo Settings; see step 2.                                                                                                                                      |
| `ANDROID_KEYSTORE_PASSWORD does not open the keystore`                   | Wrong store password secret.                                                                                                                                                               |
| `ANDROID_KEY_ALIAS does not exist in keystore`                           | Wrong alias secret — likely trailing whitespace from a prompt paste. Re-set it with `gh secret set ANDROID_KEY_ALIAS -R codingcodax/tabi --body "tabi"` and check for trailing whitespace. |
| `ANDROID_KEY_PASSWORD cannot recover the key`                            | Wrong key password secret. For PKCS12 it must equal the store password (`ANDROID_KEYSTORE_PASSWORD`).                                                                                      |
| `Different store and key passwords not supported...` warning at creation | Harmless when both password secrets equal the store password: PKCS12 cannot use distinct store/key passwords, and `keytool` ignores a distinct key password at creation (see step 1).      |
| Preflight prints a SHA256 unlike the variable                            | `vars.ANDROID_RELEASE_CERT_SHA256` holds another certificate's fingerprint; recompute it from the keystore (`keytool -list -v … \| grep SHA256:`).                                         |
| `APK is debug-signed`                                                    | Signing env was absent at prebuild (or the plugin's anchors moved and prebuild failed earlier). Check the prebuild step env, then the plugin test fixture against a fresh prebuild.        |
| Signature mismatch on the phone                                          | Install was made with a different key (local/EAS debug vs CI release). Uninstall first; local data is lost on the switch.                                                                  |
| Release step re-runs keep failing on an existing release                 | Expected to heal: publish replaces the APK and notes. If the tag itself must change, cut a new version instead of moving the tag.                                                          |
