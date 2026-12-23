// Photographs the newest piece so the creature can see it. Runs without any secrets.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { p, readJson, writeJson } from './lib.mjs';

const state = readJson('mind/state.json', {});
const piece = readJson('mind/pieces.json', []).sort((a, b) => a.at.localeCompare(b.at)).pop();
if (!state.mirrorDue || !piece) process.exit(0);

const { chromium } = await import('playwright');
const root = p('site');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
// A tiny local server, so a page can never read files from the machine.
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': (types[path.extname(file)] || 'text/plain') + '; charset=utf-8' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 800 } });
  await page.route('**/*', (route) => (route.request().url().startsWith(origin + '/') ? route.continue() : route.abort()));
  await page.goto(`${origin}/studio/${piece.path}`, { timeout: 15000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: p('mind/mirror.jpg'), type: 'jpeg', quality: 60, timeout: 15000 });
  writeJson('mind/state.json', { ...state, mirrorDue: false });
  console.log('Mirror updated.');
} finally {
  await browser.close();
  server.close();
}
