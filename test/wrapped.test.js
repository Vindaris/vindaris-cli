import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyGraph, normalizeInput, mergeBatch } from '../src/model.js';
import { check } from '../src/check.js';
import { demoInput } from '../src/demo.js';
import { wrappedStats, wrappedCards, wrappedCaption, wrap } from '../src/wrapped.js';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'vindaris.js');
const build = (input) => { const g = emptyGraph(); mergeBatch(g, normalizeInput(input).batch); return g; };
const statsOf = (input, asOf) => { const g = build(input); return wrappedStats(g, check(g, { asOf })); };

test('demo makes four 1080x1350 cards and a Side-Quest Collector', () => {
  const s = statsOf(demoInput());
  assert.equal(s.type.id, 'side-quests');
  const cards = wrappedCards(s, { demo: true });
  assert.equal(cards.length, 4);
  for (const c of cards) {
    assert.match(c, /^<svg [^>]*width="1080" height="1350"/);
    assert.match(c, /DEMO, FICTIONAL COMPANY/);
  }
});

test('cards keep titles and the company off unless named', () => {
  const s = statsOf(demoInput());
  const plain = wrappedCards(s).join('');
  assert.doesNotMatch(plain, /Northwind|Make the app work|Multi-tenant/);
  const named = wrappedCards(s, { named: true }).join('');
  assert.match(named, /Northwind/);
  assert.match(named, /Make the app work/);
  assert.doesNotMatch(wrappedCaption(s), /Northwind|Lena|Make the app/);
});

test('named cards escape titles', () => {
  const s = statsOf({ company: 'A&B <Co>', goals: [{ id: 'g', title: 'Grow <fast> & "far"', owner: 'X' }],
    tasks: [{ id: 'T-1', title: 't', status: 'In Progress', updatedAt: '2026-12-01', parent: 'g' }] }, '2026-12-02');
  const svg = wrappedCards(s, { named: true }).join('');
  assert.match(svg, /A&amp;B &lt;Co&gt;/);
  assert.doesNotMatch(svg, /<fast>/);
});

test('linked, owned and measured work is a Sharpshooter', () => {
  const s = statsOf({ goals: [{ id: 'g', title: 'G', owner: 'A' }],
    kpis: [{ id: 'k', title: 'K', currentValue: 5, parent: 'g' }],
    tasks: [1, 2, 3].map((i) => ({ id: `T-${i}`, title: `t${i}`, status: 'In Progress', updatedAt: '2026-12-01', parent: 'k' })) }, '2026-12-02');
  assert.equal(s.coverage, 1);
  assert.equal(s.topGoal.tasks, 3);
  assert.equal(s.type.id, 'sharpshooter');
});

test('wrap keeps lines within the estimate', () => {
  const lines = wrap('of linked work went to one goal and then some more words', 56, 920);
  assert.ok(lines.length >= 2);
  for (const l of lines) assert.ok(l.length <= Math.floor(920 / (56 * 0.52)));
});

test('wrapped CLI: no goals means guidance and no file; goals mean a page', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vnd-'));
  const env = { ...process.env, VINDARIS_GRAPH: join(dir, 'vindaris-graph.json') };
  const go = (args) => execFileSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: 'utf8', env });
  assert.match(go(['wrapped']), /Step 1: take stock[\s\S]*run `vindaris wrapped` again/);
  assert.equal(existsSync(join(dir, 'strategy-wrapped.html')), false);
  writeFileSync(join(dir, 'plan.json'), JSON.stringify({ goals: [{ id: 'g1', title: 'Reach 300 clinics' }] }));
  go(['add', join(dir, 'plan.json')]);
  const out = go(['wrapped']);
  assert.match(out, /Strategy type:/);
  const html = readFileSync(join(dir, 'strategy-wrapped.html'), 'utf8');
  assert.equal((html.match(/<svg /g) || []).length, 4);
  assert.doesNotMatch(html, /Reach 300 clinics/);
  assert.equal(JSON.parse(go(['wrapped', '--json'])).file, join(dir, 'strategy-wrapped.html'));
});

