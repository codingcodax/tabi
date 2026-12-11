import '../global.css';

import { PanelUIProvider, Text } from 'panelui-native';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { copy } from '@/copy/es-mx';

/** Minimal root shell: providers and a placeholder screen. */
export default function RootLayout() {
	return (
		<SafeAreaProvider>
			<PanelUIProvider>
				<View className='bg-background flex-1 items-center justify-center px-6'>
					<Text size='3xl' weight='bold'>
						{copy.app.name}
					</Text>
					<Text muted>{copy.app.placeholder}</Text>
				</View>
			</PanelUIProvider>
		</SafeAreaProvider>
	);
}
