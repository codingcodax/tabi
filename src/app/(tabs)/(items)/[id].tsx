import { Text } from 'panelui-native/primitives/text';

import { ScreenBody } from '@/components/screen-body';
import { ScreenShell } from '@/components/screen-shell';
import { copy } from '@/copy/es-mx';

/**
 * Placeholder for the Item detail. Phase 4 replaces it with the real screen.
 */
const ItemDetailScreen = () => (
	<ScreenShell title={copy.items.detailTitle}>
		<ScreenBody>
			<Text muted>{copy.items.placeholders.detail}</Text>
		</ScreenBody>
	</ScreenShell>
);

export default ItemDetailScreen;
