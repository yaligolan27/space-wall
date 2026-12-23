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
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ISSUES_DIR = join(ROOT, 'newsletter', 'issues');
export const SITE = 'https://yaligolan27.github.io/space-wall/rakia-weekly';
/** Issues that are plain files under app/rakia-weekly/ (written before this script), for the archive. */
export const LEGACY = [{ date: '2026-11-05', range: '25 באוקטובר עד 3 בנובמבר 2026', intro: 'המודיעין האמריקאי חשף תמונה של מטוס החלל הסודי של סין צמוד ללוויין, אירופה מממנת חלליות הגנה, וסין קבעה מועד לנחיתה בירח.' }];

export const CATS = ['חלל ביטחוני', 'גאופוליטיקה', 'SpaceX', 'מדיניות', 'החלל החדש', 'טכנולוגיות פורצות דרך', 'שיגורים', 'חקר החלל', 'מדע'];
const STATUSES = ['Go', 'TBC', 'TBD', 'Hold', 'Success', 'Failure', 'Partial', 'In Flight'];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const MON_SHORT = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];
const DOW = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const BARS = ['#64e275', '#11b6bc', '#1776b1'];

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
const longDate = (iso) => { const d = new Date(iso + 'T12:00:00Z'); return `יום ${DOW[d.getUTCDay()]}, ${d.getUTCDate()} ב${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const shortDate = (iso) => `${Number(iso.slice(8))}.${Number(iso.slice(5, 7))}.${iso.slice(0, 4)}`;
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
  if (!issue || typeof issue !== 'object') return ['הקובץ אינו אובייקט JSON'];

  if (!realDate(issue.date)) bad('date: צריך תאריך אמיתי בצורה YYYY-MM-DD');
  if (name && issue.date && name !== issue.date) bad(`date: שם הקובץ (${name}) לא תואם לתאריך הגיליון (${issue.date})`);
  str(issue.range, 'range', 5, 60);
  if (typeof issue.range === 'string' && !/\d{1,2}(?:\s+ב[א-ת]+)?\s+עד\s+\d{1,2}\s+ב[א-ת]+(?:\s+\d{4})?$/.test(issue.range)) bad('range: כותבים "13 עד 20 בדצמבר 2026" או "27 בדצמבר עד 3 בינואר 2027"');
  str(issue.intro, 'intro', 80, 520);
  opt(issue.kicker, 'kicker', 3, 40);
  if (issue.hero != null) url(issue.hero, 'hero');

  const items = [issue.lead, ...arr(issue.news)];
  if (!issue.lead) bad('lead: חסרה הידיעה המרכזית');
  if (arr(issue.news).length < 4) bad(`news: צריך לפחות 4 ידיעות מלבד המרכזית (יש ${arr(issue.news).length})`);
  if (arr(issue.news).length > 24) bad('news: יותר מדי ידיעות (עד 24)');
  const seenT = new Set(), seenU = new Set();
  items.forEach((n, i) => {
    const w = i === 0 ? 'lead' : `news[${i - 1}]`;
    if (!n || typeof n !== 'object') return bad(`${w}: חסר`);
    if (!CATS.includes(n.cat)) bad(`${w}.cat: "${n.cat}" אינו אחד התחומים (${CATS.join(', ')})`);
    if (n.il != null && typeof n.il !== 'boolean') bad(`${w}.il: true או false`);
    str(n.date, `${w}.date`, 3, 20);
    if (typeof n.date === 'string' && !/^\d{1,2}(?:\.\d{1,2})?(?:[–-]\d{1,2})?\.\d{1,2}$/.test(n.date)) bad(`${w}.date: כותבים "20.12" או "13–19.12" או "28.11–2.12"`);
    str(n.src, `${w}.src`, 2, 90);
    str(n.title, `${w}.title`, 12, 150);
    str(n.teaser, `${w}.teaser`, 50, 420);
    arr(n.more).forEach((p, k) => str(p, `${w}.more[${k}]`, 40, 2600));
    url(n.url, `${w}.url`);
    if (n.image != null && n.image !== '') { url(n.image, `${w}.image`); opt(n.credit, `${w}.credit`, 2, 80); }
    if (!n.en || typeof n.en !== 'object') bad(`${w}.en: חסר התרגום לאנגלית (title, teaser)`);
    else { en(n.en.title, `${w}.en.title`, 170); en(n.en.teaser, `${w}.en.teaser`, 520); if (n.en.src != null) en(n.en.src, `${w}.en.src`, 110); }
    if (typeof n.src === 'string' && HE.test(n.src) && !(n.en && n.en.src)) bad(`${w}.en.src: המקור כתוב בעברית, צריך גם אותו באנגלית`);
    if (seenT.has(n.title)) bad(`${w}.title: כותרת כפולה`); seenT.add(n.title);
    if (seenU.has(n.url)) bad(`${w}.url: אותו קישור מופיע פעמיים`); seenU.add(n.url);
    if (n.means != null) {
      if (i !== 0) bad(`${w}.means: רק לידיעה המרכזית`);
      opt(n.means.title, `${w}.means.title`, 3, 40);
      const pts = arr(n.means.points);
      if (pts.length < 2 || pts.length > 6) bad(`${w}.means.points: 2 עד 6 נקודות`);
      pts.forEach((p, k) => { if (!p || typeof p !== 'object') return bad(`${w}.means.points[${k}]: צריך {head, text}`); str(p.head, `${w}.means.points[${k}].head`, 3, 70); str(p.text, `${w}.means.points[${k}].text`, 30, 480); });
    }
  });

  const ref = realDate(issue.date) ? issue.date : '2000-01-01';
  arr(issue.stats).forEach((s, i) => { str(s.n, `stats[${i}].n`, 1, 12); str(s.label, `stats[${i}].label`, 5, 110); });
  if (issue.stats && arr(issue.stats).length !== 3) bad('stats: בדיוק שלושה נתונים, או בלי');
  arr(issue.forum).forEach((e, i) => {
    const w = `forum[${i}]`;
    str(e.when, `${w}.when`, 3, 60); if (!lastDay(e.when || '', ref)) bad(`${w}.when: צריך תאריך כמו "17–19.11"`);
    str(e.title, `${w}.title`, 5, 110); str(e.place, `${w}.place`, 2, 60); opt(e.text, `${w}.text`, 20, 420); url(e.url, `${w}.url`);
    if (e.image != null) url(e.image, `${w}.image`);
    if (!e.en || HE.test(e.en.title || 'ע') || HE.test(e.en.place || 'ע')) bad(`${w}.en: צריך title ו-place באנגלית`);
  });
  arr(issue.opps).forEach((o, i) => {
    const w = `opps[${i}]`;
    str(o.chip, `${w}.chip`, 2, 24); str(o.title, `${w}.title`, 10, 130); url(o.url, `${w}.url`);
    opt(o.deadline, `${w}.deadline`, 3, 40); opt(o.text, `${w}.text`, 40, 700); opt(o.meta, `${w}.meta`, 10, 260);
    if (!o.text && !o.meta) bad(`${w}: צריך text או meta`);
    if (o.deadline && !lastDay(o.deadline, ref)) bad(`${w}.deadline: צריך תאריך כמו "הגשה עד 21.1"`);
    if (!o.en || HE.test(o.en.title || 'ע')) bad(`${w}.en.title: חסר באנגלית`);
  });
  arr(issue.events).forEach((e, i) => {
    const w = `events[${i}]`;
    str(e.when, `${w}.when`, 3, 24); if (!lastDay(e.when || '', ref) || !firstDay(e.when || '')) bad(`${w}.when: צריך תאריך כמו "12–14.1.2027"`);
    str(e.title, `${w}.title`, 4, 90); opt(e.place, `${w}.place`, 2, 40); opt(e.note, `${w}.note`, 5, 140); url(e.url, `${w}.url`);
    if (!e.en || HE.test(e.en.title || 'ע') || (e.place && HE.test(e.en.place || 'ע'))) bad(`${w}.en: צריך title${e.place ? ' ו-place' : ''} באנגלית`);
  });
  arr(issue.launches).forEach((l, i) => {
    const w = `launches[${i}]`;
    if (Number.isNaN(Date.parse(l.net)) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/.test(l.net || '')) bad(`${w}.net: זמן ב-UTC כמו 2026-12-27T14:30:00Z`);
    if (!STATUSES.includes(l.status)) bad(`${w}.status: אחד מ-${STATUSES.join(', ')}`);
    str(l.title, `${w}.title`, 8, 110); str(l.text, `${w}.text`, 30, 620); str(l.meta, `${w}.meta`, 5, 110); url(l.url, `${w}.url`);
    if (l.id != null && !/^[0-9a-f-]{36}$/.test(l.id)) bad(`${w}.id: המזהה של השיגור ב-Launch Library (uuid), או בלי`);
  });
  arr(issue.videos).forEach((v, i) => { str(v.title, `videos[${i}].title`, 5, 110); opt(v.note, `videos[${i}].note`, 3, 110); if (!/^[\w-]{11}$/.test(v.youtube || '')) bad(`videos[${i}].youtube: מזהה הסרטון ביוטיוב (11 תווים)`); });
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
const A = '../assets';
const head = ({ title, desc, url, og }) => `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" href='data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🛰️</text></svg>'>
<link rel="canonical" href="${url}">
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(og || title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/assets/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="he_IL">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${A}/issue.css">
</head>`;
const topbar = (tag) => `<div class="topbar"><div class="wrap">
  <div class="brand">
    <img class="lg-isf" src="${A}/logo-isf.png" alt="הפורום הישראלי לחלל">
    <span class="sep"></span>
    <img class="lg-min" src="${A}/logo-min.png" alt="מנהלת החלל">
    <span class="sep"></span>
    <img class="lg-rakia" src="${A}/logo-rakia.png" alt="משימת רקיע">
    <span class="sep"></span>
    <img class="lg-cam" src="${A}/logo-campus.png" alt="IL Space Campus">
  </div>
  <div class="issue-tag">${tag}</div>
</div></div>`;
const footer = (share) => `<footer><span class="blob b1"></span><span class="blob b2"></span>
  <div class="wrap foot-in">
    <div class="foot-top">
      <div class="foot-brand">
        <img class="f-isf" src="${A}/logo-isf.png" alt="הפורום הישראלי לחלל">
        <img class="f-rakia" src="${A}/logo-rakia.png" alt="משימת רקיע">
      </div>
      <div class="foot-links">
        <a href="https://israelspaceforum.com/" target="_blank" rel="noopener">הפורום הישראלי לחלל</a>
        <a href="https://www.rakiamission.com/" target="_blank" rel="noopener">אתר משימת רקיע</a>
        <a href="${SITE}/archive/">ארכיון הגיליונות</a>
      </div>
      <div class="socials"><a href="https://www.linkedin.com/company/rakia-mission" target="_blank" rel="noopener"><img src="${A}/social-in.png" alt="LinkedIn"></a><a href="https://www.facebook.com/rakiamission" target="_blank" rel="noopener"><img src="${A}/social-fb.png" alt="Facebook"></a><a href="https://www.instagram.com/rakiamission" target="_blank" rel="noopener"><img src="${A}/social-ig.png" alt="Instagram"></a><a href="https://www.youtube.com/@rakiamission" target="_blank" rel="noopener"><img src="${A}/social-yt.png" alt="YouTube"></a></div>
    </div>
    <div class="foot-line"></div>${share || ''}
    <div class="foot-partners"><span>בשיתוף</span><img src="${A}/logo-min.png" alt="מנהלת החלל"><img src="${A}/logo-campus.png" alt="IL Space Campus"></div>
    <div class="legal">
      הגיליון נאסף ונערך אוטומטית מדי שבוע ממקורות גלויים, וכל ידיעה מקושרת למקור שלה. · משימת רקיע (ע״ר), תל אביב<br>
      התמונות בגיליון מהמקורות הרשמיים (נאס״א, ESA, SpaceX, סוכנות החלל הישראלית) וממאגרים חופשיים, והקרדיט מופיע ליד כל תמונה.
    </div>
  </div>
</footer>`;

function newsRow(n, lead) {
  const scope = n.il ? 'ישראל' : 'בינ״ל';
  const src = `<span class="src">${tx(n.date)} · ${esc(n.src)}</span>`;
  return lead
    ? `<div class="row"><span class="chip-inv tzar">${scope}</span><span class="chip-line tzar">${esc(n.cat)}</span>${src}</div>`
    : `<div class="row"><span class="${n.il ? 'tag-il' : 'tag'} tzar">${scope}</span><span class="tag tzar">${esc(n.cat)}</span>${src}</div>`;
}
const link = (u) => `href="${esc(u)}" target="_blank" rel="noopener"`;
const more = (n) => arr(n.more).map((p) => `\n      <p class="more-p">${tx(p)}</p>`).join('');
/** The picture's caption and credit, laid over its lower edge. */
const credit = (n) => (n.image && n.credit ? `\n    <div class="cap">${esc(n.credit)}</div>` : '');

function leadCard(n) {
  const pic = n.image ? cssUrl(n.image) : `${A}/hero.webp`;
  const means = n.means ? `
      <div class="means"><h4>${esc(n.means.title || 'מה זה אומר')}</h4><ol>${arr(n.means.points).map((p) => `
        <li><span><b>${tx(p.head)}</b> ${tx(p.text)}</span></li>`).join('')}
      </ol></div>` : '';
  return `
  <div class="lead-card rv">
    <div class="lead-top">
      <a class="lead-img" style="background-image:url('${pic}')" ${link(n.url)} aria-label="${esc(n.title)}"></a>${credit(n)}
      <div class="lead-head">
        ${newsRow(n, true)}
        <a ${link(n.url)}><h3>${tx(n.title)}</h3></a>
      </div>
    </div>
    <div class="lead-tx${means ? '' : ' one'}">
      <div class="lead-story">
        <p class="lead-dek">${tx(n.teaser)}</p>${more(n)}
        <a class="cta" ${link(n.url)}>לכתבה המלאה</a>
      </div>${means}
    </div>
  </div>`;
}
const card = (n) => `
  <article class="card rv" data-cat="${esc(n.cat)}" data-scope="${n.il ? 'il' : 'intl'}">
    <div class="card-pic">${n.image ? `<a ${link(n.url)} tabindex="-1" aria-hidden="true"><div class="card-img" style="background-image:url('${cssUrl(n.image)}')"></div></a>` : `<a ${link(n.url)} tabindex="-1" aria-hidden="true"><div class="card-ph"><span>${esc(n.cat)}</span></div></a>`}${credit(n)}
    </div>
    <div class="card-tx">
      ${newsRow(n, false)}
      <h3><a ${link(n.url)}>${tx(n.title)}</a></h3>
      <p class="teaser">${tx(n.teaser)}</p>${more(n)}
      <a class="goto" ${link(n.url)}>לכתבה המלאה</a>
    </div>
  </article>`;

/** One issue's page. */
export function renderIssue(issue) {
  const url = `${SITE}/${issue.date}/`, range = issue.range.replace(/\s+\d{4}$/, '');
  const shareText = `השבוע בחלל · ניוזלטר החלל השבועי · ${range}`;
  const q = encodeURIComponent, st = q(shareText), su = q(url);
  const shares = [
    ['wa', `https://wa.me/?text=${st}%0A${su}`, 'שיתוף בוואטסאפ'], ['', `https://t.me/share/url?url=${su}&amp;text=${st}`, 'טלגרם'],
    ['', `https://www.linkedin.com/sharing/share-offsite/?url=${su}`, 'לינקדאין'], ['', `https://twitter.com/intent/tweet?text=${st}&amp;url=${su}`, 'X'],
    ['', `mailto:?subject=${st}&amp;body=${st}%0A${su}`, 'מייל'],
  ];
  const cats = [...new Set(arr(issue.news).map((n) => n.cat))], anyIl = arr(issue.news).some((n) => n.il);
  const forum = arr(issue.forum), opps = arr(issue.opps), oppsX = arr(issue.oppsExtra), events = arr(issue.events), launches = arr(issue.launches), stats = arr(issue.stats), videos = arr(issue.videos);
  const nav = [forum.length && ['#forum', 'פורום החלל הישראלי'], opps.length && ['#opps', 'הזדמנויות חמות'], events.length && ['#events', 'אירועים בעולם'], ['#launches', 'השיגורים הבאים']].filter(Boolean);

  return `${head({ title: 'השבוע בחלל · ניוזלטר החלל השבועי', og: `השבוע בחלל · ${range}`, desc: 'חדשות החלל של השבוע מהעולם ומישראל, שיגורים, הזדמנויות ואירועים. מתעדכן מעצמו כל יום ראשון בבוקר.', url })}
<body class="v2"><div dir="rtl" lang="he">
${topbar(`<b>ניוזלטר שבועי</b><span class="date">${esc(range)}</span><a class="archive-link" href="${SITE}/archive/">לארכיון</a>`)}
<header class="hero">
  <div class="hero-bg" style="background-image:url('${issue.hero || issue.lead.image ? cssUrl(issue.hero || issue.lead.image) : `${A}/hero.webp`}')"></div>
  <div class="hero-shade"></div>
  <div class="hero-in wrap">
    <div class="kicker tzar">${esc(issue.kicker || 'סיכום השבוע')}</div>
    <h1>השבוע בחלל</h1>
    <p>${tx(issue.intro)}</p>
    <div class="range">${esc(issue.range)}</div>
    <div class="auto">גיליון ${esc(longDate(issue.date))} · <b>מתעדכן מעצמו כל יום ראשון בבוקר</b></div>
    <nav class="hero-nav"><a class="btn-news" href="#news">חדשות השבוע <span class="ar">↓</span></a>${nav.map(([h, t]) => `<a class="btn-sec" href="${h}">${t}</a>`).join('')}</nav>
  </div>
</header>${stats.length ? `
<div class="stats"><div class="wrap">${stats.map((s) => `
  <div class="stat rv"><b${/^[\d,]+$/.test(s.n) ? ` data-n="${esc(s.n)}"` : ''}>${esc(s.n)}</b><span>${tx(s.label)}</span></div>`).join('')}
</div></div>` : ''}
<section id="news"><div class="wrap">
  <div class="sec-head rv"><h2>חדשות השבוע</h2><span class="rule"></span><span class="dot"></span></div>
  <div class="sec-sub rv">סננו לפי תחום${anyIl ? ', או לחצו על "ישראל" כדי לראות רק ידיעות ישראליות' : ''}.</div>
  ${leadCard(issue.lead)}
  <div class="filters rv"><button class="fbtn on" data-f="*">הכול</button>${cats.map((c) => `<button class="fbtn" data-f="${esc(c)}">${esc(c)}</button>`).join('')}${anyIl ? '<button class="fbtn il" data-f="il">ישראל</button>' : ''}</div>
  <div class="news-grid">${arr(issue.news).map(card).join('')}</div>
</div></section>${videos.length ? `
<section class="videos" id="videos"><div class="wrap">
  <div class="sec-head rv"><h2>לצפייה</h2><span class="rule"></span><span class="dot"></span></div>
  <div class="vid-grid${videos.length < 3 ? ' few' : ''}">${videos.map((v) => `
  <a class="vid rv" href="https://www.youtube.com/watch?v=${v.youtube}" target="_blank" rel="noopener">
    <div class="vid-th" style="background-image:url('https://i.ytimg.com/vi/${v.youtube}/hqdefault.jpg')"><span class="play"></span></div>
    <div class="vid-tx"><h3>${tx(v.title)}</h3>${v.note ? `<p>${tx(v.note)}</p>` : ''}</div>
  </a>`).join('')}</div>
</div></section>` : ''}
<section class="launches" id="launches"><div class="wrap">
  <div class="sec-head rv"><h2>השיגורים הבאים</h2><span class="rule"></span><span class="dot"></span></div>
  <div class="sec-sub rv">ספירה לאחור לשיגורים הקרובים בעולם, בשעון ישראל. מועדי שיגור נוטים לזוז, ולכן המועדים כאן מתעדכנים מלוח השיגורים החי.</div>
  <div class="ln-grid" id="ln-grid">${launches.map((l, i) => `
  <a class="ln${i === 0 ? ' feat' : ''} rv" ${link(l.url)} data-id="${esc(l.id || '')}" data-net="${esc(l.net)}" data-status="${esc(l.status)}">
    <div class="ln-top"><span class="ln-st"></span><span class="ln-when"></span></div>
    <div class="ln-cd"><span class="cd-u"><b>--</b><i>ימים</i></span><span class="cd-u"><b>--</b><i>שעות</i></span><span class="cd-u"><b>--</b><i>דקות</i></span></div>
    <div class="ln-past"></div>
    <h3>${tx(l.title)}</h3>
    <p class="ln-pay">${tx(l.text)}</p>
    <div class="ln-meta">${esc(l.meta)}</div>
  </a>`).join('')}</div>
  <div class="ln-foot rv"><span id="ln-updated">המועדים לפי Launch Library של The Space Devs, בשעון ישראל · נכון ל${esc(longDate(issue.date))}</span><a href="https://www.spacelaunchschedule.com/" target="_blank" rel="noopener">ללוח השיגורים המלא ←</a></div>
</div></section>${forum.length ? `
<section class="forum" id="forum"><div class="wrap">
  <div class="fe-brand rv"><img src="${A}/logo-isf.png" alt="הפורום הישראלי לחלל"></div>
  <div class="sec-head rv"><h2>פורום החלל הישראלי</h2><span class="rule"></span><span class="dot"></span></div>
  <div class="sec-sub rv">האירועים והמשלחות הקרובים של הפורום. האירועים נשארים כאן עד המועד שלהם, אז שריינו יומן.</div>
  <div class="fe-grid">${forum.map((e) => `
  <a class="fe rv" ${link(e.url)}>${e.image ? `
    <div class="fe-img" style="background-image:url('${cssUrl(e.image)}')"></div>` : ''}
    <div class="fe-tx">
      <div class="fe-date">${tx(e.when)}</div>
      <h3>${tx(e.title)}</h3>
      <div class="place">📍 ${esc(e.place)}</div>${e.text ? `
      <p>${tx(e.text)}</p>` : ''}
      <span class="btn-g">לפרטים והרשמה</span>
    </div>
  </a>`).join('')}</div>
</div></section>` : ''}${opps.length || oppsX.length ? `
<section class="opps" id="opps"><div class="wrap">
  <div class="sec-head rv"><h2>הזדמנויות חמות</h2><span class="rule"></span><span class="dot"></span></div>
  <div class="sec-sub rv">קולות קוראים, מענקים ותחרויות שפתוחים להגשה מישראל. כולם נבדקים מחדש בכל גיליון, והם נשארים כאן עד מועד הסגירה.</div>
  <div class="opps-grid">${opps.map((o) => `
  <a class="opp rv" ${link(o.url)}>
    <div class="opp-top"><span class="chip tzar">${esc(o.chip)}</span>${o.deadline ? `<span class="deadline">${esc(o.deadline)}</span>` : ''}</div>
    <h3>${tx(o.title)}</h3>${o.text ? `<p>${tx(o.text)}</p>` : ''}${o.meta ? `<div class="meta">${tx(o.meta)}</div>` : ''}
    <span class="cta">${esc(o.cta || 'לפרטים')}</span>
  </a>`).join('')}</div>${oppsX.length ? `
  <div id="opps-extra">${oppsX.map((o) => `
    <a class="oppx" ${link(o.url)}>
      <span class="chip tzar">${esc(o.chip)}</span>
      <div><b>${tx(o.title)}</b><br><span>${tx(o.meta)}</span></div>
    </a>`).join('')}</div><button class="opps-more" id="opps-more-btn" data-more="עוד ${oppsX.length} הזדמנויות פתוחות +" data-less="להסתיר −">עוד ${oppsX.length} הזדמנויות פתוחות +</button>` : ''}
</div></section>` : ''}${events.length ? `
<section class="events" id="events"><div class="wrap">
  <div class="sec-head rv"><h2>אירועים קרובים בעולם</h2><span class="rule"></span><span class="dot"></span></div>
  <div class="ev-grid">${events.map((e, i) => { const f = firstDay(e.when); return `
  <a class="ev rv" ${link(e.url)}>
    <div class="ev-date"><b>${String(f.d).padStart(2, '0')}</b><span>${MON_SHORT[f.mo - 1]}</span></div>
    <span class="ev-bar" style="background:${BARS[i % 3]}"></span>
    <div><h3>${tx(e.title)}</h3><p>${[tx(e.when), e.place ? esc(e.place) : '', e.note ? tx(e.note) : ''].filter(Boolean).join(' · ')}</p></div>
  </a>`; }).join('')}</div>
</div></section>` : ''}
${footer(`
    <div class="share-cta">
      <b>אהבתם? שתפו את הניוזלטר</b>
      <div class="share-row">
        ${shares.map(([c, h, t]) => `<a class="sh${c ? ' sh-' + c : ''}" href="${h}" target="_blank" rel="noopener">${t}</a>`).join('\n        ')}
        <button type="button" class="sh copy-link" data-url="${url}">העתקת קישור</button>
      </div>
    </div>`)}
<div class="fabs" id="fabs">
  <div class="share-wrap">
    <button class="fab fab-share" id="share-btn" type="button" aria-label="שיתוף הניוזלטר" title="שיתוף"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="18" cy="5" r="2.7"/><circle cx="6" cy="12" r="2.7"/><circle cx="18" cy="19" r="2.7"/><line x1="8.4" y1="10.7" x2="15.6" y2="6.3"/><line x1="8.4" y1="13.3" x2="15.6" y2="17.7"/></svg></button>
    <div class="share-menu" id="share-menu">
    ${shares.map(([c, h, t]) => `<a${c ? ` class="${c}"` : ''} href="${h}" target="_blank" rel="noopener">${t}</a>`).join('\n    ')}
    <button type="button" class="copy-link" data-url="${url}">העתקת קישור</button>
    <button type="button" class="native-share" data-url="${url}" data-text="${esc(shareText)}">עוד אפשרויות…</button>
    </div>
  </div>
  <button class="fab fab-home" id="to-top" type="button" aria-label="חזרה לתחילת העמוד" title="לתחילת העמוד"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/></svg></button>
</div></div><noscript><style>.rv{opacity:1;transform:none}</style></noscript><script src="${A}/issue.js"></script></body>
</html>
`;
}

