import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';

import { StateContainer } from '@/components/state-container';

type ErrorStateProps = {
	title: string;
	description: string;
	actionLabel?: string;
	onRetry?: () => void;
};

/** Full-screen recovery state that explains what happened and offers a way back. */
export const ErrorState = ({
	title,
	description,
	actionLabel,
	onRetry,
}: ErrorStateProps) => (
	<StateContainer className='gap-2'>
		<Text accessibilityRole='header' size='xl' weight='semibold'>
			{title}
		</Text>
		<Text className='text-center' muted>
			{description}
		</Text>
		{onRetry && actionLabel ? (
			<Button className='mt-4' onPress={onRetry}>
				{actionLabel}
			</Button>
		) : null}
	</StateContainer>
);
