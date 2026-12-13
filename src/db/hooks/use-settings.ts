import { useMemo } from 'react';

import { useDatabase } from '@/db/context';
import type { LiveReadStatus } from '@/db/hooks/live-read-status';
import { useLiveRead } from '@/db/hooks/use-live-read';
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
	const query = useMemo(() => settingsQuery(database), [database]);
	const live = useLiveRead(query);
	const [settings] = live.data;

	return {
		data: live.hasData ? settings : undefined,
		retry: live.retry,
		status: live.status,
	};
};
