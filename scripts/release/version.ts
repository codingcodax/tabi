import { spawnSync } from 'node:child_process';
import {
	appendFileSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { extractSection } from './changelog-section';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const defaultAppJsonPath = join(repoRoot, 'app.json');
const defaultPackageJsonPath = join(repoRoot, 'package.json');
const defaultChangelogPath = join(repoRoot, 'CHANGELOG.md');

const VERSION_PATTERN = /^(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)$/u;
const TAG_PATTERN = /^v(?<version>\d+\.\d+\.\d+)$/u;

const MAX_MAJOR = 210_000;
const MAX_MINOR = 99;
const MAX_PATCH = 99;
const MAX_VERSION_CODE = 2_100_000_000;

export type AppVersion = {
	version: string;
	versionCode: number;
};

export type VersionPart = 'major' | 'minor' | 'patch';

type ParsedVersion = {
	major: number;
	minor: number;
	patch: number;
};

type ExpoConfig = {
	expo?: {
		version?: string;
		android?: { versionCode?: number };
	};
};

/**
 * Splits a `MAJOR.MINOR.PATCH` string into numbers, rejecting anything Android
 * cannot turn into a `versionCode`.
 */
export function parseVersion(version: string): ParsedVersion {
	const match = VERSION_PATTERN.exec(version);
	if (!match) {
		throw new Error(`Invalid version "${version}": expected MAJOR.MINOR.PATCH`);
	}

	const parsed = {
		major: Number(match.groups?.major),
		minor: Number(match.groups?.minor),
		patch: Number(match.groups?.patch),
	};

	if (
		parsed.major > MAX_MAJOR ||
		parsed.minor > MAX_MINOR ||
		parsed.patch > MAX_PATCH
	) {
		throw new Error(
			`Version "${version}" is out of range: major <= ${MAX_MAJOR}, minor and patch <= ${MAX_MINOR}`
		);
	}

	const versionCode = parsed.major * 10_000 + parsed.minor * 100 + parsed.patch;
	if (versionCode > MAX_VERSION_CODE) {
		throw new Error(
			`Version "${version}" is out of range: versionCode ${versionCode} is above ${MAX_VERSION_CODE}`
		);
	}

	return parsed;
}

/**
 * Derives the Android `versionCode` from a semver version so consecutive
 * releases can never share a code: `major * 10000 + minor * 100 + patch`.
 */
export function versionCodeFor(version: string): number {
	const { major, minor, patch } = parseVersion(version);
	const versionCode = major * 10_000 + minor * 100 + patch;

	if (versionCode < 1) {
		throw new Error(
			`Version "${version}" gives versionCode 0, which Android rejects`
		);
	}

	return versionCode;
}

/**
 * Returns the version that follows `version` when `part` is incremented.
 */
export function bumpVersion(version: string, part: VersionPart): string {
	const parsed = parseVersion(version);

	if (part === 'major') {
		if (parsed.major + 1 > MAX_MAJOR) {
			throw new Error(
				`Major cannot pass ${MAX_MAJOR} on "${version}": no versionCode above ${MAX_VERSION_CODE} exists`
			);
		}

		return `${parsed.major + 1}.0.0`;
	}

	if (part === 'minor') {
		if (parsed.minor + 1 > MAX_MINOR) {
			throw new Error(
				`Minor cannot pass ${MAX_MINOR} on "${version}": bump the major version instead`
			);
		}

		return `${parsed.major}.${parsed.minor + 1}.0`;
	}

	if (parsed.patch + 1 > MAX_PATCH) {
		throw new Error(
			`Patch cannot pass ${MAX_PATCH} on "${version}": bump the minor version instead`
		);
	}

	return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
}

/**
 * Reads the release version and Android `versionCode` from the Expo app config.
 */
export function readAppVersion(
	appJsonPath: string = defaultAppJsonPath
): AppVersion {
	const config = JSON.parse(readFileSync(appJsonPath, 'utf8')) as ExpoConfig;
	const version = config.expo?.version;
	const versionCode = config.expo?.android?.versionCode;

	if (typeof version !== 'string') {
		throw new Error(`${appJsonPath} is missing expo.version`);
	}

	try {
		parseVersion(version);
	} catch (error) {
		throw new Error(
			`${appJsonPath} has an invalid expo.version: ${(error as Error).message}`,
			{ cause: error }
		);
	}

	if (typeof versionCode !== 'number' || !Number.isInteger(versionCode)) {
		throw new Error(
			`${appJsonPath} is missing an integer expo.android.versionCode`
		);
	}

	return { version, versionCode };
}

/**
 * Reads the version mirrored in package.json so a tag check can prove both
 * manifests agree.
 */
export function readPackageVersion(
	packageJsonPath: string = defaultPackageJsonPath
): string {
	const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
		version?: string;
	};

	if (typeof packageJson.version !== 'string') {
		throw new Error(`${packageJsonPath} is missing version`);
	}

	return packageJson.version;
}

