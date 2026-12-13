import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Reads the ordered `entries[].tag` list from the scratch journal at
 * `<dir>/meta/_journal.json`, throwing when the journal is missing, corrupt,
 * or does not carry the expected shape.
 */
export function readJournalTags(directory: string): string[] {
	const journalPath = join(directory, 'meta', '_journal.json');

	let text: string;
	try {
		text = readFileSync(journalPath, 'utf8');
	} catch (error) {
		throw new Error(
			`scratch journal missing or unreadable at ${journalPath}: ${(error as Error).message}`,
			{ cause: error }
		);
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch (error) {
		throw new Error(
			`scratch journal at ${journalPath} is corrupt (invalid JSON): ${(error as Error).message}`,
			{ cause: error }
		);
	}

	const entries = (parsed as { entries?: unknown } | null | undefined)?.entries;
	if (!Array.isArray(entries)) {
		throw new Error(
			`scratch journal at ${journalPath} has unexpected shape: expected an entries array`
		);
	}

	const tags: string[] = [];
	for (const entry of entries) {
		const tag = (entry as { tag?: unknown } | null | undefined)?.tag;
		if (typeof tag !== 'string' || tag.length === 0) {
			throw new Error(
				`scratch journal at ${journalPath} has unexpected shape: every entry needs a string tag`
			);
		}
		tags.push(tag);
	}

	return tags;
}

/**
 * Returns the last journal tag, or null when the journal has no entries.
 */
export function latestTag(tags: readonly string[]): string | null {
	return tags.at(-1) ?? null;
}

/**
 * Returns the tags present after generation that were not in the pre-spawn
 * snapshot, preserving journal order. An empty result means no schema change.
 */
export function newTags(
	before: readonly string[],
	after: readonly string[]
): string[] {
	const seen = new Set(before);
	return after.filter((tag) => !seen.has(tag));
}

if (import.meta.main) {
	const scratchDir = join(process.cwd(), 'drizzle-scratch');

	let before: string[];
	try {
		before = readJournalTags(scratchDir);
	} catch (error) {
		console.error(`db:generate: ${(error as Error).message}`);
		process.exit(1);
	}

	const result = spawnSync(
		'bunx',
		['drizzle-kit', 'generate', '--config=drizzle.scratch.config.ts'],
		{ stdio: 'inherit' }
	);

	if (result.error) {
		console.error(
			`db:generate: failed to spawn bunx drizzle-kit: ${result.error.message}`
		);
		process.exit(1);
	}

	if (result.signal) {
		console.error(
			`db:generate: drizzle-kit terminated by signal ${result.signal}`
		);
		process.exit(1);
	}

	if (result.status !== 0) {
		process.exit(result.status ?? 1);
	}

	let fresh: string[];
	try {
		fresh = newTags(before, readJournalTags(scratchDir));
	} catch (error) {
		console.error(`db:generate: ${(error as Error).message}`);
		process.exit(1);
	}

	if (fresh.length === 0) {
		console.log('No schema change.');
	} else {
		for (const tag of fresh) {
			console.log(`\n--- drizzle-scratch/${tag}.sql ---`);
			console.log(readFileSync(join(scratchDir, `${tag}.sql`), 'utf8'));
		}
	}
}
