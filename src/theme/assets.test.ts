import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readTokens } from './__tests__/support/tokens-reader';

const REPO_ROOT = join(import.meta.dir, '../..');
const TOKENS = join(import.meta.dir, 'tokens.css');
const APP_CONFIG = join(REPO_ROOT, 'app.json');

/** The launcher assets the Expo configuration names, with their declared pixel size. */
const LAUNCHER_ASSETS: ReadonlyArray<
	readonly [path: string, width: number, height: number]
> = [
	['./assets/icon.png', 1024, 1024],
	['./assets/adaptive-icon.png', 1024, 1024],
	['./assets/monochrome-icon.png', 432, 432],
	['./assets/splash.png', 1242, 2688],
];

type LauncherConfig = {
	icon?: string;
	android?: {
		adaptiveIcon?: {
			foregroundImage?: string;
			monochromeImage?: string;
			backgroundColor?: string;
		};
	};
	plugins?: unknown[];
};

type SplashOptions = {
	backgroundColor?: string;
	image?: string;
};

/** The Expo app config, narrowed to the keys that name launcher art. */
function expoConfig(): LauncherConfig {
	return JSON.parse(readFileSync(APP_CONFIG, 'utf8')).expo as LauncherConfig;
}

/** The options the expo-splash-screen plugin declares. */
function splashOptions(): SplashOptions {
	const entry = expoConfig().plugins?.find(
		(plugin): plugin is [string, SplashOptions] =>
			Array.isArray(plugin) && plugin[0] === 'expo-splash-screen'
	);

	return entry?.[1] ?? {};
}

/** Every launcher path the Expo configuration names, each one once. */
function configuredAssets(): string[] {
	const config = expoConfig();
	const named = [
		config.icon,
		config.android?.adaptiveIcon?.foregroundImage,
		config.android?.adaptiveIcon?.monochromeImage,
		splashOptions().image,
	].filter((path): path is string => typeof path === 'string');

	return [...new Set(named)];
}

/** The pixel size of a PNG file, read from its IHDR chunk. */
function pngSize(path: string): { width: number; height: number } {
	const header = readFileSync(path).subarray(0, 24);

	return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

/** A light token value from the stylesheet, failing when it is undefined. */
function lightToken(token: string): string {
	const value = readTokens(readFileSync(TOKENS, 'utf8')).light.get(token);

	if (value === undefined) {
		throw new Error(`${token} is undefined`);
	}

	return value;
}

describe('the launcher assets', () => {
	test('names every launcher asset in the Expo configuration', () => {
		expect(configuredAssets().sort()).toEqual(
			LAUNCHER_ASSETS.map(([path]) => path).sort()
		);
	});

	test('keeps every launcher asset at its declared size', () => {
		for (const [path, width, height] of LAUNCHER_ASSETS) {
			const file = join(REPO_ROOT, path);

			expect({ path, exists: existsSync(file) }).toEqual({
				path,
				exists: true,
			});
			expect({ path, size: pngSize(file) }).toEqual({
				path,
				size: { width, height },
			});
		}
	});

	test('paints the splash background with the light ground colour', () => {
		expect(splashOptions().backgroundColor?.toLowerCase()).toBe(
			lightToken('--color-background').toLowerCase()
		);
	});

	test('paints the adaptive icon background with the light identity colour', () => {
		expect(
			expoConfig().android?.adaptiveIcon?.backgroundColor?.toLowerCase()
		).toBe(lightToken('--color-identity').toLowerCase());
	});
});
