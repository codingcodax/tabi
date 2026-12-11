/**
 * The three primary tabs, in display order.
 *
 * Each entry names the route group it owns. The tab bar draws its own icon and
 * label per id, so no native icon font or SF Symbol has to be bundled for the
 * shell. Labels and accessibility text come from the centralized copy module.
 */
export const tabs = [
	{ id: 'home', route: '(home)' },
	{ id: 'items', route: '(items)' },
	{ id: 'settings', route: '(settings)' },
] as const;

export type TabId = (typeof tabs)[number]['id'];
