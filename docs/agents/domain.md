# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root: the template's words (App, Domain, Migration, Recovery screen, Settings, Tab). Product forks replace it with their own vocabulary.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in. Three ship with the template: offline SQLite source of truth, hand-written migrations, GitHub Actions releases with EAS dev builds.
- **`docs/architecture.md`**: how the code is layered and how a boot runs, end to end.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo:

```
/
├── GLOSSARY.md
├── AGENTS.md
├── CODING_STANDARDS.md
├── docs/
│   ├── adr/
│   │   ├── 0001-offline-sqlite-source-of-truth.md
│   │   ├── 0002-hand-written-migrations.md
│   │   └── 0003-gh-actions-releases-eas-dev-builds.md
│   ├── agents/
│   ├── architecture.md
│   ├── development.md
│   ├── release.md
│   └── verification.md
├── optional/
│   └── bundled-seed/
├── plugins/
├── scripts/
│   ├── db/
│   ├── release/
│   └── seed/
└── src/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0001 (offline SQLite source of truth), but worth reopening because…_
