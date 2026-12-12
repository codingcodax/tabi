# Offline SQLite is the source of truth

Tabi is built for one person, one device, and no network: every feature works in airplane mode, a lookup never waits, and there is no account to sign into. We therefore keep exactly one SQLite database (`app.db`, opened through `expo-sqlite` + Drizzle in `src/db/client.ts`), migrated and read locally on the synchronous path. Domain operations, queries and reactive hooks all read and write that file; there is no server, no sync engine and no query cache on the data path. Boot is open → snapshot → migrate → ensure settings → apply stored theme, and a failure there surfaces the Recovery screen (retry, never reset). The cost of this choice is real — no multi-device continuity, no sharing, no web client — and it is also the product: data that cannot be blocked by a network, a bill, or a shutdown service. Anything that needs the network contradicts this ADR and must say so explicitly when proposed.

## Considered options

- Remote database with local caching (e.g. Supabase): rejected — auth, sync conflicts and a cache miss all stand between the user and their own data, for a single-device app.
- Store everything in React state / AsyncStorage: rejected — no transactions, no migrations with rollback, no drift test; the first schema change becomes a data-loss bug.
- Local-first sync engine (CRDTs, PowerSync-style): rejected — correct tool for multi-device later, pure cost now; it can be adopted when a fork actually needs two devices, as its own ADR.
