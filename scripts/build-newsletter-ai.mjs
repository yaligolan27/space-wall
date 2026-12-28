// The weekly AI newsletter ("השבוע בבינה"), built from data. It stands beside "השבוע בחלל" and shares nothing with it
// but the idea: one JSON file an issue, checked here and turned into pages.
//
//   newsletter-ai/issues/<YYYY-MM-DD>.json   an issue (how to write one, and where its news comes from: newsletter-ai/README.md)
//   ai-weekly/<date>/index.html              its page
//   ai-weekly/archive/index.html             every issue, newest first
//   ai-weekly/index.html                     goes to the newest issue
//
//   node scripts/build-newsletter-ai.mjs --check     validate the issues, write nothing
//   node scripts/build-newsletter-ai.mjs <outDir>    write the pages into <outDir> (scripts/build-pages.mjs does this)
//   node scripts/build-newsletter-ai.mjs --preview <outDir>    the newest issue, to show before it is public
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, cpSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'app', 'ai-weekly', 'assets');
export const ISSUES_DIR = join(ROOT, 'newsletter-ai', 'issues');
export const SITE = 'https://yaligolan27.github.io/space-wall/ai-weekly';

/** The five topics. Each has a colour of its own (assets/issue.css). */
export const TOPICS = { il: 'ישראל', sec: 'ביטחון וסייבר', law: 'כסף וחברה', sci: 'מדע ורובוטים', mod: 'מודלים וכלים' };
/** How sure a story is, by who says it. The surer, the sharper its picture (assets/issue.js, SURE). */
export const SURE = {
  4: ['מאומת', 'הודעה רשמית, פסק דין, הצבעה או מחקר שעבר ביקורת'],
  3: ['נבדק חלקית', 'כמה מקורות מסכימים, או שחלק מהבדיקה עוד חסר'],
  2: ['לפי צד אחד', 'רק החברה או החוקר אומרים את זה'],
  1: ['לא מאושר', 'דיווח ממקורות בלי שם'],
};
/** The screens of headlines, by topic. */
const SHELVES = [['sec', ['sec']], ['mod', ['mod', 'sci']], ['law', ['law', 'il']]];
await import(pathToFileURL(join(ASSETS, 'forms.js')).href);
const FORMS = globalThis.FORMS.names;

