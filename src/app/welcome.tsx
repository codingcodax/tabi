import { Alert } from 'panelui-native/components/alert';
import { Button } from 'panelui-native/components/button';
import { RadioGroup } from 'panelui-native/components/radio-group';
import { Text } from 'panelui-native/primitives/text';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { FormChoiceItem, FormField } from '@/components/form-field';
import { ScreenBody } from '@/components/screen-body';
import { ScreenShell } from '@/components/screen-shell';
import { welcomeErrorMessage } from '@/components/welcome-error-message';
import { copy } from '@/copy/es-mx';
import { useDatabase } from '@/db/context';
import { useSharedSettings } from '@/db/hooks/use-settings';
import type { Appearance } from '@/db/schema/settings';
import { APPEARANCES } from '@/db/schema/settings';
import { completeWelcome } from '@/domain/welcome/complete-welcome';

/**
 * First-run welcome: choose an appearance, then mark welcome completed on
 * the settings row. The navigation guard reacts to that write rather than
 * this screen navigating itself.
 *
 * The choice starts from the stored preference when the settings read has
 * one, and from `system` until it does or if it never arrives; an explicit
 * pick always wins over either.
 */
const WelcomeScreen = () => {
	const database = useDatabase();
	const { data } = useSharedSettings();
	const [picked, setPicked] = useState<Appearance | null>(null);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const appearance = picked ?? data?.appearance ?? 'system';

	const handleChange = useCallback((value: string) => {
		if ((APPEARANCES as readonly string[]).includes(value)) {
			setPicked(value as Appearance);
		}
	}, []);

	const handleSubmit = useCallback(() => {
		if (submitting) {
			return;
		}
		setSubmitting(true);
		try {
			completeWelcome(database, { appearance });
			setErrorMessage(null);
		} catch (caught) {
			setSubmitting(false);
			setErrorMessage(welcomeErrorMessage(caught));
		}
	}, [appearance, database, submitting]);

	return (
		<ScreenShell title={copy.welcome.title}>
			<ScreenBody>
				<Text muted>{copy.welcome.body}</Text>

				{errorMessage ? (
					<Alert variant='destructive'>
						<Alert.Indicator />
						<Alert.Content>
							<Alert.Title>{copy.states.errorTitle}</Alert.Title>
							<Alert.Description>{errorMessage}</Alert.Description>
						</Alert.Content>
					</Alert>
				) : null}

				<FormField label={copy.welcome.appearanceLabel}>
					<RadioGroup
						onValueChange={handleChange}
						value={appearance}
						variant='card'
					>
						{APPEARANCES.map((option) => (
							<FormChoiceItem
								key={option}
								label={copy.welcome.options[option]}
								value={option}
							/>
						))}
					</RadioGroup>
				</FormField>

				<View>
					<Button
						disabled={submitting}
						fullWidth
						loading={submitting}
						onPress={handleSubmit}
					>
						{copy.welcome.cta}
					</Button>
				</View>
			</ScreenBody>
		</ScreenShell>
	);
};

export default WelcomeScreen;
