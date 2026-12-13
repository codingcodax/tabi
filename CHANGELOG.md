# Changelog

Notable changes to Tabi. Each version's section feeds the body of the
corresponding GitHub Release (`release.yml`).

## [Unreleased]

## [0.1.1] - 2026-12-13

### Fixed

- Live reads no longer show the previous item after an id change, and a
  failed re-read after a success surfaces an error instead of stale data.
- Boot no longer flashes the system theme on pinned-appearance cold starts;
  splash hiding has a single owner.
- A missing settings row after a ready read now shows error + retry instead
  of an endless loading state.
- Boot refuses (Recovery screen) when the database was migrated by a newer
  version, instead of running older code on a newer schema.
- Pre-migration snapshots are written atomically (temp + rename), so a
  crash mid-write cannot destroy the recovery point.
- Item names are NFC-normalized on write; duplicate detection uses one
  Unicode fold and a projection-only clash read instead of loading every row.
- `release:bump` writes all three version files atomically, with rollback
  to the originals on any mid-bump failure.
- Bundled-seed installs verify declared-table equality, the row-count
  stamp, and a recomputed canonical content hash before replacing anything;
  a failed `DETACH` can no longer mask the real error.
- Edit prefill is keyed to the route id; back navigation falls back to the
  list when there is no back stack; welcome submit is double-tap guarded;
  confirm-alert rejections are caught; malformed stored dates render raw
  instead of crashing the detail screen.

### Added

- Migration `0002`: index on `item (created_at, id)` for the list ordering
  (append-only; existing installs upgrade on next boot).
- `expo-doctor` in the verify gate (20/20), with PanelUI's non-optional
  peers (`@react-native-masked-view/masked-view`, `expo-linear-gradient`)
  declared directly.
- Stronger migration drift test: full column shape, index uniqueness and
  collation, exact table/index sets; `disableForeignKeys` rebuild branch
  proven with a `foreign_key_check` before a migration is recorded.
- Boot chain and snapshot characterization tests; types now also checked
  for the optional bundled-seed module's test surface via the full suite.

### Changed

- Expo SDK 58.1 aligned patch set (expo 58.1.3, React Native 0.88.2,
  expo-router 58.1.0, screens 4.31.0 patches).
- CI hardening: all GitHub Actions pinned to commit SHAs, checkout
  credentials never persisted, `contents: write` scoped to a dedicated
  publish job, signing passwords kept out of the prebuild step (Gradle
  reads them at build time), keytool passwords via `:env`, decoded
  keystore locked to owner-only permissions.
- `db:generate` prints only freshly generated DDL (journal-based) and
  surfaces spawn failures instead of accumulated scratch output.
- Dead UI surface removed (`IconButton`, `ScreenFabGroup`, `FormSelect`,
  hook type re-exports); test-only helpers moved out of production `src/`.
- Docs corrected: single-test path, scripts inventories
  (`release:notes` added), complete rename checklist, tag status.

## [0.1.0] - 2026-12-11

Initial template: an offline Expo starter with no account, server, or sync —
all data lives in SQLite on the device.

### Added

- Expo Router tab shell with Home, Items, and Settings flows.
- First-run welcome flow that records the chosen appearance.
- Items list, detail, create, and edit flows backed by SQLite (Drizzle).
- Settings screen persisted locally.
- Signed release pipeline: version bump/check scripts, Android release
  signing plugin, and GitHub Actions workflows for verify, release, and dev
  builds (see `docs/release.md`).
