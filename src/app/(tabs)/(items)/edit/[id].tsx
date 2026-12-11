import { Text } from 'panelui-native/primitives/text';

import { ScreenBody } from '@/components/screen-body';
import { ScreenShell } from '@/components/screen-shell';
import { copy } from '@/copy/es-mx';

/**
 * Placeholder for the edit-Item form. Phase 4 replaces it with the real form.
 */
const EditItemScreen = () => (
	<ScreenShell title={copy.items.editTitle}>
		<ScreenBody>
			<Text muted>{copy.items.placeholders.edit}</Text>
		</ScreenBody>
	</ScreenShell>
);

export default EditItemScreen;
