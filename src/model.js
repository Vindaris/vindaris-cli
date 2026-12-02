// The Work Graph model as this package uses it: types, normalizing the JSON an
// agent writes, and validating it. Names follow github.com/Vindaris/work-graph-schema.

export const PLAN_TYPES = ['STRATEGY', 'GOAL', 'KPI', 'PROJECT', 'TASK'];
export const NODE_TYPES = [...PLAN_TYPES, 'PERSON', 'TEAM', 'MEETING'];
export const LINK_TYPES = ['CONTRIBUTES_TO', 'ALIGNED_TO', 'BLOCKED_BY', 'MEMBER_OF', 'LEADS', 'REPORTS_TO'];

// Height in the plan. A CONTRIBUTES_TO link points from lower to higher.
export const RANK = { TASK: 1, PROJECT: 2, KPI: 3, GOAL: 4, STRATEGY: 5 };

// Shorthand collections an agent may write instead of a flat `nodes` list.
const COLLECTIONS = {
  strategies: 'STRATEGY', strategy: 'STRATEGY',
  goals: 'GOAL', okrs: 'GOAL', objectives: 'GOAL',
  kpis: 'KPI', keyResults: 'KPI', key_results: 'KPI', metrics: 'KPI',
  projects: 'PROJECT', initiatives: 'PROJECT', epics: 'PROJECT',
  tasks: 'TASK', issues: 'TASK', work: 'TASK',
  people: 'PERSON', persons: 'PERSON',
  teams: 'TEAM',
  meetings: 'MEETING',
};

export function slug(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'x';
}

export function emptyGraph() {
  return { version: 1, meta: { sources: [] }, nodes: [], edges: [] };
}

/**
 * Turn whatever shape the agent wrote into { nodes, edges, meta } in schema form.
 * Returns { batch, problems } where problems are strings to show the agent.
 */
export function normalizeInput(input) {
  const problems = [];
  const nodes = [];
  const edges = [];
  const meta = { sources: [] };
  const people = new Map(); // name slug -> person node, for owner/assignee given by name

  const personRef = (val) => {
    if (val == null || val === '') return null;
    const s = String(val).trim();
    if (/^per_/.test(s)) return s;
    const id = 'per_' + slug(s);
    if (!people.has(id)) people.set(id, { id, type: 'PERSON', name: s });
    return id;
  };

  if (input == null || typeof input !== 'object') {
    return { batch: { nodes, edges, meta }, problems: ['Input is not a JSON object or array.'] };
  }
  if (Array.isArray(input)) input = { nodes: input };

  const rawNodes = [];
  for (const n of input.nodes || []) rawNodes.push([n, null]);
  for (const [key, type] of Object.entries(COLLECTIONS)) {
    if (Array.isArray(input[key])) for (const n of input[key]) rawNodes.push([n, type]);
  }

  for (const [raw, impliedType] of rawNodes) {
    if (!raw || typeof raw !== 'object') { problems.push('Skipped a node that is not an object.'); continue; }
    const n = { ...raw };
    n.type = String(n.type || impliedType || '').toUpperCase();
    if (n.type === 'OBJECTIVE' || n.type === 'OKR') n.type = 'GOAL';
    if (n.type === 'KEY_RESULT' || n.type === 'METRIC') n.type = 'KPI';
    if (n.type === 'ISSUE' || n.type === 'TICKET') n.type = 'TASK';
    if (n.type === 'EPIC' || n.type === 'INITIATIVE') n.type = 'PROJECT';
    if (!NODE_TYPES.includes(n.type)) { problems.push(`Skipped node ${JSON.stringify(raw.id || raw.title || raw.name)}: unknown type "${raw.type || impliedType}".`); continue; }
    if (n.type === 'PERSON' || n.type === 'TEAM') {
      n.name = n.name || n.title;
      if (!n.name) { problems.push(`Skipped a ${n.type} without a name.`); continue; }
      n.id = n.id || (n.type === 'PERSON' ? 'per_' : 'team_') + slug(n.name);
      delete n.title;
    } else {
      n.title = n.title || n.name || n.key;
      if (!n.title) { problems.push(`Skipped a ${n.type} without a title.`); continue; }
      n.id = String(n.id || n.key || `${n.type.toLowerCase()}_${slug(n.title)}`);
      delete n.name;
    }
    // Owner and assignee may be given by name.
    if (n.owner !== undefined && n.ownerId === undefined) n.ownerId = personRef(n.owner);
    if (n.assignee !== undefined && n.assigneeId === undefined) n.assigneeId = personRef(n.assignee);
    delete n.owner; delete n.assignee;
    if (n.ownerId && !/^per_/.test(n.ownerId)) n.ownerId = personRef(n.ownerId);
    if (n.assigneeId && !/^per_/.test(n.assigneeId)) n.assigneeId = personRef(n.assigneeId);
    if (n.type === 'TASK' && !n.status) n.status = n.completedAt ? 'Done' : 'Unknown';
    if (typeof n.container === 'string') n.container = { key: n.container, name: n.container };
    for (const k of ['startValue', 'currentValue', 'targetValue', 'progress']) {
      if (typeof n[k] === 'string' && n[k].trim() !== '' && !isNaN(Number(n[k].replace(/[, %€$]/g, '')))) n[k] = Number(n[k].replace(/[, %€$]/g, ''));
    }
    // Inline parent links: { parent: "goal_1" } or { goal: "goal_1" } or { contributesTo: [...] }.
    const parents = [].concat(n.parent ?? [], n.parents ?? [], n.goal ?? [], n.contributesTo ?? []);
    for (const p of parents) {
      if (p && typeof p === 'object') edges.push({ type: 'CONTRIBUTES_TO', from: n.id, to: p.id, confidence: p.confidence, origin: p.origin });
      else if (p) edges.push({ type: 'CONTRIBUTES_TO', from: n.id, to: String(p), confidence: n.linkConfidence, origin: n.linkOrigin });
    }
    delete n.parent; delete n.parents; delete n.goal; delete n.contributesTo; delete n.linkConfidence; delete n.linkOrigin;
    nodes.push(n);
  }
  for (const p of people.values()) nodes.push(p);

  for (const raw of [...(input.edges || []), ...(input.links || [])]) {
    if (!raw || typeof raw !== 'object') { problems.push('Skipped a link that is not an object.'); continue; }
    edges.push({ ...raw });
  }

  if (input.meta && typeof input.meta === 'object') {
    if (Array.isArray(input.meta.sources)) meta.sources.push(...input.meta.sources);
    if (input.meta.company) meta.company = String(input.meta.company);
    if (input.meta.period) meta.period = input.meta.period;
  }
  if (Array.isArray(input.sources)) meta.sources.push(...input.sources);
  if (input.company) meta.company = String(input.company);

  return { batch: { nodes, edges, meta }, problems };
}

