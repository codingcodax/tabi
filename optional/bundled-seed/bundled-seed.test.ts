import { Database } from 'bun:sqlite';
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import type { SeedDatabase, SeedTable } from './bundled-seed';
import {
	canonicalSeedContentSha256,
	listTables,
	SEED_META_KEYS,
	SEED_SCHEMA_VERSION,
	syncBundledSeed,
} from './bundled-seed';

const directory = mkdtempSync(join(tmpdir(), 'tabi-bundled-seed-'));

const SEED_TABLES: readonly SeedTable[] = [
	{ columns: ['code', 'label'], name: 'example_ref' },
];

afterAll(() => {
	rmSync(directory, { force: true, recursive: true });
});

/** Writes a shipped seed database stamped like a build would stamp it. */
const writeShippedSeed = (
	fileName: string,
	rows: readonly (readonly [string, string])[],
	schema = SEED_SCHEMA_VERSION,
	stampedRowCount?: number | null,
	extraTable = false,
	stampedHash?: string
): string => {
	const hash =
		stampedHash ??
		canonicalSeedContentSha256(SEED_TABLES, () =>
			rows.map(([code, label]) => ({ code, label }))
		);
	const path = join(directory, fileName);
	rmSync(path, { force: true });
	const client = new Database(path);
	client.exec(`
		CREATE TABLE seed_meta (key text PRIMARY KEY NOT NULL, value text NOT NULL);
		CREATE TABLE example_ref (code text PRIMARY KEY NOT NULL, label text NOT NULL);
		${extraTable ? 'CREATE TABLE extra_ref (code text PRIMARY KEY NOT NULL, label text NOT NULL);' : ''}
	`);
	const insert = client.query(
		'INSERT INTO seed_meta (key, value) VALUES (?, ?)'
	);
	insert.run(SEED_META_KEYS.schema, String(schema));
	insert.run(SEED_META_KEYS.contentSha256, hash);
	if (stampedRowCount !== null) {
		insert.run(SEED_META_KEYS.rowCount, String(stampedRowCount ?? rows.length));
	}
	const insertRow = client.query(
		'INSERT INTO example_ref (code, label) VALUES (?, ?)'
	);
	for (const row of rows) {
		insertRow.run(row[0], row[1]);
	}
	client.exec('VACUUM;');
	client.close();
	return path;
};

/** Opens a target app database: the seeded table, a user table, and old seed rows. */
const openTarget = (fileName: string) => {
	const path = join(directory, fileName);
	const client = new Database(path);
	client.exec(`
		CREATE TABLE example_ref (code text PRIMARY KEY NOT NULL, label text NOT NULL);
		CREATE TABLE user_thing (id text PRIMARY KEY NOT NULL, name text NOT NULL);
		INSERT INTO example_ref (code, label) VALUES ('old', 'Old label');
		INSERT INTO user_thing (id, name) VALUES ('u1', 'Keep me');
	`);
	const database = drizzle(client);
	return { client, database, path };
};

/** Reads every example_ref row as sorted [code, label] pairs. */
const readRefRows = (
	database: ReturnType<typeof drizzle>
): [string, string][] =>
	(
		database.all(sql`SELECT code, label FROM example_ref ORDER BY code`) as {
			code: string;
			label: string;
		}[]
	).map((row) => [row.code, row.label]);

/** Wraps a seed database, optionally failing ATTACH or DETACH statements. */
const wrapWithStatementFailures = (
	inner: SeedDatabase,
	failures: { attach?: boolean; detach?: boolean }
): { database: SeedDatabase; detachAttempts: () => number } => {
	let detachAttempts = 0;
	const database: SeedDatabase = {
		all: (query) => inner.all(query),
		run: (query) => {
			const text = JSON.stringify(query);
			if (text.includes('ATTACH DATABASE') && failures.attach) {
				throw new Error('attach boom');
			}
			if (text.includes('DETACH')) {
				detachAttempts += 1;
				if (failures.detach) {
					throw new Error('detach boom');
				}
			}
			return inner.run(query);
		},
		transaction: (callback) => inner.transaction(callback),
	};
	return { database, detachAttempts: () => detachAttempts };
};

