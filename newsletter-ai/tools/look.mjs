#!/usr/bin/env node
// Looks at an issue the way its readers will, without a phone and without a graphics card. It builds the site, opens the
// issue in Chromium, and
//
//   1. says which screens do not fit, or leave the grains too little room, in six sizes of window;
//   2. photographs every screen after its grains settled, and puts the photographs on sheets, eight on each. With
//      `--pictures`, after the article's picture opened.
//
//   node newsletter-ai/tools/look.mjs 2026-12-28 [--out /tmp/look] [--size 390x844] [--pictures] [id ...]
//
// With ids only those stories are photographed. Nothing is asked of any other site: a picture of an older issue stands in
// for each article's own, so this shows how a picture sits, not which one it is. The page's clock is stepped by hand, so a
// slow computer sees what a quick phone does.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), HOME = 'https://hashavua-babina.vercel.app';
const args = process.argv.slice(2), option = (name, other) => { const i = args.indexOf(name); return i < 0 ? other : args.splice(i, 2)[1]; };
const out = option('--out', '/tmp/look'), [W, H] = option('--size', '390x844').split('x').map(Number);
const pictures = args.includes('--pictures') && !!args.splice(args.indexOf('--pictures'), 1), [date, ...ids] = args;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { console.error('which issue? node newsletter-ai/tools/look.mjs <yyyy-mm-dd>'); process.exit(2); }
const SIZES = [[360, 640], [375, 667], [390, 844], [1280, 680], [1366, 620], [1440, 900]];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

const site = mkdtempSync(join(tmpdir(), 'babina-')); mkdirSync(out, { recursive: true });
execFileSync(process.execPath, [join(ROOT, 'build.mjs'), '--out', site], { stdio: ['ignore', 'ignore', 'inherit'] });
const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const stand = files(join(ROOT, 'site', 'radar')).filter((f) => f.endsWith('.webp')).sort();
/** The same article always gets the same stand-in. */
const standIn = (url) => stand[parseInt(createHash('md5').update(url).digest('hex').slice(0, 6), 16) % stand.length];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let troubles = 0;
async function open(w, h) {
  const phone = w < 860, page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone, serviceWorkers: 'block' });
  page.on('pageerror', (e) => { troubles += 1; console.log(`  the page broke at ${w}x${h}: ${e.message}`); });
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.protocol !== 'https:') return r.continue();
    if (u.pathname === '/_vercel/image') { if (pictures) r.fulfill({ path: standIn(u.searchParams.get('url') || ''), contentType: 'image/webp' }); return; }   // otherwise it is on its way for ever, and the grains stay
    if (u.origin !== HOME) return r.abort();
    let f = join(site, decodeURIComponent(u.pathname)); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    return existsSync(f) ? r.fulfill({ path: f, contentType: TYPES[extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' });
  });
  await page.addInitScript(() => {   // the clock: tick(ms) moves the page on, and only its last frame is really drawn
    let now = 1000, waiting = [], id = 0, draw = false, make; window.LOOK = true;
    performance.now = () => now;
    window.requestAnimationFrame = (f) => { waiting.push([++id, f]); return id; };
    window.cancelAnimationFrame = (i) => { waiting = waiting.filter((x) => x[0] !== i); };
    Object.defineProperty(window, 'Grain', { get: () => make && ((canvas, n) => { const g = make(canvas, n); if (g) { const d = g.draw; g.draw = (s) => { if (draw) d(s); }; } return g; }), set: (v) => { make = v; } });
    window.tick = (ms, step = 20) => { for (let left = Math.max(1, Math.round(ms / step)); left > 0; left--) { now += step; draw = window.LOOK && left === 1; const due = waiting; waiting = []; for (const [, f] of due) f(now); } };
  });
  await page.goto(`${HOME}/${date}/`, { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: '*, ::before, ::after { transition-duration: 0s !important; transition-delay: 0s !important; }' });
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300);
  return page;
}

