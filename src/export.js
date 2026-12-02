// Build the handoff link into the Vindaris app. It uses the app's existing
// no-account preview: /alignment?preview=<base64url(JSON chips)>, the same
// contract the vindaris.com goal checker and homepage chat use. The app keeps
// up to 50 chips of type goal, kpi, project or task, titles only, in order:
// each goal is followed by the KPIs and projects under it.

export const APP_URL = process.env.VINDARIS_APP_URL || 'https://app.vindaris.com';
const MAX_CHIPS = 50;

export function previewChips(graph) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const children = new Map();
  for (const e of graph.edges) {
    if (e.type !== 'CONTRIBUTES_TO' && e.type !== 'ALIGNED_TO') continue;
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

export function exportLink(graph) {
  const chips = previewChips(graph);
  const encoded = Buffer.from(JSON.stringify(chips), 'utf8').toString('base64url');
  const url = `${APP_URL}/alignment?preview=${encoded}&utm_source=vindaris-cli&utm_medium=ai-agent&utm_campaign=strategy-check`;
  return { url, chips };
}
