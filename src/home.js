// Live "awake" and "next wake" labels, tap-to-explain vitals, and a dot when there is a new version.
// No network. The only thing stored is the last version number this browser saw.
const data = document.body.dataset;
const every = Number(data.every) || 30;
const last = Date.parse(data.last || '');
const ago = (ms) => {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};
function tick() {
  const now = Date.now();
  const seen = document.getElementById('seen');
  const next = document.getElementById('next');
  if (seen && last) seen.textContent = `awake ${ago(now - last)}`;
  if (next && last) {
    const left = every - ((now / 60000) % every);
    const who = data.name || 'Tuck';
    if (now - last > every * 3 * 60000) next.textContent = `${who} is sleeping longer than usual`;
    else if (every - left < 2 && now - last > 3 * 60000) next.textContent = `${who} is waking up. Refresh in a minute`;
    else next.textContent = `${who} is napping. Wakes in about ${Math.ceil(left)} min`;
  }
}
for (const t of document.querySelectorAll('time[datetime]')) {
  t.textContent = new Date(t.dateTime).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
tick();
setInterval(tick, 20000);

const vitals = [...document.querySelectorAll('.vital')];
const closeVitals = (except) => vitals.forEach((v) => v !== except && v.classList.remove('open'));
for (const v of vitals) v.querySelector('.stat').addEventListener('click', () => { closeVitals(v); v.classList.toggle('open'); });
document.addEventListener('click', (e) => { if (!e.target.closest('.vital')) closeVitals(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeVitals(); document.activeElement?.blur?.(); } });

const badge = document.querySelector('.ver');
const remember = () => { try { localStorage.setItem('tuck-version', data.version); } catch {} };
try {
  const before = localStorage.getItem('tuck-version');
  if (!before) remember();
  else if (before !== data.version) badge?.classList.add('fresh');
} catch {}
document.getElementById('history')?.addEventListener('toggle', (e) => {
  if (e.newState === 'open') { badge?.classList.remove('fresh'); remember(); }
});

// Every piece gets a live preview, but only while it is near the screen, so a long shelf stays light.
const frames = [...document.querySelectorAll('.thumb iframe[data-src]')];
if ('IntersectionObserver' in window) {
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const f = e.target;
      if (e.isIntersecting) { if (f.getAttribute('src') !== f.dataset.src) f.setAttribute('src', f.dataset.src); }
      else if (f.getAttribute('src')) f.setAttribute('src', 'about:blank');
    }
  }, { rootMargin: '300px' });
  frames.forEach((f) => watch.observe(f));
} else frames.forEach((f) => f.setAttribute('src', f.dataset.src));

