/** What a set of live reads can report to a screen. */
export type LiveReadStatus = 'loading' | 'ready' | 'error';

/**
 * The status of one or more `useLiveQuery` results read together.
 *
 * `useLiveQuery` holds the last error forever, so an error only counts while
 * the current attempt has produced nothing to show; a retry that succeeds
 * clears it. Every screen that reads the database subscribes to this same rule.
 */
export const liveReadStatus = (
	reads: readonly { error: unknown; updatedAt: unknown }[]
): LiveReadStatus => {
	const isLoading = reads.some((read) => read.updatedAt === undefined);
	const hasError = reads.some((read) => Boolean(read.error));

	if (hasError && isLoading) {
		return 'error';
	}
	return isLoading ? 'loading' : 'ready';
};
