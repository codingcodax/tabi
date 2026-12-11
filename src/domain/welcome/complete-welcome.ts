import { eq } from 'drizzle-orm';

import type { Database } from '@/db/database';
import { readSettings } from '@/db/queries/settings';
import type { Appearance, AppSettings } from '@/db/schema/settings';
import { appSettings, SETTINGS_ID } from '@/db/schema/settings';
import { SettingsError } from '@/domain/settings/errors';
import { isAppearance } from '@/domain/settings/update-appearance';

import { WelcomeError } from './errors';

export type CompleteWelcomeInput = {
	appearance?: Appearance;
	/** Injectable for deterministic tests. */
	now?: Date;
};

/**
 * Marks the welcome flow completed on the singleton settings row.
 *
 * Completion is one-way: a row that already carries `welcome_completed_at`
 * refuses a second completion so a replayed welcome screen can never move
 * the recorded instant. An appearance chosen during welcome is stored in
 * the same write; omitting it leaves the stored preference untouched. The
 * read-check-update runs in one transaction.
 */
export const completeWelcome = (
	database: Database,
	input: CompleteWelcomeInput = {}
): AppSettings => {
	if (input.appearance !== undefined && !isAppearance(input.appearance)) {
		throw new SettingsError('invalidAppearance');
	}

	const nowIso = (input.now ?? new Date()).toISOString();

	return database.transaction((tx): AppSettings => {
		const settings = readSettings(tx);
		if (!settings) {
			throw new WelcomeError('settingsNotFound');
		}
		if (settings.welcomeCompletedAt !== null) {
			throw new WelcomeError('alreadyCompleted');
		}

		tx.update(appSettings)
			.set({
				...(input.appearance === undefined
					? {}
					: { appearance: input.appearance }),
				updatedAt: nowIso,
				welcomeCompletedAt: nowIso,
			})
			.where(eq(appSettings.id, SETTINGS_ID))
			.run();

		const updated = readSettings(tx);
		if (!updated) {
			throw new WelcomeError('settingsNotFound');
		}
		return updated;
	});
};
