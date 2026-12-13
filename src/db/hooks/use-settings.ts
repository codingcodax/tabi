import { createContext, useContext, useMemo } from 'react';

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
 * The shell's one settings read, provided above both the appearance sync
 * and the navigator. There is a single attempt/retry for the whole shell:
 * a retry from any consumer (e.g. the Ajustes screen) also resets the
 * shell reads, which previously retried independently.
 */
export const SettingsContext = createContext<SettingsView | undefined>(
	undefined
);

/**
 * The shared settings read from the shell provider, for consumers that
 * must not subscribe on their own. Throws outside that provider.
 */
export const useSharedSettings = (): SettingsView => {
	const settings = useContext(SettingsContext);
	if (settings === undefined) {
		throw new Error(
			'useSharedSettings must be used inside the settings provider'
		);
	}
	return settings;
};

/**
 * Reactive settings row. The provider ensures the singleton row exists at
 * startup, so `data` is undefined only while the first read is in flight;
 * an appearance change from a domain write flips it live. Only the shell
 * provider subscribes through this hook; every other consumer reads the
 * shared value via `useSharedSettings`.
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
