import { describe, expect, it } from 'bun:test';

import { resolveWelcomeGate } from '@/db/hooks/welcome-gate';

describe('resolveWelcomeGate', () => {
	it('reports loading while the read is in flight', () => {
		expect(
			resolveWelcomeGate({ status: 'loading', welcomeCompleted: null })
		).toBe('loading');
	});

	it('reports error for a failed read whatever welcome state it carries', () => {
		for (const welcomeCompleted of [null, true, false]) {
			expect(resolveWelcomeGate({ status: 'error', welcomeCompleted })).toBe(
				'error'
			);
		}
	});

	it('reports error when a ready read returned no settings row', () => {
		expect(
			resolveWelcomeGate({ status: 'ready', welcomeCompleted: null })
		).toBe('error');
	});

	it('reports tabs when a ready read completed welcome', () => {
		expect(
			resolveWelcomeGate({ status: 'ready', welcomeCompleted: true })
		).toBe('tabs');
	});

	it('reports welcome when a ready read has not completed welcome', () => {
		expect(
			resolveWelcomeGate({ status: 'ready', welcomeCompleted: false })
		).toBe('welcome');
	});
});