/** The archive: every issue, newest first. The wall's server reads the newest date from these links. */
export function renderArchive(list) {
  const rows = [...list].sort((a, b) => b.date.localeCompare(a.date));
  return `${head({ title: 'ארכיון · השבוע בחלל', desc: 'כל הגיליונות של ניוזלטר החלל השבועי.', url: `${SITE}/archive/` })}
<body><div dir="rtl" lang="he">
${topbar(`<b>ארכיון</b><a class="archive-link" href="${SITE}/">לגיליון האחרון</a>`)}
<!-- The wall's daily import reads the newest date among these links (lib/newsletter.ts latestFromArchive). -->
<section class="arch"><div class="wrap">
  <div class="sec-head"><h2>השבוע בחלל · ארכיון</h2><span class="rule"></span><span class="dot"></span></div>
  <div class="sec-sub">גיליון חדש עולה לכאן מעצמו כל יום ראשון בבוקר.</div>
  <div class="arch-list">${rows.map((r, i) => `
    <a class="arch-item${i === 0 ? ' new' : ''}" href="../${r.date}/"><i>${shortDate(r.date)}</i><div><b>${esc(r.range.replace(/\s+\d{4}$/, ''))}</b><span>${tx(r.intro.length > 150 ? r.intro.slice(0, r.intro.lastIndexOf(' ', 150)) + '…' : r.intro)}</span></div></a>`).join('')}
  </div>
</div></section>
${footer('')}
</div></body>
</html>
`;
}

