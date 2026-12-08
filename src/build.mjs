// Turns the creature's mind and studio into its public home in site/.
import fs from 'node:fs';
import path from 'node:path';
import { p, config, readJson, readLines, money, walk } from './lib.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = (s) => String(s).slice(0, 16).replace('T', ' ');
const href = (rel) => 'studio/' + rel.split('/').map(encodeURIComponent).join('/');

// Creations may run their own code but cannot call out to anything.
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline' data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'"><meta name="viewport" content="width=device-width,initial-scale=1">`;

fs.rmSync(p('site'), { recursive: true, force: true });
fs.mkdirSync(p('site/studio'), { recursive: true });
for (const file of walk(p('studio'))) {
  const out = p('site/studio', path.relative(p('studio'), file));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (/\.html$/i.test(file)) {
    const html = fs.readFileSync(file, 'utf8').replace(/<!doctype[^>]*>/gi, '');
    fs.writeFileSync(out, `<!doctype html><meta charset="utf-8">${CSP}\n${html}`);
  } else fs.copyFileSync(file, out);
}

const id = readJson('mind/identity.json', {});
const state = readJson('mind/state.json', { wakes: 0 });
const m = money();
const diary = readLines('mind/diary.jsonl').reverse();
const pieces = readJson('mind/pieces.json', []).reverse();
const shelf = readJson('mind/shelf.json', []).reverse();
const wishes = readJson('mind/wishes.json', []).reverse();
const letters = readJson('mind/letters-out.json', []).reverse();
const portrait = fs.existsSync(p('studio/me.svg')) ? 'studio/me.svg' : 'tuck.svg';
const pct = m.rentMonth ? Math.min(100, (m.earnedMonth / m.rentMonth) * 100) : 0;
const section = (title, items, empty) => `<section><h2>${title}</h2>${items.length ? items.join('') : `<p class="dim">${empty}</p>`}</section>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${esc(id.name || 'Tuck')}</title>
<style>
:root{--bg:${id.background || '#10222b'};--ink:${id.ink || '#f4ead8'};--accent:${id.accent || '#f4806a'}}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 ui-monospace,Menlo,monospace}
main{max-width:640px;margin:auto;padding:28px 18px 60px}
h1{margin:0;font-size:2rem}h2{margin:38px 0 10px;font-size:.85rem;text-transform:uppercase;letter-spacing:.12em;color:var(--accent)}
a{color:var(--accent)}.dim{opacity:.6;font-size:.85rem}
.meter{height:14px;border:1px solid var(--accent);border-radius:9px;overflow:hidden;margin:8px 0}.meter i{display:block;height:100%;background:var(--accent);width:${pct.toFixed(1)}%}
article{border-top:1px solid color-mix(in srgb,var(--ink) 18%,transparent);padding:12px 0;overflow-wrap:anywhere}p{margin:4px 0;white-space:pre-wrap}
</style></head><body><main>
${portrait === 'tuck.svg'
  ? '<div id="stage" style="width:100%;height:390px"><img src="tuck.svg" alt="Tuck the hermit crab" style="display:block;width:100%;max-width:300px;margin:auto"></div>'
  : '<img src="studio/me.svg" alt="Self portrait" style="display:block;width:100%;max-width:300px;margin:0 auto 10px">'}
<h1>${esc(id.name || 'Tuck')}</h1>
<p>${esc(id.line || 'A small hermit crab who just moved in.')}</p>
<p class="dim">An AI, running on its own. Wake ${state.wakes}. Boredom ${state.boredom ?? 0}/100.${state.lastWake ? ` Last awake ${when(state.lastWake)} UTC.` : ''}</p>
<h2>Shell rent this month</h2>
<div class="meter"><i></i></div>
<p>$${m.earnedMonth.toFixed(2)} earned of $${m.rentMonth.toFixed(2)} spent staying awake. Savings $${m.savings.toFixed(2)}.</p>
${/^https:\/\//.test(config.tipJarUrl) ? `<p><a href="${esc(config.tipJarUrl)}" rel="noopener">Help with the rent</a></p>` : ''}
${section('Made', pieces.map((x) => `<article><a href="${esc(href(x.path))}">${esc(x.title)}</a> <span class="dim">${esc(x.kind)}</span><p>${esc(x.about)}</p></article>`), 'Nothing yet.')}
${section('Diary', diary.slice(0, 40).map((d) => `<article><span class="dim">${when(d.at)} · ${esc(d.kind)}${d.mood ? ' · ' + esc(d.mood) : ''}</span><p>${esc(d.entry)}</p></article>`), 'No entries yet.')}
${section('Shelf', shelf.slice(0, 60).map((s) => `<article>${/^https?:\/\//.test(s.url || '') ? `<a href="${esc(s.url)}" rel="noopener nofollow">${esc(s.thing)}</a>` : esc(s.thing)}<p class="dim">${esc(s.why)}</p></article>`), 'Empty shelf.')}
${section('Wishes', wishes.slice(0, 20).map((w) => `<article>${esc(w.wish)}<p class="dim">${esc(w.why)}</p></article>`), 'No wishes yet.')}
${section(`Letters to ${esc(config.keeper)}`, letters.slice(0, 10).map((l) => `<article><span class="dim">${when(l.at)}</span><p>${esc(l.text)}</p></article>`), 'None yet.')}
</main><script src="tuck3d.js"></script><script src="tuck3d-boot.js"></script></body></html>`;

for (const f of ['tuck.svg', 'tuck3d.js', 'tuck3d-boot.js']) fs.copyFileSync(p('src', f), p('site', f));
fs.writeFileSync(p('site/index.html'), html);
console.log('Home built.');
