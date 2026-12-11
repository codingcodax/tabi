/**
 * Centralized Mexican Spanish (`es-MX`) copy for the app shell.
 *
 * Every user-facing string and accessibility label lives here so no visible
 * text is hardcoded in a screen. Internal code and identifiers stay English.
 */
export const copy = {
	app: {
		name: 'Tabi',
		placeholder: 'Tabi',
		unknownVersion: 'desconocida',
	},
	diagnostics: {
		date: 'fecha',
		error: 'error',
		platform: 'plataforma',
		title: 'diagnóstico de inicio',
		version: 'versión',
	},
	states: {
		back: 'Atrás',
		errorAction: 'Reintentar',
		errorDescription: 'No pudimos mostrar esta pantalla. Intenta de nuevo.',
		errorTitle: 'Algo salió mal',
		loadingLabel: 'Cargando',
		recoveryAction: 'Reintentar',
		recoveryCopied: 'Diagnóstico copiado.',
		recoveryCopy: 'Copiar diagnóstico',
		recoveryCopyFailed: 'No pudimos copiar el diagnóstico.',
		recoveryDescription: 'No pudimos abrir tus datos. Intenta de nuevo.',
		recoveryTitle: 'Algo salió mal',
	},
	tabs: {
		home: 'Inicio',
		settings: 'Ajustes',
	},
} as const;
