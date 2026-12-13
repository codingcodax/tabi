import { createHash } from 'node:crypto';
import type { SQL } from 'drizzle-orm';
import { sql } from 'drizzle-orm';

/**
 * The minimal synchronous Drizzle surface the seed sync needs.
 *
 * Everything beyond `run`/`all`/`transaction` is the caller's business: the
 * app passes its `expo-sqlite` handle, tests pass a `bun:sqlite` handle, and
 * both satisfy this shape. No schema types leak in, so the module works with
 * any Drizzle SQLite schema (or none).
 */
export type SeedDatabase = {
	all: <T>(query: SQL) => T[];
	run: (query: SQL) => unknown;
	transaction: <T>(callback: (database: SeedDatabase) => T) => T;
};

/** One seeded table, with the columns copied in both directions. */
export type SeedTable = {
	columns: readonly string[];
	name: string;
};

/** The meta table the seed build stamps into every shipped seed database. */
export const SEED_META_TABLE = 'seed_meta';

/** Keys the seed build stamps into its own `seed_meta` table. */
export const SEED_META_KEYS = {
	contentSha256: 'seed.content_sha256',
	rowCount: 'seed.row_count',
	schema: 'seed.schema',
} as const;

/**
 * Bump when the seeded tables change shape, so an old seed asset is
 * recognisable — and refused — instead of being half-copied.
 */
export const SEED_SCHEMA_VERSION = 1;

/** One seeded row, keyed by column name, as returned by either SQLite driver. */
export type SeedRow = Readonly<Record<string, unknown>>;

const SHIPPED_ALIAS = 'shipped_seed';

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/u;

/** Refuses an identifier that is not a plain SQL name; tables are developer consts, not user input. */
const assertIdentifier = (value: string, kind: string): void => {
	if (!IDENTIFIER.test(value)) {
		throw new Error(`Invalid seed ${kind} name: ${value}`);
	}
};

/** Validates every table and column name before any SQL is built from them. */
const assertTables = (tables: readonly SeedTable[]): void => {
	for (const table of tables) {
		assertIdentifier(table.name, 'table');
		for (const column of table.columns) {
			assertIdentifier(column, 'column');
		}
	}
};

/** Reads the meta rows of the attached shipped seed, refusing an unstamped asset. */
const readShippedMeta = (
	database: SeedDatabase,
	expectedSchemaVersion: number
): { contentSha256: string; rowCount: string | undefined } => {
	let rows: { key: string; value: string }[];
	try {
		rows = database.all<{ key: string; value: string }>(
			sql.raw(`SELECT key, value FROM ${SHIPPED_ALIAS}.${SEED_META_TABLE}`)
		);
	} catch (error) {
		throw new Error(
			'The bundled seed carries no seed_meta table; rebuild it with scripts/seed/build.ts',
			{ cause: error }
		);
	}
	const schema = rows.find((row) => row.key === SEED_META_KEYS.schema)?.value;
	if (schema === undefined) {
		throw new Error('The bundled seed carries no schema stamp');
	}
	if (schema !== String(expectedSchemaVersion)) {
		throw new Error(
			`The bundled seed has schema ${schema}, expected ${expectedSchemaVersion}`
		);
	}
	const contentSha256 = rows.find(
		(row) => row.key === SEED_META_KEYS.contentSha256
	)?.value;
	if (contentSha256 === undefined || contentSha256 === '') {
		throw new Error('The bundled seed carries no content hash stamp');
	}
	const rowCount = rows.find(
		(row) => row.key === SEED_META_KEYS.rowCount
	)?.value;
	return { contentSha256, rowCount };
};

/**
 * Reads the installed content hash from the app database, or null when no
 * seed was ever installed.
 *
 * Qualified with `main.` on purpose: unqualified, SQLite resolves
 * `seed_meta` to the attached shipped database first, and the installed
 * hash would always equal the shipped one.
 */
const readInstalledHash = (database: SeedDatabase): string | null => {
	try {
		const rows = database.all<{ value: string }>(
			sql`SELECT value FROM main.${sql.raw(SEED_META_TABLE)} WHERE key = ${SEED_META_KEYS.contentSha256}`
		);
		return rows[0]?.value ?? null;
	} catch {
		return null;
	}
};

/**
 * Refuses a shipped seed whose user tables differ from the declared list, in
 * either direction: an undeclared shipped table would be silently dropped,
 * and a declared table missing from the seed cannot be copied at all.
 */
