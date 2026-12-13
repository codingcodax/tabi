import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { sourceFiles } from './__tests__/support/source-files';

const SRC_ROOT = join(import.meta.dir, '..');
const COLOUR_LITERAL =
	/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(|['"](?:black|white|gr[ae]y)['"]/iu;

/** The first line of `file` that names a colour, if it does. */
function colourLiteralIn(file: string): string | null {
	const line = readFileSync(file, 'utf8')
		.split('\n')
		.findIndex((text) => COLOUR_LITERAL.test(text));

	if (line === -1) {
		return null;
	}

	return `${relative(SRC_ROOT, file)}:${line + 1}`;
}

describe('colour tokens', () => {
	test('no source file names a colour outside the palette', () => {
		const offenders = sourceFiles(SRC_ROOT)
			.map(colourLiteralIn)
			.filter((offender): offender is string => offender !== null);

		expect(offenders).toEqual([]);
	});
});
