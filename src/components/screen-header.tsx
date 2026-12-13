import { useCanGoBack, useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { ChevronLeftIcon } from 'panelui-native/icons';
import { Text } from 'panelui-native/primitives/text';
import type { ReactNode } from 'react';
import { useCallback } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { copy } from '@/copy/es-mx';

type ScreenHeaderProps = {
	/** The screen's name, empty while a detail screen has not resolved. */
	title: string;
	/** Controls pinned to the trailing edge, after the title. */
	actions?: ReactNode;
};

/**
 * The header for a screen inside a stack.
 *
 * That stack draws no native header: this replaces the header with the two
 * things it showed — a back control and the title — over the device's top
 * safe area. The back control renders only when the stack can go back, so
 * a deep-linked or root screen never shows a control that goes nowhere.
 */
export const ScreenHeader = ({ title, actions }: ScreenHeaderProps) => {
	const router = useRouter();
	const canGoBack = useCanGoBack();
	const insets = useSafeAreaInsets();

	const goBack = useCallback(() => {
		if (router.canGoBack()) {
			router.back();
		}
	}, [router]);

	return (
		<View
			className='border-border bg-background flex-row items-center gap-1 border-b pe-4'
			style={{ paddingTop: insets.top }}
		>
			{canGoBack ? (
				<Button
					accessibilityLabel={copy.a11y.back}
					onPress={goBack}
					size='icon'
					variant='ghost'
				>
					<ChevronLeftIcon size={24} />
				</Button>
			) : null}
			<Text
				accessibilityRole='header'
				className='flex-1'
				numberOfLines={1}
				size='lg'
				weight='semibold'
			>
				{title}
			</Text>
			{actions ? (
				<View className='flex-row items-center gap-1'>{actions}</View>
			) : null}
		</View>
	);
};