// The shelf shows one row of his work. Sort and label filters reorder it, the button opens the rest.
const shelf = document.getElementById('shelf');
const more = document.getElementById('shelfmore');
const less = document.getElementById('shelfless');
const STEP = 24;
if (shelf && more) {
  const all = [...shelf.children];
  const bar = document.getElementById('shelfbar');
  const count = document.getElementById('count');
  const view = { sort: 'new', label: '*', limit: STEP };
  const order = {
    new: (a, b) => b.dataset.at.localeCompare(a.dataset.at),
    old: (a, b) => a.dataset.at.localeCompare(b.dataset.at),
    az: (a, b) => a.dataset.name.localeCompare(b.dataset.name),
  };
  const fit = () => {
    // In the order they stand on the page, 24 at a time.
    const cards = [...shelf.children].filter((c) => !c.hidden);
    const closed = shelf.classList.contains('collapsed');
    cards.forEach((c, i) => c.classList.toggle('later', i >= view.limit));
    const on = cards.slice(0, view.limit);
    const extra = on.filter((c) => c.offsetTop > on[0].offsetTop + 4);
    const left = cards.length - on.length;
    more.hidden = closed ? extra.length === 0 : left === 0;
    more.textContent = closed ? `Show more of ${cards.length}` : `Show ${Math.min(STEP, left)} more, ${left} left`;
    if (less) less.hidden = closed;
    more.setAttribute('aria-expanded', String(!closed));
    all.forEach((c) => { c.inert = closed && extra.includes(c); });
    if (count) count.textContent = cards.length === all.length ? String(all.length) : `${cards.length} of ${all.length}`;
  };
  const show = () => {
    all.forEach((c) => { c.hidden = view.label !== '*' && c.dataset.label !== view.label; });
    all.slice().sort(order[view.sort]).forEach((c) => shelf.appendChild(c));
    view.limit = STEP;
    fit();
  };
  if (bar) {
    bar.hidden = false;
    bar.addEventListener('change', (e) => { if (e.target.id === 'sort') { view.sort = e.target.value; show(); } });
    bar.addEventListener('click', (e) => {
      const toggle = e.target.closest('.fmore');
      if (toggle) {
        const extra = document.getElementById('fextra');
        const open = extra.hidden;
        extra.hidden = !open;
        if (!open && extra.querySelector('.fchip.on')) bar.querySelector('.fchip[data-label="*"]').click();
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? 'Fewer labels' : `${toggle.dataset.n} more labels`;
        return;
      }
      const chip = e.target.closest('.fchip');
      if (!chip) return;
      view.label = chip.dataset.label;
      bar.querySelectorAll('.fchip').forEach((c) => { const on = c === chip; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
      show();
    });
  }
  more.addEventListener('click', () => {
    if (shelf.classList.contains('collapsed')) shelf.classList.remove('collapsed');
    else view.limit += STEP;
    fit();
  });
  less?.addEventListener('click', () => {
    shelf.classList.add('collapsed');
    view.limit = STEP;
    fit();
    document.getElementById('made').scrollIntoView({ behavior: 'smooth' });
  });
  window.addEventListener('resize', fit);
  fit();
}

// The notebook shows one row, and the button opens the rest.
const notes = document.getElementById('notes');
const notesMore = document.getElementById('notesmore');
if (notes && notesMore) {
  const fitNotes = () => {
    const cards = [...notes.children];
    const closed = notes.classList.contains('collapsed');
    const extra = cards.filter((c) => c.offsetTop > cards[0].offsetTop + 4);
    notesMore.hidden = extra.length === 0;
    notesMore.textContent = closed ? `Show all ${cards.length} notes` : 'Show fewer';
    notesMore.setAttribute('aria-expanded', String(!closed));
    cards.forEach((c) => { c.inert = closed && extra.includes(c); });
  };
  notesMore.addEventListener('click', () => {
    notes.classList.toggle('collapsed');
    fitNotes();
    if (notes.classList.contains('collapsed')) notes.closest('section').scrollIntoView({ behavior: 'smooth' });
  });
  window.addEventListener('resize', fitNotes);
  fitNotes();
}

// "Who he says he is" is as tall as the diary beside it, with a button for the rest.
const selfBox = document.getElementById('selfbox');
const selfMore = document.getElementById('selfmore');
const diarySec = document.getElementById('diary');
if (selfBox && selfMore) {
  const fitSelf = () => {
    const closed = selfBox.classList.contains('closed');
    if (closed) {
      selfMore.hidden = false;
      const wide = matchMedia('(min-width: 900px)').matches && diarySec;
      selfBox.style.setProperty('--h', '200px');
      const sec = selfBox.closest('section');
      const room = wide ? diarySec.getBoundingClientRect().bottom - sec.getBoundingClientRect().bottom : 120;
      selfBox.style.setProperty('--h', `${Math.max(260, Math.min(900, 200 + room))}px`);
    }
    const tall = selfBox.firstElementChild.scrollHeight > selfBox.clientHeight + 4 || !closed;
    selfMore.hidden = !tall;
    selfMore.textContent = closed ? 'Read all of it' : 'Show less';
    selfMore.setAttribute('aria-expanded', String(!closed));
  };
  selfMore.addEventListener('click', () => {
    selfBox.classList.toggle('closed');
    fitSelf();
    if (selfBox.classList.contains('closed')) selfBox.closest('section').scrollIntoView({ behavior: 'smooth' });
  });
  window.addEventListener('resize', fitSelf);
  if (diarySec && 'ResizeObserver' in window) new ResizeObserver(fitSelf).observe(diarySec);
  fitSelf();
}

// The "Tuck is an AI" bar sticks to the top, and the menu sits just under it.
const truth = document.getElementById('truth');
if (truth) {
  const place = () => document.documentElement.style.setProperty('--truth', `${truth.offsetHeight}px`);
  window.addEventListener('resize', place);
  place();
}

// Every folded text gets a way back: a Show less button at the end of what it opened.
document.querySelectorAll('details.more, details.allmore').forEach((d) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'lessbtn';
  b.textContent = d.classList.contains('more') ? 'Show less' : 'Show fewer';
  b.addEventListener('click', () => {
    d.open = false;
    if (d.getBoundingClientRect().top < 60) d.scrollIntoView({ block: 'center' });
  });
  d.appendChild(b);
});

// Toolbox: one row of categories, the chosen one shows its tools.
(() => {
  const bar = document.getElementById('tbar');
  if (!bar) return;
  const panels = [...document.querySelectorAll('.tpanel')];
  const pick = (id) => {
    panels.forEach((x) => { x.hidden = x.dataset.cat !== id; });
    bar.querySelectorAll('.tchip').forEach((c) => { const on = c.dataset.cat === id; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
  };
  bar.addEventListener('click', (e) => {
    const toggle = e.target.closest('.fmore');
    if (toggle) {
      const extra = document.getElementById('textra');
      const open = extra.hidden;
      extra.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Fewer categories' : `${toggle.dataset.n} more categories`;
      return;
    }
    const chip = e.target.closest('.tchip');
    if (chip) pick(chip.dataset.cat);
  });
})();

// A floating way back: while you are deep inside something that was opened, a pill follows you
// and closes it, so you never have to scroll to the end to find the button.
(() => {
  const lessOf = (d) => d.querySelector(':scope > .lessbtn');
  const where = (el) => { const h = el.closest('section')?.querySelector('h2'); return (h?.childNodes[0]?.textContent || '').trim().toLowerCase(); };
  const regions = [];
  if (shelf && less) regions.push({ box: shelf, ctl: less, open: () => !shelf.classList.contains('collapsed') && !less.hidden, label: 'things he made' });
  if (notes && notesMore) regions.push({ box: notes, ctl: notesMore, open: () => !notes.classList.contains('collapsed') && !notesMore.hidden, label: 'his notes' });
  if (selfBox && selfMore) regions.push({ box: selfBox, ctl: selfMore, open: () => !selfBox.classList.contains('closed') && !selfMore.hidden, label: 'who he says he is' });
  document.querySelectorAll('details.more, details.allmore').forEach((d) => {
    const ctl = lessOf(d);
    if (ctl) regions.push({ box: d, ctl, open: () => d.open, label: where(d) });
  });
  if (!regions.length) return;
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'floatless';
  pill.hidden = true;
  document.body.appendChild(pill);
  let current = null;
  let queued = false;
  const update = () => {
    queued = false;
    const vh = window.innerHeight;
    const hits = regions.filter((r) => {
      if (!r.open()) return false;
      const box = r.box.getBoundingClientRect();
      const ctl = r.ctl.getBoundingClientRect();
      return box.top < vh * 0.35 && box.bottom > 0 && ctl.top > vh - 8;
    });
    // When regions sit inside each other, offer the outermost one.
    hits.sort((a, b) => a.box.getBoundingClientRect().top - b.box.getBoundingClientRect().top || b.box.offsetHeight - a.box.offsetHeight);
    current = hits[0] || null;
    if (!current) { pill.hidden = true; return; }
    pill.innerHTML = '';
    pill.append('Show fewer');
    if (current.label) { const s = document.createElement('small'); s.textContent = current.label; pill.append(s); }
    pill.setAttribute('aria-label', `Show fewer${current.label ? `: ${current.label}` : ''}`);
    pill.hidden = false;
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  pill.addEventListener('click', () => { if (current) current.ctl.click(); queue(); });
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  document.addEventListener('click', () => setTimeout(queue, 50));
  document.addEventListener('toggle', queue, true);
  queue();
})();

// Inside his shell: one thing at a time. A link to any of them opens the right one.
(() => {
  const box = document.getElementById('inside');
  if (!box) return;
  const tabs = [...box.querySelectorAll('[role=tab]')], panes = [...box.querySelectorAll('.tab')];
  const pick = (id) => {
    tabs.forEach((t) => { const on = t.dataset.tab === id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    panes.forEach((x) => { x.hidden = x.dataset.tab !== id; });
    window.dispatchEvent(new Event('resize'));
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(t.dataset.tab));
    t.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; pick(n.dataset.tab); n.focus(); } });
  });
  const follow = () => { const el = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); const pane = el && el.closest('.tab'); if (pane) { pick(pane.dataset.tab); el.scrollIntoView(); } };
  pick('self');
  window.addEventListener('hashchange', follow);
  follow();
})();
