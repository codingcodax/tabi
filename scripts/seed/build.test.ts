import { Database } from 'bun:sqlite';
import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
	SEED_META_KEYS,
	SEED_SCHEMA_VERSION,
} from '../../optional/bundled-seed/bundled-seed';
import { buildSeedDatabase } from './build';

const directory = mkdtempSync(join(tmpdir(), 'tabi-seed-build-'));

afterAll(() => {
	rmSync(directory, { force: true, recursive: true });
});

describe('buildSeedDatabase', () => {
	test('writes the schema, rows and stamp, leaving no journal siblings', () => {
		const outPath = join(directory, 'built.db');
		const stamp = buildSeedDatabase({
			insert: (database) => {
				database.exec(
					"INSERT INTO example_ref (code, label) VALUES ('a', 'Alpha');"
				);
			},
			outPath,
			schemaSql: [
				'CREATE TABLE example_ref (code text PRIMARY KEY NOT NULL, label text NOT NULL);',
			],
			stamp: {
				contentSha256: 'hash-built',
				rowCount: 1,
				schemaVersion: SEED_SCHEMA_VERSION,
			},
		});

		expect(stamp.contentSha256).toBe('hash-built');
		expect(existsSync(`${outPath}-journal`)).toBe(false);
		expect(existsSync(`${outPath}-wal`)).toBe(false);

		const client = new Database(outPath, { readonly: true });
		const rows = client.query('SELECT code, label FROM example_ref').all() as {
			code: string;
			label: string;
		}[];
		expect(rows).toEqual([{ code: 'a', label: 'Alpha' }]);
		const meta = client
			.query('SELECT key, value FROM seed_meta ORDER BY key')
			.all() as { key: string; value: string }[];
		expect(meta).toEqual([
			{ key: SEED_META_KEYS.contentSha256, value: 'hash-built' },
			{ key: SEED_META_KEYS.rowCount, value: '1' },
			{ key: SEED_META_KEYS.schema, value: String(SEED_SCHEMA_VERSION) },
		]);
		client.close();
	});

	test('leaves the previous file untouched when insert throws', () => {
		const outPath = join(directory, 'kept.db');
		buildSeedDatabase({
			insert: (database) => {
				database.exec(
					"INSERT INTO example_ref (code, label) VALUES ('old', 'Old');"
				);
			},
			outPath,
			schemaSql: [
				'CREATE TABLE example_ref (code text PRIMARY KEY NOT NULL, label text NOT NULL);',
			],
			stamp: {
				contentSha256: 'hash-old',
				rowCount: 1,
				schemaVersion: SEED_SCHEMA_VERSION,
			},
		});

		expect(() =>
			buildSeedDatabase({
				insert: () => {
					throw new Error('boom');
				},
				outPath,
				schemaSql: ['CREATE TABLE example_ref (code text PRIMARY KEY);'],
				stamp: {
					contentSha256: 'hash-new',
					rowCount: 0,
					schemaVersion: SEED_SCHEMA_VERSION,
				},
			})
		).toThrow('boom');

		const client = new Database(outPath, { readonly: true });
		const rows = client.query('SELECT code FROM example_ref').all() as {
			code: string;
		}[];
		expect(rows).toEqual([{ code: 'old' }]);
		client.close();
	});
});
