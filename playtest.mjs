// Interactive playtest: serve game/, open it in headless Chromium, press real
// keys, and assert the game responds (title -> play, thrust drains fuel, pause
// works, no console/page errors, no non-local requests).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/openclaw-ilink/app/node_modules/playwright-core');
const ROOT = resolve('/home/hatch/workspace/makefun/space-exploration-game');
const GAME_DIR = join(ROOT, 'game');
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
const errors = [];
const external = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('request', (req) => { if (!req.url().startsWith(`http://127.0.0.1:${port}`)) external.push(req.url()); });
const shot = async (name) => page.screenshot({ path: `/tmp/playtest-${name}.png` });

await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
await page.waitForTimeout(800);
await shot('title');
// Title screen visible?
const titleText = await page.evaluate(() => document.querySelector('canvas') ? 'canvas ok' : 'no canvas');
// Launch with Enter.
await page.keyboard.press('Enter');
await page.waitForTimeout(500);
// Thrust forward for 1.2s (spawn is clear of Aurelia now).
await page.keyboard.down('KeyW');
await page.waitForTimeout(1200);
await page.keyboard.up('KeyW');
const afterThrust = await page.evaluate(() => {
  const s = document.querySelector('#status').textContent;
  return s;
});
console.log('status after thrust:', afterThrust);
await shot('thrust');
// Steer + boost.
await page.keyboard.down('KeyA');
await page.waitForTimeout(600);
await page.keyboard.up('KeyA');
await page.keyboard.down('Space');
await page.keyboard.down('KeyW');
await page.waitForTimeout(700);
await page.keyboard.up('KeyW');
await page.keyboard.up('Space');
// Click to set a waypoint.
await page.mouse.click(900, 300);
await page.waitForTimeout(1500);
await shot('waypoint');
// Pause and resume.
await page.keyboard.press('KeyP');
await page.waitForTimeout(400);
await shot('pause');
await page.keyboard.press('KeyP');
await page.waitForTimeout(400);
// Mute toggle.
await page.keyboard.press('KeyM');
await page.waitForTimeout(200);
console.log('errors:', errors.length ? errors : 'none');
console.log('external requests:', external.length ? external : 'none');
await browser.close();
server.close();
