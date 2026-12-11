import { describe, expect, it } from 'bun:test';

import { openTestDatabase } from '@/db/__tests__/support/test-database';
import { readItem, readItems } from '@/db/queries/item';

import { createItem } from '../create-item';
import { deleteItem } from '../delete-item';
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

describe('deleteItem', () => {
	it('removes the Item and only that Item', () => {
		const handle = openTestDatabase();
		const { itemId } = createItem(handle.database, { name: 'Keys' });
		createItem(handle.database, { name: 'Wallet' });

		deleteItem(handle.database, { id: itemId });

		expect(readItem(handle.database, itemId)).toBeUndefined();
		expect(readItems(handle.database).map((item) => item.name)).toEqual([
			'Wallet',
		]);

		handle.close();
	});

	it('refuses an unknown id', () => {
		const handle = openTestDatabase();

		expectItemError(
			() => deleteItem(handle.database, { id: 'missing' }),
			'itemNotFound'
		);

		handle.close();
	});

	it('refuses to delete the same Item twice', () => {
		const handle = openTestDatabase();
		const { itemId } = createItem(handle.database, { name: 'Keys' });

		deleteItem(handle.database, { id: itemId });

		expectItemError(
			() => deleteItem(handle.database, { id: itemId }),
			'itemNotFound'
		);

		handle.close();
	});
});
