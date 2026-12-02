import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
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

test('check writes open-in-vindaris.html and tells the agent to hand it over', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vnd-'));
  writeFileSync(join(dir, 'plan.json'), JSON.stringify({ goals: [{ id: 'g1', title: 'Reach 300 clinics' }] }));
  const env = { ...process.env, VINDARIS_GRAPH: join(dir, 'vindaris-graph.json') };
  const go = (args) => execFileSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: 'utf8', env });
  go(['add', join(dir, 'plan.json')]);
  const out = go(['check']);
  assert.match(out, /giving the person .*open-in-vindaris\.html/);
  assert.match(readFileSync(join(dir, 'open-in-vindaris.html'), 'utf8'), /Reach 300 clinics/);
  assert.match(JSON.parse(go(['check', '--json'])).openInVindaris, /open-in-vindaris\.html$/);
});

test('check with no goals writes no page', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vnd-'));
  const env = { ...process.env, VINDARIS_GRAPH: join(dir, 'vindaris-graph.json') };
  execFileSync(process.execPath, [BIN, 'check'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(existsSync(join(dir, 'open-in-vindaris.html')), false);
});
