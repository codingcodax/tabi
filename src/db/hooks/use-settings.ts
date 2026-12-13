import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useCallback, useMemo, useState } from 'react';

import { useDatabase } from '@/db/context';
import type { LiveReadStatus } from '@/db/hooks/live-read-status';
import {
	advanceLiveReadTracker,
	initialLiveReadTrackerState,
	liveReadStatus,
} from '@/db/hooks/live-read-status';
import { settingsQuery } from '@/db/queries/settings';
import type { AppSettings } from '@/db/schema/settings';

export type { LiveReadStatus } from '@/db/hooks/live-read-status';
export type { AppSettings, NewAppSettings } from '@/db/schema/settings';

export type SettingsView = {
	data: AppSettings | undefined;
	status: LiveReadStatus;
	retry: () => void;
};

/**
 * Reactive settings row. The provider ensures the singleton row exists at
 * startup, so `data` is undefined only while the first read is in flight;
 * an appearance change from a domain write flips it live.
 */
export const useSettings = (): SettingsView => {
	const database = useDatabase();
	const [attempt, setAttempt] = useState(0);
	const [tracker, setTracker] = useState(initialLiveReadTrackerState);
	const query = useMemo(() => settingsQuery(database), [database]);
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
	const [settings] = live.data;

	return {
		data: tracked.read.updatedAt === undefined ? undefined : settings,
		retry,
		status: liveReadStatus([tracked.read]),
	};
};
