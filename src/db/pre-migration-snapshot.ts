import { sql } from 'drizzle-orm';
import { Directory, File, Paths } from 'expo-file-system';
import { backupDatabaseSync, openDatabaseSync } from 'expo-sqlite';

import type { DatabaseHandle } from './database';
import { MIGRATION_TABLE, readPendingMigrations } from './migrate';
import {
	SNAPSHOT_PREFIX,
	SNAPSHOT_SUFFIX,
	shouldSnapshot,
	snapshotsToPrune,
} from './snapshot-decisions';

export { shouldSnapshot, snapshotsToPrune } from './snapshot-decisions';

/** The snapshot directory under the app's document files. */
const snapshotsDirectory = (): Directory =>
	new Directory(Paths.document, 'snapshots');

/** How many migrations have already run on this database. */
const readAppliedCount = (handle: DatabaseHandle): number => {
	const rows = handle.all<{ count: number }>(
		sql.raw(`SELECT COUNT(*) AS count FROM ${MIGRATION_TABLE}`)
	);
	return rows[0]?.count ?? 0;
};

/**
 * A consistent copy of the live database, taken through SQLite's online backup
 * API into memory and serialized. Copying the file directly would miss
 * committed WAL pages; this path includes them.
 */
const captureConsistentDatabase = (handle: DatabaseHandle): Uint8Array => {
	const memory = openDatabaseSync(':memory:');
	try {
		backupDatabaseSync({
			destDatabase: memory,
			sourceDatabase: handle.$client,
		});
		return memory.serializeSync();
	} finally {
		memory.closeSync();
	}
};

/** Deletes all but the newest snapshot files `snapshotsToPrune` keeps. */
const pruneSnapshots = (directory: Directory): void => {
	if (!directory.exists) {
		return;
	}
	const files = directory
		.list()
		.filter((entry): entry is File => entry instanceof File);
	const byName = new Map(files.map((file) => [file.name, file]));
	for (const name of snapshotsToPrune(files.map((file) => file.name))) {
		const expired = byName.get(name);
		if (!expired) {
			continue;
		}
		try {
			expired.delete();
		} catch (warning) {
			console.warn('Failed to prune a pre-migration snapshot', warning);
		}
	}
};

/**
 * Writes a safety snapshot right before an upgrade applies its migrations.
 *
 * A fresh install has no prior data and is skipped; only a database that has
 * already recorded migrations gets the recovery point. The snapshot is
 * database-only because the schema may still be older than the incoming
 * migrations. Best effort: a snapshot that cannot be written is warned about
 * and never blocks the upgrade, because the migrations themselves roll back
 * on failure. This function never throws.
 */
export const snapshotBeforeMigrations = async (
	handle: DatabaseHandle
): Promise<void> => {
	try {
		if (
			!shouldSnapshot(
				readPendingMigrations(handle).length,
				readAppliedCount(handle)
			)
		) {
			return;
		}

		const directory = snapshotsDirectory();
		if (!directory.exists) {
			directory.create({ idempotent: true, intermediates: true });
		}

		const bytes = captureConsistentDatabase(handle);
		const stamp = new Date().toISOString().replace(/:/gu, '-');
		const target = new File(
			directory,
			`${SNAPSHOT_PREFIX}${stamp}${SNAPSHOT_SUFFIX}`
		);
		if (target.exists) {
			target.delete();
		}
		await target.write(bytes);

		pruneSnapshots(directory);
	} catch (warning) {
		console.warn('Failed to write a pre-migration Tabi snapshot', warning);
	}
};
