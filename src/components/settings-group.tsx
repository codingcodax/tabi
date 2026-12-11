import { Text } from 'panelui-native/primitives/text';
import type { ReactNode } from 'react';
import { View } from 'react-native';

type SettingsGroupProps = {
	children: ReactNode;
	description: string;
	title: string;
};

/**
 * One Ajustes group: a heading and its description above the frames a person
 * changes. It keeps every group's title and help text in one shape.
 */
export const SettingsGroup = ({
	children,
	description,
	title,
}: SettingsGroupProps) => (
	<View className='gap-3'>
		<View className='gap-1'>
			<Text accessibilityRole='header' size='base' weight='semibold'>
				{title}
			</Text>
			<Text muted size='sm'>
				{description}
			</Text>
		</View>
		{children}
	</View>
);
