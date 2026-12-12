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
 * copying half a seed. When the installed hash already matches the shipped
 * one, nothing runs and the result is `false`.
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
	// The path is a bound parameter, never string-interpolated: a path with a
	// quote in it attaches correctly instead of breaking the statement.
	database.run(sql`ATTACH DATABASE ${shippedPath} AS shipped_seed`);
	try {
		const shipped = readShippedMeta(database, expectedSchemaVersion);
		if (readInstalledHash(database) === shipped.contentSha256) {
			return false;
		}
		replaceSeedTables(
			database,
			tables,
			shipped.contentSha256,
			shipped.rowCount
		);
		return true;
	} finally {
		database.run(sql`DETACH DATABASE shipped_seed`);
	}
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
