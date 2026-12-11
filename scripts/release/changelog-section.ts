import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const defaultChangelogPath = join(repoRoot, 'CHANGELOG.md');

const SECTION_HEADER = /^## /u;
const escapeRegExp = (value: string): string =>
	value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

/**
 * Extracts one version's section from CHANGELOG markdown, header line
 * included. Returns null when the section is missing or its body is empty,
 * so callers can treat both as "nothing to release".
 */
export function extractSection(
	markdown: string,
	version: string
): string | null {
	const headerPattern = new RegExp(
		`^## \\[${escapeRegExp(version)}\\](?:\\s.*)?$`,
		'u'
	);
	const lines = markdown.split('\n');
	const headerIndex = lines.findIndex((line) => headerPattern.test(line));
	if (headerIndex === -1) {
		return null;
	}

	const bodyLines: string[] = [];
	for (const line of lines.slice(headerIndex + 1)) {
		if (SECTION_HEADER.test(line)) {
			break;
		}
		bodyLines.push(line);
	}

	const body = bodyLines.join('\n').trim();
	if (!body) {
		return null;
	}

	return `${lines[headerIndex]}\n\n${body}`;
}

/** Reports a changelog failure and exits non-zero. */
function fail(message: string): never {
	console.error(`release changelog: ${message}`);
	process.exit(1);
}

if (import.meta.main) {
	const [version] = process.argv.slice(2);
	if (!version) {
		fail('usage: bun scripts/release/changelog-section.ts <version>');
	}

	try {
		const markdown = readFileSync(defaultChangelogPath, 'utf8');
		const section = extractSection(markdown, version);
		if (!section) {
			fail(
				`CHANGELOG.md has no non-empty "## [${version}]" section; add one before releasing`
			);
		}
		process.stdout.write(`${section}\n`);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
			fail(`CHANGELOG.md not found at ${defaultChangelogPath}`);
		}
		throw error;
	}
}
