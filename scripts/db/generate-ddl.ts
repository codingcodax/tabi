import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Runs `drizzle-kit generate` against the scratch config and prints every
 * generated statement, so the DDL can be hand-ported into
 * `src/db/migrations/index.ts`. The scratch output itself is gitignored.
 */
const scratchDir = join(process.cwd(), 'drizzle-scratch');

const result = spawnSync(
	'bunx',
	['drizzle-kit', 'generate', '--config=drizzle.scratch.config.ts'],
	{ stdio: 'inherit' }
);

if (result.status !== 0) {
	process.exit(result.status ?? 1);
}

if (existsSync(scratchDir)) {
	for (const entry of readdirSync(scratchDir).sort()) {
		if (!entry.endsWith('.sql')) {
			continue;
		}
		console.log(`\n--- drizzle-scratch/${entry} ---`);
		console.log(readFileSync(join(scratchDir, entry), 'utf8'));
	}
}
