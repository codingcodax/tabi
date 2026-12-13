import { afterAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { latestTag, newTags, readJournalTags } from './generate-ddl';

const directory = mkdtempSync(join(tmpdir(), 'tabi-generate-ddl-'));

afterAll(() => {
	rmSync(directory, { force: true, recursive: true });
});

/** Writes a journal fixture with the given tags under a fresh sub-directory. */
function writeJournal(name: string, tags: string[]): string {
	const dir = join(directory, name);
	mkdirSync(join(dir, 'meta'), { recursive: true });
	writeFileSync(
		join(dir, 'meta', '_journal.json'),
		JSON.stringify({
			entries: tags.map((tag, idx) => ({
				idx,
				tag,
				version: '7',
				when: 1_700_000_000_000 + idx,
				breakpoints: true,
			})),
			version: '7',
		})
	);
	return dir;
}

describe('readJournalTags', () => {
	test('returns ordered tags and latestTag picks the last entry', () => {
		const dir = writeJournal('two', [
			'0000_fast_betty_brant',
			'0001_lush_grey_gargoyle',
		]);

		const tags = readJournalTags(dir);

		expect(tags).toEqual(['0000_fast_betty_brant', '0001_lush_grey_gargoyle']);
		expect(latestTag(tags)).toBe('0001_lush_grey_gargoyle');
		expect(latestTag([])).toBeNull();
	});

	test('throws when the journal is missing', () => {
		expect(() => readJournalTags(join(directory, 'absent'))).toThrow(
			/scratch journal missing or unreadable/u
		);
	});

	test('throws when the journal is corrupt JSON', () => {
		const dir = join(directory, 'corrupt');
		mkdirSync(join(dir, 'meta'), { recursive: true });
		writeFileSync(join(dir, 'meta', '_journal.json'), '{not json');

		expect(() => readJournalTags(dir)).toThrow(/corrupt/u);
	});

	test('throws when the journal shape differs from entries[].tag', () => {
		const dir = join(directory, 'wrong-shape');
		mkdirSync(join(dir, 'meta'), { recursive: true });
		writeFileSync(
			join(dir, 'meta', '_journal.json'),
			JSON.stringify({ entries: [{ name: '0000_x' }] })
		);

		expect(() => readJournalTags(dir)).toThrow(/unexpected shape/u);
	});
});

describe('newTags', () => {
	test('returns no tags when generation added no entry', () => {
		const before = ['0000_a', '0001_b'];

		expect(newTags(before, [...before])).toEqual([]);
	});

	test('returns the single fresh entry', () => {
		expect(newTags(['0000_a'], ['0000_a', '0001_b'])).toEqual(['0001_b']);
	});

	test('returns every fresh entry when generation emitted more than one', () => {
		expect(newTags(['0000_a'], ['0000_a', '0001_b', '0002_c'])).toEqual([
			'0001_b',
			'0002_c',
		]);
	});
});
