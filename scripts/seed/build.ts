/// <reference types="bun" />
import { Database } from 'bun:sqlite';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
	SEED_META_KEYS,
	SEED_META_TABLE,
	SEED_SCHEMA_VERSION,
} from '../../optional/bundled-seed/bundled-seed';

/** The stamp written into a built seed database and checked at install time. */
export type SeedStamp = {
	contentSha256: string;
	rowCount: number;
	schemaVersion: number;
};

/** Everything needed to build one shipped seed database file. */
export type BuildSeedOptions = {
	insert: (database: Database) => void;
	outPath: string;
	schemaSql: readonly string[];
	stamp: SeedStamp;
};

/** Removes a database file and its journal/WAL siblings, if any exist. */
const removeWithSiblings = (path: string): void => {
	for (const suffix of ['', '-journal', '-wal', '-shm']) {
		rmSync(`${path}${suffix}`, { force: true });
	}
};

/**
 * Builds a stamped seed database at `outPath`.
 *
 * The database is written to a temporary sibling file first, vacuumed so no
 * freelist bloat ships, stamped with `seed_meta` (schema, content hash, row
 * count), then atomically renamed over `outPath`. Journal siblings of both
 * the temp and final paths are cleaned up, so a build never leaves a stray
 * `-journal` behind. On failure the temp file is removed and the error
 * propagates; `outPath` is left untouched.
 */
export const buildSeedDatabase = (options: BuildSeedOptions): SeedStamp => {
	const { insert, outPath, schemaSql, stamp } = options;
	mkdirSync(dirname(outPath), { recursive: true });
	const tempPath = `${outPath}.tmp-${process.pid}`;
	removeWithSiblings(tempPath);

	const database = new Database(tempPath);
	try {
		database.exec('PRAGMA journal_mode = DELETE;');
		for (const statement of schemaSql) {
			database.exec(statement);
		}
		insert(database);
		database.exec(
			`CREATE TABLE IF NOT EXISTS ${SEED_META_TABLE} (key text PRIMARY KEY NOT NULL, value text NOT NULL);`
		);
		const insertStamp = database.query(
			'INSERT OR REPLACE INTO seed_meta (key, value) VALUES (?, ?)'
		);
		insertStamp.run(SEED_META_KEYS.schema, String(stamp.schemaVersion));
		insertStamp.run(SEED_META_KEYS.contentSha256, stamp.contentSha256);
		insertStamp.run(SEED_META_KEYS.rowCount, String(stamp.rowCount));
		database.exec('VACUUM;');
		database.close();
	} catch (error) {
		database.close();
		removeWithSiblings(tempPath);
		throw error;
	}

	removeWithSiblings(outPath);
	renameSync(tempPath, outPath);
	removeWithSiblings(tempPath);
	return stamp;
};

/**
 * Builds the example fixture seed this module ships for tests and demos.
 *
 * The content hash is a placeholder for example data: a real adopter
 * computes the hash from the source rows (e.g. `sha256sum` of the input CSV)
 * and passes it in `stamp`.
 */
export const buildExampleSeedDatabase = (outPath: string): SeedStamp =>
	buildSeedDatabase({
		insert: (database) => {
			const insertRow = database.query(
				'INSERT INTO example_ref (code, label) VALUES (?, ?)'
			);
			insertRow.run('example', 'Example bundled row');
		},
		outPath,
		schemaSql: [
			'CREATE TABLE example_ref (code text PRIMARY KEY NOT NULL, label text NOT NULL);',
		],
		stamp: {
			contentSha256: 'example-seed-v1',
			rowCount: 1,
			schemaVersion: SEED_SCHEMA_VERSION,
		},
	});

if (import.meta.main) {
	const outPath = join(import.meta.dir, 'fixtures', 'example.db');
	if (existsSync(outPath)) {
		rmSync(outPath, { force: true });
	}
	const stamp = buildExampleSeedDatabase(outPath);
	console.log(
		`Built ${outPath} (schema ${stamp.schemaVersion}, ${stamp.rowCount} row(s), content ${stamp.contentSha256})`
	);
}
