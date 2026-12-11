import { describe, expect, test } from 'bun:test';
import type { NavigationTheme } from '@/theme/navigation-theme';
import { buildNavigationTheme } from '@/theme/navigation-theme';

const base: NavigationTheme = {
	dark: false,
	colors: {
		primary: '#0000ff',
		background: '#ffffff',
		card: '#fafafa',
		text: '#111111',
		border: '#dddddd',
		notification: '#ff0000',
	},
};

describe('buildNavigationTheme', () => {
	test('uses token colours when the theme has resolved them', () => {
		const theme = buildNavigationTheme(
			base,
			{
				background: '#101010',
				card: '#181818',
				text: '#f5f5f5',
				border: '#2a2a2a',
				primary: '#7dd3fc',
			},
			'dark'
		);

		expect(theme.dark).toBe(true);
		expect(theme.colors).toEqual({
			primary: '#7dd3fc',
			background: '#101010',
			card: '#181818',
			text: '#f5f5f5',
			border: '#2a2a2a',
			notification: '#ff0000',
		});
	});

	test('falls back to the base theme for tokens that are not defined yet', () => {
		const theme = buildNavigationTheme(
			base,
			{ background: '#101010' },
			'light'
		);

		expect(theme.dark).toBe(false);
		expect(theme.colors.background).toBe('#101010');
		expect(theme.colors.card).toBe('#fafafa');
		expect(theme.colors.text).toBe('#111111');
		expect(theme.colors.border).toBe('#dddddd');
		expect(theme.colors.primary).toBe('#0000ff');
	});
});
