import { cn } from 'panelui-native/utils/cn';
import type { ReactNode } from 'react';
import { View } from 'react-native';

type StateContainerProps = {
	children: ReactNode;
	className?: string;
};

/** Full-screen centred surface shared by the loading and error states. */
export const StateContainer = ({
	children,
	className,
}: StateContainerProps) => (
	<View
		className={cn(
			'bg-background flex-1 items-center justify-center px-6',
			className
		)}
	>
		{children}
	</View>
);
