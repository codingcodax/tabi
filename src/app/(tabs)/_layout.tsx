import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/components/tab-bar';
import { copy } from '@/copy/es-mx';
import { tabs } from '@/navigation/tabs';

/** Stable renderer so the navigator is not handed a new function each render. */
const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

/** The three primary tabs, drawn by Tabi's own bottom bar. */
const TabsLayout = () => (
	<Tabs screenOptions={{ headerShown: false }} tabBar={renderTabBar}>
		{tabs.map((tab) => (
			<Tabs.Screen
				key={tab.id}
				name={tab.route}
				options={{ title: copy.tabs[tab.id] }}
			/>
		))}
	</Tabs>
);

export default TabsLayout;