console.log(`${date}: does every screen fit?`);
await Promise.all(SIZES.map(async ([w, h]) => {
  const page = await open(w, h); await page.evaluate(() => { window.LOOK = false; window.tick(300); });
  const screens = await page.evaluate(() => {
    const bar = document.querySelector('.bar').offsetHeight;
    return [...document.querySelectorAll('.scr')].map((s) => {
      const wide = [...s.querySelectorAll('h2,h3,p,li,b,span,a,button')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && !e.closest('.shot,.strip,h1,details .more') && getComputedStyle(e).visibility !== 'hidden' && (b.left < -8 || b.right > innerWidth + 8); });
      return { name: s.id || s.dataset.name, story: s.dataset.kind === 'story', room: s.querySelector('.tx').offsetTop - bar, over: s.offsetHeight - innerHeight, wide: wide.slice(0, 2).map((e) => e.textContent.trim().slice(0, 24)) };
    });
  });
  // On a phone the form stands above the words, so long words push it out.
  const need = (s) => (w >= 860 ? -Infinity : !s.story ? 90 : h < 700 ? 150 : 210);
  const bad = screens.filter((s) => s.over > 1 || s.wide.length || s.room < need(s)); troubles += bad.length;
  console.log([`  ${w}x${h}: ${bad.length ? `${bad.length} of ${screens.length} screens do not` : `all ${screens.length}`}`, ...bad.map((s) => `    ${s.name}:${s.over > 1 ? ` ${s.over} px too long;` : ''}${s.room < need(s) ? ` ${s.room} px for the grains, ${need(s)} needed;` : ''}${s.wide.length ? ` out at the side: ${s.wide.join(' | ')}` : ''}`)].join('\n'));
  await page.close();
}));

const page = await open(W, H); await page.evaluate(() => window.tick(600));
const names = await page.evaluate(() => [...document.querySelectorAll('.scr')].map((s) => s.id || s.dataset.name)), shots = [];
for (const id of ids) if (!names.includes(id)) { troubles += 1; console.log(`  no screen is called ${id}; there are ${names.join(', ')}`); }
for (const [i, name] of names.entries()) {
  if (ids.length && !ids.includes(name)) continue;
  await page.evaluate((k) => { window.LOOK = false; const reel = document.querySelector('.reel'); reel.scrollTo(0, reel.children[k].offsetTop); }, i);
  // Scrolling and pictures come in the computer's own time: first the page has to know that it moved (its bar fills up).
  const there = (k) => { window.tick(40); return [...document.querySelectorAll('.bar .strip i')].filter((b) => b.style.getPropertyValue('--p') === '1').length === k + 1; };
  for (let n = 0; n < 50 && !await page.evaluate(there, i); n++) await page.waitForTimeout(40);
  for (const ms of pictures ? [5200, 6400] : [5200]) { await page.waitForTimeout(80); await page.evaluate((t) => window.tick(t), ms); }
  await page.evaluate(() => { window.LOOK = true; window.tick(20); }); shots.push([name, await page.screenshot({ type: 'jpeg', quality: 88 })]);
}
await page.close();
const across = W < 860 ? 4 : 2, each = 8, sheet = await browser.newPage({ viewport: { width: across * (W < 860 ? 400 : 800), height: 600 } });
for (let i = 0; i < shots.length; i += each) {
  const some = shots.slice(i, i + each), file = join(out, `${date}-${W}x${H}${pictures ? '-pictures' : ''}-${1 + i / each}.jpg`);
  await sheet.setContent(`<style>body{margin:0;background:#777;display:grid;grid-template-columns:repeat(${across},1fr);gap:8px;padding:8px;font:14px sans-serif;color:#fff}img{width:100%;display:block}</style>${some.map(([n, b]) => `<div>${n}<img src="data:image/jpeg;base64,${b.toString('base64')}"></div>`).join('')}`);
  writeFileSync(file, await sheet.screenshot({ type: 'jpeg', quality: 86, fullPage: true })); console.log(`${file}: ${some.map(([n]) => n).join(', ')}`);
}
await browser.close(); process.exit(troubles ? 1 : 0);
