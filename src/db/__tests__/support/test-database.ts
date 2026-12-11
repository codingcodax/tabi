import { Database } from 'bun:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/bun-sqlite';

import type { Database as AppDatabase } from '@/db/database';
import { applyMigrations } from '@/db/migrate';
import { MIGRATIONS } from '@/db/migrations';
import { applyConnectionPragmas } from '@/db/pragmas';
import { schema } from '@/db/schema';

export type TestDatabase = {
	database: AppDatabase;
	/** The underlying Bun client, for assertions a typed query cannot make. */
	exec: (statement: string) => void;
	close: () => void;
	path: string;
};

/** Opens a database the way the app does, without running any migration. */
export const openRawTestDatabase = (path = ':memory:'): TestDatabase => {
	const client = new Database(path);
	applyConnectionPragmas((statement) => client.exec(statement), {
		native: path !== ':memory:',
	});

	return {
		close: () => client.close(),
		database: drizzle(client, { schema }),
		exec: (statement) => client.exec(statement),
		path,
	};
};

/** A migrated, ready-to-use database. */
export const openTestDatabase = (path = ':memory:'): TestDatabase => {
	const handle = openRawTestDatabase(path);
	applyMigrations(handle.database, MIGRATIONS);
	return handle;
};

/** A throwaway directory holding one database file, cleaned up by `cleanup`. */
export const createTestDatabaseFile = (): {
	cleanup: () => void;
	path: string;
} => {
	const directory = mkdtempSync(join(tmpdir(), 'tabi-test-'));
	return {
		cleanup: () => rmSync(directory, { force: true, recursive: true }),
		path: join(directory, 'app.db'),
	};
};
