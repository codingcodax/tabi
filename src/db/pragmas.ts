/**
 * The connection-level PRAGMAs every Tabi database needs, shared between the
 * Expo client and the integration tests so both open the same way.
 */

export const FOREIGN_KEYS_PRAGMA = 'PRAGMA foreign_keys = ON;';

/** WAL is a native-journal feature; the web driver has no equivalent. */
export const WAL_PRAGMA = 'PRAGMA journal_mode = WAL;';

/** Applies the connection PRAGMAs through the caller's own exec mechanism. */
export const applyConnectionPragmas = (
	exec: (statement: string) => void,
	options: { native: boolean }
): void => {
	exec(FOREIGN_KEYS_PRAGMA);
	if (options.native) {
		exec(WAL_PRAGMA);
	}
};
