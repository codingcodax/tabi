import type { ReactNode } from 'react';
import { View } from 'react-native';

import { ScreenHeader } from '@/components/screen-header';

type ScreenShellProps = {
	actions?: ReactNode;
	children: ReactNode;
	fab?: ReactNode;
	title: string;
};

/**
 * A pushed screen inside a navigation stack: the drawn header, then the body.
 *
 * The stacks draw no native header — see `ScreenHeader` — so every screen that
 * used one wraps its body here. It also gives the body the themed background
 * and the full-height box the native header used to imply, so a loading or
 * error state centres in the space under the header rather than the whole
 * screen.
 */
export const ScreenShell = ({
	actions,
	children,
	fab,
	title,
}: ScreenShellProps) => (
	<View className='bg-background flex-1'>
		<ScreenHeader actions={actions} title={title} />
		{children}
		{fab}
	</View>
);
