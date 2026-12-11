import * as SplashScreen from 'expo-splash-screen';
import { useLayoutEffect, useRef } from 'react';
import { Uniwind } from 'uniwind';

import { useSettings } from '@/db/hooks/use-settings';

/**
 * Applies the stored appearance preference to the whole shell.
 *
 * Renders nothing and lives inside the database tree so it can read the
 * settings row live: `system` follows the device; `light` and `dark` pin one
 * mode. A `useLayoutEffect` applies the theme before the first paint of the
 * screen that opened the read, so switching in Ajustes rarely flickers.
 *
 * The splash screen hides here, once the settings read has first succeeded:
 * that is the first moment the shell knows the stored appearance, so hiding
 * any earlier would flash the wrong theme and hiding any later would leave
 * the splash up over a ready app.
 */
export const AppearanceSync = () => {
	const { data, status } = useSettings();
	const appearance = data?.appearance ?? 'system';
	const splashHidden = useRef(false);

	useLayoutEffect(() => {
		Uniwind.setTheme(appearance);
	}, [appearance]);

	useLayoutEffect(() => {
		if (status !== 'ready' || data === undefined || splashHidden.current) {
			return;
		}
		splashHidden.current = true;
		SplashScreen.hideAsync().catch((warning) => {
			console.warn('Failed to hide the splash screen', warning);
		});
	}, [data, status]);

	return null;
};
