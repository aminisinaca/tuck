// Shared helpers: files, money, safe paths. No dependencies.
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const p = (...a) => path.join(ROOT, ...a);
export const config = JSON.parse(fs.readFileSync(p('src/config.json'), 'utf8'));

export const readText = (f, d = '') => { try { return fs.readFileSync(p(f), 'utf8'); } catch { return d; } };
export const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(p(f), 'utf8')); } catch { return d; } };
export function writeText(f, s) { fs.mkdirSync(path.dirname(p(f)), { recursive: true }); fs.writeFileSync(p(f), s); }
export const writeJson = (f, o) => writeText(f, JSON.stringify(o, null, 2) + '\n');
export const readLines = (f) => readText(f).split('\n').filter(Boolean).map((l) => JSON.parse(l));
export function appendLine(f, o) { fs.mkdirSync(path.dirname(p(f)), { recursive: true }); fs.appendFileSync(p(f), JSON.stringify(o) + '\n'); }

// US dollars per million tokens: [input, cache write, cache read, output]
function rates(model, promptTokens) {
  if (model.includes('haiku')) return promptTokens > 100000 ? [0.5, 0.625, 0.05, 2.5] : [0.1, 0.125, 0.01, 0.5];
  return [2, 2.5, 0.2, 10]; // Sonnet 5.5
}
export function costOf(model, u = {}) {
  const i = u.input_tokens || 0, w = u.cache_creation_input_tokens || 0, r = u.cache_read_input_tokens || 0;
  const [ri, rw, rr, ro] = rates(model, i + w + r);
  const searches = u.server_tool_use?.web_search_requests || 0;
  return (i * ri + w * rw + r * rr + (u.output_tokens || 0) * ro) / 1e6 + searches * 0.01;
}

export function money() {
  const ledger = readLines('mind/ledger.jsonl');
  const income = readJson('income.json', []);
  const now = new Date().toISOString();
  const sum = (a, k) => a.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const month = ledger.filter((e) => e.at.startsWith(now.slice(0, 7)));
  const day = ledger.filter((e) => e.at.startsWith(now.slice(0, 10)));
  const spentAll = sum(ledger, 'usd'), earnedAll = sum(income, 'usd');
  const treats = readJson('mind/state.json', {}).treatsUsd || 0;
  return {
    rentMonth: sum(month, 'usd'),
    earnedMonth: sum(income.filter((e) => String(e.date).startsWith(now.slice(0, 7))), 'usd'),
    spentDay: sum(day, 'usd'),
    searchesDay: sum(day, 'searches'),
    spentAll, earnedAll,
    savings: Math.max(0, earnedAll - spentAll - treats),
  };
}

// The creature may only ever touch files inside studio/.
const EXT = new Set(['.html', '.css', '.js', '.json', '.txt', '.md', '.svg', '.csv']);
export function studioPath(name) {
  const rel = String(name || '').replace(/^studio\//, '');
  if (!/^[a-z0-9][a-z0-9._\/-]{0,120}$/i.test(rel) || rel.split('/').some((s) => !s || s.startsWith('.')))
    throw new Error('Use a simple relative path like "poems/first.html".');
  if (!EXT.has(path.extname(rel).toLowerCase())) throw new Error('Allowed types: ' + [...EXT].join(' '));
  const full = path.resolve(p('studio'), rel);
  if (!full.startsWith(p('studio') + path.sep)) throw new Error('That is outside your studio.');
  return full;
}

export function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : e.isFile() ? [path.join(dir, e.name)] : []);
}
