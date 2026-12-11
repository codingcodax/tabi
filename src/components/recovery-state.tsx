import Constants from 'expo-constants';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { copyToClipboard } from '@/clipboard';
import { StateContainer } from '@/components/state-container';
import { copy } from '@/copy/es-mx';
import { DATABASE_NAME } from '@/db/client-name';
import { buildDiagnostics } from '@/diagnostics';

/** How long the button reports the last copy attempt before returning to rest. */
const COPY_FEEDBACK_MS = 2500;

type CopyState = 'idle' | 'copied' | 'failed';

type RecoveryStateProps = {
	error: unknown;
	onRetry: () => void;
};

/** The copy button's label for the current copy attempt. */
const labelFor = (state: CopyState): string => {
	if (state === 'copied') {
		return copy.states.recoveryCopied;
	}
	if (state === 'failed') {
		return copy.states.recoveryCopyFailed;
	}
	return copy.states.recoveryCopy;
};

/**
 * The screen shown when the database cannot be opened or migrated.
 *
 * It offers retry and a copyable diagnostics report, and deliberately offers no
 * way to reset: recovery never erases data to recover startup.
 */
export const RecoveryState = ({ error, onRetry }: RecoveryStateProps) => {
	const [copyState, setCopyState] = useState<CopyState>('idle');

	const handleCopyDiagnostics = useCallback(async () => {
		const report = buildDiagnostics({
			appVersion: Constants.expoConfig?.version ?? copy.app.unknownVersion,
			databaseName: DATABASE_NAME,
			error,
			platform: Platform.OS,
			platformVersion: String(Platform.Version),
			timestamp: new Date().toISOString(),
		});

		try {
			// Loaded on demand inside `copyToClipboard`, never at module scope:
			// expo-clipboard resolves a native module when it is imported, so a
			// runtime that lacks it would otherwise crash the whole app before
			// this recovery screen it is meant to draw could even mount.
			const copied = await copyToClipboard(report);
			setCopyState(copied ? 'copied' : 'failed');
		} catch (failure) {
			console.warn('Failed to copy the startup diagnostics', failure);
			setCopyState('failed');
		}
	}, [error]);

	// The confirmation belongs to the last attempt, not to the screen.
	useEffect(() => {
		if (copyState === 'idle') {
			return;
		}
		const timer = setTimeout(() => setCopyState('idle'), COPY_FEEDBACK_MS);
		return () => clearTimeout(timer);
	}, [copyState]);

	return (
		<StateContainer className='gap-2'>
			<Text accessibilityRole='header' size='xl' weight='semibold'>
				{copy.states.recoveryTitle}
			</Text>
			<Text className='text-center' muted>
				{copy.states.recoveryDescription}
			</Text>
			<Button className='mt-4' fullWidth onPress={onRetry}>
				{copy.states.recoveryAction}
			</Button>
			<Button fullWidth onPress={handleCopyDiagnostics} variant='outline'>
				{labelFor(copyState)}
			</Button>
		</StateContainer>
	);
};
