import { copy } from '@/copy/es-mx';
import { ItemError } from '@/domain/items/errors';

/**
 * Turns a rejected Item write into the Spanish message a screen shows.
 *
 * An `ItemError` maps by its domain code to the items copy; anything else is
 * the generic unexpected-error message.
 */
export const itemErrorMessage = (caught: unknown): string =>
	caught instanceof ItemError
		? copy.items.errors[caught.code]
		: copy.items.errors.unexpected;
