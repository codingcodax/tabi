import * as SplashScreen from 'expo-splash-screen';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { Uniwind } from 'uniwind';

import { LoadingState } from '@/components/loading-state';
import { RecoveryState } from '@/components/recovery-state';
import { bootDatabase } from '@/db/boot';
import { closeDatabase, openDatabaseClient } from '@/db/client';
import { DatabaseContext } from '@/db/context';
import type { DatabaseHandle } from '@/db/database';
import { applyMigrations } from '@/db/migrate';
import { snapshotBeforeMigrations } from '@/db/pre-migration-snapshot';
import { ensureSettingsRow } from '@/db/queries/settings';

type DatabaseState =
	| { status: 'loading' }
	| { status: 'ready'; database: DatabaseHandle }
	| { status: 'error'; error: unknown };

/**
 * Opens and migrates the database before rendering anything that depends on it.
 *
 * An upgrade takes a best-effort safety snapshot of the existing data before
 * the bundled migrations run. The stored appearance is applied before the
 * ready state, so the first real screen already wears the right theme. A
 * failure here is a startup failure, not a screen error: nothing renders until
 * it is resolved, and retry re-runs the same open-and-migrate without ever
 * resetting the file.
 *
 * Both terminal states hide the splash screen, so a database that will not
 * open can never leave the splash covering the recovery screen.
 */
export const DatabaseProvider = ({ children }: { children: ReactNode }) => {
	const [state, setState] = useState<DatabaseState>({ status: 'loading' });
	const [attempt, setAttempt] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the retry counter exists only to re-run this effect
	useEffect(() => {
		setState({ status: 'loading' });
		let active = true;
		let handle: DatabaseHandle | undefined;

		const start = async () => {
			try {
				const opened = await bootDatabase({
					applyTheme: (appearance) => {
						Uniwind.setTheme(appearance);
					},
					close: closeDatabase,
					ensureSettings: ensureSettingsRow,
					isActive: () => active,
					migrate: applyMigrations,
					onOpen: (openedHandle) => {
						handle = openedHandle;
					},
					open: openDatabaseClient,
					snapshot: snapshotBeforeMigrations,
				});
				if (active) {
					setState({ database: opened, status: 'ready' });
				}
			} catch (error) {
				// bootDatabase already released the connection this run opened,
				// so cleanup must not close it again; recovery retries this.
				handle = undefined;
				if (active) {
					setState({ error, status: 'error' });
				}
			}
		};

		start();

		// Release the connection this run opened — retry, Fast Refresh and a
		// future remount of the root tree all re-run this effect, and a live
		// handle left behind would be opened again on top of itself.
		return () => {
			active = false;
			if (handle) {
				closeDatabase(handle);
			}
		};
	}, [attempt]);

	const retry = useCallback(() => setAttempt((value) => value + 1), []);

	// Ready and error are both terminal for this attempt: neither may leave
	// the splash up over the screen it resolved to.
	useEffect(() => {
		if (state.status !== 'loading') {
			SplashScreen.hideAsync().catch((warning) => {
				console.warn('Failed to hide the splash screen', warning);
			});
		}
	}, [state.status]);

	if (state.status === 'loading') {
		return <LoadingState />;
	}

	if (state.status === 'error') {
		return <RecoveryState error={state.error} onRetry={retry} />;
	}

	return (
		<DatabaseContext.Provider value={state.database}>
			{children}
		</DatabaseContext.Provider>
	);
};
