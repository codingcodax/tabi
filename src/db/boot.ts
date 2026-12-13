import type { Appearance } from './schema/settings';

/**
 * The startup steps `bootDatabase` runs, in order.
 *
 * Every step is injected so the sequence can be pinned with fakes in tests;
 * the provider wires the production implementations. `onOpen` and
 * `isActive` are the provider's unmount plumbing: `onOpen` hands the
 * freshly opened handle over synchronously so effect cleanup can release
 * it, and `isActive` is consulted after the one async step (the snapshot)
 * so a boot abandoned mid-flight runs no further steps.
 */
export type BootSteps<Handle> = {
	/** Applies the stored appearance before the first real screen. */
	applyTheme: (appearance: Appearance) => void;
	/** Releases a handle opened by a boot that then failed. */
	close: (handle: Handle) => void;
	/** Ensures the settings row exists and returns it. */
	ensureSettings: (handle: Handle) => { appearance: Appearance };
	/** Whether the boot is still wanted; checked after `snapshot`. */
	isActive?: () => boolean;
	/** Applies every pending migration, in order. */
	migrate: (handle: Handle) => void;
	/** Called synchronously with the handle as soon as it opens. */
	onOpen?: (handle: Handle) => void;
	/** Opens the persisted database without migrating it. */
	open: () => Handle;
	/** Best-effort safety snapshot of an existing database, pre-upgrade. */
	snapshot: (handle: Handle) => Promise<void>;
};

/**
 * Opens, snapshots, migrates, ensures settings and applies the theme.
 *
 * The order is load-bearing (ADR-0002): the snapshot is the recovery point
 * for the migrations that follow it, so it must run against the database
 * exactly as the previous version left it. A step that throws after the
 * open releases the handle it opened — a retry re-runs this function and
 * must not open on top of itself — and the error propagates. A failed open
 * has no handle to release, so `close` is not called.
 */
export const bootDatabase = async <Handle>(
	steps: BootSteps<Handle>
): Promise<Handle> => {
	let handle: Handle | undefined;

	try {
		const opened = steps.open();
		handle = opened;
		steps.onOpen?.(opened);
		await steps.snapshot(opened);
		if (steps.isActive && !steps.isActive()) {
			return opened;
		}
		steps.migrate(opened);
		const settings = steps.ensureSettings(opened);
		steps.applyTheme(settings.appearance);
		return opened;
	} catch (error) {
		if (handle !== undefined) {
			steps.close(handle);
		}
		throw error;
	}
};
