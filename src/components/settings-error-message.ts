import { copy } from '@/copy/es-mx';
import { SettingsError } from '@/domain/settings/errors';

/**
 * Turns a rejected settings write into the Spanish message a group shows.
 *
 * Every Ajustes group commits through the same settings operations, so they
 * share one mapping from `SettingsError` code to copy; anything else is the
 * generic unexpected-error message.
 */
export const settingsErrorMessage = (caught: unknown): string =>
	caught instanceof SettingsError
		? copy.settings.errors[caught.code]
		: copy.settings.errors.unexpected;
