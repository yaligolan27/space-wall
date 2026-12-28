// The AI newsletter "השבוע בבינה" is written as data (newsletter-ai/issues/*.json) and built into a site by
// newsletter-ai/build.mjs. This checks that every issue is whole, that the pages carry everything the issues say, that what
// the site tells browsers and Vercel fits its pages, that a bad issue is turned away with a reason, and that feeds are read
// right. Needs no network. On GitHub, where there is one, it also names the newest issue's pictures that do not answer: a
// note, not a failure.
//
//   npm test
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
// @ts-ignore plain JavaScript, shared with the site build
import { loadIssues, loadSources, renderIssue, renderHome, validateIssue, validateSources, pages, config, lastDay, pictureOk, TOPICS } from '../../newsletter-ai/build.mjs';
import { read, address, words } from '../../newsletter-ai/server/functions/collect/feed.ts';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}
const SITE = new URL('../../newsletter-ai/site/', import.meta.url);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const back = (s: string) => JSON.parse(s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
/** The text as a reader sees it: without the marks that keep a date or a file's name left to right. */
const plain = (html: string) => html.replace(/<span dir="ltr">|<\/span>|<bdi dir="ltr">|<\/bdi>/g, '');

let issues: any[] = [], sources: any[] = [];
try { issues = loadIssues(); check('every AI issue file is valid', true, `${issues.length} issue(s)`); } catch (e) { check('every AI issue file is valid', false, String((e as Error).message)); }
try { sources = loadSources(); check('the list of sources is valid', true, `${sources.length} sources`); } catch (e) { check('the list of sources is valid', false, String((e as Error).message)); }
check('there is at least one AI issue', issues.length > 0);

for (const issue of issues) {
  const html: string = renderIssue(issue), text = plain(html), tag = `AI issue ${issue.date}`, count = (re: RegExp) => (html.match(re) || []).length;
  const briefs = issue.stories.filter((n: any) => n.brief).length;
  check(`${tag}: a screen for each story, a row for each headline`, count(/<article class="scr story /g) === issue.stories.length - briefs && count(/<article class="row brief /g) === briefs, `${issue.stories.length - briefs} + ${briefs}`);
  const shown = (n: any) => !n.image || html.includes(n.image.startsWith('/') ? `src="${esc(n.image)}"` : `data-raw="${esc(n.image)}"`);
  const lost = issue.stories.filter((n: any) => !html.includes(`id="${n.id}"`) || !html.includes(`href="${esc(n.url)}"`) || !shown(n) || !text.includes(esc(n.title)) || (n.why && !text.includes(esc(n.why))) || (n.code && !html.includes(esc(n.code.text))) || n.points.some((p: any) => !text.includes(esc(p.text))));
  check(`${tag}: every story has its source, its article's picture and its depth`, lost.length === 0, lost.map((n: any) => n.title).join('; '));
  check(`${tag}: each number, date, model and short item is on the page`, [...(issue.numbers || []), ...(issue.dates || []), ...(issue.quick || [])].every((x: any) => html.includes(`href="${esc(x.url)}"`)) && (issue.table?.rows || []).every((x: any) => html.includes(esc(x.name))));
  check(`${tag}: a number that belongs to a story opens it`, [...html.matchAll(/data-story="([^"]+)"/g)].every((m) => html.includes(`id="${m[1]}"`)));
  const forms = [...html.matchAll(/data-(?:form|steps)="([^"]+)"/g)].map((m) => { try { return back(m[1]); } catch { return null; } });
  check(`${tag}: what the grains draw can be read back`, forms.length > issue.stories.length && forms.every(Boolean), String(forms.length));
}

if (issues.length && sources.length) {
  const newest = issues[issues.length - 1], home: string = renderHome(issues), all = new Map<string, string>(pages(issues, sources)), html = [...all].filter(([p]) => p.endsWith('.html')).map(([, h]) => h), c = config(issues);
  check('the home page has a stripe for each story of the week, and every issue, newest first', (home.match(/<div class="stripes">(.*?)<\/div>/)?.[1].match(/<a /g) || []).length === newest.stories.length && [...home.matchAll(/data-week="([^"]+)"/g)].map((m) => m[1]).join() === issues.map((i) => i.date).reverse().join());
  check('its first stories can be read back', back(home.match(/data-scenes="([^"]+)"/)![1]).every((s: any) => TOPICS[s.topic] && s.form && s.steps.length));
  const assets = new Set(html.concat(all.get('sw.js')!, all.get('manifest.webmanifest')!).flatMap((h) => [...h.matchAll(/["(]\/assets\/([\w./-]+)/g)].map((m) => m[1])));
  check('every file the pages ask for exists', [...assets].every((f) => existsSync(new URL(f, SITE))), [...assets].filter((f) => !existsSync(new URL(f, SITE))).join(', '));
  check('nothing runs from another site', html.every((h) => !/<script[^>]+src="(?!\/assets\/)/.test(h) && !/<link[^>]+rel="stylesheet"[^>]+href="(?!\/assets\/)/.test(h)));
  const csp = c.routes.map((r: any) => r.headers?.['Content-Security-Policy']).find(Boolean) as string, inline = new Set(html.flatMap((h) => [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])));
  check('the pages\' one inline script is the one that is allowed to run', inline.size === 1 && [...inline].every((s) => csp.includes(`'sha256-${createHash('sha256').update(s).digest('base64')}'`)));
  const hosts = issues.flatMap((i) => i.stories.map((n: any) => n.image)).filter((u: string) => u?.startsWith('https:')).map((u: string) => new URL(u).hostname);
  check('Vercel may fetch every picture', hosts.every((h: string) => c.images.remotePatterns.some((p: any) => new RegExp(p.hostname).test(h))), `${c.images.remotePatterns.length} sites`);
  check('the list of issues, the search and the offline worker are whole', JSON.parse(all.get('index.json')!).newest === newest.date && Object.keys(JSON.parse(all.get('search.json')!)).length === issues.reduce((n, i) => n + i.stories.length, 0) && !/__[A-Z]+__/.test(all.get('sw.js')!) && JSON.parse(all.get('manifest.webmanifest')!).icons.length > 2);
  check('an older issue leads to the newest', issues.slice(0, -1).every((i) => all.get(`${i.date}/index.html`)!.includes(`href="/${newest.date}/"`)));

  const but = (f: (x: any) => void) => { const copy = JSON.parse(JSON.stringify(newest)); f(copy); return validateIssue(copy, newest.date) as string[]; };
  check('a story without its picture is turned away', but((x) => { delete x.stories[0].image; }).some((e) => e.startsWith('stories[0].image')));
  check('a story that does not say how sure it is is turned away', but((x) => { x.stories[1].sure = 5; }).some((e) => e.startsWith('stories[1].sure')));
  check('an unknown form is turned away, with the list of forms', but((x) => { x.stories[2].form.f = 'cat'; }).some((e) => e.includes('"cat"') && e.includes('seats')));
  check('HTML in a text is turned away', but((x) => { x.stories[0].title = '<b>כותרת מודגשת</b>'; }).length > 0);
  check('two stories with one name are turned away', but((x) => { x.stories[1].id = x.stories[0].id; }).length > 0);
  check('a source with a name taken is turned away', validateSources([sources[0], sources[0]]).length > 0);
  const colours = readFileSync(new URL('base.css', SITE), 'utf8'); check('every topic has its colours', Object.keys(TOPICS).every((t) => new RegExp(`^\\.${t}\\{--bg:`, 'm').test(colours)));
}
check('a date early next year is next year\'s', lastDay('25–28.1', '2026-12-28') === '2027-01-28' && lastDay('30.12', '2026-12-28') === '2026-12-30');

// ---- reading feeds, as they really are ----
{
  const now = Date.parse('2026-12-28T10:00:00Z');
  const rss = `<rss><channel><title>Blog</title><link>https://a.example/</link>
    <item><title><![CDATA[Agents &amp; tools]]></title><link>https://a.example/p?id=7&amp;utm_source=x#top</link><pubDate>Sun, 27 Dec 2026 09:00:00 +0200</pubDate><description>&lt;p&gt;A &lt;b&gt;new&lt;/b&gt; LLM tool, 3 &amp;lt; 5&lt;/p&gt;&lt;img src="/pic.jpg"&gt;</description></item>
    <item><title>Gardening tips</title><link>https://a.example/garden</link><pubDate>Sat, 26 Dec 2026 09:00:00 GMT</pubDate><description>Nothing else</description></item>
    <item><title>An old AI story</title><link>https://a.example/old</link><pubDate>Sat, 01 Aug 2026 09:00:00 GMT</pubDate></item></channel></rss>`;
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">v0.21 released</title><link rel="self" href="https://b.example/self"/><link rel="alternate" href="/releases/v0.21"/><updated>2026-12-28T08:00:00Z</updated><content type="html">Faster</content></entry></feed>`;
  const a = read(rss, 'https://a.example/feed', 'ai', now), all = read(rss, 'https://a.example/feed', null, now), b = read(atom, 'https://b.example/releases.atom', null, now);
  check('a feed: words without tags, an address without tracking, the item\'s picture', a.length === 1 && a[0].title === 'Agents & tools' && a[0].url === 'https://a.example/p?id=7' && a[0].summary === 'A new LLM tool, 3 < 5' && a[0].image === 'https://a.example/pic.jpg' && a[0].at === '2026-12-27T07:00:00.000Z', JSON.stringify(a));
  check('a feed that is not only about AI is narrowed, and old items are left', all.length === 2 && !all.some((x) => x.url.endsWith('/old')));
  check('an Atom feed, with its own kind of links', b.length === 1 && b[0].url === 'https://b.example/releases/v0.21' && b[0].title === 'v0.21 released');
  check('only web addresses are taken', address('javascript:alert(1)', 'https://a.example/') === '' && words('<script>x()</script>Hi') === 'Hi');
}

if (process.env.GITHUB_ACTIONS && issues.length) {
  const all = issues[issues.length - 1].stories, ok: boolean[] = await Promise.all(all.map((n: any) => pictureOk(n.image)));
  console.log(`NOTE  ${ok.filter(Boolean).length} of ${all.length} pictures answer${ok.every(Boolean) ? '' : ', missing: ' + all.filter((_: any, i: number) => !ok[i]).map((n: any) => n.title).join('; ')}`);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
