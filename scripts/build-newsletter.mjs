// The weekly newsletter ("השבוע בחלל"), built from data.
//
// Each issue is one file, newsletter/issues/<YYYY-MM-DD>.json (how to write one: newsletter/README.md). This script
// checks every issue and turns it into the pages the site serves:
//   rakia-weekly/<date>/index.html   the issue
//   rakia-weekly/archive/index.html  every issue, newest first
//   rakia-weekly/index.html          goes to the newest issue
//   data/en.json                     the wall's English dictionary, with the newest issues' English added
// The issue page keeps the markup that lib/newsletter.ts (parseIssue) reads, because the wall's server imports the
// newest issue from the published page every morning; agent/test/newsletter-build.test.mts holds the two together.
//
//   node scripts/build-newsletter.mjs --check     validate the issues, write nothing (CI, the publish workflow)
//   node scripts/build-newsletter.mjs <outDir>    write the pages into <outDir> (scripts/build-pages.mjs does this)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ISSUES_DIR = join(ROOT, 'newsletter', 'issues');
export const SITE = 'https://yaligolan27.github.io/space-wall/rakia-weekly';
/** Issues that are plain files under app/rakia-weekly/ (written before this script), for the archive. */
export const LEGACY = [{ date: '2026-11-05', range: '25 באוקטובר עד 3 בנובמבר 2026', intro: 'המודיעין האמריקאי חשף תמונה של מטוס החלל הסודי של סין צמוד ללוויין, אירופה מממנת חלליות הגנה, וסין קבעה מועד לנחיתה בירח.' }];

export const CATS = ['חלל ביטחוני', 'גאופוליטיקה', 'SpaceX', 'מדיניות', 'החלל החדש', 'טכנולוגיות פורצות דרך', 'שיגורים', 'חקר החלל', 'מדע'];
/** What moves around the globe for a story (assets/issue.js draws them): many satellites, a rocket climbing, a shot fired
 *  from orbit, a warning satellite watching for heat, satellites following an aircraft, satellites going dark over a place,
 *  and lines of trade between countries. */
export const FX = ['swarm', 'launch', 'strike', 'watch', 'track', 'jam', 'links'];
/** Issues from this day on carry a layer of depth under every story. */
const DEEP_SINCE = '2026-12-23';
/** Issues from this day on carry a picture from the article on every story. */
const PICTURES_SINCE = '2026-12-23';
/** The headline screens, by category. */
const SHELVES = [['ביטחון ומדיניות', ['חלל ביטחוני', 'גאופוליטיקה', 'מדיניות']], ['תעשייה ושיגורים', ['SpaceX', 'החלל החדש', 'שיגורים']], ['מדע וטכנולוגיה', ['טכנולוגיות פורצות דרך', 'חקר החלל', 'מדע']]];
const STATUSES = ['Go', 'TBC', 'TBD', 'Hold', 'Success', 'Failure', 'Partial', 'In Flight'];

