import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert } from 'panelui-native/components/alert';
import { Button } from 'panelui-native/components/button';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { ErrorState } from '@/components/error-state';
import { FormField, FormInput } from '@/components/form-field';
import { itemErrorMessage } from '@/components/item-error-message';
import { LoadingState } from '@/components/loading-state';
import { ScreenBody } from '@/components/screen-body';
import { ScreenShell } from '@/components/screen-shell';
import { copy } from '@/copy/es-mx';
import { useDatabase } from '@/db/context';
import { useItem } from '@/db/hooks/use-items';
import { ItemError } from '@/domain/items/errors';
import { updateItem } from '@/domain/items/update-item';
import { itemsListHref } from '@/navigation/item-routes';

/**
 * The edit-Item form: the new screen's fields, prefilled from the Item.
 *
 * The draft is seeded exactly once per Item id, when the live read first
 * delivers that Item; later emissions from that same read never overwrite
 * what the person is typing. If the route id changes on this mounted
 * screen, the seed guard clears so the new Item seeds instead of the
 * previous draft being submitted under the new id. Until that first
 * delivery the form is not rendered at all — loading, a failed read and a
 * missing Item each get their own state.
 */
const EditItemScreen = () => {
	const params = useLocalSearchParams<{ id: string }>();
	const id = Array.isArray(params.id)
		? (params.id[0] ?? '')
		: (params.id ?? '');
	const database = useDatabase();
	const router = useRouter();
	const { data, retry, status } = useItem(id);
	const [name, setName] = useState('');
	const [nameError, setNameError] = useState<string | null>(null);
	const [note, setNote] = useState('');
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const [prefilledForId, setPrefilledForId] = useState<string | null>(null);

	// Adjust during render so a new route id never shows the previous
	// Item's seeded draft before the seed effect below runs.
	if (prefilledForId !== null && prefilledForId !== id) {
		setPrefilledForId(null);
	}

	useEffect(() => {
		if (data && data.id === id && prefilledForId !== id) {
			setName(data.name);
			setNote(data.note ?? '');
			setPrefilledForId(id);
		}
	}, [data, id, prefilledForId]);

	const isPrefilled = prefilledForId === id;

	const goBack = useCallback(() => {
		if (router.canGoBack()) {
			router.back();
		} else {
			router.replace(itemsListHref());
		}
	}, [router]);

	const handleNameChange = useCallback((value: string) => {
		setName(value);
		setNameError(null);
	}, []);

	const handleSubmit = useCallback(() => {
		if (submitting) {
			return;
		}
		setSubmitting(true);
		setNameError(null);
		setErrorMessage(null);
		try {
			updateItem(database, { id, name, note });
			if (router.canGoBack()) {
				router.back();
			} else {
				setSubmitting(false);
				router.replace(itemsListHref());
			}
		} catch (caught) {
			setSubmitting(false);
			if (
				caught instanceof ItemError &&
				(caught.code === 'invalidName' || caught.code === 'duplicateItemName')
			) {
				setNameError(itemErrorMessage(caught));
			} else {
				setErrorMessage(itemErrorMessage(caught));
			}
		}
	}, [database, id, name, note, router, submitting]);

	if (status === 'loading') {
		return (
			<ScreenShell title={copy.items.editTitle}>
				<LoadingState />
			</ScreenShell>
		);
	}

	if (status === 'error' && !data) {
		return (
			<ScreenShell title={copy.items.editTitle}>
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
			<ScreenShell title={copy.items.editTitle}>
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
		<ScreenShell title={copy.items.editTitle}>
			{isPrefilled ? (
				<ScreenBody>
					{errorMessage ? (
						<Alert variant='destructive'>
							<Alert.Indicator />
							<Alert.Content>
								<Alert.Title>{copy.states.errorTitle}</Alert.Title>
								<Alert.Description>{errorMessage}</Alert.Description>
							</Alert.Content>
						</Alert>
					) : null}

					<FormField
						errorMessage={nameError ?? undefined}
						isRequired
						label={copy.items.form.nameLabel}
					>
						<FormInput
							onChangeText={handleNameChange}
							placeholder={copy.items.form.namePlaceholder}
							value={name}
						/>
					</FormField>

					<FormField label={copy.items.form.noteLabel}>
						<FormInput
							className='h-auto'
							multiline
							numberOfLines={4}
							onChangeText={setNote}
							placeholder={copy.items.form.notePlaceholder}
							textAlignVertical='top'
							value={note}
						/>
					</FormField>

					<View className='gap-3'>
						<Button
							disabled={submitting}
							fullWidth
							loading={submitting}
							onPress={handleSubmit}
						>
							{copy.items.form.save}
						</Button>
						<Button
							disabled={submitting}
							fullWidth
							onPress={goBack}
							variant='outline'
						>
							{copy.items.form.cancel}
						</Button>
					</View>
				</ScreenBody>
			) : (
				<LoadingState />
			)}
		</ScreenShell>
	);
};

export default EditItemScreen;
