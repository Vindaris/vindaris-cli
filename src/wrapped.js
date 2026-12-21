// Strategy Wrapped: four shareable cards from the same graph and check.
// Each card is a 1080x1350 SVG (LinkedIn's 4:5 portrait). The page that holds
// them turns each card into a PNG in the browser, so the package needs no
// image library. Goal titles, board names and the company name stay off the
// cards unless the person asks for them (--named): the cards are made to be
// posted in public.

import { isCurrent, isDone, lastActivity, buildIndex, reach } from './check.js';

const DAY = 86400000;
const W = 1080;
const H = 1350;
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif`;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const pctNum = (x) => Math.round(x * 100);

function sourceNames(sources) {
  const names = [];
  for (const s of sources || []) {
    const n = typeof s === 'string' ? s : s.name || s.tool;
    if (n && !names.includes(n)) names.push(n);
  }
  return names;
}

const joinAnd = (list) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/** Strategy types, checked in order; the first that fits is the card. */
export const TYPES = [
  { id: 'visionary', name: 'The Visionary', text: 'Big goals, and most of them still wait for their first piece of work.',
    fits: (s) => s.goalsWithoutWork >= Math.max(1, s.counts.goals / 2) },
  { id: 'side-quests', name: 'The Side-Quest Collector', text: 'Plenty got done. A good share of it went somewhere the plan never asked for.',
    fits: (s) => s.coverage != null && s.coverage < 0.7 },
  { id: 'one-person-army', name: 'The One-Person Army', text: 'One person holds most of the goals. Everything moves when they do.',
    fits: (s) => s.ownerOverload },
  { id: 'gut-feeler', name: 'The Gut Feeler', text: 'Clear goals, few numbers. Progress gets felt more than measured.',
    fits: (s) => s.counts.goals > 0 && s.goalsWithoutNumber >= s.counts.goals / 2 },
  { id: 'late-sprinter', name: 'The Late Sprinter', text: 'The numbers trail the calendar. The home stretch has to run faster.',
    fits: (s) => s.behindPace > 0 },
  { id: 'sharpshooter', name: 'The Sharpshooter', text: 'Almost every task aims at a goal. Very little effort goes astray.',
    fits: (s) => s.coverage != null && s.coverage >= 0.85 && s.risks.high === 0 },
  { id: 'steady-builder', name: 'The Steady Builder', text: 'Work and goals mostly line up, with a few loose ends to tie.',
    fits: () => true },
];

/** The numbers the cards show, from the graph and its check result. */
export function wrappedStats(graph, r, { year } = {}) {
  const now = Date.parse(r.asOf);
  const { byId, down } = buildIndex(graph);
  const goals = graph.nodes.filter((n) => n.type === 'GOAL' && !n.ignored);
  const current = graph.nodes.filter((n) => n.type === 'TASK' && isCurrent(n, now));

  // Busiest goal: the most current tasks below it.
  let top = null;
  let quietest = null;
  let goalsWithoutWork = 0;
  for (const g of goals) {
    const all = [...reach(g.id, down)].map((id) => byId.get(id));
    if (!all.some((n) => n?.type === 'TASK' || n?.type === 'PROJECT')) goalsWithoutWork++;
    const below = all.filter((n) => n?.type === 'TASK');
    const cur = below.filter((x) => isCurrent(x, now));
    if (cur.length && (!top || cur.length > top.tasks)) top = { title: g.title, tasks: cur.length, done: cur.filter(isDone).length };
    const lasts = below.map(lastActivity).filter((x) => x != null);
    if (lasts.length) {
      const days = Math.floor((now - Math.max(...lasts)) / DAY);
      if (!quietest || days > quietest.days) quietest = { title: g.title, days };
    }
  }

  const unlinkedFinding = r.findings.find((f) => f.rule === 'work-without-goal');
  const linked = r.coverage == null ? 0 : Math.round(r.coverage * current.length);
  const risks = { high: 0, medium: 0, low: 0 };
  for (const f of r.findings) risks[f.severity]++;

  const s = {
    year: /^\d{4}$/.test(String(year || '')) ? String(year) : r.asOf.slice(0, 4),
    asOf: r.asOf,
    company: r.company,
    sources: sourceNames(r.sources),
    counts: r.counts,
    coverage: r.coverage,
    linked,
    unlinked: current.length - linked,
    topBoard: unlinkedFinding?.groups?.[0]?.label || null,
    doneTasks: current.filter(isDone).length,
    topGoal: top,
    topGoalShare: top && linked ? top.tasks / linked : null,
    quietGoal: quietest && quietest.days >= 30 ? quietest : null,
    goalsWithoutWork,
    goalsWithoutNumber: r.findings.filter((f) => f.rule === 'kpi-untracked' && f.subject?.type === 'GOAL').length,
    behindPace: r.findings.filter((f) => f.rule === 'kpi-behind-pace').length,
    ownerOverload: r.findings.some((f) => f.rule === 'owner-overload' && f.subject?.type === 'PERSON'),
    risks,
  };
  s.type = TYPES.find((t) => t.fits(s));
  return s;
}

// ---- SVG helpers -----------------------------------------------------------

/** Split text into lines that fit maxWidth at this font size (bold sans estimate). */
export function wrap(text, size, maxWidth, factor = 0.52) {
  const perLine = Math.max(4, Math.floor(maxWidth / (size * factor)));
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > perLine && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function text(str, { x = 80, y, size, weight = 700, fill = '#FFFFFF', anchor = 'start', spacing = 0, opacity = 1, family = FONT }) {
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${spacing ? ` letter-spacing="${spacing}"` : ''}${opacity < 1 ? ` opacity="${opacity}"` : ''}>${esc(str)}</text>`;
}