/** Writes JSON through a temp sibling so a partial write never lands in place. */
function writeJsonFile(path: string, value: unknown): void {
	const tempPath = `${path}.${process.pid}.tmp`;
	writeFileSync(tempPath, `${JSON.stringify(value, null, 2)}\n`);
	renameSync(tempPath, path);
}

/**
 * Writes `version` plus its derived `versionCode` into the Expo app config and
 * mirrors the version into package.json.
 */
export function writeAppVersion(
	version: string,
	appJsonPath: string = defaultAppJsonPath,
	packageJsonPath: string = defaultPackageJsonPath
): AppVersion {
	const next: AppVersion = { version, versionCode: versionCodeFor(version) };

	const config = JSON.parse(readFileSync(appJsonPath, 'utf8')) as ExpoConfig;
	const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
		version?: string;
	};

	config.expo = {
		...config.expo,
		version,
		android: { ...config.expo?.android, versionCode: next.versionCode },
	};
	packageJson.version = version;

	writeJsonFile(appJsonPath, config);
	writeJsonFile(packageJsonPath, packageJson);

	return next;
}

/**
 * Inserts an empty `## [version] - date` stub below `## [Unreleased]` (or
 * straight after the `# Changelog` header when there is no Unreleased
 * section), so the author fills the section in above the previous release.
 */
