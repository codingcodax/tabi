import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { contrastTextColor } from '@/lib/contrast';
import { sourceFiles } from '@/lib/source-files';

import { block, declarations, readPalette } from '../palette-reader';

const SRC_ROOT = join(import.meta.dir, '../..');
const TOKENS = join(import.meta.dir, '../tokens.css');
const PANEL_THEME = join(SRC_ROOT, '../node_modules/panelui-native/theme.css');

/** The token stylesheet, read once. */
function palette(): ReturnType<typeof readPalette> {
	return readPalette(readFileSync(TOKENS, 'utf8'));
}

/** The value `token` resolves to in `values`, failing when it is undefined. */
function against(values: Map<string, string>, token: string): string {
	const value = values.get(token);
	if (value === undefined) {
		throw new Error(`${token} is undefined`);
	}
	return value;
}

/** Relative luminance of an opaque `#RRGGBB` colour, per WCAG 2.1. */
function luminance(hex: string): number {
	const channels = [1, 3, 5].map((offset) => {
		const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
		return channel <= 0.039_28
			? channel / 12.92
			: ((channel + 0.055) / 1.055) ** 2.4;
	});

	return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG contrast ratio between two opaque `#RRGGBB` colours. */
function contrastRatio(foreground: string, background: string): number {
	const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
		(a, b) => b - a
	);

	return (lighter + 0.05) / (darker + 0.05);
}

