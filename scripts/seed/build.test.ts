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
				schemaVersion: SEED_SCHEMA_VERSION,
			},
		});

		expect(stamp.contentSha256).toMatch(/^[0-9a-f]{64}$/u);
		expect(stamp.rowCount).toBe(1);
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
			{ key: SEED_META_KEYS.contentSha256, value: stamp.contentSha256 },
			{ key: SEED_META_KEYS.rowCount, value: '1' },
			{ key: SEED_META_KEYS.schema, value: String(SEED_SCHEMA_VERSION) },
		]);
		client.close();
	});

	test('identical content inserted in a different order gets an identical computed stamp', () => {
		const schemaSql = [
			'CREATE TABLE example_ref (code text PRIMARY KEY NOT NULL, label text NOT NULL);',
		];
		const forward = buildSeedDatabase({
			insert: (database) => {
				database.exec(
					"INSERT INTO example_ref (code, label) VALUES ('a', 'Alpha'), ('b', 'Beta');"
				);
			},
			outPath: join(directory, 'deterministic-forward.db'),
			schemaSql,
			stamp: { schemaVersion: SEED_SCHEMA_VERSION },
		});
		const reversed = buildSeedDatabase({
			insert: (database) => {
				database.exec(
					"INSERT INTO example_ref (code, label) VALUES ('b', 'Beta'), ('a', 'Alpha');"
				);
			},
			outPath: join(directory, 'deterministic-reversed.db'),
			schemaSql,
			stamp: { schemaVersion: SEED_SCHEMA_VERSION },
		});

		expect(reversed).toEqual(forward);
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