const renderHome = (date) => `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><title>השבוע בחלל</title>
<meta http-equiv="refresh" content="0; url=${date}/"></head>
<body><a href="${date}/">לגיליון האחרון</a></body></html>
`;

/** Hebrew → English for the wall's English mode (app/src/english.js): what the wall shows of an issue. */
export function englishOf(issue) {
  const out = {}, put = (he, en) => { if (he && en && HE.test(he)) out[he] = en; };
  for (const n of [issue.lead, ...arr(issue.news)]) { put(n.title, n.en?.title); put(n.teaser, n.en?.teaser); put(n.src, n.en?.src); }
  for (const e of [...arr(issue.forum), ...arr(issue.events)]) { put(e.title, e.en?.title); put(e.place, e.en?.place); }
  for (const o of [...arr(issue.opps), ...arr(issue.oppsExtra)]) put(o.title, o.en?.title);
  for (const [k, v] of Object.entries(issue.en || {})) put(k, v);
  return out;
}

/** HEAD-checks a picture; false when it does not answer as an image (so the page never shows a broken one). */
async function pictureOk(u) {
  try {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 12000);
    const res = await fetch(u, { method: 'GET', headers: { range: 'bytes=0-2047', 'user-agent': 'space-wall-newsletter/1.0 (site build)' }, signal: ctrl.signal });
    clearTimeout(t);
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
    if (newest.hero && !(await pictureOk(newest.hero))) { console.warn(`newsletter ${newest.date}: hero picture dropped`); newest.hero = null; }
  }
  for (const issue of issues) {
    mkdirSync(join(dir, issue.date), { recursive: true });
    writeFileSync(join(dir, issue.date, 'index.html'), renderIssue(issue));
  }
  const all = [...LEGACY.filter((l) => !issues.some((i) => i.date === l.date)), ...issues].sort((a, b) => a.date.localeCompare(b.date));
  if (all.length) {
    mkdirSync(join(dir, 'archive'), { recursive: true });
    writeFileSync(join(dir, 'archive', 'index.html'), renderArchive(all));
    writeFileSync(join(dir, 'index.html'), renderHome(all[all.length - 1].date));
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
