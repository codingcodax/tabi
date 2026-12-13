import type { FabProps } from 'panelui-native/components/fab';
import { Fab } from 'panelui-native/components/fab';

/** Distance from the screen's edges for every floating action button. */
export const FAB_OFFSET = 20;

/** The glyph on a floating action button's trigger, in points. */
export const FAB_ICON_SIZE = 20;

/**
 * A floating action button parked in the bottom-right corner by default.
 *
 * It is rendered over the screen body rather than in the flow, so the screen
 * root — where it is placed — decides what its scrim covers.
 */
export const ScreenFab = ({
	offset = FAB_OFFSET,
	placement = 'bottom-right',
	size = 'sm',
	...props
}: FabProps) => (
	<Fab offset={offset} placement={placement} size={size} {...props} />
);
