import { describe, expect, test } from 'bun:test';

import { copy } from '@/copy/es-mx';

describe('copy', () => {
	test('names the app', () => {
		expect(copy.app.name).toBe('Tabi');
	});
});
