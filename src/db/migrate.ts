import { sql } from 'drizzle-orm';

import type { Database } from './database';
import type { Migration } from './migrations';
import { MIGRATIONS } from './migrations';

/** Bookkeeping table recording which migrations have run on this database. */
export const MIGRATION_TABLE = '__app_migrations';

/**
 * Ensures the migration bookkeeping table exists and returns the migrations
 * that have not run yet, in order.
 *
 * Reading the pending set before applying anything is what lets a caller take a
 * safety snapshot of an existing database right before an upgrade. It is also
 * usable to count how many migrations have already been applied.
 *
 * Throws when the database records an applied migration that is not in the
 * passed set, which means a newer build migrated this database. Refusing to
 * boot surfaces recovery instead of silently running older code on a newer
 * schema.
 */
export const readPendingMigrations = (
	database: Database,
	pending: readonly Migration[] = MIGRATIONS
): Migration[] => {
	database.run(
		sql.raw(
			`CREATE TABLE IF NOT EXISTS ${MIGRATION_TABLE} (id text PRIMARY KEY NOT NULL, applied_at text NOT NULL)`
		)
	);
	const applied = new Set(
		database
			.all<{ id: string }>(sql.raw(`SELECT id FROM ${MIGRATION_TABLE}`))
			.map((row) => row.id)
	);
	const pendingIds = new Set(pending.map((migration) => migration.id));
	const unknown = [...applied].filter((id) => !pendingIds.has(id));
	if (unknown.length > 0) {
		throw new Error(
			`Database has applied migrations not in the bundled set: ${unknown.join(', ')}. This database was migrated by a newer version; refusing to run older code on a newer schema.`
		);
	}
	return pending.filter((migration) => !applied.has(migration.id));
};

/**
 * Applies every migration that has not run yet, in order.
 *
 * Each migration runs in its own transaction, so a failure leaves the database
 * exactly as it was — the failed migration is not recorded and no partial DDL
 * survives. That is what lets startup show recovery and retry without ever
 * erasing data. Re-running against an up-to-date database is a no-op.
 *
 * A migration that sets `disableForeignKeys` runs with the connection's foreign
 * keys pragma off and the flag restored afterwards, so a table rebuild can drop
 * the table other rows reference without those rows blocking it. The pragma is
 * connection-level, and the whole run is synchronous on one connection, so no
 * other statement sees the change. Inside that transaction, after the
 * statements and before the migration is recorded, `PRAGMA foreign_key_check`
 * runs — any violation throws and rolls the rebuild back instead of committing
 * orphaned rows. A failure while restoring the pragma never masks the
 * migration's own error.
 */
export const applyMigrations = (
	database: Database,
	pending: readonly Migration[] = MIGRATIONS
): void => {
	for (const migration of readPendingMigrations(database, pending)) {
		if (migration.disableForeignKeys) {
			database.run(sql.raw('PRAGMA foreign_keys = OFF'));
		}
		let primaryError: unknown;
		let hasPrimaryError = false;
		let restoreError: unknown;
		let hasRestoreError = false;
		try {
			database.transaction((tx) => {
				for (const statement of migration.statements) {
					tx.run(sql.raw(statement));
				}
				if (migration.disableForeignKeys) {
					const violations = tx.all<Record<string, unknown>>(
						sql.raw('PRAGMA foreign_key_check')
					);
					if (violations.length > 0) {
						throw new Error(
							`Migration ${migration.id} failed foreign_key_check: foreign key violations: ${JSON.stringify(violations)}`
						);
					}
				}
				tx.run(
					sql`INSERT INTO ${sql.raw(MIGRATION_TABLE)} (id, applied_at) VALUES (${migration.id}, ${new Date().toISOString()})`
				);
			});
		} catch (error) {
			primaryError = error;
			hasPrimaryError = true;
		} finally {
			if (migration.disableForeignKeys) {
				try {
					database.run(sql.raw('PRAGMA foreign_keys = ON'));
				} catch (error) {
					restoreError = error;
					hasRestoreError = true;
				}
			}
		}
		if (hasPrimaryError) {
			throw primaryError;
		}
		if (hasRestoreError) {
			throw restoreError;
		}
	}
};
