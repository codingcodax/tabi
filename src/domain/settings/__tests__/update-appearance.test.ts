import { describe, expect, it } from 'bun:test';

import { openTestDatabase } from '@/db/__tests__/support/test-database';
import { ensureSettingsRow, readSettings } from '@/db/queries/settings';
import type { Appearance } from '@/db/schema/settings';

import type { SettingsErrorCode } from '../errors';
import { SettingsError } from '../errors';
import { updateAppearance } from '../update-appearance';

/** Runs `run` and returns what it threw; fails the test if it did not throw. */
const thrownError = (run: () => unknown): unknown => {
	try {
		run();
	} catch (error) {
		return error;
	}
	throw new Error('Expected the call to throw');
};

/** Expects `run` to refuse with a `SettingsError` carrying `code`. */
const expectSettingsError = (
	run: () => unknown,
	code: SettingsErrorCode
): void => {
	const error = thrownError(run);
	expect(error).toBeInstanceOf(SettingsError);
	expect((error as SettingsError).code).toBe(code);
};

describe('updateAppearance', () => {
	it('stores the appearance and moves updated_at only', () => {
		const handle = openTestDatabase();
		ensureSettingsRow(handle.database, '2024-03-01T10:00:00.000Z');

		const updated = updateAppearance(handle.database, {
			appearance: 'dark',
			now: new Date('2024-03-02T11:30:00.000Z'),
		});

		expect(updated).toEqual({
			appearance: 'dark',
			id: 'singleton',
			locale: 'es-MX',
			updatedAt: '2024-03-02T11:30:00.000Z',
			welcomeCompletedAt: null,
		});
		expect(readSettings(handle.database)).toEqual(updated);

		handle.close();
	});

	it('refuses when the settings row does not exist', () => {
		const handle = openTestDatabase();

		expectSettingsError(
			() =>
				updateAppearance(handle.database, {
					appearance: 'light',
					now: new Date('2024-03-01T10:00:00.000Z'),
				}),
			'settingsNotFound'
		);

		handle.close();
	});

	it('refuses an appearance the app does not ship and writes nothing', () => {
		const handle = openTestDatabase();
		const before = ensureSettingsRow(
			handle.database,
			'2024-03-01T10:00:00.000Z'
		);

		expectSettingsError(
			() =>
				updateAppearance(handle.database, {
					appearance: 'sepia' as Appearance,
					now: new Date('2024-03-02T11:30:00.000Z'),
				}),
			'invalidAppearance'
		);
		expect(readSettings(handle.database)).toEqual(before);

		handle.close();
	});
});
