import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';
import { Platform } from 'react-native';

import type { DatabaseHandle } from './database';
import { applyConnectionPragmas } from './pragmas';
import { schema } from './schema';

/** The persisted database file name; the app owns exactly one. */
export const DATABASE_NAME = 'app.db';

/** Closes a handle's connection; a failure is logged, never thrown. */
export const closeDatabase = (handle: DatabaseHandle): void => {
	try {
		handle.$client.closeSync();
	} catch (warning) {
		console.warn('Failed to close the Tabi database', warning);
	}
};

/**
 * Opens the persisted Tabi database connection without running migrations.
 *
 * Everything the app relies on is established here: foreign keys are enforced,
 * native builds use WAL, and the change listener that powers reactive reads is
 * on. Migrations are applied separately so a caller can take a safety snapshot
 * of an existing database before an upgrade touches it.
 */
export const openDatabaseClient = (): DatabaseHandle => {
	const client = openDatabaseSync(DATABASE_NAME, {
		enableChangeListener: true,
	});

	try {
		applyConnectionPragmas((statement) => client.execSync(statement), {
			native: Platform.OS !== 'web',
		});

		return drizzle(client, { schema });
	} catch (error) {
		try {
			client.closeSync();
		} catch (warning) {
			console.warn('Failed to close the Tabi database', warning);
		}
		throw error;
	}
};
