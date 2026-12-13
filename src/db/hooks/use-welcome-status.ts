import type { LiveReadStatus } from '@/db/hooks/live-read-status';
import { useSharedSettings } from '@/db/hooks/use-settings';

export type WelcomeStatusView = {
	welcomeCompleted: boolean | null;
	status: LiveReadStatus;
	retry: () => void;
};

/**
 * Whether the welcome flow still has to run, derived from the shared live
 * settings read so completing welcome flips the navigation guard without
 * any screen navigating manually.
 *
 * `welcomeCompleted` is null while the first read is in flight, has failed,
 * or — once ready — returned no row; `status` plus `resolveWelcomeGate` tell
 * those apart and carry the retry. The sticky-error rule lives in the shared
 * live-read status, not here.
 */
export const useWelcomeStatus = (): WelcomeStatusView => {
	const { data, retry, status } = useSharedSettings();

	return {
		retry,
		status,
		welcomeCompleted:
			data === undefined ? null : data.welcomeCompletedAt !== null,
	};
};