// ---- small helpers ---------------------------------------------------------------------------------------
const HE = /[\u0590-\u05FF]/;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Text for the page: escaped, with date spans ("17–19.11", "31.3–1.4.2027") kept left-to-right inside Hebrew. */
const tx = (s) => esc(s).replace(/\d{1,2}(?:\.\d{1,2})?[–-]\d{1,2}\.\d{1,2}(?:\.\d{4})?/g, (m) => `<span dir="ltr">${m}</span>`);
const isUrl = (s) => typeof s === 'string' && /^https:\/\/[^\s"'<>]+$/.test(s);
/** A picture address safe inside style="background-image:url('…')" (and for the parser, which stops at ' " or ")"). */
const cssUrl = (u) => String(u).replace(/'/g, '%27').replace(/"/g, '%22').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20');
const realDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const arr = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
/** The last day a short date text means ("13.12", "27–29.10", "11–14.1.2027"), as YYYY-MM-DD near `ref`; null if none. Same rule as lib/newsletter.ts endDate. */
export function lastDay(s, ref) {
  const all = [...String(s).matchAll(/(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?/g)], m = all[all.length - 1];
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]);
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
  let y = m[3] ? Number(m[3]) : Number(ref.slice(0, 4));
  const rm = Number(ref.slice(5, 7));
  if (!m[3] && mo < rm - 6) y += 1;
  if (!m[3] && mo > rm + 6) y -= 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const firstDay = (s) => { const m = /(\d{1,2})(?:[–-]\d{1,2})?\.(\d{1,2})|(\d{1,2})\.(\d{1,2})[–-]/.exec(String(s)); return m ? { d: Number(m[1] || m[3]), mo: Number(m[2] || m[4]) } : null; };

// ---- validation ------------------------------------------------------------------------------------------
/** Everything wrong with an issue, as readable lines; an empty list means it can be published. */
export function validateIssue(issue, name = '') {
  const errs = [], bad = (m) => errs.push(m);
  const str = (v, what, min, max) => {
    if (typeof v !== 'string' || !v.trim()) return bad(`${what}: חסר`);
    if (/[<>]/.test(v)) bad(`${what}: אסור לכתוב תגיות HTML (< או >)`);
    if (v !== v.trim() || /\s{2,}/.test(v)) bad(`${what}: רווחים מיותרים`);
    if (min && v.length < min) bad(`${what}: קצר מדי (${v.length} תווים, לפחות ${min})`);
    if (max && v.length > max) bad(`${what}: ארוך מדי (${v.length} תווים, עד ${max})`);
  };
  const opt = (v, what, min, max) => { if (v != null && v !== '') str(v, what, min, max); };
  const en = (v, what, max) => { str(v, what, 3, max); if (typeof v === 'string' && HE.test(v)) bad(`${what}: צריך להיות באנגלית`); };
  const url = (v, what) => { if (!isUrl(v)) bad(`${what}: צריך קישור https מלא`); };
  const point = (v, what) => { if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isFinite) || Math.abs(v[0]) > 180 || Math.abs(v[1]) > 90) bad(`${what}: קו אורך (מזרח חיובי, עד 180) ואז קו רוחב (צפון חיובי, עד 90)`); };
  if (!issue || typeof issue !== 'object') return ['הקובץ אינו אובייקט JSON'];

  if (!realDate(issue.date)) bad('date: צריך תאריך אמיתי בצורה YYYY-MM-DD');
  if (name && issue.date && name !== issue.date) bad(`date: שם הקובץ (${name}) לא תואם לתאריך הגיליון (${issue.date})`);
  str(issue.range, 'range', 5, 60);
  if (typeof issue.range === 'string' && !/\d{1,2}(?:\s+ב[א-ת]+)?\s+עד\s+\d{1,2}\s+ב[א-ת]+(?:\s+\d{4})?$/.test(issue.range)) bad('range: כותבים "13 עד 20 בדצמבר 2026" או "27 בדצמבר עד 3 בינואר 2027"');
  str(issue.intro, 'intro', 40, 160);
  for (const k of ['kicker', 'hero', 'stats', 'videos', 'oppsExtra']) if (issue[k] != null) bad(`${k}: השדה הזה כבר לא בשימוש`);

  const items = [issue.lead, ...arr(issue.news)];
  if (!issue.lead) bad('lead: חסרה הידיעה המרכזית');
  const news = arr(issue.news), screens = news.filter((n) => !n?.brief), deep = issue.date >= DEEP_SINCE;
  if (news.length < (deep ? 14 : 4)) bad(`news: מעט מדי ידיעות (${news.length}, לפחות ${deep ? 14 : 4} מלבד המרכזית)`);
  if (news.length > 24) bad(`news: יותר מדי ידיעות (${news.length}, עד 24)`);
  if (screens.length < 4 || screens.length > 8) bad(`news: ${screens.length} ידיעות עם מסך משלהן, צריך 4 עד 8. לשאר כותבים "brief": true`);
  if (news.some((n, i, a) => i && !n?.brief && a[i - 1]?.brief)) bad('news: קודם הידיעות שיש להן מסך, ואחריהן הכותרות (brief)');
  if (news.some((n, i, a) => i && n?.il && !a[i - 1]?.il && !!n.brief === !!a[i - 1]?.brief)) bad('news: הידיעות הישראליות באות ראשונות, גם בין המסכים וגם בין הכותרות');
  for (const [name, cats] of SHELVES) { const k = news.filter((n) => n?.brief && cats.includes(n.cat)).length; if (k === 1) bad(`news: יש רק כותרת אחת ב"${name}". צריך עוד אחת, או מסך משלה`); }
  const seenT = new Set(), seenU = new Set();
  items.forEach((n, i) => {
    const w = i === 0 ? 'lead' : `news[${i - 1}]`;
    if (!n || typeof n !== 'object') return bad(`${w}: חסר`);
    if (!CATS.includes(n.cat)) bad(`${w}.cat: "${n.cat}" אינו אחד התחומים (${CATS.join(', ')})`);
    if (n.il != null && typeof n.il !== 'boolean') bad(`${w}.il: true או false`);
    str(n.date, `${w}.date`, 3, 20);
    if (typeof n.date === 'string' && !/^\d{1,2}(?:\.\d{1,2})?(?:[–-]\d{1,2})?\.\d{1,2}$/.test(n.date)) bad(`${w}.date: כותבים "20.12" או "13–19.12" או "28.11–2.12"`);
    str(n.src, `${w}.src`, 2, 90);
    str(n.title, `${w}.title`, 12, 60);
    str(n.teaser, `${w}.teaser`, 30, 85);
    if (n.more != null || n.means != null) bad(`${w}: אין more או means. העומק נכתב ב-deep`);
    if (n.brief != null && n.brief !== true) bad(`${w}.brief: true, או בלי`);
    if (n.brief && i === 0) bad('lead.brief: לידיעה המרכזית יש תמיד מסך');
    if (n.until != null && !realDate(n.until)) bad(`${w}.until: היום האחרון שהידיעה נכונה, YYYY-MM-DD`);
    if (n.until != null && !n.brief) bad(`${w}.until: רק לכותרת (brief)`);
    url(n.url, `${w}.url`);
    if (n.image != null && n.image !== '') { url(n.image, `${w}.image`); opt(n.credit, `${w}.credit`, 2, 80); if (!n.credit && issue.date >= PICTURES_SINCE) bad(`${w}.credit: חסר הקרדיט של התמונה`); }
    else if (issue.date >= PICTURES_SINCE) bad(`${w}.image: חסרה תמונה מהכתבה`);
    if (!n.place || typeof n.place !== 'object') bad(`${w}.place: חסר המקום שאליו כדור הארץ מסתובב: {name, lon, lat}, או רק name לסיפור מהמסלול`);
    else { str(n.place.name, `${w}.place.name`, 2, 26); if (n.place.lon != null || n.place.lat != null) point([n.place.lon, n.place.lat], `${w}.place`); }
    if (n.fx != null && !FX.includes(n.fx)) bad(`${w}.fx: אחד מ-${FX.join(', ')}, או בלי`);
    if (!n.en || typeof n.en !== 'object') bad(`${w}.en: חסר התרגום לאנגלית (title, teaser)`);
    else { en(n.en.title, `${w}.en.title`, 90); en(n.en.teaser, `${w}.en.teaser`, 180); if (n.en.src != null) en(n.en.src, `${w}.en.src`, 110); }
    if (typeof n.src === 'string' && HE.test(n.src) && !(n.en && n.en.src)) bad(`${w}.en.src: המקור כתוב בעברית, צריך גם אותו באנגלית`);
    if (seenT.has(n.title)) bad(`${w}.title: כותרת כפולה`); seenT.add(n.title);
    if (seenU.has(n.url)) bad(`${w}.url: אותו קישור מופיע פעמיים`); seenU.add(n.url);
    if (n.deep == null) { if (deep) bad(`${w}.deep: חסר העומק, {title?, facts?, points}`); return; }
    opt(n.deep.title, `${w}.deep.title`, 3, 20);
    const facts = arr(n.deep.facts), pts = arr(n.deep.points);
    if (facts.length > 3) bad(`${w}.deep.facts: עד 3 מספרים`);
    facts.forEach((f, k) => { str(f?.n, `${w}.deep.facts[${k}].n`, 1, 8); str(f?.text, `${w}.deep.facts[${k}].text`, 2, 36); });
    if (n.deep.quote != null) { str(n.deep.quote.text, `${w}.deep.quote.text`, 8, 110); str(n.deep.quote.by, `${w}.deep.quote.by`, 3, 48); if (/^["״“]|["״”]$/.test(n.deep.quote.text || '')) bad(`${w}.deep.quote.text: בלי מרכאות מסביב, הדף מוסיף אותן`); }
    if (deep && !n.brief && issue.date >= PICTURES_SINCE && facts.length < 2 && !n.deep.quote) bad(`${w}.deep: למסך צריך שני מספרים לפחות (facts) או ציטוט (quote)`);
    if (pts.length < 2 || pts.length > 4) bad(`${w}.deep.points: 2 עד 4 נקודות (יש ${pts.length})`);
    pts.forEach((p, k) => { str(p?.head, `${w}.deep.points[${k}].head`, 2, 22); str(p?.text, `${w}.deep.points[${k}].text`, 30, 210); });
  });

  const nums = arr(issue.numbers);
  if (deep && !nums.length) bad('numbers: חסר "השבוע במספרים", 3 או 4 מספרים');
  if (nums.length && (nums.length < 3 || nums.length > 4)) bad(`numbers: 3 או 4 מספרים (יש ${nums.length})`);
  nums.forEach((x, i) => { if (!/^\d{1,3}(?:[.,]\d{1,3})?$/.test(x?.n || '')) bad(`numbers[${i}].n: מספר בלבד, עד 3 ספרות. היחידה נכתבת ב-text`); str(x?.text, `numbers[${i}].text`, 8, 64); url(x?.url, `numbers[${i}].url`); });

  const ref = realDate(issue.date) ? issue.date : '2000-01-01';
  arr(issue.forum).forEach((e, i) => {
    const w = `forum[${i}]`;
    str(e.when, `${w}.when`, 3, 60); if (!lastDay(e.when || '', ref)) bad(`${w}.when: צריך תאריך כמו "17–19.11"`);
    str(e.title, `${w}.title`, 5, 110); str(e.place, `${w}.place`, 2, 60); opt(e.text, `${w}.text`, 20, 140); url(e.url, `${w}.url`);
    if (!e.en || HE.test(e.en.title || 'ע') || HE.test(e.en.place || 'ע')) bad(`${w}.en: צריך title ו-place באנגלית`);
  });
  arr(issue.opps).forEach((o, i) => {
    const w = `opps[${i}]`;
    str(o.title, `${w}.title`, 10, 60); url(o.url, `${w}.url`);
    opt(o.deadline, `${w}.deadline`, 3, 40); opt(o.meta, `${w}.meta`, 3, 40);
    if (!o.deadline && !o.meta) bad(`${w}: צריך deadline או meta`);
    if (o.deadline && !lastDay(o.deadline, ref)) bad(`${w}.deadline: צריך תאריך כמו "הגשה עד 21.1"`);
    if (!o.en || HE.test(o.en.title || 'ע')) bad(`${w}.en.title: חסר באנגלית`);
  });
  if (arr(issue.opps).length > 5) bad('opps: עד 5');
  if (arr(issue.events).length > 6) bad('events: עד 6, הקרובים ביותר');
  arr(issue.events).forEach((e, i) => {
    const w = `events[${i}]`;
    str(e.when, `${w}.when`, 3, 24); if (!lastDay(e.when || '', ref) || !firstDay(e.when || '')) bad(`${w}.when: צריך תאריך כמו "12–14.1.2027"`);
    str(e.title, `${w}.title`, 4, 60); opt(e.place, `${w}.place`, 2, 40); url(e.url, `${w}.url`);
    if (!e.en || HE.test(e.en.title || 'ע') || (e.place && HE.test(e.en.place || 'ע'))) bad(`${w}.en: צריך title${e.place ? ' ו-place' : ''} באנגלית`);
  });
  if (arr(issue.launches).length > 5) bad('launches: עד 5');
  arr(issue.launches).forEach((l, i) => {
    const w = `launches[${i}]`;
    if (Number.isNaN(Date.parse(l.net)) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/.test(l.net || '')) bad(`${w}.net: זמן ב-UTC כמו 2026-12-27T14:30:00Z`);
    if (!STATUSES.includes(l.status)) bad(`${w}.status: אחד מ-${STATUSES.join(', ')}`);
    str(l.title, `${w}.title`, 8, 60); str(l.meta, `${w}.meta`, 5, 60); url(l.url, `${w}.url`);
    if (l.pad != null) point(l.pad, `${w}.pad`);
    if (l.id != null && !/^[0-9a-f-]{36}$/.test(l.id)) bad(`${w}.id: המזהה של השיגור ב-Launch Library (uuid), או בלי`);
  });
  for (const [k, v] of Object.entries(issue.en || {})) if (typeof v !== 'string' || HE.test(v) || !HE.test(k)) bad(`en["${k}"]: מפתח בעברית וערך באנגלית`);
  return errs;
}

