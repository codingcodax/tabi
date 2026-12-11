import { items } from './item';
import { appSettings } from './settings';

/**
 * The Drizzle schema map handed to every database connection. Drizzle needs one
 * object naming every table; the tables themselves stay in focused modules.
 */
export const schema = {
	appSettings,
	items,
};

export type Schema = typeof schema;
