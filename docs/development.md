# Development

Three ways to get Tabi onto a device. They differ in **who signs the APK**, and that difference is destructive if ignored.

## The three dev channels

| Channel         | Command                                                                               | Signed with                                        | Install                       | Data                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Local debug     | `bun run dev:android` (Metro) + `bunx expo run:android` once to install the dev build | Android **debug** key (machine-local)              | USB/device via Expo           | Local dev database                                                                                                      |
| EAS development | `eas init` once, then `eas build --profile development --platform android`            | Android **debug** key (EAS-managed)                | Download the APK from EAS     | Local dev database (separate install identity from local run if package differs — normally same package, same data dir) |
| GH dev build    | Actions → **Dev build** → Run workflow (`.github/workflows/dev-build.yml`)            | GitHub **release** keystore (same key as releases) | Download artifact/release APK | Shares installs with release APKs                                                                                       |

Releases themselves (tag → signed APK on a GitHub Release) are documented in [docs/release.md](./release.md); this file is only about getting a development build running.

## ⚠️ Never mix signing keys on one device

Android updates an app only when the new APK carries the **same signing key** as the installed one. Debug-signed installs (local `expo run:android`, EAS development) and release-signed installs (GH dev build, GH release) **cannot update each other**: the install fails with a signature mismatch until the old app is uninstalled — and uninstalling **deletes all local data**, because Tabi is offline-first with no server copy.

So pick one channel per device and stick to it. If you must switch, expect the data loss, warn anyone using that device first, and uninstall deliberately — never mid-debug-session. This is the single easiest way to destroy a test database full of fixtures.

## Daily loop

```sh
mise install          # bun 1.4.2 + node 22 (mise.toml)
bun install
bun run dev           # Metro dev server
bun run dev:android   # Metro, opened on the connected Android device
bun run verify        # gate before committing: check + typecheck + bun test
bun test src/domain/items/__tests__/create-item.test.ts   # one test file
bun run db:check      # migration drift test only
```

On first use of a channel, install its build once (`bunx expo run:android` locally, or an EAS/GH dev APK), then the daily loop is just Metro + reload. Fast Refresh re-runs `DatabaseProvider` on remount; the provider closes its previous connection, so a reload never double-opens the database.

### Signing variables

Signing vars (`ANDROID_*`) must be exported shell env, never a `.env` file:
plain `.env*` is gitignored, and Gradle never reads `.env`. See
[release.md §4](./release.md#4-local-signed-build-one-off) for the `export`
incantation.

## iOS stance

Tabi v1 is **Android-only**. There is no `ios/` tree, no `bundleIdentifier` in `app.json`, and no iOS signing story yet (see the iOS checklist in docs/release.md). `bun run dev:ios` starts Metro pointed at iOS but there is nothing native to run it in until someone adds the bundle identifier, prebuilds iOS, and decides distribution/signing. Treat iOS support as new work, not a flag flip.
