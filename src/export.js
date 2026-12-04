// Build the handoff link into the Vindaris app. It uses the app's existing
// no-account preview: /alignment?preview=<base64url(JSON chips)>, the same
// contract the vindaris.com goal checker and homepage chat use. The app keeps
// up to 50 chips of type goal, kpi, project or task, titles only, in order:
// each goal is followed by the KPIs and projects under it.

import { RULES } from './check.js';

export const APP_URL = process.env.VINDARIS_APP_URL || 'https://app.vindaris.com';
const MAX_CHIPS = 50;

export function previewChips(graph) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const children = new Map();
  for (const e of graph.edges) {
    if (e.type !== 'CONTRIBUTES_TO' && e.type !== 'ALIGNED_TO') continue;
    // Same rule as the check: a guessed link does not place an item until a person confirms it.
    if (e.origin === 'AUTO' && typeof e.confidence === 'number' && e.confidence < RULES.lowConfidence) continue;
    (children.get(e.target.id) || children.set(e.target.id, []).get(e.target.id)).push(e.source.id);
  }
  const chips = [];
  const used = new Set();
  const push = (n) => {
    if (!n || used.has(n.id) || chips.length >= MAX_CHIPS) return;
    used.add(n.id);
    chips.push({ type: n.type.toLowerCase(), title: String(n.title).slice(0, 200) });
  };
  const goals = graph.nodes.filter((n) => n.type === 'GOAL' && !n.ignored);
  for (const g of goals) {
    push(g);
    const kids = (children.get(g.id) || []).map((id) => byId.get(id)).filter(Boolean);
    for (const k of kids.filter((n) => n.type === 'KPI')) {
      push(k);
      for (const p of (children.get(k.id) || []).map((id) => byId.get(id)).filter((n) => n?.type === 'PROJECT')) push(p);
    }
    for (const p of kids.filter((n) => n.type === 'PROJECT')) push(p);
  }
  // Room left: KPIs and projects not yet placed under a goal.
  for (const n of graph.nodes) if ((n.type === 'KPI' || n.type === 'PROJECT') && !n.ignored) push(n);
  return chips;
}

/**
 * `src` names the surface for the app's signup attribution (strategy-check or
 * strategy-wrapped). `period` ({ start, end } ISO dates) becomes the plan's
 * dates on signup. `signup` opens the signup card on arrival: use it only where
 * the person already clicked a button that says "Sign up".
 */
export function exportLink(graph, { src = 'strategy-check', period, signup = false } = {}) {
  const chips = previewChips(graph);
  const encoded = Buffer.from(JSON.stringify(chips), 'utf8').toString('base64url');
  let url = `${APP_URL}/alignment?preview=${encoded}&src=${src}`;
  if (period) url += `&period=${period.start}_${period.end}`;
  if (signup) url += '&signup=1';
  url += `&utm_source=vindaris-cli&utm_medium=ai-agent&utm_campaign=${src}`;
  return { url, chips };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** A one-button page, so the person opens the exact link without anyone retyping it. */
export function exportHtml(url, chips, company) {
  const list = chips.map((c) => `<li><span>${esc(c.type.toUpperCase())}</span> ${esc(c.title)}</li>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open your plan in Vindaris</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #FAF8F5; color: #003153; margin: 0; }
  main { max-width: 560px; margin: 64px auto; padding: 32px; background: #fff; border-radius: 14px; box-shadow: 0 2px 12px rgba(0,49,83,.08); }
  h1 { font-size: 26px; margin: 0 0 8px; }
  p { color: #3A6080; line-height: 1.6; }
  a.btn { display: block; text-align: center; margin: 24px 0; padding: 16px; border-radius: 10px; background: #FF8C00; color: #fff; font-weight: 600; text-decoration: none; font-size: 16px; }
  ul { padding-left: 0; list-style: none; color: #3A6080; font-size: 14px; }
  li { padding: 4px 0; border-bottom: 1px solid #F0F2F5; }
  li span { display: inline-block; min-width: 72px; font-size: 11px; color: #7A9CB8; }
</style>
</head>
<body>
<main>
  <h1>Open your plan in Vindaris</h1>
  <p>${company ? esc(company) + ': ' : ''}${chips.length} items from your strategy check, on the Vindaris strategy map. No account is needed to look.</p>
  <a class="btn" href="${esc(url)}">Open in Vindaris</a>
  <p>Opening the map sends only these titles to Vindaris:</p>
  <ul>
${list}
  </ul>
</main>
</body>
</html>
`;
}
