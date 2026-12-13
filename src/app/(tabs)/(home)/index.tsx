import Constants from 'expo-constants';
import type { Href } from 'expo-router';
import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { useCallback } from 'react';
import { View } from 'react-native';

import { InfoRow } from '@/components/info-row';
import { ScreenScaffold } from '@/components/screen-scaffold';
import { copy } from '@/copy/es-mx';
import { useSharedSettings } from '@/db/hooks/use-settings';

/** The Elementos tab, addressed by both groups so it resolves from Inicio. */
const ITEMS_TAB_HREF: Href = '/(tabs)/(items)';

/**
 * Inicio: the app at a glance — its version, the appearance in force, and
 * the way into Elementos.
 */
const HomeScreen = () => {
	const router = useRouter();
	const { data } = useSharedSettings();
	const version = Constants.expoConfig?.version ?? copy.app.unknownVersion;
	const appearance = data?.appearance ?? 'system';

	const openItems = useCallback(() => {
		router.push(ITEMS_TAB_HREF);
	}, [router]);

	return (
		<ScreenScaffold title={copy.tabs.home}>
			<View className='gap-4'>
				<InfoRow label={copy.settings.about.version} value={version} />
				<InfoRow
					label={copy.settings.appearance.title}
					value={copy.settings.appearance.options[appearance]}
				/>
				<Button onPress={openItems}>{copy.tabs.items}</Button>
			</View>
		</ScreenScaffold>
	);
};

export default HomeScreen;
