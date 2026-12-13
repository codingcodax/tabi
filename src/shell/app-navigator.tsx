import type { ReactNode } from 'react';
import { SettingsContext, useSettings } from '@/db/hooks/use-settings';
import { DatabaseProvider } from '@/db/provider';
import { ThemedNavigation } from '@/shell/themed-navigation';
import { AppearanceSync } from '@/theme/appearance-sync';

/**
 * The shell's single settings subscription, shared by the appearance sync,
 * the navigator gate and every screen. One attempt/retry serves all of
 * them: a retry from any consumer also resets the shell reads.
 */
const SettingsProvider = ({ children }: { children: ReactNode }) => {
	const settings = useSettings();

	return (
		<SettingsContext.Provider value={settings}>
			{children}
		</SettingsContext.Provider>
	);
};

/**
 * Everything that depends on the SQLite driver: the open connection, the live
 * welcome read it serves, and the router those decide between.
 *
 * It lives behind a dynamic import in `AppRoot` so the driver is not on the
 * startup path. The module still evaluates to nothing if the native driver is
 * missing, and the loader turns that into the recovery screen.
 */
const AppNavigator = () => (
	<DatabaseProvider>
		<SettingsProvider>
			{/* Applies the stored appearance; renders nothing. */}
			<AppearanceSync />
			<ThemedNavigation />
		</SettingsProvider>
	</DatabaseProvider>
);

export default AppNavigator;
