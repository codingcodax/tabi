/** Every way an Item lifecycle operation can refuse to write. */
export type ItemErrorCode =
	| 'invalidName'
	| 'duplicateItemName'
	| 'itemNotFound';

/** A rejected Item operation; `code` maps to copy in the UI. */
export class ItemError extends Error {
	readonly code: ItemErrorCode;

	constructor(code: ItemErrorCode, options?: { cause?: unknown }) {
		super(code, options);
		this.code = code;
		this.name = 'ItemError';
	}
}
