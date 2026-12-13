# Tabi

Offline-first Expo starter: a single-device Android app with no account, no server and no sync. All data lives in one SQLite database on the device (Expo SQLite + Drizzle), Spanish UI (Mexican Spanish in `src/copy/es-mx.ts`), and every feature works with the radio off. Tabi is a template: fork it, rename it, replace the example Items slice with your product.

## Read before your first edit

- **[GLOSSARY.md](GLOSSARY.md)** — the template's words: App, Domain, Migration, Drift test, Recovery screen, Settings, Bundled seed, Signing, Tab.
- **[docs/adr/](docs/adr/)** — three expensive-to-reverse decisions: offline SQLite is the source of truth, migrations are hand-written and append-only, releases ship from GitHub Actions (EAS is dev builds only). When a change contradicts one, say so in the change.
- **[CODING_STANDARDS.md](CODING_STANDARDS.md)** — the rules the gate cannot check: modules, domain contracts, components, styling, copy, tests.
- **[docs/release.md](docs/release.md)** — signing, keystore, versioning and the GitHub Actions release pipeline. Do not duplicate it elsewhere; link to it.
- **[docs/architecture.md](docs/architecture.md)** and **[docs/development.md](docs/development.md)** — boot chain, layer rules, and the dev-channel signing decision.

## Commands

`bun run verify` is the gate: Biome/Ultracite, `tsc --noEmit` (app and tests), then `bun test`. CI runs it on every push and PR (`.github/workflows/verify.yml`). A change is finished when the gate passes and you have run the screen it touches.

| Command                        | What it does                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| `bun run verify`               | Full gate: `verify:fast` + `bun test`                                                     |
| `bun run verify:fast`          | `check` + `typecheck` only                                                                |
| `bun test`                     | Full suite (`bun:test`, real SQLite)                                                      |
| `bun run typecheck`            | `tsc --noEmit` for app and test configs                                                   |
| `bun run check`                | Biome via Ultracite (`bun run fix` to apply)                                              |
| `bun run db:generate`          | Scratch-generate DDL from the Drizzle schema for hand-porting into migrations             |
| `bun run db:check`             | The drift test: hand-written migrations vs Drizzle schema                                 |
| `bun run dev`                  | Expo dev server (`dev:android` / `dev:ios` variants exist)                                |
| `bun run release:bump patch`   | Bump `app.json` + `package.json` + CHANGELOG stub (minor/major too)                       |
| `bun run release:check v0.1.0` | Tag/version/versionCode/changelog agreement check                                         |
| `bun run release:notes 0.1.0`  | Print one CHANGELOG.md section to stdout (release notes; see `docs/release.md`)           |
| `bun run seed:build`           | Optional bundled-seed module: build its example fixture DB (see `optional/bundled-seed/`) |

Every command above must exist in `package.json`; if you rename one, update this table in the same commit.

## Layout

- `src/app` — Expo Router routes (js-tabs shell + `welcome`), thin files that compose components.
- `src/shell` — `AppRoot` (dynamic navigator load) and `ThemedNavigation` (theme + welcome gate).
- `src/db` — SQLite open/pragmas, hand-written migrations, schema modules, queries, reactive hooks, `DatabaseProvider`.
- `src/domain` — pure business operations and rules (`items/`, `settings/`, `welcome/`). No React, no Expo UI. Takes the database as its first argument.
- `src/components` — shared UI: Panel UI wrappers, `Screen*` scaffolds, state screens (loading/error/recovery/empty).
- `src/copy` — `es-mx.ts`, the single source of every user-facing string.
- `src/theme` — `tokens.css` (single colour source), appearance sync, navigation theme, contract tests.
- `src/navigation` — declarative route/tab tables.
- `scripts` — build-time CLIs: `db/generate-ddl.ts`, `release/version.ts`, `release/changelog-section.ts`, `seed/build.ts`; typechecked and tested like app code.
- `plugins` — Expo config plugins (Android release signing).
- `optional/bundled-seed` — opt-in module, outside the core path and the app tsconfig (see its README).

A screen orchestrates: it owns state and layout, then calls `src/domain` or a hook. A query or a rule written in a screen is in the wrong layer. See [docs/architecture.md](docs/architecture.md).

## Data rules

