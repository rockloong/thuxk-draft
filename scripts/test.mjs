import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';

await build({ entryPoints: ['tests/core.test.ts'], outfile: '.test-build/core.test.mjs', bundle: true, platform: 'node', format: 'esm', packages: 'external', sourcemap: 'inline' });
const result = spawnSync(process.execPath, ['--test', '.test-build/core.test.mjs'], { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
