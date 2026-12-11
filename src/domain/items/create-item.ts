import type { Database } from '@/db/database';
import { isItemNameConflict, items } from '@/db/schema/item';
import { createIdentifier } from '@/domain/identifier';

import { ItemError } from './errors';
import {
	assertItemNameAvailable,
	assertValidItemName,
	normalizeItemName,
	normalizeNote,
} from './item-rules';

export type CreateItemInput = {
	name: string;
	note?: string | null;
	/** Injectable for deterministic tests. */
	now?: Date;
};

export type CreateItemResult = {
	itemId: string;
};

/**
 * Persists a new Item.
 *
 * The write is one transaction: the name check and the insert either both
 * happen or neither does, so a rejected name never leaves a stray Item. The
 * unique index on the folded name is the backstop — a write that slips past
 * the check still surfaces as `duplicateItemName`, never a driver error.
 */
export const createItem = (
	database: Database,
	input: CreateItemInput
): CreateItemResult => {
	const now = input.now ?? new Date();
	const name = normalizeItemName(input.name);
	assertValidItemName(name);
	const note = normalizeNote(input.note);

	const nowIso = now.toISOString();
	const itemId = createIdentifier('itm', now.getTime());

	try {
		database.transaction((tx) => {
			assertItemNameAvailable(tx, name, null);
			tx.insert(items)
				.values({
					createdAt: nowIso,
					id: itemId,
					name,
					note,
					updatedAt: nowIso,
				})
				.run();
		});
	} catch (error) {
		if (isItemNameConflict(error)) {
			throw new ItemError('duplicateItemName', { cause: error });
		}
		throw error;
	}

	return { itemId };
};
