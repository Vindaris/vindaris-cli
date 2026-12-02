import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyGraph, normalizeInput, mergeBatch } from '../src/model.js';
import { check } from '../src/check.js';
import { exportLink } from '../src/export.js';
import { demoInput } from '../src/demo.js';

const build = (input) => { const g = emptyGraph(); const { batch, problems } = normalizeInput(input); const r = mergeBatch(g, batch); return { g, problems: [...problems, ...r.problems] }; };

test('demo raises each of the four rules', () => {
  const { g, problems } = build(demoInput());
  assert.deepEqual(problems, []);
  const rules = new Set(check(g).findings.map((f) => f.rule));
  for (const r of ['goal-without-work', 'work-without-goal', 'kpi-untracked', 'kpi-behind-pace', 'owner-overload']) assert.ok(rules.has(r), r);
});

test('low-confidence links do not count until confirmed', () => {
  const base = { goals: [{ id: 'g', title: 'G', owner: 'A' }], kpis: [{ id: 'k', title: 'K', currentValue: 1, parent: 'g' }],
    tasks: [{ id: 'T-1', title: 'x', status: 'In Progress', updatedAt: '2026-12-01' }] };
  let { g } = build({ ...base, links: [{ from: 'T-1', to: 'g', confidence: 0.5 }] });
  let r = check(g, { asOf: '2026-12-02' });
  assert.equal(r.coverage, 0);
  assert.equal(r.lowConfidenceLinks.length, 1);
  ({ g } = build({ ...base, links: [{ from: 'T-1', to: 'g', confidence: 0.9 }] }));
  r = check(g, { asOf: '2026-12-02' });
  assert.equal(r.coverage, 1);
});

test('upward-only links and unknown ids are reported, not stored', () => {
  const { g, problems } = build({ goals: [{ id: 'g', title: 'G' }], tasks: [{ id: 'T', title: 't', status: 'To Do' }],
    links: [{ from: 'g', to: 'T' }, { from: 'T', to: 'nope' }] });
  assert.equal(g.edges.length, 0);
  assert.equal(problems.length, 2);
});

test('owner names become people; same id updates', () => {
  const { g } = build({ goals: [{ id: 'g', title: 'G', owner: 'Lena Fischer' }] });
  assert.equal(g.nodes.find((n) => n.id === 'g').ownerId, 'per_lena_fischer');
  const { batch } = normalizeInput({ goals: [{ id: 'g', title: 'G2' }] });
  mergeBatch(g, batch);
  assert.equal(g.nodes.filter((n) => n.type === 'GOAL').length, 1);
  assert.equal(g.nodes.find((n) => n.id === 'g').title, 'G2');
});

test('export link decodes the way the app does', () => {
  const { g } = build({ goals: [{ id: 'g', title: 'Wachstum in Österreich' }], kpis: [{ id: 'k', title: 'Kliniken', parent: 'g' }] });
  const { url } = exportLink(g);
  const param = new URL(url).searchParams.get('preview');
  // Mirror of decodePreviewChips in syncra_v2 src/app/alignment/page.tsx
  const b64 = param.replace(/-/g, '+').replace(/_/g, '/');
  const json = decodeURIComponent(escape(atob(b64)));
  assert.deepEqual(JSON.parse(json), [{ type: 'goal', title: 'Wachstum in Österreich' }, { type: 'kpi', title: 'Kliniken' }]);
});

test('export places items by confirmed links only, and writes a one-button page', async () => {
  const { exportHtml } = await import('../src/export.js');
  const { g } = build({ goals: [{ id: 'g1', title: 'Revenue' }, { id: 'g2', title: 'Signups' }],
    projects: [{ id: 'p1', title: 'Events' }],
    links: [{ from: 'p1', to: 'g1', confidence: 0.5 }] });
  const { url, chips } = exportLink(g);
  assert.deepEqual(chips.map((c) => c.title), ['Revenue', 'Signups', 'Events']);
  const html = exportHtml(url, chips, 'A & B <Co>');
  assert.match(html, /Open in Vindaris/);
  assert.ok(html.includes(url.replace(/&/g, '&amp;')));
  assert.match(html, /A &amp; B &lt;Co&gt;/);
});
