import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { EmptyState } from 'panelui-native/components/empty-state';
import { Frame } from 'panelui-native/components/frame';
import { PlusIcon } from 'panelui-native/icons';
import type { ReactNode } from 'react';
import { useCallback } from 'react';
import { View } from 'react-native';

import { ErrorState } from '@/components/error-state';
import { LoadingState } from '@/components/loading-state';
import { FAB_ICON_SIZE, ScreenFab } from '@/components/screen-fab';
import { ScreenScaffold } from '@/components/screen-scaffold';
import { copy } from '@/copy/es-mx';
import { useItems } from '@/db/hooks/use-items';
import { itemDetailHref, newItemHref } from '@/navigation/item-routes';

/**
 * Elementos: every Item by name, newest first, from the live read.
 *
 * Loading, failure and the empty list each get their own surface; a row
 * press opens the item's detail, and the floating button — or the empty
 * state's action — opens the new form.
 */
const ItemsScreen = () => {
	const router = useRouter();
	const { data, retry, status } = useItems();

	const openNew = useCallback(() => {
		router.push(newItemHref());
	}, [router]);

	const openItem = useCallback(
		(id: string) => () => {
			router.push(itemDetailHref(id));
		},
		[router]
	);

	const fab = (
		<ScreenFab
			accessibilityLabel={copy.items.fabNew}
			icon={<PlusIcon size={FAB_ICON_SIZE} />}
			onPress={openNew}
		/>
	);

	let body: ReactNode;
	if (status === 'loading') {
		body = <LoadingState />;
	} else if (status === 'error') {
		body = (
			<ErrorState
				actionLabel={copy.states.errorAction}
				description={copy.states.errorDescription}
				onRetry={retry}
				title={copy.states.errorTitle}
			/>
		);
	} else if (data.length === 0) {
		body = (
			<EmptyState>
				<EmptyState.Header>
					<EmptyState.Title>{copy.items.emptyTitle}</EmptyState.Title>
					<EmptyState.Description>
						{copy.items.emptyBody}
					</EmptyState.Description>
				</EmptyState.Header>
				<EmptyState.Content>
					<Button onPress={openNew}>{copy.items.actions.new}</Button>
				</EmptyState.Content>
			</EmptyState>
		);
	} else {
		body = (
			<Frame variant='plain'>
				<Frame.Panel>
					{data.map((item) => (
						<Frame.Row chevron key={item.id} onPress={openItem(item.id)}>
							<Frame.Content>
								<Frame.Title>{item.name}</Frame.Title>
								{item.note ? (
									<Frame.Description>{item.note}</Frame.Description>
								) : null}
							</Frame.Content>
						</Frame.Row>
					))}
				</Frame.Panel>
			</Frame>
		);
	}

	return (
		<ScreenScaffold fab={fab} title={copy.items.title}>
			<View className='flex-1'>{body}</View>
		</ScreenScaffold>
	);
};

export default ItemsScreen;
