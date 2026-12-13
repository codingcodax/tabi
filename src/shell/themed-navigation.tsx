import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useThemeMode } from 'panelui-native/theme';
import { useEffect, useMemo } from 'react';
import { useCSSVariable } from 'uniwind';

import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { copy } from '@/copy/es-mx';
import { useWelcomeStatus } from '@/db/hooks/use-welcome-status';
import { resolveWelcomeGate } from '@/db/hooks/welcome-gate';
import { buildNavigationTheme } from '@/theme/navigation-theme';

/**
 * React Navigation paints its own theme background over every screen and
 * defaults to an opaque light grey, which sits on top of the themed background
 * underneath — so without this the page never follows the theme.
 *
 * Building the navigation theme from the live tokens fixes it for every theme
 * at once: `useCSSVariable` subscribes to theme changes, so this re-runs on
 * each switch.
 *
 * The navigator is also where first-run gating lives: the welcome screen and
 * the tab shell are both declared, and which one is reachable is decided by
 * whether the settings row says welcome has completed. Because that read is
 * live, the shell appears the instant the write commits.
 */
export const ThemedNavigation = () => {
	const { mode } = useThemeMode();
	const { retry, status, welcomeCompleted } = useWelcomeStatus();
	const [background, card, text, border, primary] = useCSSVariable([
		'--color-background',
		'--color-card',
		'--color-foreground',
		'--color-border',
		'--color-primary',
	]) as (string | undefined)[];

	/*
	 * The window itself, which is behind everything React draws and is not
	 * something a class name can reach. This theme is the app's rather than
	 * the device's: someone can be in a dark theme on a phone set to light,
	 * and then every strip the app is not painting — behind the status bar,
	 * under the navigation bar, the gap a screen transition opens — stays
	 * the light window colour. Telling the window the token closes that gap.
	 */
	useEffect(() => {
		if (background) {
			SystemUI.setBackgroundColorAsync(background).catch((warning) => {
				console.warn('Failed to sync the system background colour', warning);
			});
		}
	}, [background]);

	// Memoized before the early returns so the theme identity is stable
	// across renders that change nothing it reads; hooks order requires
	// it here rather than below the gate branches.
	const navigationTheme = useMemo(
		() =>
			buildNavigationTheme(
				mode === 'dark' ? DarkTheme : DefaultTheme,
				{ background, border, card, primary, text },
				mode
			),
		[mode, background, card, text, border, primary]
	);

	const gate = resolveWelcomeGate({ status, welcomeCompleted });

	if (gate === 'error') {
		return (
			<ErrorState
				actionLabel={copy.states.errorAction}
				description={copy.states.errorDescription}
				onRetry={retry}
				title={copy.states.errorTitle}
			/>
		);
	}

	if (gate === 'loading') {
		return <LoadingState message={copy.states.loading} />;
	}

	return (
		<ThemeProvider value={navigationTheme}>
			<Stack screenOptions={{ headerShown: false }}>
				<Stack.Protected guard={gate === 'tabs'}>
					<Stack.Screen name='(tabs)' />
				</Stack.Protected>
				<Stack.Protected guard={gate === 'welcome'}>
					<Stack.Screen name='welcome' />
				</Stack.Protected>
			</Stack>
			{/* Not style="auto": that reads the OS appearance, which is left
          unspecified for a pinned appearance. */}
			<StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
		</ThemeProvider>
	);
};
