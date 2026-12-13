import type { Href } from 'expo-router';

/**
 * The fully-qualified Item routes, named once so a route rename is a compile
 * error against the route tree rather than a silent navigation failure. The
 * Items stack lives inside the tabs group, so each href names both groups to
 * reach it from anywhere in the app.
 */

/** The Items list: the stack root the forms fall back to without a back stack. */
export const itemsListHref = (): Href => '/(tabs)/(items)';

/** The form that creates one Item. */
export const newItemHref = (): Href => '/(tabs)/(items)/new';

/** The read-only detail for one Item. */
export const itemDetailHref = (id: string): Href => `/(tabs)/(items)/${id}`;

/** The form that corrects one Item. */
export const itemEditHref = (id: string): Href => `/(tabs)/(items)/edit/${id}`;
