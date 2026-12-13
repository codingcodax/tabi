import type { Database } from '@/db/database';
import { readItemIdsAndNames } from '@/db/queries/item';

import { ItemError } from './errors';

/** Trims surrounding whitespace from a name and composes it to NFC. */
export const normalizeItemName = (name: string): string =>
	name.trim().normalize('NFC');

/**
 * Folds a name for uniqueness comparison: NFC, then lowercase.
 *
 * Applied to both the candidate and stored names, so an NFD spelling
 * already in a row still clashes. Storage itself keeps the original
 * case and accents, NFC only.
 */
export const foldItemName = (name: string): string =>
	name.normalize('NFC').toLowerCase();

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
 * Refuses a name another Item already carries, compared by the Unicode fold.
 *
 * `exceptId` exempts one Item — the one being renamed — so keeping or
 * re-casing its own name is never a clash. The database's unique index
 * folds ASCII only (`COLLATE NOCASE`), so it is only a partial backstop
 * for writes that slip past this check.
 */
export const assertItemNameAvailable = (
	database: Database,
	name: string,
	exceptId: string | null
): void => {
	const folded = foldItemName(name);
	const clash = readItemIdsAndNames(database, exceptId).find(
		(item) => foldItemName(item.name) === folded
	);
	if (clash) {
		throw new ItemError('duplicateItemName');
	}
};
