import { useRouter } from 'expo-router';
import { Alert } from 'panelui-native/components/alert';
import { Button } from 'panelui-native/components/button';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { FormField, FormInput } from '@/components/form-field';
import { itemErrorMessage } from '@/components/item-error-message';
import { ScreenBody } from '@/components/screen-body';
import { ScreenShell } from '@/components/screen-shell';
import { copy } from '@/copy/es-mx';
import { useDatabase } from '@/db/context';
import { createItem } from '@/domain/items/create-item';
import { ItemError } from '@/domain/items/errors';
import { itemsListHref } from '@/navigation/item-routes';

/**
 * The new-Item form: a required name and an optional note.
 *
 * A rejected name (`invalidName`, `duplicateItemName`) is written under the
 * name field, where it belongs; anything else is the generic unexpected
 * failure, shown in the alert the welcome screen uses. On success the form
 * pops back to the list, which updates itself from the live read.
 */
const NewItemScreen = () => {
	const database = useDatabase();
	const router = useRouter();
	const [name, setName] = useState('');
	const [nameError, setNameError] = useState<string | null>(null);
	const [note, setNote] = useState('');
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);

	const handleNameChange = useCallback((value: string) => {
		setName(value);
		setNameError(null);
	}, []);

	const handleCancel = useCallback(() => {
		if (router.canGoBack()) {
			router.back();
		} else {
			router.replace(itemsListHref());
		}
	}, [router]);

	const handleSubmit = useCallback(() => {
		if (submitting) {
			return;
		}
		setSubmitting(true);
		setNameError(null);
		setErrorMessage(null);
		try {
			createItem(database, { name, note });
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
	}, [database, name, note, router, submitting]);

	return (
		<ScreenShell title={copy.items.newTitle}>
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
						onPress={handleCancel}
						variant='outline'
					>
						{copy.items.form.cancel}
					</Button>
				</View>
			</ScreenBody>
		</ScreenShell>
	);
};

export default NewItemScreen;
