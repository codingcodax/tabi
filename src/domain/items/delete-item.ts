import { eq } from 'drizzle-orm';

import type { Database } from '@/db/database';
import { readItem } from '@/db/queries/item';
import { items } from '@/db/schema/item';

import { ItemError } from './errors';

export type DeleteItemInput = {
	id: string;
};

/**
 * Permanently removes an Item.
 *
 * The existence check and the delete run in one transaction, so deleting a
 * missing Item refuses with `itemNotFound` instead of silently doing
 * nothing. Nothing else references an Item yet, so no caller has to be
 * checked first.
 */
export const deleteItem = (
	database: Database,
	input: DeleteItemInput
): void => {
	database.transaction((tx) => {
		const existing = readItem(tx, input.id);
		if (!existing) {
			throw new ItemError('itemNotFound');
		}

		tx.delete(items).where(eq(items.id, input.id)).run();
	});
};
