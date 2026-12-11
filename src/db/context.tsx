import { createContext, useContext } from 'react';

import type { DatabaseHandle } from '@/db/database';

/**
 * The open database, held by `DatabaseProvider`.
 *
 * Kept apart from the provider so a screen can read the connection without
 * importing the module that opens it. That module imports `expo-sqlite`, and
 * anything on the startup path that imports it takes the whole app down when
 * the native driver is missing.
 */
export const DatabaseContext = createContext<DatabaseHandle | null>(null);

/** The open database, for the screens that read or write through it. */
export const useDatabase = (): DatabaseHandle => {
	const database = useContext(DatabaseContext);
	if (!database) {
		throw new Error('useDatabase must be used inside DatabaseProvider');
	}
	return database;
};
