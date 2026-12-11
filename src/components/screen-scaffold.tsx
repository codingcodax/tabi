import { Text } from 'panelui-native/primitives/text';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Bottom space that keeps content clear of the native tab bar. Native tabs
 * expose no measured height, so this is a deliberate constant rather than a
 * value read back from the platform.
 */
export const TAB_BAR_CLEARANCE = 96;

type ScreenScaffoldProps = {
	title: string;
	description?: string;
	children?: ReactNode;
	fab?: ReactNode;
};

/**
 * Shared frame for a tab's root screen: a large title, an optional subtitle
 * and a scrollable body that respects the device safe areas and clears the
 * tab bar on both platforms.
 *
 * `fab` is rendered over the body rather than inside the scroll view, so it
 * can be absolutely placed and its scrim covers the whole screen.
 */
export const ScreenScaffold = ({
	title,
	description,
	children,
	fab,
}: ScreenScaffoldProps) => {
	const insets = useSafeAreaInsets();

	return (
		<View className='bg-background flex-1'>
			<ScrollView
				contentContainerStyle={{
					flexGrow: 1,
					gap: 20,
					paddingBottom: insets.bottom + TAB_BAR_CLEARANCE,
					paddingHorizontal: 20,
					paddingTop: insets.top + 16,
				}}
				contentInsetAdjustmentBehavior='never'
			>
				<View className='gap-1'>
					<Text accessibilityRole='header' size='3xl' weight='bold'>
						{title}
					</Text>
					{description ? <Text muted>{description}</Text> : null}
				</View>
				<View className='flex-1'>{children}</View>
			</ScrollView>
			{fab}
		</View>
	);
};
