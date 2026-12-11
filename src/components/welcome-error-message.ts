import { copy } from '@/copy/es-mx';
import { SettingsError } from '@/domain/settings/errors';
import { WelcomeError } from '@/domain/welcome/errors';

/**
 * Turns a rejected welcome completion into the Spanish message the screen shows.
 *
 * Completing welcome refuses with a `WelcomeError`, and validates its
 * appearance input through the settings error, so both map by code to the
 * welcome copy; anything else is the generic unexpected-error message.
 */
export const welcomeErrorMessage = (caught: unknown): string => {
	if (caught instanceof WelcomeError || caught instanceof SettingsError) {
		return copy.welcome.errors[caught.code];
	}
	return copy.welcome.errors.unexpected;
};
