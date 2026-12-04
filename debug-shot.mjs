// Debug one shot scene: load ?shot=<name>, print console/page errors and the staged state.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/openclaw-ilink/app/node_modules/playwright-core');
const ROOT = resolve('/home/hatch/workspace/makefun/space-exploration-game');
const GAME_DIR = join(ROOT, 'game');
const shot = process.argv[2] || 'victory';
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let p = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = join(GAME_DIR, decodeURIComponent(p));
  if (!file.startsWith(GAME_DIR)) { res.writeHead(403); res.end(); return; }
  try { const data = readFileSync(file); res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' }); res.end(data); }
  catch { if (!res.headersSent) res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox', '--disable-gpu', '--force-device-scale-factor=1'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 500)));
console.log('goto...');
await page.goto(`http://127.0.0.1:${port}/?shot=${shot}`, { waitUntil: 'load', timeout: 180000 });
console.log('loaded, waiting for ready...');
try {
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 60000 });
  console.log('ready:', await page.evaluate(() => window.__shot));
} catch (e) {
  console.log('TIMEOUT waiting for ready');
  console.log('state probe:', await page.evaluate(() => {
    try { return { shot: window.__shot, title: document.title }; } catch (err) { return String(err); }
  }));
}
await browser.close();
server.close();
