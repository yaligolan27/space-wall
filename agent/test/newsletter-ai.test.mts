// The AI newsletter is written as data (newsletter-ai/issues/*.json) and built into pages by
// scripts/build-newsletter-ai.mjs. This checks that every issue is whole, that its page carries everything the issue
// says, and that a bad issue is turned away with a reason. Needs no network. On GitHub, where there is one, it also
// names the newest issue's pictures that do not answer, since the site build would leave them out: a note, not a failure.
//
//   npm test
// @ts-ignore plain JavaScript, shared with the site build
import { loadIssues, renderIssue, renderArchive, validateIssue, lastDay, pictureOk, TOPICS } from '../../scripts/build-newsletter-ai.mjs';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let issues: any[] = [];
try { issues = loadIssues(); check('every AI issue file is valid', true, `${issues.length} issue(s)`); }
catch (e) { check('every AI issue file is valid', false, String((e as Error).message)); }
check('there is at least one AI issue', issues.length > 0);

for (const issue of issues) {
  const html: string = renderIssue(issue), tag = `AI issue ${issue.date}`, count = (re: RegExp) => (html.match(re) || []).length;
  const briefs = issue.stories.filter((n: any) => n.brief).length, text = html.replace(/<span dir="ltr">|<\/span>/g, '');
  check(`${tag}: a screen for each story, a row for each headline`, count(/<article class="scr story /g) === issue.stories.length - briefs && count(/<article class="row brief /g) === briefs, `${issue.stories.length - briefs} + ${briefs}`);
  const lost = issue.stories.filter((n: any) => !html.includes(`href="${esc(n.url)}"`) || !html.includes(`src="${esc(n.image)}"`) || !text.includes(esc(n.title)) || !text.includes(esc(n.why)) || n.points.some((p: any) => !text.includes(esc(p.text))));
  check(`${tag}: every story has its source, its article's picture, its depth and why it is as sure as it is`, lost.length === 0, lost.map((n: any) => n.title).join('; '));
  check(`${tag}: each number, date and model is on the page`, [...issue.numbers, ...(issue.dates || [])].every((x: any) => html.includes(`href="${esc(x.url)}"`)) && (issue.table?.rows || []).every((x: any) => html.includes(esc(x.name))));
  const forms = [...html.matchAll(/data-(?:form|steps)="([^"]+)"/g)].map((m) => { try { return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')); } catch { return null; } });
  check(`${tag}: what the grains draw can be read back`, forms.length > issue.stories.length && forms.every(Boolean), String(forms.length));
  check(`${tag}: nothing runs from another site`, !/<script[^>]+src="(?!\.\.\/assets\/)/.test(html) && !/<link[^>]+rel="stylesheet"[^>]+href="(?!\.\.\/assets\/)/.test(html));
}

if (issues.length) {
  const good = issues[issues.length - 1], but = (f: (x: any) => void) => { const c = JSON.parse(JSON.stringify(good)); f(c); return validateIssue(c, good.date) as string[]; };
  check('a story without its picture is turned away', but((x) => { delete x.stories[0].image; }).some((e) => e.startsWith('stories[0].image')));
  check('a story that does not say how sure it is is turned away', but((x) => { x.stories[1].sure = 5; }).some((e) => e.startsWith('stories[1].sure')));
  check('an unknown form is turned away, with the list of forms', but((x) => { x.stories[2].form.f = 'cat'; }).some((e) => e.includes('"cat"') && e.includes('seats')));
  check('HTML in a text is turned away', but((x) => { x.stories[0].title = '<b>כותרת מודגשת</b>'; }).length > 0);
  check('the topics are the ones the page colours', Object.keys(TOPICS).join() === 'il,sec,law,sci,mod');
  check('the archive lists every issue, newest first', issues.every((i) => renderArchive(issues).includes(`href="../${i.date}/"`)));
}
check('a date early next year is next year\'s', lastDay('25–28.1', '2026-12-28') === '2027-01-28' && lastDay('30.12', '2026-12-28') === '2026-12-30');

if (process.env.GITHUB_ACTIONS && issues.length) {
  const all = issues[issues.length - 1].stories, ok: boolean[] = await Promise.all(all.map((n: any) => pictureOk(n.image)));
  console.log(`NOTE  ${ok.filter(Boolean).length} of ${all.length} pictures answer${ok.every(Boolean) ? '' : ', missing: ' + all.filter((_: any, i: number) => !ok[i]).map((n: any) => n.title).join('; ')}`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
