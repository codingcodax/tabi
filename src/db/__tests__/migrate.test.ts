import { describe, expect, it } from 'bun:test';
import { SQL, StringChunk, sql } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/sqlite-core';

import {
	createTestDatabaseFile,
	openRawTestDatabase,
	openTestDatabase,
} from '@/db/__tests__/support/test-database';
import {
	applyMigrations,
	MIGRATION_TABLE,
	readPendingMigrations,
} from '@/db/migrate';
import type { Migration } from '@/db/migrations';
import { MIGRATIONS } from '@/db/migrations';
import { ensureSettingsRow } from '@/db/queries/settings';
import { schema } from '@/db/schema';
import { appSettings } from '@/db/schema/settings';

/** The ids recorded as applied, in row order. */
const readMigrationIds = (database: ReturnType<typeof openTestDatabase>) =>
	database.database
		.all<{ id: string }>(sql.raw(`SELECT id FROM ${MIGRATION_TABLE}`))
		.map((row) => row.id);

/** The physical column names of a migrated table. */
const readColumns = (
	database: ReturnType<typeof openTestDatabase>,
	table: string
) =>
	database.database
		.all<{ name: string }>(sql.raw(`PRAGMA table_info(${table})`))
		.map((row) => row.name);

/** A `PRAGMA table_info` row. */
type TableInfoRow = {
	cid: number;
	dflt_value: string | null;
	name: string;
	notnull: number;
	pk: number;
	type: string;
};

/** The `PRAGMA table_info` rows of a migrated table. */
const readTableInfo = (
	database: ReturnType<typeof openTestDatabase>,
	table: string
) =>
	database.database.all<TableInfoRow>(sql.raw(`PRAGMA table_info(${table})`));

/** The `sqlite_master.sql` text stored for an object name, if any. */
const readMasterSql = (
	database: ReturnType<typeof openTestDatabase>,
	name: string
) =>
	database.database.all<{ sql: string | null }>(
		sql`SELECT sql FROM sqlite_master WHERE name = ${name}`
	)[0]?.sql ?? null;

/** The literal text fragments of a Drizzle `SQL` expression, joined in order. */
const sqlLiteralText = (chunks: SQL['queryChunks']): string =>
	chunks
		.map((chunk): string => {
			if (typeof chunk === 'string') {
				return chunk;
			}
			if (Array.isArray(chunk)) {
				return sqlLiteralText(chunk);
			}
			if (chunk instanceof StringChunk) {
				return chunk.value.join('');
			}
			if (chunk instanceof SQL) {
				return sqlLiteralText(chunk.queryChunks);
			}
			return '';
		})
		.join('');

