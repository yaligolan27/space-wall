// The site of "השבוע בבינה", the weekly newsletter on AI for people who build with it. Everything is data turned into
// pages; there is nothing to install.
//
//   issues/<YYYY-MM-DD>.json   an issue (how to write one: README.md). "radar": true marks the five that came out as "רדאר AI"
//   sources.json               where the week's headlines are collected from
//   site/                      scripts, styles, fonts and the old issues' pictures, served as /assets/
//
//   node build.mjs             what Vercel runs: writes .vercel/output (its Build Output API, so that the hosts of the
//                              pictures follow the issues and nobody has to list them)
//   node build.mjs --check     checks the issues and the sources, writes nothing
//   node build.mjs --out <dir> the same pages as plain files, to look at them here
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, cpSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url)), ASSETS = join(ROOT, 'site');
export const ISSUES_DIR = join(ROOT, 'issues');
export const SITE = 'https://hashavua-babina.vercel.app';

/** The topics. Each has a colour of its own (site/issue.css), and the pages hand the list to the scripts. */
export const TOPICS = { dev: 'למפתחים', mod: 'מודלים', sec: 'ביטחון וסייבר', geo: 'גיאופוליטיקה', sci: 'מדע ורובוטים', law: 'כסף וחברה', il: 'ישראל' };
/** How sure a story is, by who says it. The surer, the sharper its picture (site/issue.js, JIT). */
export const SURE = {
  4: ['מאומת', 'הודעה רשמית, פסק דין, הצבעה או מחקר שעבר ביקורת'],
  3: ['נבדק חלקית', 'כמה מקורות מסכימים, או שחלק מהבדיקה עוד חסר'],
  2: ['לפי צד אחד', 'רק החברה או החוקר אומרים את זה'],
  1: ['לא מאושר', 'דיווח ממקורות בלי שם'],
};
/** The screens of headlines: colour, name, and the topics that stand there. */
const SHELVES = [['dev', 'עוד למפתחים', ['dev']], ['sec', 'ביטחון וסייבר', ['sec']], ['mod', 'מודלים ומדע', ['mod', 'sci']], ['law', 'כסף, חברה ומדינות', ['law', 'il', 'geo']]];
await import(pathToFileURL(join(ASSETS, 'forms.js')).href);
const FORMS = globalThis.FORMS.names;

// ---- small helpers ---------------------------------------------------------------------------------------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Text for the page: escaped, with date spans ("19–27.12") and names that begin with a dot (".cursor") kept left-to-right
 *  inside the Hebrew. */
