import type { ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Schema } from './schema';

/**
 * The database handle every domain operation and query depends on.
 *
 * It is deliberately the driver-agnostic Drizzle SQLite type rather than the
 * Expo one: the app opens it with `expo-sqlite`, and the integration tests open
 * the exact same shape over a temporary Bun SQLite file. Nothing below the
 * boundary knows which driver is underneath.
 */
export type Database = BaseSQLiteDatabase<'sync', unknown, Schema>;

/**
 * The concrete handle the app holds: Drizzle over a live `expo-sqlite` client.
 *
 * Only the type lives here. Everything below is `import type`, so this module
 * can be imported from the startup path without dragging the native driver in —
 * which is what keeps a missing `expo-sqlite` a recoverable startup failure
 * instead of a crash before the first screen.
 */
export type DatabaseHandle = ExpoSQLiteDatabase<Schema> & {
	$client: SQLiteDatabase;
};
