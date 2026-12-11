import { Text } from 'panelui-native/primitives/text';

import { ScreenBody } from '@/components/screen-body';
import { ScreenShell } from '@/components/screen-shell';
import { copy } from '@/copy/es-mx';

/**
 * Placeholder for the new-Item form. Phase 4 replaces it with the real form.
 */
const NewItemScreen = () => (
	<ScreenShell title={copy.items.newTitle}>
		<ScreenBody>
			<Text muted>{copy.items.placeholders.new}</Text>
		</ScreenBody>
	</ScreenShell>
);

export default NewItemScreen;
