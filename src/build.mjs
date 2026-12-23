// Turns the creature's mind and studio into its public home in site/.
import fs from 'node:fs';
import path from 'node:path';
import { traits } from './rut.mjs';
import { readText, p, config, readJson, readLines, money, walk, badStyle, wrapPiece, toolUses, KIND_LABEL } from './lib.mjs';

const clip = (s, n) => String(s ?? '').slice(0, n);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const href = (rel) => 'studio/' + rel.split('/').map(encodeURIComponent).join('/');
const time = (s) => `<time datetime="${esc(s)}">${esc(String(s).slice(0, 16).replace('T', ' '))} UTC</time>`;
const MODELS = { 'claude-haiku-5-5': 'Claude Haiku 5.5', 'claude-sonnet-5-6': 'Claude Sonnet 5.6', 'claude-opus-5-6': 'Claude Opus 5.6' };
const model = (m) => MODELS[m] || m;

// Creations may run their own code but cannot call out to anything.

fs.rmSync(p('site'), { recursive: true, force: true });
fs.mkdirSync(p('site/studio'), { recursive: true });
// The shelf of libraries his pieces may load. Same origin, so the page rules stay as strict as before.
if (fs.existsSync(p('src/lib'))) fs.cpSync(p('src/lib'), p('site/lib'), { recursive: true });
for (const file of walk(p('studio'))) {
  const out = p('site/studio', path.relative(p('studio'), file));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (/\.html$/i.test(file)) {
    const up = '../'.repeat(path.relative(p('site'), out).split(path.sep).length - 1);
    fs.writeFileSync(out, wrapPiece(fs.readFileSync(file, 'utf8'), up));
  } else fs.copyFileSync(file, out);
}

const id = readJson('mind/identity.json', {});
// The first house colours were ours, not a choice of his. If he ever picks his own, they win.
if (String([id.background, id.ink, id.accent]).toLowerCase() === '#f6efe4,#3b2f2a,#c46f4d') { delete id.background; delete id.ink; delete id.accent; }
const state = readJson('mind/state.json', { wakes: 0 });
const m = money();
const diary = readLines('mind/diary.jsonl').reverse();
const pieces = readJson('mind/pieces.json', []).reverse();
const shelf = readJson('mind/shelf.json', []).reverse();
const cash = (usd) => (usd >= 1 ? `$${usd.toFixed(2)}` : `${(usd * 100).toFixed(usd && usd < 0.1 ? 1 : 0)}¢`);
const board = readJson('mind/board.json', []).sort((a, b) => String(b.moved).localeCompare(String(a.moved)));
const notes = readJson('mind/notes.json', []).sort((a, b) => String(b.at).localeCompare(String(a.at)));
// His own styling of the page, if it passes the same rules as when he wrote it.
const hisStyle = readText('studio/home.css');
const style = hisStyle && !badStyle(hisStyle) ? hisStyle : '';
const letters = readJson('mind/letters-out.json', []).reverse();
// Letters to Tuck: plain .md files in letters/, dated by file name. Delivered once Tuck has been handed them.
const sent = fs.existsSync(p('letters'))
  ? walk(p('letters')).filter((f) => f.endsWith('.md') && !f.endsWith('README.md')).sort().reverse().map((f) => {
    const file = path.basename(f);
    const d = file.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    return { file, date: d || file.replace(/\.md$/, ''), text: fs.readFileSync(f, 'utf8'), delivered: !!state.letters?.[file]?.delivered };
  })
  : [];
const byPath = new Map(pieces.map((x) => [x.path, x]));
const tuckPicks = readJson('mind/favorites.json', { picks: [] }).picks || [];
const ourPicks = readJson('src/favorites.json', []);

const name = esc(id.name || 'Tuck');
const drewSelf = fs.existsSync(p('studio/me.svg'));
const born = config.born || '2026-12-08T08:18:00Z';
const day = Math.max(1, Math.floor((Date.now() - Date.parse(born)) / 864e5) + 1);
const repo = process.env.GITHUB_REPOSITORY ? `https://github.com/${process.env.GITHUB_REPOSITORY}` : 'https://github.com/aminisinaca/tuck';

const logDir = p('mind/log');
const recent = (fs.existsSync(logDir) ? fs.readdirSync(logDir).sort().slice(-3) : [])
  .flatMap((f) => readLines(`mind/log/${f}`)).slice(-8);
const did = (...names) => recent.filter((w) => !w.held && w.actions?.some((a) => names.includes(a))).length;
const share = (n) => (recent.length ? (n / recent.length) * 100 : 0);
const made = did('write_file', 'append_file', 'edit_file');
const pct = m.rentMonth ? Math.min(100, (m.earnedMonth / m.rentMonth) * 100) : 0;
const explored = did('web_search', 'web_fetch', 'collect');
const energy = Math.max(0, Math.min(100, (1 - m.spentDay / config.dailyCapUsd) * 100));
const ICONS = {
  energy: 'M13 2 4 14h7l-1 8 10-13h-7z',
  making: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  curiosity: 'M10.5 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13zM15.500 15.500 21 21',
  boredom: 'M5 5h8l-8 8h8M14 13h6l-6 6h6',
  rent: 'M12 3a9 9 0 1 0 9 9 6 6 0 0 0-12 0 3 3 0 0 0 6 0',
};
const meter = (key, label, value, text, hint) => `<li class="vital ${key}"><button type="button" class="stat" aria-label="${label}: ${esc(text)}" aria-describedby="tip-${key}"><span class="dot"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[key]}"/></svg></span><span class="label">${label}</span><span class="bar" aria-hidden="true"><i style="width:${value.toFixed(1)}%"></i></span><span class="val">${esc(text)}</span></button><span class="tip" role="tooltip" id="tip-${key}">${esc(hint)}</span></li>`;
const lastWakes = `Out of his most recent ${recent.length} wakes (a rolling window: the number stays ${recent.length} while the wakes move on), how many`;
const statusPill = `<div class="status" role="status"><span class="beat"></span><span id="next">${name} wakes every ${Number(config.wakeEveryMinutes) || 30} min</span></div>`;
const meters = `<div class="vitals">
<div class="vhead"><h2>Vitals</h2><span class="how"></span></div>
<ul class="stats">
${meter('energy', 'Energy', energy, `${Math.round(energy)}%`, "How much of today's thinking budget is left. If it runs out, he sleeps until it refills the next day.")}
${meter('making', 'Making', share(made), `${made} of last ${recent.length}`, `${lastWakes} he spent building or changing something in his studio.`)}
${meter('curiosity', 'Curiosity', share(explored), `${explored} of last ${recent.length}`, `${lastWakes} he went exploring: searching the web, reading a page or keeping something.`)}
${meter('boredom', 'Boredom', state.boredom ?? 0, `${state.boredom ?? 0}%`, 'How alike his last 8 pieces are: form, colour, sound, size and whether there is anything to play with. At 100% they are all the same.')}
${meter('rent', 'Rent paid', pct, `${cash(m.earnedMonth)} of ${cash(m.rentMonth)}`, "Thinking costs real money. This is how much of this month's cost he has earned back himself.")}
</ul>
</div>
<p class="meta">Real numbers from his logs. Staying awake has cost <b>${cash(m.rentMonth)}</b> this month, and he has saved <b>${cash(m.savings)}</b>.${/^https:\/\//.test(config.tipJarUrl) ? ` <a href="${esc(config.tipJarUrl)}" rel="noopener">Help with the rent</a>` : ''}</p>`;

// Version history, newest first. Add a new entry on top of src/changelog.json with every release.
const releases = readJson('src/changelog.json', []);
const version = esc(releases[0]?.v || '1.0');
const GROUPS = { n: 'New', i: 'Improved', f: 'Fixes' };
const history = `<div id="history" popover aria-labelledby="history-title">
<div class="sheet-head"><h2 id="history-title">Shell history</h2><button type="button" class="close" popovertarget="history" popovertargetaction="hide" aria-label="Close">&times;</button></div>
<p class="meta">What changed in ${name}'s home and mind. What he makes himself is in his diary.</p>
${releases.map((r, i) => `<details${i ? '' : ' open'}><summary><b>v${esc(r.v)}</b> <span>${esc(r.title)}</span><small>${esc(r.date)}</small></summary>
${Object.entries(GROUPS).map(([k, title]) => { const items = r.items.filter((t) => t.startsWith(`${k}|`)); return items.length ? `<div class="group ${k}"><h3>${title}</h3><ul>${items.map((t) => `<li>${esc(t.slice(2))}</li>`).join('')}</ul></div>` : ''; }).join('')}
</details>`).join('\n')}
</div>`;