const assertShippedTablesMatchDeclared = (
	database: SeedDatabase,
	tables: readonly SeedTable[]
): void => {
	const shippedTables = listTables(database, SHIPPED_ALIAS).filter(
		(name) => name !== SEED_META_TABLE
	);
	const declared = tables.map((table) => table.name);
	const undeclared = shippedTables.filter((name) => !declared.includes(name));
	const missing = declared.filter((name) => !shippedTables.includes(name));
	if (undeclared.length > 0 || missing.length > 0) {
		throw new Error(
			`Bundled seed table mismatch: undeclared shipped tables [${undeclared.join(', ')}], declared tables missing from the seed [${missing.join(', ')}]`
		);
	}
};

/** Verifies the stamped row count against the actual shipped rows, before anything is copied. */
const assertShippedRowCount = (
	database: SeedDatabase,
	tables: readonly SeedTable[],
	rowCount: string | undefined
): void => {
	if (tables.length === 0) {
		return;
	}
	if (rowCount === undefined || rowCount === '') {
		throw new Error(
			'The bundled seed carries no row count stamp; rebuild it with scripts/seed/build.ts'
		);
	}
	const expected = Number(rowCount);
	if (!Number.isInteger(expected) || expected < 0) {
		throw new Error(`The bundled seed row count stamp is invalid: ${rowCount}`);
	}
	let total = 0;
	for (const table of tables) {
		const rows = database.all<{ count: number }>(
			sql.raw(`SELECT COUNT(*) AS count FROM ${SHIPPED_ALIAS}.${table.name}`)
		);
		total += Number(rows[0]?.count);
	}
	if (total !== expected) {
		throw new Error(
			`Bundled seed row count mismatch: stamp says ${expected}, shipped tables hold ${total} rows`
		);
	}
};

/** Encodes one SQLite value with an explicit type tag, so 1, '1' and null never collide. */
const encodeSeedValue = (value: unknown): readonly unknown[] => {
	if (value === null) {
		return ['null'];
	}
	if (value === undefined) {
		return ['undef'];
	}
	switch (typeof value) {
		case 'bigint':
			return ['bigint', String(value)];
		case 'boolean':
			return ['bool', value];
		case 'number':
			return ['num', String(value)];
		case 'string':
			return ['str', value];
		case 'object':
			if (value instanceof Uint8Array) {
				const hex = Array.from(value, (byte) =>
					byte.toString(16).padStart(2, '0')
				).join('');
				return ['blob', hex];
			}
			break;
		default:
			break;
	}
	throw new Error(`Unsupported bundled seed value type: ${typeof value}`);
};

/**
 * Computes the SHA-256 of a seed's canonical form — the one definition the
 * builder stamps and the sync recomputes, so neither side trusts a
 * caller-supplied stamp.
 *
 * Canonical form v1: a `tabi-seed-content-v1` header line, then per table
 * (sorted by name) a `table <name> <col,col,...> <rowCount>` line followed
 * by rows sorted ascending by their encoded form. Columns are read in
 * declared order; each value is encoded with an explicit type tag
 * (`null`/`undef`/`str`/`num`/`bigint`/`bool`/`blob` hex) as a JSON array,
 * so the form depends only on values, never on driver row ordering or
 * object key order. Lines are joined with `\n` and hashed as UTF-8. Both
 * sides must pass columns in the same order — the builder uses schema order,
 * the sync uses the declared order — or their hashes will differ.
 */
export const canonicalSeedContentSha256 = (
	tables: readonly SeedTable[],
	rowsForTable: (table: SeedTable) => readonly SeedRow[]
): string => {
	assertTables(tables);
	const lines = ['tabi-seed-content-v1'];
	const sortedTables = [...tables].sort((a, b) =>
		a.name < b.name ? -1 : a.name > b.name ? 1 : 0
	);
	for (const table of sortedTables) {
		const rows = rowsForTable(table);
		const encoded = rows.map((row) =>
			JSON.stringify(
				table.columns.map((column) => encodeSeedValue(row[column]))
			)
		);
		encoded.sort();
		lines.push(
			`table ${table.name} ${table.columns.join(',')} ${rows.length}`,
			...encoded
		);
	}
	return createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex');
};

/** Reads the declared columns of one seeded table from a database or attached alias. */
export const readSeedRows = (
	database: SeedDatabase,
	schemaName: string,
	table: SeedTable
): SeedRow[] => {
	assertIdentifier(schemaName, 'schema');
	assertTables([table]);
	return database.all<SeedRow>(
		sql.raw(
			`SELECT ${table.columns.join(', ')} FROM ${schemaName}.${table.name}`
		)
	);
};

