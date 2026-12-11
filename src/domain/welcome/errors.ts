/** Every way completing welcome can refuse to write. */
export type WelcomeErrorCode = 'alreadyCompleted' | 'settingsNotFound';

/** A rejected welcome completion; `code` maps to copy in the UI. */
export class WelcomeError extends Error {
	readonly code: WelcomeErrorCode;

	constructor(code: WelcomeErrorCode, options?: { cause?: unknown }) {
		super(code, options);
		this.code = code;
		this.name = 'WelcomeError';
	}
}
