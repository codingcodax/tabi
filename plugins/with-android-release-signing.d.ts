import type { ExpoConfig } from 'expo/config';

/**
 * Returns whether release signing is enabled for this environment.
 */
export function isSigningEnabled(
	env?: Record<string, string | undefined>
): boolean;

/**
 * Swaps debug signing for the environment-backed release config in both build
 * types. Throws a named error naming the first missing Gradle anchor.
 */
export function patchAppBuildGradle(contents: string): string;

declare function withAndroidReleaseSigning(config: ExpoConfig): ExpoConfig;

export default withAndroidReleaseSigning;
