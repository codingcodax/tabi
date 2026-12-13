import { afterAll, describe, expect, test } from 'bun:test';
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
	bumpReleaseVersion,
	bumpVersion,
	insertChangelogStub,
	readAppVersion,
	releaseTagError,
	versionCodeFor,
	writeAppVersion,
	writeGithubOutput,
} from '../version';

const scratch = mkdtempSync(join(tmpdir(), 'tabi-release-version-'));

afterAll(() => {
	rmSync(scratch, { recursive: true, force: true });
});

const CHANGELOG = `# Changelog

## [Unreleased]

## [0.1.0] - 2026-12-11

Initial template.
`;

/** Writes fresh app.json/package.json/CHANGELOG.md fixtures into `scratch`. */
function writeFixture(
	appJson: object,
	packageJson: object = { name: 'tabi', version: '0.1.0' },
	changelog: string = CHANGELOG
) {
	const appJsonPath = join(scratch, 'app.json');
	const packageJsonPath = join(scratch, 'package.json');
	const changelogPath = join(scratch, 'CHANGELOG.md');
	writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`);
	writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
	writeFileSync(changelogPath, changelog);
	return { appJsonPath, packageJsonPath, changelogPath };
}

const APP_0_1_0 = {
	expo: {
		name: 'Tabi',
		version: '0.1.0',
		android: { package: 'com.codingcodax.tabi', versionCode: 100 },
	},
};

describe('versionCodeFor', () => {
	test('derives a monotonic code from the version', () => {
		expect(versionCodeFor('0.1.0')).toBe(100);
		expect(versionCodeFor('0.1.1')).toBe(101);
		expect(versionCodeFor('0.9.99')).toBe(999);
		expect(versionCodeFor('1.0.0')).toBe(10_000);
		expect(versionCodeFor('1.2.3')).toBe(10_203);
		expect(versionCodeFor('12.0.7')).toBe(120_007);
	});

	test('rejects versions Android cannot represent', () => {
		expect(() => versionCodeFor('0.1')).toThrow('expected MAJOR.MINOR.PATCH');
		expect(() => versionCodeFor('v0.1.0')).toThrow(
			'expected MAJOR.MINOR.PATCH'
		);
		expect(() => versionCodeFor('0.1.0-beta')).toThrow(
			'expected MAJOR.MINOR.PATCH'
		);
		expect(() => versionCodeFor('0.100.0')).toThrow('out of range');
		expect(() => versionCodeFor('0.1.100')).toThrow('out of range');
		expect(versionCodeFor('210000.0.0')).toBe(2_100_000_000);
		expect(() => versionCodeFor('210000.0.99')).toThrow(
			/out of range: versionCode 2100000099 is above 2100000000/u
		);
		expect(() => versionCodeFor('0.0.0')).toThrow('versionCode 0');
	});
});

describe('bumpVersion', () => {
	test('increments the requested part and resets the rest', () => {
		expect(bumpVersion('0.1.0', 'patch')).toBe('0.1.1');
		expect(bumpVersion('0.1.0', 'minor')).toBe('0.2.0');
		expect(bumpVersion('0.1.0', 'major')).toBe('1.0.0');
		expect(bumpVersion('1.2.3', 'patch')).toBe('1.2.4');
	});

	test('refuses to overflow the patch slot', () => {
		expect(() => bumpVersion('0.1.99', 'patch')).toThrow(
			'bump the minor version'
		);
	});

	test('refuses to overflow the minor slot and points at the major version', () => {
		expect(() => bumpVersion('0.99.0', 'minor')).toThrow(
			'bump the major version'
		);
	});

	test('reaches the last representable major version', () => {
		expect(bumpVersion('209999.0.0', 'major')).toBe('210000.0.0');
	});

	test('refuses to overflow the major slot', () => {
		expect(() => bumpVersion('210000.0.0', 'major')).toThrow(
			'Major cannot pass 210000'
		);
	});
});

describe('releaseTagError', () => {
	test('accepts a tag that matches app.json, package.json and the changelog', () => {
		expect(
			releaseTagError(
				'v0.1.0',
				{ version: '0.1.0', versionCode: 100 },
				'0.1.0',
				CHANGELOG
			)
		).toBeNull();
	});

	test('accepts the sayer-style two-argument call', () => {
		expect(
			releaseTagError('v0.1.0', { version: '0.1.0', versionCode: 100 })
		).toBeNull();
	});

	test('rejects tags that are not vMAJOR.MINOR.PATCH', () => {
		expect(
			releaseTagError('0.1.0', { version: '0.1.0', versionCode: 100 })
		).toContain('not a vMAJOR.MINOR.PATCH tag');
		expect(
			releaseTagError('v0.1', { version: '0.1.0', versionCode: 100 })
		).toContain('not a vMAJOR.MINOR.PATCH tag');
	});

	test('rejects a tag that disagrees with app.json', () => {
		expect(
			releaseTagError('v0.2.0', { version: '0.1.0', versionCode: 100 })
		).toContain('does not match app.json version 0.1.0');
	});

	test('rejects a tag that disagrees with package.json', () => {
		expect(
			releaseTagError(
				'v0.1.0',
				{ version: '0.1.0', versionCode: 100 },
				'0.0.9',
				CHANGELOG
			)
		).toContain('does not match package.json version 0.0.9');
	});

	test('rejects a reused versionCode', () => {
		expect(
			releaseTagError('v0.2.0', { version: '0.2.0', versionCode: 100 })
		).toContain('cannot reuse a versionCode');
	});

	test('rejects a tag whose changelog section is missing or empty', () => {
		const appVersion = { version: '0.1.0', versionCode: 100 };

		expect(
			releaseTagError('v0.1.0', appVersion, '0.1.0', '# Changelog\n')
		).toContain('no non-empty "## [0.1.0]" section');
		expect(
			releaseTagError(
				'v0.1.0',
				appVersion,
				'0.1.0',
				'# Changelog\n\n## [0.1.0] - 2026-12-11\n'
			)
		).toContain('no non-empty "## [0.1.0]" section');
	});

	test('returns an invalid-version message instead of throwing', () => {
		const error = releaseTagError('v210000.0.99', {
			version: '210000.0.99',
			versionCode: 2_100_000_099,
		});

		expect(error).toContain('invalid');
	});
});

describe('readAppVersion / writeAppVersion', () => {
	test('reads version and versionCode from the app config', () => {
		const { appJsonPath } = writeFixture({
			expo: {
				version: '1.2.3',
				android: { package: 'com.codingcodax.tabi', versionCode: 10_203 },
			},
		});

		expect(readAppVersion(appJsonPath)).toEqual({
			version: '1.2.3',
			versionCode: 10_203,
		});
	});

	test('fails when versionCode is missing', () => {
		const { appJsonPath } = writeFixture({
			expo: { version: '1.2.3', android: {} },
		});

		expect(() => readAppVersion(appJsonPath)).toThrow(
			'expo.android.versionCode'
		);
	});

	test('fails when expo.version is not MAJOR.MINOR.PATCH and names the path', () => {
		const { appJsonPath } = writeFixture({
			expo: { version: '1.2', android: { versionCode: 100 } },
		});

		expect(() => readAppVersion(appJsonPath)).toThrow(
			'has an invalid expo.version'
		);
		expect(() => readAppVersion(appJsonPath)).toThrow(appJsonPath);
	});

	test('writes the version and its derived code into both manifests', () => {
		const { appJsonPath, packageJsonPath } = writeFixture(APP_0_1_0, {
			name: 'tabi',
			version: '0.1.0',
		});

		expect(writeAppVersion('0.2.0', appJsonPath, packageJsonPath)).toEqual({
			version: '0.2.0',
			versionCode: 200,
		});
		expect(readAppVersion(appJsonPath)).toEqual({
			version: '0.2.0',
			versionCode: 200,
		});

		const config = JSON.parse(readFileSync(appJsonPath, 'utf8'));
		expect(config.expo.name).toBe('Tabi');
		expect(config.expo.android.package).toBe('com.codingcodax.tabi');
		expect(readFileSync(appJsonPath, 'utf8').endsWith('}\n')).toBe(true);
		expect(JSON.parse(readFileSync(packageJsonPath, 'utf8')).version).toBe(
			'0.2.0'
		);
	});

	test('leaves app.json untouched when package.json is not valid JSON', () => {
		const { appJsonPath, packageJsonPath } = writeFixture(APP_0_1_0);
		writeFileSync(packageJsonPath, '{ not json');
		const before = readFileSync(appJsonPath, 'utf8');

		expect(() =>
			writeAppVersion('0.2.0', appJsonPath, packageJsonPath)
		).toThrow();
		expect(readFileSync(appJsonPath, 'utf8')).toBe(before);
	});
});

describe('insertChangelogStub', () => {
	test('inserts the stub below Unreleased and above the previous release', () => {
		const next = insertChangelogStub(CHANGELOG, '0.1.1', '2026-12-20');

		expect(next).toContain('## [Unreleased]\n\n## [0.1.1] - 2026-12-20\n');
		expect(next.indexOf('## [0.1.1]')).toBeLessThan(next.indexOf('## [0.1.0]'));
		expect(next.indexOf('## [Unreleased]')).toBeLessThan(
			next.indexOf('## [0.1.1]')
		);
	});

	test('inserts after the title header when there is no Unreleased section', () => {
		const next = insertChangelogStub(
			'# Changelog\n\n## [0.1.0] - 2026-12-11\n\nInitial template.\n',
			'0.2.0',
			'2027-01-01'
		);

		expect(next.indexOf('# Changelog')).toBeLessThan(
			next.indexOf('## [0.2.0] - 2027-01-01')
		);
		expect(next.indexOf('## [0.2.0]')).toBeLessThan(next.indexOf('## [0.1.0]'));
	});

	test('refuses to insert a second stub for the same version', () => {
		expect(() => insertChangelogStub(CHANGELOG, '0.1.0', '2026-12-20')).toThrow(
			'already has a "## [0.1.0]" section'
		);
	});
});

describe('bumpReleaseVersion', () => {
	test('bumps 0.1.0 to 0.1.1 (code 101) and drops the changelog stub in', () => {
		const { appJsonPath, packageJsonPath, changelogPath } =
			writeFixture(APP_0_1_0);

		const result = bumpReleaseVersion(
			'patch',
			{ appJsonPath, packageJsonPath, changelogPath },
			'2026-12-20'
		);

		expect(result.current).toEqual({ version: '0.1.0', versionCode: 100 });
		expect(result.next).toEqual({ version: '0.1.1', versionCode: 101 });
		expect(readAppVersion(appJsonPath)).toEqual({
			version: '0.1.1',
			versionCode: 101,
		});
		expect(JSON.parse(readFileSync(packageJsonPath, 'utf8')).version).toBe(
			'0.1.1'
		);
		expect(readFileSync(changelogPath, 'utf8')).toContain(
			'## [0.1.1] - 2026-12-20'
		);
	});

	test('leaves every file untouched when package.json is not valid JSON', () => {
		const { appJsonPath, packageJsonPath, changelogPath } =
			writeFixture(APP_0_1_0);
		writeFileSync(packageJsonPath, '{ not json');
		const appBefore = readFileSync(appJsonPath, 'utf8');
		const changelogBefore = readFileSync(changelogPath, 'utf8');

		expect(() =>
			bumpReleaseVersion(
				'patch',
				{ appJsonPath, packageJsonPath, changelogPath },
				'2026-12-20'
			)
		).toThrow();
		expect(readFileSync(appJsonPath, 'utf8')).toBe(appBefore);
		expect(readFileSync(changelogPath, 'utf8')).toBe(changelogBefore);
	});

	test('refuses a bump whose version would overflow the patch slot', () => {
		const { appJsonPath, packageJsonPath, changelogPath } = writeFixture({
			expo: { version: '0.1.99', android: { versionCode: 199 } },
		});

		expect(() =>
			bumpReleaseVersion(
				'patch',
				{ appJsonPath, packageJsonPath, changelogPath },
				'2026-12-20'
			)
		).toThrow('bump the minor version');
	});

	test('leaves every file untouched when the changelog temp cannot be staged', () => {
		const { appJsonPath, packageJsonPath, changelogPath } =
			writeFixture(APP_0_1_0);
		const appBefore = readFileSync(appJsonPath, 'utf8');
		const packageBefore = readFileSync(packageJsonPath, 'utf8');
		const changelogBefore = readFileSync(changelogPath, 'utf8');
		const changelogTemp = `${changelogPath}.${process.pid}.tmp`;
		mkdirSync(changelogTemp);

		try {
			expect(() =>
				bumpReleaseVersion(
					'patch',
					{ appJsonPath, packageJsonPath, changelogPath },
					'2026-12-20'
				)
			).toThrow();
			expect(readFileSync(appJsonPath, 'utf8')).toBe(appBefore);
			expect(readFileSync(packageJsonPath, 'utf8')).toBe(packageBefore);
			expect(readFileSync(changelogPath, 'utf8')).toBe(changelogBefore);
		} finally {
			rmSync(changelogTemp, { recursive: true, force: true });
		}
		expect(
			readdirSync(scratch).filter((name) => name.includes('.tmp'))
		).toEqual([]);
	});

	test('restores every file when a rename fails mid-bump', () => {
		const { appJsonPath, packageJsonPath, changelogPath } =
			writeFixture(APP_0_1_0);
		const appBefore = readFileSync(appJsonPath, 'utf8');
		const packageBefore = readFileSync(packageJsonPath, 'utf8');
		const changelogBefore = readFileSync(changelogPath, 'utf8');
		let failed = false;
		const renameOrThrow = (from: string, to: string) => {
			if (to === packageJsonPath && !failed) {
				failed = true;
				throw new Error('injected rename failure');
			}
			renameSync(from, to);
		};

		expect(() =>
			bumpReleaseVersion(
				'patch',
				{ appJsonPath, packageJsonPath, changelogPath },
				'2026-12-20',
				renameOrThrow
			)
		).toThrow('injected rename failure');
		expect(readFileSync(appJsonPath, 'utf8')).toBe(appBefore);
		expect(readFileSync(packageJsonPath, 'utf8')).toBe(packageBefore);
		expect(readFileSync(changelogPath, 'utf8')).toBe(changelogBefore);
		expect(
			readdirSync(scratch).filter((name) => name.includes('.tmp'))
		).toEqual([]);
	});

	test('names unrestored files when rollback fails, keeping the original error', () => {
		const { appJsonPath, packageJsonPath, changelogPath } =
			writeFixture(APP_0_1_0);
		const packageBefore = readFileSync(packageJsonPath, 'utf8');
		const changelogBefore = readFileSync(changelogPath, 'utf8');
		const renameOrThrow = (from: string, to: string) => {
			if (to === packageJsonPath) {
				throw new Error('injected rename failure');
			}
			if (
				to === appJsonPath &&
				readFileSync(from, 'utf8').includes('"version": "0.1.0"')
			) {
				throw new Error('injected restore failure');
			}
			renameSync(from, to);
		};
		let caught: unknown;

		try {
			bumpReleaseVersion(
				'patch',
				{ appJsonPath, packageJsonPath, changelogPath },
				'2026-12-20',
				renameOrThrow
			);
		} catch (error) {
			caught = error;
		}

		const { message } = caught as Error;

		expect(message).toContain('injected rename failure');
		expect(message).not.toContain('injected restore failure');
		expect(message).toContain(appJsonPath);
		expect(message).toContain('git checkout --');
		expect(readAppVersion(appJsonPath).version).toBe('0.1.1');
		expect(readFileSync(packageJsonPath, 'utf8')).toBe(packageBefore);
		expect(readFileSync(changelogPath, 'utf8')).toBe(changelogBefore);
		expect(
			readdirSync(scratch).filter((name) => name.includes('.tmp'))
		).toEqual([]);
	});
});

describe('writeGithubOutput', () => {
	test('appends the outputs the release workflow consumes', () => {
		const outputPath = join(scratch, 'github-output');
		writeFileSync(outputPath, '');

		writeGithubOutput({ version: '1.4.0', versionCode: 10_400 }, outputPath);

		expect(readFileSync(outputPath, 'utf8')).toBe(
			'version=1.4.0\nversionCode=10400\n'
		);
	});
});
