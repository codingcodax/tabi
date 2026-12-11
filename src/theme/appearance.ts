import { useLayoutEffect } from 'react';
import { Uniwind } from 'uniwind';

/**
 * Applies the system appearance to the shell before the database is open.
 *
 * It follows the device until Ajustes has read the stored preference, at
 * which point `AppearanceSync` takes over. `system` is Uniwind's adaptive mode,
 * so the OS light/dark choice keeps working without this re-running.
 */
export const useSystemAppearance = () => {
	useLayoutEffect(() => {
		Uniwind.setTheme('system');
	}, []);
};