- **Offline invariant.** One SQLite file (`app.db`, see `src/db/client-name.ts` DATABASE_NAME) is the source of truth. No accounts, no server, no fetch on the data path. If a feature needs the network, it contradicts ADR-0001 — say so explicitly.
- **Hand migrations are append-only.** Edit schema modules, run `bun run db:generate`, hand-port statements into `src/db/migrations/index.ts` as a new entry. Never edit a shipped migration id or its statements. `bun run db:check` fails on schema/migration drift.
- **Recovery never resets.** A boot/open failure shows the Spanish Recovery screen with retry + copyable diagnostics. Retry re-runs open → snapshot → migrate; nothing ever deletes or resets the database file to "fix" it.
- **Domain writes only.** Screens never write tables directly; they call `src/domain` operations (synchronous, first arg `database`, `now` injectable). Reads go through `src/db/queries/` + reactive hooks in `src/db/hooks/`.
- A pre-migration snapshot is taken before an upgrade applies migrations (best effort, last 3 kept in the document directory). It never blocks the upgrade.

## Working agreements

- UI copy is Spanish (es-MX) and lives only in `src/copy/es-mx.ts`; code, identifiers, JSDoc, tests, docs and commit messages are English.
- Commits are Conventional Commits: `type(scope): lowercase summary`.
- Branch with the `codingcodax/` prefix: `codingcodax/<issue>-slug`.
- Keystores, `keystore.properties` and signing secrets are never committed, copied into the repo, or printed. See docs/release.md.
- No barrel files: import the module directly (`@/db/queries/item`, never `@/db`).
- kebab-case every file and directory; route files keep Expo Router's names (`index.tsx`, `_layout.tsx`, `[id].tsx`).

## TypeScript, React Native and Expo rules

- Strict TypeScript; never `any` (use `unknown` and narrow). Object shapes are `type` (Biome's `useConsistentTypeDefinitions` enforces it); discriminated unions model state and outcomes.
- JSDoc above every exported function and component: one or two lines naming the contract or the reason, not the markup.
- Named exports for shared code; `export default` belongs to route files and the dynamically-loaded navigator module.
- Function components; never define components inside a component's render (hoist stable renderers, e.g. the tab bar renderer).
- Hooks only at the top level; derive state instead of synchronising it with effects; memoise only when profiling says so.
- Expo Router navigation stays declarative: route tables in `src/navigation/`, guards via `Stack.Protected`, no imperative navigation soup in components.
- Formatting, quotes, indentation and lint rules are Biome/Ultracite's job (`biome.jsonc`): the gate decides. Do not restate literal style lists here or in reviews — run `bun run fix`.

## Agent skills

Skills are **not vendored** in this repo: there is no `.agents/skills/` tree and no `skills-lock.json`. Install only what you need, per developer, with the Skills CLI (verified: `bunx skills --help`, `npx skills --help`):

```sh
bunx skills add mattpocock/skills   # or: npx skills add mattpocock/skills
bunx skills find <query>            # search the ecosystem
bunx skills update                  # update installed skills
```

Curated candidates for a Tabi fork (verify availability with `bunx skills find <name>` before relying on a name):

| Source              | Candidates                                                                                                                            | Why                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mattpocock/skills` | `tdd`, `diagnosing-bugs`, `domain-modeling`, `grill-with-docs`, `improve-codebase-architecture`, `prototype`, `to-spec`, `to-tickets` | Core engineering loop this repo's docs are shaped for (issue tracker, triage labels, domain docs below).                                                             |
| `expo/skills`       | `expo-router`, `expo-native-ui`                                                                                                       | Declarative routing patterns and native-feeling RN screens for Expo Router/js-tabs.                                                                                  |
| Panel UI docs       | (read, don't install wholesale)                                                                                                       | Tabi already depends on `panelui-native`; at most borrow its SKILL.md/setup/theming guidance. Never vendor a whole component library's skill set into this template. |

> **LICENSE WARNING:** before vendoring any skill into a public repo, verify the upstream license of that skill and its source repository. A skill's licence may not permit redistribution. When in doubt, link to the source instead of copying it.

### Issue tracker

Issues and specs live as GitHub issues in `codingcodax/tabi`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical labels, default names (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` plus `docs/adr/`, mapped in `docs/architecture.md`. See `docs/agents/domain.md`.
