import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useCallback, useMemo, useState } from 'react';

import { useDatabase } from '@/db/context';
import type { LiveReadStatus } from '@/db/hooks/live-read-status';
import { liveReadStatus } from '@/db/hooks/live-read-status';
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
	const query = useMemo(() => settingsQuery(database), [database]);
	const live = useLiveQuery(query, [query, attempt]);

	const retry = useCallback(() => setAttempt((value) => value + 1), []);
	const [data] = live.data;

	return { data, retry, status: liveReadStatus([live]) };
};
