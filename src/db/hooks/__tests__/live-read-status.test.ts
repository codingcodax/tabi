import { describe, expect, it } from 'bun:test';

import { liveReadStatus } from '@/db/hooks/live-read-status';

describe('liveReadStatus', () => {
	it('reports loading while a read has produced nothing', () => {
		expect(
			liveReadStatus([
				{ error: undefined, updatedAt: 1 },
				{ error: undefined, updatedAt: undefined },
			])
		).toBe('loading');
	});

	it('reports ready once every read has data', () => {
		expect(
			liveReadStatus([
				{ error: undefined, updatedAt: 1 },
				{ error: undefined, updatedAt: 2 },
			])
		).toBe('ready');
	});

	it('reports error when a read failed before producing data', () => {
		expect(
			liveReadStatus([
				{ error: new Error('boom'), updatedAt: undefined },
				{ error: undefined, updatedAt: 1 },
			])
		).toBe('error');
	});

	it('reports ready when a retry succeeded over a stored error', () => {
		expect(
			liveReadStatus([
				{ error: new Error('boom'), updatedAt: 1 },
				{ error: undefined, updatedAt: 2 },
			])
		).toBe('ready');
	});

	it('reports error for a fresh error even when data is present', () => {
		expect(
			liveReadStatus([
				{ error: new Error('boom'), hasFreshError: true, updatedAt: 1 },
			])
		).toBe('error');
	});
});
