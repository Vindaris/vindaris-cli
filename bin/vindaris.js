#!/usr/bin/env node
// vindaris: a strategy check that an AI agent runs in its own workspace.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve, sep, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { emptyGraph, normalizeInput, mergeBatch } from '../src/model.js';
import { check } from '../src/check.js';
import { renderBriefing } from '../src/briefing.js';
import { exportLink, exportHtml } from '../src/export.js';
import { demoInput } from '../src/demo.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const GRAPH = resolve(process.env.VINDARIS_GRAPH || 'vindaris-graph.json');

const [cmd = 'guide', ...args] = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };

function load() {
  if (!existsSync(GRAPH)) return emptyGraph();
  return JSON.parse(readFileSync(GRAPH, 'utf8'));
}
const save = (g) => writeFileSync(GRAPH, JSON.stringify(g, null, 2) + '\n');

function readInput(file) {
  const text = file === '-' || !file ? readFileSync(0, 'utf8') : readFileSync(file, 'utf8');
  try { return JSON.parse(text); } catch (e) { fail(`${file || 'stdin'} is not valid JSON: ${e.message}`); }
}

function fail(msg) { console.error(`vindaris: ${msg}`); process.exit(1); }

function add(graph, input, label) {
  const { batch, problems } = normalizeInput(input);
  const res = mergeBatch(graph, batch);
  const all = [...problems, ...res.problems];
  console.log(`Added ${label}: ${res.added} new item${res.added === 1 ? '' : 's'}, ${res.updated} updated, ${res.linksAdded} new link${res.linksAdded === 1 ? '' : 's'}.`);
  if (all.length) { console.log(`Skipped ${all.length}:`); for (const p of all) console.log(`- ${p}`); }
  return all.length;
}

// Temp folders hold caches and other programs' files, never the person's documents.
const TEMP_ROOTS = [...new Set([tmpdir(), process.env.TMPDIR, '/tmp', '/private/tmp', '/var/folders', '/private/var/folders', '/var/tmp']
  .filter(Boolean).map((p) => resolve(p)))];
const isTemp = (p) => { const r = resolve(p); return TEMP_ROOTS.some((t) => r === t || r.startsWith(t + sep)); };
const SKIP_DIRS = new Set(['node_modules', 'Library', 'dist', 'build', 'vendor', 'coverage', '__pycache__', 'venv']);

function scan(dir, depth = 0, out = [], inTemp = isTemp(dir)) {
  if (depth > 3 || out.length >= 200) return out;
  let entries = [];
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    if (name.startsWith('.') || SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    if (!inTemp && isTemp(p)) continue;
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) scan(p, depth + 1, out, inTemp);
    else if (/\.(md|markdown|txt|csv|tsv|xlsx|json)$/i.test(name) && name !== 'vindaris-graph.json' && name !== 'package.json' && name !== 'package-lock.json') out.push({ path: p, size: st.size });
  }
  return out;
}

const HELP = `vindaris ${VERSION}: strategy check for AI agents

  vindaris guide            How to run the check (read this first). Default command.
  vindaris scan [dir]       List local files that may hold goals or work.
  vindaris add <file|->     Add goals, KPIs, projects, tasks and links from JSON.
  vindaris status           What the graph holds so far.
  vindaris check [--json]   Run the check and print the briefing.
  vindaris export           Link that opens the plan in Vindaris.
  vindaris demo             Run the check on a fictional company.
  vindaris schema           Where the Work Graph schema files are.
  vindaris reset            Start over with an empty graph.

Data stays in ${relative(process.cwd(), GRAPH) || GRAPH}. More: https://vindaris.com/ai-agents`;

