// Keep schema/ and examples/sample-graph.json identical to github.com/Vindaris/work-graph-schema.
// node scripts/sync-schema.mjs          copy the current files from the schema repo
// node scripts/sync-schema.mjs --check  exit 1 when the copies differ (CI)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://raw.githubusercontent.com/Vindaris/work-graph-schema/main/';
const FILES = ['schema/nodes.schema.json', 'schema/edges.schema.json', 'schema/signals.schema.json', 'schema/alerts.schema.json', 'examples/sample-graph.json'];
const check = process.argv.includes('--check');

let differ = 0;
for (const f of FILES) {
  const res = await fetch(BASE + f);
  if (!res.ok) { console.error(`${f}: HTTP ${res.status}`); process.exit(2); }
  const remote = await res.text();
  let local = '';
  try { local = readFileSync(join(ROOT, f), 'utf8'); } catch {}
  if (remote === local) continue;
  differ++;
  if (check) console.error(`${f} differs from work-graph-schema. Run: node scripts/sync-schema.mjs`);
  else { writeFileSync(join(ROOT, f), remote); console.log(`updated ${f}`); }
}
if (check && differ) process.exit(1);
console.log(differ ? `${differ} file(s) synced.` : 'Schema copies match work-graph-schema.');
