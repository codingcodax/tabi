import { useFocusEffect } from 'expo-router';
import type { FabGroupProps, FabProps } from 'panelui-native/components/fab';
import { Fab } from 'panelui-native/components/fab';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Distance from the screen's edges for every floating action button. */
export const FAB_OFFSET = 20;

/** The glyph on a floating action button's trigger, in points. */
export const FAB_ICON_SIZE = 20;

/** The glyph on a floating action button's action, in points. */
export const FAB_ACTION_ICON_SIZE = 18;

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

/**
 * A speed dial for a screen's several actions, in the same corner and at the
 * same offset as `ScreenFab`.
 *
 * The dial is closed when its screen loses focus. The group is not portalled,
 * so an open dial on a screen that is still mounted would keep its scrim and
 * back handler active behind the screen that replaced it.
 */
export const ScreenFabGroup = ({
	offset = FAB_OFFSET,
	onOpenChange,
	open: openProp,
	placement = 'bottom-right',
	size = 'sm',
	...props
}: FabGroupProps) => {
	const [internalOpen, setInternalOpen] = useState(false);
	const open = openProp ?? internalOpen;

	const handleOpenChange = useCallback(
		(next: boolean) => {
			if (openProp === undefined) {
				setInternalOpen(next);
			}
			onOpenChange?.(next);
		},
		[onOpenChange, openProp]
	);

	const onOpenChangeRef = useRef(onOpenChange);
	useEffect(() => {
		onOpenChangeRef.current = onOpenChange;
	}, [onOpenChange]);

	useFocusEffect(
		useCallback(
			() => () => {
				setInternalOpen(false);
				onOpenChangeRef.current?.(false);
			},
			[]
		)
	);

	return (
		<Fab.Group
			offset={offset}
			onOpenChange={handleOpenChange}
			open={open}
			placement={placement}
			size={size}
			{...props}
		/>
	);
};