test('npx my-strategy-wrapped 2026: guide first, then cards with the year, other commands pass through', () => {
  const ALIAS = join(dirname(BIN), '..', 'packages', 'my-strategy-wrapped', 'bin', 'my-strategy-wrapped.js');
  const ALIAS26 = join(dirname(BIN), '..', 'packages', 'my-strategy-wrapped-2026', 'bin', 'my-strategy-wrapped-2026.js');
  const dir = mkdtempSync(join(tmpdir(), 'vnd-'));
  const env = { ...process.env, VINDARIS_GRAPH: join(dir, 'vindaris-graph.json') };
  const go = (bin, args, input) => execFileSync(process.execPath, [bin, ...args], { cwd: dir, encoding: 'utf8', env, input });
  const first = go(ALIAS, ['2026']);
  assert.match(first, /Step 1: take stock/);
  assert.match(first, /npx my-strategy-wrapped add <file>.*run `npx my-strategy-wrapped 2026` again/);
  go(ALIAS, ['add', '-'], JSON.stringify({ goals: [{ id: 'g1', title: 'Reach 300 clinics' }] }));
  assert.match(go(ALIAS, ['2025']), /# My Strategy Wrapped 2025[\s\S]*`npx my-strategy-wrapped 2025 --named`/);
  assert.match(readFileSync(join(dir, 'strategy-wrapped.html'), 'utf8'), /MY STRATEGY WRAPPED 2025/);
  assert.match(go(ALIAS26, []), /# My Strategy Wrapped 2026[\s\S]*`npx my-strategy-wrapped-2026 --named`/);
  assert.match(go(ALIAS, ['status']), /1 goals/);
});

test('wrapped page asks for signup into next year; the demo does not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vnd-'));
  const env = { ...process.env, VINDARIS_GRAPH: join(dir, 'vindaris-graph.json') };
  const go = (args, input) => execFileSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: 'utf8', env, input });
  go(['add', '-'], JSON.stringify({ goals: [{ id: 'g1', title: 'Reach 300 clinics' }] }));
  const out = go(['wrapped', '--year', '2026']);
  assert.match(out, /keep this plan on track in 2027\?/);
  const html = readFileSync(join(dir, 'strategy-wrapped.html'), 'utf8');
  assert.match(html, /Sign up and start 2027/);
  assert.match(html, /src=strategy-wrapped&amp;period=2027-01-01_2027-12-31&amp;signup=1&amp;utm_source=vindaris-cli&amp;utm_medium=ai-agent&amp;utm_campaign=strategy-wrapped/);
  assert.equal(existsSync(join(dir, 'open-in-vindaris.html')), false);
  assert.match(JSON.parse(go(['wrapped', '--json'])).signupUrl, /signup=1/);
  const demo = mkdtempSync(join(tmpdir(), 'vnd-'));
  const demoOut = execFileSync(process.execPath, [BIN, 'wrapped', '--demo'], { cwd: demo, encoding: 'utf8' });
  assert.doesNotMatch(demoOut, /Sign up/);
  assert.doesNotMatch(readFileSync(join(demo, 'strategy-wrapped.html'), 'utf8'), /signup=1|Sign up and start/);
});

test('the check link carries its own source and no signup flag', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vnd-'));
  const env = { ...process.env, VINDARIS_GRAPH: join(dir, 'vindaris-graph.json') };
  execFileSync(process.execPath, [BIN, 'add', '-'], { cwd: dir, encoding: 'utf8', env, input: JSON.stringify({ goals: [{ id: 'g1', title: 'G' }] }) });
  const out = execFileSync(process.execPath, [BIN, 'export'], { cwd: dir, encoding: 'utf8', env });
  assert.match(out, /src=strategy-check&utm_source=vindaris-cli/);
  assert.doesNotMatch(out, /signup=1/);
});
