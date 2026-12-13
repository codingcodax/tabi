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
});
