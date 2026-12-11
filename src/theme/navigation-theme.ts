export type NavigationTheme = {
	colors: {
		primary: string;
		background: string;
		card: string;
		text: string;
		border: string;
		notification: string;
	};
	dark: boolean;
};

export type ThemeTokens = {
	background?: string;
	border?: string;
	card?: string;
	primary?: string;
	text?: string;
};

/**
 * Builds a React Navigation theme from Uniwind/design-token colours, keeping the
 * base theme's values for any token that is still undefined on the first frame.
 */
export function buildNavigationTheme<
	T extends { dark: boolean; colors: object },
>(base: T, tokens: ThemeTokens, mode: 'light' | 'dark'): T {
	const colors = base.colors as Partial<NavigationTheme['colors']>;

	return {
		...base,
		dark: mode === 'dark',
		colors: {
			...base.colors,
			background: tokens.background ?? colors.background,
			card: tokens.card ?? colors.card,
			text: tokens.text ?? colors.text,
			border: tokens.border ?? colors.border,
			primary: tokens.primary ?? colors.primary,
		},
	} as T;
}
