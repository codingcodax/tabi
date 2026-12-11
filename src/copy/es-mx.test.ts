import { describe, expect, test } from 'bun:test';

import { copy } from '@/copy/es-mx';

/** Every leaf string under `value`, for the non-empty walk below. */
const leafStrings = (value: unknown): string[] => {
	if (typeof value === 'string') {
		return [value];
	}
	if (value !== null && typeof value === 'object') {
		return Object.values(value).flatMap(leafStrings);
	}
	return [];
};

describe('copy', () => {
	test('names the app', () => {
		expect(copy.app.name).toBe('Tabi');
	});

	test('keeps every string non-empty', () => {
		const empty = leafStrings(copy).filter((text) => text.trim() === '');

		expect(empty).toEqual([]);
	});

	test('covers the shell sections', () => {
		expect(copy.tabs.items).toBeTruthy();
		expect(copy.welcome.cta).toBeTruthy();
		expect(copy.settings.appearance.options.system).toBeTruthy();
		expect(copy.items.form.save).toBeTruthy();
		expect(copy.items.detail.notFoundTitle).toBeTruthy();
		expect(copy.a11y.back).toBeTruthy();
	});
});
