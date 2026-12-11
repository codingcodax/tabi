import { describe, expect, it } from 'bun:test';

import { openTestDatabase } from '@/db/__tests__/support/test-database';
import { ensureSettingsRow, readSettings } from '@/db/queries/settings';

import { completeWelcome } from '../complete-welcome';
import type { WelcomeErrorCode } from '../errors';
import { WelcomeError } from '../errors';

/** Runs `run` and returns what it threw; fails the test if it did not throw. */
const thrownError = (run: () => unknown): unknown => {
	try {
		run();
	} catch (error) {
		return error;
	}
	throw new Error('Expected the call to throw');
};

/** Expects `run` to refuse with a `WelcomeError` carrying `code`. */
const expectWelcomeError = (
	run: () => unknown,
	code: WelcomeErrorCode
): void => {
	const error = thrownError(run);
	expect(error).toBeInstanceOf(WelcomeError);
	expect((error as WelcomeError).code).toBe(code);
};

describe('completeWelcome', () => {
	it('records completion and applies the chosen appearance', () => {
		const handle = openTestDatabase();
		ensureSettingsRow(handle.database, '2024-03-01T10:00:00.000Z');

		const updated = completeWelcome(handle.database, {
			appearance: 'dark',
			now: new Date('2024-03-02T11:30:00.000Z'),
		});

		expect(updated).toEqual({
			appearance: 'dark',
			id: 'singleton',
			locale: 'es-MX',
			updatedAt: '2024-03-02T11:30:00.000Z',
			welcomeCompletedAt: '2024-03-02T11:30:00.000Z',
		});
		expect(readSettings(handle.database)).toEqual(updated);

		handle.close();
	});

	it('keeps the stored appearance when none is chosen', () => {
		const handle = openTestDatabase();
		ensureSettingsRow(handle.database, '2024-03-01T10:00:00.000Z');

		const updated = completeWelcome(handle.database, {
			now: new Date('2024-03-02T11:30:00.000Z'),
		});

		expect(updated.appearance).toBe('system');
		expect(updated.welcomeCompletedAt).toBe('2024-03-02T11:30:00.000Z');

		handle.close();
	});

	it('refuses a second completion and leaves the row unchanged', () => {
		const handle = openTestDatabase();
		ensureSettingsRow(handle.database, '2024-03-01T10:00:00.000Z');
		const first = completeWelcome(handle.database, {
			now: new Date('2024-03-02T11:30:00.000Z'),
		});

		expectWelcomeError(
			() =>
				completeWelcome(handle.database, {
					appearance: 'light',
					now: new Date('2024-03-03T12:00:00.000Z'),
				}),
			'alreadyCompleted'
		);
		expect(readSettings(handle.database)).toEqual(first);

		handle.close();
	});

	it('refuses when the settings row does not exist', () => {
		const handle = openTestDatabase();

		expectWelcomeError(
			() =>
				completeWelcome(handle.database, {
					now: new Date('2024-03-01T10:00:00.000Z'),
				}),
			'settingsNotFound'
		);

		handle.close();
	});
});
