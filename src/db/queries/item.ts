import { desc, eq, ne } from 'drizzle-orm';

import type { Database } from '@/db/database';
import type { Item } from '@/db/schema/item';
import { items } from '@/db/schema/item';

/**
 * Reads for the Items screens. These stay separate from the domain
 * operations: operations own validation and atomic writes, queries own the
 * shapes a screen or hook subscribes to, and the domain imports the
 * synchronous readers for its read-asserts.
 */

/**
 * Every Item, newest first. Items created in the same instant fall back to
 * identifier order, which is chronological for the generated ids.
 */
export const itemsQuery = (database: Database) =>
	database.select().from(items).orderBy(desc(items.createdAt), desc(items.id));

/** One Item by id, as a reactive query. */
export const itemQuery = (database: Database, id: string) =>
	database.select().from(items).where(eq(items.id, id)).limit(1);

/** Reads every Item directly, for synchronous callers and tests. */
export const readItems = (database: Database): Item[] =>
	itemsQuery(database).all();

/** Reads one Item directly, for synchronous callers and tests. */
export const readItem = (database: Database, id: string): Item | undefined =>
	itemQuery(database, id).get();

/**
 * Reads only `id` and `name` for the domain's duplicate-name check,
 * excluding `exceptId` when one is given.
 */
export const readItemIdsAndNames = (
	database: Database,
	exceptId: string | null
): Array<{ id: string; name: string }> =>
	exceptId === null
		? database.select({ id: items.id, name: items.name }).from(items).all()
		: database
				.select({ id: items.id, name: items.name })
				.from(items)
				.where(ne(items.id, exceptId))
				.all();
