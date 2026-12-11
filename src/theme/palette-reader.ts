export type PaletteTokens = {
	light: Map<string, string>;
	dark: Map<string, string>;
};

/** The body of the brace-delimited block that opens at `marker`. */
export function block(css: string, marker: string): string {
	const start = css.indexOf(marker);
	if (start === -1) {
		throw new Error(`no block for ${marker}`);
	}

	const open = css.indexOf('{', start);
	let depth = 0;

	for (let index = open; index < css.length; index += 1) {
		if (css[index] === '{') {
			depth += 1;
		} else if (css[index] === '}') {
			depth -= 1;
			if (depth === 0) {
				return css.slice(open + 1, index);
			}
		}
	}

	throw new Error(`unclosed block for ${marker}`);
}

/** Every custom property declared in `css`. */
export function declarations(css: string): Map<string, string> {
	const found = new Map<string, string>();

	for (const match of css.matchAll(
		/^\s*(?<token>--[a-z0-9-]+)\s*:\s*(?<value>[^;]+);/gmu
	)) {
		if (match.groups) {
			found.set(match.groups.token, match.groups.value.trim());
		}
	}

	return found;
}

/** The theme-independent declarations, before a variant overrides them. */
function contentTokens(css: string): Map<string, string> {
	const values = new Map<string, string>();

	for (const [token, value] of declarations(block(css, '@theme'))) {
		if (value !== 'unset') {
			values.set(token, value);
		}
	}

	return values;
}

/** The palette's light and dark token values. */
export function readPalette(css: string): PaletteTokens {
	const light = contentTokens(css);
	const dark = contentTokens(css);

	for (const [token, value] of declarations(block(css, '@variant light'))) {
		light.set(token, value);
	}

	for (const [token, value] of declarations(block(css, '@variant dark'))) {
		dark.set(token, value);
	}

	return { light, dark };
}
