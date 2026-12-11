import { eq } from 'drizzle-orm';

import type { Database } from '@/db/database';
import { readItem } from '@/db/queries/item';
import { isItemNameConflict, items } from '@/db/schema/item';

import { ItemError } from './errors';
import {
	assertItemNameAvailable,
	assertValidItemName,
	normalizeItemName,
	normalizeNote,
} from './item-rules';

export type UpdateItemInput = {
	id: string;
	name: string;
	note?: string | null;
	/** Injectable for deterministic tests. */
	now?: Date;
};

export type UpdateItemResult = {
	itemId: string;
};

/**
 * Edits an Item's name and note.
 *
 * A full replace, like every other edit here: the given name and note are
 * stored (a blank or absent note clears to null) and `updated_at` moves to
 * `now`, while `created_at` never changes. The name must be free apart from
 * this Item itself, so keeping or re-casing its own name is allowed. The
 * existence check, the name check and the update run in one transaction;
 * the unique index remains the backstop and surfaces as
 * `duplicateItemName`.
 */
export const updateItem = (
	database: Database,
	input: UpdateItemInput
): UpdateItemResult => {
	const now = input.now ?? new Date();
	const name = normalizeItemName(input.name);
	assertValidItemName(name);
	const note = normalizeNote(input.note);

	const nowIso = now.toISOString();

	try {
		database.transaction((tx) => {
			const existing = readItem(tx, input.id);
			if (!existing) {
				throw new ItemError('itemNotFound');
			}

			assertItemNameAvailable(tx, name, input.id);

			tx.update(items)
				.set({ name, note, updatedAt: nowIso })
				.where(eq(items.id, input.id))
				.run();
		});
	} catch (error) {
		if (isItemNameConflict(error)) {
			throw new ItemError('duplicateItemName', { cause: error });
		}
		throw error;
	}

	return { itemId: input.id };
};
