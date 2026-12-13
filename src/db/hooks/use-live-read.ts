import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import type { AnySQLiteSelect } from 'drizzle-orm/sqlite-core';
import { useCallback, useState } from 'react';

import type { LiveReadStatus } from '@/db/hooks/live-read-status';
import {
	advanceLiveReadTracker,
	initialLiveReadTrackerState,
	liveReadStatus,
} from '@/db/hooks/live-read-status';

/** One live read as a wrapper hook shapes it for its screen. */
export type LiveReadView<TQuery> = {
	/** Rows from the current query, still the previous query's until fresh. */
	data: Awaited<TQuery>;
	/** True once the current query has produced its own data. */
	hasData: boolean;
	status: LiveReadStatus;
	retry: () => void;
};

/**
 * The one live-read discipline every entity hook shares: attempt state,
 * query-tracked acceptance of successes and errors, and the shared status
 * rule. New entity hooks should build on this rather than copy it.
 * The caller memoizes `query`; wrappers shape `data` from `hasData`.
 */
export const useLiveRead = <
	TQuery extends Pick<AnySQLiteSelect, '_' | 'then'>,
>(
	query: TQuery
): LiveReadView<TQuery> => {
	const [attempt, setAttempt] = useState(0);
	const [tracker, setTracker] = useState(initialLiveReadTrackerState);
	const live = useLiveQuery(query, [query, attempt]);
	const tracked = advanceLiveReadTracker(tracker, {
		error: live.error,
		identity: query,
		updatedAt: live.updatedAt,
	});
	if (tracked.state !== tracker) {
		setTracker(tracked.state);
	}

	const retry = useCallback(() => setAttempt((value) => value + 1), []);

	return {
		data: live.data,
		hasData: tracked.read.updatedAt !== undefined,
		retry,
		status: liveReadStatus([tracked.read]),
	};
};
