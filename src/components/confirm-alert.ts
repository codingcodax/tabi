import { Alert as NativeAlert } from 'react-native';

export type ConfirmAlertLabels = {
	cancelLabel: string;
	confirmLabel: string;
	message: string;
	title: string;
};

/**
 * Shows a two-button confirmation and resolves true for the confirm action.
 * Dismissing or cancelling resolves false.
 */
export const confirmAlert = (labels: ConfirmAlertLabels): Promise<boolean> =>
	new Promise((resolve) => {
		NativeAlert.alert(
			labels.title,
			labels.message,
			[
				{
					onPress: () => resolve(false),
					style: 'cancel',
					text: labels.cancelLabel,
				},
				{ onPress: () => resolve(true), text: labels.confirmLabel },
			],
			{ cancelable: true, onDismiss: () => resolve(false) }
		);
	});
