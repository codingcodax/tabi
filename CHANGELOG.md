# Changelog

Notable changes to Tabi. Each version's section feeds the body of the
corresponding GitHub Release (`release.yml`).

## [Unreleased]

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
