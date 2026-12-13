import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useCallback, useMemo, useState } from 'react';

import { useDatabase } from '@/db/context';
import type { LiveReadStatus } from '@/db/hooks/live-read-status';
import {
	advanceLiveReadTracker,
	initialLiveReadTrackerState,
	liveReadStatus,
} from '@/db/hooks/live-read-status';
import { itemQuery, itemsQuery } from '@/db/queries/item';
import type { Item } from '@/db/schema/item';

export type { LiveReadStatus } from '@/db/hooks/live-read-status';
export type { Item, NewItem } from '@/db/schema/item';

export type ItemsView = {
	data: Item[];
	/** A row being deleted mid-read reads as an empty list once ready. */
	status: LiveReadStatus;
	retry: () => void;
};

export type ItemView = {
	data: Item | undefined;
	status: LiveReadStatus;
	retry: () => void;
};

/**
 * Reactive Items list: every Item, newest first. The live read keeps the
 * list in step with a create, edit or delete without a screen refreshing
 * anything by hand.
 */
export const useItems = (): ItemsView => {
	const database = useDatabase();
	const [attempt, setAttempt] = useState(0);
	const [tracker, setTracker] = useState(initialLiveReadTrackerState);
	const query = useMemo(() => itemsQuery(database), [database]);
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
		data: tracked.read.updatedAt === undefined ? [] : live.data,
		retry,
		status: liveReadStatus([tracked.read]),
	};
};

/**
 * Reactive single Item by id. `data` is undefined while loading, and also
 * once ready when no Item has that id; `status` tells the two apart.
 */
export const useItem = (id: string): ItemView => {
	const database = useDatabase();
	const [attempt, setAttempt] = useState(0);
	const [tracker, setTracker] = useState(initialLiveReadTrackerState);
	const query = useMemo(() => itemQuery(database, id), [database, id]);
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
	const [item] = live.data;

	return {
		data: tracked.read.updatedAt === undefined ? undefined : item,
		retry,
		status: liveReadStatus([tracked.read]),
	};
};