/** Resolve link shorthand ({from, to}) against the known nodes into schema edges. */
export function resolveEdges(rawEdges, nodeIndex) {
  const edges = [];
  const problems = [];
  for (const e of rawEdges) {
    const srcId = e.source?.id ?? e.from ?? e.source;
    const tgtId = e.target?.id ?? e.to ?? e.target;
    const src = nodeIndex.get(String(srcId));
    const tgt = nodeIndex.get(String(tgtId));
    if (!src || !tgt) {
      problems.push(`Link ${srcId} -> ${tgtId}: ${!src ? `"${srcId}"` : `"${tgtId}"`} is not in the graph yet. Add the node, then add the link again.`);
      continue;
    }
    let type = String(e.type || '').toUpperCase();
    if (!type) {
      if (src.type === 'PERSON' && tgt.type === 'TEAM') type = 'MEMBER_OF';
      else if (src.type === 'PERSON' && tgt.type === 'PERSON') type = 'REPORTS_TO';
      else type = 'CONTRIBUTES_TO';
    }
    if (!LINK_TYPES.includes(type)) { problems.push(`Link ${srcId} -> ${tgtId}: unknown link type "${e.type}".`); continue; }
    if (type === 'CONTRIBUTES_TO' && RANK[src.type] && RANK[tgt.type] && RANK[src.type] > RANK[tgt.type]) {
      problems.push(`Link ${srcId} -> ${tgtId}: CONTRIBUTES_TO points upward (task to project to KPI to goal to strategy). Swap from and to.`);
      continue;
    }
    let confidence = e.confidence == null ? null : Number(e.confidence);
    if (confidence != null && (isNaN(confidence) || confidence < 0 || confidence > 1)) {
      problems.push(`Link ${srcId} -> ${tgtId}: confidence must be between 0 and 1. Kept the link without one.`);
      confidence = null;
    }
    const origin = e.origin ? String(e.origin).toUpperCase() : (confidence == null ? 'HUMAN' : 'AUTO');
    const edge = { type, source: { type: src.type, id: src.id }, target: { type: tgt.type, id: tgt.id }, origin };
    if (origin === 'AUTO') edge.confidence = confidence ?? 0.5;
    if (e.reason) edge.reason = String(e.reason).slice(0, 300);
    if (e.weight != null) edge.weight = Number(e.weight);
    edges.push(edge);
  }
  return { edges, problems };
}

export const edgeKey = (e) => `${e.type}|${e.source.id}|${e.target.id}`;

/** Merge a normalized batch into the stored graph. Later values win per id. */
export function mergeBatch(graph, batch) {
  const problems = [];
  const index = new Map(graph.nodes.map((n) => [n.id, n]));
  let added = 0, updated = 0;
  for (const n of batch.nodes) {
    const prev = index.get(n.id);
    if (prev && prev.type !== n.type) {
      problems.push(`Node "${n.id}" exists as ${prev.type}; skipped the ${n.type} with the same id. Use a different id.`);
      continue;
    }
    if (prev) { Object.assign(prev, n); updated++; } else { const copy = { ...n }; graph.nodes.push(copy); index.set(n.id, copy); added++; }
  }
  const { edges, problems: edgeProblems } = resolveEdges(batch.edges, index);
  problems.push(...edgeProblems);
  const known = new Map(graph.edges.map((e) => [edgeKey(e), e]));
  let linksAdded = 0;
  for (const e of edges) {
    const k = edgeKey(e);
    if (known.has(k)) Object.assign(known.get(k), e);
    else { graph.edges.push(e); known.set(k, e); linksAdded++; }
  }
  for (const s of batch.meta.sources) {
    if (!graph.meta.sources.some((x) => JSON.stringify(x) === JSON.stringify(s))) graph.meta.sources.push(s);
  }
  if (batch.meta.company) graph.meta.company = batch.meta.company;
  if (batch.meta.period) graph.meta.period = batch.meta.period;
  return { added, updated, linksAdded, problems };
}