/** The hue, in degrees, of an opaque `#RRGGBB` colour. */
function hue(hex: string): number {
	const [red, green, blue] = [1, 3, 5].map(
		(offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255
	);
	const high = Math.max(red, green, blue);
	const delta = high - Math.min(red, green, blue);

	if (delta === 0) {
		return 0;
	}

	const degrees =
		high === red
			? ((green - blue) / delta) % 6
			: high === green
				? (blue - red) / delta + 2
				: (red - green) / delta + 4;

	return (degrees * 60 + 360) % 360;
}

/** The smallest angle, in degrees, between the hues of two `#RRGGBB` colours. */
function hueSeparation(first: string, second: string): number {
	const difference = Math.abs(hue(first) - hue(second)) % 360;

	return Math.min(difference, 360 - difference);
}

/** Every colour token name the panel library's theme defines. */
function panelVocabulary(): Set<string> {
	const names = new Set<string>();

	for (const [name] of declarations(
		block(readFileSync(PANEL_THEME, 'utf8'), '@theme')
	)) {
		if (name.startsWith('--color-')) {
			names.add(name);
		}
	}

	return names;
}

/** Every colour token this app's theme anchors in its own `@theme` block. */
function appAnchors(): Set<string> {
	const names = new Set<string>();

	for (const [name] of declarations(
		block(readFileSync(TOKENS, 'utf8'), '@theme')
	)) {
		if (name.startsWith('--color-')) {
			names.add(name);
		}
	}

	return names;
}

/** Every colour token the app's own source names. */
function consumedTokens(): Set<string> {
	const known = new Set([...panelVocabulary(), ...appAnchors()]);
	const consumed = new Set<string>();

	for (const file of sourceFiles(SRC_ROOT)) {
		const source = readFileSync(file, 'utf8');

		for (const match of source.matchAll(/'(?<token>--color-[a-z0-9-]+)'/gu)) {
			if (match.groups) {
				consumed.add(match.groups.token);
			}
		}

		for (const match of source.matchAll(
			/\b(?:bg|text|border|ring|fill|stroke|placeholder|caret|decoration|outline|divide|accent|from|to|via)-(?<utility>[a-z][a-z0-9-]*)/gu
		)) {
			if (match.groups) {
				const name = `--color-${match.groups.utility}`;
				if (known.has(name)) {
					consumed.add(name);
				}
			}
		}
	}

	return consumed;
}

describe('the palette', () => {
	test('defines every colour token the app consumes in both themes', () => {
		const themes = [
			['light', palette().light],
			['dark', palette().dark],
		] as const;

		for (const [theme, values] of themes) {
			const missing = [...consumedTokens()].filter(
				(token) => !values.has(token)
			);

			expect({ theme, missing }).toEqual({ theme, missing: [] });
		}
	});

	test('defines the same tokens in light and dark', () => {
		const light = new Set(palette().light.keys());
		const dark = new Set(palette().dark.keys());
		const asymmetric = [
			...[...light]
				.filter((token) => !dark.has(token))
				.map((token) => `dark lacks ${token}`),
			...[...dark]
				.filter((token) => !light.has(token))
				.map((token) => `light lacks ${token}`),
		];

		expect(asymmetric).toEqual([]);
	});

	test('anchors a utility for every palette token the panel library does not define', () => {
		const known = panelVocabulary();
		const anchors = appAnchors();
		const { light, dark } = palette();
		const missing = [...new Set([...light.keys(), ...dark.keys()])].filter(
			(token) =>
				token.startsWith('--color-') && !known.has(token) && !anchors.has(token)
		);

		expect(missing).toEqual([]);
	});

	test('keeps content tokens independent of the theme', () => {
		const css = readFileSync(TOKENS, 'utf8');
		const content = [...declarations(block(css, '@theme'))].filter(
			([, value]) => value !== 'unset'
		);
		const variants = declarations(block(css, '@variant light'));
		const dark = declarations(block(css, '@variant dark'));
		const overridden = content
			.filter(([token]) => variants.has(token) || dark.has(token))
			.map(([token]) => token);

		expect(overridden).toEqual([]);
	});

	test('keeps ink on ground at 7:1 or better', () => {
		const values = palette().light;

		expect(
			contrastRatio(
				against(values, '--color-foreground'),
				against(values, '--color-background')
			)
		).toBeGreaterThanOrEqual(7);
	});

	test('keeps secondary text on ground at 4.5:1 or better', () => {
		const values = palette().light;

		expect(
			contrastRatio(
				against(values, '--color-muted-foreground'),
				against(values, '--color-background')
			)
		).toBeGreaterThanOrEqual(4.5);
	});

	test('keeps identity ink on white at 4.5:1 or better', () => {
		const values = palette().light;

		expect(
			contrastRatio(
				against(values, '--color-identity-ink'),
				against(values, '--color-background')
			)
		).toBeGreaterThanOrEqual(4.5);
	});

	test('keeps white on primary at 4.5:1 or better', () => {
		const values = palette().light;

		expect(
			contrastRatio(
				against(values, '--color-primary-foreground'),
				against(values, '--color-primary')
			)
		).toBeGreaterThanOrEqual(4.5);
	});

	test('picks readable ink for the primary swatch', () => {
		const values = palette().light;

		expect(contrastTextColor(against(values, '--color-primary'))).toBe(
			'#fafafa'
		);
	});

	test('keeps dark ink on the dark ground and card at 7:1 or better', () => {
		const values = palette().dark;

		for (const ground of ['--color-background', '--color-card']) {
			expect(
				contrastRatio(
					against(values, '--color-foreground'),
					against(values, ground)
				)
			).toBeGreaterThanOrEqual(7);
		}
	});

	test('keeps dark secondary text on the dark ground and card at 4.5:1 or better', () => {
		const values = palette().dark;

		for (const ground of ['--color-background', '--color-card']) {
			expect(
				contrastRatio(
					against(values, '--color-muted-foreground'),
					against(values, ground)
				)
			).toBeGreaterThanOrEqual(4.5);
		}
	});

	test('keeps dark identity ink on the dark ground at 4.5:1 or better', () => {
		const values = palette().dark;

		expect(
			contrastRatio(
				against(values, '--color-identity-ink'),
				against(values, '--color-background')
			)
		).toBeGreaterThanOrEqual(4.5);
	});

	test('keeps white on dark primary at 4.5:1 or better', () => {
		const values = palette().dark;

		expect(
			contrastRatio(
				against(values, '--color-primary-foreground'),
				against(values, '--color-primary')
			)
		).toBeGreaterThanOrEqual(4.5);
	});

	test('keeps success, warning and error distinguishable from the action blue in dark', () => {
		const values = palette().dark;
		const primary = against(values, '--color-primary');

		for (const token of [
			'--color-success',
			'--color-warning',
			'--color-destructive',
		]) {
			expect(
				hueSeparation(against(values, token), primary)
			).toBeGreaterThanOrEqual(30);
		}
	});
});
