import type { Database } from '@/db/database';
import { readItems } from '@/db/queries/item';

import { ItemError } from './errors';

/** Trims surrounding whitespace from a name. */
export const normalizeItemName = (name: string): string => name.trim();

/** Refuses a name that is empty once trimmed. */
export const assertValidItemName = (name: string): void => {
	if (name.trim() === '') {
		throw new ItemError('invalidName');
	}
};

/**
 * Trims a note to its stored shape: surrounding whitespace goes, and a note
 * that is empty once trimmed — absent included — stores as null, so "no
 * note" has exactly one shape in the row.
 */
export const normalizeNote = (note?: string | null): string | null => {
	if (note === undefined || note === null) {
		return null;
	}
	const trimmed = note.trim();
	return trimmed === '' ? null : trimmed;
};

/**
 * Refuses a name another Item already carries, compared case-insensitively.
 *
 * `exceptId` exempts one Item — the one being renamed — so keeping or
 * re-casing its own name is never a clash. The database's unique index on
 * the folded name is the backstop for writes that slip past this check.
 */
export const assertItemNameAvailable = (
	database: Database,
	name: string,
	exceptId: string | null
): void => {
	const folded = name.toLowerCase();
	const clash = readItems(database).find(
		(item) => item.id !== exceptId && item.name.toLowerCase() === folded
	);
	if (clash) {
		throw new ItemError('duplicateItemName');
	}
};