/** The `COLLATE` names in a SQL fragment, upper-cased and sorted. */
const readCollations = (fragment: string) =>
	(fragment.match(/collate\s+["'`[]?[A-Za-z0-9_]+/giu) ?? [])
		.map((match) =>
			match
				.replace(/.*collate\s+["'`[]?/iu, '')
				.replace(/["'`\]]/gu, '')
				.toUpperCase()
		)
		.sort();

/** The `dflt_value` a Drizzle column should produce in `table_info`. */
const expectedDfltValue = (
	column: ReturnType<typeof getTableConfig>['columns'][number]
): string | null => {
	if (!column.hasDefault || column.default === undefined) {
		return null;
	}
	if (typeof column.default === 'string') {
		return `'${column.default.replaceAll("'", "''")}'`;
	}
	if (
		typeof column.default === 'number' ||
		typeof column.default === 'bigint'
	) {
		return String(column.default);
	}
	if (typeof column.default === 'boolean') {
		return column.default ? '1' : '0';
	}
	if (column.default instanceof SQL) {
		return sqlLiteralText(column.default.queryChunks)
			.trim()
			.replace(/\s+/gu, ' ');
	}
	return null;
};

/** The connection's `PRAGMA foreign_keys` value (1 enabled, 0 disabled). */
const readForeignKeysPragma = (
	database: ReturnType<typeof openTestDatabase>['database']
) =>
	database.all<{ foreign_keys: number }>(sql.raw('PRAGMA foreign_keys'))[0]
		?.foreign_keys;

/** Migration creating a parent/child fixture where the child references the parent. */
const FK_SETUP_MIGRATION: Migration = {
	id: '0000_fk_setup',
	statements: [
		'CREATE TABLE test_parent (id text PRIMARY KEY NOT NULL, name text NOT NULL)',
		'CREATE TABLE test_child (id text PRIMARY KEY NOT NULL, parent_id text NOT NULL REFERENCES test_parent(id))',
	],
};

/**
 * Opens a raw database, applies the parent/child setup, and inserts a matching
 * parent and child row — the state a table-rebuild migration starts from.
 */
const openFkFixtureDatabase = () => {
	const handle = openRawTestDatabase();
	applyMigrations(handle.database, [FK_SETUP_MIGRATION]);
	handle.database.run(
		sql.raw("INSERT INTO test_parent (id, name) VALUES ('parent-1', 'one')")
	);
	handle.database.run(
		sql.raw(
			"INSERT INTO test_child (id, parent_id) VALUES ('child-1', 'parent-1')"
		)
	);
	return handle;
};

/** Flagged migration rebuilding `test_parent` with an added column. */
const FK_REBUILD_MIGRATION: Migration = {
	id: '0001_rebuild_parent',
	disableForeignKeys: true,
	statements: [
		'CREATE TABLE test_parent_new (id text PRIMARY KEY NOT NULL, name text NOT NULL, extra text)',
		'INSERT INTO test_parent_new (id, name) SELECT id, name FROM test_parent',
		'DROP TABLE test_parent',
		'ALTER TABLE test_parent_new RENAME TO test_parent',
	],
};

/** The table names present in `sqlite_master`. */
const readTableNames = (database: ReturnType<typeof openTestDatabase>) =>
	database.database
		.all<{ name: string }>(
			sql.raw("SELECT name FROM sqlite_master WHERE type = 'table'")
		)
		.map((row) => row.name);

describe('migrations', () => {
	it('creates every schema table on a fresh database', () => {
		const handle = openTestDatabase();

		const tables = readTableNames(handle);
		for (const table of Object.values(schema)) {
			expect(tables).toContain(getTableConfig(table).name);
		}
		expect(readMigrationIds(handle)).toEqual(
			MIGRATIONS.map((migration) => migration.id)
		);

		handle.close();
	});

	it('matches the Drizzle schema modules it was generated from', () => {
		const handle = openTestDatabase();

		const schemaTableNames = Object.values(schema).map(
			(table) => getTableConfig(table).name
		);
		expect(
			readTableNames(handle)
				.filter((name) => !name.startsWith('sqlite_'))
				.sort()
		).toEqual([...schemaTableNames, MIGRATION_TABLE].sort());

		for (const table of Object.values(schema)) {
			const config = getTableConfig(table);

			const primaryKeyColumns =
				config.primaryKeys.length > 0
					? config.primaryKeys.flatMap((primaryKey) => primaryKey.columns)
					: config.columns.filter((column) => column.primary);
			const expectedColumns = config.columns
				.map((column) => ({
					dflt_value: expectedDfltValue(column),
					name: column.name,
					notnull: column.notNull ? 1 : 0,
					pk:
						primaryKeyColumns.findIndex(
							(primaryKey) => primaryKey.name === column.name
						) + 1,
					type: column.getSQLType().toLowerCase(),
				}))
				.sort((a, b) => a.name.localeCompare(b.name));
			const actualColumns = readTableInfo(handle, config.name)
				.map((row) => ({
					dflt_value: row.dflt_value,
					name: row.name,
					notnull: row.notnull,
					pk: row.pk,
					type: row.type.toLowerCase(),
				}))
				.sort((a, b) => a.name.localeCompare(b.name));
			expect(actualColumns).toEqual(expectedColumns);

			const actualIndexes = handle.database
				.all<{ name: string; origin: string; unique: number }>(
					sql.raw(`PRAGMA index_list(${config.name})`)
				)
				.filter((row) => row.origin === 'c')
				.map((row) => ({ name: row.name, unique: row.unique === 1 }))
				.sort((a, b) => a.name.localeCompare(b.name));
			const expectedIndexes = config.indexes
				.map((index) => ({
					name: index.config.name,
					unique: index.config.unique,
				}))
				.sort((a, b) => a.name.localeCompare(b.name));
			expect(actualIndexes).toEqual(expectedIndexes);

			for (const index of config.indexes) {
				const expectedCollations = index.config.columns
					.flatMap((column) =>
						column instanceof SQL
							? readCollations(sqlLiteralText(column.queryChunks))
							: []
					)
					.sort();
				expect(
					readCollations(readMasterSql(handle, index.config.name) ?? '')
				).toEqual(expectedCollations);
			}

			const expectedForeignKeys = config.foreignKeys
				.flatMap((foreignKey) => {
					const reference = foreignKey.reference();
					return reference.columns.map((column, position) => ({
						from: column.name,
						on_delete: (foreignKey.onDelete ?? 'no action').toUpperCase(),
						on_update: (foreignKey.onUpdate ?? 'no action').toUpperCase(),
						table: getTableConfig(reference.foreignTable).name,
						to: reference.foreignColumns[position]?.name ?? null,
					}));
				})
				.sort((a, b) => a.from.localeCompare(b.from));
			const actualForeignKeys = handle.database
				.all<{
					from: string;
					on_delete: string;
					on_update: string;
					table: string;
					to: string;
				}>(sql.raw(`PRAGMA foreign_key_list(${config.name})`))
				.map((row) => ({
					from: row.from,
					on_delete: row.on_delete,
					on_update: row.on_update,
					table: row.table,
					to: row.to,
				}))
				.sort((a, b) => a.from.localeCompare(b.from));
			expect(actualForeignKeys).toEqual(expectedForeignKeys);

			const tableSql = readMasterSql(handle, config.name) ?? '';
			expect(tableSql.match(/\bcheck\s*\(/giu)?.length ?? 0).toBe(
				config.checks.length
			);
		}

		handle.close();
	});

	it('enables foreign keys, and WAL on a file-backed database', () => {
		const memory = openTestDatabase();
		const foreignKeys = memory.database.all<{ foreign_keys: number }>(
			sql.raw('PRAGMA foreign_keys')
		);
		expect(foreignKeys[0]?.foreign_keys).toBe(1);
		memory.close();

		const { cleanup, path } = createTestDatabaseFile();
		const file = openTestDatabase(path);
		const journal = file.database.all<Record<string, unknown>>(
			sql.raw('PRAGMA journal_mode')
		);
		expect(Object.values(journal[0] ?? {})).toContain('wal');
		file.close();
		cleanup();
	});

	it('is idempotent when run again', () => {
		const handle = openTestDatabase();
		applyMigrations(handle.database, MIGRATIONS);

		expect(readPendingMigrations(handle.database)).toEqual([]);
		expect(readMigrationIds(handle)).toEqual(
			MIGRATIONS.map((migration) => migration.id)
		);

		handle.close();
	});

	it('refuses a database with migrations newer than the bundled set', () => {
		const handle = openTestDatabase();

		handle.database.run(
			sql`INSERT INTO ${sql.raw(MIGRATION_TABLE)} (id, applied_at) VALUES (${'0002_future'}, ${'2026-01-01T00:00:00.000Z'})`
		);

		expect(() => readPendingMigrations(handle.database)).toThrow('0002_future');
		expect(() => applyMigrations(handle.database)).toThrow('0002_future');

		handle.close();
	});

	it('rolls a failed migration back and recovers on retry without erasing data', () => {
		const { cleanup, path } = createTestDatabaseFile();
		const handle = openRawTestDatabase(path);

		applyMigrations(handle.database, MIGRATIONS);
		const existing = ensureSettingsRow(
			handle.database,
			'2024-03-01T00:00:00.000Z'
		);

		const broken: readonly Migration[] = [
			...MIGRATIONS,
			{ id: '0001_broken', statements: ['CREATE TABLE broken ('] },
		];
		expect(() => applyMigrations(handle.database, broken)).toThrow();

		// The failure is not recorded, the existing record survives, and nothing
		// about the database was reset.
		expect(readMigrationIds(handle)).toEqual(
			MIGRATIONS.map((migration) => migration.id)
		);
		expect(handle.database.select().from(appSettings).all()).toEqual([
			existing,
		]);

		// Retrying with a corrected migration is what recovery does.
		applyMigrations(handle.database, [
			...MIGRATIONS,
			{
				id: '0001_note',
				statements: ['ALTER TABLE app_settings ADD COLUMN note text'],
			},
		]);
		expect(readColumns(handle, 'app_settings')).toContain('note');
		expect(handle.database.select().from(appSettings).all()).toHaveLength(1);

		handle.close();
		cleanup();
	});

	it('applies a flagged rebuild, preserves parent and child data, and restores foreign keys', () => {
		const handle = openFkFixtureDatabase();

		applyMigrations(handle.database, [
			FK_SETUP_MIGRATION,
			FK_REBUILD_MIGRATION,
		]);

		expect(readMigrationIds(handle)).toEqual([
			FK_SETUP_MIGRATION.id,
			FK_REBUILD_MIGRATION.id,
		]);
		expect(readColumns(handle, 'test_parent')).toContain('extra');
		expect(
			handle.database.all<{ id: string; name: string }>(
				sql.raw('SELECT id, name FROM test_parent')
			)
		).toEqual([{ id: 'parent-1', name: 'one' }]);
		expect(
			handle.database.all<{ id: string; parent_id: string }>(
				sql.raw('SELECT id, parent_id FROM test_child')
			)
		).toEqual([{ id: 'child-1', parent_id: 'parent-1' }]);
		expect(readForeignKeysPragma(handle.database)).toBe(1);

		handle.close();
	});

	it('rejects a flagged migration that inserts a child referencing a missing parent', () => {
		const handle = openFkFixtureDatabase();
		const orphan: Migration = {
			id: '0001_orphan_child',
			disableForeignKeys: true,
			statements: [
				"INSERT INTO test_child (id, parent_id) VALUES ('child-orphan', 'missing')",
			],
		};

		// Foreign keys are off while the flagged migration runs, so only the
		// runner's post-rebuild check can catch the orphan.
		expect(() =>
			applyMigrations(handle.database, [FK_SETUP_MIGRATION, orphan])
		).toThrow(/foreign_key_check|foreign key/iu);
		expect(readMigrationIds(handle)).toEqual([FK_SETUP_MIGRATION.id]);
		expect(
			handle.database.all<{ id: string }>(
				sql.raw("SELECT id FROM test_child WHERE id = 'child-orphan'")
			)
		).toEqual([]);
		expect(readForeignKeysPragma(handle.database)).toBe(1);

		handle.close();
	});

	it('restores foreign keys and surfaces the original error when a flagged migration fails', () => {
		const handle = openFkFixtureDatabase();
		const broken: Migration = {
			id: '0001_broken_rebuild',
			disableForeignKeys: true,
			statements: ['CREATE TABLE broken ('],
		};

		expect(() =>
			applyMigrations(handle.database, [FK_SETUP_MIGRATION, broken])
		).toThrow();
		expect(readMigrationIds(handle)).toEqual([FK_SETUP_MIGRATION.id]);
		expect(readForeignKeysPragma(handle.database)).toBe(1);

		handle.close();
	});
});
