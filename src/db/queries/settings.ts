import { eq } from 'drizzle-orm';

import type { Database } from '@/db/database';
import type { AppSettings } from '@/db/schema/settings';
import { appSettings, SETTINGS_ID } from '@/db/schema/settings';

/** The singleton settings row, as a reactive query. */
export const settingsQuery = (database: Database) =>
	database
		.select()
		.from(appSettings)
		.where(eq(appSettings.id, SETTINGS_ID))
		.limit(1);

/** Reads the settings row directly, for synchronous callers and tests. */
export const readSettings = (database: Database): AppSettings | undefined =>
	settingsQuery(database).get();

/**
 * Ensures the singleton settings row exists, inserting it with column defaults
 * on first run. Re-running never overwrites a row that is already there.
 */
export const ensureSettingsRow = (
	database: Database,
	now: string = new Date().toISOString()
): AppSettings => {
	database
		.insert(appSettings)
		.values({ id: SETTINGS_ID, updatedAt: now })
		.onConflictDoNothing()
		.run();

	const settings = readSettings(database);
	if (!settings) {
		throw new Error('Settings row missing after ensureSettingsRow');
	}
	return settings;
};
