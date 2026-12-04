// The public strategy check. Four simple rules over the Work Graph.
// The Vindaris app runs a fuller engine (signal grading, decay, matching);
// these rules use fixed, published values so anyone can see why a finding fired.

export const RULES = {
  quietDays: 30,          // a goal whose work has had no activity for this long is quiet
  recentDays: 90,         // done work older than this does not count as current work
  unlinkedHigh: 0.3,      // share of current work with no goal: high above this
  unlinkedMedium: 0.15,   // medium above this
  paceGap: 0.2,           // KPI behind pace when time used exceeds progress by this much
  ownerGoals: 3,          // a person owning this many goals or more is flagged
  lowConfidence: 0.6,     // AUTO links below this are listed for review
};

const DAY = 86400000;
const DONE = /\b(done|closed|complete|completed|resolved|shipped|released|merged|erledigt|fertig|abgeschlossen)\b/i;

const t = (s) => { const v = s ? Date.parse(s) : NaN; return isNaN(v) ? null : v; };
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const pct = (x) => `${Math.round(x * 100)}%`;

export function isDone(task) {
  return Boolean(task.completedAt) || DONE.test(task.status || '');
}

export function lastActivity(task) {
  const times = [t(task.updatedAt), t(task.completedAt), t(task.createdAt)].filter((x) => x != null);
  return times.length ? Math.max(...times) : null;
}

