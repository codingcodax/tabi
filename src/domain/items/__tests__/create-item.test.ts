import { describe, expect, it } from 'bun:test';

import { openTestDatabase } from '@/db/__tests__/support/test-database';
import { readItem, readItems } from '@/db/queries/item';
import { isItemNameConflict, items } from '@/db/schema/item';

import { createItem } from '../create-item';
import type { ItemErrorCode } from '../errors';
import { ItemError } from '../errors';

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

describe('createItem', () => {
	it('persists a trimmed name and note with the injected timestamps', () => {
		const handle = openTestDatabase();
		const now = new Date('2024-03-01T10:00:00.000Z');

		const result = createItem(handle.database, {
			name: '  Passport  ',
			note: '  Renew in June  ',
			now,
		});

		expect(result.itemId).toStartWith('itm_');
		expect(readItem(handle.database, result.itemId)).toEqual({
			createdAt: '2024-03-01T10:00:00.000Z',
			id: result.itemId,
			name: 'Passport',
			note: 'Renew in June',
			updatedAt: '2024-03-01T10:00:00.000Z',
		});

		handle.close();
	});

	it('stores a missing or blank note as null', () => {
		const handle = openTestDatabase();

		const without = createItem(handle.database, { name: 'Keys' });
		const blank = createItem(handle.database, {
			name: 'Wallet',
			note: '   ',
		});

		expect(readItem(handle.database, without.itemId)?.note).toBeNull();
		expect(readItem(handle.database, blank.itemId)?.note).toBeNull();

		handle.close();
	});

	it('refuses an empty or whitespace-only name and inserts nothing', () => {
		const handle = openTestDatabase();

		for (const name of ['', '   ', '\t\n']) {
			expectItemError(
				() => createItem(handle.database, { name }),
				'invalidName'
			);
		}
		expect(readItems(handle.database)).toEqual([]);

		handle.close();
	});

	it('refuses a duplicate name, whatever its case', () => {
		const handle = openTestDatabase();
		createItem(handle.database, { name: 'Milk' });

		expectItemError(
			() => createItem(handle.database, { name: 'Milk' }),
			'duplicateItemName'
		);
		expectItemError(
			() => createItem(handle.database, { name: '  milk  ' }),
			'duplicateItemName'
		);
		expectItemError(
			() => createItem(handle.database, { name: 'MILK' }),
			'duplicateItemName'
		);
		expect(readItems(handle.database)).toHaveLength(1);

		handle.close();
	});

	it('refuses the NFD spelling of an existing NFC name', () => {
		const handle = openTestDatabase();
		const nfc = 'Jos\u00e9';
		const nfd = nfc.normalize('NFD');
		expect(nfd).not.toBe(nfc);
		createItem(handle.database, { name: nfc });

		expectItemError(
			() => createItem(handle.database, { name: nfd }),
			'duplicateItemName'
		);
		expect(readItems(handle.database)).toHaveLength(1);

		handle.close();
	});

	it('refuses a legacy NFD row when the NFC spelling is created', () => {
		const handle = openTestDatabase();
		const nfd = 'Jos\u00e9'.normalize('NFD');
		handle.database
			.insert(items)
			.values({
				createdAt: '2024-03-01T10:00:00.000Z',
				id: 'legacy-nfd',
				name: nfd,
				note: null,
				updatedAt: '2024-03-01T10:00:00.000Z',
			})
			.run();

		expectItemError(
			() => createItem(handle.database, { name: 'Jos\u00e9' }),
			'duplicateItemName'
		);
		expect(readItems(handle.database)).toHaveLength(1);

		handle.close();
	});

	it('refuses an accented name whatever its case', () => {
		const handle = openTestDatabase();
		createItem(handle.database, { name: '\u00c1rbol' });

		expectItemError(
			() => createItem(handle.database, { name: '\u00e1rbol' }),
			'duplicateItemName'
		);
		expect(readItems(handle.database)).toHaveLength(1);

		handle.close();
	});

	it('stores an NFD name in NFC, preserving case and accents', () => {
		const handle = openTestDatabase();
		const nfd = 'Jos\u00c9'.normalize('NFD');

		const { itemId } = createItem(handle.database, { name: nfd });

		expect(readItem(handle.database, itemId)?.name).toBe('Jos\u00c9');
		expect(readItem(handle.database, itemId)?.name).toBe(nfd.normalize('NFC'));
		expect(readItem(handle.database, itemId)?.name).not.toBe(nfd);

		handle.close();
	});

	it('is backstopped by the unique index on a folded name', () => {
		const handle = openTestDatabase();
		const { itemId } = createItem(handle.database, { name: 'Milk' });

		const error = thrownError(() =>
			handle.database
				.insert(items)
				.values({
					createdAt: '2024-03-01T10:00:00.000Z',
					id: 'raw-duplicate',
					name: 'milk',
					note: null,
					updatedAt: '2024-03-01T10:00:00.000Z',
				})
				.run()
		);

		expect(isItemNameConflict(error)).toBe(true);
		expect(readItem(handle.database, itemId)?.name).toBe('Milk');
		expect(readItems(handle.database)).toHaveLength(1);

		handle.close();
	});
});