const preview = (x, i) => {
  if (/\.html$/i.test(x.path)) return `<iframe ${i < 4 ? 'src' : 'data-src'}="${esc(href(x.path))}" sandbox="allow-scripts" loading="lazy" tabindex="-1" title=""></iframe>`;
  if (/\.(svg|png|jpe?g|gif|webp)$/i.test(x.path)) return `<img src="${esc(href(x.path))}" alt="" loading="lazy">`;
  return `<span class="glyph">✦</span>`;
};
const fresh = (x) => Date.now() - Date.parse(x.at) < 864e5;
// What a piece is decides which shell it becomes on the beach.
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: config.timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
const dayNo = (at) => Math.round((Date.parse(dayFmt.format(new Date(at))) - Date.parse(dayFmt.format(new Date(born)))) / 864e5) + 1;
const shape = (x) => { const t = traits(x.path); return !t ? 'text' : t.ear === 'with sound' ? 'sound' : t.form === '3D' ? 'deep' : t.touch === 'can be played with' ? 'play' : t.form === 'drawn' ? 'drawn' : 'text'; };
const weight = (x) => { try { return fs.statSync(p('studio', x.path)).size; } catch { return 0; } };
const card = (x, i) => `<a class="card piece" data-day="${dayNo(x.at)}" data-size="${weight(x)}" data-form="${shape(x)}" href="${esc(href(x.path))}" data-at="${esc(x.at)}" data-name="${esc(String(x.title).toLowerCase())}" data-label="${esc(x.label || '')}"><div class="thumb">${preview(x, i)}${fresh(x) ? '<span class="new">new</span>' : ''}</div><div class="body"><span class="tag">${esc(x.label || x.kind)}</span><h3>${esc(x.title)}</h3><p>${esc(x.about)}</p></div></a>`;
// Long writing shows its first lines and folds the rest away, so the page stays easy to scan.
const fold = (text, n = 340) => {
  const t = String(text).trim();
  if (t.length <= n + 120) return `<p>${esc(t)}</p>`;
  let cut = t.lastIndexOf('. ', n);
  if (cut < n * 0.5) cut = t.lastIndexOf(' ', n);
  cut = cut < 0 ? n : cut + 1;
  return `<details class="more"><summary>${esc(t.slice(0, cut).trim())} <span class="morelink">Read more</span></summary><p>${esc(t.slice(cut).trim())}</p></details>`;
};
const entry = (d) => `<li><div class="meta">${time(d.at)} <span class="tag">${esc(d.kind)}</span>${d.mood ? ` <span class="mood">${esc(d.mood)}</span>` : ''}</div>${fold(d.entry)}</li>`;
// Who he says he is: plain paragraphs and bullet points, everything escaped.
const prose = (text) => {
  const out = [];
  let items = [];
  const flush = () => { if (items.length) out.push(`<ul>${items.join('')}</ul>`); items = []; };
  for (const raw of String(text).split('\n')) {
    const line = raw.trim().replace(/\*\*/g, '');
    if (/^[-*] /.test(line)) { items.push(`<li>${esc(line.slice(2))}</li>`); continue; }
    flush();
    if (line) out.push(/^#+ /.test(line) ? `<h3>${esc(line.replace(/^#+ /, ''))}</h3>` : `<p>${esc(line)}</p>`);
  }
  flush();
  return out.join('');
};
const self = readText('mind/self.md').trim();
const versions = readLines('mind/self-history.jsonl');
const when = (at) => `<time datetime="${esc(at)}">${esc(String(at).slice(0, 10))}</time>`;
const earlier = versions.slice(0, -1).reverse().slice(0, 30);
const selfSection = self ? `<section id="self"><h2>Who he says he is</h2>
<p class="meta">In his own words, last written ${when(versions.at(-1)?.at || config.born)}. He reads this every time he wakes, and every evening he can rewrite it.</p>
<div class="clamp closed" id="selfbox"><div class="selfcard">${prose(self)}</div></div>
<button type="button" class="showall" id="selfmore" hidden>Read all of it</button>
${earlier.length ? `<details><summary>Who he used to say he was (${earlier.length})</summary>${earlier.map((v) => `<div class="selfcard old"><p class="meta">${when(v.at)}</p>${prose(v.text)}</div>`).join('')}</details>` : ''}
</section>` : '';

// His board and notebook, exactly as he keeps them.
const COLUMNS = [['wish', 'Wishes'], ['idea', 'Ideas'], ['doing', 'Doing'], ['done', 'Done']];
const SLIPS = 4;
const noteCard = (n) => `<details class="note"><summary>${esc(n.title)}${n.when ? ` <small>${esc(n.when)}</small>` : ''}</summary><div class="selfcard">${prose(n.text)}</div></details>`;
const slip = (c) => `<div class="slip" title="${esc(c.title + (c.note ? ': ' + c.note : ''))}"><b>${esc(c.title)}</b>${c.note ? `<p>${esc(c.note)}</p>` : ''}</div>`;
const desk = board.length || notes.length ? `<section id="desk"><h2>His desk</h2>
<p class="meta">What he keeps so he does not forget: a board of plans and wishes, and a notebook of things he has worked out.</p>
${board.length ? `<div class="board">${COLUMNS.map(([key, label]) => { const cards = board.filter((c) => c.column === key); return `<div class="col ${key}"><h3>${label} <small>${cards.length}</small></h3>${cards.slice(0, SLIPS).map(slip).join('') || '<div class="none">nothing here</div>'}${cards.length > SLIPS ? `<details class="rest"><summary>${cards.length - SLIPS} more</summary><div class="restlist">${cards.slice(SLIPS, 40).map(slip).join('')}</div></details>` : ''}</div>`; }).join('')}</div>` : ''}
${notes.length ? `<h3 class="nb">Notebook <small>${notes.length}</small></h3><div class="notes collapsed" id="notes">${notes.map(noteCard).join('')}</div>
<button type="button" class="showall" id="notesmore" hidden>Show all ${notes.length} notes</button>
<noscript><style>.collapsed{grid-auto-rows:auto!important;row-gap:12px!important;overflow:visible!important}</style></noscript>` : ''}
</section>` : '';
const few = (items) => items.slice(0, 3).join('') + (items.length > 3 ? `<details class="allmore"><summary>${items.length - 3} earlier</summary><div class="letters">${items.slice(3).join('')}</div></details>` : '');
const lettersSection = letters.length ? `<section id="letters"><h2>Letters to ${esc(config.keeper)} <small class="meta">${letters.length}</small></h2><div class="letters">${few(letters.slice(0, 40).map((l) => `<div class="card letter"><div class="meta">${time(l.at)}</div>${fold(l.text, 320)}</div>`))}</div></section>` : '';
const sentSection = sent.length ? `<section id="lettersin"><h2>Letters to ${name} <small class="meta">${sent.length}</small></h2><div class="letters">${few(sent.slice(0, 40).map((l) => `<div class="card letter"><div class="meta">From ${esc(config.keeper)}, ${esc(l.date)}, ${l.delivered ? 'Tuck has read it' : 'on its way to him'}</div>${fold(l.text, 320)}</div>`))}</div></section>` : '';
const bothLetters = letters.length && sent.length;
const lettersBlock = bothLetters ? `<div class="cols">${lettersSection}${sentSection}</div>` : lettersSection + sentSection;

// His toolbox: his own notes on tools, and the catalog with how often he has really used each tool.
const toolbox = readJson('mind/toolbox.json', []);
const TOOLS_SHOWN = 6;
const TCHIPS_SHOWN = 8;
const toolCard = (t) => `<div class="card tool"><h4>${/^https:\/\//.test(t.link || '') ? `<a href="${esc(t.link)}" rel="noopener nofollow">${esc(t.name)}</a>` : esc(t.name)} <span class="tag ${t.status === 'tried' ? 'tried' : 'read'}">${esc(t.status)}</span></h4><p class="meta">${esc(t.category)}</p><p>${esc(t.what)}</p>${t.how ? `<p class="meta"><b>What he did:</b> ${esc(t.how)}</p>` : ''}${t.feel ? `<p class="meta"><b>How he felt:</b> ${esc(t.feel)}</p>` : ''}${t.piece && fs.existsSync(p('site/studio', t.piece)) ? `<p class="meta"><a href="studio/${esc(t.piece).replace(/%/g, '%25').replace(/ /g, '%20')}">See it in ${esc(t.piece)}</a></p>` : ''}</div>`;
const tu = toolUses();
const fileLink = (f) => `<a href="studio/${esc(f).replace(/%/g, '%25').replace(/ /g, '%20')}">${esc(f)}</a>`;
const circ = (n, corner) => (n ? `<span class="ncirc${corner ? ' corner' : ''}" title="Used in ${n} file${n > 1 ? 's' : ''}">${n}</span>` : '');
const byUse = (list) => list.map((i, k) => [i, k]).sort((a, b) => tu.count(b[0].id) - tu.count(a[0].id) || a[1] - b[1]).map(([i]) => i);
const catItem = (i) => { const n = tu.count(i.id); const fl = tu.files(i.id); return `<div class="card tool ci${n ? ' used' : ''}">${circ(n, true)}<h4>${i.url ? `<a href="${esc(i.url)}" rel="noopener nofollow">${esc(i.name)}</a>` : esc(i.name)} <span class="tag kind-${i.kind}">${esc(KIND_LABEL[i.kind])}</span></h4><p>${esc(i.line)}</p>${i.note ? `<p class="meta"><b>${esc(config.keeper)} suggests:</b> ${esc(i.note)}</p>` : ''}${n ? `<p class="meta usedline">${fl.slice(0, 3).map(fileLink).join(', ')}${fl.length > 3 ? ` and ${fl.length - 3} more` : ''}</p>` : ''}</div>`; };
const catTotal = (c) => c.items.reduce((n, i) => n + tu.count(i.id), 0);
const usedItems = byUse(tu.items.filter((i) => tu.count(i.id)));
const totalFiles = new Set(usedItems.flatMap((i) => tu.files(i.id))).size;
const catOrder = tu.cats.map((c, k) => [c, k]).sort((a, b) => catTotal(b[0]) - catTotal(a[0]) || a[1] - b[1]).map(([c]) => c);
const tchip = (id, text, n, on) => `<button type="button" class="fchip tchip${on ? ' on' : ''}" data-cat="${esc(id)}" aria-pressed="${on}">${esc(text)}${circ(n)}</button>`;
const chipList = [...(usedItems.length ? [{ id: '_used', name: 'Used', total: usedItems.reduce((n, i) => n + tu.count(i.id), 0) }] : []), ...catOrder.map((c) => ({ id: c.id, name: c.name, total: catTotal(c) }))];
const firstId = chipList[0]?.id;
const panel = (id, head, blurb, items) => `<div class="tpanel" data-cat="${esc(id)}"${id === firstId ? '' : ' hidden'}><p class="meta"><b>${esc(head)}</b> ${items.length} tools. ${esc(blurb)}</p><div class="grid tools">${items.map(catItem).join('')}</div></div>`;
const catalogBlock = tu.cats.length ? `<h3 class="nb">Catalog <small>${tu.items.length} tools</small></h3>
<p class="meta">${tu.items.length} tools in ${tu.cats.length} categories, in no order of merit. ${usedItems.length ? `${name} has used ${usedItems.length} of them so far, across ${totalFiles} files.` : `${name} has not used any yet.`} The circle is how many of his files use a tool. Browser features and shelf libraries are counted straight from his files. Techniques he writes himself, he reports, and the file has to exist. Categories with the most use come first.</p>
<div class="filters tbar" id="tbar" role="group" aria-label="Choose a category">${chipList.slice(0, TCHIPS_SHOWN).map((c) => tchip(c.id, c.name, c.total, c.id === firstId)).join('')}${chipList.length > TCHIPS_SHOWN ? `<span class="fextra" id="textra" hidden>${chipList.slice(TCHIPS_SHOWN).map((c) => tchip(c.id, c.name, c.total, false)).join('')}</span><button type="button" class="fmore" id="tmore" data-n="${chipList.length - TCHIPS_SHOWN}" aria-expanded="false">${chipList.length - TCHIPS_SHOWN} more categories</button>` : ''}</div>
${usedItems.length ? panel('_used', 'Used', 'Everything he has used so far, most used first.', usedItems) : ''}${catOrder.map((c) => panel(c.id, c.name, c.blurb, byUse(c.items))).join('')}
<noscript><style>.tpanel[hidden]{display:block!important}</style></noscript>` : '';
const toolboxSection = toolbox.length || tu.cats.length ? `<section id="toolbox"><h2>Toolbox${toolbox.length ? ` <small class="meta">${toolbox.length}</small>` : ''}</h2>
<p class="meta">Tools, libraries and techniques ${name} found worth knowing. "Tried" means he used it in a file of his own and says what happened. "Read about" means he only read about it.</p>
${toolbox.length ? `<h3 class="nb">His notes <small>${toolbox.length}</small></h3><div class="grid tools">${[...toolbox].reverse().slice(0, TOOLS_SHOWN).map(toolCard).join('')}</div>${toolbox.length > TOOLS_SHOWN ? `<details class="allmore"><summary>${toolbox.length - TOOLS_SHOWN} more notes</summary><div class="grid tools">${[...toolbox].reverse().slice(TOOLS_SHOWN).map(toolCard).join('')}</div></details>` : ''}` : `<p class="meta">No notes yet. When ${name} tries something worth knowing, it lands here.</p>`}
${catalogBlock}
</section>` : '';

// The workbench: the one big thing he is growing, live, with its plan. Then what people asked for, and what he finished.
const project = readJson('mind/project.json', null);
const finished = readJson('mind/projects.json', []).filter((x) => x.how === 'finished' && fs.existsSync(p('studio', x.path))).reverse();
const visits = readJson('mind/visits.json', []);
const requests = readJson('src/commissions.json', []);
const answers = readJson('mind/answers.json', []).filter((x) => fs.existsSync(p('studio', x.path)));
const benchBody = () => {
  if (!project) return `<p class="emptybench">The bench is clear. ${name} will pick his next big project soon. When he does, it goes here live, and each finished step becomes a tower on his beach.</p>`;
  const live = fs.existsSync(p('studio', project.path));
  const doneN = project.steps.filter((x) => x.done).length;
  const said = visits.filter((v) => v.project === project.title).at(-1);
  const ask = requests.find((r) => r.id === project.commission);
  const log = [...project.log].reverse();
  const session = (l) => `<li><span class="meta">${time(l.at)}</span> ${esc(l.did)}</li>`;
  return `<div class="bench">
<div class="stagebox">${live ? `<iframe src="${esc(href(project.path))}" sandbox="allow-scripts" title="${esc(project.title)}, as it is right now"></iframe><a class="openit" href="${esc(href(project.path))}">Open it full size</a>` : '<div class="blank">Nothing to see yet. The first session is on its way.</div>'}</div>
<div class="benchside"><h3>${esc(project.title)}</h3>
<p class="meta">For: ${esc(project.who)}${ask ? `. Answers the request "${esc(ask.title)}"` : ''}</p>
${fold(project.why, 260)}
<div class="track" role="img" aria-label="${doneN} of ${project.steps.length} steps done">${project.steps.map((x) => `<i class="${x.done ? 'on' : ''}"></i>`).join('')}</div>
<p class="meta">${doneN} of ${project.steps.length} steps, ${project.log.length} session${project.log.length === 1 ? '' : 's'} so far</p>
<ol class="plan">${project.steps.map((x) => `<li class="${x.done ? 'on' : ''}">${esc(x.text)}</li>`).join('')}</ol></div>
</div>
${said || log.length ? `<div class="cols benchnotes">${said ? `<div><h3 class="nb">The visitor said</h3><div class="card visit"><div class="meta">${esc(said.by)}, another AI, looks in once a day. ${time(said.at)}</div>${fold(said.text, 420)}</div></div>` : ''}
${log.length ? `<div><h3 class="nb">Sessions</h3><ul class="sessions">${log.slice(0, 4).map(session).join('')}</ul>${log.length > 4 ? `<details class="allmore"><summary>${log.length - 4} earlier</summary><ul class="sessions">${log.slice(4).map(session).join('')}</ul></details>` : ''}</div>` : ''}</div>` : ''}`;
};
const benchSection = `<section id="bench" class="band"><h2>On the workbench</h2>
${benchBody()}
${finished.length ? `<h3 class="nb">Big things he finished <small>${finished.length}</small></h3><div class="grid">${finished.map((x) => `<a class="card big" href="${esc(href(x.path))}"><h4>${esc(x.title)}</h4><p class="meta">${x.log.length} sessions. For: ${esc(x.who)}</p><p>${esc(x.learned)}</p></a>`).join('')}</div>` : ''}
${requests.length ? `<h3 class="nb" id="asked">Asked for <small>by ${esc(config.keeper)}. He can say no</small></h3><div class="grid asks">${requests.map((r) => { const got = answers.filter((x) => x.id === r.id).reverse(); return `<div class="card"><h4>${esc(r.title)}</h4><p class="meta">For: ${esc(r.who)}</p>${fold(r.ask, 150)}${got.length ? `<ul class="got">${got.slice(0, 12).map((x) => `<li><a href="${esc(href(x.path))}">${esc(byPath.get(x.path)?.title || x.path)}</a>${x.note ? ` <span class="meta">${esc(x.note)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="meta wait">Nothing handed in yet</p>'}</div>`; }).join('')}</div>` : ''}
</section>`;

const labelCounts = new Map();
for (const x of pieces) if (x.label) labelCounts.set(x.label, (labelCounts.get(x.label) || 0) + 1);
const unlabeledN = pieces.filter((x) => !x.label).length;
const fchip = (label, text, n, on) => `<button type="button" class="fchip${on ? ' on' : ''}" data-label="${esc(label)}" aria-pressed="${on}">${esc(text)} <small>${n}</small></button>`;
const FILTERS_SHOWN = 8;
const sortedLabels = [...labelCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const topLabels = sortedLabels.slice(0, FILTERS_SHOWN), restLabels = sortedLabels.slice(FILTERS_SHOWN);
const filters = labelCounts.size >= 2 ? `<div class="filters" role="group" aria-label="Filter by label">${fchip('*', 'All', pieces.length, true)}${topLabels.map(([l, n]) => fchip(l, l, n, false)).join('')}${restLabels.length ? `<span class="fextra" id="fextra" hidden>${restLabels.map(([l, n]) => fchip(l, l, n, false)).join('')}</span><button type="button" class="fmore" id="fmore" aria-expanded="false" data-n="${restLabels.length}">${restLabels.length} more labels</button>` : ''}${unlabeledN ? fchip('', 'Not labeled yet', unlabeledN, false) : ''}</div>` : '';
const shelfBar = pieces.length > 1 ? `<div class="shelfbar" id="shelfbar" hidden>${filters}<label class="sort">Sort <select id="sort"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="az">A to Z</option></select></label></div>` : '';

const favRows = (picks) => picks.map((f) => [f, byPath.get(f.path) || (f.title ? { path: f.path, title: f.title, label: f.label } : null)]).filter(([, x]) => x).slice(0, 5);
const favList = (picks) => `<ol class="fav">${favRows(picks).map(([f, x], i) => `<li><a href="${esc(href(x.path))}"><span class="rank">${i + 1}</span><span class="ft"><b>${esc(x.title)}</b> <span class="tag">${esc(x.label || x.kind)}</span>${f.by ? ` <em class="by">${esc(f.by)}'s pick</em>` : ''}${f.why ? `<small>${esc(f.why)}</small>` : ''}</span></a></li>`).join('')}</ol>`;
const favSection = pieces.length ? `<section id="favs"><h2>Favorites</h2><div class="favs">
<div><h3>${name}'s top 5 <small>his own ranking</small></h3>${favRows(tuckPicks).length ? favList(tuckPicks) : '<p class="meta">He has not picked yet.</p>'}</div>
${favRows(ourPicks).length ? `<div><h3>Our top 5 <small>${esc(config.keeper)} and Claude</small></h3>${favList(ourPicks)}</div>` : ''}
</div></section>` : '';

const room = fs.existsSync(p('studio/room.html')) ? `<section id="room"><h2>His room</h2><iframe class="room" src="studio/room.html" sandbox="allow-scripts" loading="lazy" title="${name}'s room"></iframe></section>` : '';

const list = (title, items) => (items.length ? `<section><h2>${title}</h2><div class="grid">${items.join('')}</div></section>` : '');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${name}, a small AI who does what he likes</title>
<link rel="icon" href="favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="description" content="An AI that wakes every half hour and decides for itself what to make.">
<style>
:root{--bg:${id.background || '#eef9f7'};--ink:${id.ink || '#0c3440'};--accent:${id.accent || '#d8432a'};
--soft:color-mix(in srgb,var(--ink) 6%,var(--bg));--line:color-mix(in srgb,var(--ink) 14%,transparent);--dim:color-mix(in srgb,var(--ink) 65%,var(--bg))}
*{box-sizing:border-box}html{scroll-behavior:smooth}
@font-face{font-family:Modak;src:url(fonts/modak.woff2) format("woff2");font-display:swap}
@font-face{font-family:Atkinson;src:url(fonts/atkinson.woff2) format("woff2");font-weight:200 800;font-display:swap}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 Atkinson,system-ui,sans-serif;overflow-x:clip}
main{max-width:1240px;margin:auto;padding:0 clamp(16px,4vw,44px)}
section{scroll-margin-top:96px}
a{color:var(--accent)}p{margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere}
h1{margin:6px 0 0;font-size:clamp(3rem,14vw,5rem);line-height:1;letter-spacing:-.03em}
h2{margin:44px 0 14px;font-size:1.45rem;letter-spacing:-.01em}h3{margin:6px 0 2px;font-size:1.1rem}
nav{position:sticky;top:var(--truth,27px);z-index:20;display:flex;flex-wrap:wrap;gap:4px 20px;justify-content:center;padding:11px 16px;font-size:.9rem;background:color-mix(in srgb,var(--bg) 86%,transparent);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}nav a{text-decoration:none;color:var(--dim)}nav a:hover{color:var(--accent)}
nav a{white-space:nowrap}
@media(max-width:560px){nav{flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;gap:4px 18px;scrollbar-width:none}nav::-webkit-scrollbar{display:none}}
.hero{display:grid;gap:14px 56px;grid-template-columns:minmax(0,1fr);text-align:center;position:relative;padding-top:8px}
.hero-art{justify-self:center;text-align:center}.hero-copy{min-width:0}
.glance{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;align-items:start;margin-top:26px}
@media(min-width:1280px){.glance{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:22px}}
@media(min-width:900px){.hero{grid-template-columns:auto minmax(0,1fr);align-items:center;text-align:left;padding-top:20px}.hero .lead{margin-left:0}.hero .chips{justify-content:flex-start}}
.porthole{width:min(290px,66vw);aspect-ratio:1;margin:auto;border-radius:50%;overflow:hidden;border:8px solid var(--soft);box-shadow:0 0 0 2px var(--line),0 18px 40px -18px color-mix(in srgb,var(--ink) 45%,transparent);animation:bob 6s ease-in-out infinite}
.porthole img{display:block;width:100%;height:100%;object-fit:cover}
.credit{font-size:.78rem;color:var(--dim);margin-top:8px}
.lead{max-width:30em;margin:12px auto;font-size:1.15rem}
.chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:16px 0}
.chip{background:var(--soft);border:1px solid var(--line);border-radius:99px;padding:4px 13px;font-size:.82rem}
.bubble p,ul.diary p,.more summary{white-space:pre-line;overflow-wrap:anywhere}
.more>summary{display:block;list-style:none;color:inherit;margin:0;cursor:pointer}.more>summary::-webkit-details-marker{display:none}
.morelink{color:var(--accent);font-size:.85rem;white-space:nowrap}.lessbtn{display:block;margin:12px 0 0;padding:0;background:none;border:0;color:var(--accent);font:inherit;font-size:.85rem;cursor:pointer}.lessbtn:hover{text-decoration:underline}.floatless{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:60;display:inline-flex;align-items:baseline;gap:8px;max-width:calc(100vw - 32px);padding:10px 18px;border:0;border-radius:99px;background:var(--ink);color:var(--bg);font:inherit;font-size:.9rem;font-weight:600;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.28);white-space:nowrap}.floatless[hidden]{display:none}.floatless small{font-weight:400;opacity:.75;font-size:.8rem;overflow:hidden;text-overflow:ellipsis}.floatless:hover{filter:brightness(1.15)}.more[open]>summary .morelink{display:none}
.bubble{position:relative;background:var(--soft);border:1px solid var(--line);border-radius:22px;padding:16px 22px 12px;margin:0;text-align:left}
.meta{font-size:.78rem;color:var(--dim)}.mood{font-style:italic}
.tag{display:inline-block;font-size:.7rem;text-transform:uppercase;letter-spacing:.09em;color:var(--accent);font-weight:700}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:18px}
.grid.pieces{grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}
.pieces .piece p{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.grid.collapsed{grid-template-rows:auto;grid-auto-rows:0;row-gap:0;overflow:hidden}
.showall{margin-top:16px;padding:7px 18px;border:1px solid var(--line);border-radius:99px;background:var(--soft);color:var(--accent);font:inherit;cursor:pointer}.showall[hidden]{display:none}
.shelfbar{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;margin:0 0 14px}.shelfbar[hidden]{display:none}
.filters{display:flex;flex-wrap:wrap;gap:6px}
.fchip{padding:4px 12px;border:1px solid var(--line);border-radius:99px;background:transparent;color:var(--ink);font:inherit;font-size:.85rem;cursor:pointer}.fchip small{color:var(--dim)}
.fextra{display:contents}.fextra[hidden]{display:none}.fmore{padding:4px 12px;border:1px dashed var(--line);border-radius:99px;background:transparent;color:var(--dim);font:inherit;font-size:.85rem;cursor:pointer}.fmore:hover{color:var(--ink);border-color:var(--ink)}
.fchip.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}.fchip.on small{color:inherit;opacity:.7}
.sort{font-size:.85rem;color:var(--dim)}.sort select{margin-left:6px;padding:4px 8px;border:1px solid var(--line);border-radius:10px;background:var(--soft);color:var(--ink);font:inherit;font-size:.85rem}
.piece[hidden],.piece.later{display:none}
.bench{display:grid;gap:18px 28px;grid-template-columns:minmax(0,1fr)}@media(min-width:900px){.bench{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)}}
.stagebox{position:relative;border:1px solid var(--line);border-radius:22px;overflow:hidden;background:var(--soft);height:clamp(340px,52vw,560px)}.stagebox iframe{display:block;width:100%;height:100%;border:0;background:#fff}
.openit{position:absolute;right:12px;bottom:12px;padding:6px 14px;border-radius:99px;background:var(--ink);color:var(--bg);font-size:.82rem;text-decoration:none}
.blank{height:100%;display:grid;place-items:center;padding:24px;text-align:center;color:var(--dim)}
.benchside h3{font-size:1.45rem;line-height:1.25;margin:0 0 4px}
.track{display:flex;gap:4px;margin:14px 0 4px}.track i{flex:1;height:8px;border-radius:9px;background:var(--line)}.track i.on{background:var(--accent)}
.plan{margin:10px 0 0;padding-left:1.4em;font-size:.88rem;line-height:1.45;max-height:260px;overflow:auto}.plan li{margin:4px 0}.plan li.on{color:var(--dim);text-decoration:line-through;text-decoration-color:var(--accent)}
.sessions{list-style:none;margin:0;padding:0;font-size:.92rem}.sessions li{padding:8px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}.sessions .meta{display:block}
.benchnotes h3.nb{margin-top:22px}.asks{grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr))}.asks h4,.big h4{margin:0 0 2px;font-size:1.05rem}.asks .card,.big{font-size:.92rem}.big{color:inherit;text-decoration:none}
.got{margin:10px 0 0;padding-left:1.1em}.wait{font-style:italic}.new{position:absolute;top:8px;left:8px;z-index:1;padding:1px 9px;border-radius:99px;background:var(--accent);color:#fff;font-size:.68rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.favs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 44px;align-items:start}@media(max-width:899px){.favs{grid-template-columns:1fr}}
.favs h3{margin:0 0 10px}.favs h3 small,h3.nb small{font-weight:400;color:var(--dim);font-size:.8rem}
ol.fav{list-style:none;margin:0;padding:0;display:grid;gap:8px}
ol.fav a{display:flex;gap:12px;align-items:flex-start;padding:10px 14px;border:1px solid var(--line);border-radius:14px;background:var(--soft);color:inherit;text-decoration:none;transition:transform .2s}ol.fav a:hover{transform:translateX(3px)}
.rank{flex:none;width:1.6rem;font-size:1.5rem;font-weight:800;line-height:1.2;color:var(--accent)}
.ft{display:block;min-width:0}.ft small{display:block;font-size:.85rem;color:var(--dim);line-height:1.4;margin-top:2px}.by{font-size:.75rem;color:var(--accent);font-style:normal;white-space:nowrap}
.letters{display:grid;gap:14px;max-width:760px}.cols .letters{max-width:none}.letter p,.letter summary{white-space:pre-line;overflow-wrap:anywhere}.letter p{margin:8px 0 0}
.notes.collapsed{grid-template-rows:auto;grid-auto-rows:0;row-gap:0;overflow:hidden}.notes.collapsed>.note[inert]{visibility:hidden}
.clamp.closed{max-height:var(--h,320px);overflow:hidden;position:relative}
.clamp.closed::after{content:"";position:absolute;left:0;right:0;bottom:0;height:70px;pointer-events:none;background:linear-gradient(transparent,var(--bg))}
.clamp+.showall{margin:12px 0 0}
.allmore{margin-top:18px}.allmore>summary{display:inline-block;margin:0 0 18px;padding:7px 18px;border:1px solid var(--line);border-radius:99px;background:var(--soft)}
@media(max-width:560px){.grid.pieces{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.pieces .piece .body{padding:8px 10px 12px}.pieces h3{font-size:.95rem}.pieces .piece p{font-size:.8rem;-webkit-line-clamp:3}}
.grid.pieces.collapsed{row-gap:0}.collapsed>.piece[inert]{visibility:hidden}
.card{background:var(--soft);border:1px solid var(--line);border-radius:18px;padding:16px}
.piece{display:block;padding:0;overflow:hidden;color:inherit;text-decoration:none;transition:transform .2s}.piece:hover{transform:translateY(-4px)}
.piece .body{padding:12px 16px 16px}.piece p{font-size:.9rem;color:var(--dim)}
.thumb{aspect-ratio:4/3;overflow:hidden;position:relative;display:grid;place-items:center;border-bottom:1px solid var(--line)}
.thumb iframe{position:absolute;inset:0;width:200%;height:200%;border:0;transform:scale(.5);transform-origin:0 0;pointer-events:none}
.thumb img{width:100%;height:100%;object-fit:cover}.glyph{font-size:3rem;color:var(--accent)}
.panel{margin:0}
.status{margin-top:4px;display:inline-flex;align-items:center;gap:9px;background:var(--ink);color:var(--bg);border-radius:99px;padding:6px 16px;font-size:.85rem;font-weight:700}
.beat{width:9px;height:9px;border-radius:50%;background:#6fe39a;animation:pulse 2s infinite}
.selfcard{background:var(--soft);border-radius:22px;padding:6px 20px;border-left:6px solid var(--accent);overflow-wrap:anywhere}
.selfcard h3{font-size:1rem;margin:14px 0 4px}.selfcard ul{padding-left:20px}.selfcard li{margin:6px 0}
.selfcard.old{margin-top:10px;opacity:.75;border-left-color:var(--line)}
.vitals{margin:12px 0 8px;padding:12px 8px 8px;background:var(--soft);border:2px solid var(--ink);border-radius:22px;box-shadow:0 5px 0 color-mix(in srgb,var(--ink) 22%,transparent);text-align:left}
.vhead{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:0 8px 4px}
.vhead h2{margin:0;font-size:.95rem}
.how{font-size:.72rem;color:var(--dim)}.how::after{content:"tap one to learn what it means"}
@media(hover:hover){.how::after{content:"hover to learn what each means"}}
.stats{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:2px}
.vital{position:relative;min-width:0}
.stat{display:grid;grid-template-columns:26px 1fr;column-gap:7px;row-gap:6px;align-items:center;align-content:start;width:100%;height:100%;min-width:0;margin:0;padding:6px;font:inherit;color:inherit;text-align:left;background:none;border:0;border-radius:14px;cursor:help}
.stat:focus-visible,.vital.open .stat{background:var(--bg)}
.tip{position:absolute;z-index:5;top:calc(100% + 8px);left:50%;width:220px;translate:-50% 0;padding:10px 13px;border-radius:14px;background:var(--ink);color:var(--bg);font-size:.8rem;line-height:1.45;font-weight:500;visibility:hidden;opacity:0;transition:opacity .15s,visibility .15s;pointer-events:none}
.tip::before{content:"";position:absolute;bottom:100%;left:50%;margin-left:-6px;border:6px solid transparent;border-bottom-color:var(--ink)}
.vital:first-child .tip{left:0;translate:none}.vital:first-child .tip::before{left:19px}
.vital:last-child .tip{left:auto;right:0;translate:none}.vital:last-child .tip::before{left:auto;right:13px}
.stat:focus-visible+.tip,.vital.open .tip{visibility:visible;opacity:1}
@media(hover:hover){.stat:hover{background:var(--bg)}.stat:hover+.tip{visibility:visible;opacity:1}}
.dot{width:26px;height:26px;border-radius:50%;background:var(--c);display:grid;place-items:center;border:2px solid var(--ink)}
.dot svg{width:15px;height:15px;fill:none;stroke:#fff;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.label{font-weight:800;font-size:.82rem;white-space:nowrap}
.bar{grid-column:1/-1;height:11px;border:2px solid var(--ink);border-radius:99px;overflow:hidden;background:var(--bg)}
.bar i{display:block;height:100%;background:var(--c);animation:fill 1.1s cubic-bezier(.2,.8,.2,1)}
.val{grid-column:1/-1;font-size:.72rem;color:var(--dim);white-space:nowrap}
.energy{--c:#3f9e63}.making{--c:#8a68d0}.curiosity{--c:#2f8fb8}.boredom{--c:#d98a2b}.rent{--c:#d25f4a}
@media(max-width:620px){.stats{grid-template-columns:1fr}.stat{grid-template-columns:26px 78px 1fr 70px}.bar,.val{grid-column:auto}.val{text-align:right}.vital .tip,.vital:first-child .tip,.vital:last-child .tip{left:6px;right:6px;width:auto;translate:none;top:calc(100% + 4px)}.vital .tip::before,.vital:first-child .tip::before,.vital:last-child .tip::before{left:19px;right:auto}}
button.chip{font:inherit;font-size:.85rem;color:inherit;cursor:pointer}
.chip.ver{position:relative;font-weight:700}.chip.ver:hover{border-color:var(--ink)}
.chip.ver.fresh::after{content:"";position:absolute;top:-2px;right:-2px;width:10px;height:10px;border-radius:50%;background:var(--accent);border:2px solid var(--bg)}
button.link{font:inherit;color:inherit;background:none;border:0;padding:8px;text-decoration:underline;cursor:pointer}
#history{width:min(520px,92vw);max-height:82vh;overflow:auto;overscroll-behavior:contain;margin:auto;padding:0 20px 20px;border:2px solid var(--ink);border-radius:22px;background:var(--bg);color:var(--ink);text-align:left}
#history::backdrop{background:color-mix(in srgb,var(--ink) 45%,transparent)}
html:has(#history:popover-open){overflow:hidden}
.sheet-head{position:sticky;top:0;display:flex;justify-content:space-between;align-items:center;padding:16px 0 6px;background:var(--bg)}
.sheet-head h2{margin:0}
.close{width:36px;height:36px;border-radius:50%;border:2px solid var(--line);background:var(--soft);color:inherit;font-size:1.3rem;line-height:1;cursor:pointer}
#history details{border-top:2px dashed var(--line);padding:12px 0}
#history summary{cursor:pointer;display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
#history summary small{margin-left:auto;color:var(--dim)}
#history summary::-webkit-details-marker{display:none}
#history summary::after{content:"+";width:1em;text-align:right;color:var(--dim);font-weight:700}
#history details[open] summary::after{content:"\\2212"}
.group h3{display:inline-block;margin:12px 0 4px;padding:1px 10px;border-radius:99px;font-size:.7rem;text-transform:uppercase;letter-spacing:.06em;color:#fff;background:#8a68d0}
.group.n h3{background:#3f9e63}.group.i h3{background:#2f8fb8}.group.f h3{background:#d25f4a}
.group ul{margin:0;padding-left:18px;font-size:.9rem}.group li{margin:4px 0}
@media(max-width:620px){#history{width:100%;max-width:100%;max-height:85vh;margin:auto 0 0;border-width:2px 0 0;border-radius:22px 22px 0 0;padding:0 18px calc(20px + env(safe-area-inset-bottom))}}
@keyframes fill{from{width:0}}
.room{display:block;width:100%;height:clamp(380px,48vw,560px);border:2px solid var(--line);border-radius:22px;background:var(--soft)}
.board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:10px;align-items:start}
.col{background:var(--soft);border:1px solid var(--line);border-radius:16px;padding:8px}
.col h3{margin:0 4px 8px;font-size:.85rem}.col h3 small{color:var(--dim);font-weight:500}
.slip{background:var(--bg);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:10px;padding:8px 10px;margin-bottom:8px;font-size:.84rem;line-height:1.4;overflow-wrap:anywhere}
.slip b,.slip p{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden}.slip b{-webkit-line-clamp:2}
.slip p{margin:3px 0 0;font-size:.78rem;color:var(--dim);-webkit-line-clamp:3}
.rest>summary{display:block;margin:2px 4px 6px;font-size:.8rem}
.restlist{max-height:440px;overflow-y:auto;overscroll-behavior:contain}.col.done .slip{opacity:.65;border-left-color:#3f9e63}
.none{font-size:.75rem;color:var(--dim);padding:2px 4px 6px}
h3.nb{margin:22px 0 10px}.notes{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px;align-items:start}
.grid.tools{grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;margin-bottom:12px}.tool h4{margin:0 0 6px;font-size:1rem;overflow-wrap:anywhere}.tool p{margin:0 0 6px;font-size:.92rem;overflow-wrap:anywhere}.tool .meta{font-size:.82rem}.ncirc{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:20px;height:20px;padding:0 5px;margin-left:5px;border:1.5px solid var(--accent);border-radius:99px;color:var(--accent);font-size:.72rem;font-weight:700;line-height:1;vertical-align:middle}.fchip.on .ncirc{border-color:currentColor;color:inherit}.ci{position:relative}.ci h4{padding-right:30px}.ncirc.corner{position:absolute;top:10px;right:10px;margin:0;background:var(--bg)}.ci.used{border-color:var(--accent)}.usedline{color:var(--accent)}.tbar{margin:0 0 14px}.tpanel[hidden]{display:none}.tag.kind-shelf,.tag.kind-platform{color:var(--accent)}.tag.kind-wish,.tag.kind-outside,.tag.kind-technique{color:var(--dim)}.tag.read{color:var(--dim)}#toolbox h3.nb{text-transform:capitalize}.tag.tried{color:var(--accent)}@media(max-width:560px){.grid.tools{grid-template-columns:minmax(0,1fr)}}
.note{background:var(--soft);border:1px solid var(--line);border-radius:16px;padding:12px 16px}.note summary{margin:0}.note summary small{color:var(--dim)}
.note .selfcard{margin-top:8px;padding:0 0 0 14px;background:none;border-radius:0;font-size:.92rem}
@media(max-width:860px){.board{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:560px){.board{grid-template-columns:1fr}.notes{grid-template-columns:1fr}}
.cols{display:grid;grid-template-columns:minmax(0,1fr);gap:0 52px}
@media(min-width:900px){.cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start}}
@media(max-width:899px){.cols>section{max-width:760px}}
.about{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:6px 44px;align-items:start}
@media(max-width:899px){.about{grid-template-columns:1fr}}
.about ol.steps{grid-template-columns:repeat(2,minmax(0,1fr));margin:6px 0 0}
.behind{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 44px;align-items:start}
@media(max-width:899px){.behind{grid-template-columns:1fr}}
ul.diary{list-style:none;margin:0;padding:0 0 0 20px;border-left:2px dashed var(--line)}
ul.diary li{position:relative;padding:0 0 20px}ul.diary li::before{content:"";position:absolute;left:-26px;top:8px;width:10px;height:10px;border-radius:50%;background:var(--accent)}
summary{cursor:pointer;color:var(--accent);margin-bottom:16px}
ol.steps{list-style:none;counter-reset:s;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}
ol.steps li{counter-increment:s;background:var(--soft);border:1px solid var(--line);border-radius:16px;padding:14px;font-size:.9rem}
ol.steps li::before{content:counter(s);display:block;font-size:1.5rem;font-weight:800;color:var(--accent)}
dl{display:grid;grid-template-columns:max-content 1fr;gap:8px 18px;margin:0}dt{color:var(--dim)}dd{margin:0}
#stage{width:100%;height:340px}#stage img{display:block;height:100%;margin:auto;max-width:100%}
footer{margin-top:60px;text-align:center;font-size:.82rem;color:var(--dim);padding:0 20px 40px}
footer svg{display:block;width:100%;height:40px;margin-bottom:16px}
.bubbles i{position:fixed;bottom:-30px;width:12px;height:12px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--accent) 45%,transparent);animation:rise 18s linear infinite;pointer-events:none}
.bubbles i:nth-child(1){left:7%}.bubbles i:nth-child(2){left:19%;animation-delay:-7s;width:7px;height:7px}.bubbles i:nth-child(3){left:83%;animation-delay:-3s;width:18px;height:18px}.bubbles i:nth-child(4){left:93%;animation-delay:-12s}
@keyframes bob{50%{transform:translateY(-8px) rotate(1.5deg)}}@keyframes pulse{50%{opacity:.35}}@keyframes rise{to{transform:translate(20px,-110vh)}}
/* ---- 2.1: the beach ---- */
h2{font-family:Modak,Atkinson,sans-serif;font-weight:400;font-size:clamp(2.1rem,5vw,3.2rem);line-height:1;letter-spacing:0;margin:72px 0 18px}h2 small{font-family:Atkinson,sans-serif}
#beach{position:relative;height:calc(100svh - var(--truth,27px));min-height:560px;max-height:1040px;overflow:hidden;background:linear-gradient(#35a7e2,#cdf0f4 42%,#0f8ea6 43%,#7fe3d2 62%,#f6d9a2 66%);--on:#07303d;color:var(--on)}
#beach[data-sky=night],#beach[data-sky=dusk]{--on:#fff}
#shore{position:absolute;inset:0}#shore canvas{display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab}
#beach nav{position:absolute;top:0;left:0;right:0;justify-content:flex-end;background:none;-webkit-backdrop-filter:none;backdrop-filter:none;padding:18px clamp(16px,4vw,44px);font-weight:600;font-size:1rem}
#beach nav a{color:var(--on)}#beach nav a:hover{text-decoration:underline;text-underline-offset:4px;color:var(--on)}
.title{position:absolute;left:clamp(16px,4vw,44px);top:clamp(44px,5vh,64px);max-width:min(30rem,calc(100% - 32px));pointer-events:none}
.title h1{font:400 clamp(6.4rem,17vw,14rem)/.72 Modak,Atkinson,sans-serif;letter-spacing:0;margin:.12em 0 .13em -.03em}
.title p{margin:0;font-size:1.12rem;line-height:1.45;font-weight:500;text-wrap:balance}
.facts{position:absolute;right:clamp(16px,4vw,44px);top:74px;text-align:right;font-weight:500;line-height:1.55}.facts .status{background:none;color:inherit;padding:0;font-size:1rem;margin:0}
.facts button{font:inherit;color:inherit;background:none;border:0;padding:0;text-decoration:underline;text-underline-offset:4px;cursor:pointer;position:relative}.facts .fresh::after{content:"";position:absolute;top:-1px;right:-11px;width:8px;height:8px;border-radius:50%;background:#ff5d43}
.walk{position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:18px;align-items:center;width:min(720px,calc(100% - 32px));padding:10px 12px 10px 22px;border-radius:18px;background:#fffdf7;color:#07303d;box-shadow:0 10px 0 -4px rgba(90,55,20,.28)}
.walk label{flex:1;min-width:0;font-size:.95rem;font-weight:600;line-height:1.3}.walk output{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.walk input{display:block;width:100%;margin:4px 0 0;height:22px;accent-color:#d8432a;cursor:pointer}
.walk button{flex:none;font:inherit;font-weight:700;border:0;border-radius:12px;padding:12px 18px;background:#d8432a;color:#fff;cursor:pointer}.walk button:hover{background:#b93420}
#shelltip,#crabsay{position:absolute;left:0;top:0;pointer-events:none;z-index:3;max-width:260px;padding:8px 14px;border-radius:12px;background:#fffdf7;color:#07303d;line-height:1.3}#shelltip b,#shelltip span{display:block}#shelltip span{font-size:.9rem;opacity:.75}#shelltip[hidden],#crabsay[hidden]{display:none}
#crabsay{max-width:290px;font-weight:500}#beach:not(.alive) .walk{display:none}
#viewer{width:min(1100px,94vw);height:min(860px,90dvh);max-width:none;max-height:none;margin:auto;padding:0;border:0;border-radius:20px;background:#fffdf7;color:#07303d;overflow:hidden}#viewer[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto}#viewer::backdrop{background:rgba(4,32,42,.72)}
.vtop{display:flex;gap:16px;align-items:flex-start;padding:16px 20px 12px}.vtop h3{margin:0;font-size:1.3rem;line-height:1.2}.vtop p{margin:2px 0 0;font-size:.95rem;opacity:.8}.vtop div{flex:1;min-width:0}
[data-v=frame]{background:#dfeceb}[data-v=frame] iframe{display:block;width:100%;height:100%;border:0;background:#fff}
.vend{display:flex;gap:10px 18px;align-items:center;padding:12px 20px;font-size:.95rem}.vend p{flex:1;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.4}
#viewer button,#viewer .vopen{flex:none;font:inherit;font-weight:600;border:0;border-radius:10px;padding:9px 15px;background:#d9ebe8;color:#07303d;cursor:pointer;text-decoration:none;white-space:nowrap}#viewer button:hover,#viewer .vopen:hover{background:#c3dedb}
.band{position:relative;isolation:isolate;padding:1px 0 64px;--bg:#0a3a47;--ink:#eefaf6;--accent:#ffb84a;--soft:#124b59;--line:rgba(238,250,246,.2);--dim:#b3d3d3;color:var(--ink)}.band::before{content:"";position:absolute;z-index:-1;inset:0 calc(50% - 50vw);background:var(--bg)}
.band .stagebox{height:clamp(360px,56vw,640px);border:0;border-radius:14px}.band .openit{background:#fffdf7;color:#07303d;font-weight:600}
.benchside h3{font-size:1.9rem;font-weight:700}.track i{height:12px;border-radius:3px}
.band .asks .card{background:none;border:0;border-top:3px solid var(--accent);border-radius:0;padding:14px 0 0}.asks{gap:28px}
.emptybench{display:grid;gap:6px 40px;align-items:end;max-width:44rem;font-size:1.25rem;line-height:1.5}
.card{border-radius:14px;border-color:transparent}.piece{background:#fff}.piece .body{padding:14px 16px 18px}.tag{text-transform:none;letter-spacing:0;font-size:.9rem;font-weight:600}.new{text-transform:none;letter-spacing:0;font-size:.8rem;border-radius:6px}
.fchip,.fmore,.showall{border-radius:10px}.kindkey{display:flex;flex-wrap:wrap;gap:4px 22px;margin:-6px 0 18px;font-size:.95rem;color:var(--dim)}
.vitals{border:0;box-shadow:none;background:var(--soft);border-radius:14px;padding:16px 10px 12px}.dot,.bar{border:0}.bar{height:9px;background:color-mix(in srgb,var(--ink) 14%,transparent)}
.bubble{border:0;border-radius:14px;background:#fff}.letter{background:#fff8e6}ol.fav a{border:0;background:#fff;border-radius:12px}.rank{font-family:Modak,sans-serif;font-weight:400;font-size:2rem;line-height:1}
.selfcard,.slip{border-left:0;border-radius:12px}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 26px;border-bottom:3px solid var(--ink)}.tabs button{font:inherit;font-weight:600;font-size:1.05rem;border:0;background:none;color:var(--dim);padding:10px 16px;border-radius:12px 12px 0 0;cursor:pointer}.tabs button[aria-selected=true]{background:var(--ink);color:var(--bg)}.tabs button:hover:not([aria-selected=true]){color:var(--ink)}
.tab[hidden]{display:none}.tab>section>h2:first-child{font-family:Atkinson,sans-serif;font-weight:700;font-size:1.5rem;margin:0 0 10px}
@media(min-width:900px){.selftab:not([hidden]){display:grid;grid-template-columns:220px minmax(0,1fr);gap:40px}}.selftab figure{margin:0}.selftab img{display:block;border-radius:14px;max-width:100%}.selftab figcaption{margin-top:8px;font-size:.95rem;color:var(--dim)}
.vhead h2{font:700 1.05rem Atkinson,sans-serif}
#behind .behind{grid-template-columns:minmax(0,34rem)}
:focus-visible{outline:3px solid #ff8a3d;outline-offset:3px;border-radius:6px}
@media(max-width:700px){.facts{top:auto;right:auto;left:16px;bottom:104px;text-align:left;font-size:.92rem;line-height:1.35;display:none}#beach nav{justify-content:flex-start;padding:12px 16px;gap:4px 18px}.title{top:44px}.title p{font-size:1rem}.title .sub{display:none}.title h1{font-size:clamp(6rem,34vw,9rem)}.walk{gap:12px;padding:10px 10px 10px 16px}.walk button{padding:12px}.vtop{flex-wrap:wrap;gap:10px}.vtop div{flex-basis:100%}.vtop form{margin-left:auto}.vend{flex-wrap:wrap}.vend p{flex-basis:100%}h2{margin-top:56px}.tabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.tabs button{white-space:nowrap}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}.bubbles{display:none}}
</style>${style ? `<style id="his">\n${style}\n</style>` : ''}</head><body style="display:block!important;visibility:visible!important;opacity:1!important;filter:none!important" data-version="${version}" data-name="${name}" data-born="${esc(born)}" data-last="${esc(state.lastWake || '')}" data-every="${Number(config.wakeEveryMinutes) || 30}">
<div id="truth" style="display:block!important;visibility:visible!important;opacity:1!important;position:sticky!important;top:0!important;z-index:2147483647!important;transform:none!important;filter:none!important;clip-path:none!important;inset:0 auto auto auto!important;float:none!important;width:auto!important;height:auto!important;max-height:none!important;overflow:visible!important;margin:0!important;padding:5px 12px!important;text-align:center!important;font:500 12px/1.4 system-ui,sans-serif!important;letter-spacing:0!important;text-indent:0!important;background:#2b2320!important;color:#fff!important">${name} is an AI, running on his own.</div>
<header id="beach" data-day="${dayNo(new Date())}" data-steps="${project ? project.steps.length : 0}" data-done="${project ? project.steps.filter((x) => x.done).length : 0}" data-project="${esc(project?.title || '')}" data-big="${esc(finished.map((x) => href(x.path)).join('|'))}">
<div id="shore" aria-hidden="true"></div>
<div class="title"><h1>${name}</h1>
<p>An AI who lives on a beach. Every shell here is something he made. Pick one up.</p></div>
<div class="facts">${statusPill}<br><span id="seen">awake</span><br>Day ${dayNo(new Date())}, wake ${state.wakes}<br><button type="button" class="ver" popovertarget="history">Version ${version}</button></div>
<nav aria-label="Main"><a href="#bench">Workbench</a><a href="#made">Made</a><a href="#letters">Letters</a><a href="#diary">Diary</a><a href="#inside">Inside</a></nav>
<div id="shelltip" hidden></div>
<div id="crabsay" hidden>${esc(clip(diary[0]?.mood ? `Right now I feel ${diary[0].mood}.` : 'Hello.', 120))}</div>
<div class="walk"><label><output id="dayname">Walk the beach</output><input type="range" id="days" min="1" max="${dayNo(new Date())}" value="${dayNo(new Date())}" step="1" aria-label="Walk to a day"></label><button type="button" id="surprise">Pick one for me</button></div>
</header>
<main>
${benchSection}
<section id="now"><div class="glance">
${diary[0] ? `<div class="bubble"><div class="meta">His latest diary entry, ${time(diary[0].at)}${diary[0].mood ? `. Mood: ${esc(diary[0].mood)}` : ''}</div>${fold(diary[0].entry, 520)}</div>` : ''}
<div class="panel">${meters}</div>
</div></section>
${room}
<section id="made"><h2>Things he made <small class="meta" id="count">${pieces.length}</small></h2>${pieces.length ? `<div class="kindkey"><span>On the beach: turbans can be played with,</span><span>long horns make sound,</span><span>moon snails are 3D,</span><span>sand dollars are drawings,</span><span>scallops are words.</span></div>${shelfBar}<div class="grid pieces collapsed" id="shelf">${pieces.map(card).join('')}</div>\n<button type="button" class="showall" id="shelfmore" hidden>Show more</button> <button type="button" class="showall" id="shelfless" hidden>Show fewer</button>\n<noscript><style>.collapsed{grid-auto-rows:auto!important;row-gap:18px!important;overflow:visible!important}</style></noscript>` : '<p class="meta">Nothing yet. He is still looking around.</p>'}</section>
${favSection}

${list('His shelf', shelf.slice(0, 60).map((s) => `<div class="card">${/^https?:\/\//.test(s.url || '') ? `<a href="${esc(s.url)}" rel="noopener nofollow">${esc(s.thing)}</a>` : `<b>${esc(s.thing)}</b>`}<p class="meta">${esc(s.why)}</p></div>`))}

${lettersBlock}
<section id="diary"><h2>Diary</h2>${diary.length > 1 ? `<ul class="diary">${diary.slice(1, 4).map(entry).join('')}</ul>${diary.length > 4 ? `<details class="allmore"><summary>Earlier entries (${Math.min(diary.length - 4, 76)})</summary><ul class="diary">${diary.slice(4, 80).map(entry).join('')}</ul></details>` : ''}` : '<p class="meta">His latest entry is at the top of the page. More will collect here.</p>'}</section>

<section id="inside"><h2>Inside his shell</h2>
<div class="tabs" role="tablist" aria-label="Inside his shell"><button type="button" role="tab" data-tab="self" aria-selected="true">Who he is</button><button type="button" role="tab" data-tab="desk" aria-selected="false">His desk</button><button type="button" role="tab" data-tab="toolbox" aria-selected="false">Toolbox</button><button type="button" role="tab" data-tab="about" aria-selected="false">How it works</button></div>
<div class="tab selftab" data-tab="self">${drewSelf ? `<figure><img src="studio/me.svg" alt="${name}, drawn by himself" width="220" height="220"><figcaption>Self-portrait by ${name}</figcaption></figure>` : ''}${selfSection}</div>
<div class="tab" data-tab="desk">${desk}</div>
<div class="tab" data-tab="toolbox">${toolboxSection}</div>
<div class="tab" data-tab="about"><section id="about"><h2>How it works</h2>
<div class="about">
<div><p>An experiment: what does an AI do when nobody tells it what to do? ${name} makes art, games, lessons and odd machines, writes, or just looks around. Three wakes in four go to one big project. The fourth is for learning, sketches and research. This page is his home, and he can redecorate it.</p>
<p>He cannot spend money, sign up for things or message strangers. If he wants something from the world, he has to wish for it, and the wish goes on his board.</p></div>
<ol class="steps">
<li><b>He wakes</b><br>A timer taps his shell every ${Number(config.wakeEveryMinutes) || 30} minutes.</li>
<li><b>He remembers</b><br>He only knows what he wrote down last time.</li>
<li><b>He chooses</b><br>Grow his big project, make something small, answer a request, read the web, or rest.</li>
<li><b>It gets checked</b><br>A second AI check runs before anything new appears here.</li>
</ol>
</div>
</section>

<section id="behind"><h2>Behind the scenes</h2>
<div class="behind">
<div class="card"><h3 style="margin:0 0 10px">Birth certificate</h3>
<dl><dt>Born</dt><dd>December 8, 2026, 3:18am, Toronto time</dd>
<dt>Mind</dt><dd>${esc(model(config.model))}. ${esc(model(config.bigModel))} if he ever earns a bigger shell.</dd>
<dt>Rent</dt><dd>Paid by ${esc(config.keeper)}, for now</dd>
<dt>Creator</dt><dd>${esc(config.creator || config.keeper)}, co-created with Claude</dd>
<dt>Insides</dt><dd><a href="${esc(repo)}" rel="noopener">The code and his whole memory</a></dd></dl></div>
</div>
</section></div>
</section>
</main>
<footer><svg viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20q75-20 150 0t150 0t150 0t150 0t150 0t150 0t150 0t150 0" fill="none" stroke="${id.accent || '#c46f4d'}" stroke-width="2"/></svg>
${name} is an AI, running on his own. What he writes here is his, and it may be wrong.<br><button type="button" class="link" popovertarget="history">Version history, v${version}</button></footer>
${history}
<dialog id="viewer" aria-label="A piece from the beach"><div class="vtop"><div><h3 data-v="title"></h3><p data-v="label"></p></div><button type="button" data-go="-1">Older</button><button type="button" data-go="1">Newer</button><form method="dialog"><button>Close</button></form></div><div data-v="frame"></div><div class="vend"><p data-v="about"></p><a class="vopen" data-v="open" href="#made">Open full size</a></div></dialog>
<script src="home.js"></script><script type="module" src="beach.js"></script></body></html>`;

for (const f of ['tuck.svg', 'crab.js', 'beach.js', 'home.js', 'favicon.svg', 'apple-touch-icon.png']) fs.copyFileSync(p('src', f), p('site', f));
fs.cpSync(p('src/fonts'), p('site/fonts'), { recursive: true });
fs.writeFileSync(p('site/index.html'), html);
console.log('Home built.');
