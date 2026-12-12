# GitHub Actions owns releases; EAS is dev builds only

Signed release APKs ship from GitHub Actions: push a `vX.Y.Z` tag and `.github/workflows/release.yml` verifies the repo, prebuilds Android, signs with the release keystore (decoded from Actions secrets, injected by `plugins/with-android-release-signing.js`), asserts the APK's package, version and certificate, and publishes `tabi-vX.Y.Z.apk` to the GitHub Release. `app.json` owns the version (`expo.version` + derived `versionCode`); `bun run release:bump` writes it and `release:check` proves tag, app and package agree before anything builds. A manual `dev-build.yml` ships dev APKs signed with the _same_ release key, so dev and release installs upgrade each other. EAS is deliberately not in this path: `eas.json` defines only a `development` profile (development client, APK, internal distribution), used locally via `eas init` + `eas build` for debug-signed dev builds. Rationale: a template fork should be rebuildable and releasable with only a GitHub repo and a keystore — no Expo account, no `EXPO_TOKEN` in CI, no service whose pricing or availability can strand existing installs. Losing the keystore is the one irreversible failure here (see docs/release.md); everything else is a re-run.

## Considered options

- EAS Build for releases: rejected — couples signing and versioning to an Expo account and cloud queue; the tag → APK path must work from a bare fork.
- Local Gradle releases from the author's machine: rejected — unreproducible, and the signing key would live on a laptop instead of in one documented ceremony.
- Play Store distribution: rejected for v1 — Tabi is Android-only and sideloads signed APKs from GitHub Releases; a store listing is a product decision a fork can take later, with its own ADR.
