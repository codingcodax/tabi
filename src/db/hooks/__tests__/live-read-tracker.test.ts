import { describe, expect, test } from 'bun:test';

import type {
	LiveReadTrackerResult,
	LiveReadTrackerState,
} from '@/db/hooks/live-read-status';
import {
	advanceLiveReadTracker,
	initialLiveReadTrackerState,
	liveReadStatus,
} from '@/db/hooks/live-read-status';

const queryA = { name: 'a' };
const queryB = { name: 'b' };

/**
 * Feeds one observation of a `useLiveQuery` result into the tracker and
 * returns the step result, mirroring how the wrappers poll it every render.
 */
const step = (
	state: LiveReadTrackerState,
	observation: Parameters<typeof advanceLiveReadTracker>[1]
): LiveReadTrackerResult => advanceLiveReadTracker(state, observation);

describe('live read tracker', () => {
	test('discards prior data when the query identity changes', () => {
		let result = step(initialLiveReadTrackerState, {
			error: undefined,
			identity: queryA,
			updatedAt: undefined,
		});
		result = step(result.state, {
			error: undefined,
			identity: queryA,
			updatedAt: 1,
		});
		expect(liveReadStatus([result.read])).toBe('ready');
		expect(result.read.updatedAt).toBe(1);

		result = step(result.state, {
			error: undefined,
			identity: queryB,
			updatedAt: 1,
		});
		expect(liveReadStatus([result.read])).toBe('loading');
		expect(result.read.updatedAt).toBeUndefined();

		result = step(result.state, {
			error: undefined,
			identity: queryB,
			updatedAt: 2,
		});
		expect(liveReadStatus([result.read])).toBe('ready');
		expect(result.read.updatedAt).toBe(2);
	});

	test('reports a fresh error after a success even though data remains', () => {
		const failure = new Error('boom');
		let result = step(initialLiveReadTrackerState, {
			error: undefined,
			identity: queryA,
			updatedAt: undefined,
		});
		result = step(result.state, {
			error: undefined,
			identity: queryA,
			updatedAt: 1,
		});
		result = step(result.state, {
			error: failure,
			identity: queryA,
			updatedAt: 1,
		});

		expect(liveReadStatus([result.read])).toBe('error');
		expect(result.read.updatedAt).toBe(1);
	});

	test('reports ready when a retry succeeds over a stored error', () => {
		const failure = new Error('boom');
		let result = step(initialLiveReadTrackerState, {
			error: undefined,
			identity: queryA,
			updatedAt: undefined,
		});
		result = step(result.state, {
			error: failure,
			identity: queryA,
			updatedAt: undefined,
		});
		expect(liveReadStatus([result.read])).toBe('error');

		result = step(result.state, {
			error: failure,
			identity: queryA,
			updatedAt: 1,
		});
		expect(liveReadStatus([result.read])).toBe('ready');
	});

	test('reports ready when a retry succeeds after a post-success failure', () => {
		const failure = new Error('boom');
		let result = step(initialLiveReadTrackerState, {
			error: undefined,
			identity: queryA,
			updatedAt: undefined,
		});
		result = step(result.state, {
			error: undefined,
			identity: queryA,
			updatedAt: 1,
		});
		result = step(result.state, {
			error: failure,
			identity: queryA,
			updatedAt: 1,
		});
		expect(liveReadStatus([result.read])).toBe('error');

		result = step(result.state, {
			error: failure,
			identity: queryA,
			updatedAt: 2,
		});
		expect(liveReadStatus([result.read])).toBe('ready');
		expect(result.read.updatedAt).toBe(2);
	});

	test('does not treat an error carried over an identity change as fresh', () => {
		const carried = new Error('carried');
		const fresh = new Error('fresh');
		let result = step(initialLiveReadTrackerState, {
			error: undefined,
			identity: queryA,
			updatedAt: undefined,
		});
		result = step(result.state, {
			error: carried,
			identity: queryA,
			updatedAt: 1,
		});
		result = step(result.state, {
			error: carried,
			identity: queryB,
			updatedAt: 1,
		});
		expect(liveReadStatus([result.read])).toBe('loading');

		result = step(result.state, {
			error: fresh,
			identity: queryB,
			updatedAt: 1,
		});
		expect(liveReadStatus([result.read])).toBe('error');
	});

	test('treats an error on the first observation as fresh', () => {
		const failure = new Error('boom');
		const result = step(initialLiveReadTrackerState, {
			error: failure,
			identity: queryA,
			updatedAt: undefined,
		});

		expect(liveReadStatus([result.read])).toBe('error');
	});

	test('keeps the same state for a repeated observation', () => {
		const observation = {
			error: undefined,
			identity: queryA,
			updatedAt: 1,
		};
		const first = step(initialLiveReadTrackerState, observation);
		const second = step(first.state, observation);

		expect(second.state).toBe(first.state);
	});
});
