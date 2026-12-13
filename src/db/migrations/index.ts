/**
 * The bundled SQLite migrations, authored as ordered statement lists so a
 * single runner can execute them on `expo-sqlite` in the app and on `bun:sqlite`
 * in the integration tests. Drizzle's generated `.sql` files ship as assets
 * that need a Metro loader; statements need nothing.
 *
 * Hand-written workflow: edit the schema modules, scratch-generate DDL with
 * `bun run db:generate` (drizzle-kit against `drizzle.scratch.config.ts`,
 * output gitignored), then hand-port the statements here — one complete SQL
 * statement per entry. A migration is applied once, in order, inside a
 * transaction, and recorded in `__app_migrations`. Append a new id and its
 * statements — never edit an id that has shipped. A migration that rebuilds a
 * table sets `disableForeignKeys` so the runner turns the connection's
 * `foreign_keys` pragma off for that migration only. The schema-shape test in
 * `src/db/__tests__` fails if these statements and the Drizzle schema modules
 * drift apart.
 */
export type Migration = {
	/** Stable, ordered identifier. Written into `__app_migrations`. */
	id: string;
	/** One complete SQL statement per entry, executed in order. */
	statements: readonly string[];
	/**
	 * Set on a migration that rebuilds a table other rows reference. SQLite
	 * cannot change a CHECK in place, and the DROP a rebuild needs fires the
	 * child foreign keys unless enforcement is off. The runner turns the
	 * connection's `foreign_keys` pragma off for this migration only and on
	 * again after, so every other migration keeps its guardrail.
	 */
	disableForeignKeys?: boolean;
};

export const MIGRATIONS: readonly Migration[] = [
	{
		id: '0000_initial',
		statements: [
			`CREATE TABLE \`app_settings\` (
	\`appearance\` text DEFAULT 'system' NOT NULL,
	\`id\` text PRIMARY KEY NOT NULL,
	\`locale\` text DEFAULT 'es-MX' NOT NULL,
	\`updated_at\` text NOT NULL,
	\`welcome_completed_at\` text
)`,
		],
	},
	{
		id: '0001_create_item',
		statements: [
			`CREATE TABLE \`item\` (
	\`created_at\` text NOT NULL,
	\`id\` text PRIMARY KEY NOT NULL,
	\`name\` text NOT NULL,
	\`note\` text,
	\`updated_at\` text NOT NULL
)`,
			'CREATE UNIQUE INDEX `item_name_unique` ON `item` ("name" COLLATE NOCASE)',
		],
	},
	{
		id: '0002_item_created_at_id_index',
		statements: [
			'CREATE INDEX `item_created_at_id_idx` ON `item` (`created_at`,`id`)',
		],
	},
];
