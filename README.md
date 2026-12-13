# Tabi

An offline-first Expo starter for one person, one device, and one SQLite database — no account, no server, no sync. Fork it, rename it, ship your product on it.

Tabi gives you the boring 90% done right: a boot chain that snapshots before migrating and recovers instead of resetting, hand-written migrations with a drift test, domain operations with typed errors mapped to Spanish copy, Panel UI screens on semantic tokens, and signed Android releases from GitHub Actions. The example Items slice (list, detail, create, edit) is there to be replaced.

## Should you use Tabi?

| USE Tabi if…                                              | DON'T use Tabi if…                                   |
| --------------------------------------------------------- | ---------------------------------------------------- |
| Single-device app, data lives on the phone                | You need accounts, login, or auth of any kind        |
| Offline SQLite is enough (works in airplane mode)         | You need multi-device sync or a shared/cloud backend |
| No server, no subscriptions, no web client                | You take payments, or need a web/desktop build       |
| Android APK sideloading from GitHub Releases is fine      | You need Play Store / App Store distribution in v1   |
| One user per install; Spanish UI is a fine starting point | Multiple users share one install                     |

If your product is multi-user, synced, or web, Tabi's core decisions (see `docs/adr/`) work against you. Pick a different starting point.

## Quickstart

Prereqs: [mise](https://mise.jdx.dev) (pins bun 1.4.2 + node 22 in `mise.toml`), an Android device or emulator.

```sh
mise install
bun install
bun run dev            # Expo dev server
bun run dev:android    # dev server opened on the connected Android device
```

Getting a native build running (local debug, EAS development, or the GitHub dev build) is a signing decision with a data-loss warning attached — read [docs/development.md](docs/development.md) before installing anything. Releases are in [docs/release.md](docs/release.md).

## What's inside

Stack: Expo 58 + Expo Router (js-tabs) · React Native 0.88 · TypeScript strict · Drizzle ORM over `expo-sqlite` (`bun:sqlite` in tests) · Panel UI (`panelui-native`) + Tailwind v4 via Uniwind · Biome/Ultracite gate · GitHub Actions (verify, dev build, signed release).

Example slice to learn from — or delete:

- **Items**: `src/db/schema/item.ts` → migration `0001_create_item` → `src/db/queries/item.ts` → `src/domain/items/` → `src/db/hooks/use-items.ts` → `src/app/(tabs)/(items)/` screens → `copy.items` in `src/copy/es-mx.ts`.
- **Welcome**: first-run appearance choice gating the shell (`src/app/welcome.tsx`, `src/domain/welcome/`).
- **Settings**: singleton `app_settings` row, appearance persisted and applied before first paint (`src/domain/settings/`, `src/theme/appearance-sync.tsx`).

Plus: `src/components/` Panel UI wrappers and `Screen*` scaffolds, `src/theme/tokens.css` as the single colour source, `optional/bundled-seed/` (opt-in shipped-seed sync, outside the core path), and `docs/` (`adr/`, `architecture.md`, `development.md`, `verification.md`, `release.md`).

## Verify gate

```sh
bun run verify        # Biome + tsc (app & tests) + bun test — CI runs this on every push/PR
bun run verify:fast   # check + typecheck only
bun run db:check      # migration drift test only
```

Current status and the on-device checklist live in [docs/verification.md](docs/verification.md) — including what is still pending human/device testing. Nothing there is marked passed without evidence.

## Add an entity (recipe)

1. **Schema** — add a module in `src/db/schema/<entity>.ts` (table, inferred `Entity`/`NewEntity` types, any index helpers) and map it in `src/db/schema/index.ts`.
2. **Migration** — run `bun run db:generate` to scratch-generate DDL from the schema, then hand-port the statements into a new appended entry in `src/db/migrations/index.ts` (never edit a shipped one). `bun run db:check` must stay green.
3. **Queries** — add focused readers/builders in `src/db/queries/<entity>.ts` (`readItems`, `itemsQuery`). Screens and domain read-asserts share these; nothing else runs SQL.
4. **Domain** — add operations in `src/domain/<entity>/`: one module per operation (`create-item.ts`, …), `errors.ts` with a coded `Error` subclass, `*-rules.ts` for normalization/asserts. Database first argument, injectable `now`, atomic transaction per write; writes throw typed errors, lookups return values/unions.
5. **Hook** — add a reactive read in `src/db/hooks/use-<entity>.ts` (`useLiveQuery` → `{ data, status, retry }`). Screens subscribe; they never refresh by hand.
6. **Screens** — routes under `src/app/(tabs)/(<entity>)/` (or a stack if not a tab), composing `Screen*` scaffolds and Panel UI. New tab ⇒ entry in `src/navigation/tabs.ts` + copy labels.
7. **Copy** — every string in `src/copy/es-mx.ts` under `copy.<entity>`, error maps as `satisfies Record<Code | 'unexpected', string>`; wire the mapper in `src/components/<entity>-error-message.ts`.
8. **Tests** — colocated `bun:test` suites against real SQLite (`bun:sqlite`, `:memory:` or temp file): domain refusal/success paths, query/hook shapes where relevant, and the drift test still green. Then `bun run verify` and run the screen.

## Add a migration (brief)

Edit the schema module → `bun run db:generate` → hand-port statements into a new `{ id: '000N_...', statements: [...] }` entry appended to `src/db/migrations/index.ts` → `bun run db:check`. Table rebuilds that SQLite can't do in place set `disableForeignKeys: true` on that entry only. Never edit a shipped migration — devices have already applied it.

## Rename before first release

Checklist for turning Tabi into your product (do it before the first tag; several of these land in `app.json`/the database name and are painful later):

- [ ] Repo slug + `package.json` name (and the GitHub repo itself)
- [ ] `app.json`: `expo.name`, `expo.slug`, `expo.scheme`, `expo.android.package`
- [ ] `app.json` icons/splash: `icon`, `android.adaptiveIcon.*`, splash plugin image (+ `assets/` files)
- [ ] `src/db/client-name.ts` `DATABASE_NAME` (the on-device file name)
- [ ] Migration table name `__app_migrations` if you must (`src/db/migrate.ts` `MIGRATION_TABLE`) — only before any install exists
- [ ] `app_settings` table/columns in `src/db/schema/settings.ts` + migration `0000_initial` (only pre-release)
- [ ] Copy language: `src/copy/es-mx.ts` module + strings (rename the file/imports if you switch language; keep error-map exhaustiveness)
- [ ] `copy.app.name`, diagnostics strings, and `README`/`CHANGELOG` identity lines
- [ ] Every other "Tabi" in `src/copy/es-mx.ts` beyond `copy.app.name`: `copy.app.placeholder`, `copy.settings.appearance.description`, `copy.states.loading`, `copy.welcome.title` — plus the `names the app` expectation in `src/copy/es-mx.test.ts`
- [ ] Workflow identity literals in `.github/workflows/release.yml` + `dev-build.yml`: `tabi-v$VERSION.apk` (copy/upload/publish), `--title "Tabi $VERSION"`, release-notes/summary/`Released Tabi …` lines, `tabi-dev-apk` artifact name
- [ ] `docs/release.md` identity: `tabi-vX.Y.Z.apk` references, `-R codingcodax/tabi` in `gh secret set` commands (→ your `owner/repo`), keystore alias `tabi` + `CN=Tabi, …` (+ `ANDROID_KEY_ALIAS=tabi` example)
- [ ] `AGENTS.md` identity: issue tracker `codingcodax/tabi` + `codingcodax/` branch prefix
- [ ] Sweep clean: `grep -rni "tabi\|codingcodax" .github/workflows src/copy/es-mx.ts src/copy/es-mx.test.ts docs/release.md AGENTS.md` — no hits after rename except generic template prose you deliberately keep
- [ ] Release keystore + secrets per [docs/release.md](docs/release.md) (alias name shows up there and in workflows)

## Releases (summary)

Push a `vX.Y.Z` tag → GitHub Actions verifies, prebuilds, signs with the release keystore, asserts package/version/certificate, and publishes `tabi-vX.Y.Z.apk` to the Release. `bun run release:bump patch` + CHANGELOG section + tag is the whole ritual; never move a published tag. Full procedure, keystore ceremony and troubleshooting: [docs/release.md](docs/release.md). EAS is development builds only — see [docs/development.md](docs/development.md) for the signing-key trap.

## Agents / AI

Start at [AGENTS.md](AGENTS.md) (read-first pointers, gate commands, data rules, working agreements) and [CODING_STANDARDS.md](CODING_STANDARDS.md); vocabulary is [GLOSSARY.md](GLOSSARY.md), decisions in [docs/adr/](docs/adr/), agent skill conventions in [docs/agents/](docs/agents/). Skills are **not vendored** in this repo (no `.agents/skills/`, no `skills-lock.json`); AGENTS.md lists curated candidates, the verified install command (`bunx skills add …`), and a license warning — verify an upstream skill's licence before vendoring it anywhere public.

## Origin

Extracted from the author's apps [compass](https://github.com/codingcodax/compass) and [sayer](https://github.com/codingcodax/sayer) — same patterns (offline SQLite, hand migrations, Panel UI, Spanish copy, GitHub Actions releases), generalized into a template. Attribution notes in those repos' docs still point at their product code; this README is Tabi's own.

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 codingcodax.