describe('syncBundledSeed', () => {
	test('installs the shipped seed on a fresh target, keeping user rows', () => {
		const shipped = writeShippedSeed('seed-v1.db', [
			['a', 'Alpha'],
			['b', 'Beta'],
		]);
		const target = openTarget('target-install.db');

		expect(syncBundledSeed(target.database, shipped, SEED_TABLES)).toBe(true);
		expect(readRefRows(target.database)).toEqual([
			['a', 'Alpha'],
			['b', 'Beta'],
		]);
		const users = target.database.all(sql`SELECT name FROM user_thing`) as {
			name: string;
		}[];
		expect(users).toEqual([{ name: 'Keep me' }]);
		target.client.close();
	});

	test('is a no-op when the installed hash already matches', () => {
		const shipped = writeShippedSeed('seed-v1.db', [['a', 'Alpha']]);
		const target = openTarget('target-noop.db');
		syncBundledSeed(target.database, shipped, SEED_TABLES);

		expect(syncBundledSeed(target.database, shipped, SEED_TABLES)).toBe(false);
		expect(readRefRows(target.database)).toEqual([['a', 'Alpha']]);
		target.client.close();
	});

	test('replaces seeded rows on a new hash, preserving user rows', () => {
		const v1 = writeShippedSeed('seed-v1.db', [['a', 'Alpha']]);
		const v2 = writeShippedSeed('seed-v2.db', [
			['c', 'Gamma'],
			['d', 'Delta'],
		]);
		const target = openTarget('target-replace.db');
		syncBundledSeed(target.database, v1, SEED_TABLES);

		expect(syncBundledSeed(target.database, v2, SEED_TABLES)).toBe(true);
		expect(readRefRows(target.database)).toEqual([
			['c', 'Gamma'],
			['d', 'Delta'],
		]);
		const users = target.database.all(sql`SELECT name FROM user_thing`) as {
			name: string;
		}[];
		expect(users).toEqual([{ name: 'Keep me' }]);
		target.client.close();
	});

	test('throws on a schema mismatch and leaves the installed seed untouched', () => {
		const wrong = writeShippedSeed(
			'seed-wrong.db',

			[['x', 'Xray']],
			99
		);
		const target = openTarget('target-mismatch.db');

		expect(() => syncBundledSeed(target.database, wrong, SEED_TABLES)).toThrow(
			/expected 1/u
		);
		expect(readRefRows(target.database)).toEqual([['old', 'Old label']]);
		target.client.close();
	});

	test('throws when the shipped database carries no stamp', () => {
		const path = join(directory, 'seed-unstamped.db');
		const client = new Database(path);
		client.exec(
			'CREATE TABLE example_ref (code text PRIMARY KEY NOT NULL, label text NOT NULL);'
		);
		client.close();
		const target = openTarget('target-unstamped.db');

		expect(() => syncBundledSeed(target.database, path, SEED_TABLES)).toThrow();
		expect(readRefRows(target.database)).toEqual([['old', 'Old label']]);
		target.client.close();
	});

	test('throws on an undeclared shipped table even when the hash matches, leaving the target untouched', () => {
		const shipped = writeShippedSeed('seed-v1.db', [['a', 'Alpha']]);
		const target = openTarget('target-undeclared.db');
		syncBundledSeed(target.database, shipped, SEED_TABLES);
		const withExtra = writeShippedSeed(
			'seed-extra.db',

			[['a', 'Alpha']],
			SEED_SCHEMA_VERSION,
			undefined,
			true
		);

		expect(() =>
			syncBundledSeed(target.database, withExtra, SEED_TABLES)
		).toThrow(/undeclared shipped tables \[extra_ref\]/u);
		expect(readRefRows(target.database)).toEqual([['a', 'Alpha']]);
		target.client.close();
	});

	test('throws on a declared table missing from the shipped seed', () => {
		const shipped = writeShippedSeed('seed-v1.db', [['a', 'Alpha']]);
		const target = openTarget('target-missing-table.db');

		expect(() =>
			syncBundledSeed(target.database, shipped, [
				...SEED_TABLES,
				{ columns: ['id'], name: 'missing_ref' },
			])
		).toThrow(/missing from the seed \[missing_ref\]/u);
		expect(readRefRows(target.database)).toEqual([['old', 'Old label']]);
		target.client.close();
	});

	test('throws on a row count stamp mismatch and leaves the target untouched', () => {
		const shipped = writeShippedSeed(
			'seed-rowcount.db',

			[['a', 'Alpha']],
			SEED_SCHEMA_VERSION,
			99
		);
		const target = openTarget('target-rowcount.db');

		expect(() =>
			syncBundledSeed(target.database, shipped, SEED_TABLES)
		).toThrow(/row count mismatch: stamp says 99, shipped tables hold 1 rows/u);
		expect(readRefRows(target.database)).toEqual([['old', 'Old label']]);
		target.client.close();
	});

	test('throws when the row count stamp is missing', () => {
		const shipped = writeShippedSeed(
			'seed-no-rowcount.db',

			[['a', 'Alpha']],
			SEED_SCHEMA_VERSION,
			null
		);
		const target = openTarget('target-no-rowcount.db');

		expect(() =>
			syncBundledSeed(target.database, shipped, SEED_TABLES)
		).toThrow(/no row count stamp/u);
		expect(readRefRows(target.database)).toEqual([['old', 'Old label']]);
		target.client.close();
	});

	test('throws when the stamped hash belongs to other content, leaving the installed seed untouched', () => {
		const good = writeShippedSeed('seed-v1.db', [['a', 'Alpha']]);
		const target = openTarget('target-tampered.db');
		syncBundledSeed(target.database, good, SEED_TABLES);
		const installedHash = canonicalSeedContentSha256(SEED_TABLES, () => [
			{ code: 'a', label: 'Alpha' },
		]);
		const tampered = writeShippedSeed(
			'seed-tampered.db',
			[['b', 'Beta']],
			SEED_SCHEMA_VERSION,
			undefined,
			false,
			installedHash
		);

		expect(() =>
			syncBundledSeed(target.database, tampered, SEED_TABLES)
		).toThrow(/content hash mismatch/u);
		expect(readRefRows(target.database)).toEqual([['a', 'Alpha']]);
		target.client.close();
	});

	test('a DETACH failure never masks the primary error', () => {
		const wrong = writeShippedSeed(
			'seed-wrong.db',

			[['x', 'Xray']],
			99
		);
		const target = openTarget('target-detach-mask.db');
		const wrapped = wrapWithStatementFailures(target.database, {
			detach: true,
		});

		expect(() => syncBundledSeed(wrapped.database, wrong, SEED_TABLES)).toThrow(
			/expected 1/u
		);
		expect(wrapped.detachAttempts()).toBe(1);
		expect(readRefRows(target.database)).toEqual([['old', 'Old label']]);
		target.client.close();
	});

	test('an ATTACH failure surfaces without attempting a DETACH', () => {
		const shipped = writeShippedSeed('seed-v1.db', [['a', 'Alpha']]);
		const target = openTarget('target-attach-fail.db');
		const wrapped = wrapWithStatementFailures(target.database, {
			attach: true,
		});

		expect(() =>
			syncBundledSeed(wrapped.database, shipped, SEED_TABLES)
		).toThrow('attach boom');
		expect(wrapped.detachAttempts()).toBe(0);
		expect(readRefRows(target.database)).toEqual([['old', 'Old label']]);
		target.client.close();
	});

	test('refuses a table name that is not a plain identifier', () => {
		const shipped = writeShippedSeed('seed-v1.db', [['a', 'Alpha']]);
		const target = openTarget('target-bad-name.db');

		expect(() =>
			syncBundledSeed(target.database, shipped, [
				{ columns: ['code'], name: 'x; DROP TABLE user_thing' },
			])
		).toThrow(/Invalid seed table name/u);
		target.client.close();
	});
});

