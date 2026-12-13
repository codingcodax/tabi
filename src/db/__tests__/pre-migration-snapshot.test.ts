import { describe, expect, it } from 'bun:test';

import { shouldSnapshot, snapshotsToPrune } from '@/db/snapshot-decisions';

/** A snapshot file name with the given stamp, as written before an upgrade. */
const snapshotName = (stamp: string): string => `pre-migration-${stamp}.db`;

describe('shouldSnapshot', () => {
	it('is false when nothing is pending, nothing is applied, or both', () => {
		expect(shouldSnapshot(0, 3)).toBe(false);
		expect(shouldSnapshot(2, 0)).toBe(false);
		expect(shouldSnapshot(0, 0)).toBe(false);
	});

	it('is true only when migrations are pending on an already-migrated database', () => {
		expect(shouldSnapshot(1, 1)).toBe(true);
		expect(shouldSnapshot(4, 2)).toBe(true);
	});
});

describe('snapshotsToPrune', () => {
	it('keeps the newest three by descending name and returns the rest', () => {
		const names = [
			snapshotName('2024-01-01'),
			snapshotName('2024-01-05'),
			snapshotName('2024-01-03'),
			snapshotName('2024-01-04'),
			snapshotName('2024-01-02'),
		];

		expect(snapshotsToPrune(names)).toEqual([
			snapshotName('2024-01-02'),
			snapshotName('2024-01-01'),
		]);
	});

	it('ignores names that are not snapshots', () => {
		const names = [
			snapshotName('2024-01-01'),
			'app.db',
			snapshotName('2024-01-02'),
			'pre-migration-2024-01-03.txt',
			'other-2024-01-04.db',
			snapshotName('2024-01-05'),
			snapshotName('2024-01-06'),
		];

		expect(snapshotsToPrune(names)).toEqual([snapshotName('2024-01-01')]);
	});

	it('prunes nothing when three or fewer snapshots exist', () => {
		expect(snapshotsToPrune([])).toEqual([]);
		expect(
			snapshotsToPrune([snapshotName('2024-01-01'), snapshotName('2024-01-02')])
		).toEqual([]);
	});
});
