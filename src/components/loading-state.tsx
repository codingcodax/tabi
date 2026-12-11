import { Spinner } from 'panelui-native/components/spinner';
import { Text } from 'panelui-native/primitives/text';

import { StateContainer } from '@/components/state-container';
import { copy } from '@/copy/es-mx';

type LoadingStateProps = {
	message?: string;
};

/** Full-screen loading state for work that gates the first meaningful render. */
export const LoadingState = ({ message }: LoadingStateProps) => (
	<StateContainer className='gap-4'>
		{/* With no visible message the spinner is the only sign of the wait, so it
        carries the label; with one, the text announces it instead. */}
		<Spinner label={message ? undefined : copy.states.loadingLabel} />
		{message ? <Text muted>{message}</Text> : null}
	</StateContainer>
);
