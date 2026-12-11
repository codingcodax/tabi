import { Link } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { EmptyState } from 'panelui-native/components/empty-state';
import { View } from 'react-native';

import { copy } from '@/copy/es-mx';

/** Fallback route for URLs that match no screen. */
const NotFoundScreen = () => (
	<View className='bg-background flex-1 px-6'>
		<EmptyState>
			<EmptyState.Header>
				<EmptyState.Title>{copy.states.notFoundTitle}</EmptyState.Title>
				<EmptyState.Description>
					{copy.states.notFoundDescription}
				</EmptyState.Description>
			</EmptyState.Header>
			<EmptyState.Content>
				<Link asChild href='/'>
					<Button accessibilityLabel={copy.a11y.back}>
						{copy.states.notFoundAction}
					</Button>
				</Link>
			</EmptyState.Content>
		</EmptyState>
	</View>
);

export default NotFoundScreen;
