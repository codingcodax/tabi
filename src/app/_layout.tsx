// First, and it has to be first: this is what loads the Tailwind pipeline and
// the theme tokens every class name below resolves through.
import '../global.css';

import type { ErrorBoundaryProps } from 'expo-router';
import { PanelUIProvider } from 'panelui-native/provider';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorState } from '@/components/error-state';
import { copy } from '@/copy/es-mx';
import { AppRoot } from '@/shell/app-root';
import { useSystemAppearance } from '@/theme/appearance';

/** Recovery screen for failures raised while rendering a route. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
	return (
		<SafeAreaProvider>
			<PanelUIProvider>
				<ErrorState
					actionLabel={copy.states.errorAction}
					description={copy.states.errorDescription}
					onRetry={retry}
					title={copy.states.errorTitle}
				/>
			</PanelUIProvider>
		</SafeAreaProvider>
	);
}

/**
 * The root shell.
 *
 * Deliberately thin: it imports nothing that touches the database driver, so
 * evaluating it can never be the thing that fails. The providers that do live
 * behind `AppRoot`'s dynamic import, which is also what lets a driver that
 * will not load be reported instead of crashing the route tree.
 */
export default function RootLayout() {
	useSystemAppearance();

	return (
		<SafeAreaProvider>
			{/* Owns the portal host that dialogs, sheets, menus and toasts render
          into. Overlays mount into it, so it has to be above every screen. */}
			<PanelUIProvider>
				<AppRoot />
			</PanelUIProvider>
		</SafeAreaProvider>
	);
}