export function insertChangelogStub(
	markdown: string,
	version: string,
	date: string
): string {
	if (new RegExp(`^## \\[${version}\\]`, 'mu').test(markdown)) {
		throw new Error(`CHANGELOG.md already has a "## [${version}]" section`);
	}

	const stub = `## [${version}] - ${date}`;
	const lines = markdown.split('\n');
	const unreleasedIndex = lines.findIndex((line) =>
		/^## \[Unreleased\]/u.test(line)
	);

	if (unreleasedIndex === -1) {
		const headerIndex = lines.findIndex((line) => /^# /u.test(line));
		const at = headerIndex === -1 ? 0 : headerIndex + 1;
		return [
			...lines.slice(0, at),
			'',
			stub,
			'',
			...lines.slice(at).filter((line, index) => !(index === 0 && line === '')),
		].join('\n');
	}

	let insertAt = lines.length;
	for (let index = unreleasedIndex + 1; index < lines.length; index += 1) {
		if (/^## /u.test(lines[index])) {
			insertAt = index;
			break;
		}
	}

	const before = lines.slice(0, insertAt);
	while (before.length > 0 && before.at(-1) === '') {
		before.pop();
	}
	const after = lines.slice(insertAt);

	return [...before, '', stub, '', ...after].join('\n');
}

export type BumpPaths = {
	appJsonPath?: string;
	packageJsonPath?: string;
	changelogPath?: string;
};

/**
 * Bumps the version in app.json and package.json and inserts the changelog
 * stub. Every file is read and validated in memory before anything is
 * written, so a malformed manifest leaves all three files untouched.
 */
export function bumpReleaseVersion(
	part: VersionPart,
	paths: BumpPaths = {},
	date: string = new Date().toISOString().slice(0, 10)
): { current: AppVersion; next: AppVersion } {
	const appJsonPath = paths.appJsonPath ?? defaultAppJsonPath;
	const packageJsonPath = paths.packageJsonPath ?? defaultPackageJsonPath;
	const changelogPath = paths.changelogPath ?? defaultChangelogPath;

	const current = readAppVersion(appJsonPath);
	const nextVersion = bumpVersion(current.version, part);
	const changelog = readFileSync(changelogPath, 'utf8');
	const nextChangelog = insertChangelogStub(changelog, nextVersion, date);

	// Validates the manifests parse before any write lands.
	JSON.parse(readFileSync(packageJsonPath, 'utf8')) as unknown;

	const next = writeAppVersion(nextVersion, appJsonPath, packageJsonPath);
	writeFileSync(changelogPath, nextChangelog);

	return { current, next };
}

/**
 * Checks a release tag against the app config, the mirrored package version,
 * and the changelog (when supplied). Returns the failure message, or null
 * when the tag can be released.
 */
export function releaseTagError(
	tag: string,
	appVersion: AppVersion,
	packageVersion?: string,
	changelogMarkdown?: string
): string | null {
	const match = TAG_PATTERN.exec(tag);
	if (!match) {
		return `Tag "${tag}" is not a vMAJOR.MINOR.PATCH tag`;
	}

	const { version: tagged } = match.groups ?? {};
	if (tagged !== appVersion.version) {
		return `Tag ${tag} does not match app.json version ${appVersion.version}; run \`bun run release:bump\` and commit it first`;
	}

	if (packageVersion !== undefined && packageVersion !== tagged) {
		return `Tag ${tag} does not match package.json version ${packageVersion}; run \`bun run release:bump\` and commit it first`;
	}

	let expected: number;
	try {
		expected = versionCodeFor(appVersion.version);
	} catch (error) {
		return `app.json version ${appVersion.version} is invalid: ${(error as Error).message}`;
	}

	if (appVersion.versionCode !== expected) {
		return `app.json versionCode ${appVersion.versionCode} is not the code for ${appVersion.version} (${expected}); a release cannot reuse a versionCode`;
	}

	if (
		changelogMarkdown !== undefined &&
		!extractSection(changelogMarkdown, tagged)
	) {
		return `CHANGELOG.md has no non-empty "## [${tagged}]" section; add one before releasing`;
	}

	return null;
}

/**
 * Appends the version outputs the release workflow reads from `GITHUB_OUTPUT`.
 */
export function writeGithubOutput(
	appVersion: AppVersion,
	outputPath: string
): void {
	appendFileSync(
		outputPath,
		`version=${appVersion.version}\nversionCode=${appVersion.versionCode}\n`
	);
}

/** Reports a release-version failure and exits non-zero. */
function fail(message: string): never {
	console.error(`release version: ${message}`);
	process.exit(1);
}

/**
 * Refuses to bump when a file the bump would rewrite already has uncommitted
 * changes, since the bump commit must contain only the version change.
 */
function assertCleanBumpTargets(): void {
	const result = spawnSync(
		'git',
		['status', '--porcelain', '--', 'app.json', 'package.json', 'CHANGELOG.md'],
		{ cwd: repoRoot, encoding: 'utf8' }
	);

	if (result.error || result.status !== 0) {
		fail(
			`could not check git status for the files a bump rewrites: ${
				result.error?.message ?? 'git status failed'
			}`
		);
	}

	if (result.stdout.trim()) {
		fail(
			`uncommitted changes in a file a bump rewrites; commit or stash them first:\n${result.stdout.trimEnd()}`
		);
	}
}

if (import.meta.main) {
	const [command, argument] = process.argv.slice(2);

	try {
		if (command === 'check') {
			if (!argument) {
				fail('usage: bun scripts/release/version.ts check vX.Y.Z');
			}

			const appVersion = readAppVersion();
			const packageVersion = readPackageVersion();
			const changelog = readFileSync(defaultChangelogPath, 'utf8');
			const error = releaseTagError(
				argument,
				appVersion,
				packageVersion,
				changelog
			);
			if (error) {
				fail(error);
			}

			console.log(
				`Tag ${argument} matches app.json and package.json: versionName ${appVersion.version}, versionCode ${appVersion.versionCode}`
			);

			const outputPath = process.env.GITHUB_OUTPUT;
			if (outputPath) {
				writeGithubOutput(appVersion, outputPath);
			}
		} else if (command === 'bump') {
			const part = (argument ?? 'patch') as VersionPart;
			if (!['major', 'minor', 'patch'].includes(part)) {
				fail(`unknown part "${part}": expected major, minor or patch`);
			}

			assertCleanBumpTargets();
			const { current, next } = bumpReleaseVersion(part);
			console.log(
				`${current.version} (${current.versionCode}) -> ${next.version} (${next.versionCode})`
			);
			console.log(
				`Inserted the "## [${next.version}]" stub in CHANGELOG.md; fill it in, commit all three files, then tag and push v${next.version}`
			);
		} else {
			fail(
				'usage: bun scripts/release/version.ts <check vX.Y.Z | bump [major|minor|patch]>'
			);
		}
	} catch (error) {
		fail((error as Error).message);
	}
}
