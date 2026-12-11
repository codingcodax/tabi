import { describe, expect, test } from 'bun:test';

import withAndroidReleaseSigning, {
	isSigningEnabled,
	patchAppBuildGradle,
} from '../with-android-release-signing';

// Trimmed from a real Expo 58 template: `bunx expo prebuild --platform
// android --no-install` in this repo (2026-12-11), keeping the
// `signingConfigs` and `buildTypes` sections verbatim.
const BUILD_GRADLE = `apply plugin: "com.android.application"

android {
    namespace 'com.codingcodax.tabi'
    defaultConfig {
        applicationId 'com.codingcodax.tabi'
        versionCode 100
        versionName "0.1.0"
    }
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
            def enableShrinkResources = findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: 'false'
            shrinkResources enableShrinkResources.toBoolean()
            minifyEnabled enableMinifyInReleaseBuilds
            proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"
        }
    }
}
`;

/** Slices the `signingConfigs` block out of a patched build file. */
const signingConfigsBody = (buildGradle: string): string =>
	buildGradle.slice(
		buildGradle.indexOf('signingConfigs {'),
		buildGradle.indexOf('buildTypes {')
	);

describe('patchAppBuildGradle', () => {
	test('adds an env-backed release config and signs both build types', () => {
		const patched = patchAppBuildGradle(BUILD_GRADLE);

		expect(patched).toContain('signingConfigs {\n        release {');
		expect(patched).toContain(
			"storeFile file(System.getenv('ANDROID_KEYSTORE_FILE'))"
		);
		expect(patched).toContain(
			"storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')"
		);
		expect(patched).toContain("keyAlias System.getenv('ANDROID_KEY_ALIAS')");
		expect(patched).toContain(
			"keyPassword System.getenv('ANDROID_KEY_PASSWORD')"
		);
		expect(patched).not.toContain('signingConfig signingConfigs.debug');
		expect(
			patched.match(/signingConfig signingConfigs\.release/gu)
		).toHaveLength(2);
		expect(patched).toContain('versionCode 100');
		expect(patched).toContain('minifyEnabled enableMinifyInReleaseBuilds');
	});

	test('keeps the debug keystore block intact for local builds', () => {
		const patched = patchAppBuildGradle(BUILD_GRADLE);

		expect(patched).toContain("storeFile file('debug.keystore')");
		expect(patched).toContain("keyAlias 'androiddebugkey'");
		expect(
			signingConfigsBody(patched).match(/^[ \t]*release[ \t]*\{/gmu)
		).toHaveLength(1);
	});

	test('is idempotent: a second run returns the file unchanged', () => {
		const once = patchAppBuildGradle(BUILD_GRADLE);

		expect(patchAppBuildGradle(once)).toBe(once);
	});

	test('does not duplicate a hand-written release signing config', () => {
		const handWritten = BUILD_GRADLE.replace(
			'    signingConfigs {\n        debug {',
			`    signingConfigs {
        release {
            storeFile file('hand-written.keystore')
        }
        debug {`
		);

		const patched = patchAppBuildGradle(handWritten);

		expect(
			signingConfigsBody(patched).match(/^[ \t]*release[ \t]*\{/gmu)
		).toHaveLength(1);
		expect(patched).not.toContain("System.getenv('ANDROID_KEYSTORE_FILE')");
		expect(
			patched.match(/signingConfig signingConfigs\.release/gu)
		).toHaveLength(2);
	});

	test('throws a named error when buildTypes is missing', () => {
		const broken = BUILD_GRADLE.replace('buildTypes {', 'variants {');

		expect(() => patchAppBuildGradle(broken)).toThrow(
			'with-android-release-signing: no buildTypes block in app/build.gradle'
		);
	});

	test('throws a named error when signingConfigs is missing', () => {
		const broken = BUILD_GRADLE.replace('signingConfigs {', 'signing {');

		expect(() => patchAppBuildGradle(broken)).toThrow(
			'with-android-release-signing: no signingConfigs block in app/build.gradle'
		);
	});

	test('throws a named error when the release buildType is missing', () => {
		const broken = BUILD_GRADLE.replace(
			'        release {',
			'        stable {'
		);

		expect(() => patchAppBuildGradle(broken)).toThrow(
			'with-android-release-signing: no release buildType in app/build.gradle'
		);
	});

	test('throws a named error when the debug buildType is missing', () => {
		const broken = BUILD_GRADLE.replace(
			`        debug {
            signingConfig signingConfigs.debug
        }
`,
			''
		);

		expect(() => patchAppBuildGradle(broken)).toThrow(
			'with-android-release-signing: no debug buildType in app/build.gradle'
		);
	});

	test('throws a named error when the debug buildType lost its signing line', () => {
		const broken = BUILD_GRADLE.replace(
			`        debug {
            signingConfig signingConfigs.debug
        }`,
			`        debug {
            applicationIdSuffix ".debug"
        }`
		);

		expect(() => patchAppBuildGradle(broken)).toThrow(
			'with-android-release-signing: no "signingConfig signingConfigs.debug" in the debug buildType'
		);
	});

	test('throws a named error when the release buildType lost its debug signing', () => {
		const broken = BUILD_GRADLE.replaceAll(
			'signingConfig signingConfigs.debug',
			'signingConfig signingConfigs.local'
		);

		expect(() => patchAppBuildGradle(broken)).toThrow(
			'with-android-release-signing: no "signingConfig signingConfigs.debug" in the debug buildType'
		);
	});

	test('patches a CRLF file without rewriting its line endings', () => {
		const crlf = BUILD_GRADLE.replace(/\n/gu, '\r\n');
		const patched = patchAppBuildGradle(crlf);

		expect(patched).not.toContain('signingConfig signingConfigs.debug');
		expect(
			patched.match(/signingConfig signingConfigs\.release/gu)
		).toHaveLength(2);
		expect(patched).toContain("namespace 'com.codingcodax.tabi'\r\n");
	});
});

describe('isSigningEnabled', () => {
	test('is false when ANDROID_KEYSTORE_FILE is unset or empty', () => {
		expect(isSigningEnabled({})).toBe(false);
		expect(isSigningEnabled({ ANDROID_KEYSTORE_FILE: '' })).toBe(false);
	});

	test('is true when ANDROID_KEYSTORE_FILE is set', () => {
		expect(
			isSigningEnabled({ ANDROID_KEYSTORE_FILE: '/tmp/release.keystore' })
		).toBe(true);
	});
});

describe('withAndroidReleaseSigning', () => {
	test('is a no-op returning the config untouched when signing is disabled', () => {
		const saved = process.env.ANDROID_KEYSTORE_FILE;
		delete process.env.ANDROID_KEYSTORE_FILE;
		try {
			const config = { name: 'tabi' } as Parameters<
				typeof withAndroidReleaseSigning
			>[0];

			expect(withAndroidReleaseSigning(config)).toBe(config);
		} finally {
			if (saved !== undefined) {
				process.env.ANDROID_KEYSTORE_FILE = saved;
			}
		}
	});
});
