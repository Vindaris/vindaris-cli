#!/usr/bin/env node
// npx my-strategy-wrapped [year] [options]: the Strategy Wrapped entry to the
// vindaris package. With no command (or only a year) it runs `vindaris wrapped`;
// any other vindaris command passes through (add, status, scan, guide, ...).
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
function vindarisBin() {
  try { return createRequire(import.meta.url).resolve('vindaris/bin/vindaris.js'); } catch { /* not installed */ }
  const local = join(here, '..', '..', '..', 'bin', 'vindaris.js'); // inside the vindaris-cli repo
  if (existsSync(local)) return local;
  console.error('my-strategy-wrapped: the vindaris package is missing. Run: npx vindaris wrapped');
  process.exit(1);
}

const COMMANDS = new Set(['guide', 'init', 'scan', 'add', 'status', 'check', 'export', 'demo', 'schema', 'reset', 'wrapped', 'help', '--help', '-h', 'version', '--version', '-v']);
let args = process.argv.slice(2);
const year = process.env.MY_STRATEGY_WRAPPED_YEAR || (/^\d{4}$/.test(args[0] || '') ? args.shift() : null);
const self = `npx ${process.env.MY_STRATEGY_WRAPPED_NAME || 'my-strategy-wrapped'}${year && !process.env.MY_STRATEGY_WRAPPED_YEAR ? ` ${year}` : ''}`;

if (!args.length || !COMMANDS.has(args[0])) args = ['wrapped', ...args];
if (args[0] === 'wrapped' && year && !args.includes('--year')) args.push('--year', year);

const env = { ...process.env, VINDARIS_WRAPPED_CMD: self, VINDARIS_PROG: `npx ${process.env.MY_STRATEGY_WRAPPED_NAME || 'my-strategy-wrapped'}` };
const res = spawnSync(process.execPath, [vindarisBin(), ...args], { stdio: 'inherit', env });
process.exit(res.status ?? 1);