/** Replaces every seeded table with the shipped rows, inside one transaction. */
const replaceSeedTables = (
	database: SeedDatabase,
	tables: readonly SeedTable[],
	contentSha256: string,
	rowCount: string | undefined
): void => {
	database.transaction((tx) => {
		// Every target table is qualified with `main.`: with the seed
		// attached, an unqualified name could resolve to the shipped copy.
		tx.run(
			sql.raw(
				`CREATE TABLE IF NOT EXISTS main.${SEED_META_TABLE} (key text PRIMARY KEY NOT NULL, value text NOT NULL)`
			)
		);
		for (const table of [...tables].reverse()) {
			tx.run(sql.raw(`DELETE FROM main.${table.name}`));
		}
		for (const table of tables) {
			const columns = table.columns.join(', ');
			tx.run(
				sql.raw(
					`INSERT INTO main.${table.name} (${columns}) SELECT ${columns} FROM ${SHIPPED_ALIAS}.${table.name}`
				)
			);
		}
		tx.run(
			sql`INSERT INTO main.${sql.raw(SEED_META_TABLE)} (key, value) VALUES (${SEED_META_KEYS.contentSha256}, ${contentSha256}) ON CONFLICT(key) DO UPDATE SET value = excluded.value`
		);
		if (rowCount !== undefined) {
			tx.run(
				sql`INSERT INTO main.${sql.raw(SEED_META_TABLE)} (key, value) VALUES (${SEED_META_KEYS.rowCount}, ${rowCount}) ON CONFLICT(key) DO UPDATE SET value = excluded.value`
			);
		}
	});
};

/**
 * Installs the seed rows shipped inside the APK when they differ from what
 * the device already carries, replacing seeded tables only — user rows in
 * other tables are untouched. The swap is one transaction, so a failure
 * leaves the previously installed seed readable.
 *
 * The shipped database carries a `seed_meta` stamp (`seed.schema` must match
 * `expectedSchemaVersion`; `seed.content_sha256` identifies the content). A
 * missing or mismatched stamp throws: refusing to copy is always better than
 * copying half a seed. The shipped user tables must exactly match the
 * declared list and the stamped row count must match the shipped rows —
 * all are checked before the hash early-return, so config drift throws
 * even when the hashes match. The content hash is recomputed over the
 * shipped rows (`canonicalSeedContentSha256`) and must equal the stamp.
 * When the installed hash already matches the shipped one, nothing runs
 * and the result is `false`.
 *
 * Returns whether the seed was installed or replaced.
 */
export const syncBundledSeed = (
	database: SeedDatabase,
	shippedPath: string,
	tables: readonly SeedTable[],
	expectedSchemaVersion: number = SEED_SCHEMA_VERSION
): boolean => {
	assertTables(tables);
	let attached = false;
	let installed = false;
	let primaryError: unknown;
	let hasPrimaryError = false;
	try {
		// The path is a bound parameter, never string-interpolated: a path with a
		// quote in it attaches correctly instead of breaking the statement.
		database.run(sql`ATTACH DATABASE ${shippedPath} AS shipped_seed`);
		attached = true;
		const shipped = readShippedMeta(database, expectedSchemaVersion);
		assertShippedTablesMatchDeclared(database, tables);
		assertShippedRowCount(database, tables, shipped.rowCount);
		const computedHash = canonicalSeedContentSha256(tables, (table) =>
			readSeedRows(database, SHIPPED_ALIAS, table)
		);
		if (computedHash !== shipped.contentSha256) {
			throw new Error(
				`Bundled seed content hash mismatch: stamp says ${shipped.contentSha256}, shipped content hashes to ${computedHash}`
			);
		}
		if (readInstalledHash(database) !== shipped.contentSha256) {
			replaceSeedTables(
				database,
				tables,
				shipped.contentSha256,
				shipped.rowCount
			);
			installed = true;
		}
	} catch (error) {
		primaryError = error;
		hasPrimaryError = true;
	}
	let detachError: unknown;
	let hasDetachError = false;
	if (attached) {
		try {
			database.run(sql`DETACH DATABASE shipped_seed`);
		} catch (error) {
			// A DETACH failure must never mask the primary error.
			detachError = error;
			hasDetachError = true;
		}
	}
	if (hasPrimaryError) {
		throw primaryError;
	}
	if (hasDetachError) {
		throw detachError;
	}
	return installed;
};

/**
 * Lists the user tables in a database (or attached alias), for completeness
 * checks: every table in the shipped seed must appear in the caller's table
 * list, or its rows would be silently dropped at install time.
 */
export const listTables = (
	database: SeedDatabase,
	schemaName = 'main'
): string[] => {
	assertIdentifier(schemaName, 'schema');
	const rows = database.all<{ name: string }>(
		sql.raw(
			`SELECT name FROM ${schemaName}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
		)
	);
	return rows.map((row) => row.name);
};
