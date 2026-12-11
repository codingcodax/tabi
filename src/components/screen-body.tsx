import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_BAR_CLEARANCE } from '@/components/screen-scaffold';

type ScreenBodyProps = {
	children: ReactNode;
	/** Space between the body's sections, in points. */
	gap?: number;
};

/**
 * The scrollable body under `ScreenShell`: the screen's horizontal margin, the
 * gap between its sections and the bottom space that clears the tab bar.
 *
 * The shell owns the header and the safe area above it, so this body starts at
 * the header's lower edge and only has to keep the last section reachable.
 */
export const ScreenBody = ({ children, gap = 20 }: ScreenBodyProps) => {
	const insets = useSafeAreaInsets();

	return (
		<ScrollView
			contentContainerStyle={{
				gap,
				paddingBottom: insets.bottom + TAB_BAR_CLEARANCE,
				paddingHorizontal: 20,
				paddingTop: 16,
			}}
			contentInsetAdjustmentBehavior='automatic'
			keyboardShouldPersistTaps='handled'
		>
			{children}
		</ScrollView>
	);
};
