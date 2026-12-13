import { describe, expect, it } from 'bun:test';
import type { BootSteps } from '@/db/boot';
import { bootDatabase } from '@/db/boot';
import type { Appearance } from '@/db/schema/settings';

/** The handle every fake step receives and returns. */
type FakeHandle = { name: string };

/** A boot rig whose steps record their calls instead of touching a database. */
type FakeBoot = {
	/** Every step call, in order. */
	calls: string[];
	/** The handles passed to `close`. */
	closed: FakeHandle[];
	/** The appearances passed to `applyTheme`. */
	themes: Appearance[];
	/** The fake steps, optionally failing at one named step. */
	steps: BootSteps<FakeHandle>;
};

/**
 * Builds fake boot steps that record each call.
 *
 * The handle is a fixed token so tests can assert the opened handle is the
 * one threaded through every later step and into `close` on failure.
 */
const createFakeBoot = (
	failAt?: 'open' | 'snapshot' | 'migrate' | 'ensureSettings'
): FakeBoot & { handle: FakeHandle } => {
	const calls: string[] = [];
	const closed: FakeHandle[] = [];
	const themes: Appearance[] = [];
	const handle: FakeHandle = { name: 'opened' };

	const steps: BootSteps<FakeHandle> = {
		applyTheme: (appearance) => {
			calls.push('applyTheme');
			themes.push(appearance);
		},
		close: (opened) => {
			closed.push(opened);
		},
		ensureSettings: () => {
			calls.push('ensureSettings');
			if (failAt === 'ensureSettings') {
				throw new Error('ensureSettings failed');
			}
			return { appearance: 'dark' };
		},
		migrate: () => {
			calls.push('migrate');
			if (failAt === 'migrate') {
				throw new Error('migrate failed');
			}
		},
		open: () => {
			calls.push('open');
			if (failAt === 'open') {
				throw new Error('open failed');
			}
			return handle;
		},
		snapshot: () => {
			calls.push('snapshot');
			if (failAt === 'snapshot') {
				return Promise.reject(new Error('snapshot failed'));
			}
			return Promise.resolve();
		},
	};

	return { calls, closed, handle, steps, themes };
};

describe('bootDatabase', () => {
	it('runs open, snapshot, migrate, ensureSettings and applyTheme exactly once, in order', async () => {
		const boot = createFakeBoot();

		const opened = await bootDatabase(boot.steps);

		expect(opened).toBe(boot.handle);
		expect(boot.calls).toEqual([
			'open',
			'snapshot',
			'migrate',
			'ensureSettings',
			'applyTheme',
		]);
		expect(boot.themes).toEqual(['dark']);
		expect(boot.closed).toEqual([]);
	});

	it('closes the opened handle and stops when migrate throws', async () => {
		const boot = createFakeBoot('migrate');

		await expect(bootDatabase(boot.steps)).rejects.toThrow('migrate failed');

		expect(boot.calls).toEqual(['open', 'snapshot', 'migrate']);
		expect(boot.closed).toHaveLength(1);
		expect(boot.closed[0]).toBe(boot.handle);
		expect(boot.themes).toEqual([]);
	});

	it('closes the opened handle and skips the theme when ensureSettings throws', async () => {
		const boot = createFakeBoot('ensureSettings');

		await expect(bootDatabase(boot.steps)).rejects.toThrow(
			'ensureSettings failed'
		);

		expect(boot.calls).toEqual([
			'open',
			'snapshot',
			'migrate',
			'ensureSettings',
		]);
		expect(boot.closed).toHaveLength(1);
		expect(boot.closed[0]).toBe(boot.handle);
		expect(boot.themes).toEqual([]);
	});

	it('closes the opened handle and stops when snapshot throws', async () => {
		const boot = createFakeBoot('snapshot');

		await expect(bootDatabase(boot.steps)).rejects.toThrow('snapshot failed');

		expect(boot.calls).toEqual(['open', 'snapshot']);
		expect(boot.closed).toHaveLength(1);
		expect(boot.closed[0]).toBe(boot.handle);
		expect(boot.themes).toEqual([]);
	});

	it('resolves after snapshot without further steps when no longer active', async () => {
		const boot = createFakeBoot();
		boot.steps.isActive = () => false;

		const opened = await bootDatabase(boot.steps);

		// The provider's cleanup owns the handle from here, so bootDatabase
		// must not close it — it only reports the opened handle back.
		expect(opened).toBe(boot.handle);
		expect(boot.calls).toEqual(['open', 'snapshot']);
		expect(boot.closed).toEqual([]);
		expect(boot.themes).toEqual([]);
	});

	it('propagates an open failure without calling close', async () => {
		const boot = createFakeBoot('open');

		await expect(bootDatabase(boot.steps)).rejects.toThrow('open failed');

		expect(boot.calls).toEqual(['open']);
		expect(boot.closed).toEqual([]);
	});
});
