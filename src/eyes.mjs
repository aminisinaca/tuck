// Tuck's eyes: opens one studio file in the machine's Chrome, taps it if asked, and takes a photo.
// The page is his own untested code, so Chrome keeps its sandbox, gets no secrets, has no network,
// and talks to us over a pipe (no open port). No dependencies.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const VIEW = { width: 640, height: 640 };
const PAGE = 'http://studio.invalid/piece';
const CSP = "default-src 'unsafe-inline' data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function look(file, taps = [], { chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome', timeoutMs = 25000 } = {}) {
  const svg = /\.svg$/i.test(file);
  const source = fs.readFileSync(file, 'utf8');
  const body = svg ? source : `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n${source}`;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'eyes-'));
  const proc = spawn(chrome, [
    '--headless', '--remote-debugging-pipe', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--disable-background-networking', '--disable-component-update', '--disable-sync',
    // Belt and braces: every request is also refused below.
    '--proxy-server=127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND',
    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', 'about:blank',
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
      if (params.request.url !== PAGE) return quiet('Fetch.failRequest', { requestId: params.requestId, errorReason: 'BlockedByClient' });
      return quiet('Fetch.fulfillRequest', {
        requestId: params.requestId,
        responseCode: 200,
        responseHeaders: [
          { name: 'Content-Type', value: `${svg ? 'image/svg+xml' : 'text/html'}; charset=utf-8` },
          { name: 'Content-Security-Policy', value: CSP },
        ],
        body: Buffer.from(body).toString('base64'),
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
    await send('Emulation.setDeviceMetricsOverride', { ...VIEW, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: PAGE });
    await Promise.race([whenLoaded, sleep(5000)]);
    await sleep(1200);
    for (const [x, y] of taps) {
      const at = { x, y, button: 'left', clickCount: 1 };
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
      await sleep(350);
    }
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