const way = (s) => (/[א-ת]/.test(s) ? 'rtl' : 'ltr');
const tx = (s) => esc(s).replace(/\d{1,2}(?:\.\d{1,2})?[–-]\d{1,2}\.\d{1,2}(?:\.\d{4})?/g, (m) => `<span dir="ltr">${m}</span>`).replace(/(^|[\s(־,״])(\.[a-z][\w-]*)/g, '$1<bdi dir="ltr">$2</bdi>');
const isUrl = (s) => typeof s === 'string' && /^https:\/\/[^\s"'<>]+$/.test(s);
const realDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const arr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
const data = (o) => esc(JSON.stringify(o));
const link = (u) => `href="${esc(u)}" target="_blank" rel="noopener"`;
/** The last day a short date text means ("1.1", "25–28.1"), as YYYY-MM-DD near `ref`. */
export function lastDay(s, ref) {
  const all = [...String(s).matchAll(/(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?/g)], m = all[all.length - 1];
  if (!m || +m[1] < 1 || +m[1] > 31 || +m[2] < 1 || +m[2] > 12) return null;
  let y = +(m[3] || ref.slice(0, 4)); const mo = +m[2], rm = +ref.slice(5, 7);
  if (!m[3] && mo < rm - 1) y += 1;                                   // a calendar looks ahead, so an earlier month is next year's
  return `${y}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

// ---- validation ------------------------------------------------------------------------------------------
const ID = /^[a-z0-9][a-z0-9-]{2,31}$/;
/** The checks every kind of issue shares: each adds a readable line to `errs`. */
const checks = (errs) => {
  const bad = (m) => errs.push(m);
  const str = (v, what, min, max) => {
    if (typeof v !== 'string' || !v.trim()) return bad(`${what}: חסר`);
    if (/[<>]/.test(v)) bad(`${what}: אסור לכתוב תגיות HTML (< או >)`);
    if (v !== v.trim() || /\s{2,}/.test(v)) bad(`${what}: רווחים מיותרים`);
    if (/[—]|->|→/.test(v)) bad(`${what}: בלי קו מפריד ארוך ובלי חצים`);
    if (min && v.length < min) bad(`${what}: קצר מדי (${v.length} תווים, לפחות ${min})`);
    if (max && v.length > max) bad(`${what}: ארוך מדי (${v.length} תווים, עד ${max})`);
  };
  const url = (v, what) => { if (!isUrl(v)) bad(`${what}: צריך קישור https מלא`); };
  const own = (n, w, ids) => { if (!ID.test(n.id || '')) bad(`${w}.id: מילים קצרות באנגלית עם מקפים, כמו "hand-built-model"`); if (ids.has(n.id)) bad(`${w}.id: "${n.id}" מופיע פעמיים`); ids.add(n.id); if (!TOPICS[n.topic]) bad(`${w}.topic: אחד מ-${Object.keys(TOPICS).join(', ')}`); };
  const form = (f, what) => { if (!f || !FORMS.includes(f.f)) bad(`${what}.f: "${f?.f}" אינה אחת הצורות (${FORMS.join(', ')})`); };
  const steps = (l, what) => {
    if (arr(l).length < 1 || arr(l).length > 3) bad(`${what}: 1 עד 3 שלבים`);
    arr(l).forEach((s, i) => { if (!(s.light >= 0 && s.light <= 1)) bad(`${what}[${i}].light: בין 0 ל־1`); str(s.n, `${what}[${i}].n`, 1, 8); str(s.text, `${what}[${i}].text`, 4, 44); if (s.count != null && s.count !== true && s.count !== 'on') bad(`${what}[${i}].count: true, "on", או בלי`); });
  };
  return { bad, str, url, own, form, steps };
};
/** Everything wrong with an issue, as readable lines; an empty list means it can be published. */
export function validateIssue(issue, name = '') {
  const errs = [], { bad, str, url, own, form, steps } = checks(errs);
  if (!issue || typeof issue !== 'object') return ['הקובץ אינו אובייקט JSON'];

  if (!realDate(issue.date)) bad('date: צריך תאריך אמיתי בצורה YYYY-MM-DD');
  if (name && issue.date && name !== issue.date) bad(`date: שם הקובץ (${name}) לא תואם לתאריך הגיליון (${issue.date})`);
  str(issue.range, 'range', 5, 60);
  str(issue.intro, 'intro', 40, 180);
  if (issue.radar) return validateRadar(issue, errs);
  if (!(issue.scanned?.n > 0)) bad('scanned.n: כמה ידיעות נספרו השבוע'); str(issue.scanned?.by, 'scanned.by', 2, 40); url(issue.scanned?.url, 'scanned.url');

  const items = arr(issue.stories), screens = items.filter((n) => !n?.brief), briefs = items.filter((n) => n?.brief);
  if (screens.length < 8 || screens.length > 16) bad(`stories: ${screens.length} סיפורים עם מסך משלהם, צריך 8 עד 16. לשאר כותבים "brief": true`);
  if (briefs.length < 8 || briefs.length > 18) bad(`stories: ${briefs.length} כותרות (brief), צריך 8 עד 18`);
  if (items.some((n, i) => i && !n?.brief && items[i - 1]?.brief)) bad('stories: קודם הסיפורים שיש להם מסך, ואחריהם הכותרות (brief)');
  for (const [, shelf, topics] of SHELVES) { const k = briefs.filter((n) => topics.includes(n.topic)).length; if (k < 2 || k > 5) bad(`stories: ${k} כותרות במדף "${shelf}", צריך 2 עד 5`); }
  if (items.filter((n) => n?.topic === 'dev').length < 5) bad('stories: לפחות 5 סיפורים למפתחים (dev)');
  if (!items.some((n) => n?.topic === 'geo')) bad('stories: לפחות סיפור אחד על גיאופוליטיקה (geo)');
  const T = new Set(), U = new Set(), I = new Set();
  items.forEach((n, i) => {
    const w = `stories[${i}]`; if (!n || typeof n !== 'object') return bad(`${w}: חסר`);
    own(n, w, I);
    str(n.date, `${w}.date`, 3, 12); if (typeof n.date === 'string' && !/^\d{1,2}(?:\.\d{1,2})?(?:[–-]\d{1,2})?\.\d{1,2}$/.test(n.date)) bad(`${w}.date: כותבים "20.12" או "19–27.12"`);
    str(n.src, `${w}.src`, 2, 40); url(n.url, `${w}.url`);
    str(n.title, `${w}.title`, 12, 44); str(n.teaser, `${w}.teaser`, 30, 100);
    form(n.form, `${w}.form`); steps(n.steps, `${w}.steps`);
    if (!SURE[n.sure]) bad(`${w}.sure: 1 עד 4 (${Object.entries(SURE).map(([k, v]) => `${k} ${v[0]}`).join(', ')})`);
    str(n.why, `${w}.why`, 30, 180);
    const facts = arr(n.facts), pts = arr(n.points);
    if (facts.length < 2 || facts.length > 3) bad(`${w}.facts: 2 או 3 מספרים`);
    facts.forEach((f, k) => { str(f?.n, `${w}.facts[${k}].n`, 1, 8); str(f?.text, `${w}.facts[${k}].text`, 2, 40); });
    if (n.quote != null) { str(n.quote.text, `${w}.quote.text`, 8, 120); str(n.quote.by, `${w}.quote.by`, 3, 54); if (/^["״“]|["״”]$/.test(n.quote.text || '')) bad(`${w}.quote.text: בלי מרכאות מסביב, הדף מוסיף אותן`); }
    if (pts.length < 2 || pts.length > 4) bad(`${w}.points: 2 עד 4 נקודות (יש ${pts.length})`);
    pts.forEach((p, k) => { str(p?.head, `${w}.points[${k}].head`, 2, 22); str(p?.text, `${w}.points[${k}].text`, 25, 230); });
    if (n.code != null) { str(n.code.head, `${w}.code.head`, 4, 60); const t = n.code.text; if (typeof t !== 'string' || t.length < 5 || t.length > 700 || t.split('\n').length > 16) bad(`${w}.code.text: 5 עד 700 תווים, עד 16 שורות`); }
    arr(n.links).forEach((l, k) => { str(l?.[0], `${w}.links[${k}][0]`, 2, 44); url(l?.[1], `${w}.links[${k}][1]`); });
    url(n.image, `${w}.image`); str(n.alt, `${w}.alt`, 4, 90); str(n.credit, `${w}.credit`, 2, 70);
    if (T.has(n.title)) bad(`${w}.title: כותרת כפולה`); T.add(n.title);
    if (U.has(n.url)) bad(`${w}.url: אותו קישור מופיע פעמיים`); U.add(n.url);
  });

  if (arr(issue.numbers).length < 3 || arr(issue.numbers).length > 5) bad('numbers: 3 עד 5 מספרים');
  arr(issue.numbers).forEach((x, i) => { str(x?.n, `numbers[${i}].n`, 1, 7); str(x?.text, `numbers[${i}].text`, 8, 80); url(x?.url, `numbers[${i}].url`); });
  if (!issue.word) bad('word: חסרה מילת השבוע'); else { str(issue.word.word, 'word.word', 2, 14); str(issue.word.en, 'word.en', 2, 30); str(issue.word.text, 'word.text', 40, 170); str(issue.word.week, 'word.week', 20, 110); steps(issue.word.steps, 'word.steps'); str(issue.word.src, 'word.src', 2, 40); url(issue.word.url, 'word.url'); form(issue.word.form || { f: 'agent' }, 'word.form'); }
  if (arr(issue.tries).length < 2 || arr(issue.tries).length > 3) bad('tries: 2 או 3 בקשות מוכנות');
  arr(issue.tries).forEach((t, i) => { str(t?.head, `tries[${i}].head`, 3, 30); str(t?.why, `tries[${i}].why`, 5, 50); str(t?.prompt, `tries[${i}].prompt`, 30, 240); });
  if (issue.table) { str(issue.table.src, 'table.src', 2, 40); url(issue.table.url, 'table.url'); str(issue.table.date, 'table.date', 3, 6); str(issue.table.note, 'table.note', 20, 170); const rows = arr(issue.table.rows); if (rows.length < 5 || rows.length > 8) bad('table.rows: 5 עד 8 מודלים'); rows.forEach((x, i) => { str(x?.name, `table.rows[${i}].name`, 2, 24); str(x?.by, `table.rows[${i}].by`, 2, 24); if (!(x?.n > 0 && x.n <= 100)) bad(`table.rows[${i}].n: 1 עד 100`); str(x?.cost, `table.rows[${i}].cost`, 2, 8); if (i && x.n > rows[i - 1].n) bad(`table.rows[${i}]: מהגבוה לנמוך`); }); }
  arr(issue.dates).forEach((e, i) => { str(e?.when, `dates[${i}].when`, 3, 10); if (!lastDay(e?.when || '', realDate(issue.date) ? issue.date : '2000-01-01')) bad(`dates[${i}].when: צריך תאריך כמו "17–19.1"`); str(e?.title, `dates[${i}].title`, 4, 50); str(e?.place, `dates[${i}].place`, 2, 40); url(e?.url, `dates[${i}].url`); });
  if (arr(issue.dates).length > 8) bad('dates: עד 8, הקרובים ביותר');
  return errs;
}

/** The five issues that came out as "רדאר AI" are kept as they were written; only their short titles and the word the
 *  grains draw were added. So they are checked for what the pages need, and not for how a new issue is written. */
function validateRadar(issue, errs) {
  const { bad, str, url, own, form, steps } = checks(errs), I = new Set();
  str(issue.title, 'title', 10, 140);
  arr(issue.stories).forEach((n, i) => {
    const w = `stories[${i}]`; own(n, w, I); str(n.title, `${w}.title`, 12, 44); str(n.teaser, `${w}.teaser`, 20, 110); str(n.src, `${w}.src`, 2, 60); url(n.url, `${w}.url`); form(n.form, `${w}.form`);
    if (n.brief) str(n.shelf, `${w}.shelf`, 3, 30); else steps(n.steps, `${w}.steps`);
    if (!arr(n.points).length) bad(`${w}.points: חסר`); arr(n.points).forEach((p, k) => { str(p?.head, `${w}.points[${k}].head`, 2, 22); str(p?.text, `${w}.points[${k}].text`, 10, 900); });
    if (n.image) { if (!existsSync(join(ROOT, 'site', n.image.replace('/assets/', '')))) bad(`${w}.image: ${n.image} לא קיים`); str(n.credit, `${w}.credit`, 2, 60); }
  });
  arr(issue.quick).forEach((q, i) => { str(q.text, `quick[${i}].text`, 10, 400); str(q.src, `quick[${i}].src`, 2, 40); url(q.url, `quick[${i}].url`); });
  return errs;
}

/** What is wrong with the list of sources. */
export function validateSources(list) {
  const errs = [], { bad, str, url } = checks(errs), ids = new Set();
  if (!Array.isArray(list)) return ['sources.json: צריך רשימה'];
  list.forEach((s, i) => {
    const w = `sources[${i}]`; if (!/^[a-z0-9-]{2,40}$/.test(s?.id || '') || ids.has(s.id)) bad(`${w}.id: חסר, כפול או לא באנגלית`); ids.add(s?.id);
    str(s?.name, `${w}.name`, 2, 40); url(s?.home, `${w}.home`); if (s?.feed != null) url(s.feed, `${w}.feed`); if (!TOPICS[s?.topic]) bad(`${w}.topic: אחד מ-${Object.keys(TOPICS).join(', ')}`);
    if (s?.lang != null && !['en', 'he'].includes(s.lang)) bad(`${w}.lang: en או he`); if (s?.narrow != null) { try { new RegExp(s.narrow, 'i'); } catch { bad(`${w}.narrow: ביטוי לא תקין`); } }
  });
  return errs;
}
export const loadSources = () => { const list = JSON.parse(readFileSync(join(ROOT, 'sources.json'), 'utf8')), errs = validateSources(list); if (errs.length) throw new Error('AI newsletter sources:\n  ' + errs.join('\n  ')); return list; };

/** Every issue file, checked, oldest first. Throws one error listing all the problems. */
export function loadIssues(dir = ISSUES_DIR) {
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [], issues = [], problems = [];
  for (const f of files) {
    let issue; try { issue = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch (e) { problems.push(`${f}: JSON לא תקין: ${e.message}`); continue; }
    const errs = validateIssue(issue, f.replace(/\.json$/, '')); if (errs.length) problems.push(...errs.map((e) => `${f}: ${e}`)); else issues.push(issue);
  }
  if (problems.length) throw new Error('AI newsletter issues:\n  ' + problems.join('\n  '));
  return issues;
}

// ---- the pages -------------------------------------------------------------------------------------------
// An issue is a row of posters, one flat colour a story. Behind them all stands one canvas (site/grain.js) on which 22,000
// grains come out of noise into the story's form (site/forms.js), and then the article's picture opens through halftone
// dots (site/issue.js plays it). The home page (site/home.js) is the same canvas for the week's first stories, the live
// noise of the sources, and a wall of every story there ever was. Without scripts or WebGL they are plain pages.
/** A page's own scripts and styles carry their content's mark, so a phone never pairs a new page with an old file. */
const own = (f) => `/assets/${f}?v=${createHash('md5').update(readFileSync(join(ASSETS, f))).digest('hex').slice(0, 8)}`;
const WIDTHS = [400, 828, 1200], QUALITY = 72;
/** Where a story's picture is served from. The articles' pictures come through Vercel's resizer: small, quick, and without
 *  telling another site who reads. If it cannot take one, the scripts go to the article's own address (data-raw). A moving
 *  picture passes through it whole, so it has one address in every size, and a phone fetches it once. */
const pic = (n, w) => (n.image.startsWith('/') ? n.image : `/_vercel/image?url=${encodeURIComponent(n.image)}&w=${/\.gif$/i.test(n.image) ? 828 : w}&q=${QUALITY}`);
const img = (n, w, more = '') => `<img src="${esc(pic(n, w))}"${n.image.startsWith('/') ? '' : ` data-raw="${esc(n.image)}"`} alt="${esc(n.alt || '')}" loading="lazy" decoding="async" referrerpolicy="no-referrer"${more}>`;
const ICON = `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="%23EDF0F3"/><g fill="%2310131A">${[0, 1, 2, 3].flatMap((y) => [0, 1, 2, 3].map((x) => (x === 2 && y === 1 ? '' : `<circle cx="${20 + x * 20}" cy="${20 + y * 20}" r="${4 + (x + 3 - y) * 0.9}"/>`))).join('')}</g><circle cx="60" cy="40" r="13" fill="%23DB331B"/></svg>`;

const head = ({ title, desc, url, og, css, color = '#EDF0F3', index = true }) => `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href='${ICON}'>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/assets/icon-180.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="השבוע בבינה">
<link rel="canonical" href="${url}">${index ? '' : '\n<meta name="robots" content="noindex">'}
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="${color}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(og || title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/assets/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="he_IL">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/assets/fonts/noto-he.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/handjet-la.woff2" as="font" type="font/woff2" crossorigin>
${css.map((f) => `<link rel="stylesheet" href="${own(f)}">`).join('\n')}
</head>`;
const scripts = (...l) => l.map((f) => `<script src="${own(f)}"${f === 'me.js' ? ` data-google="${own('google.js')}"` : ''}></script>`).join('\n');
const topicsOf = `data-topics="${Object.keys(TOPICS).join()}"`;

const sure = (n) => `<span class="sure" data-n="${n}"><i></i><i></i><i></i><i></i><span>${SURE[n][0]}</span></span>`;
const from = (n) => `<span class="from">${n.date ? `<time>${tx(n.date)}</time> ` : ''}<a ${link(n.url)}>${esc(n.src)}</a></span>`;
const shot = (n) => (n.image ? `<figure class="shot">${img(n, 828)}<figcaption>תמונה: ${tx(n.credit)}</figcaption></figure>` : '');
const cap = (steps) => { const s = steps[steps.length - 1]; return `<p class="cap${s.n.length > 5 ? ' long' : ''}"><b dir="ltr">${esc(s.n)}</b> <span>${tx(s.text)}</span></p>`; };
/** The depth of a story. issue.js opens it as a sheet; without scripts it unfolds in place. */
const deep = (n) => `<details class="deep"><summary>${n.code ? 'לעומק, עם קוד' : 'לעומק'}</summary><div class="more">${arr(n.facts).length ? `
      <ul class="facts">${n.facts.map((f) => `<li><b dir="ltr">${esc(f.n)}</b> <span>${tx(f.text)}</span></li>`).join('')}</ul>` : ''}${n.quote ? `
      <blockquote><q>${tx(n.quote.text)}</q><cite>${tx(n.quote.by)}</cite></blockquote>` : ''}
      <dl>${arr(n.points).map((p) => `<div><dt>${tx(p.head)}</dt><dd>${tx(p.text)}</dd></div>`).join('')}</dl>${n.code ? `
      <figure class="code"><figcaption>${tx(n.code.head)}</figcaption><pre dir="ltr"><code>${esc(n.code.text)}</code></pre><button class="copy" type="button" hidden>להעתיק</button></figure>` : ''}${n.sure ? `
      <div class="certain"><h4>כמה זה בטוח</h4>${sure(n.sure)}<p>${tx(n.why)}</p></div>` : ''}${arr(n.links).length ? `
      <p class="links">עוד על זה: ${n.links.map(([t, u]) => `<a ${link(u)}>${esc(t)}</a>`).join(', ')}</p>` : ''}
    </div></details>`;
/** What the stage needs to play a story: its form, the steps it tells and how sure it is. */
const play = (n) => `data-form="${data(n.form)}"${n.steps ? ` data-steps="${data(n.steps)}"` : ''} data-sure="${n.sure || 4}"`;
const foot = (n) => `<div class="foot">${n.sure ? sure(n.sure) : ''}${from(n)}</div>`;

const story = (n) => `
<article class="scr story ${n.topic}${n.code ? ' coded' : ''}" id="${n.id}" data-kind="story" data-name="${TOPICS[n.topic]}" ${play(n)}>
  ${shot(n)}
  <div class="tx">
    <h2><a ${link(n.url)}>${tx(n.title)}</a></h2>
    <p class="say">${tx(n.teaser)}</p>
    ${cap(n.steps)}
    ${foot(n)}
    ${deep(n)}
  </div>
</article>`;
const brief = (n) => `
    <article class="row brief ${n.topic}" id="${n.id}" data-name="${TOPICS[n.topic]}" ${play(n)}>
      ${shot(n)}
      <h3><a ${link(n.url)}>${tx(n.title)}</a></h3>
      <p class="say">${tx(n.teaser)}</p>
      ${foot(n)}
      ${deep(n)}
    </article>`;
const word = (t) => ({ f: 'text', text: t });
const list = (cls, name, title, rows, after = '') => `
<section class="scr list ${cls}" data-kind="list" data-name="${name}">
  <div class="tx">
    <h2>${title}</h2>
    <div class="rows">${rows}
    </div>${after}
  </div>
</section>`;

/** Three pictures for the three prompts: an argument, a list with ticks, a question. */
const TRY = [
  { f: 'shape', w: 7, fill: ['M6 14H60A6 6 0 0 1 66 20V44A6 6 0 0 1 60 50H30L18 62V50H12A6 6 0 0 1 6 44V20A6 6 0 0 1 12 14Z'], lit: ['M94 44H48A6 6 0 0 0 42 50V74A6 6 0 0 0 48 80H72L84 92V80H88A6 6 0 0 0 94 74V50A6 6 0 0 0 88 44Z'] },
  { f: 'shape', w: 6, line: ['M8 14H60', 'M8 38H60', 'M8 62H60', 'M8 86H44'], lit: ['M68 14L77 23L94 3L89 -1L77 13L72 9Z', 'M68 38L77 47L94 27L89 23L77 37L72 33Z', 'M68 62L77 71L94 51L89 47L77 61L72 57Z'] },
  { f: 'text', text: '?' },
];
/** The stories in the order of the page: the ones with a screen, and then the shelves. */
const inOrder = (issue) => { const rest = issue.stories.filter((n) => n.brief), by = issue.radar ? [...new Set(rest.map((n) => n.shelf))].map((s) => (n) => n.shelf === s) : SHELVES.map(([, , t]) => (n) => t.includes(n.topic)); return [...issue.stories.filter((n) => !n.brief), ...by.flatMap((f) => rest.filter(f))]; };
const short = (issue) => issue.range.replace(/\.\d{4}$/, '').replace(/\s+\d{4}$/, '');
const nameOf = (issue) => (issue.radar ? 'רדאר AI' : 'השבוע בבינה');

/** The page around the screens, the same for every issue. */
const reel = (issue, newest, screens) => {
  const url = `${SITE}/${issue.date}/`, range = short(issue), title = `${nameOf(issue)}, ${range}`;
  return `${head({ title, desc: issue.intro, url, css: ['base.css', 'issue.css'] })}
<body data-issue="${issue.date}" data-newest="${newest}" ${topicsOf}>
<script>document.documentElement.className = 'js'</script>
<div class="stage" aria-hidden="true"><div class="shots"></div><canvas id="grain"></canvas></div>
<header class="bar">
  <a class="mark" href="/" aria-label="השבוע בבינה, לעמוד הראשי">השבוע בבינה</a><a class="home" href="/">${ICONS.week}<span>לעמוד הראשי</span></a>
  <span class="now" aria-hidden="true"></span>
  <div class="tools"><button class="run" type="button" hidden></button><button class="menu" type="button" aria-label="תוכן הגיליון" hidden></button></div>
  <div class="strip" aria-hidden="true"></div>
</header>
<main class="reel" tabindex="-1">${screens}
</main>
${scripts('grain.js', 'forms.js', 'me.js', 'issue.js')}
</body>
</html>
`;
};
const share = (issue) => { const url = `${SITE}/${issue.date}/`, t = `${nameOf(issue)}, ${short(issue)}`; return `<a class="play share" ${link(`https://wa.me/?text=${encodeURIComponent(t)}%0A${encodeURIComponent(url)}`)} data-url="${url}" data-text="${esc(t)}">לשתף את הגיליון</a>`; };
const srcs = (issue) => `המקורות בגיליון: ${[...new Set(issue.stories.map((n) => n.src))].map((s) => `<bdi>${esc(s)}</bdi>`).join(', ')}.`;

/** One issue's page. */
export function renderIssue(issue, newest = issue.date) {
  if (issue.radar) return renderRadar(issue, newest);
  const items = issue.stories, scenes = items.filter((n) => !n.brief), rest = items.filter((n) => n.brief), half = Math.ceil(scenes.length * 0.6);
  const picks = items.map((n) => Object.keys(TOPICS).indexOf(n.topic)), used = Object.keys(TOPICS).filter((t) => items.some((n) => n.topic === t));
  const numbers = list('ink', 'במספרים', 'השבוע במספרים', issue.numbers.map((x) => { const n = items.find((k) => k.url === x.url || arr(k.links).some((l) => l[1] === x.url)); return `
      <a class="row num" ${link(x.url)}${n ? ` data-story="${n.id}"` : ''} data-form="${data(word(x.n))}"><b dir="ltr">${esc(x.n)}</b> <span>${tx(x.text)}</span></a>`; }).join(''));
  const shelves = SHELVES.map(([c, name, topics]) => list(c, name, name, rest.filter((n) => topics.includes(n.topic)).map(brief).join(''))).join('');
  const w = issue.word, table = issue.table, top = table ? table.rows[0].n : 1;
  return reel(issue, newest, `
<section class="scr cover paper" id="top" data-kind="cover" data-form="${data({ f: 'title', text: 'השבוע\nבבינה', of: issue.scanned.n, picks })}">
  <h1>השבוע בבינה</h1>
  <div class="tx">
    <p class="range">${tx(issue.range)}</p>
    <p class="say">כל נקודה היא ידיעה מהשבוע על בינה מלאכותית, <b>${issue.scanned.n.toLocaleString('en-US')}</b> בסך הכול. ${items.length} הצבעוניות הן הסיפורים שכדאי להכיר.</p>
    <ul class="key">${used.map((t) => `<li class="${t}">${TOPICS[t]}</li>`).join('')}</ul>
    <div class="go"><button class="play" type="button" hidden>השבוע בדקה</button><button class="index" type="button" hidden>כל הסיפורים</button><span class="hint">או לגלול למטה</span></div>
  </div>
</section>${scenes.slice(0, half).map(story).join('')}${numbers}${scenes.slice(half).map(story).join('')}${shelves}
<section class="scr word paper" data-kind="word" data-name="מילת השבוע" data-form="${data(w.form || { f: 'agent' })}" data-steps="${data(w.steps)}" data-sure="4">
  <div class="tx">
    <h2>${esc(w.word)} <small lang="en" dir="ltr">${esc(w.en)}</small></h2>
    <p class="say">${tx(w.text)}</p>
    <p class="say">${tx(w.week)}</p>
    ${cap(w.steps)}
    <div class="foot"><span class="from"><a ${link(w.url)}>${esc(w.src)}</a></span></div>
  </div>
</section>${list('ink tries', 'לנסות השבוע', 'לנסות השבוע', issue.tries.map((t, i) => `
      <div class="row try" data-form="${data(t.form || TRY[i])}"><h3>${tx(t.head)}</h3><p class="why">${tx(t.why)}</p><p class="prompt">${tx(t.prompt)}</p><button class="copy" type="button" hidden>להעתיק</button></div>`).join(''), `
    <p class="note">מדביקים בסוכן קוד או בצ׳אט. לא מדביקים מידע מסווג, פנימי או אישי.</p>`)}${table ? list('paper table', 'מי מוביל', 'מי מוביל השבוע', table.rows.map((m) => `
      <div class="row model" data-form="${data(word(String(m.n)))}"><span class="name"><bdi>${esc(m.name)}</bdi> <i>${esc(m.by)}</i></span><i class="dots" style="--n:${(m.n / top).toFixed(3)}"></i><b dir="ltr">${m.n}</b><span class="cost" dir="ltr">${esc(m.cost)}</span></div>`).join(''), `
    <p class="note">${tx(table.note)} <a ${link(table.url)}>${esc(table.src)}</a>, <span dir="ltr">${esc(table.date)}</span></p>`) : ''}${arr(issue.dates).length ? list('ink dates', 'ביומן', 'ביומן', issue.dates.map((e) => `
      <a class="row date" ${link(e.url)} data-end="${lastDay(e.when, issue.date)}" data-form="${data(word(e.when))}"><b dir="ltr">${esc(e.when)}</b> <span>${tx(e.title)} <i>${esc(e.place)}</i></span></a>`).join('')) : ''}${list('paper how', 'איך זה נעשה', 'ככל שהמקור בטוח יותר, התמונה חדה יותר', [4, 3, 2, 1].map((k) => `
      <button class="row level" type="button" data-form="${data(word({ 4: 'מאומת', 3: 'נבדק\nחלקית', 2: 'לפי\nצד אחד', 1: 'לא\nמאושר' }[k]))}" data-sure="${k}">${sure(k)}<span>${SURE[k][1]}</span></button>`).join(''), `
    <p class="note">הגיליון נכתב בידי Claude, מודל של Anthropic, חברה שגם מופיעה בו. כל סיפור מקושר לדף שממנו נלקח. ספירת הידיעות: <a ${link(issue.scanned.url)}>${esc(issue.scanned.by)}</a>. <a href="/sources/">כל המקורות</a></p>`)}
<section class="scr end ink" data-kind="end" data-name="סוף" data-form="${data({ f: 'title', text: 'השבוע\nבבינה', of: issue.scanned.n, picks })}">
  <div class="tx">
    <h2>זה היה השבוע</h2>
    <p class="say">${newest > issue.date ? `מאז יצא <a class="index" href="/${newest}/">גיליון חדש יותר</a>.` : 'הגיליון הבא יוצא ביום ראשון, ויחכה בעמוד הראשי.'}</p>
    <div class="go">${share(issue)}<a class="index" href="/#wall">לכל השבועות</a></div>
    <p class="note join" hidden>להמשיך מאותו מקום גם במכשיר אחר? <a href="/#me">להתחבר</a></p>
    <p class="note">${srcs(issue)}</p>
  </div>
</section>`);
}

/** An issue that came out as "רדאר AI", played by the same stage. */
function renderRadar(issue, newest) {
  const items = issue.stories, leads = items.filter((n) => !n.brief), rest = items.filter((n) => n.brief), names = [...new Set(rest.map((n) => n.shelf))];
  const GROUND = { 'מודלים ומחקר': 'mod', 'מודלים ותשתית': 'mod', 'מחקר וכיוונים חדשים': 'sci', 'מדיניות ורגולציה': 'geo', 'חלל ו־AI': 'il' };
  return reel(issue, newest, `
<section class="scr cover ink old" id="top" data-kind="cover" data-form="${data(word('רדאר\nAI'))}">
  <h1>רדאר AI</h1>
  <div class="tx">
    <p class="range">${tx(issue.range)}</p>
    <p class="say">${tx(issue.intro)}</p>
    <div class="go"><button class="play" type="button" hidden>שלושת הגדולים</button><button class="index" type="button" hidden>כל הסיפורים</button></div>
    <p class="note">גיליון מהארכיון. הוא יצא בשם ״רדאר AI״, לפני ש״השבוע בבינה״ בא במקומו.</p>
  </div>
</section>${leads.map(story).join('')}${names.map((name) => list(GROUND[name] || 'law', name, name, rest.filter((n) => n.shelf === name).map(brief).join(''))).join('')}${arr(issue.quick).length ? list('paper quick', 'בקצרה', 'בקצרה', issue.quick.map((q) => `
      <a class="row flash" ${link(q.url)} data-form="${data(word(q.src.replace(/^The /, '').split(' ').slice(0, 2).join('\n')))}"><span>${tx(q.text)}</span> <i>${esc(q.src)}</i></a>`).join('')) : ''}
<section class="scr end ink" data-kind="end" data-name="סוף" data-form="${data(word('רדאר\nAI'))}">
  <div class="tx">
    <h2>זה היה השבוע ההוא</h2>
    <p class="say">מאז יצאו גיליונות חדשים. <a class="index" href="/${newest}/">לגיליון של השבוע</a></p>
    <div class="go">${share(issue)}<a class="index" href="/#wall">לכל השבועות</a></div>
    <p class="note">${srcs(issue)}</p>
  </div>
</section>`);
}

// ---- the home page: this week, the noise it came from, and every story so far ----
/** Icons on a grid of seven by seven dots, like the letters of the numbers. */
const dots = (rows, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 28 28" aria-hidden="true">${rows.flatMap((r, y) => [...r].map((c, x) => (c === ' ' ? '' : `<circle cx="${2 + x * 4}" cy="${2 + y * 4}" r="${c === 'o' ? 1.15 : 1.85}"/>`))).join('')}</svg>`;
export const ICONS = {
  week: dots(['#######', '#ooooo#', '#o###o#', '#o###o#', '#o###o#', '#ooooo#', '#######']),
  all: dots(['### ###', '### ###', '### ###', '       ', '### ###', '### ###', '### ###']),
  kept: dots([' ##### ', ' ##### ', ' ##### ', ' ##### ', ' ##### ', ' ## ## ', ' #   # ']),
  me: dots(['  ###  ', '  ###  ', '  ###  ', '       ', ' ##### ', '#######', '#######']),
};
const HERO = 5, SHOWN = 8, BIG = [0, 5, 10, 15];
const keep = '<button class="keep" type="button" aria-label="לשמור" aria-pressed="false" hidden></button>';
const poster = (issue) => (n, i) => {
  const big = issue.radar ? i === 0 : BIG.includes(i);
  return `
  <article class="p ${n.topic}${big ? ' big' : ''}${n.image ? '' : ' bare'}" data-id="${issue.date}/${n.id}" data-t="${n.topic}"><a href="/${issue.date}/#${n.id}"><span class="ph">${n.image ? img(n, big ? 828 : 400) : `<b dir="ltr">${esc((n.form.f === 'text' ? n.form.text : n.steps[n.steps.length - 1].n).replace('\n', ' '))}</b>`}</span><span class="t">${tx(n.title)}</span>${big ? `<span class="s">${tx(n.teaser)}</span>` : ''}<i>${TOPICS[n.topic]}</i></a>${keep}</article>`;
};
const weekOf = (issue) => `<div class="posters">${issue.stories.map(poster(issue)).join('')}
</div>`;
const week = (issue, shown) => `
<section class="week" data-week="${issue.date}"${shown ? '' : ` data-more="/weeks/${issue.date}.html"`}>
  <header><h3 dir="${way(short(issue))}">${esc(short(issue))}</h3><p>${issue.radar ? '<bdi>רדאר AI</bdi>, ' : ''}${issue.stories.length} סיפורים</p><a href="/${issue.date}/">לגיליון</a></header>${shown ? weekOf(issue) : ''}
</section>`;

export function renderHome(issues) {
  const all = [...issues].reverse(), s = all[0], lead = s.stories.filter((n) => !n.brief).slice(0, HERO), first = lead[0], total = issues.reduce((k, x) => k + x.stories.length, 0);
  const scenes = lead.map((n) => ({ id: n.id, topic: n.topic, name: TOPICS[n.topic], title: n.title, form: n.form, steps: n.steps, sure: n.sure, src: pic(n, 828), raw: n.image, credit: n.credit }));
  return `${head({ title: 'השבוע בבינה', desc: 'ניוזלטר שבועי בעברית למי שבונים עם בינה מלאכותית: כלים, מודלים, מחקר, סייבר וגיאופוליטיקה. כל שבוע כ־30 סיפורים, קצרים על המסך ועמוקים בלחיצה.', url: `${SITE}/`, css: ['base.css', 'home.css'] })}
<body class="home" data-newest="${s.date}" ${topicsOf}>
<script>document.documentElement.className = 'js'</script>
<header class="bar ${first.topic}"><h1 class="mark"><a href="/">השבוע בבינה</a></h1></header>
<nav class="dock ${first.topic}" aria-label="ראשי">
  <a href="#top" data-go="week">${ICONS.week}<span>השבוע</span></a>
  <a href="#wall" data-go="all">${ICONS.all}<span>סיפורים</span></a>
  <a href="#kept" data-go="kept">${ICONS.kept}<span>שמורים</span></a>
  <a href="#me" data-go="me">${ICONS.me}<span>אני</span></a>
</nav>
<main>
<section class="hero ${first.topic}" id="top" data-scenes="${data(scenes)}">
  <div class="stage" aria-hidden="true"><div class="shots"></div><canvas id="grain"></canvas></div>
  <figure class="shot">${img(first, 828)}</figure>
  <div class="tx">
    ${cap(first.steps)}
    <h2><a href="/${s.date}/#${first.id}">${tx(first.title)}</a></h2>
    <div class="turns" hidden></div>
    <div class="go"><a class="play read" href="/${s.date}/">לקרוא את הגיליון</a><a class="index minute" href="/${s.date}/#play">השבוע בדקה</a></div>
  </div>
</section>
<section class="code-of-week ink" aria-label="הסיפורים של השבוע">
  <div class="stripes">${inOrder(s).map((n) => `<a class="${n.topic}" href="/${s.date}/#${n.id}" data-id="${s.date}/${n.id}" style="--w:${n.brief ? 1 : 2}" title="${esc(n.title)}"><span>${esc(n.title)}</span></a>`).join('')}</div>
  <p class="where"><span dir="${way(short(s))}">${esc(short(s))}</span> <b>${s.stories.length} סיפורים</b></p>
</section>
<section class="noise ink">
  <h2>הרעש שממנו זה יצא</h2>
  <p class="big"><b class="n">${s.scanned ? s.scanned.n.toLocaleString('en-US') : ''}</b> <span class="what">ידיעות על בינה מלאכותית יצאו השבוע. ${s.stories.length} מהן בגיליון.</span></p>
  <div class="live" hidden><p class="lbl"><i></i></p><div class="roll"><ul></ul></div></div>
  <p class="next">הגיליון הבא יוצא <b>ביום ראשון</b><span class="left"></span>. <a href="/sources/">מאיפה החדשות</a></p>
</section>
<section class="wall" id="wall">
  <div class="find">
    <h2>כל הסיפורים</h2>
    <label class="search" hidden><span>חיפוש</span><input type="search" enterkeyhint="search" autocomplete="off" placeholder="חיפוש ב־${total} סיפורים"></label>
    <div class="chips" hidden><button type="button" data-f="" aria-pressed="true">הכול</button>${Object.entries(TOPICS).map(([t, name]) => `<button type="button" class="${t}" data-f="${t}" aria-pressed="false">${name}</button>`).join('')}<button type="button" data-f="kept" aria-pressed="false">שמורים</button></div>
  </div>
  <p class="none" hidden></p>${all.map((x, i) => week(x, i < SHOWN)).join('')}
</section>
</main>
<footer class="ink">
  <p>״השבוע בבינה״ נכתב בכל שבוע בידי Claude, מודל של Anthropic, חברה שגם מופיעה בו. כל סיפור מקושר לדף שממנו נלקח.</p>
  <p><a href="/sources/">המקורות</a> <button class="install" type="button" hidden>להוסיף למסך הבית</button></p>
</footer>
${scripts('grain.js', 'forms.js', 'me.js', 'home.js')}
</body>
</html>
`;
}

/** Where the news comes from: every source, with what it brought this week (home.js fills the counts in). */
export function renderSources(sources) {
  const groups = Object.entries(TOPICS).map(([t, name]) => [t, name, sources.filter((s) => s.topic === t)]).filter(([, , l]) => l.length), auto = sources.filter((s) => s.feed).length, mail = sources.filter((s) => !s.feed && s.how !== 'web').length;
  return `${head({ title: 'מאיפה החדשות, השבוע בבינה', desc: `${sources.length} המקורות של השבוע בבינה, ומה הביא כל אחד מהם השבוע.`, url: `${SITE}/sources/`, css: ['base.css', 'home.css'], color: '#10131A' })}
<body class="sources ink" ${topicsOf}>
<script>document.documentElement.className = 'js'</script>
<header class="bar"><h1 class="mark"><a href="/">השבוע בבינה</a></h1></header>
<main>
  <h2>מאיפה החדשות</h2>
  <p class="say">${auto} אתרים, בלוגים וקבצי שינויים נאספים פעמיים ביום, לבד. ${mail} ניוזלטרים נקראים מהמייל. פעם בשבוע Claude עובר על הכול, פותח את הכתבות עצמן ובוחר כ־30 סיפורים.</p>
  <p class="big" hidden><b class="n"></b> <span class="what"></span></p>${groups.map(([t, name, l]) => `
  <section class="${t}"><h3>${name}</h3>
    <ul>${l.map((s) => `<li data-src="${s.id}"><a ${link(s.home)}>${esc(s.name)}</a>${s.feed ? '<b dir="ltr"></b><i class="dots"></i>' : `<em>${s.how === 'web' ? 'באתר' : 'במייל'}</em>`}</li>`).join('')}</ul></section>`).join('')}
  <p class="note">המספר ליד כל מקור הוא כמה כותרות הגיעו ממנו בשבעת הימים האחרונים. מי שחסר כאן מקור טוב, אפשר לומר ונוסיף.</p>
</main>
${scripts('me.js', 'home.js')}
</body>
</html>
`;
}

/** Signing in with Google from the address that Google already knows (site/enter.js tells why). */
export const renderEnter = () => `${head({ title: 'כניסה, השבוע בבינה', desc: 'כניסה עם Google לשבוע בבינה.', url: `${SITE}/enter/`, css: ['base.css', 'home.css'], index: false })}
<body class="enter paper">
<main><p class="mark">השבוע בבינה</p><h2>כניסה עם Google</h2><p class="say">חלון של Google ייפתח, ואחריו חוזרים לניוזלטר.</p><div class="go"><button class="play" type="button">להמשיך ל־Google</button><a class="index" href="${SITE}/#me">חזרה</a></div><p class="note" role="status"></p></main>
${scripts('me.js', 'enter.js')}
</body>
</html>
`;
const render404 = () => `${head({ title: 'אין כאן כלום, השבוע בבינה', desc: 'הדף הזה לא קיים.', url: `${SITE}/`, css: ['base.css', 'home.css'], index: false })}
<body class="enter paper"><main><p class="mark">השבוע בבינה</p><h2>רק רעש</h2><p class="say">בכתובת הזאת אין דף. הגיליון של השבוע וכל הסיפורים נמצאים בעמוד הראשי.</p><div class="go"><a class="play" href="/">לעמוד הראשי</a></div></main></body>
</html>
`;

// ---- files -----------------------------------------------------------------------------------------------
/** Asks a picture's address the way a reader's browser will: without saying where from. */
export async function pictureOk(u) {
  for (let k = 0; k < 2; k++) {
    try {
      const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36', accept: 'image/avif,image/webp,image/*;q=.8', range: 'bytes=0-2047' }, signal: AbortSignal.timeout(20000) });
      r.body?.cancel().catch(() => {});
      if ([401, 403, 405, 429, 503].includes(r.status)) { console.warn(`picture not checked, its site answered ${r.status}: ${u}`); return true; }
      if (r.ok && /^(image\/|application\/octet-stream|binary\/)/.test(r.headers.get('content-type') || '')) return true;
      if (r.status < 500) { console.warn(`no picture there (${r.status} ${r.headers.get('content-type')}): ${u}`); return false; }
    } catch (e) { if (k) console.warn(`no answer (${e.cause?.code || e.name}): ${u}`); }
  }
  return false;
}
const plain = (n) => [n.title, n.teaser, n.src, ...arr(n.points).flatMap((p) => [p.head, p.text]), ...arr(n.facts).flatMap((f) => [f.n, f.text]), n.quote?.text, n.quote?.by].filter(Boolean).join(' ');

/** Every page and file of the site, as [path, content]. */
export function pages(issues = loadIssues(), sources = loadSources()) {
  const newest = issues[issues.length - 1], older = [...issues].reverse().slice(SHOWN);
  const version = createHash('md5').update(readdirSync(ASSETS).filter((f) => /\.(js|css)$/.test(f)).sort().map((f) => readFileSync(join(ASSETS, f), 'utf8')).join('')).digest('hex').slice(0, 8);
  const core = ['/', '/assets/fonts/noto-he.woff2', '/assets/fonts/noto-la.woff2', '/assets/fonts/handjet-he.woff2', '/assets/fonts/handjet-la.woff2', ...['base.css', 'issue.css', 'home.css', 'grain.js', 'forms.js', 'me.js', 'home.js', 'issue.js'].map(own)];
  return [
    ['index.html', renderHome(issues)],
    ...issues.map((s) => [`${s.date}/index.html`, renderIssue(s, newest.date)]),
    ...older.map((s) => [`weeks/${s.date}.html`, weekOf(s)]),
    ['sources/index.html', renderSources(sources)], ['enter/index.html', renderEnter()], ['404.html', render404()],
    ['index.json', JSON.stringify({ newest: newest.date, issues: issues.map((s) => ({ date: s.date, name: nameOf(s), range: short(s), stories: inOrder(s).map((n) => n.id) })) })],
    ['search.json', JSON.stringify(Object.fromEntries(issues.flatMap((s) => s.stories.map((n) => [`${s.date}/${n.id}`, plain(n)]))))],
    ['sources.json', JSON.stringify(sources)],
    ['sw.js', readFileSync(join(ASSETS, 'sw.js'), 'utf8').replace('__VERSION__', version).replace("'__CORE__'", JSON.stringify(core)).replace('__NEWEST__', newest.date)],
    ['robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`],
    ['sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...issues.map((s) => `${s.date}/`), 'sources/'].map((p) => `<url><loc>${SITE}/${p}</loc></url>`).join('')}</urlset>\n`],
    ['manifest.webmanifest', JSON.stringify({ id: '/', name: 'השבוע בבינה', short_name: 'השבוע בבינה', description: 'ניוזלטר שבועי בעברית למי שבונים עם בינה מלאכותית.', lang: 'he', dir: 'rtl', start_url: '/', scope: '/', display: 'standalone', background_color: '#EDF0F3', theme_color: '#EDF0F3', categories: ['news'],
      icons: [['icon-192.png', '192x192', 'any'], ['icon-512.png', '512x512', 'any'], ['icon-mask.png', '512x512', 'maskable']].map(([f, sizes, purpose]) => ({ src: `/assets/${f}`, sizes, type: 'image/png', purpose })),
      shortcuts: [{ name: 'הגיליון של השבוע', url: `/${newest.date}/` }, { name: 'שמורים', url: '/#kept' }] })],
  ];
}

const API = 'https://kuebdwfimmpxfewmjubr.supabase.co';
/** What Vercel should do with the files: its Build Output API. */
export function config(issues = loadIssues()) {
  const hosts = [...new Set(issues.flatMap((s) => s.stories.map((n) => n.image).filter((u) => u && !u.startsWith('/')).map((u) => new URL(u).hostname)))].sort();
  const csp = ["default-src 'self'", "script-src 'self' 'sha256-" + createHash('sha256').update("document.documentElement.className = 'js'").digest('base64') + "' https://apis.google.com", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: https:", "font-src 'self'", `connect-src 'self' ${API} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com`, 'frame-src https://radar-ai-a231a.firebaseapp.com https://accounts.google.com', "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'self' https://claude.ai https://*.claude.ai"].join('; ');
  return {
    version: 3,
    routes: [
      { src: '^/(\\d{4}-\\d{2}-\\d{2}|sources|enter)$', headers: { Location: '/$1/' }, status: 308 },
      { src: '^/.*$', headers: { 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' }, continue: true },
      { src: '^/assets/.*$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*' }, continue: true },
      { src: '^/(sources|index)\\.json$', headers: { 'Access-Control-Allow-Origin': '*' }, continue: true },
      { src: '^/sw\\.js$', headers: { 'Cache-Control': 'no-cache' }, continue: true },
      { handle: 'filesystem' },
      { src: '^/.*$', dest: '/404.html', status: 404 },
    ],
    images: { sizes: WIDTHS, qualities: [QUALITY], domains: [], remotePatterns: hosts.map((h) => ({ protocol: 'https', hostname: `^${h.replace(/[.]/g, '\\.')}$` })), minimumCacheTTL: 2678400, formats: ['image/webp'] },
  };
}

/** Writes the pages and the files they use into a folder. */
export function write(dir, list = pages()) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  cpSync(ASSETS, join(dir, 'assets'), { recursive: true, filter: (f) => !f.endsWith('sw.js') });
  for (const [p, body] of list) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), body); }
  return list.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [arg, to] = process.argv.slice(2);
  try {
    const issues = loadIssues(), sources = loadSources(), newest = issues[issues.length - 1].date;
    if (arg === '--check') console.log(`${issues.length} issues and ${sources.length} sources are valid; newest ${newest}`);
    else if (arg === '--out' && to) console.log(`${to}: ${write(to, pages(issues, sources))} pages, newest ${newest}`);
    else if (!arg) { const out = join(ROOT, '.vercel', 'output'); console.log(`${write(join(out, 'static'), pages(issues, sources))} pages, newest ${newest}`); writeFileSync(join(out, 'config.json'), JSON.stringify(config(issues), null, 2)); }
    else { console.error('usage: node build.mjs [--check | --out <dir>]'); process.exit(2); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
