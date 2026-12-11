import { Button } from 'panelui-native/components/button';
import { Menu } from 'panelui-native/components/menu';
import { EllipsisIcon } from 'panelui-native/icons';

import { copy } from '@/copy/es-mx';

export type ScreenAction = {
	label: string;
	onSelect: () => void;
	destructive?: boolean;
	disabled?: boolean;
};

type ScreenActionsMenuProps = {
	actions: ScreenAction[];
	label?: string;
};

/**
 * The header's overflow menu: a trailing ellipsis that opens the screen's
 * actions, with destructive ones drawn in the destructive colour.
 */
export const ScreenActionsMenu = ({
	actions,
	label = copy.states.moreActions,
}: ScreenActionsMenuProps) => (
	<Menu>
		<Menu.Trigger>
			<Button accessibilityLabel={label} size='icon' variant='ghost'>
				<EllipsisIcon size={24} />
			</Button>
		</Menu.Trigger>
		{/* Content-fit panels collapse flexible labels, so the menu needs a width floor. */}
		<Menu.Content align='end' minWidth={220}>
			{actions.map((action) => (
				<Menu.Item
					disabled={action.disabled}
					key={action.label}
					onSelect={action.onSelect}
					variant={action.destructive ? 'destructive' : 'default'}
				>
					{action.label}
				</Menu.Item>
			))}
		</Menu.Content>
	</Menu>
);