/** Tasks that count as current work on the as-of date. */
export function isCurrent(task, now) {
  if (task.ignored || task.lifecycle === 'CANCELLED' || /\b(cancel+ed|won'?t do|wontfix|obsolete)\b/i.test(task.status || '')) return false;
  if (!isDone(task)) return true;
  const last = lastActivity(task);
  return last == null || now - last <= RULES.recentDays * DAY;
}

export function buildIndex(graph) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const up = new Map();   // id -> [parent ids] over CONTRIBUTES_TO / ALIGNED_TO
  const down = new Map(); // id -> [child ids]
  for (const e of graph.edges) {
    if (e.type !== 'CONTRIBUTES_TO' && e.type !== 'ALIGNED_TO') continue;
    if (!byId.has(e.source.id) || !byId.has(e.target.id)) continue;
    // A guessed link below the confidence bar does not count until a person confirms it.
    if (e.origin === 'AUTO' && typeof e.confidence === 'number' && e.confidence < RULES.lowConfidence) continue;
    (up.get(e.source.id) || up.set(e.source.id, []).get(e.source.id)).push(e.target.id);
    (down.get(e.target.id) || down.set(e.target.id, []).get(e.target.id)).push(e.source.id);
  }
  return { byId, up, down };
}

export function reach(start, adj) {
  const seen = new Set();
  const stack = [start];
  while (stack.length) {
    const id = stack.pop();
    for (const next of adj.get(id) || []) if (!seen.has(next)) { seen.add(next); stack.push(next); }
  }
  return seen;
}

const ref = (n) => ({ type: n.type, id: n.id, title: n.title || n.name });
const keys = (tasks, max = 5) => tasks.slice(0, max).map((x) => x.id);

export function check(graph, { asOf } = {}) {
  const now = asOf ? Date.parse(asOf) : Date.now();
  const { byId, up, down } = buildIndex(graph);
  const of = (type) => graph.nodes.filter((n) => n.type === type && !n.ignored);
  const goals = of('GOAL');
  const kpis = of('KPI');
  const projects = of('PROJECT');
  const tasks = graph.nodes.filter((n) => n.type === 'TASK');
  const people = of('PERSON');
  const current = tasks.filter((x) => isCurrent(x, now));
  const name = (id) => byId.get(id)?.name || id;
  const findings = [];

  // Rule 1: goals with no work, or with work that has gone quiet.
  for (const g of goals) {
    const below = [...reach(g.id, down)].map((id) => byId.get(id));
    const gTasks = below.filter((n) => n.type === 'TASK');
    const gProjects = below.filter((n) => n.type === 'PROJECT');
    if (!gTasks.length && !gProjects.length) {
      findings.push({ rule: 'goal-without-work', severity: 'high', subject: ref(g),
        text: `No work leads to the goal "${g.title}". No project or task in the sources read traces to it.`, evidence: [] });
      continue;
    }
    if (!gTasks.length) {
      findings.push({ rule: 'goal-without-work', severity: 'medium', subject: ref(g),
        text: `The goal "${g.title}" has projects (${gProjects.map((p) => p.title).slice(0, 3).join('; ')}) but no tasks trace to them, so its progress cannot be checked against work activity.`, evidence: gProjects.map((p) => p.id).slice(0, 5) });
      continue;
    }
    const open = gTasks.filter((x) => isCurrent(x, now) && !isDone(x));
    const lasts = gTasks.map(lastActivity).filter((x) => x != null);
    const last = lasts.length ? Math.max(...lasts) : null;
    if (last != null && now - last > RULES.quietDays * DAY) {
      findings.push({ rule: 'goal-without-work', severity: 'high', subject: ref(g),
        text: `The goal "${g.title}" has had no work activity since ${day(last)} (${Math.round((now - last) / DAY)} days). ${gTasks.length} task${gTasks.length === 1 ? '' : 's'} trace to it, ${open.length} still open.`,
        evidence: keys(gTasks) });
    } else if (!open.length && gTasks.every(isDone) && !(g.progress >= 100)) {
      findings.push({ rule: 'goal-without-work', severity: 'medium', subject: ref(g),
        text: `Every task under the goal "${g.title}" is done, and nothing new is planned for it. Either the goal is reached or its next work is missing.`, evidence: keys(gTasks) });
    }
  }

  // Rule 2: current work that traces to no goal.
  const servesPlan = (task) => [...reach(task.id, up)].some((id) => ['GOAL', 'STRATEGY'].includes(byId.get(id)?.type));
  const unlinked = current.filter((x) => !servesPlan(x));
  const share = current.length ? unlinked.length / current.length : 0;
  if (unlinked.length && goals.length) {
    const groups = new Map();
    for (const x of unlinked) {
      const parentProject = (up.get(x.id) || []).map((id) => byId.get(id)).find((n) => n?.type === 'PROJECT');
      const label = parentProject?.title || x.container?.name || x.container?.key || 'no board or project';
      groups.set(label, [...(groups.get(label) || []), x]);
    }
    const top = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 3);
    const where = top.map(([label, list]) => `${label} (${list.length})`).join(', ');
    findings.push({ rule: 'work-without-goal', severity: share >= RULES.unlinkedHigh ? 'high' : share >= RULES.unlinkedMedium ? 'medium' : 'low',
      subject: null,
      text: `${pct(share)} of current work (${unlinked.length} of ${current.length} tasks) traces to no goal. Most of it sits in ${where}.`,
      evidence: keys(top.flatMap(([, list]) => list), 8), groups: top.map(([label, list]) => ({ label, count: list.length, ids: list.map((x) => x.id) })) });
  }

  // Rule 3: numbers. Goals with no KPI, KPIs with no current value, KPIs behind pace.
  for (const g of goals) {
    const hasKpi = [...reach(g.id, down)].some((id) => byId.get(id)?.type === 'KPI');
    if (!hasKpi) findings.push({ rule: 'kpi-untracked', severity: 'medium', subject: ref(g),
      text: `No number shows progress on the goal "${g.title}". It has no KPI or key result.`, evidence: [] });
  }
  for (const k of kpis) {
    if (typeof k.currentValue !== 'number') {
      findings.push({ rule: 'kpi-untracked', severity: 'medium', subject: ref(k),
        text: `The KPI "${k.title}" has no current value in any source read, so nobody can tell whether it is on pace.`, evidence: [] });
      continue;
    }
    const { startValue: s, currentValue: c, targetValue: tv } = k;
    const start = t(k.startDate) ?? t(graph.meta?.period?.start);
    const due = t(k.dueDate) ?? t(graph.meta?.period?.end);
    if (typeof s === 'number' && typeof tv === 'number' && tv !== s && start != null && due != null && due > start && now > start) {
      const timeUsed = Math.min(1, (now - start) / (due - start));
      const progress = (c - s) / (tv - s);
      if (timeUsed - progress > RULES.paceGap) {
        findings.push({ rule: 'kpi-behind-pace', severity: timeUsed >= 1 ? 'high' : 'medium', subject: ref(k),
          text: `The KPI "${k.title}" is ${pct(Math.max(0, progress))} of the way from ${s} to ${tv} with ${pct(timeUsed)} of the time gone (now ${c}, due ${day(due)}).`, evidence: [] });
      }
    }
  }

  // Rule 4: ownership. One person owning too many goals, and goals nobody owns.
  const owned = new Map();
  for (const g of goals) if (g.ownerId) owned.set(g.ownerId, [...(owned.get(g.ownerId) || []), g]);
  for (const [pid, list] of owned) {
    if (list.length >= RULES.ownerGoals || (goals.length >= 3 && list.length > goals.length / 2)) {
      findings.push({ rule: 'owner-overload', severity: 'medium', subject: { type: 'PERSON', id: pid, title: name(pid) },
        text: `${name(pid)} owns ${list.length} of ${goals.length} goals (${list.map((g) => g.title).join('; ')}). When this person is out, these goals stall together.`, evidence: list.map((g) => g.id) });
    }
  }
  const ownerless = goals.filter((g) => !g.ownerId);
  if (ownerless.length) findings.push({ rule: 'owner-overload', severity: 'low', subject: null,
    text: `${ownerless.length === 1 ? 'The goal' : `${ownerless.length} goals have no owner:`} ${ownerless.map((g) => `"${g.title}"`).join(', ')}${ownerless.length === 1 ? ' has no owner.' : '.'}`, evidence: ownerless.map((g) => g.id) });

  const order = { high: 0, medium: 1, low: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);

  const lowConfidenceLinks = graph.edges
    .filter((e) => e.origin === 'AUTO' && typeof e.confidence === 'number' && e.confidence < RULES.lowConfidence)
    .map((e) => ({ from: ref(byId.get(e.source.id) || e.source), to: ref(byId.get(e.target.id) || e.target), confidence: e.confidence, reason: e.reason }));

  const linked = current.length - unlinked.length;
  return {
    asOf: day(now),
    company: graph.meta?.company || null,
    sources: graph.meta?.sources || [],
    counts: { strategies: of('STRATEGY').length, goals: goals.length, kpis: kpis.length, projects: projects.length, tasks: tasks.length, currentTasks: current.length, people: people.length, links: graph.edges.length },
    coverage: current.length ? linked / current.length : null,
    findings,
    lowConfidenceLinks,
    rules: RULES,
  };
}
