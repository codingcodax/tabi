import type { LiveReadStatus } from '@/db/hooks/live-read-status';

/** The settings read as the welcome gate reads it. */
export type WelcomeGateView = {
	status: LiveReadStatus;
	welcomeCompleted: boolean | null;
};

/** Which branch the welcome gate renders for one settings read. */
export type WelcomeGate = 'error' | 'loading' | 'tabs' | 'welcome';

/**
 * Resolves the welcome gate for one settings read.
 *
 * A loading or failed read keeps its own branch; a ready read with no row
 * (`welcomeCompleted` null) is an error, not loading, so the shell can offer
 * a retry instead of waiting forever for data that already arrived.
 */
export const resolveWelcomeGate = (view: WelcomeGateView): WelcomeGate => {
	if (view.status === 'error') {
		return 'error';
	}
	if (view.status === 'loading') {
		return 'loading';
	}
	if (view.welcomeCompleted === null) {
		return 'error';
	}
	return view.welcomeCompleted ? 'tabs' : 'welcome';
};
