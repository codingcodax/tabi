import { eq } from 'drizzle-orm';

import type { Database } from '@/db/database';
import { readSettings } from '@/db/queries/settings';
import type { Appearance, AppSettings } from '@/db/schema/settings';
import { APPEARANCES, appSettings, SETTINGS_ID } from '@/db/schema/settings';

import { SettingsError } from './errors';

export type UpdateAppearanceInput = {
	appearance: Appearance;
	/** Injectable for deterministic tests. */
	now?: Date;
};

/** Narrows a stored or typed value to an appearance the app ships. */
export const isAppearance = (value: unknown): value is Appearance =>
	typeof value === 'string' &&
	(APPEARANCES as readonly string[]).includes(value);

/**
 * Persists the app's appearance preference on the singleton settings row.
 *
 * `system` follows the device; `light` and `dark` pin one mode. The value is
 * validated before the write so the shell can never be told to apply a theme
 * the app does not ship, and the read-check-update runs in one transaction so
 * a missing row refuses the write instead of silently doing nothing.
 */
export const updateAppearance = (
	database: Database,
	input: UpdateAppearanceInput
): AppSettings => {
	if (!isAppearance(input.appearance)) {
		throw new SettingsError('invalidAppearance');
	}

	const nowIso = (input.now ?? new Date()).toISOString();

	return database.transaction((tx): AppSettings => {
		if (!readSettings(tx)) {
			throw new SettingsError('settingsNotFound');
		}

		tx.update(appSettings)
			.set({ appearance: input.appearance, updatedAt: nowIso })
			.where(eq(appSettings.id, SETTINGS_ID))
			.run();

		const updated = readSettings(tx);
		if (!updated) {
			throw new SettingsError('settingsNotFound');
		}
		return updated;
	});
};
