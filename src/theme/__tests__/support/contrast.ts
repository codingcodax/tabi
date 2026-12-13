/** Black or near-white, whichever reads better on the given `#RRGGBB` swatch. */
export function contrastTextColor(hex: string): string {
	const red = Number.parseInt(hex.slice(1, 3), 16);
	const green = Number.parseInt(hex.slice(3, 5), 16);
	const blue = Number.parseInt(hex.slice(5, 7), 16);
	const yiq = (red * 299 + green * 587 + blue * 114) / 1000;

	return yiq >= 128 ? '#000000' : '#fafafa';
}
