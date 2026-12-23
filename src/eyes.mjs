// Tuck's eyes: opens one studio file in the machine's Chrome, taps it if asked, and takes a photo.
// The page is his own untested code, so Chrome keeps its sandbox, gets no secrets, has no network,
// and talks to us over a pipe (no open port). No dependencies.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const VIEW = { width: 640, height: 640 };
const PAGE = 'http://studio.invalid/piece';
const CSP = "default-src 'self' 'unsafe-inline' data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'";
const LIB = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'lib');
// His ears. Runs in the page before his code: anything sent to the speakers is also sent to a meter,
// read 20 times a second. Nothing is recorded beyond these numbers.
const EARS = `(() => {
  if (!window.AudioNode) return;
  const plug = AudioNode.prototype.connect, meters = new Map(), log = [];
  const born = performance.now();
  AudioNode.prototype.connect = function (to, ...rest) {
    try {
      if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) {
        let m = meters.get(this.context);
        if (!m) { m = this.context.createAnalyser(); m.fftSize = 4096; m.smoothingTimeConstant = 0; m.minDecibels = -90; m.maxDecibels = -10; meters.set(this.context, m); }
        plug.call(this, m);
      }
    } catch {}
    return plug.call(this, to, ...rest);
  };
  setInterval(() => {
    for (const [ctx, m] of meters) {
      if (ctx.state !== 'running' || log.length > 400) continue;
      const wave = new Float32Array(m.fftSize), notes = new Uint8Array(m.frequencyBinCount);
      m.getFloatTimeDomainData(wave); m.getByteFrequencyData(notes);
      let sum = 0, peak = 0; for (const v of wave) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
      log.push({ t: performance.now() - born, rms: Math.sqrt(sum / wave.length), peak, notes, hz: ctx.sampleRate / m.fftSize });
    }
  }, 50);
  window.__ears = log;
})()`;
// Turns the readings into a picture and a sentence.
const HEAR = `(() => {
  const log = window.__ears || [];
  const loud = log.filter((f) => f.rms > 0.0005);
  if (!loud.length) return null;
  const from = loud[0].t, last = log[log.length - 1], frames = log.filter((f) => f.t >= from - 100);
  const W = 640, H = 320, c = document.createElement('canvas'); c.width = W; c.height = H + 60;
  const g = c.getContext('2d'); g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H + 60);
  const LO = Math.log2(55), HI = Math.log2(7040), w = W / frames.length;
  frames.forEach((f, i) => {
    for (let y = 0; y < H; y += 2) {
      const hz = 2 ** (HI - (y / H) * (HI - LO)), v = f.notes[Math.round(hz / f.hz)] / 255;
      if (v > 0.05) { g.fillStyle = 'hsl(' + (260 - v * 220) + ' 90% ' + Math.round(10 + v * 60) + '%)'; g.fillRect(i * w, y, w + 1, 2); }
    }
    g.fillStyle = '#9fd3c7'; const h = Math.min(56, f.rms * 200); g.fillRect(i * w, H + 60 - h, w + 1, h);
  });
  g.fillStyle = '#fff'; g.font = '11px sans-serif';
  for (const [hz, n] of [[110, 'A2'], [220, 'A3'], [440, 'A4'], [880, 'A5'], [1760, 'A6'], [3520, 'A7']]) { const y = H * (HI - Math.log2(hz)) / (HI - LO); g.globalAlpha = .25; g.fillRect(0, y, W, 1); g.globalAlpha = 1; g.fillText(n + ' ' + hz + ' Hz', 4, y - 3); }
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const tally = {};
  for (const f of loud) { let b = 0; for (let k = 2; k < f.notes.length; k++) if (f.notes[k] > f.notes[b]) b = k; if (f.notes[b] < 60) continue; const m = Math.round(69 + 12 * Math.log2(b * f.hz / 440)); if (m < 12) continue; const n = NAMES[m % 12] + (Math.floor(m / 12) - 1); tally[n] = (tally[n] || 0) + 1; }
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
  const db = (v) => Math.round(20 * Math.log10(Math.max(v, 1e-5)));
  const avg = db(Math.sqrt(loud.reduce((s, f) => s + f.rms * f.rms, 0) / loud.length)), peak = Math.max(...log.map((f) => f.peak));
  const secs = (last.t - from) / 1000, quiet = Math.round(100 * (1 - loud.length / frames.length));
  return { picture: c.toDataURL('image/jpeg', .8).split(',')[1], seconds: secs.toFixed(1),
    words: 'Average loudness ' + avg + ' dB (' + (avg < -45 ? 'very quiet, many people would miss it' : avg < -30 ? 'soft' : avg < -12 ? 'comfortable' : 'loud') + ')' + (peak > 0.99 ? ', and it clips, so it will crackle: lower the volume' : '') + '. Strongest notes: ' + (top.join(', ') || 'none clear, more like noise') + '. Silent for ' + quiet + '% of the time.' + (secs - (loud[loud.length - 1].t - from) / 1000 > 1 ? ' It had stopped before the end.' : ' Still sounding at the end.') };
})()`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// With `root` the file is a page of a built site: it and its neighbours in that folder are served, nothing else.
function sitePage(root, url) {
  const u = new URL(url);
  if (u.origin !== new URL(PAGE).origin) return null;
  const file = path.resolve(root, '.' + decodeURIComponent(u.pathname));
  if (!file.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(file) || !fs.lstatSync(file).isFile()) return null;
  const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[path.extname(file)] || 'text/plain';
  return { type, body: fs.readFileSync(file) };
}