describe('listTables completeness', () => {
	test('every shipped table is covered by the declared table list', () => {
		const shipped = writeShippedSeed('seed-v1.db', [['a', 'Alpha']]);
		const client = new Database(shipped, { readonly: true });
		const database = drizzle(client);
		database.run(sql`ATTACH DATABASE ${shipped} AS shipped_seed`);
		const shippedTables = listTables(database, 'shipped_seed').filter(
			(name) => name !== 'seed_meta'
		);
		database.run(sql`DETACH DATABASE shipped_seed`);
		const declared = SEED_TABLES.map((table) => table.name);
		for (const table of shippedTables) {
			expect(declared).toContain(table);
		}
		expect(shippedTables).toEqual(['example_ref']);
		client.close();
	});
});

describe('canonicalSeedContentSha256', () => {
	const TABLES: readonly SeedTable[] = [
		{ columns: ['code', 'n'], name: 't_ref' },
	];

	test('identical content in different row order hashes identically', () => {
		const forward = canonicalSeedContentSha256(TABLES, () => [
			{ code: 'b', n: 2 },
			{ code: 'a', n: 1 },
		]);
		const reversed = canonicalSeedContentSha256(TABLES, () => [
			{ code: 'a', n: 1 },
			{ code: 'b', n: 2 },
		]);

		expect(reversed).toBe(forward);
		expect(forward).toMatch(/^[0-9a-f]{64}$/u);
	});

	test('type tags keep 1, "1" and null distinct', () => {
		const asNumber = canonicalSeedContentSha256(TABLES, () => [
			{ code: 'a', n: 1 },
		]);
		const asString = canonicalSeedContentSha256(TABLES, () => [
			{ code: 'a', n: '1' },
		]);
		const asNull = canonicalSeedContentSha256(TABLES, () => [
			{ code: 'a', n: null },
		]);

		expect(new Set([asNumber, asString, asNull]).size).toBe(3);
	});

	test('refuses a value type outside the SQLite value set', () => {
		expect(() =>
			canonicalSeedContentSha256(TABLES, () => [{ code: 'a', n: { x: 1 } }])
		).toThrow(/Unsupported bundled seed value type/u);
	});
});
