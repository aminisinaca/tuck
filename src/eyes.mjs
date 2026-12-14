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

export async function look(file, taps = [], { chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome', timeoutMs = 25000, root, tall = 0, waitMs = 0 } = {}) {
  const svg = /\.svg$/i.test(file);
  const source = fs.readFileSync(file, 'utf8');
  const body = svg || root ? source : `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n${source}`;
  const start = root ? new URL(path.relative(root, file).split(path.sep).join('/'), PAGE).href : PAGE;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'eyes-'));
  const proc = spawn(chrome, [
    '--headless', '--remote-debugging-pipe', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--disable-background-networking', '--disable-component-update', '--disable-sync',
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
    if (waitMs) await sleep(Math.min(waitMs, 8000));
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
    return { data, errors: [...new Set(errors)].slice(0, 5).map((e) => String(e).slice(0, 200)) };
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
