# Coding Standards

The rules the gate cannot check. `bun run verify` answers formatting, types and behaviour; this file answers everything a reader has to judge.

Generic by design: it ships with the template and adapts to whatever product forks Tabi. Product-specific vocabulary belongs in `GLOSSARY.md`, whose terms these standards assume.

Scope: `src/**` and `scripts/**`. Root configs follow the same style rules. `optional/bundled-seed/` follows them too, but sits outside the app tsconfig.

## The gate decides these

Spend no effort on what `bun run verify` already answers:

- Indentation, line width, quotes (JS and JSX), semicolons, trailing commas, import order — `biome.jsonc` + Ultracite.
- Unused code, unreachable branches and the rest of Biome's recommended preset (`bun run check` / `bun run fix`).
- Types, `strict` mode and the `@/*` alias — `tsconfig.json`.

If `bun run check` and this file disagree, the gate wins; fix this file in the same commit.

## Modules and exports

Follow the existing code:

- kebab-case every file and directory: `use-items.ts`, `complete-welcome.ts`, `screen-header.tsx`. Route files keep Expo Router's names (`index.tsx`, `_layout.tsx`, `[id].tsx`).
- Named exports for all shared code. `export default` belongs to route files under `src/app/**`, the dynamically-loaded `src/shell/app-navigator.tsx`, and ambient declarations.
- Components and exported functions are `const` arrow functions (`export const createItem = (...) => ...`), matching the codebase. Callbacks inside a function are also `const` arrows.
- Object shapes are `type X = { ... }` (props included: `type ScreenHeaderProps = ...`); unions and literals are `type` too.
- JSDoc above every exported function and component: one or two lines naming the contract or the reason, not the markup below it.
- No `React.FC`, no manual `memo` without a profiling reason.
- Import `@/...` across folders and `./...` within one. Import the module, never a barrel (`@/db/queries/item`, not `@/db`).
- `import type` or an inline `type` specifier for type-only imports.
- One module per concern, named after it. A file that needs "and" in its name is two modules.

## Domain contracts

Cheaper to read than to rediscover. These shapes are load-bearing across the template:

| Contract                     | Shape                                                                                                                                                                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database first argument      | Every domain operation and query takes the database first: `createItem(database, input)`. Never a module-level connection. The type is `Database` from `src/db/database.ts` — driver-agnostic, so `bun:sqlite` tests drive the same code as `expo-sqlite` on device.                    |
| `now` injection              | Timestamps come from an injectable `now?: Date` input (default `new Date()`), stored as ISO-8601 UTC text. Tests pass fixed instants; domain code never reads the clock behind the caller's back.                                                                                       |
| Identifiers                  | Application-generated via `createIdentifier(prefix, now)` (`src/domain/identifier.ts`): ULID-shaped, timestamp-prefixed, kind-prefixed (`itm_…`). Never rely on SQLite autoincrement for domain ids; never the rowid.                                                                   |
| Writes throw, lookups return | A refused write (validation, duplicate, not-found on update) throws a typed error carrying a `code` (`ItemError`, `SettingsError`, `WelcomeError` in each feature's `errors.ts`). A lookup that may legitimately miss returns `undefined` or a discriminated union — it does not throw. |
| Typed errors → copy maps     | Error codes are union types (`ItemErrorCode`), never sentences. `src/components/*-error-message.ts` maps a caught error to a copy key; `src/copy/es-mx.ts` holds the Spanish text as `satisfies Record<Code                                                                             | 'unexpected', string>`, so a new code without copy is a type error. |
| Atomic writes                | Read-check-write runs inside `database.transaction(...)`. The unique index / constraint is the backstop, translated into the domain error — driver messages never reach the UI.                                                                                                         |
| Synchronous domain           | Domain and queries are synchronous (`.get()`, `.all()`, `.run()`). Async belongs to React, hooks and the boot path.                                                                                                                                                                     |
| Settings singleton           | `app_settings` has exactly one row (`SETTINGS_ID = 'singleton'`), ensured at boot by `ensureSettingsRow`; updates read-check-update inside a transaction and refuse when missing.                                                                                                       |
| Welcome is one-way           | `completeWelcome` refuses a second completion (`alreadyCompleted`); the shell gate reads `welcome_completed_at` live, so completing welcome swaps screens without a refresh.                                                                                                            |

## Components

- Panel UI first (`panelui-native`): `Text`, `Button`, `Input`, `Select`, `BottomSheet`, `Alert`, `EmptyState`, `Spinner` and friends come from the library. `View`, `ScrollView`, `Pressable` come from `react-native`.
- Screen scaffolding is Tabi's `Screen*` family, not hand-rolled per screen: `ScreenShell` / `ScreenScaffold` (safe-area + layout), `ScreenHeader` (title + actions), `ScreenBody` (padded scroll body), `ScreenFab` / `ScreenFabGroup`, `ScreenActionsMenu`. A new screen composes these; it does not reinvent insets or headers.
- State screens are shared: `LoadingState`, `ErrorState`, `RecoveryState`, `StateContainer`. Boot failures use `RecoveryState` (retry + diagnostics); in-screen failures use `ErrorState`. Neither resets data.
- Wrappers that carry copy live beside components: `form-field.tsx` (`FormField`, `FormInput`, `FormSelect`), `info-row.tsx`, `settings-group.tsx`, `icon-button.tsx`, `tab-bar.tsx`, `tab-stack.tsx`, `confirm-alert.ts`, and the `*-error-message.ts` mappers.
- Every pressable carries `accessibilityRole` and `accessibilityLabel`, plus `accessibilityHint` or `accessibilityState` when either adds meaning.
- No components defined inside a component's render. Hoist stable renderers to module scope (see the tab bar renderer in `src/app/(tabs)/_layout.tsx`).
- Shared state is `DatabaseContext` via `useDatabase()`, plus reactive hooks (`useItems`, `useSettings`, `useWelcomeStatus`). No store, no query-cache library.
- A new tab needs an entry in `src/navigation/tabs.ts`, a `Tabs.Screen` (rendered from that table), its copy labels, and its route group under `src/app/(tabs)/`.

## Styling

- Tailwind v4 through Uniwind; `className` is the styling mechanism. There is no `tailwind.config.js`; keep it that way. `StyleSheet.create` has no place here.
- Single colour source: `src/theme/tokens.css`. Every colour is a semantic token defined in both the light and dark variants with identical sets; a new `text-foo` class means adding `--color-foo` to both. No hex/`rgb()`/named-colour literals in `.ts`/`.tsx` under `src` — `colour-literals.test.ts` enforces it (the contrast helper in `src/lib/` is the one deliberate exception).
- `style` is for computed values only: safe-area insets, dynamic sizes from hooks.
- `src/global.css` import order is load-bearing: `tailwindcss`, `uniwind`, `panelui-native/theme.css`, then `./theme/tokens.css`, with the panelui `@source` line kept.

## Copy

- Every user-facing string lives in `copy` in `src/copy/es-mx.ts` — labels, accessibility text, empty/error/loading states, confirmations. No visible text hardcoded in a screen or component.
- Spanish (es-MX), usted/tú as the existing copy uses, sentence case, no emojis. A fork replacing the language renames the module and updates the one import surface; the `satisfies Record<...>` maps keep it honest.
- Domain returns error codes; `*-error-message.ts` turns them into copy keys; copy maps must be exhaustive (`satisfies Record<Code | 'unexpected', string>`).

## Tests

- `bun:test`, `describe` + `test` (this repo does not use `it`). Colocated: `<module>.test.ts` beside the module, or `__tests__/` beside the feature. Run one file with `bun test src/domain/items/create-item.test.ts`.
- Real SQLite, not mocks: `bun:sqlite` through the same Drizzle shape the app opens (`src/db/__tests__/support/test-database.ts`); `:memory:` for throwaway databases, temp files when the boot path needs a real file. Close and remove in `afterAll`.
- `describe` names the module or behaviour; `test` is a sentence naming an observable outcome.
- Fast/slow split: `bun run verify:fast` is lint + types (no tests); `bun run verify` adds the full suite. There is no component-test stack — React work is verified by running the app (see `docs/verification.md`).
- Contract tests fail on casual edits, by design: migration drift (`db:check` / `migrate.test.ts`), colour literals, token-set parity and contrast (`src/theme/__tests__/`), asset dimensions and `app.json` paths, copy exhaustiveness. Change an expectation only deliberately, in the same commit.

## Generated and vendored declarations

- `bun.lock` is the lockfile (bun is the package manager — `mise.toml` pins it). Never hand-edit.
- `uniwind-types.d.ts` is generated by Uniwind and **committed**. Leave it to the tooling; regenerating it is part of styling changes.
- `.expo/types/**` is generated by Expo Router (typed routes) and gitignored.
- Migrations in `src/db/migrations/index.ts` are **hand-authored** (statement lists ported from `bun run db:generate` scratch output). `drizzle-scratch/` is gitignored scratch, never committed. Never rename or edit a shipped migration.
- `android/` and `ios/` are generated by prebuild in CI and gitignored; native edits are lost. Native changes belong in config plugins (`plugins/`).
- `optional/bundled-seed/` is excluded from the app tsconfig (`optional/` is outside its `include`). Its tests still run under `bun test`. Nothing under `src/` may import from `optional/`; adopting it means moving the code into `src/` deliberately.
- `scripts/seed/fixtures/example.db` is a build output of `bun run seed:build` and is gitignored; regenerate, never edit by hand.