/** Every issue file, checked, oldest first. Throws one error listing all the problems. */
export function loadIssues(dir = ISSUES_DIR) {
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const issues = [], problems = [];
  for (const f of files) {
    let issue;
    try { issue = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch (e) { problems.push(`${f}: JSON לא תקין: ${e.message}`); continue; }
    const errs = validateIssue(issue, f.replace(/\.json$/, ''));
    if (errs.length) problems.push(...errs.map((e) => `${f}: ${e}`)); else issues.push(issue);
  }
  if (problems.length) throw new Error('newsletter issues:\n  ' + problems.join('\n  '));
  return issues;
}

// ---- the pages -------------------------------------------------------------------------------------------
// The issue is a flight around a living Earth (assets/earth.js draws it, assets/issue.js flies it): one screen a story,
// the globe turns to where it happened, tells the story, and the article's picture opens out of that point. Everything speaks the Israel Space
// Forum's language: black and off-white, Almoni with Space Grotesk numerals, one blue-to-green light, and the logo's
// shooting star, which leads from story to story. Without scripts it is a plain page of pictures and sentences.
const A = '../assets';
/** A page's own scripts and styles carry their content's mark, so a phone never pairs a new page with an old file. */
const own = (f) => `${A}/${f}?v=${createHash('md5').update(readFileSync(join(ROOT, 'app', 'rakia-weekly', 'assets', f))).digest('hex').slice(0, 8)}`;
/** The Forum's star, in a 100 by 100 box. */
const STAR = 'M50 0C52.5 34 66 47.5 100 50C66 52.5 52.5 66 50 100C47.5 66 34 52.5 0 50C34 47.5 47.5 34 50 0Z';
const star = `<svg class="star" viewBox="0 0 100 100" aria-hidden="true"><path d="${STAR}"/></svg>`;

const head = ({ title, desc, url, og, cls = '' }) => `<!DOCTYPE html>
<html lang="he" dir="rtl"${cls ? ` class="${cls}"` : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<link rel="icon" href='data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="%23000"/><path d="${STAR}" fill="%2335d09a"/></svg>'>
<link rel="canonical" href="${url}">
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#000000">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(og || title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/assets/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="he_IL">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="${A}/fonts/almoni-500.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${own('issue.css')}">
</head>`;

const bar = (side = '') => `<header class="bar">
  <div class="brands"><a href="https://israelspaceforum.com/" target="_blank" rel="noopener"><img class="isf" src="${A}/logo-isf.png" alt="הפורום הישראלי לחלל" width="640" height="474"></a><img class="min" src="${A}/logo-min.png" alt="מנהלת החלל" width="475" height="520"></div>
  ${side}
</header>`;
const foot = `<footer class="foot">
    <div class="brands"><img class="isf" src="${A}/logo-isf.png" alt="הפורום הישראלי לחלל"><img class="min" src="${A}/logo-min.png" alt="מנהלת החלל"><img class="rakia" src="${A}/logo-rakia.png" alt="משימת רקיע"><img class="campus" src="${A}/logo-campus.png" alt="IL Space Campus"></div>
    <p>הגיליון נאסף אוטומטית ממקורות גלויים. מתעדכן כל יום ראשון בבוקר. <a href="https://israelspaceforum.com/" target="_blank" rel="noopener">אתר הפורום</a></p>
  </footer>`;

const link = (u) => `href="${esc(u)}" target="_blank" rel="noopener"`;
/** Where the globe turns for a story; a story from orbit has a name and no point. */
const where = (n) => (n.place && n.place.lat != null ? ` data-at="${n.place.lon},${n.place.lat}"` : '') + (n.fx ? ` data-fx="${n.fx}"` : '');
const place = (n) => `<div class="place"><span>${esc(n.place?.name || (n.il ? 'ישראל' : ''))}</span><i class="orb"></i></div>`;
/** Date and source. The span closes its row: lib/newsletter.ts reads it there. */
const from = (n) => `<div class="from">${n.image && n.credit ? `<span class="shot">תמונה: ${tx(n.credit)}</span>` : ''}<span class="src">${tx(n.date)} · <a ${link(n.url)}>${esc(n.src)}</a></span></div>`;

/** What the wall shows with a story: its picture, or else our own globe, drawn over that part of the world (assets/art). */
const REGIONS = { israel: [35, 31.5], gulf: [47, 25], europe: [10, 49], russia: [55, 57], china: [108, 34], india: [79, 18], japan: [137, 36], usa: [-90, 36], pacific: [170, -36] };
const drawn = (f) => existsSync(join(ROOT, 'app', 'rakia-weekly', 'assets', 'art', f + '.jpg'));
export function wallPicture(n) {
  if (n.image) return n.image;
  let near = 'orbit', best = 32;
  if (n.place?.lat != null) for (const [k, [lon, lat]] of Object.entries(REGIONS)) { const d = Math.hypot(((n.place.lon - lon + 540) % 360 - 180) * Math.cos(lat * Math.PI / 180), n.place.lat - lat); if (d < best) { best = d; near = k; } }
  const f = [n.fx && `${n.fx}-${near}`, near, 'orbit'].find((x) => x && drawn(x));
  return f ? `${SITE}/assets/art/${f}.jpg` : null;
}
const picture = (n, cls, hidden) => { const u = wallPicture(n); return u || !hidden ? `<span${hidden ? ' hidden' : ''} class="${cls}"${u ? ` style="background-image:url('${cssUrl(u)}')"` : ''}></span>` : ''; };
/** The drawn scene, which stands in for the globe when there is no WebGL and the picture does not load. */
const still = (n) => { const u = wallPicture({ ...n, image: null }); return u ? ` data-still="${cssUrl(u)}"` : ''; };
/** The article's picture opens on the story's screen after the globe told it. Without one the globe tells it alone, and only the wall gets a picture. */
const pic = (n, cls) => (n.image ? `<div class="pic">${picture(n, cls)}</div>` : picture(n, cls, true));

const factList = (l, cls) => `
      <ul class="${cls}">${l.map((f) => `<li><b>${tx(f.n)}</b> ${tx(f.text)}</li>`).join('')}</ul>`;
const quoted = (q, cls) => `
      <blockquote class="${cls}"><q>${tx(q.text)}</q> <cite>${tx(q.by)}</cite></blockquote>`;
/** What a story's screen says beyond its sentence: the numbers, or else the quote. */
const glance = (n) => { const f = arr(n.deep?.facts), q = n.deep?.quote; return f.length > 1 ? factList(f, 'facts glance') : q ? quoted(q, 'quote glance') : ''; };
/** The depth under a story. issue.js opens it as a sheet over the globe; without scripts it unfolds in place. */
const deepOf = (n, title = 'לעומק') => { const d = n.deep; return !d ? '' : `
    <details class="deep"><summary>${esc(d.title || title)}</summary><div class="deep-in">${arr(d.facts).length ? factList(d.facts, 'facts') : ''}${d.quote ? quoted(d.quote, 'quote') : ''}
      <dl>${arr(d.points).map((p) => `<div><dt>${tx(p.head)}</dt><dd>${tx(p.text)}</dd></div>`).join('')}</dl>
    </div></details>`; };

/** The lead. For the parser its first link is the story's, its first "<p" the sentence, and "hidden" comes before class. */
const leadCard = (n) => `<article class="lead-card scene story${n.image ? '' : ' bare'}" id="s0" data-view="story"${where(n)}${still(n)}>
  ${pic(n, 'lead-img')}
  <div class="tx">
    ${place(n)}
    <h3><a ${link(n.url)}>${tx(n.title)}</a></h3>
    <p>${tx(n.teaser)}</p>${glance(n)}${deepOf(n, 'מה זה אומר')}
    <span hidden class="chip-inv">${n.il ? 'ישראל' : 'בינ״ל'}</span><span hidden class="chip-line">${esc(n.cat)}</span>
    ${from(n)}
  </div>
</article>`;
const card = (n) => `
  <article class="card scene story${n.image ? '' : ' bare'}" id="${n.id}" data-view="story" data-cat="${esc(n.cat)}" data-scope="${n.il ? 'il' : 'intl'}"${where(n)}${still(n)}>
    ${pic(n, 'card-img')}
    <div class="tx">
      ${place(n)}
      <h3><a ${link(n.url)}>${tx(n.title)}</a></h3>
      <p class="teaser">${tx(n.teaser)}</p>${glance(n)}${deepOf(n)}
      ${from(n)}
    </div>
  </article>`;
/** A headline. A tap opens its sentence and its depth. */
const brief = (n) => `
      <article class="card brief" id="${n.id}" data-cat="${esc(n.cat)}" data-scope="${n.il ? 'il' : 'intl'}"${where(n)}${n.until ? ` data-until="${n.until}"` : ''}>
        <h3><a ${link(n.url)}>${tx(n.title)}</a></h3>
        <p class="teaser">${tx(n.teaser)}</p>${picture(n, 'card-img', true)}${deepOf(n)}
        ${from(n)}
        <span hidden class="at">${esc(n.place?.name || '')}</span>
      </article>`;
/** The week in numbers. A number that belongs to a story opens that story's depth. */
const number = (x, items) => { const n = items.find((k) => k.url === x.url); return `
      <a class="num" ${link(x.url)}${n ? ` data-story="${n.id}"` : ''}><b>${esc(x.n)}</b><span>${tx(x.text)}</span></a>`; };

const IL_PARTS = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
/** A launch time as the page shows it, in Israel: ["28.12", "03:48"]. issue.js writes it the same way. */
export function launchWhen(net) {
  const p = Object.fromEntries(IL_PARTS.formatToParts(new Date(net)).map((x) => [x.type, x.value]));
  return [`${Number(p.day)}.${Number(p.month)}`, `${p.hour}:${p.minute}`];
}
const launch = (l, i) => { const [d, t] = launchWhen(l.net); return `
      <a class="ln${i === 0 ? ' next' : ''}" ${link(l.url)} data-id="${esc(l.id || '')}" data-net="${esc(l.net)}" data-status="${esc(l.status)}"${l.pad ? ` data-at="${l.pad.join(',')}"` : ''}>
        <span class="ln-left"></span>
        <span class="ln-name"><b>${tx(l.title)}</b><i>${esc(l.meta)}</i></span>
        <span class="ln-when"><span class="ln-day">${d}</span> <span class="ln-hour">${t}</span></span>
      </a>`; };

/** The day a line in the calendar shows, large. */
const dayOf = (iso) => (iso ? `${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}` : '');
const oppRow = (o, ref) => { const end = lastDay(o.deadline || o.meta || '', ref); return `
      <a class="opp" ${link(o.url)}${end ? ` data-end="${end}"` : ''}>
        <span class="day${end ? '' : ' open'}">${end ? dayOf(end) : 'פתוח'}</span>
        <div><h3>${tx(o.title)}</h3>${o.deadline ? `<span class="deadline">${tx(o.deadline)}</span>` : ''}${o.meta ? `<div class="meta">${tx(o.meta)}</div>` : ''}</div>
      </a>`; };
const evRow = (e, ref) => `
      <a class="ev" ${link(e.url)} data-end="${lastDay(e.when, ref)}">
        <span class="day">${esc(e.when.replace(/\.\d{4}$/, ''))}</span>
        <div><h3>${tx(e.title)}</h3><p><span class="when">${tx(e.when)}${e.place ? ' · ' : ''}</span>${esc(e.place || '')}</p></div>
      </a>`;

/** One issue's page. */
export function renderIssue(issue) {
  const url = `${SITE}/${issue.date}/`, range = issue.range.replace(/\s+\d{4}$/, '');
  const items = [issue.lead, ...arr(issue.news)].map((n, i) => ({ ...n, id: `s${i}` })), [lead, ...news] = items, numbers = arr(issue.numbers);
  const forum = arr(issue.forum), opps = arr(issue.opps), events = arr(issue.events), launches = arr(issue.launches);
  const scenes = news.filter((n) => !n.brief), rest = news.filter((n) => n.brief), half = Math.ceil(scenes.length / 2) - 1;
  const shelves = SHELVES.map(([name, cats]) => [name, rest.filter((n) => cats.includes(n.cat))]).flatMap(([name, l]) => (l.length > 5 ? [[name, l.slice(0, Math.ceil(l.length / 2))], [name, l.slice(Math.ceil(l.length / 2))]] : l.length ? [[name, l]] : []));
  const inNumbers = !numbers.length ? '' : `
  <div class="scene list numbers" data-view="num">
    <div class="tx">
      <h2>השבוע במספרים</h2>${numbers.map((x) => number(x, items)).join('')}
    </div>
  </div>`;
  const sources = [...new Set(items.flatMap((n) => n.src.split(/\s*[\/,]\s*/)))];
  const wa = `https://wa.me/?text=${encodeURIComponent(`השבוע בחלל · ${range}`)}%0A${encodeURIComponent(url)}`;

  return `${head({ title: 'השבוע בחלל', og: `השבוע בחלל · ${range}`, desc: issue.intro, url })}
<body>
<script>document.documentElement.className = 'js'</script>
${bar('<div class="tools"><button class="menu" type="button" aria-label="תוכן הגיליון" hidden></button><button class="run" type="button" hidden></button></div>')}
<main class="reel" tabindex="-1">
<canvas id="earth" aria-hidden="true"></canvas>
<section class="scene open" data-view="open">
  <h1><span>השבוע</span> <span>בחלל</span></h1>
  <div class="tx">
    <div class="range">${esc(issue.range)}</div>
    <button class="play" type="button" hidden>השבוע בדקה</button>
    <button class="index" type="button" hidden>${items.length} סיפורים בגיליון</button>
    <span class="hint">לגלול למטה</span>
  </div>
</section>
<section id="news">
${leadCard(lead)}
<div class="news-grid">${scenes.map((n, i) => card(n) + (i === half ? inNumbers : '')).join('')}${shelves.map(([name, l]) => `
  <div class="scene list shelf" data-view="far">
    <div class="tx">
      <h2>${name}</h2>${l.map(brief).join('')}
    </div>
  </div>`).join('')}
</div>
</section>${forum.length ? `
<section id="forum" class="scene list" data-view="story" data-at="34.8,31.9">
  <div class="tx">
  <h2>פורום החלל</h2>${forum.map((e) => `
  <a class="fe" ${link(e.url)}>
    <div class="fe-date">${tx(e.when)}</div>
    <h3>${tx(e.title)}</h3>
    <div class="place">${esc(e.place)}</div>${e.text ? `
    <p>${tx(e.text)}</p>` : ''}
  </a>`).join('')}
  </div>
</section>` : ''}${launches.length ? `
<section id="launches" class="scene list" data-view="launch">
  <div class="tx">
    <h2>השיגור הבא</h2>
    <div id="ln-grid">${launches.map(launch).join('')}
    </div>
    <p class="note">בשעון ישראל, מתעדכן מ<a href="https://www.spacelaunchschedule.com/" target="_blank" rel="noopener">לוח השיגורים החי</a></p>
  </div>
</section>` : ''}${opps.length || events.length ? `
<div class="scene list dates" data-view="hang">
  <div class="tx">${opps.length ? `
  <section id="opps">
    <h2>להגשה</h2>${opps.map((o) => oppRow(o, issue.date)).join('')}
  </section>` : ''}${events.length ? `
  <section id="events">
    <h2>ביומן</h2>${events.map((e) => evRow(e, issue.date)).join('')}
  </section>` : ''}
  </div>
</div>` : ''}
<section class="scene end" data-view="end">
  <div class="tx">
    <h2>עד יום ראשון</h2>
    <div class="go"><a class="share" href="${wa}" target="_blank" rel="noopener" data-url="${url}" data-text="השבוע בחלל · ${esc(range)}">לשלוח הלאה</a><a class="all" href="${SITE}/archive/">כל הגיליונות</a></div>
    <p class="sources">המקורות השבוע: ${sources.map((x) => `<bdi>${esc(x)}</bdi>`).join(', ')}.</p>
    ${foot}
  </div>
</section>
</main>
<nav class="orbit" aria-label="התקדמות בגיליון" hidden><svg viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="sweep" x1="1" x2="0"><stop offset="0" stop-color="#21a7c8"/><stop offset=".5" stop-color="#2fc3bb"/><stop offset="1" stop-color="#35d09a"/></linearGradient></defs><path class="track" d="M1000 28Q500 -26 0 28"/><path class="done"/></svg>${star}</nav>
<script src="${own('earth.js')}"></script>
<script src="${own('issue.js')}"></script>
</body>
</html>
`;
}

/** The archive: every issue, newest first. The wall's server reads the newest date from these links. */
export function renderArchive(list) {
  const rows = [...list].sort((a, b) => b.date.localeCompare(a.date));
  return `${head({ title: 'כל הגיליונות · השבוע בחלל', desc: 'כל הגיליונות של ניוזלטר החלל השבועי.', url: `${SITE}/archive/`, cls: 'plain' })}
<body>
${bar(`<a class="range" href="${SITE}/">לגיליון האחרון</a>`)}
<!-- The wall's daily import reads the newest date among these links (lib/newsletter.ts latestFromArchive). -->
<main class="archive">
<h1>כל הגיליונות</h1>${rows.map((r) => `
<a class="ev" href="../${r.date}/"><span class="day">${dayOf(r.date)}</span><div><h3>${esc(r.range)}</h3><p>${tx(r.intro)}</p></div></a>`).join('')}
${foot}
</main>
</body>
</html>
`;
}

const renderHome = ({ date, intro }) => `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><title>השבוע בחלל</title>
<meta property="og:title" content="השבוע בחלל"><meta property="og:description" content="${esc(intro)}"><meta property="og:image" content="${SITE}/assets/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="${SITE}/"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=${date}/"></head>
<body><a href="${date}/">לגיליון האחרון</a></body></html>
`;

/** Hebrew → English for the wall's English mode (app/src/english.js): what the wall shows of an issue. */
export function englishOf(issue) {
  const out = {}, put = (he, en) => { if (he && en && HE.test(he)) out[he] = en; };
  for (const n of [issue.lead, ...arr(issue.news)]) { put(n.title, n.en?.title); put(n.teaser, n.en?.teaser); put(n.src, n.en?.src); }
  for (const e of [...arr(issue.forum), ...arr(issue.events)]) { put(e.title, e.en?.title); put(e.place, e.en?.place); }
  for (const o of arr(issue.opps)) put(o.title, o.en?.title);
  for (const [k, v] of Object.entries(issue.en || {})) put(k, v);
  return out;
}

/** Asks for a picture as a reader's browser would, with the page's address; false when it is gone or is not an image.
 *  A site that only turns the build away may still serve readers, so that picture stays, with a line in the build's log:
 *  the page itself falls back to the globe when a picture does not load. */
async function pictureOk(u) {
  try {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 12000);
    const res = await fetch(u, { method: 'GET', headers: { range: 'bytes=0-2047', 'user-agent': 'space-wall-newsletter/1.0 (site build)', referer: `${SITE}/` }, signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok && [401, 403, 405, 429, 503].includes(res.status)) { console.warn(`newsletter: picture kept, but its site turned the build away (${res.status}): ${u}`); return true; }
    return res.ok && /^image\//.test(res.headers.get('content-type') || '');
  } catch { return false; }
}

/**
 * Writes the newsletter into `out` (the built site). verifyPictures: ask each picture of the newest issue first and
 * drop the ones that do not answer (the wall then shows the category's own picture).
 */
export async function buildNewsletter(out, { verifyPictures = false } = {}) {
  const issues = loadIssues();
  const dir = join(out, 'rakia-weekly');
  const newest = issues[issues.length - 1];
  if (verifyPictures && newest) {
    for (const n of [newest.lead, ...arr(newest.news)]) if (n.image && !(await pictureOk(n.image))) { console.warn(`newsletter ${newest.date}: picture dropped (no answer): ${n.image}`); n.image = null; }
  }
  for (const issue of issues) {
    mkdirSync(join(dir, issue.date), { recursive: true });
    writeFileSync(join(dir, issue.date, 'index.html'), renderIssue(issue));
  }
  const all = [...LEGACY.filter((l) => !issues.some((i) => i.date === l.date)), ...issues].sort((a, b) => a.date.localeCompare(b.date));
  if (all.length) {
    mkdirSync(join(dir, 'archive'), { recursive: true });
    writeFileSync(join(dir, 'archive', 'index.html'), renderArchive(all));
    writeFileSync(join(dir, 'index.html'), renderHome(all[all.length - 1]));
  }
  // The wall's English dictionary: the shipped one plus the two newest issues (the wall shows only the newest; the
  // one before it covers the morning between publishing and the server's import).
  const enFile = join(out, 'data', 'en.json');
  if (existsSync(enFile) && issues.length) {
    const dict = JSON.parse(readFileSync(enFile, 'utf8'));
    for (const issue of issues.slice(-2)) Object.assign(dict, englishOf(issue));
    writeFileSync(enFile, JSON.stringify(dict, null, 1));
  }
  return { issues: issues.map((i) => i.date), newest: all.length ? all[all.length - 1].date : null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  try {
    if (!arg || arg === '--check') { const issues = loadIssues(); console.log(`newsletter: ${issues.length} issue(s) valid${issues.length ? ', newest ' + issues[issues.length - 1].date : ''}`); }
    else { const r = await buildNewsletter(arg, { verifyPictures: process.argv.includes('--verify-pictures') }); console.log(`newsletter built into ${arg}: ${r.issues.join(', ') || 'no issues'}; newest ${r.newest}`); }
  } catch (e) { console.error(String(e.message || e)); process.exit(1); }
}
