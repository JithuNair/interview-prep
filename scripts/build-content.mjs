// Validate every content item against its JSON Schema and bundle the bank for the app.
// Usage: node scripts/build-content.mjs [--check]   (--check validates without writing)
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import * as yaml from 'js-yaml';
import Ajv2020 from 'ajv/dist/2020.js';

const ROOT = new URL('..', import.meta.url).pathname;
const CONTENT = join(ROOT, 'content');
const FOLDERS = { mcq: 'mcq', sql: 'sql', python: 'python', cases: 'case', flashcards: 'flashcard' };

const ajv = new Ajv2020({ allErrors: true, strict: false });
for (const f of readdirSync(join(CONTENT, 'schema'))) {
  ajv.addSchema(JSON.parse(readFileSync(join(CONTENT, 'schema', f), 'utf8')), f);
}

const errors = [];
const items = [];
const ids = new Set();
for (const [folder, type] of Object.entries(FOLDERS)) {
  const dir = join(CONTENT, folder);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml')).sort()) {
    const where = `content/${folder}/${f}`;
    let item;
    try {
      item = yaml.load(readFileSync(join(dir, f), 'utf8'));
    } catch (e) {
      errors.push(`${where}: YAML error: ${e.message}`);
      continue;
    }
    const validate = ajv.getSchema(`${type}.json`);
    if (!validate(item)) {
      for (const err of validate.errors) errors.push(`${where}: ${err.instancePath || '/'} ${err.message}${err.params?.unevaluatedProperty ? ` (${err.params.unevaluatedProperty})` : ''}`);
      continue;
    }
    if (item.type !== type) errors.push(`${where}: type should be ${type}`);
    if (basename(f, '.yaml') !== item.id) errors.push(`${where}: file name must equal id (${item.id})`);
    if (ids.has(item.id)) errors.push(`${where}: duplicate id ${item.id}`);
    if (item.gate[0] !== item.track) errors.push(`${where}: gate ${item.gate} is not in track ${item.track}`);
    if (type === 'mcq') {
      if (item.answer.some((a) => a >= item.options.length)) errors.push(`${where}: answer index out of range`);
      if (item.answer.length > 1 && !item.multi) errors.push(`${where}: several answers but multi is not true`);
    }
    if (type === 'python' && item.kind === 'stdout' && !item.expected_stdout) errors.push(`${where}: stdout problems need expected_stdout`);
    if (type === 'python' && item.kind === 'function' && (item.tests ?? []).length < 2) errors.push(`${where}: function problems need at least two tests`);
    for (const file of item.files ?? []) {
      if (!existsSync(join(ROOT, 'public', 'data', 'py', basename(file)))) errors.push(`${where}: missing data file public/data/py/${basename(file)}`);
    }
    ids.add(item.id);
    items.push(item);
  }
}

const counts = items.reduce((acc, it) => ((acc[it.type] = (acc[it.type] ?? 0) + 1), acc), {});
if (errors.length) {
  console.error(`Content validation failed with ${errors.length} problem(s):\n` + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}
console.log(`Content OK: ${JSON.stringify(counts)}`);
if (!process.argv.includes('--check')) {
  mkdirSync(join(ROOT, 'public', 'content'), { recursive: true });
  writeFileSync(join(ROOT, 'public', 'content', 'bank.json'), JSON.stringify({ version: 1, counts, items }));
}
