import { Text } from 'panelui-native/primitives/text';
import { View } from 'react-native';

/** One label/value line, as the home and settings summaries show them. */
export const InfoRow = ({ label, value }: { label: string; value: string }) => (
	<View className='flex-row items-start justify-between gap-4'>
		<Text muted size='sm'>
			{label}
		</Text>
		<Text className='flex-1 text-right font-mono' size='sm'>
			{value}
		</Text>
	</View>
);
