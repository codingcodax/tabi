import { IconColorProvider } from 'panelui-native/icons';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';
import { useCSSVariable } from 'uniwind';

type IconButtonProps = {
	label: string;
	onPress: () => void;
	children: ReactNode;
};

/**
 * One round header action: a 40×40 muted button holding a single 20pt icon.
 * The button owns the foreground token, so its icon inherits the colour without
 * every caller reading the variable itself.
 */
export const IconButton = ({ label, onPress, children }: IconButtonProps) => {
	const [foreground] = useCSSVariable(['--color-foreground']) as (
		| string
		| undefined
	)[];

	return (
		<Pressable
			accessibilityLabel={label}
			accessibilityRole='button'
			className='bg-muted h-10 w-10 items-center justify-center rounded-full active:opacity-70'
			onPress={onPress}
		>
			<IconColorProvider color={foreground}>{children}</IconColorProvider>
		</Pressable>
	);
};
