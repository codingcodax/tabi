# Verification

How to verify a change before calling it done. Use this as the reusable release checklist.

> **Living doc.** Update the results table each release or significant change. A row is only marked verified with evidence from that run — "it should work" is Pending.

## Automated gates

Run before any device pass. One command: `bun run verify`.

- `bun run check` — Biome/Ultracite lint + format (`bun run fix` applies).
- `bun run typecheck` — `tsc --noEmit` for app and test configs.
- `bun test` — full suite: real-SQLite domain/DB tests, migration drift, theme/copy contract tests, release + plugin script tests, optional bundled-seed tests.
- `bun run db:check` — the drift test on its own.
- `bun run release:check vX.Y.Z` — tag/version/versionCode/changelog agreement.

## Device checklist

Run on Android (v1 is Android-only), offline where noted.

- [ ] `bun run verify` green.
- [ ] Fresh install boots: bundled migrations run, lands on welcome (not the tabs), appearance choice is recorded.
- [ ] Upgrade boot: an existing database applies pending migrations with no data loss (pre-migration snapshot taken).
- [ ] Recovery drill: a database that cannot open shows the Spanish Recovery screen; retry and copy-diagnostics work; nothing auto-resets.
- [ ] Force-quit and relaunch keeps every record and the chosen appearance (theme persistence).
- [ ] Items CRUD (create, detail, edit, delete, empty state) works in airplane mode.
- [ ] Settings appearance switch (Sistema/Claro/Oscuro) applies immediately and persists across relaunch.
- [ ] Every visible label, validation and accessibility string is Mexican Spanish.
- [ ] Light and dark both readable; dynamic type clips nothing at the largest size; TalkBack announces roles/labels; targets ≥ 44×44.
- [ ] EAS development build installs and runs (`eas build --profile development`).
- [ ] GitHub release APK (`tabi-vX.Y.Z.apk` from a `vX.Y.Z` tag) installs over an existing release-signed install.

## Results

Evidence from the template's Phase 6 (docs + optional seed) run, 2026-12-12. Automated rows were run in this repo on that date; device rows have not been run yet.

| Check                                        | Result               | Evidence                                                                                                                                                                                |
| -------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run verify` (check + typecheck + tests) | ✅ Verified in build | 2026-12-12: 110 pass / 0 fail across 18 files (101 pre-existing + 7 bundled-seed + 2 seed-build), 245 expect() calls; Biome clean, both tsconfigs clean                                 |
| `bun run db:generate`                        | ✅ Verified in build | Scratch DDL regenerated; `app_settings` + `item` tables/unique index match the hand-written migrations                                                                                  |
| `bun run db:check` (drift test)              | ✅ Verified in build | Included in the 110-test run (`src/db/__tests__/migrate.test.ts`)                                                                                                                       |
| `bun run release:check v0.1.0`               | ✅ Verified in build | "Tag v0.1.0 matches app.json and package.json: versionName 0.1.0, versionCode 100"                                                                                                      |
| `bunx expo export --platform android`        | ✅ Verified in build | Android bundle exported to `dist/` (Hermes `.hbc`, 5.3 MB)                                                                                                                              |
| Workflow YAML + `eas.json` parse             | ✅ Verified in build | All three workflows + `eas.json` parse cleanly (2026-12-12)                                                                                                                             |
| Signing plugin tests (prebuild wiring)       | ✅ Verified in build | `plugins/__tests__/with-android-release-signing.test.ts` in the 110-test run (both-ways signing behaviour is unit-tested, not run through a full Gradle build here)                     |
| Optional bundled-seed sync                   | ✅ Verified in build | 7 tests: install, same-hash no-op, replace-on-new-hash preserving user rows, schema-mismatch throw, unstamped-seed throw, identifier refusal, shipped-table completeness (`listTables`) |
| `bun run seed:build` example fixture         | ✅ Verified in build | Builds `scripts/seed/fixtures/example.db` (gitignored) from in-file example DDL                                                                                                         |
| Fresh-install boot on device                 | ⏳ Pending           | Not run on a device/emulator in this pass                                                                                                                                               |
| Upgrade boot on device                       | ⏳ Pending           | Migration path is unit-tested; on-device upgrade not yet exercised                                                                                                                      |
| Recovery drill on device                     | ⏳ Pending           | Recovery screen logic is in the unit-tested boot path; the drill itself awaits a device                                                                                                 |
| Theme persistence on device                  | ⏳ Pending           | Settings domain + sync logic tested; visual persistence not yet seen on device                                                                                                          |
| Items CRUD in airplane mode                  | ⏳ Pending           | Domain/hook/query layers tested against real SQLite; on-device airplane-mode pass pending                                                                                               |
| EAS development build                        | ⏳ Pending           | `eas.json` development profile defined; no EAS build run yet (needs `eas init` + Expo account)                                                                                          |
| On-device first-release smoke                | ⏳ Pending           | `release:check v0.1.0` passes; tag `v0.1.0` pushed (`fef7177` "docs: add guides, agent files and optional bundled-seed module", `git ls-remote origin`); device install pending         |

## Status

Template gates are green in build and the optional seed module is unit-verified. Everything that needs a phone — first boot, upgrade, recovery, airplane-mode CRUD, theme persistence, EAS dev build, and the on-device first-release smoke (tag `v0.1.0` pushed; device install still pending) — is honestly **Pending** above until someone runs it on a device and replaces the row with evidence.