// The shelf of libraries, the one thing a studio page may load. Nothing outside that folder is ever served.
function libPage(url) {
  const u = new URL(url);
  const file = path.resolve(LIB, '.' + decodeURIComponent(u.pathname.slice('/lib'.length)));
  if (!file.startsWith(LIB + path.sep) || !fs.existsSync(file) || !fs.lstatSync(file).isFile()) return null;
  return { type: { '.js': 'text/javascript', '.json': 'application/json' }[path.extname(file)] || 'text/plain', body: fs.readFileSync(file) };
}

export async function look(file, taps = [], { chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome', timeoutMs = 40000, root, tall = 0, waitMs = 0, listen = false, keys = [], frames = 1 } = {}) {
  const svg = /\.svg$/i.test(file);
  const source = fs.readFileSync(file, 'utf8');
  const body = svg || root ? source : `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n${source}`;
  const start = root ? new URL(path.relative(root, file).split(path.sep).join('/'), PAGE).href : PAGE;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'eyes-'));
  const proc = spawn(chrome, [
    '--headless', '--remote-debugging-pipe', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check',
    // Newer Chrome only draws WebGL without a graphics card when asked to. Without these, his 3D pages are blank to him.
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--mute-audio', '--disable-background-networking', '--disable-component-update', '--disable-sync',
    // Belt and braces: every request is also refused below.
    '--proxy-server=127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND',
    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    // Keeps framed pieces in the same process, so their requests are intercepted too.
    '--disable-features=IsolateSandboxedIframes', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], env: { PATH: '/usr/bin:/bin', HOME: home, LANG: 'C.UTF-8' }, detached: true });

  const errors = [];
  const waiting = new Map();
  let id = 0, buffer = '', session, loaded;
  const whenLoaded = new Promise((r) => { loaded = r; });
  const fail = (why) => { for (const { reject } of waiting.values()) reject(new Error(why)); waiting.clear(); };

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    proc.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId: session })}\0`);
  });
  const quiet = (method, params) => { send(method, params).catch(() => {}); };

  const onEvent = ({ method, params }) => {
    if (method === 'Fetch.requestPaused') {
      const page = root ? sitePage(root, params.request.url)
        : params.request.url.startsWith('http://studio.invalid/lib/') ? libPage(params.request.url)
        : params.request.url === PAGE ? { type: svg ? 'image/svg+xml' : 'text/html', body: Buffer.from(body) } : null;
      if (!page) return quiet('Fetch.failRequest', { requestId: params.requestId, errorReason: 'BlockedByClient' });
      return quiet('Fetch.fulfillRequest', {
        requestId: params.requestId,
        responseCode: 200,
        responseHeaders: [
          { name: 'Content-Type', value: `${page.type}; charset=utf-8` },
          { name: 'Content-Security-Policy', value: root ? `default-src 'self' 'unsafe-inline' data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'` : CSP },
        ],
        body: page.body.toString('base64'),
      });
    }
    if (method === 'Page.loadEventFired') loaded();
    if (method === 'Page.javascriptDialogOpening') quiet('Page.handleJavaScriptDialog', { accept: false });
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description?.split('\n')[0] || params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map((a) => a.value ?? a.description).join(' '));
  };

  proc.stdio[4].setEncoding('utf8');
  proc.stdio[4].on('data', (chunk) => {
    const parts = (buffer + chunk).split('\0');
    buffer = parts.pop();
    for (const part of parts) {
      const msg = JSON.parse(part);
      if (!msg.id) { onEvent(msg); continue; }
      const w = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) w?.reject(new Error(msg.error.message)); else w?.resolve(msg.result);
    }
  });
  proc.stdio[3].on('error', () => {});
  proc.on('error', () => fail('no browser here'));
  proc.on('exit', () => fail('the browser closed'));

  let timer;
  const run = (async () => {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    ({ sessionId: session } = await send('Target.attachToTarget', { targetId, flatten: true }));
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    // A tall window for a whole page, so framed pieces further down are on screen and load.
    await send('Emulation.setDeviceMetricsOverride', { width: VIEW.width, height: tall || VIEW.height, deviceScaleFactor: 1, mobile: false });
    if (listen) await send('Page.addScriptToEvaluateOnNewDocument', { source: EARS });
    await send('Page.navigate', { url: start });
    await Promise.race([whenLoaded, sleep(5000)]);
    await sleep(1200);
    for (const [x, y] of taps) {
      const at = { x, y, button: 'left', clickCount: 1 };
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
      await sleep(350);
    }
    // Holding keys, so he can walk around in his own worlds.
    for (const { key, ms } of keys) {
      const code = key.length === 1 ? { key, code: /[a-z]/.test(key) ? `Key${key.toUpperCase()}` : key === ' ' ? 'Space' : `Digit${key}`, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) } : { key, code: key, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13 }[key] };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...code });
      await sleep(ms);
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...code });
    }
    // More than one frame shows what moves.
    const film = [];
    const gap = Math.min(waitMs, 8000) / Math.max(1, frames);
    for (let i = 1; i < frames; i++) { film.push((await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })).data); await sleep(gap); }
    if (waitMs) await sleep(frames > 1 ? gap : Math.min(waitMs, 8000));
    const sound = listen ? (await send('Runtime.evaluate', { expression: HEAR, returnByValue: true })).result?.value || null : undefined;
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
    return { data, film, sound, errors: [...new Set(errors)].slice(0, 5).map((e) => String(e).slice(0, 200)) };
  })();

  try {
    return await Promise.race([run, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('the page took too long')), timeoutMs); })]);
  } finally {
    clearTimeout(timer);
    run.catch(() => {});
    try { process.kill(-proc.pid, 'SIGKILL'); } catch {}
    await sleep(100);
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  }
}
