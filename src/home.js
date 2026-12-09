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

const badge = document.querySelector('.chip.ver');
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

// The shelf shows one row of his work. The button opens the rest, and hides itself if everything already fits.
const shelf = document.getElementById('shelf');
const more = document.getElementById('shelfmore');
if (shelf && more) {
  const fit = () => {
    const cards = [...shelf.children];
    const closed = shelf.classList.contains('collapsed');
    const extra = cards.filter((c) => c.offsetTop > cards[0].offsetTop + 4);
    more.hidden = extra.length === 0;
    more.textContent = closed ? `Show all ${cards.length}` : 'Show fewer';
    more.setAttribute('aria-expanded', String(!closed));
    cards.forEach((c) => { c.inert = closed && extra.includes(c); });
  };
  more.addEventListener('click', () => {
    shelf.classList.toggle('collapsed');
    fit();
    if (shelf.classList.contains('collapsed')) document.getElementById('made').scrollIntoView({ behavior: 'smooth' });
  });
  window.addEventListener('resize', fit);
  fit();
}
