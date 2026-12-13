import { useLayoutEffect } from 'react';
import { Uniwind } from 'uniwind';

import { useSharedSettings } from '@/db/hooks/use-settings';

/**
 * Applies the stored appearance preference to the whole shell.
 *
 * Renders nothing and lives inside the database tree so it can read the
 * settings row live: `system` follows the device; `light` and `dark` pin one
 * mode. A `useLayoutEffect` applies the theme before the first paint of the
 * screen that opened the read, so switching in Ajustes rarely flickers.
 *
 * Nothing applies while `data` is undefined: the provider has already applied
 * the stored appearance at boot, and falling back to `system` here would
 * override a pinned theme until the live read lands.
 */
export const AppearanceSync = () => {
	const { data } = useSharedSettings();
	const appearance = data?.appearance;

	useLayoutEffect(() => {
		if (appearance === undefined) {
			return;
		}
		Uniwind.setTheme(appearance);
	}, [appearance]);

	return null;
};
