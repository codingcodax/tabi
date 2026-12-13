# Tabi Architecture

How the code is organized and how to change it. Read this before exploring the code.

> **Living doc.** Update when you add or move a migration, schema module, domain entity, query, hook or route.

Vocabulary is in [`GLOSSARY.md`](../GLOSSARY.md). Durable decisions are in [`docs/adr/`](./adr). Signing and releases are in [`docs/release.md`](./release.md).

## Boot chain

```
src/app/_layout.tsx          thin root: global.css, useSystemAppearance(), SafeAreaProvider, PanelUIProvider
  └─ shell/app-root.tsx      dynamically imports the navigator (SQLite driver off the startup path)
       └─ shell/app-navigator.tsx
            └─ db/provider.tsx    DatabaseProvider: open → snapshot → migrate → ensure settings → pre-ready theme
                 ├─ theme/appearance-sync.tsx   applies the stored appearance live; hides splash on first ready read
                 └─ shell/themed-navigation.tsx   navigation theme from tokens + welcome gate (Stack.Protected)
                      ├─ app/welcome.tsx          first run (until welcome_completed_at is set)
                      └─ app/(tabs)/_layout.tsx   js-tabs: (home) · (items) · (settings)
```

- `src/app/_layout.tsx` deliberately touches no database driver, so evaluating it can never be the failure. `AppRoot`'s dynamic import of `app-navigator` is what keeps a missing/failing native driver catchable: failure lands on the Spanish Recovery screen (loading → error presentation), with retry.
- `DatabaseProvider` runs the whole data boot before rendering children: `openDatabaseClient()` (pragmas: foreign keys on, WAL on native), `snapshotBeforeMigrations` (best-effort online-backup snapshot, only when migrations are pending and some already applied; last 3 kept), `applyMigrations` (each pending migration in its own transaction), `ensureSettingsRow()` (singleton insert-or-ignore), then `Uniwind.setTheme(settings.appearance)` — so the first real screen already wears the stored theme. Any throw → `RecoveryState` with retry; retry re-runs the same sequence and never resets the file. Ready/error both hide the splash.
- `AppearanceSync` then keeps the theme in step with the live settings row (a `useLayoutEffect`, so a switch in Ajustes rarely flickers) and hides the splash once the first settings read succeeds.
- `ThemedNavigation` builds the React Navigation theme from live CSS tokens (it paints its own background over the app's, so token values are pushed into it and into the window via `expo-system-ui`), and gates: `welcomeCompleted` (live read of the settings row) decides whether `(tabs)` or `welcome` is reachable, via `Stack.Protected`. Completing welcome swaps the shell in instantly.

## Layers and dependency direction

Dependencies point inward; nothing reaches "up" the stack.

```
app routes ──► components ──► db/hooks ──► db/queries ──► db/schema
     │              ▲             (reactive reads)
     ├────► domain ─┴──► db/queries (sync read-asserts) ──► schema
     │         │
     │         └────► db/database (Database type only)
     └────► shell / theme / navigation / copy
```

| Layer             | Lives in                | Rule                                                                                                                                                              |
| ----------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes            | `src/app/**`            | Thin Expo Router files; compose components, own no queries or rules.                                                                                              |
| Shell             | `src/shell/`            | Root load + navigator gate; the only place the dynamic import happens.                                                                                            |
| UI                | `src/components/`       | Panel UI + `Screen*` scaffolds, state screens, per-feature error→copy mappers. No SQL.                                                                            |
| Domain            | `src/domain/<feature>/` | Pure operations + rules + typed errors. No React, no Expo UI. First arg is always the database; `now` is injectable.                                              |
| Reads             | `src/db/queries/`       | Focused synchronous readers (`readItems`, `readSettings`) + query builders for hooks. Domain imports these for read-asserts inside its transactions.              |
| Reactive hooks    | `src/db/hooks/`         | `useLiveQuery` wrappers (`useItems`, `useItem`, `useSettings`, `useWelcomeStatus`) returning `{ data, status, retry }`. Screens subscribe here, never to a store. |
| Persistence       | `src/db/`               | Client/pragmas, schema modules, hand-written migrations, provider, context. `database.ts` holds types only, so importing it drags in no native driver.            |
| Copy              | `src/copy/es-mx.ts`     | Every user-facing string; error maps are `satisfies Record<Code \| 'unexpected', string>`.                                                                        |
| Theme             | `src/theme/`            | `tokens.css` (single colour source), appearance sync, navigation theme, contract tests.                                                                           |
| Navigation tables | `src/navigation/`       | Declarative tab/route tables consumed by layouts.                                                                                                                 |
| Scripts           | `scripts/`              | Build-time CLIs (`db/generate-ddl.ts`, `release/version.ts`, `release/changelog-section.ts`, `seed/build.ts`); typechecked and tested like app code.              |
| Plugins           | `plugins/`              | Expo config plugins (Android release signing). Native trees are prebuild output — never edit them.                                                                |

## Data invariants (don't "simplify" these away)

- One SQLite file is the source of truth (ADR-0001). Domain writes are synchronous and atomic (transaction per operation); screens are non-optimistic — the write commits, then reactive reads update the UI.
- Migrations are hand-written, append-only, and recorded in `__app_migrations` (ADR-0002). The drift test fails if schema modules and statements disagree.
- Settings is a singleton row; welcome completion is one-way and gates the shell.
- Recovery never resets: boot failures show `RecoveryState` (retry + copyable diagnostics from `src/diagnostics.ts`); a retry re-runs open → snapshot → migrate.
- Identifiers are application-generated (`createIdentifier`, kind-prefixed, timestamp-first), never rowids.
- Visible copy is Spanish and centralized; code, identifiers and docs are English.

## Example slice map (the template's entity)

| Piece   | Items (example)                                                                       | Settings / Welcome (example)                                                 |
| ------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Schema  | `db/schema/item.ts`                                                                   | `db/schema/settings.ts`                                                      |
| Domain  | `domain/items/` (`create-item`, `update-item`, `delete-item`, `item-rules`, `errors`) | `domain/settings/update-appearance.ts`, `domain/welcome/complete-welcome.ts` |
| Queries | `db/queries/item.ts`                                                                  | `db/queries/settings.ts`                                                     |
| Hooks   | `db/hooks/use-items.ts`                                                               | `db/hooks/use-settings.ts`, `use-welcome-status.ts`                          |
| Screens | `app/(tabs)/(items)/` (list, `[id]`, `new`, `edit/[id]`)                              | `app/(tabs)/(settings)/index.tsx`, `app/welcome.tsx`                         |
| Copy    | `copy.items`                                                                          | `copy.settings`, `copy.welcome`                                              |

A new entity is this table, filled in. See README's add-entity recipe.
