/**
 * Copies text to the system clipboard.
 *
 * `expo-clipboard` resolves a native module when it is imported, so it is loaded
 * on demand: a runtime without it reports a failure instead of crashing the
 * screen that is trying to offer the copy. Returns whether the copy succeeded.
 */
export const copyToClipboard = async (text: string): Promise<boolean> => {
	try {
		const { setStringAsync } = await import('expo-clipboard');
		await setStringAsync(text);
		return true;
	} catch (failure) {
		console.warn('Failed to copy to the clipboard', failure);
		return false;
	}
};
