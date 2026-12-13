import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Every TypeScript source file under `directory`, tests, test support and fixtures excluded. */
export function sourceFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		if (entry.isDirectory()) {
			return entry.name === 'fixtures' || entry.name === '__tests__'
				? []
				: sourceFiles(join(directory, entry.name));
		}
		if (!/\.tsx?$/u.test(entry.name) || entry.name.endsWith('.test.ts')) {
			return [];
		}
		return [join(directory, entry.name)];
	});
}
