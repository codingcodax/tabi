# Tabi

Offline-first Expo starter (template): one device, one SQLite database, no account, no server. Spanish UI in `src/copy/es-mx.ts`.

> **Template note:** this glossary ships with template terms only. A fork replaces it with product vocabulary — keep the format (**Term**: definition. _Avoid_: …), retire template words as they stop being used.

## Language

**App**:
Tabi itself — the single-device application this template boots. One install, one database file, one user.
_Avoid_: backend, workspace, tenant

**Domain**:
The pure business logic under `src/domain/` (operations, rules, typed errors). It takes the database as its first argument and knows no React.
_Avoid_: service layer, manager, repository (queries live in `src/db/queries/`)

**Migration**:
A hand-written, ordered entry in `src/db/migrations/index.ts` (`{ id, statements }`), applied once inside a transaction and recorded in `__app_migrations`. Append-only: a shipped migration is never edited.
_Avoid_: seed script, schema sync

**Drift test**:
The contract test (`bun run db:check`, `src/db/__tests__/migrate.test.ts`) that fails when the hand-written migration statements and the Drizzle schema modules describe different tables. Change an expectation only deliberately.
_Avoid_: snapshot test

**Recovery screen**:
The Spanish boot-failure screen (`RecoveryState`) shown when the database cannot open or a migration fails: explanation, retry, and copyable diagnostics. Retry re-runs open → snapshot → migrate.
_Avoid_: error boundary reset, wipe, factory reset — recovery never deletes data

**Settings**:
The singleton `app_settings` row (`SETTINGS_ID = 'singleton'`): appearance, locale, `welcome_completed_at`. Exactly one row exists; the provider ensures it at boot, domain operations update it.
_Avoid_: preferences table, config records (plural rows)

**Bundled seed (optional)**:
A prebuilt SQLite database shipped in the APK and synced into the app database at boot by `optional/bundled-seed/` — opt-in, outside the core path. Rows it owns are replaced wholesale when their content hash changes; user rows are never touched.
_Avoid_: catalog (that word belongs to sayer-style apps), fixtures

**Signing**:
Android APK signing identity. Debug signing is what local `expo run:android` and EAS development builds use; release signing is the private keystore CI uses (`docs/release.md`). The two are incompatible: an APK cannot update an install made with the other key.
_Avoid_: certificate (for the key), dist signing

**Tab**:
One of the three primary destinations in the js-tabs shell (Home, Items, Settings), declared in `src/navigation/tabs.ts` and drawn by Tabi's own tab bar.
_Avoid_: drawer item, stack screen (for the primary destinations)
