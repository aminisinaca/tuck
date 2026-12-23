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
  if (model.includes('opus')) return [4, 5, 0.2, 20]; // Opus 5.6
  return [2, 2.5, 0.1, 10]; // Sonnet 5.6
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

// He may restyle his whole home. Nothing that loads files, writes words onto the page or breaks out of the style tag.
export function badStyle(css) {
  const bare = String(css).replace(/\/\*[\s\S]*?\*\//g, ' ');
  if (bare.length > 20000) return 'home.css is limited to 20,000 characters.';
  if (/</.test(bare)) return 'home.css cannot contain the < character.';
  if (/\\/.test(bare)) return 'home.css cannot contain backslashes.';
  if (/url\s*\(|image-set\s*\(|@import|@font-face/i.test(bare)) return 'home.css cannot load files. Colours, gradients, shapes and animation all work.';
  if (/(^|[;{\s])content\s*:/i.test(bare)) return 'home.css cannot use "content:". Put words in your room or your pieces instead.';
  return null;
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

// Every piece is wrapped the same way wherever it is shown: the live site and Tuck's own eyes.
export const PIECE_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline' data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'"><meta name="viewport" content="width=device-width,initial-scale=1">`;
export const wrapPiece = (html, up = '../') => `<!doctype html><meta charset="utf-8">${PIECE_CSP}<link rel="icon" href="${up}favicon.svg">\n${String(html).replace(/<!doctype[^>]*>/gi, '')}`;

// The catalog of tools (src/catalog.json) and how often each has really been used.
// Libraries and browser features are counted by reading his studio files, so the numbers cannot be made up.
// Techniques he writes himself are reported with log_use (mind/tool-uses.json), and need a real file.
export const KIND_LABEL = { shelf: 'on his shelf', platform: 'built in', wish: 'needs a library', outside: 'outside his pages', technique: 'hand written' };
export function toolUses() {
  const cats = readJson('src/catalog.json', []);
  const items = cats.flatMap((c) => c.items.map((i) => ({ ...i, cat: c.id })));
  const files = walk(p('studio')).filter((f) => /\.(html?|js|mjs)$/i.test(f)).map((f) => ({ rel: path.relative(p('studio'), f), text: fs.readFileSync(f, 'utf8') }));
  const uses = new Map(); // id -> Map(file -> note)
  const add = (id, file, note) => { if (!uses.has(id)) uses.set(id, new Map()); uses.get(id).set(file, note); };
  for (const it of items) {
    if (!it.detect) continue;
    let re; try { re = new RegExp(it.detect, 'i'); } catch { continue; }
    for (const f of files) if (re.test(f.text)) add(it.id, f.rel, '');
  }
  for (const u of readJson('mind/tool-uses.json', [])) if (fs.existsSync(p('studio', u.piece))) add(u.tool, u.piece, u.note || '');
  return { cats, items, uses, count: (id) => uses.get(id)?.size || 0, files: (id) => [...(uses.get(id)?.keys() || [])] };
}