/** A wrapped paragraph; returns { svg, bottom } so the next block can follow it. */
function para(str, { y, size, lineHeight = 1.18, maxWidth = W - 160, maxLines = 4, ...rest }) {
  let lines = wrap(str, size, maxWidth, rest.weight && rest.weight < 600 ? 0.48 : 0.52);
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '...'; }
  const svg = lines.map((l, i) => text(l, { y: y + i * size * lineHeight, size, ...rest })).join('\n');
  return { svg, bottom: y + (lines.length - 1) * size * lineHeight };
}

/** Font size so a big figure fits the card width. */
const bigSize = (str, max = 300) => Math.min(max, Math.floor((W - 160) / (String(str).length * 0.62)));

function frame(i, s, { from, to, angle = 135, shapes, body, ink = '#FFFFFF', demo }) {
  const id = `g${i}`;
  const rad = (angle * Math.PI) / 180;
  const x2 = (0.5 + Math.cos(rad) / 2).toFixed(3);
  const y2 = (0.5 + Math.sin(rad) / 2).toFixed(3);
  const x1 = (1 - x2).toFixed(3);
  const y1 = (1 - y2).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#${id})"/>
${shapes}
${text(`MY STRATEGY WRAPPED ${s.year}`, { y: 120, size: 32, weight: 800, fill: ink, spacing: 5 })}
${text(`${i}/4`, { x: W - 80, y: 120, size: 32, weight: 700, fill: ink, anchor: 'end', opacity: 0.7 })}
${demo ? text('DEMO, FICTIONAL COMPANY', { y: 170, size: 24, weight: 700, fill: ink, spacing: 3, opacity: 0.75 }) : ''}
${body}
${text('vindaris', { y: H - 80, size: 46, weight: 800, fill: ink, spacing: -1 })}
${text('npx my-strategy-wrapped', { x: W - 80, y: H - 84, size: 28, weight: 600, fill: ink, anchor: 'end', opacity: 0.8, family: 'Menlo, Consolas, monospace' })}
</svg>`;
}

// ---- The four cards ------------------------------------------------------------

function cardVolume(s, o) {
  const c = s.counts;
  const hasTasks = c.currentTasks > 0;
  const big = String(hasTasks ? c.currentTasks : c.goals);
  const size = bigSize(big, 340);
  const label = o.named && s.company ? `At ${s.company}, this year we analyzed` : 'This year we analyzed';
  const lp = para(label, { y: 330, size: 50, weight: 600, maxLines: 2 });
  let body = lp.svg;
  const top = lp.bottom + 70;
  body += text(big, { y: top + size * 0.78, size, weight: 900, spacing: -8 });
  let y = top + size * 0.78 + 90;
  body += text(hasTasks ? 'pieces of work' : (c.goals === 1 ? 'goal on the plan' : 'goals on the plan'), { y, size: 72, weight: 800 });
  const sub = hasTasks
    ? `and checked each one against ${plural(c.goals, 'goal')} and ${plural(c.kpis, 'KPI')}.`
    : `with ${plural(c.kpis, 'KPI')} to show progress.`;
  const p = para(sub, { y: y + 90, size: 44, weight: 500, maxLines: 3, maxWidth: 760 });
  body += p.svg;
  if (s.sources.length) body += para(`Work activity from ${joinAnd(s.sources.slice(0, 4))}`, { y: p.bottom + 110, size: 34, weight: 600, opacity: 0.85, maxLines: 2 }).svg;
  const shapes = `<circle cx="${W + 60}" cy="700" r="230" fill="#003153" opacity="0.9"/>
<circle cx="${W + 60}" cy="700" r="300" fill="none" stroke="#FFF3E0" stroke-width="22" opacity="0.45"/>
<rect x="-120" y="190" width="300" height="300" rx="60" transform="rotate(18 30 340)" fill="#FFFFFF" opacity="0.12"/>`;
  return frame(1, s, { from: '#FF8C00', to: '#E0245E', shapes, body, demo: o.demo });
}

function cardCoverage(s, o) {
  const shapes = `<circle cx="${W + 60}" cy="250" r="260" fill="#FF8C00"/>
<circle cx="-80" cy="${H - 120}" r="240" fill="#FF8C00" opacity="0.35"/>
<rect x="640" y="${H - 420}" width="520" height="140" rx="70" fill="#E0245E" opacity="0.8" transform="rotate(-14 900 ${H - 350})"/>`;
  let body;
  if (s.coverage == null) {
    const big = String(s.counts.kpis);
    const size = bigSize(big, 340);
    body = text('Numbers on the plan', { y: 330, size: 50, weight: 600 });
    body += text(big, { y: 400 + size * 0.78, size, weight: 900, fill: '#FF8C00', spacing: -8 });
    body += para(s.counts.kpis === 1 ? 'KPI to show progress' : 'KPIs to show progress', { y: 400 + size * 0.78 + 90, size: 72, weight: 800, maxLines: 2 }).svg;
    body += para('No work tool was connected, so the work itself is still unchecked.', { y: 1000, size: 40, weight: 500, maxLines: 3, opacity: 0.85 }).svg;
  } else {
    const big = `${pctNum(s.coverage)}%`;
    const size = bigSize(big, 330);
    body = text('Of all current work', { y: 330, size: 50, weight: 600 });
    body += text(big, { y: 400 + size * 0.78, size, weight: 900, fill: '#FF8C00', spacing: -8 });
    let y = 400 + size * 0.78 + 95;
    const p = para('moved a goal forward', { y, size: 72, weight: 800, maxLines: 2 });
    body += p.svg;
    y = p.bottom + 100;
    const sub = s.unlinked
      ? `${plural(s.unlinked, 'task')} served no goal at all.${o.named && s.topBoard ? ` Most of them sat in ${s.topBoard}.` : ''}`
      : 'Every current task traced to a goal.';
    body += para(sub, { y, size: 44, weight: 500, maxLines: 3, maxWidth: 760 }).svg;
  }
  return frame(2, s, { from: '#003153', to: '#001A2E', angle: 90, shapes, body, demo: o.demo });
}

function cardTopGoal(s, o) {
  const shapes = `<circle cx="${W - 120}" cy="${H - 330}" r="210" fill="#C6F4FF" opacity="0.22"/>
<circle cx="${W - 120}" cy="${H - 330}" r="120" fill="#FF8C00"/>
<path d="M -40 760 Q 260 620 560 760 T 1160 760" fill="none" stroke="#FFFFFF" stroke-width="18" opacity="0.18"/>`;
  let body = text('Your goal of the year', { y: 330, size: 50, weight: 600 });
  const t = s.topGoal;
  let y;
  if (!t) {
    body += text('Still open', { y: 520, size: 140, weight: 900, spacing: -4 });
    body += para('No task traced to a goal yet. Link the work, and one goal will take the lead.', { y: 660, size: 44, weight: 500, maxLines: 3 }).svg;
    return frame(3, s, { from: '#5B2EFF', to: '#00A6C8', shapes, body, demo: o.demo });
  }
  if (o.named) {
    const p = para(`"${t.title}"`, { y: 470, size: 84, weight: 900, maxLines: 4, lineHeight: 1.08, spacing: -1 });
    body += p.svg;
    y = p.bottom + 110;
  } else if (s.topGoalShare != null) {
    const big = `${pctNum(s.topGoalShare)}%`;
    const size = bigSize(big, 300);
    body += text(big, { y: 400 + size * 0.78, size, weight: 900, spacing: -8 });
    const p = para('of linked work went to one goal', { y: 400 + size * 0.78 + 90, size: 56, weight: 800, maxLines: 2 });
    body += p.svg;
    y = p.bottom + 100;
  }
  const p = para(`${plural(t.tasks, 'task')} behind it, ${t.done} of them done.`, { y, size: 44, weight: 500, maxLines: 2, maxWidth: 820 });
  body += p.svg;
  if (s.quietGoal && s.quietGoal.title !== t.title) {
    body += para(`Another goal waited ${s.quietGoal.days} days for its next task.`, { y: p.bottom + 70, size: 44, weight: 500, maxLines: 2, maxWidth: 820, opacity: 0.85 }).svg;
  }
  return frame(3, s, { from: '#5B2EFF', to: '#00A6C8', shapes, body, demo: o.demo });
}

function cardType(s, o) {
  const shapes = `<circle cx="${W - 40}" cy="300" r="200" fill="#E0245E"/>
<circle cx="${W - 250}" cy="430" r="110" fill="#FF8C00"/>
<rect x="-80" y="${H - 380}" width="420" height="120" rx="60" fill="#FFFFFF" opacity="0.1" transform="rotate(10 130 ${H - 320})"/>`;
  let body = text('Our strategy type', { y: 330, size: 50, weight: 600 });
  const name = para(s.type.name, { y: 700, size: 104, weight: 900, maxLines: 3, lineHeight: 1.04, spacing: -2, maxWidth: W - 160 });
  body += name.svg;
  const d = para(s.type.text, { y: name.bottom + 100, size: 44, weight: 500, maxLines: 3, opacity: 0.92 });
  body += d.svg;
  const pills = [`${plural(s.risks.high, 'high risk')}`, `${plural(s.risks.medium, 'medium risk')}`];
  let x = 80;
  const py = d.bottom + 80;
  for (const label of pills) {
    const w = Math.round(label.length * 34 * 0.56 + 64);
    body += `<rect x="${x}" y="${py}" width="${w}" height="68" rx="34" fill="none" stroke="#FFFFFF" stroke-width="3" opacity="0.8"/>`;
    body += text(label, { x: x + w / 2, y: py + 46, size: 34, weight: 700, anchor: 'middle' });
    x += w + 24;
  }
  return frame(4, s, { from: '#1A1033', to: '#3A0F3A', angle: 120, shapes, body, demo: o.demo });
}

/** The four card SVGs, in posting order. */
export function wrappedCards(s, { named = false, demo = false } = {}) {
  const o = { named, demo };
  return [cardVolume(s, o), cardCoverage(s, o), cardTopGoal(s, o), cardType(s, o)];
}

/** A short post to go with the cards. The person edits it before posting. */
export function wrappedCaption(s) {
  const lines = [`My Strategy Wrapped ${s.year}.`, ''];
  if (s.coverage != null) lines.push(`${pctNum(s.coverage)}% of our current work moved a goal forward, across ${plural(s.counts.currentTasks, 'task')} and ${plural(s.counts.goals, 'goal')}.`);
  else lines.push(`${plural(s.counts.goals, 'goal')} and ${plural(s.counts.kpis, 'KPI')} on the plan.`);
  lines.push(`Our strategy type: ${s.type.name}. ${s.type.text}`);
  lines.push('');
  lines.push('Made in Claude with npx my-strategy-wrapped, a strategy check by Vindaris that analyzes the work activity in the tools we already use. What would yours say?');
  return lines.join('\n');
}

/** The page: the four cards, a PNG download for each, and the caption. */
export function wrappedHtml(cards, caption, { demo = false, signup = null } = {}) {
  const figs = cards.map((svg, i) => `<figure>
${svg.replace('<svg ', `<svg id="card${i + 1}" `)}
<button data-card="${i + 1}">Download card ${i + 1}</button>
</figure>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Strategy Wrapped</title>
<style>
  body { font-family: ${FONT}; background: #0E0A1A; color: #F4F1FA; margin: 0; padding: 40px 24px 80px; }
  header, section { max-width: 1180px; margin: 0 auto; }
  h1 { font-size: 34px; margin: 0 0 8px; }
  p { color: #C9C3D9; line-height: 1.6; max-width: 720px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 24px; margin: 32px auto; max-width: 1180px; }
  figure { margin: 0; }
  figure svg { width: 100%; height: auto; display: block; border-radius: 16px; box-shadow: 0 10px 40px rgba(0,0,0,.45); }
  button { margin-top: 12px; width: 100%; padding: 12px; border: 0; border-radius: 10px; background: #FF8C00; color: #1A1033; font-weight: 700; font-size: 15px; cursor: pointer; }
  button.ghost { background: transparent; color: #F4F1FA; border: 2px solid #F4F1FA; width: auto; padding: 10px 18px; }
  .signup { margin-top: 48px; padding: 32px; border-radius: 16px; background: linear-gradient(135deg, #FF8C00, #E0245E); box-sizing: border-box; }
  .signup h2 { margin: 0 0 8px; font-size: 30px; color: #fff; }
  .signup p { color: #FFF3E6; }
  .signup p.small { font-size: 13px; margin: 0; }
  a.cta { display: inline-block; margin: 12px 0 16px; padding: 16px 28px; border-radius: 10px; background: #1A1033; color: #fff; font-weight: 700; font-size: 17px; text-decoration: none; }
  textarea { width: 100%; max-width: 720px; min-height: 150px; border-radius: 10px; border: 1px solid #3A3354; background: #1A1430; color: #F4F1FA; padding: 14px; font: 15px/1.5 ${FONT}; box-sizing: border-box; }
</style>
</head>
<body>
<header>
  <h1>Strategy Wrapped</h1>
  <p>Four cards for a LinkedIn post (1080 x 1350, the 4:5 portrait format). Download them as PNG and add all four to one post, in order.${demo ? ' These cards show a fictional demo company.' : ' Check every card before you post it: the cards go public.'}</p>
  <button class="ghost" id="all">Download all four</button>
</header>
<div class="cards">
${figs}
</div>
<section>
  <h2>Post text</h2>
  <p>A starting point. Make it yours.</p>
  <textarea id="caption">${esc(caption)}</textarea><br>
  <button class="ghost" id="copy">Copy text</button>
</section>
${signup ? `<section class="signup">
  <h2>Keep ${esc(signup.year)} on track</h2>
  <p>Sign up and this plan becomes your ${esc(signup.year)} workspace in Vindaris, with these goals already in it. Connect your tools, and Vindaris checks the plan every day and tells the goal owners when work drifts. Free for one person.</p>
  <a class="cta" href="${esc(signup.url)}">Sign up and start ${esc(signup.year)}</a>
  <p class="small">Clicking sends the titles of your goals, KPIs and projects (${signup.count} items) to Vindaris. Nothing else leaves your workspace.</p>
</section>` : ''}
<script>
  function save(n) {
    return new Promise(function (done) {
      var svg = document.getElementById('card' + n);
      var src = new XMLSerializer().serializeToString(svg);
      var url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml;charset=utf-8' }));
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = ${W}; c.height = ${H};
        c.getContext('2d').drawImage(img, 0, 0, ${W}, ${H});
        URL.revokeObjectURL(url);
        c.toBlob(function (blob) {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'strategy-wrapped-' + n + '.png';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(done, 400);
        }, 'image/png');
      };
      img.src = url;
    });
  }
  document.querySelectorAll('button[data-card]').forEach(function (b) {
    b.addEventListener('click', function () { save(Number(b.dataset.card)); });
  });
  document.getElementById('all').addEventListener('click', async function () { for (var n = 1; n <= 4; n++) await save(n); });
  document.getElementById('copy').addEventListener('click', function () {
    var t = document.getElementById('caption');
    (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).catch(function () { t.select(); document.execCommand('copy'); });
    this.textContent = 'Copied';
  });
</script>
</body>
</html>
`;
}
