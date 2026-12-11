import { defineConfig } from 'drizzle-kit';

/**
 * Scratch-only config for deriving DDL from the schema. The generated SQL is
 * never shipped: statements are hand-ported into `src/db/migrations`.
 */
export default defineConfig({
	dialect: 'sqlite',
	out: './drizzle-scratch',
	schema: './src/db/schema',
});
