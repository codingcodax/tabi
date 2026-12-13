import { describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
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

		for (const table of Object.values(schema)) {
			const config = getTableConfig(table);
			expect(readColumns(handle, config.name).sort()).toEqual(
				config.columns.map((column) => column.name).sort()
			);

			const indexes = handle.database.all<{ name: string }>(
				sql.raw(`PRAGMA index_list(${config.name})`)
			);
			for (const index of config.indexes) {
				expect(indexes.map((row) => row.name)).toContain(index.config.name);
			}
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
