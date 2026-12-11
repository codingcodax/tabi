const { withAppBuildGradle } = require('expo/config-plugins');

const DEBUG_SIGNING = 'signingConfig signingConfigs.debug';
const RELEASE_SIGNING = 'signingConfig signingConfigs.release';
const KEYSTORE_FILE_ENV = 'ANDROID_KEYSTORE_FILE';

/**
 * Aborts prebuild when the Gradle template stops matching, so a release APK is
 * never shipped silently signed with the debug key.
 * @param {string} reason
 * @returns {never}
 */
function fail(reason) {
	throw new Error(`with-android-release-signing: ${reason}`);
}

/**
 * Returns whether release signing is enabled for this environment. Signing is
 * opt-in: without `ANDROID_KEYSTORE_FILE` the Expo template stays untouched.
 * @param {Record<string, string | undefined>} [env]
 * @returns {boolean}
 */
function isSigningEnabled(env = process.env) {
	return Boolean(env[KEYSTORE_FILE_ENV]);
}

/**
 * Returns the index of the brace closing the block opened at `openIndex`, or
 * -1 when the block never closes. Braces inside strings and `//` comments do
 * not count, so template comments cannot unbalance the scan.
 * @param {string} contents
 * @param {number} openIndex
 * @returns {number}
 */
function findBlockEnd(contents, openIndex) {
	let depth = 0;
	let quote = null;

	for (let index = openIndex; index < contents.length; index += 1) {
		const char = contents[index];

		if (quote) {
			if (char === '\\') {
				index += 1;
			} else if (char === quote) {
				quote = null;
			}
			continue;
		}

		if (char === '/' && contents[index + 1] === '/') {
			const lineEnd = contents.indexOf('\n', index);
			if (lineEnd === -1) {
				return -1;
			}
			index = lineEnd;
			continue;
		}

		if (char === '"' || char === "'") {
			quote = char;
			continue;
		}

		if (char === '{') {
			depth += 1;
		} else if (char === '}') {
			depth -= 1;
			if (depth === 0) {
				return index;
			}
		}
	}

	return -1;
}

/**
 * Finds the block opened by a `name {` line and returns its brace span and
 * indent, or null when the block is missing or unterminated.
 * @param {string} contents
 * @param {RegExp} pattern must capture the indent as a named group
 * @returns {{ indent: string, open: number, close: number } | null}
 */
function findGradleBlock(contents, pattern) {
	const match = pattern.exec(contents);
	if (!match) {
		return null;
	}

	const open = match.index + match[0].length - 1;
	const close = findBlockEnd(contents, open);
	if (close === -1) {
		return null;
	}

	return { indent: match.groups?.indent ?? '', open, close };
}

/**
 * Renders the `release` signing config reading credentials from the
 * environment, indented to sit inside the `signingConfigs` block.
 * @param {string} indent
 * @returns {string}
 */
function releaseSigningBlock(indent) {
	const inner = `${indent}    `;
	return [
		`${inner}release {`,
		`${inner}    storeFile file(System.getenv('ANDROID_KEYSTORE_FILE'))`,
		`${inner}    storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')`,
		`${inner}    keyAlias System.getenv('ANDROID_KEY_ALIAS')`,
		`${inner}    keyPassword System.getenv('ANDROID_KEY_PASSWORD')`,
		`${inner}}`,
		'',
	].join('\n');
}

/**
 * Points one build type inside `buildTypes` at the release signing config.
 * A build type already pointing at it is left alone so re-running prebuild on
 * a patched file is a no-op rather than an error.
 * @param {string} contents
 * @param {string} buildType
 * @returns {string}
 */
function pointBuildTypeAtReleaseSigning(contents, buildType) {
	const buildTypes = findGradleBlock(
		contents,
		/^(?<indent>[ \t]*)buildTypes[ \t]*\{/mu
	);
	if (!buildTypes) {
		fail('no buildTypes block in app/build.gradle');
	}

	const bodyStart = buildTypes.open + 1;
	const body = contents.slice(bodyStart, buildTypes.close);
	const match = new RegExp(
		`^(?<indent>[ \\t]*)${buildType}[ \\t]*\\{`,
		'mu'
	).exec(body);
	if (!match) {
		fail(`no ${buildType} buildType in app/build.gradle`);
	}

	const blockOpen = bodyStart + match.index + match[0].length - 1;
	const blockClose = findBlockEnd(contents, blockOpen);
	if (blockClose === -1) {
		fail(`unterminated ${buildType} buildType in app/build.gradle`);
	}

	const buildTypeBlock = contents.slice(blockOpen, blockClose);
	if (buildTypeBlock.includes(RELEASE_SIGNING)) {
		return contents;
	}

	const signingStart = buildTypeBlock.indexOf(DEBUG_SIGNING);
	if (signingStart === -1) {
		fail(`no "${DEBUG_SIGNING}" in the ${buildType} buildType`);
	}

	const absoluteStart = blockOpen + signingStart;
	return (
		contents.slice(0, absoluteStart) +
		RELEASE_SIGNING +
		contents.slice(absoluteStart + DEBUG_SIGNING.length)
	);
}

/**
 * Swaps the template's debug signing for a release config reading credentials
 * from the environment, in both the debug and release build types so CI dev
 * and release APKs carry the same key. Throws a named error naming the first
 * missing Gradle anchor. Safe to run twice on the same file.
 * @param {string} contents
 * @returns {string}
 */
function patchAppBuildGradle(contents) {
	const signingConfigs = findGradleBlock(
		contents,
		/^(?<indent>[ \t]*)signingConfigs[ \t]*\{/mu
	);
	if (!signingConfigs) {
		fail('no signingConfigs block in app/build.gradle');
	}

	let next = contents;
	const signingConfigsBody = contents.slice(
		signingConfigs.open + 1,
		signingConfigs.close
	);
	if (!/^[ \t]*release[ \t]*\{/mu.test(signingConfigsBody)) {
		const rest = contents.slice(signingConfigs.open + 1);
		const lineBreak = /^[ \t]*\r?\n/u.exec(rest);
		const insertAt = signingConfigs.open + 1 + (lineBreak?.[0].length ?? 0);
		const separator = lineBreak ? '' : '\n';
		next =
			contents.slice(0, insertAt) +
			separator +
			releaseSigningBlock(signingConfigs.indent) +
			contents.slice(insertAt);
	}

	next = pointBuildTypeAtReleaseSigning(next, 'debug');
	next = pointBuildTypeAtReleaseSigning(next, 'release');

	return next;
}

/**
 * Points Android builds at the release keystore from the environment when
 * `ANDROID_KEYSTORE_FILE` is present. Without it the Expo template's debug
 * signing stays untouched, so local and cloud dev builds are unaffected.
 * @param {import('expo/config').ExpoConfig} config
 * @returns {import('expo/config').ExpoConfig}
 */
function withAndroidReleaseSigning(config) {
	if (!isSigningEnabled()) {
		return config;
	}

	return withAppBuildGradle(config, (gradleConfig) => {
		if (gradleConfig.modResults.language !== 'groovy') {
			fail('app/build.gradle is not Groovy');
		}

		gradleConfig.modResults.contents = patchAppBuildGradle(
			gradleConfig.modResults.contents
		);

		return gradleConfig;
	});
}

module.exports = withAndroidReleaseSigning;
module.exports.default = withAndroidReleaseSigning;
module.exports.patchAppBuildGradle = patchAppBuildGradle;
module.exports.isSigningEnabled = isSigningEnabled;
