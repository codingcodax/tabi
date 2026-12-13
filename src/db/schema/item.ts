import { sql } from 'drizzle-orm';
import { index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * A tracked thing the person adds by hand.
 *
 * `note` is null when the person left it blank; the domain normalizes a
 * whitespace-only note to null so "no note" has exactly one stored shape.
 * Names are unique case-insensitively: the domain checks the Unicode
 * fold (NFC + lowercase) first so the person gets a named error instead
 * of a driver message. The index at the bottom folds ASCII only
 * (`COLLATE NOCASE`), so it is a partial backstop, not the full check.
 */
export const items = sqliteTable(
	'item',
	{
		createdAt: text('created_at').notNull(),
		id: text('id').primaryKey(),
		name: text('name').notNull(),
		note: text('note'),
		updatedAt: text('updated_at').notNull(),
	},
	(table) => [
		index('item_created_at_id_idx').on(table.createdAt, table.id),
		uniqueIndex('item_name_unique').on(sql`${table.name} COLLATE NOCASE`),
	]
);

export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;

/** The index SQLite raises when a second row wants the same name. */
export const ITEM_NAME_UNIQUE_INDEX = 'item_name_unique';

/**
 * Whether a driver error is the name-unique index refusing a write.
 *
 * The database is the backstop for writes that slip past the domain check;
 * the domain translates this into its own duplicate-name error. Drivers name
 * a collated-column index by its column (`UNIQUE constraint failed:
 * item.name`) rather than by the index, so both shapes count.
 */
export const isItemNameConflict = (error: unknown): boolean =>
	error instanceof Error &&
	(error.message.includes(ITEM_NAME_UNIQUE_INDEX) ||
		error.message.includes('UNIQUE constraint failed: item.name'));