switch (cmd) {
  case 'guide':
  case 'init': {
    console.log(readFileSync(join(ROOT, 'src', 'guide.md'), 'utf8'));
    if (isTemp(process.cwd()) && !process.env.VINDARIS_GRAPH) {
      console.log(`Note: this is a temp folder (${process.cwd()}). cd to the person's project or documents folder before you go on (see "Before you start").`);
    } else if (!existsSync(GRAPH)) { save(emptyGraph()); console.log(`(Created an empty ${relative(process.cwd(), GRAPH)}.)`); }
    break;
  }
  case 'scan': {
    const dir = resolve(args[0] || '.');
    const extra = ['/mnt/user-data/uploads', '/mnt/data', '/mnt/project'].filter((p) => p !== dir && existsSync(p));
    const dirs = [...(isTemp(dir) && !args[0] ? [] : [dir]), ...extra];
    if (isTemp(dir) && !args[0]) {
      console.log(`${dir} is a temp folder, so it was not scanned. Run vindaris from the person's project or documents folder, or name it: vindaris scan <folder>`);
    }
    const files = dirs.flatMap((d) => scan(d));
    if (!files.length) { console.log('No .md, .txt, .csv, .xlsx or .json files found here or in the usual upload folders.'); break; }
    const hint = /okr|goal|objective|strateg|plan|priorit|roadmap|kpi|key.?result|target/i;
    const likely = (f) => hint.test(basename(f.path));
    files.sort((a, b) => Number(likely(b)) - Number(likely(a)));
    console.log(`Found ${files.length} file${files.length === 1 ? '' : 's'} (likely goal documents first):`);
    for (const f of files.slice(0, 60)) console.log(`${likely(f) ? '* ' : '  '}${f.path} (${Math.ceil(f.size / 1024)} KB)`);
    break;
  }
  case 'add': {
    if (!args.length) fail('add needs a JSON file, or - to read from stdin.');
    const g = load();
    let skipped = 0;
    for (const file of args.filter((a) => !a.startsWith('--'))) skipped += add(g, readInput(file), file === '-' ? 'stdin' : file);
    save(g);
    if (skipped) console.log('Fix the skipped items and add them again; adding the same id again updates it.');
    break;
  }
  case 'status': {
    const g = load();
    const count = (t) => g.nodes.filter((n) => n.type === t).length;
    console.log(`${relative(process.cwd(), GRAPH)}: ${count('STRATEGY')} strategy, ${count('GOAL')} goals, ${count('KPI')} KPIs, ${count('PROJECT')} projects, ${count('TASK')} tasks, ${count('PERSON')} people, ${g.edges.length} links.`);
    if (g.meta.sources.length) console.log(`Sources: ${g.meta.sources.map((s) => (typeof s === 'string' ? s : s.name)).join(', ')}.`);
    break;
  }
  case 'check': {
    const r = check(load(), { asOf: opt('as-of') });
    console.log(flag('json') ? JSON.stringify(r, null, 2) : renderBriefing(r));
    break;
  }
  case 'demo': {
    const g = emptyGraph();
    const { batch } = normalizeInput(demoInput());
    mergeBatch(g, batch);
    const r = check(g);
    console.log(flag('json') ? JSON.stringify(r, null, 2) : renderBriefing(r));
    if (!flag('json')) console.log('\nThis is a fictional company. Run `vindaris guide` to check your own plan.');
    break;
  }
  case 'export': {
    const g = load();
    const { url, chips } = exportLink(g);
    if (!chips.length) fail('Nothing to export yet: add goals first.');
    const file = resolve('open-in-vindaris.html');
    writeFileSync(file, exportHtml(url, chips, g.meta?.company));
    console.log(`Wrote ${file}\nGive the person this file. It has one button that opens the plan on the Vindaris strategy map (${chips.length} items: goals, KPIs and projects; titles only).\n\nThe same link, if you show it: copy it exactly as printed, character for character. A link with missing characters does not open the plan.\n\n${url}\n\nNo account is needed to look. Signing up connects the person's tools so Vindaris checks the plan every day.`);
    break;
  }
  case 'schema': {
    console.log(`Work Graph schema (JSON Schema): ${join(ROOT, 'schema')}\nSample graph: ${join(ROOT, 'examples', 'sample-graph.json')}\nDocs: https://github.com/Vindaris/work-graph-schema`);
    break;
  }
  case 'reset': {
    save(emptyGraph());
    console.log(`Emptied ${relative(process.cwd(), GRAPH)}.`);
    break;
  }
  case 'help': case '--help': case '-h': console.log(HELP); break;
  case 'version': case '--version': case '-v': console.log(VERSION); break;
  default: console.log(HELP); process.exit(1);
}
