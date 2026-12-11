import { Button, Spinner, Text } from 'panelui-native';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Uniwind } from 'uniwind';

import { copy } from '@/copy/es-mx';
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
 * The loading and error UI below is a minimal inline boot surface; Phase 3
 * replaces it with the shared state wrappers.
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
				const opened = openDatabaseClient();
				handle = opened;
				await snapshotBeforeMigrations(opened);
				if (!active) {
					return;
				}
				applyMigrations(opened);
				const settings = ensureSettingsRow(opened);
				Uniwind.setTheme(settings.appearance);
				if (active) {
					setState({ database: opened, status: 'ready' });
				}
			} catch (error) {
				// Recovery retries this; release the connection this run opened
				// so a retry does not open on top of itself.
				if (handle) {
					closeDatabase(handle);
					handle = undefined;
				}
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

	if (state.status === 'loading') {
		return (
			<View className='bg-background flex-1 items-center justify-center gap-4 px-6'>
				<Spinner label={copy.states.loadingLabel} />
			</View>
		);
	}

	if (state.status === 'error') {
		return (
			<View className='bg-background flex-1 items-center justify-center gap-2 px-6'>
				<Text accessibilityRole='header' size='xl' weight='semibold'>
					{copy.states.recoveryTitle}
				</Text>
				<Text className='text-center' muted>
					{copy.states.recoveryDescription}
				</Text>
				<Button className='mt-4' fullWidth onPress={retry}>
					{copy.states.recoveryAction}
				</Button>
			</View>
		);
	}

	return (
		<DatabaseContext.Provider value={state.database}>
			{children}
		</DatabaseContext.Provider>
	);
};
