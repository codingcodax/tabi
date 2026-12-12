# Hand-written migrations

Migrations are SQL statement lists authored by hand in `src/db/migrations/index.ts` (`{ id, statements }`, one complete statement per entry), generated _from_ the Drizzle schema only as scratch: edit the schema modules, run `bun run db:generate` (`drizzle-kit` against `drizzle.scratch.config.ts`, gitignored output), then hand-port the statements into a new appended entry. A single runner executes the same list on `expo-sqlite` in the app and on `bun:sqlite` in tests, each migration in its own transaction and recorded in `__app_migrations`; a failure rolls back cleanly, which is what makes boot recovery possible without ever resetting data. The drift test (`bun run db:check`) fails when the statements and the schema modules disagree, so the hand port cannot silently wander. Entries are append-only — a shipped id and its statements never change, because installed devices have already run them.

## Considered options

- Drizzle-generated `.sql` files as Metro assets: rejected — they need a Metro loader to read on device, and the test runner would read a different artifact than the app runs.
- `drizzle-kit generate` output committed verbatim: rejected — the scratch generator knows nothing about append-only ordering or table-rebuild migrations (`disableForeignKeys`); a human ports statements, so a human owns the diff.
- Runtime `CREATE TABLE IF NOT EXISTS` sync (no migration history): rejected — it cannot evolve an existing table, cannot roll back, and erases the difference between "fresh install" and "upgrade", which the pre-migration snapshot depends on.
