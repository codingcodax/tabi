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
3. Verifies the shipped database before the hash check below, in this order: the shipped user tables must **exactly** match your declared table list (both directions — an undeclared shipped table would be silently dropped, a declared-but-missing one cannot be copied); the stamped `seed.row_count` must equal the actual shipped rows; and the content hash recomputed over the shipped rows must equal the stamp. Any mismatch **throws** with the target untouched, even when the installed hash already matches.
4. If the installed hash already matches, returns `false` and changes nothing.
5. Otherwise, in one transaction: `DELETE` each seeded table in reverse order, `INSERT INTO main.<t> (<cols>) SELECT <cols> FROM shipped_seed.<t>` in forward order, then upsert the new hash/row-count into the app's own `seed_meta`. User tables are never touched. `DETACH` runs only when `ATTACH` succeeded, and a `DETACH` failure never masks the primary error.

The canonical content hash (`canonicalSeedContentSha256`, shared by builder and sync) is SHA-256 over a canonical form: a `tabi-seed-content-v1` header, then per table (sorted by name) a `table <name> <cols> <rowCount>` line plus rows sorted by their encoded form — declared-column order, each value JSON-encoded with an explicit type tag (`null`/`undef`/`str`/`num`/`bigint`/`bool`/`blob` hex), so `1`, `'1'` and `null` never collide and driver row ordering cannot change the hash.

Table and column names are validated as plain identifiers before any SQL is built from them. `listTables(db, schema)` lists user tables and remains useful in adopter tests; the exact-match check in step 3 is enforced by `syncBundledSeed` itself.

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
	},
});
```

It writes a temp sibling, vacuums, stamps `seed_meta`, atomically renames over `outPath`, and cleans journal siblings. After `insert`, the builder computes the content hash and row count from the seeded tables (every user table in the built database, columns in schema order) and stamps those computed values — callers never supply a hash. Because the builder canonicalizes in schema order and the sync in declared order, declare each table's columns in the same order as its `CREATE TABLE`, or the recomputed hash will (correctly, if confusingly) mismatch. Bump `SEED_SCHEMA_VERSION` when the seeded tables change shape.

**API break:** seeds built with the old caller-supplied `stamp.contentSha256`/`stamp.rowCount` (including any placeholder hash) are rejected by the recomputation check. This is safe for this template — the module is unadopted in `src/` and ships no real seeds — but any fork that adopted it earlier must rebuild its seed with the new builder; `SEED_SCHEMA_VERSION` is unchanged because no shipped seed exists to confuse with a new-format one.

`bun run seed:build` runs the CLI in `scripts/seed/build.ts`, which builds only the example fixture (`scripts/seed/fixtures/example.db`, gitignored output) from in-file example DDL — a runnable demo of the primitives, not real data.
