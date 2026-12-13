/**
 * The pure decisions behind pre-migration snapshots: whether one is worth
 * taking at all, and which old ones expire.
 *
 * Driver-free on purpose: `pre-migration-snapshot.ts` imports the native
 * file-system and SQLite drivers, which cannot load under `bun test`. The
 * decisions live here so tests can pin them without that boundary.
 */

/** Every snapshot file name starts with this prefix. */
export const SNAPSHOT_PREFIX = 'pre-migration-';

/** Every snapshot file name ends with this suffix. */
export const SNAPSHOT_SUFFIX = '.db';

/** Snapshots kept before migrations; older ones are pruned, best effort. */
export const SNAPSHOTS_TO_KEEP = 3;

/** Suffix appended to a snapshot name while it is still being written. */
export const SNAPSHOT_TEMP_SUFFIX = '.tmp';

/**
 * Whether an upgrade should take a snapshot before migrating.
 *
 * Nothing pending means nothing to recover from, and nothing applied means
 * a fresh install with no prior data worth protecting.
 */
export const shouldSnapshot = (
	pendingCount: number,
	appliedCount: number
): boolean => pendingCount > 0 && appliedCount > 0;

/**
 * The snapshot names to delete, newest first kept.
 *
 * Only this module's snapshot names count; anything else in the directory
 * is left alone. The newest `SNAPSHOTS_TO_KEEP` by descending name survive.
 */
export const snapshotsToPrune = (names: readonly string[]): string[] =>
	names
		.filter(
			(name) =>
				name.startsWith(SNAPSHOT_PREFIX) && name.endsWith(SNAPSHOT_SUFFIX)
		)
		.sort((left, right) => right.localeCompare(left))
		.slice(SNAPSHOTS_TO_KEEP);

/**
 * The in-progress name for a snapshot being written.
 *
 * Appending the temp suffix keeps the name out of the prune filter (it no
 * longer ends with `SNAPSHOT_SUFFIX`), so a half-written file is never
 * counted as a snapshot or evicts a valid one.
 */
export const temporarySnapshotName = (snapshotName: string): string =>
	`${snapshotName}${SNAPSHOT_TEMP_SUFFIX}`;
