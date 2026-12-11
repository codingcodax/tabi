import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { CompassIcon, EllipsisIcon, ListIcon } from 'panelui-native/icons';
import { Text } from 'panelui-native/primitives/text';
import { useCallback } from 'react';
import { Pressable, View } from 'react-native';
import { useCSSVariable } from 'uniwind';

import { copy } from '@/copy/es-mx';
import type { TabId } from '@/navigation/tabs';
import { tabs } from '@/navigation/tabs';

/** The icon drawn for each tab, at the one size the bar uses. */
const TAB_ICONS: Record<TabId, typeof CompassIcon> = {
	home: CompassIcon,
	items: ListIcon,
	settings: EllipsisIcon,
};

/** The tab id each route group maps to, so a route name finds its icon. */
const TAB_ID_BY_ROUTE: Record<string, TabId | undefined> = Object.fromEntries(
	tabs.map((tab) => [tab.route, tab.id])
);

const ICON_SIZE = 22;

type TabBarItemProps = {
	activeColor: string | undefined;
	focused: boolean;
	Icon: typeof CompassIcon;
	inactiveColor: string | undefined;
	label: string;
	onPress: () => void;
};

/** One tab: its icon, its label and the press that opens it. */
const TabBarItem = ({
	activeColor,
	focused,
	Icon,
	inactiveColor,
	label,
	onPress,
}: TabBarItemProps) => (
	<Pressable
		accessibilityLabel={label}
		accessibilityRole='button'
		accessibilityState={{ selected: focused }}
		className='flex-1 items-center justify-center gap-1 py-2'
		hitSlop={4}
		onPress={onPress}
	>
		<Icon color={focused ? activeColor : inactiveColor} size={ICON_SIZE} />
		<Text
			className={focused ? 'text-primary' : 'text-muted-foreground'}
			size='xs'
			weight={focused ? 'medium' : 'normal'}
		>
			{label}
		</Text>
	</Pressable>
);

/**
 * The app's own bottom tab bar, drawn with the theme's tokens instead of the
 * platform's native bar.
 *
 * On Android the native bar renders Material 3 chrome — a surface container, an
 * active pill indicator and Material icons — which does not match the flat
 * hairline surfaces the rest of the app uses. This draws the three tabs as a
 * plain row separated by a top hairline, with the theme's primary colour for
 * the focused tab and muted text for the rest.
 *
 * SDK 58 hands the bar its navigation through props rather than a navigation
 * object: a press emits `tabPress` so listeners can prevent it, then asks the
 * navigator to switch with `navigateToTab`.
 */
export const TabBar = ({
	state,
	descriptors,
	emitter,
	navigateToTab,
	insets,
}: BottomTabBarProps) => {
	const [primary, mutedForeground] = useCSSVariable([
		'--color-primary',
		'--color-muted-foreground',
	]) as (string | undefined)[];
	const activeColor = primary;
	const inactiveColor = mutedForeground;

	const makePressHandler = useCallback(
		(routeKey: string, focused: boolean) => () => {
			const event = emitter.emit({
				canPreventDefault: true,
				target: routeKey,
				type: 'tabPress',
			});
			if (!(focused || event.defaultPrevented)) {
				navigateToTab(routeKey);
			}
		},
		[emitter, navigateToTab]
	);

	return (
		<View
			className='border-border bg-background flex-row border-t'
			style={{ paddingBottom: insets.bottom }}
		>
			{state.routes.map((route, index) => {
				const id = TAB_ID_BY_ROUTE[route.name];
				if (!id) {
					return null;
				}

				const focused = state.index === index;

				return (
					<TabBarItem
						activeColor={activeColor}
						focused={focused}
						Icon={TAB_ICONS[id]}
						inactiveColor={inactiveColor}
						key={route.key}
						label={descriptors[route.key]?.options.title ?? copy.tabs[id]}
						onPress={makePressHandler(route.key, focused)}
					/>
				);
			})}
		</View>
	);
};
