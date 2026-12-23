// The weekly newsletter is written as data (newsletter/issues/*.json) and built into pages by
// scripts/build-newsletter.mjs; the wall's server then reads the published page back with lib/newsletter.ts.
// This holds the two ends together: every issue in the repository is built and parsed, and what the wall would get
// must be exactly what the issue says, with English for every Hebrew text the wall shows. Needs no network.
//
//   npm test        (also run by .github/workflows/newsletter.yml before an issue is published)
import { parseIssue, latestFromArchive, compactRange } from '../../lib/newsletter.js';
import { NewsletterContent } from '../../lib/wall-ops.js';
// @ts-ignore plain JavaScript, shared with the site build
import { loadIssues, renderIssue, renderArchive, englishOf, validateIssue, lastDay, wallPicture, LEGACY, SITE, CATS } from '../../scripts/build-newsletter.mjs';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}
const HE = /[\u0590-\u05FF]/;
const one = (s: string) => s.replace(/\s+/g, ' ').trim();

let issues: any[] = [];
try { issues = loadIssues(); check('every issue file is valid', true, `${issues.length} issue(s)`); }
catch (e) { check('every issue file is valid', false, String((e as Error).message)); }
check('there is at least one issue', issues.length > 0);

for (const issue of issues) {
  const tag = `issue ${issue.date}`;
  // Read as on the morning after publishing: nothing dated on or after the issue has passed yet.
  const p = parseIssue(renderIssue(issue), issue.date);
  const all = [issue.lead, ...issue.news];
  check(`${tag}: date and address`, p.issue_date === issue.date && p.source_url === `${SITE}/${issue.date}/`, p.source_url);
  check(`${tag}: range`, p.content.issue.range === compactRange(issue.range) && /^\d/.test(p.content.issue.range) && !HE.test(p.content.issue.range), p.content.issue.range);
  check(`${tag}: every news item arrives`, p.content.news.length === all.length, `${p.content.news.length} of ${all.length}`);
  // The page puts the briefs on shelves by subject, so a brief may arrive in another place; the screens keep their order.
  const diff = all.flatMap((n: any, i: number) => {
    const g = n.brief ? p.content.news.slice(all.length - issue.news.filter((x: any) => x.brief).length).find((x) => x.url === n.url) : p.content.news[i];
    if (!g) return [`${i}: missing`];
    const bad = [g.title !== one(n.title) && 'title', g.dek !== one(n.teaser) && 'teaser', g.src !== one(n.src) && 'src', g.date !== n.date && 'date',
      g.url !== n.url && 'url', g.cat !== n.cat && 'cat', !!g.il !== !!n.il && 'il', (g.image || null) !== (wallPicture(n) || '').replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/'/g, '%27') && 'image'].filter(Boolean);
    return bad.length ? [`${i} (${n.title.slice(0, 30)}): ${bad.join(', ')}`] : [];
  });
  check(`${tag}: the wall gets each item exactly as written`, diff.length === 0, diff.join('; '));
  check(`${tag}: no inline pictures to store`, p.images.every((x) => x === null));
  check(`${tag}: lead first among the central stories`, p.content.featured[0] === 0 && p.content.featured.length === Math.min(6, all.length));
  check(`${tag}: fits the feed's NewsletterContent`, NewsletterContent.safeParse(p.content).success);

  // The ticker: every opportunity and event with a date that has not passed (the parser keeps 14 at most).
  const due = [...(issue.opps || []).map((o: any) => ({ name: o.title, when: o.deadline || String(o.meta || '').split(' · ')[0] })),
    ...(issue.oppsExtra || []).map((o: any) => ({ name: o.title, when: String(o.meta || '').split(' · ')[0] })),
    ...(issue.forum || []).map((e: any) => ({ name: [e.title, e.place].filter(Boolean).join(' · '), when: e.when })),
    ...(issue.events || []).map((e: any) => ({ name: [e.title, e.place && e.place.length <= 40 ? e.place : ''].filter(Boolean).join(' · '), when: e.when }))]
    .filter((x) => { const end = lastDay(x.when, issue.date); return end && end >= issue.date; });
  const names = new Set(p.content.ticker.map((t) => t.name));
  const lost = due.filter((x) => !names.has(one(x.name))).map((x) => x.name);
  check(`${tag}: the ticker has the dated opportunities and events`, due.length > 14 ? p.content.ticker.length === 14 : lost.length === 0, lost.join('; '));
  check(`${tag}: forum events arrive with their dates`, p.forum.length === (issue.forum || []).filter((e: any) => (lastDay(e.when, issue.date) || '') >= issue.date).length);

  // English: everything Hebrew the wall shows of this issue is in the dictionary the build ships.
  const en = englishOf(issue);
  const shown = [...p.content.news.flatMap((n) => [n.title, n.dek, n.src]), ...p.content.ticker.flatMap((t) => t.name.split(' · '))].filter((s) => HE.test(s));
  const untranslated = shown.filter((s) => !en[s]);
  check(`${tag}: English for every Hebrew text on the wall`, untranslated.length === 0, untranslated.map((s) => s.slice(0, 40)).join('; '));
  check(`${tag}: categories the wall knows`, all.every((n: any) => CATS.includes(n.cat)));
}

// Stories get a screen of their own, briefs are headlines that open; the wall still gets a sentence and a picture for each.
for (const issue of issues) {
  const html = renderIssue(issue), all = [issue.lead, ...issue.news], briefs = issue.news.filter((n: any) => n.brief).length;
  const count = (re: RegExp) => (html.match(re) || []).length;
  check(`issue ${issue.date}: a screen for each story, a row for each brief`, count(/class="(?:lead-)?card scene story[ "]/g) === all.length - briefs && count(/class="card brief[ "]/g) === briefs, `${all.length - briefs} + ${briefs}`);
  check(`issue ${issue.date}: a picture on the wall for every story`, all.every((n: any) => /^https:\/\//.test(wallPicture(n) || '')), all.filter((n: any) => !wallPicture(n)).map((n: any) => n.title.slice(0, 30)).join('; '));
  if (issue.date >= '2026-12-23') {
    check(`issue ${issue.date}: the article's own picture on every story, with its credit`, all.every((n: any) => n.image && html.includes(n.credit.replace(/&/g, '&amp;').split(',')[0])), all.filter((n: any) => !n.image).map((n: any) => n.title.slice(0, 30)).join('; '));
    check(`issue ${issue.date}: figures or a quote on every story's screen`, count(/class="(?:facts|quote) glance"/g) === all.length - briefs);
    check(`issue ${issue.date}: every quote is on the page`, all.every((n: any) => !n.deep?.quote || html.includes(`<q>${n.deep.quote.text.replace(/"/g, '&quot;')}</q>`)));
  }
  check(`issue ${issue.date}: the depth of a story opens on a tap`, count(/<details class="deep"/g) === all.filter((n: any) => n.deep).length);
}

// The archive lists every issue and the newest one wins, the legacy pages included.
const list = [...LEGACY.filter((l: any) => !issues.some((i) => i.date === l.date)), ...issues];
const newest = list.map((i: any) => i.date).sort().pop();
check('archive → newest issue', latestFromArchive(renderArchive(list)) === newest, String(newest));
check('archive keeps the issues from before the builder', renderArchive(list).includes('href="../2026-11-05/"'));

// The checks an editor relies on.
if (issues.length) {
  const base = JSON.stringify(issues[issues.length - 1]);
  const broken = (change: (x: any) => void) => { const x = JSON.parse(base); change(x); return validateIssue(x, x.date); };
  check('a good issue has no complaints', broken(() => {}).length === 0);
  check('catches a missing English title', broken((x) => { delete x.news[0].en.title; }).length > 0);
  check('catches Hebrew in the English', broken((x) => { x.lead.en.teaser = 'שלום'; }).length > 0);
  check('catches an unknown category', broken((x) => { x.news[1].cat = 'אחר'; }).length > 0);
  check('catches a link that is not https', broken((x) => { x.news[0].url = 'http://example.com'; }).length > 0);
  check('catches HTML in the text', broken((x) => { x.lead.title = 'כותרת <b>מודגשת</b> לבדיקה'; }).length > 0);
  check('catches a range the wall cannot shorten', broken((x) => { x.range = 'השבוע האחרון של השנה'; }).length > 0);
  check('catches a date that does not match the file', validateIssue(JSON.parse(base), '2020-01-01').length > 0);
  check('catches a long title', broken((x) => { x.news[0].title = 'כותרת ארוכה מאוד '.repeat(5).trim(); }).length > 0);
  check('catches a long text', broken((x) => { x.news[0].teaser = 'משפט ארוך מדי לידיעה אחת. '.repeat(6).trim(); }).length > 0);
  check('catches paragraphs under a story', broken((x) => { x.lead.more = ['עוד פסקה שלמה של טקסט שאף אחד לא יקרא.']; }).length > 0);
  check('catches a story without its depth', broken((x) => { delete x.news[0].deep; }).length > 0);
  check('catches depth that runs on', broken((x) => { x.lead.deep.points[0].text = 'משפט ארוך מדי להרחבה אחת. '.repeat(12).trim(); }).length > 0);
  check('catches depth with one point', broken((x) => { x.lead.deep.points.length = 1; }).length > 0);
  check('catches a story without its picture', broken((x) => { delete x.news[2].image; }).length > 0);
  check('catches a picture without its credit', broken((x) => { delete x.news[2].credit; }).length > 0);
  check('catches a quote without its speaker', broken((x) => { x.lead.deep.quote = { text: 'משפט שמישהו אמר השבוע' }; }).length > 0);
  check('catches quote marks around a quote', broken((x) => { x.lead.deep.quote = { text: '״משפט שמישהו אמר״', by: 'מישהו' }; }).length > 0);
  check('catches a screen with neither figures nor a quote', broken((x) => { delete x.lead.deep.facts; delete x.lead.deep.quote; }).length > 0);
  check('catches an issue without its numbers', broken((x) => { delete x.numbers; }).length > 0);
  check('catches a number that is not a number', broken((x) => { x.numbers[0].n = 'הרבה'; }).length > 0);
  check('catches a story without a place', broken((x) => { delete x.news[0].place; }).length > 0);
  check('catches a place off the map', broken((x) => { x.news[0].place = { name: 'ישראל', lon: 31.6, lat: 134.9 }; }).length > 0);
  check('a story from orbit needs only a name', broken((x) => { x.news[0].place = { name: 'מסלול' }; }).length === 0);
  check('catches an unknown effect', broken((x) => { x.lead.fx = 'fireworks'; }).length > 0);
  const many = (x: any, count: number, brief: boolean) => { const like = x.news.find((n: any) => !!n.brief === brief); x.news = [...x.news.filter((n: any) => !!n.brief !== brief), ...Array.from({ length: count }, (_, i) => ({ ...like, title: `ידיעה לבדיקה מספר ${i}`, url: `https://example.com/${i}` }))]; if (!brief) x.news.sort((p: any, q: any) => Number(!!p.brief) - Number(!!q.brief)); };
  check('catches too many stories', broken((x) => many(x, 30, true)).some((m: string) => /24/.test(m)));
  check('catches too many screens', broken((x) => many(x, 9, false)).length > 0);
  check('catches a thin issue', broken((x) => { x.news = x.news.filter((n: any) => !n.brief); }).length > 0);
  check('catches a brief before the screens', broken((x) => { x.news.unshift(x.news.pop()); }).length > 0);
  check('catches an Israeli story after the world', broken((x) => { x.news.push(x.news.shift()); }).length > 0);
  check('catches a duplicated story', broken((x) => { x.news[1].url = x.news[0].url; }).length > 0);
}

if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log('\nall newsletter build checks passed');
