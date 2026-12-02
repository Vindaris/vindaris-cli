import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'vindaris.js');
const run = (args, cwd) => execFileSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8' });

test('scan skips a temp working folder but scans a folder named explicitly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vnd-'));
  writeFileSync(join(dir, 'okrs-2027.md'), '# Goals');
  assert.match(run(['scan'], dir), /temp folder, so it was not scanned/);
  assert.match(run(['scan', dir], dir), /okrs-2027\.md/);
});

test('guide in a temp folder tells the agent to move', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vnd-'));
  assert.match(run(['guide'], dir), /this is a temp folder/);
});

test('check output asks the agent to offer export', () => {
  assert.match(run(['demo'], tmpdir()), /offering `vindaris export`/);
});
