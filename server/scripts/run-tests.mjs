import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const testsRoot = resolve(serverRoot, 'tests');
const unitOnly = process.argv.includes('--unit');
const testFiles = readdirSync(testsRoot)
  .filter(name => name.endsWith('.test.ts') && (!unitOnly || name !== 'api-integration.test.ts'))
  .sort()
  .map(name => resolve(testsRoot, name));

if (testFiles.length === 0) {
  console.error('Nenhum arquivo de teste encontrado.');
  process.exit(1);
}

const tsxCli = fileURLToPath(import.meta.resolve('tsx/cli'));
const result = spawnSync(process.execPath, [tsxCli, '--test', ...testFiles], {
  cwd: serverRoot,
  env: { ...process.env, NODE_ENV: 'test' },
  stdio: 'inherit',
});

if (result.error) {
  console.error(`Não foi possível iniciar os testes: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
