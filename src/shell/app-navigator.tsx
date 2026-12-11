import { DatabaseProvider } from '@/db/provider';
import { ThemedNavigation } from '@/shell/themed-navigation';
import { AppearanceSync } from '@/theme/appearance-sync';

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
		{/* Applies the stored appearance; renders nothing. */}
		<AppearanceSync />
		<ThemedNavigation />
	</DatabaseProvider>
);

export default AppNavigator;
