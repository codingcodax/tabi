import { describe, expect, it } from 'bun:test';

import { openTestDatabase } from '@/db/__tests__/support/test-database';
import { readItem } from '@/db/queries/item';

import { createItem } from '../create-item';
import type { ItemErrorCode } from '../errors';
import { ItemError } from '../errors';
import { updateItem } from '../update-item';

/** Runs `run` and returns what it threw; fails the test if it did not throw. */
const thrownError = (run: () => unknown): unknown => {
	try {
		run();
	} catch (error) {
		return error;
	}
	throw new Error('Expected the call to throw');
};

/** Expects `run` to refuse with an `ItemError` carrying `code`. */
const expectItemError = (run: () => unknown, code: ItemErrorCode): void => {
	const error = thrownError(run);
	expect(error).toBeInstanceOf(ItemError);
	expect((error as ItemError).code).toBe(code);
};

describe('updateItem', () => {
	it('updates name and note, moves updated_at, and keeps created_at', () => {
		const handle = openTestDatabase();
		const { itemId } = createItem(handle.database, {
			name: 'Passport',
			note: 'Old note',
			now: new Date('2024-03-01T10:00:00.000Z'),
		});

		const result = updateItem(handle.database, {
			id: itemId,
			name: '  Travel passport ',
			note: '  Renew in June  ',
			now: new Date('2024-03-02T11:30:00.000Z'),
		});

		expect(result).toEqual({ itemId });
		expect(readItem(handle.database, itemId)).toEqual({
			createdAt: '2024-03-01T10:00:00.000Z',
			id: itemId,
			name: 'Travel passport',
			note: 'Renew in June',
			updatedAt: '2024-03-02T11:30:00.000Z',
		});

		handle.close();
	});

	it('clears the note when the new one is blank or absent', () => {
		const handle = openTestDatabase();
		const { itemId } = createItem(handle.database, {
			name: 'Passport',
			note: 'Old note',
		});

		updateItem(handle.database, { id: itemId, name: 'Passport', note: '  ' });
		expect(readItem(handle.database, itemId)?.note).toBeNull();

		updateItem(handle.database, {
			id: itemId,
			name: 'Passport',
			note: 'Again',
		});
		updateItem(handle.database, { id: itemId, name: 'Passport' });
		expect(readItem(handle.database, itemId)?.note).toBeNull();

		handle.close();
	});

	it('allows keeping or re-casing its own name', () => {
		const handle = openTestDatabase();
		const { itemId } = createItem(handle.database, { name: 'Passport' });

		updateItem(handle.database, { id: itemId, name: 'PASSPORT' });

		expect(readItem(handle.database, itemId)?.name).toBe('PASSPORT');

		handle.close();
	});

	it('allows re-casing and recomposing its own name', () => {
		const handle = openTestDatabase();
		const { itemId } = createItem(handle.database, { name: 'Jos\u00e9' });

		updateItem(handle.database, {
			id: itemId,
			name: 'JOS\u00c9'.normalize('NFD'),
		});

		expect(readItem(handle.database, itemId)?.name.normalize('NFC')).toBe(
			'JOS\u00c9'
		);

		handle.close();
	});

	it('refuses a name another Item already carries, whatever its case', () => {
		const handle = openTestDatabase();
		createItem(handle.database, { name: 'Passport' });
		const { itemId } = createItem(handle.database, { name: 'Keys' });

		expectItemError(
			() => updateItem(handle.database, { id: itemId, name: 'passport' }),
			'duplicateItemName'
		);
		expect(readItem(handle.database, itemId)?.name).toBe('Keys');

		handle.close();
	});

	it('refuses an empty name and leaves the row unchanged', () => {
		const handle = openTestDatabase();
		const { itemId } = createItem(handle.database, { name: 'Keys' });
		const before = readItem(handle.database, itemId);

		expectItemError(
			() => updateItem(handle.database, { id: itemId, name: '   ' }),
			'invalidName'
		);
		expect(readItem(handle.database, itemId)).toEqual(before);

		handle.close();
	});

	it('refuses an unknown id', () => {
		const handle = openTestDatabase();

		expectItemError(
			() => updateItem(handle.database, { id: 'missing', name: 'Keys' }),
			'itemNotFound'
		);

		handle.close();
	});
});
