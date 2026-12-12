# Bundled seed (optional module)

Ship a prebuilt SQLite database inside the APK and install its rows into the app database at boot — the pattern for reference data a fork needs on first run (lookup tables, catalogs, defaults) without a network round-trip and without a slow first-launch import of thousands of rows.

This module is **opt-in and outside the core path**: `optional/` is excluded from the app tsconfig, nothing in `src/` imports it, and the template works exactly the same without it. Adopting it means moving (or copying) `bundled-seed.ts` into `src/` deliberately and wiring the boot step below.

## When to use it

- A fork ships static reference data (codes, taxonomies, seeded defaults) that only changes with a new APK.
- The data is too large to insert row-by-row from JS on first launch, or must be swapped atomically when a new APK ships it.

Don't use it for user data, for anything that changes between releases on the device, or when a normal migration (`src/db/migrations/`) expresses the change — migrations own schema; the seed owns _content_.

## How it works

`syncBundledSeed(db, shippedPath, tables)`:

1. `ATTACH DATABASE <shippedPath> AS shipped_seed` on the app connection (the path is a bound parameter, never interpolated).
2. Reads the shipped `seed_meta` stamp: `seed.schema` must equal the expected schema version (`SEED_SCHEMA_VERSION` by default) and `seed.content_sha256` identifies the content. A missing/mismatched stamp **throws** — refusing to copy beats copying half a seed.
3. If the installed hash already matches, returns `false` and changes nothing.
4. Otherwise, in one transaction: `DELETE` each seeded table in reverse order, `INSERT INTO main.<t> (<cols>) SELECT <cols> FROM shipped_seed.<t>` in forward order, then upsert the new hash/row-count into the app's own `seed_meta`. User tables are never touched. `DETACH` runs in a `finally`.

Table and column names are validated as plain identifiers before any SQL is built from them. `listTables(db, schema)` lists user tables, for the completeness check every adopter should keep in tests: **every table in the shipped database must appear in your table list**, or its rows are silently dropped at install.

## Dependencies (already in Tabi core)

No new packages. The pieces the wiring sketch needs are existing Tabi dependencies:

- `expo-asset` — resolves the bundled seed asset to a local file path (`Asset.fromModule(...).downloadAsync()` / `localUri`).
- `expo-file-system` — `Paths.document` / `Directory` / `File` (the new FileSystem API Tabi's snapshot code already uses) to move the asset into place.
- `drizzle-orm`, `expo-sqlite` — the sync handle (`run`/`all`/`transaction`) the module types against.

## Wiring sketch (provider)

The seed must be installed **before** the app database is opened for normal use, so it cannot hang off a hook or live query. The boot-safe shape, following the sayer catalog-swap pattern, is a listener-less side connection during provider boot:

1. **Resolve + install the asset file.** In the boot path (before `openDatabaseClient()`), use `expo-asset` to get the bundled seed's local URI, copy/move it to a stable document path (`<name>.partial` → move to `<name>.db`), so a failed copy never leaves a half-written file at the real path.
2. **Open a side connection, sync, close.** Open the target database through a plain `expo-sqlite` sync connection wrapped in Drizzle (no change listener), call `syncBundledSeed(sideDb, installedSeedPath, SEED_TABLES)`, then close it. This runs before migrations/theme in `DatabaseProvider`, or as its first step with the same ordering guarantees.
3. **Open the real client.** Only then call the normal `openDatabaseClient()` → snapshot → migrate → ensure flow. A seed-sync throw should surface exactly like an open failure: the Recovery screen, never a reset.

Per-app specifics (asset require, stable file name, table list) belong in the adopter's boot module, not here — this folder ships only the generic sync and its contract tests.

## Building a seed

`scripts/seed/build.ts` exports the primitives:

```ts
import { buildSeedDatabase } from '../../scripts/seed/build';

buildSeedDatabase({
	outPath: 'assets/seed.db',
	schemaSql: ['CREATE TABLE ...;'],
	insert: (db) => {
		/* db.exec / db.query rows */
	},
	stamp: {
		schemaVersion: 1,
		contentSha256: '<sha256 of the source rows>',
		rowCount: 42,
	},
});
```

It writes a temp sibling, vacuums, stamps `seed_meta`, atomically renames over `outPath`, and cleans journal siblings. Bump `SEED_SCHEMA_VERSION` when the seeded tables change shape, and recompute `contentSha256` whenever the source rows change.

`bun run seed:build` runs the CLI in `scripts/seed/build.ts`, which builds only the example fixture (`scripts/seed/fixtures/example.db`, gitignored output) from in-file example DDL — a runnable demo of the primitives, not real data.
