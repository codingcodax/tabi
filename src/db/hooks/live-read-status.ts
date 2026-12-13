/** What a set of live reads can report to a screen. */
export type LiveReadStatus = 'loading' | 'ready' | 'error';

/** One `useLiveQuery` result as the status rule reads it. */
export type LiveRead = {
	error: unknown;
	/** When the current query last produced data; absent while none has. */
	updatedAt: unknown;
	/** True when `error` arrived after the last success for this query. */
	hasFreshError?: boolean;
};

/**
 * The status of one or more `useLiveQuery` results read together.
 *
 * `useLiveQuery` holds the last error forever, so a stored error only counts
 * while the current attempt has produced nothing to show; a retry that
 * succeeds clears it. A fresh error — one that arrived after the last
 * success, flagged by the tracker below — always counts, so a re-read that
 * fails after a success cannot hide behind data that is still on screen.
 * Every screen that reads the database subscribes to this same rule.
 */
export const liveReadStatus = (reads: readonly LiveRead[]): LiveReadStatus => {
	if (reads.some((read) => read.hasFreshError)) {
		return 'error';
	}
	const isLoading = reads.some((read) => read.updatedAt === undefined);
	const hasError = reads.some((read) => Boolean(read.error));

	if (hasError && isLoading) {
		return 'error';
	}
	return isLoading ? 'loading' : 'ready';
};

/** What the tracker remembers about one query's live read across renders. */
export type LiveReadTrackerState = {
	/** The query whose successes and errors are currently being accepted. */
	identity: unknown;
	/** `updatedAt` of the last success accepted for the current query. */
	acceptedUpdatedAt: unknown;
	/** `updatedAt` held when the query changed; belongs to the old query. */
	staleUpdatedAt: unknown;
	/** The last error seen, whether or not it is still fresh. */
	seenError: unknown;
	/** True when the last error arrived after the last accepted success. */
	hasFreshError: boolean;
};

/** One render's worth of a `useLiveQuery` result, plus its query identity. */
export type LiveReadObservation = {
	/** The query object the read belongs to; a change discards prior data. */
	identity: unknown;
	error: unknown;
	updatedAt: unknown;
};

/** The outcome of feeding one observation into the tracker. */
export type LiveReadTrackerResult = {
	/** The normalized read to show and to pass to `liveReadStatus`. */
	read: LiveRead;
	state: LiveReadTrackerState;
};

/** Tracker state before any query has been observed. */
export const initialLiveReadTrackerState: LiveReadTrackerState = {
	acceptedUpdatedAt: undefined,
	hasFreshError: false,
	identity: undefined,
	seenError: undefined,
	staleUpdatedAt: undefined,
};

/**
 * Advances the tracker with one render's observation of a live read.
 *
 * `useLiveQuery` never resets its data, error or `updatedAt` when the query
 * changes, so the wrappers key acceptance on the query identity: data and
 * errors from a previous query are discarded until this query produces its
 * own. Within one query, a new `updatedAt` is an accepted success that
 * supersedes any stored error, and a new error with no intervening success
 * is fresh. Repeating the same observation returns the same state.
 */
export const advanceLiveReadTracker = (
	state: LiveReadTrackerState,
	observation: LiveReadObservation
): LiveReadTrackerResult => {
	let next = state;

	if (observation.identity !== state.identity) {
		next = {
			acceptedUpdatedAt: undefined,
			hasFreshError:
				state.identity === undefined ? Boolean(observation.error) : false,
			identity: observation.identity,
			seenError: observation.error,
			staleUpdatedAt: observation.updatedAt,
		};
	} else if (
		observation.updatedAt !== undefined &&
		observation.updatedAt !== state.acceptedUpdatedAt &&
		observation.updatedAt !== state.staleUpdatedAt
	) {
		next = {
			...state,
			acceptedUpdatedAt: observation.updatedAt,
			hasFreshError: false,
			seenError: observation.error,
		};
	} else if (observation.error !== state.seenError) {
		next = {
			...state,
			hasFreshError: Boolean(observation.error),
			seenError: observation.error,
		};
	}

	return {
		read: {
			error: next.hasFreshError ? next.seenError : undefined,
			hasFreshError: next.hasFreshError,
			updatedAt: next.acceptedUpdatedAt,
		},
		state: next,
	};
};
