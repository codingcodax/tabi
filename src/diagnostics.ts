import { copy } from '@/copy/es-mx';

export type DiagnosticsContext = {
	appVersion: string;
	databaseName: string;
	error: unknown;
	platform: string;
	platformVersion: string;
	timestamp: string;
};

/** Describes an unknown failure the way the diagnostics report records it. */
const describe = (error: unknown): string => {
	if (error instanceof Error) {
		return error.stack ?? `${error.name}: ${error.message}`;
	}
	return String(error);
};

/**
 * A copyable, plain-text report of a startup failure. It carries what a person
 * cannot easily retype — version, platform, the database name and the exact
 * error — so recovery can be diagnosed without asking them to read a red
 * screen aloud. Its labels are the app's own copy rather than free strings,
 * since the report is shown and pasted as-is.
 */
export const buildDiagnostics = ({
	appVersion,
	databaseName,
	error,
	platform,
	platformVersion,
	timestamp,
}: DiagnosticsContext): string =>
	[
		`${copy.app.name} — ${copy.diagnostics.title}`,
		`${copy.diagnostics.date}: ${timestamp}`,
		`${copy.diagnostics.version}: ${appVersion}`,
		`${copy.diagnostics.platform}: ${platform} ${platformVersion}`,
		`${copy.diagnostics.database}: ${databaseName}`,
		`${copy.diagnostics.error}:`,
		describe(error),
	].join('\n');
