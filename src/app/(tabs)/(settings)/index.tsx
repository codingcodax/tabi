import Constants from 'expo-constants';
import { Alert } from 'panelui-native/components/alert';
import { Frame } from 'panelui-native/components/frame';
import { RadioGroup } from 'panelui-native/components/radio-group';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ErrorState } from '@/components/error-state';
import { FormChoiceItem, FormField } from '@/components/form-field';
import { InfoRow } from '@/components/info-row';
import { LoadingState } from '@/components/loading-state';
import { ScreenScaffold } from '@/components/screen-scaffold';
import { settingsErrorMessage } from '@/components/settings-error-message';
import { SettingsGroup } from '@/components/settings-group';
import { copy } from '@/copy/es-mx';
import { useDatabase } from '@/db/context';
import { useSharedSettings } from '@/db/hooks/use-settings';
import { APPEARANCES } from '@/db/schema/settings';
import {
	isAppearance,
	updateAppearance,
} from '@/domain/settings/update-appearance';

/**
 * Ajustes: the appearance the shell applies, and what this build is.
 *
 * The preference is stored on the settings row and applied by
 * `AppearanceSync`, so choosing a theme repaints the whole app without a
 * reload. `System` follows the device; `light` and `dark` pin one mode.
 */
const SettingsScreen = () => {
	const database = useDatabase();
	const { data, retry, status } = useSharedSettings();
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const version = Constants.expoConfig?.version ?? copy.app.unknownVersion;

	const handleChange = useCallback(
		(value: string) => {
			if (!isAppearance(value)) {
				return;
			}
			try {
				updateAppearance(database, { appearance: value });
				setErrorMessage(null);
			} catch (caught) {
				setErrorMessage(settingsErrorMessage(caught));
			}
		},
		[database]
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
	} else {
		body = (
			<View className='gap-6'>
				{errorMessage ? (
					<Alert variant='destructive'>
						<Alert.Indicator />
						<Alert.Content>
							<Alert.Title>{copy.states.errorTitle}</Alert.Title>
							<Alert.Description>{errorMessage}</Alert.Description>
						</Alert.Content>
					</Alert>
				) : null}

				<SettingsGroup
					description={copy.settings.appearance.description}
					title={copy.settings.appearance.title}
				>
					<Frame variant='plain'>
						<Frame.Panel>
							<View className='gap-2 px-4 py-4'>
								<FormField label={copy.settings.appearance.title}>
									<RadioGroup
										onValueChange={handleChange}
										value={data?.appearance}
										variant='card'
									>
										{APPEARANCES.map((option) => (
											<FormChoiceItem
												key={option}
												label={copy.settings.appearance.options[option]}
												value={option}
											/>
										))}
									</RadioGroup>
								</FormField>
							</View>
						</Frame.Panel>
					</Frame>
				</SettingsGroup>

				<SettingsGroup
					description={copy.settings.about.description}
					title={copy.settings.about.title}
				>
					<Frame variant='plain'>
						<Frame.Panel>
							<View className='px-4 py-4'>
								<InfoRow label={copy.settings.about.version} value={version} />
							</View>
						</Frame.Panel>
					</Frame>
				</SettingsGroup>
			</View>
		);
	}

	return (
		<ScreenScaffold title={copy.settings.title}>
			<View className='flex-1'>{body}</View>
		</ScreenScaffold>
	);
};

export default SettingsScreen;
