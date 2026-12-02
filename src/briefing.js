// Render a check result as a short Markdown briefing.

const pct = (x) => `${Math.round(x * 100)}%`;

function sourceLine(sources) {
  if (!sources.length) return null;
  const parts = sources.map((s) => {
    if (typeof s === 'string') return s;
    const name = s.name || s.tool || 'source';
    return s.what ? `${name} (${s.what})` : name;
  });
  return `Sources read: ${parts.join(', ')}.`;
}

export function renderBriefing(r, { openFile } = {}) {
  const out = [];
  out.push(`# Strategy check${r.company ? `: ${r.company}` : ''}`);
  out.push('');
  const c = r.counts;
  const head = [`As of ${r.asOf}.`];
  const src = sourceLine(r.sources);
  if (src) head.push(src);
  out.push(head.join(' '));
  out.push('');
  out.push(`The plan has ${c.goals} goal${c.goals === 1 ? '' : 's'}, ${c.kpis} KPI${c.kpis === 1 ? '' : 's'}, ${c.projects} project${c.projects === 1 ? '' : 's'} and ${c.tasks} task${c.tasks === 1 ? '' : 's'} (${c.currentTasks} current).` +
    (r.coverage != null ? ` ${pct(r.coverage)} of current work traces to a goal.` : ''));
  out.push('');

  if (!c.goals) {
    out.push('No goals found yet, so there is nothing to check work against. Add the goals first (see `vindaris guide`, step 5).');
    return out.join('\n');
  }

  out.push('## Findings');
  out.push('');
  if (!r.findings.length) out.push('No findings. Every goal has current work, a number and an owner, and the work traces to the goals.');
  r.findings.forEach((f, i) => {
    const ev = f.evidence?.length ? ` Evidence: ${f.evidence.join(', ')}.` : '';
    out.push(`${i + 1}. [${f.severity}] ${f.text}${ev}`);
  });
  out.push('');

  if (r.lowConfidenceLinks.length) {
    out.push('## Links to confirm');
    out.push('');
    out.push('These links are guesses and do not count in the findings until the person confirms them.');
    out.push('');
    for (const l of r.lowConfidenceLinks.slice(0, 10)) {
      out.push(`- "${l.from.title}" -> "${l.to.title}" (confidence ${l.confidence})${l.reason ? `: ${l.reason}` : ''}`);
    }
    if (r.lowConfidenceLinks.length > 10) out.push(`- and ${r.lowConfidenceLinks.length - 10} more`);
    out.push('');
  }

  out.push('## Next');
  out.push('');
  out.push('- Ask about any finding: which tasks, who owns them, what to cut.');
  if (openFile) {
    out.push(`- See the plan on the Vindaris strategy map: open ${openFile} and click the button. Nothing is sent until you click; then only the titles of the goals, KPIs and projects go to Vindaris.`);
    out.push('');
    out.push(`(For the agent: end your report by giving the person ${openFile}, with one sentence on what it opens. Hand over the file itself; do not retype the link. See \`vindaris guide\`, step 6.)`);
  } else {
    out.push('- Keep this plan live and checked every day against your tools: `vindaris check` on your own plan writes a page that opens it in Vindaris.');
  }
  return out.join('\n');
}
