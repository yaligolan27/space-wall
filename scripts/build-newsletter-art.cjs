// Draws the stills in app/rakia-weekly/assets/art/: the newsletter's own globe with each effect over each part of the
// world. The wall shows them for a story that has no picture of its own (wallPicture in build-newsletter.mjs), and so does
// the page on a device without WebGL. Run by hand when the globe or the effects change, after `node scripts/build-pages.mjs`:
//   node scripts/build-newsletter-art.cjs [name ...]        needs Playwright with Chromium
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), SITE = path.join(ROOT, '_site'), OUT = path.join(ROOT, 'app/rakia-weekly/assets/art');
const AT = { israel: [35, 31.5], gulf: [47, 25], europe: [10, 49], russia: [55, 57], china: [108, 34], india: [79, 18], japan: [137, 36], usa: [-90, 36], pacific: [170, -36] };
const FX = { '': Object.keys(AT), swarm: ['israel', 'usa', 'china', 'europe'], launch: ['usa', 'china', 'india', 'pacific', 'europe', 'japan', 'russia', 'israel'], strike: ['china', 'russia', 'usa'], watch: ['gulf', 'europe', 'usa', 'israel'], track: ['usa', 'israel', 'china'], jam: ['japan', 'china', 'russia', 'europe', 'israel', 'gulf', 'usa'], links: ['usa', 'israel', 'europe', 'china'] };
/** Seconds into each effect at which it says the most. */
const WHEN = { '': 2, swarm: 6, launch: 3.2, strike: 3.3, watch: 3, track: 5.4, jam: 4, links: 5 };
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2' };
const all = Object.entries(FX).flatMap(([fx, l]) => l.map((r) => ({ name: (fx ? fx + '-' : '') + r, fx, at: AT[r] }))).concat({ name: 'orbit', fx: '', at: null });
(async () => {
  const want = process.argv.slice(2), jobs = all.filter((j) => !want.length || want.includes(j.name)), page0 = fs.readdirSync(path.join(SITE, 'rakia-weekly')).filter((d) => /^\d{4}-/.test(d)).sort().pop();
  fs.mkdirSync(OUT, { recursive: true });
  const open = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const work = async () => { const browser = await open(); for (let j; (j = jobs.shift());) {
    const page = await browser.newPage({ viewport: { width: 818, height: 740 }, deviceScaleFactor: 1280 / 818 });
    await page.addInitScript(() => { let now = 1000, id = 1; const q = new Map(); performance.now = () => now; window.requestAnimationFrame = (f) => { q.set(id, f); return id++; }; window.cancelAnimationFrame = (x) => q.delete(x); window.__step = (n) => { while (n--) { now += 60; const l = [...q.values()]; q.clear(); l.forEach((f) => f(now)); } }; window.EARTH_SCALE = 1;
      let made; Object.defineProperty(window, 'Earth', { get: () => made, set: (f) => { made = (c, m) => { const e = f(c, m); if (!e) return e; const d = e.draw; e.draw = (s) => { if (window.__draw) d(s); }; return e; }; } }); });   // only the last frame is drawn
    await page.route('**/*', async (r) => {
      const u = r.request().url(); if (!u.startsWith('http://x/')) return r.abort(); let f = path.join(SITE, decodeURIComponent(new URL(u).pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f += '/index.html';
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); let body = fs.readFileSync(f);
      if (f.endsWith('index.html')) body = String(body).replace(/<section id="news">[\s\S]*?<\/section>/, `<section id="news"><article class="scene story bare" data-view="story"${j.at ? ` data-at="${j.at}"` : ''}${j.fx ? ` data-fx="${j.fx}"` : ''}><div class="tx"></div></article></section>`).replace('</head>', '<style>.bar,.orbit,.open *{display:none!important}.js .scene{padding:0!important}</style></head>');
      r.fulfill({ body, contentType: TYPES[f.split('.').pop()] || 'application/octet-stream' });
    });
    page.on('pageerror', (e) => console.error(j.name, e.message));
    await page.goto(`http://x/rakia-weekly/${page0}/`, { waitUntil: 'load' }); await page.waitForTimeout(300);
    await page.evaluate(() => { const r = document.querySelector('.reel'); r.style.scrollSnapType = 'none'; r.scrollTo({ top: document.querySelectorAll('.scene')[1].offsetTop, behavior: 'instant' }); }); await page.waitForTimeout(150);
    await page.evaluate((n) => { __step(n); window.__draw = true; __step(2); }, 40 + Math.round(WHEN[j.fx] / .06)); await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, j.name + '.jpg'), type: 'jpeg', quality: 72, clip: { x: 0, y: j.at ? 22 : 60, width: 818, height: 460 } }); await page.close();
  } await browser.close(); };   // a browser each, because a page behind another one isn't painted
  await Promise.all([work(), work(), work()]);
})();
