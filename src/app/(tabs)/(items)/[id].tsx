import { useLocalSearchParams, useRouter } from 'expo-router';
import { Frame } from 'panelui-native/components/frame';
import { useCallback, useState } from 'react';
import { Alert as NativeAlert, View } from 'react-native';

import { confirmAlert } from '@/components/confirm-alert';
import { ErrorState } from '@/components/error-state';
import { InfoRow } from '@/components/info-row';
import { itemErrorMessage } from '@/components/item-error-message';
import { LoadingState } from '@/components/loading-state';
import { ScreenActionsMenu } from '@/components/screen-actions-menu';
import { ScreenBody } from '@/components/screen-body';
import { ScreenShell } from '@/components/screen-shell';
import { copy } from '@/copy/es-mx';
import { useDatabase } from '@/db/context';
import { useItem } from '@/db/hooks/use-items';
import { deleteItem } from '@/domain/items/delete-item';
import { itemEditHref, itemsListHref } from '@/navigation/item-routes';

const itemDateFormatter = new Intl.DateTimeFormat('es-MX', {
	dateStyle: 'medium',
	timeStyle: 'short',
});

/**
 * Formats a stored ISO timestamp for the detail, in Mexican Spanish.
 *
 * @param iso - The stored timestamp, as written by the domain writes.
 * @returns The date and short time, e.g. for the created/updated rows; a
 * malformed stored value renders as the raw string instead of throwing a
 * RangeError out of the render.
 */
const formatItemDate = (iso: string): string => {
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? iso : itemDateFormatter.format(date);
};

/**
 * One Item, read-only: its note and when it was created and last changed.
 *
 * The overflow menu carries the two ways out — edit, and a confirmed delete
 * that pops back to the list. A missing Item (deleted elsewhere, or a stale
 * link) gets the not-found state with a way back rather than a blank screen.
 */
const ItemDetailScreen = () => {
	const params = useLocalSearchParams<{ id: string }>();
	const id = Array.isArray(params.id)
		? (params.id[0] ?? '')
		: (params.id ?? '');
	const database = useDatabase();
	const router = useRouter();
	const { data, retry, status } = useItem(id);
	const [deleting, setDeleting] = useState(false);
	const title = data?.name ?? copy.items.detailTitle;

	const goBack = useCallback(() => {
		if (router.canGoBack()) {
			router.back();
		} else {
			router.replace(itemsListHref());
		}
	}, [router]);

	const goEdit = useCallback(() => {
		router.push(itemEditHref(id));
	}, [id, router]);

	const handleDelete = useCallback(async () => {
		if (deleting) {
			return;
		}
		setDeleting(true);
		try {
			const confirmed = await confirmAlert({
				cancelLabel: copy.items.deleteConfirm.cancel,
				confirmLabel: copy.items.deleteConfirm.confirm,
				message: copy.items.deleteConfirm.body,
				title: copy.items.deleteConfirm.title,
			});
			if (!confirmed) {
				setDeleting(false);
				return;
			}
			deleteItem(database, { id });
			if (router.canGoBack()) {
				router.back();
			} else {
				setDeleting(false);
				router.replace(itemsListHref());
			}
		} catch (caught) {
			setDeleting(false);
			NativeAlert.alert(copy.states.errorTitle, itemErrorMessage(caught));
		}
	}, [database, deleting, id, router]);

	if (status === 'loading') {
		return (
			<ScreenShell title={title}>
				<LoadingState />
			</ScreenShell>
		);
	}

	if (status === 'error' && !data) {
		return (
			<ScreenShell title={title}>
				<ErrorState
					actionLabel={copy.states.errorAction}
					description={copy.states.errorDescription}
					onRetry={retry}
					title={copy.states.errorTitle}
				/>
			</ScreenShell>
		);
	}

	if (!data) {
		return (
			<ScreenShell title={title}>
				<ErrorState
					actionLabel={copy.states.back}
					description={copy.items.detail.notFoundBody}
					onRetry={goBack}
					title={copy.items.detail.notFoundTitle}
				/>
			</ScreenShell>
		);
	}

	return (
		<ScreenShell
			actions={
				<ScreenActionsMenu
					actions={[
						{ label: copy.items.actions.edit, onSelect: goEdit },
						{
							destructive: true,
							disabled: deleting,
							label: copy.items.actions.delete,
							onSelect: handleDelete,
						},
					]}
				/>
			}
			title={data.name}
		>
			<ScreenBody>
				<Frame variant='plain'>
					<Frame.Panel>
						<View className='gap-4 px-4 py-4'>
							<InfoRow
								label={copy.items.detail.noteLabel}
								value={data.note ?? copy.items.detail.noteEmpty}
							/>
							<InfoRow
								label={copy.items.detail.createdLabel}
								value={formatItemDate(data.createdAt)}
							/>
							<InfoRow
								label={copy.items.detail.updatedLabel}
								value={formatItemDate(data.updatedAt)}
							/>
						</View>
					</Frame.Panel>
				</Frame>
			</ScreenBody>
		</ScreenShell>
	);
};

export default ItemDetailScreen;
