import { useMemo } from 'react';

import { useDatabase } from '@/db/context';
import type { LiveReadStatus } from '@/db/hooks/live-read-status';
import { useLiveRead } from '@/db/hooks/use-live-read';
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
	const query = useMemo(() => itemsQuery(database), [database]);
	const live = useLiveRead(query);

	return {
		data: live.hasData ? live.data : [],
		retry: live.retry,
		status: live.status,
	};
};

/**
 * Reactive single Item by id. `data` is undefined while loading, and also
 * once ready when no Item has that id; `status` tells the two apart.
 */
export const useItem = (id: string): ItemView => {
	const database = useDatabase();
	const query = useMemo(() => itemQuery(database, id), [database, id]);
	const live = useLiveRead(query);
	const [item] = live.data;

	return {
		data: live.hasData ? item : undefined,
		retry: live.retry,
		status: live.status,
	};
};
