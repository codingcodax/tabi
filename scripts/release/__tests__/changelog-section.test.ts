import { describe, expect, test } from 'bun:test';

import { extractSection } from '../changelog-section';

const CHANGELOG = `# Changelog

## [Unreleased]

## [0.2.0] - 2026-12-12

### Added

- Something new.

## [0.1.0] - 2026-12-11

Initial template.
`;

describe('extractSection', () => {
	test('returns the header and body of the requested version', () => {
		expect(extractSection(CHANGELOG, '0.1.0')).toBe(
			'## [0.1.0] - 2026-12-11\n\nInitial template.'
		);
		expect(extractSection(CHANGELOG, '0.2.0')).toContain('Something new.');
	});

	test('returns null when the version has no section', () => {
		expect(extractSection(CHANGELOG, '9.9.9')).toBeNull();
		expect(extractSection(CHANGELOG, 'Unreleased')).toBeNull();
	});

	test('returns null when the section body is empty', () => {
		expect(extractSection(CHANGELOG, 'Unreleased')).toBeNull();
		expect(
			extractSection(
				'## [1.0.0] - 2027-01-01\n\n## [0.1.0] - 2026-12-11\n\nBody.\n',
				'1.0.0'
			)
		).toBeNull();
	});

	test('does not match a prefix of a longer version', () => {
		expect(extractSection(CHANGELOG, '0.1')).toBeNull();
		expect(
			extractSection('## [0.10.0] - 2027-01-01\n\nBody.\n', '0.1.0')
		).toBeNull();
	});
});
