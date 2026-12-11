import { describe, expect, it } from 'bun:test';

import { openTestDatabase } from '@/db/__tests__/support/test-database';
import { ensureSettingsRow, readSettings } from '@/db/queries/settings';
import { appSettings, SETTINGS_ID } from '@/db/schema/settings';

describe('settings', () => {
	it('inserts the singleton row with defaults on first run', () => {
		const handle = openTestDatabase();

		const settings = ensureSettingsRow(
			handle.database,
			'2024-03-01T00:00:00.000Z'
		);

		expect(settings).toEqual({
			appearance: 'system',
			id: SETTINGS_ID,
			locale: 'es-MX',
			updatedAt: '2024-03-01T00:00:00.000Z',
			welcomeCompletedAt: null,
		});
		expect(readSettings(handle.database)).toEqual(settings);

		handle.close();
	});

	it('is idempotent and never overwrites the existing row', () => {
		const handle = openTestDatabase();

		const first = ensureSettingsRow(
			handle.database,
			'2024-03-01T00:00:00.000Z'
		);
		const second = ensureSettingsRow(
			handle.database,
			'2024-03-02T00:00:00.000Z'
		);

		expect(second).toEqual(first);
		expect(handle.database.select().from(appSettings).all()).toHaveLength(1);

		handle.close();
	});
});
