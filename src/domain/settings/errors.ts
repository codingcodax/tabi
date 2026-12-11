/** Every way a settings change can refuse to write. */
export type SettingsErrorCode = 'invalidAppearance' | 'settingsNotFound';

/** A rejected settings change; `code` maps to copy in the UI. */
export class SettingsError extends Error {
	readonly code: SettingsErrorCode;

	constructor(code: SettingsErrorCode, options?: { cause?: unknown }) {
		super(code, options);
		this.code = code;
		this.name = 'SettingsError';
	}
}
