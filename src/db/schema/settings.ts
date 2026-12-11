import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const APPEARANCES = ['system', 'light', 'dark'] as const;

export type Appearance = (typeof APPEARANCES)[number];

/** The singleton row id; the app has exactly one settings record. */
export const SETTINGS_ID = 'singleton';

/**
 * The single app settings record.
 *
 * The row keeps a fixed id rather than a generated one: there is exactly one
 * settings record, and the primary key is what enforces that.
 *
 * `welcome_completed_at` is null until the welcome flow has been completed.
 */
export const appSettings = sqliteTable('app_settings', {
	appearance: text('appearance', { enum: [...APPEARANCES] })
		.notNull()
		.default('system'),
	id: text('id').primaryKey(),
	locale: text('locale').notNull().default('es-MX'),
	updatedAt: text('updated_at').notNull(),
	welcomeCompletedAt: text('welcome_completed_at'),
});

export type AppSettings = typeof appSettings.$inferSelect;
export type NewAppSettings = typeof appSettings.$inferInsert;
