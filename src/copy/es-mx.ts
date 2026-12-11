import type { Appearance } from '@/db/schema/settings';
import type { ItemErrorCode } from '@/domain/items/errors';
import type { SettingsErrorCode } from '@/domain/settings/errors';
import type { WelcomeErrorCode } from '@/domain/welcome/errors';

/**
 * Centralized Mexican Spanish (`es-MX`) copy for the app shell.
 *
 * Every user-facing string and accessibility label lives here so no visible
 * text is hardcoded in a screen. Internal code and identifiers stay English.
 * The welcome, settings and items error maps are indexed by the domain
 * failure codes, so a missing entry is a type error rather than an
 * untranslated message at runtime.
 */
export const copy = {
	a11y: {
		back: 'Atrás',
	},
	app: {
		name: 'Tabi',
		placeholder: 'Tabi',
		unknownVersion: 'desconocida',
	},
	diagnostics: {
		database: 'base de datos',
		date: 'fecha',
		error: 'error',
		platform: 'plataforma',
		title: 'diagnóstico de inicio',
		version: 'versión',
	},
	items: {
		actions: {
			delete: 'Eliminar',
			edit: 'Editar',
			new: 'Nuevo elemento',
		},
		deleteConfirm: {
			body: 'Se eliminará de forma permanente. Esta acción no se puede deshacer.',
			cancel: 'Cancelar',
			confirm: 'Eliminar',
			title: '¿Eliminar este elemento?',
		},
		detail: {
			createdLabel: 'Creado',
			noteEmpty: 'Sin nota',
			noteLabel: 'Nota',
			notFoundBody: 'Puede que el elemento ya no exista.',
			notFoundTitle: 'No encontramos ese elemento.',
			updatedLabel: 'Actualizado',
		},
		detailTitle: 'Detalle del elemento',
		editTitle: 'Editar elemento',
		emptyBody: 'Crea tu primer elemento para empezar.',
		emptyTitle: 'Sin elementos todavía',
		errors: {
			duplicateItemName: 'Ya tienes un elemento con ese nombre.',
			invalidName: 'Escribe un nombre válido.',
			itemNotFound: 'No encontramos ese elemento.',
			unexpected: 'No pudimos guardar el elemento. Intenta de nuevo.',
		} satisfies Record<ItemErrorCode | 'unexpected', string>,
		fabNew: 'Nuevo elemento',
		form: {
			cancel: 'Cancelar',
			nameLabel: 'Nombre',
			namePlaceholder: 'Ej.: Llaves de la casa',
			noteLabel: 'Nota',
			notePlaceholder: 'Agrega un detalle que quieras recordar…',
			save: 'Guardar',
		},
		newTitle: 'Nuevo elemento',
		title: 'Elementos',
	},
	settings: {
		about: {
			description: 'Información de esta versión de la app.',
			title: 'Acerca de',
			version: 'Versión',
		},
		appearance: {
			description:
				'Elige cómo se ve Tabi. Sistema sigue el tema de tu teléfono.',
			options: {
				dark: 'Oscuro',
				light: 'Claro',
				system: 'Sistema',
			} satisfies Record<Appearance, string>,
			title: 'Apariencia',
		},
		errors: {
			invalidAppearance: 'Elige una apariencia válida.',
			settingsNotFound: 'No encontramos tus ajustes.',
			unexpected: 'No pudimos guardar el ajuste. Intenta de nuevo.',
		} satisfies Record<SettingsErrorCode | 'unexpected', string>,
		title: 'Ajustes',
	},
	states: {
		back: 'Atrás',
		errorAction: 'Reintentar',
		errorDescription: 'No pudimos mostrar esta pantalla. Intenta de nuevo.',
		errorTitle: 'Algo salió mal',
		loading: 'Preparando Tabi…',
		loadingLabel: 'Cargando',
		moreActions: 'Más acciones',
		notFoundAction: 'Volver a Inicio',
		notFoundDescription:
			'Puede que el enlace esté roto o que la pantalla ya no exista.',
		notFoundTitle: 'No encontramos esta pantalla',
		recoveryAction: 'Reintentar',
		recoveryCopied: 'Diagnóstico copiado.',
		recoveryCopy: 'Copiar diagnóstico',
		recoveryCopyFailed: 'No pudimos copiar el diagnóstico.',
		recoveryDescription: 'No pudimos abrir tus datos. Intenta de nuevo.',
		recoveryTitle: 'Algo salió mal',
	},
	tabs: {
		home: 'Inicio',
		items: 'Elementos',
		settings: 'Ajustes',
	},
	welcome: {
		appearanceLabel: 'Tema',
		body: 'Configura cómo se ve la app para empezar.',
		cta: 'Empezar',
		errors: {
			alreadyCompleted: 'Esta configuración ya se completó.',
			invalidAppearance: 'Elige una apariencia válida.',
			settingsNotFound: 'No encontramos tus ajustes.',
			unexpected: 'No pudimos completar la configuración. Intenta de nuevo.',
		} satisfies Record<
			WelcomeErrorCode | 'invalidAppearance' | 'unexpected',
			string
		>,
		options: {
			dark: 'Oscuro',
			light: 'Claro',
			system: 'Sistema',
		} satisfies Record<Appearance, string>,
		title: 'Bienvenido a Tabi',
	},
} as const;