// ---- small helpers ---------------------------------------------------------------------------------------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Text for the page: escaped, with date spans ("19–27.12") kept left-to-right inside Hebrew. */
const tx = (s) => esc(s).replace(/\d{1,2}(?:\.\d{1,2})?[–-]\d{1,2}\.\d{1,2}(?:\.\d{4})?/g, (m) => `<span dir="ltr">${m}</span>`);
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
/** Everything wrong with an issue, as readable lines; an empty list means it can be published. */
export function validateIssue(issue, name = '') {
  const errs = [], bad = (m) => errs.push(m);
  const str = (v, what, min, max) => {
    if (typeof v !== 'string' || !v.trim()) return bad(`${what}: חסר`);
    if (/[<>]/.test(v)) bad(`${what}: אסור לכתוב תגיות HTML (< או >)`);
    if (v !== v.trim() || /\s{2,}/.test(v)) bad(`${what}: רווחים מיותרים`);
    if (/[—]|->|→/.test(v)) bad(`${what}: בלי קו מפריד ארוך ובלי חצים`);
    if (min && v.length < min) bad(`${what}: קצר מדי (${v.length} תווים, לפחות ${min})`);
    if (max && v.length > max) bad(`${what}: ארוך מדי (${v.length} תווים, עד ${max})`);
  };
  const url = (v, what) => { if (!isUrl(v)) bad(`${what}: צריך קישור https מלא`); };
  const form = (f, what) => { if (!f || !FORMS.includes(f.f)) bad(`${what}.f: "${f?.f}" אינה אחת הצורות (${FORMS.join(', ')})`); };
  const steps = (l, what) => {
    if (arr(l).length < 1 || arr(l).length > 3) bad(`${what}: 1 עד 3 שלבים`);
    arr(l).forEach((s, i) => { if (!(s.light >= 0 && s.light <= 1)) bad(`${what}[${i}].light: בין 0 ל־1`); str(s.n, `${what}[${i}].n`, 1, 8); str(s.text, `${what}[${i}].text`, 4, 44); if (s.count != null && s.count !== true && s.count !== 'on') bad(`${what}[${i}].count: true, "on", או בלי`); });
  };
  if (!issue || typeof issue !== 'object') return ['הקובץ אינו אובייקט JSON'];

  if (!realDate(issue.date)) bad('date: צריך תאריך אמיתי בצורה YYYY-MM-DD');
  if (name && issue.date && name !== issue.date) bad(`date: שם הקובץ (${name}) לא תואם לתאריך הגיליון (${issue.date})`);
  str(issue.range, 'range', 5, 60);
  str(issue.intro, 'intro', 40, 180);
  if (!(issue.scanned?.n > 0)) bad('scanned.n: כמה ידיעות נספרו השבוע'); str(issue.scanned?.by, 'scanned.by', 2, 40); url(issue.scanned?.url, 'scanned.url');

  const items = arr(issue.stories), screens = items.filter((n) => !n?.brief), briefs = items.filter((n) => n?.brief);
  if (screens.length < 7 || screens.length > 13) bad(`stories: ${screens.length} סיפורים עם מסך משלהם, צריך 7 עד 13. לשאר כותבים "brief": true`);
  if (briefs.length < 6 || briefs.length > 14) bad(`stories: ${briefs.length} כותרות (brief), צריך 6 עד 14`);
  if (items.some((n, i) => i && !n?.brief && items[i - 1]?.brief)) bad('stories: קודם הסיפורים שיש להם מסך, ואחריהם הכותרות (brief)');
  for (const [t, topics] of SHELVES) { const k = briefs.filter((n) => topics.includes(n.topic)).length; if (k < 2 || k > 5) bad(`stories: ${k} כותרות במדף "${TOPICS[t]}", צריך 2 עד 5`); }
  const T = new Set(), U = new Set();
  items.forEach((n, i) => {
    const w = `stories[${i}]`; if (!n || typeof n !== 'object') return bad(`${w}: חסר`);
    if (!TOPICS[n.topic]) bad(`${w}.topic: אחד מ-${Object.keys(TOPICS).join(', ')}`);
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
// Every screen is a poster in one flat colour. Behind them all stands one canvas (assets/grain.js) on which 22,000 grains
// come out of noise into the story's form (assets/forms.js), and then the article's picture opens through halftone dots
// (assets/issue.js plays it). Without scripts or WebGL it is a plain page of posters, pictures and sentences.
const A = '../assets';
/** A page's own scripts and styles carry their content's mark, so a phone never pairs a new page with an old file. */
const own = (f) => `${A}/${f}?v=${createHash('md5').update(readFileSync(join(ASSETS, f))).digest('hex').slice(0, 8)}`;
const ICON = `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="%23EDF0F3"/><g fill="%2310131A">${[0, 1, 2, 3].flatMap((y) => [0, 1, 2, 3].map((x) => (x === 2 && y === 1 ? '' : `<circle cx="${20 + x * 20}" cy="${20 + y * 20}" r="${4 + (x + 3 - y) * 0.9}"/>`))).join('')}</g><circle cx="60" cy="40" r="13" fill="%23DB331B"/></svg>`;

const head = ({ title, desc, url, og, color = '#EDF0F3' }) => `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href='${ICON}'>
<link rel="canonical" href="${url}">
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
<link rel="preload" href="${A}/fonts/noto-he.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${A}/fonts/handjet-la.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${own('issue.css')}">
</head>`;

const sure = (n) => `<span class="sure" data-n="${n}"><i></i><i></i><i></i><i></i><span>${SURE[n][0]}</span></span>`;
const from = (n) => `<span class="from"><time>${tx(n.date)}</time> <a ${link(n.url)}>${esc(n.src)}</a></span>`;
const shot = (n) => `<figure class="shot"><img src="${esc(n.image)}" alt="${esc(n.alt)}" loading="lazy" referrerpolicy="no-referrer"><figcaption>תמונה: ${tx(n.credit)}</figcaption></figure>`;
const cap = (steps) => { const s = steps[steps.length - 1]; return `<p class="cap${s.n.length > 5 ? ' long' : ''}"><b dir="ltr">${esc(s.n)}</b> <span>${tx(s.text)}</span></p>`; };
/** The depth of a story. issue.js opens it as a sheet; without scripts it unfolds in place. */
const deep = (n) => `<details class="deep"><summary>לעומק</summary><div class="more">
      <ul class="facts">${arr(n.facts).map((f) => `<li><b dir="ltr">${esc(f.n)}</b> <span>${tx(f.text)}</span></li>`).join('')}</ul>${n.quote ? `
      <blockquote><q>${tx(n.quote.text)}</q><cite>${tx(n.quote.by)}</cite></blockquote>` : ''}
      <dl>${arr(n.points).map((p) => `<div><dt>${tx(p.head)}</dt><dd>${tx(p.text)}</dd></div>`).join('')}</dl>
      <div class="certain"><h4>כמה זה בטוח</h4>${sure(n.sure)}<p>${tx(n.why)}</p></div>${arr(n.links).length ? `
      <p class="links">עוד על זה: ${n.links.map(([t, u]) => `<a ${link(u)}>${esc(t)}</a>`).join(', ')}</p>` : ''}
    </div></details>`;
/** What the stage needs to play a story: its form, the steps it tells and how sure it is. */
const play = (n) => `data-form="${data(n.form)}" data-steps="${data(n.steps)}" data-sure="${n.sure}"`;

const story = (n) => `
<article class="scr story ${n.topic}" id="${n.id}" data-kind="story" data-name="${TOPICS[n.topic]}" ${play(n)}>
  ${shot(n)}
  <div class="tx">
    <h2><a ${link(n.url)}>${tx(n.title)}</a></h2>
    <p class="say">${tx(n.teaser)}</p>
    ${cap(n.steps)}
    <div class="foot">${sure(n.sure)}${from(n)}</div>
    ${deep(n)}
  </div>
</article>`;
const brief = (n) => `
    <article class="row brief ${n.topic}" id="${n.id}" data-name="${TOPICS[n.topic]}" ${play(n)}>
      ${shot(n)}
      <h3><a ${link(n.url)}>${tx(n.title)}</a></h3>
      <p class="say">${tx(n.teaser)}</p>
      <div class="foot">${sure(n.sure)}${from(n)}</div>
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

/** One issue's page. */
export function renderIssue(issue) {
  const url = `${SITE}/${issue.date}/`, range = issue.range.replace(/\s+\d{4}$/, '');
  const items = issue.stories.map((n, i) => ({ ...n, id: `s${i}` })), scenes = items.filter((n) => !n.brief), rest = items.filter((n) => n.brief), half = Math.ceil(scenes.length * 0.6);
  const picks = items.map((n) => Object.keys(TOPICS).indexOf(n.topic)), used = Object.keys(TOPICS).filter((t) => items.some((n) => n.topic === t));
  const numbers = list('ink', 'במספרים', 'השבוע במספרים', issue.numbers.map((x) => { const n = items.find((k) => k.url === x.url || arr(k.links).some((l) => l[1] === x.url)); return `
      <a class="row num" ${link(x.url)}${n ? ` data-story="${n.id}"` : ''} data-form="${data(word(x.n))}"><b dir="ltr">${esc(x.n)}</b> <span>${tx(x.text)}</span></a>`; }).join(''));
  const shelves = SHELVES.map(([t, topics]) => list(t, TOPICS[t], TOPICS[t], rest.filter((n) => topics.includes(n.topic)).map(brief).join(''))).join('');
  const w = issue.word, table = issue.table, top = table ? table.rows[0].n : 1;
  const sources = [...new Set(items.map((n) => n.src))];
  const wa = `https://wa.me/?text=${encodeURIComponent(`השבוע בבינה, ${range}`)}%0A${encodeURIComponent(url)}`;

  return `${head({ title: 'השבוע בבינה', og: `השבוע בבינה, ${range}`, desc: issue.intro, url })}
<body>
<script>document.documentElement.className = 'js'</script>
<div class="stage" aria-hidden="true"><div class="shots"></div><canvas id="grain"></canvas></div>
<header class="bar">
  <a class="mark" href="#top">השבוע בבינה</a>
  <span class="now" aria-hidden="true"></span>
  <div class="tools"><button class="run" type="button" hidden></button><button class="menu" type="button" aria-label="תוכן הגיליון" hidden></button></div>
  <div class="strip" aria-hidden="true"></div>
</header>
<main class="reel" tabindex="-1">
<section class="scr cover paper" id="top" data-kind="cover" data-form="${data({ f: 'title', text: 'השבוע\nבבינה', of: issue.scanned.n, picks })}">
  <h1>השבוע בבינה</h1>
  <div class="tx">
    <p class="range">${esc(issue.range)}</p>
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
    <p class="note">מדביקים בכל צ׳אט. לא מדביקים מידע מסווג, פנימי או אישי.</p>`)}${table ? list('paper table', 'מי מוביל', 'מי מוביל השבוע', table.rows.map((m) => `
      <div class="row model" data-form="${data(word(String(m.n)))}"><span class="name"><bdi>${esc(m.name)}</bdi> <i>${esc(m.by)}</i></span><i class="dots" style="--n:${(m.n / top).toFixed(3)}"></i><b dir="ltr">${m.n}</b><span class="cost" dir="ltr">${esc(m.cost)}</span></div>`).join(''), `
    <p class="note">${tx(table.note)} <a ${link(table.url)}>${esc(table.src)}</a>, <span dir="ltr">${esc(table.date)}</span></p>`) : ''}${arr(issue.dates).length ? list('ink dates', 'ביומן', 'ביומן', issue.dates.map((e) => `
      <a class="row date" ${link(e.url)} data-end="${lastDay(e.when, issue.date)}" data-form="${data(word(e.when))}"><b dir="ltr">${esc(e.when)}</b> <span>${tx(e.title)} <i>${esc(e.place)}</i></span></a>`).join('')) : ''}${list('paper how', 'איך זה נעשה', 'ככל שהמקור בטוח יותר, התמונה חדה יותר', [4, 3, 2, 1].map((k) => `
      <button class="row level" type="button" data-form="${data(word({ 4: 'מאומת', 3: 'נבדק\nחלקית', 2: 'לפי\nצד אחד', 1: 'לא\nמאושר' }[k]))}" data-sure="${k}">${sure(k)}<span>${SURE[k][1]}</span></button>`).join(''), `
    <p class="note">הגיליון נכתב בידי Claude, מודל של Anthropic, חברה שגם מופיעה בו. כל סיפור מקושר לדף שממנו נלקח. ספירת הידיעות: <a ${link(issue.scanned.url)}>${esc(issue.scanned.by)}</a>.</p>`)}
<section class="scr end ink" data-kind="end" data-name="סוף" data-form="${data({ f: 'title', text: 'השבוע\nבבינה', of: issue.scanned.n, picks })}">
  <div class="tx">
    <h2>זה היה השבוע</h2>
    <p class="say">יש מי שכדאי שיידע? אפשר להעביר הלאה.</p>
    <div class="go"><a class="play share" ${link(wa)} data-url="${url}" data-text="${esc(`השבוע בבינה, ${range}`)}">לשתף את הגיליון</a><a class="index" href="../archive/">כל הגיליונות</a></div>
    <p class="note">המקורות בגיליון: ${sources.map((s) => `<bdi>${esc(s)}</bdi>`).join(', ')}.</p>
  </div>
</section>
</main>
<script src="${own('grain.js')}"></script>
<script src="${own('forms.js')}"></script>
<script src="${own('issue.js')}"></script>
</body>
</html>
`;
}

/** Every issue, newest first. */
export function renderArchive(issues) {
  return `${head({ title: 'השבוע בבינה, כל הגיליונות', desc: 'כל הגיליונות של השבוע בבינה, הניוזלטר השבועי על בינה מלאכותית.', url: `${SITE}/archive/` })}
<body class="archive paper">
<main>
  <h1>השבוע בבינה</h1>
  <p class="say">כל הגיליונות, מהחדש לישן.</p>${[...issues].reverse().map((s) => `
  <a class="row" href="../${s.date}/"><b dir="ltr">${Number(s.date.slice(8))}.${Number(s.date.slice(5, 7))}</b> <span>${esc(s.range)}<i>${tx(s.intro)}</i></span></a>`).join('')}
</main>
</body>
</html>
`;
}
const renderHome = (date) => `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><title>השבוע בבינה</title>
<meta http-equiv="refresh" content="0;url=${date}/"><link rel="canonical" href="${SITE}/${date}/"></head>
<body><a href="${date}/">לגיליון האחרון</a></body></html>
`;

// ---- pictures and files ----------------------------------------------------------------------------------
/** Asks a picture's address the way a reader's browser will: without saying where from. A site that only turns robots
 *  away (401, 403, 429, 503) keeps its picture, with a warning; one that has no picture there loses it. */
export async function pictureOk(u) {
  for (let k = 0; k < 2; k++) {
    try {
      const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36', accept: 'image/avif,image/webp,image/*;q=.8', range: 'bytes=0-2047' }, signal: AbortSignal.timeout(20000) });
      r.body?.cancel().catch(() => {});
      if ([401, 403, 405, 429, 503].includes(r.status)) { console.warn(`picture kept, but its site answered ${r.status}: ${u}`); return true; }
      if (r.ok && /^(image\/|application\/octet-stream|binary\/)/.test(r.headers.get('content-type') || '')) return true;
      if (r.status < 500) { console.warn(`picture left out (${r.status} ${r.headers.get('content-type')}): ${u}`); return false; }
    } catch (e) { if (k) console.warn(`picture left out (${e.cause?.code || e.name}): ${u}`); }
  }
  return false;
}
const bare = (html) => html.replace(/\s*<figure class="shot"><img src="([^"]+)"[\s\S]*?<\/figure>/g, (m, u) => (bare.off.has(u) ? '' : m));

/** Writes the newsletter into the built site. */
export async function buildNewsletterAi(out, { verifyPictures = false } = {}) {
  const issues = loadIssues(); if (!issues.length) return { issues, newest: null };
  const dir = join(out, 'ai-weekly'), put = (p, html) => { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), html); };
  if (!existsSync(join(dir, 'assets'))) cpSync(ASSETS, join(dir, 'assets'), { recursive: true });
  const newest = issues[issues.length - 1]; bare.off = new Set();
  if (verifyPictures) { const all = newest.stories.map((n) => n.image), ok = await Promise.all(all.map(pictureOk)); all.forEach((u, i) => { if (!ok[i]) bare.off.add(esc(u)); }); }
  for (const s of issues) put(`${s.date}/index.html`, bare(renderIssue(s)));
  put('archive/index.html', renderArchive(issues)); put('index.html', renderHome(newest.date));
  return { issues, newest: newest.date };
}

/** The newest issue, to show before it is public: index.html with its files beside it, for a private link (an artifact on
 *  claude.ai, where the articles' pictures are blocked), and the same page as one file to open from a folder, pictures
 *  and all. Neither points to an address that does not exist yet. */
export function buildPreview(out) {
  const issues = loadIssues(), s = issues[issues.length - 1], one = `ai-weekly-${s.date}.html`, read = (f) => readFileSync(join(ASSETS, f), 'utf8');
  const page = renderIssue(s).replace(/<link rel="canonical"[^>]*>\n|<meta (?:property="og:|name="twitter:)[^>]*>\n/g, '').replaceAll(`${A}/`, 'assets/').replace(/\?v=[0-9a-f]{8}/g, '')
    .replace('</head>', '<style>.end .go,.send{display:none!important}</style>\n</head>').replace('יש מי שכדאי שיידע? אפשר להעביר הלאה.', 'זו תצוגה לפני פרסום. בגיליון עצמו יהיה כאן קישור להעברה הלאה.');
  mkdirSync(out, { recursive: true }); cpSync(ASSETS, join(out, 'assets'), { recursive: true, filter: (f) => !f.endsWith('og.jpg') });
  writeFileSync(join(out, 'index.html'), page.replace('</title>', `</title>\n<meta name="claude:search" content="גיליון של השבוע בבינה, ניוזלטר שבועי בעברית על בינה מלאכותית, ${esc(s.range)}. ${s.stories.length} סיפורים, כל אחד פוסטר צבעוני שמתגבש מגרגרים של רעש. גוללים מסיפור לסיפור, ולחיצה פותחת את העומק, המקור וכמה הוא בטוח. Weekly AI news digest in Hebrew.">`));
  writeFileSync(join(out, one), page.replace(/<link rel="preload"[^>]*>\n/g, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${read('issue.css').replace(/url\(fonts\/([\w-]+\.woff2)\)/g, (m, f) => `url(data:font/woff2;base64,${readFileSync(join(ASSETS, 'fonts', f)).toString('base64')})`)}</style>`)
    .replace(/<script src="assets\/([\w-]+\.js)"><\/script>/g, (m, f) => `<script>\n${read(f)}</script>`));
  return { date: s.date, one };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  if (!arg || (arg === '--preview' && !process.argv[3])) { console.error('usage: build-newsletter-ai.mjs --check | <outDir> | --preview <outDir>'); process.exit(2); }
  try {
    if (arg === '--check') { const l = loadIssues(); console.log(`${l.length} AI issue(s) valid; newest ${l[l.length - 1]?.date ?? 'none'}`); }
    else if (arg === '--preview') { const r = buildPreview(process.argv[3]); console.log(`${process.argv[3]}: index.html and ${r.one}`); }
    else { const r = await buildNewsletterAi(arg); console.log(`ai-weekly: newest ${r.newest}, ${r.issues.length} built`); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
