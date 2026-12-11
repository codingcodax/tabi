import * as SplashScreen from 'expo-splash-screen';
import type { ComponentType } from 'react';
import { useCallback, useEffect, useState } from 'react';

import { LoadingState } from '@/components/loading-state';
import { RecoveryState } from '@/components/recovery-state';
import { copy } from '@/copy/es-mx';

type RootState =
	| { status: 'loading' }
	| { status: 'ready'; Navigator: ComponentType }
	| { status: 'error'; error: unknown };

const loadNavigator = (): Promise<{ default: ComponentType }> =>
	import('./app-navigator');

/**
 * Loads the navigator — and with it the SQLite driver — before rendering it.
 *
 * The driver is a native module, and importing one on the entry path means a
 * runtime that lacks it throws while the route tree is still being evaluated,
 * which surfaces as expo-router failing to find a default export rather than as
 * anything a person could act on. Deferring the import keeps that failure
 * catchable, so it lands on the same Spanish recovery screen as a database that
 * will not open.
 */
export const AppRoot = () => {
	const [state, setState] = useState<RootState>({ status: 'loading' });
	const [attempt, setAttempt] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the retry counter exists only to re-run this effect
	useEffect(() => {
		setState({ status: 'loading' });
		let active = true;

		loadNavigator()
			.then((module) => {
				if (active) {
					setState({ Navigator: module.default, status: 'ready' });
				}
			})
			.catch((error: unknown) => {
				// Surfaced rather than swallowed: the screen explains it in Spanish,
				// and this is what makes the same failure visible in dev-server logs.
				console.warn('Failed to load the Tabi navigator', error);
				if (active) {
					setState({ error, status: 'error' });
				}
			});

		return () => {
			active = false;
		};
	}, [attempt]);

	// A failed navigator load is terminal until the person retries, and the
	// splash must never cover the recovery screen it led to.
	useEffect(() => {
		if (state.status === 'error') {
			SplashScreen.hideAsync().catch((warning) => {
				console.warn('Failed to hide the splash screen', warning);
			});
		}
	}, [state.status]);

	const retry = useCallback(() => setAttempt((value) => value + 1), []);

	if (state.status === 'loading') {
		return <LoadingState message={copy.states.loading} />;
	}

	if (state.status === 'error') {
		return <RecoveryState error={state.error} onRetry={retry} />;
	}

	const { Navigator } = state;
	return <Navigator />;
};
