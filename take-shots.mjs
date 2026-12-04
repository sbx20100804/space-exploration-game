// Take Star Chart screenshots with headless Chromium (playwright-core + the
// cached chromium-1255 build). Serves game/ on a local port, loads each ?shot=
// scene from shots.json, waits for the staged frame, and saves a 1280x720 JPEG.
// Usage: node take-shots.mjs [outdir]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/openclaw-ilink/app/node_modules/playwright-core');

const ROOT = resolve('/home/hatch/workspace/makefun/space-exploration-game');
const GAME_DIR = join(ROOT, 'game');
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));
const outDir = process.argv[2] || join(ROOT, 'screenshots');
mkdirSync(outDir, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let p = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = join(GAME_DIR, decodeURIComponent(p));
  if (!file.startsWith(GAME_DIR)) { res.writeHead(403); res.end(); return; }
  try {
    const data = readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-gpu', '--force-device-scale-factor=1'],
});
const errors = [];
const requests = [];
for (const shot of SHOTS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${shot.name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${shot.name}: ${String(e)}`));
  page.on('request', (req) => { if (!req.url().startsWith(`http://127.0.0.1:${port}`)) requests.push(`${shot.name}: external ${req.url()}`); });
  await page.goto(`http://127.0.0.1:${port}/${shot.query}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
  await page.waitForTimeout(900);
  const state = await page.evaluate(() => window.__shot);
  const buf = await page.screenshot({ type: 'jpeg', quality: 82 });
  writeFileSync(join(outDir, shot.name), buf);
  console.log(`${shot.name} ${buf.length} bytes screen=${state.screen}`);
  await page.close();
}
await browser.close();
server.close();
if (errors.length) { console.log('CONSOLE/PAGE ERRORS:'); for (const e of errors) console.log(' ', e); }
else console.log('no console/page errors');
if (requests.length) { console.log('NON-LOCAL REQUESTS:'); for (const r of requests) console.log(' ', r); }
else console.log('no non-local requests');
