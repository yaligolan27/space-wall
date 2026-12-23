# השבוע בחלל: the weekly newsletter

The newsletter the wall shows ("ניוזלטר החלל השבועי", the news panel, the full-screen space news, the ticker) and the
page behind the wall's QR code: https://yaligolan27.github.io/space-wall/rakia-weekly/

Since 2026-12-20 it runs by itself. Nobody uploads HTML any more.

## How a week goes

1. **Saturday night (Israel time)** a scheduled task wakes the project's newsletter thread in Claude ("Weekly space
   newsletter"). Claude researches the week, writes one file, `newsletter/issues/<date>.json`, checks it, and opens
   a pull request that contains only that file.
2. **`.github/workflows/newsletter.yml`** sees a pull request that touches nothing but issue files, validates it
   (`scripts/build-newsletter.mjs --check` and `agent/test/newsletter-build.test.mts`), merges it and starts the
   site build. No person has to approve. A pull request that touches anything else waits for a person, as always.
3. **`scripts/build-pages.mjs`** builds every issue into `/rakia-weekly/<date>/`, the archive and the home redirect,
   and adds the issue's English to the wall's dictionary (`/data/en.json`).
4. **05:00–06:00 Israel time** the wall's server (the daily `/api/cron`) reads the newest date from the archive page
   and imports that issue with `lib/newsletter.ts`. The wall shows it from then on.
5. **Sunday 06:17 UTC** the same workflow's watchdog opens a GitHub issue (assigned to the owner, so GitHub emails
   them) if no issue came out this week.

The server is not touched by any of this. The issue page keeps the markup `lib/newsletter.ts` reads, and
`agent/test/newsletter-build.test.mts` fails if the two drift apart. Do not change class names or section ids in
`scripts/build-newsletter.mjs` without reading that parser.

## Rules that are easy to get wrong

- **One issue per date, and a new date for every edition.** The server imports an issue once (it skips a date it
  already holds with pictures). An issue that changed after the wall imported it does not reach the wall unless it
  gets a new date (a follow-up edition, like 2026-12-21 after 2026-12-20) or someone imports it by hand from the
  remote ("היום" → "ניוזלטר השבוע"). The page itself always shows the latest text.
- **The regular issue is dated on the Sunday** it is read (the run is on Saturday night, so the date is "tomorrow").
- **Forum events go into the office's own events panel.** `forum` is only for real events of the Israeli Space
  Forum, with a date and a link from the Forum itself. If none is verified, leave `forum` out.
- **Every Hebrew text the wall shows needs English** (`en`), because the wall also runs in English for guests. The
  test fails when one is missing.
- **Pictures are links, not files.** Use a direct `https` address of a picture from an official or free source
  (NASA, ESA, SpaceX's own press pictures, Wikimedia Commons, an agency's site) and write the `credit`. The site
  build asks each picture of the newest issue and drops one that does not answer, and the wall then shows the
  category's own picture. No picture is better than a doubtful one. Never a picture from a news agency or a paper.
  Every item should have one. Where they come from when the sandbox blocks the picture sites: WebFetch on
  `https://images-api.nasa.gov/search?q=<words>&media_type=image` gives each picture's description and photographer,
  and `https://images-api.nasa.gov/asset/<nasa_id>` lists its sizes; use the `~large.jpg` one, with `https`. The
  `credit` is shown on the picture as its caption, so write who took it and what it shows
  ("NASA/Bill Ingalls · שיגור סויוז מבייקונור, 2025"), above all when it is not a picture of the event itself.
- **No private information.** The repository and the page are public. Only what was published in the open.

## Writing an issue

Coverage: from the day after the previous issue's last day until the day of writing. Read the previous issue first
(`newsletter/issues/`), so a story is not told twice; a story that moved on gets a new item that says what is new.

Research with web search and by reading the sources themselves. Good regular sources: Spaceflight Now, SpaceNews,
NASASpaceflight, Payload, Breaking Defense, Air & Space Forces, Ars Technica, European Spaceflight, China in Space,
Space.com, Starlust's and KeepTrack's weekly recaps (as a checklist, then go to the original), the agencies' own
releases (NASA, ESA, ISRO, JAXA, CNSA), the companies' own releases, and for Israel: the Israel Space Agency
(space.gov.il), the Innovation Authority, Israel Defense, Hayadan, ynet, Calcalist, Globes, The Times of Israel,
The Jerusalem Post. Upcoming launches and their ids: `https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=12`.

What goes in, most important first:

- **lead**: the story of the week, with `means`: 3 to 5 points on what it means (for the industry, for defense, for
  Israel when there is an honest angle). This is the part readers asked for by name; do not skip it.
- **news**: 10 to 16 items. The office this wall hangs in is the Ministry of Defense's Space Program Office, so the
  mix leans to: defense space, launch and SpaceX, geopolitics (China, Russia, India, Europe), policy and budgets,
  the new space economy, breakthrough technology, and **everything Israeli** (`"il": true`; at least two when the
  week has them). Science only when it is big.
- **launches**: 3 to 5 of the coming week's launches worth knowing, with the Launch Library `id` so the page keeps
  the time current.
- **opps**: calls, grants, competitions open to Israelis. Re-check each one's deadline every week and drop the
  closed ones. **events**: world and Israeli space events in the coming months; carry them from the previous issue
  and re-check dates. **forum**: see above. **stats** (three numbers) and **videos** (YouTube ids) are optional.

Every item: what happened, when (the real date, checked against the source), who says so (`src`), and one link to
the best source (`url`). Numbers and names exactly as the source gives them. If sources disagree, say so. If
something is a claim or an estimate, write whose. Nothing from memory: a fact that could not be found this week
stays out.

Hebrew: plain, short sentences, no hype, no em-dashes. Hebrew quote marks are ״ and ׳ (מו״פ, ארה״ב, נאס״א).
Date spans with an en dash, "13–19.12". Company and mission names in Latin letters when that is how they are
known (SpaceX, Starlink, Rocket Lab), common ones in Hebrew (סטארשיפ, פאלקון 9, נאס״א).
English (`en`): a real translation of the title and the teaser, natural English, "Space Program Office" for
מנהלת החלל.

## The file

`newsletter/issues/<YYYY-MM-DD>.json`. `2026-12-20.json` is a full example. Fields (limits are enforced by
`validateIssue` in `scripts/build-newsletter.mjs`, which says in Hebrew what is wrong):

| field | what |
|---|---|
| `date` | the issue's date, the same as the file name |
| `range` | the days covered, exactly like `"13 עד 20 בדצמבר 2026"` or `"27 בדצמבר עד 3 בינואר 2027"` |
| `kicker` | optional small line over the title (default "סיכום השבוע") |
| `intro` | the paragraph under the title: the week in two or three sentences |
| `hero` | optional picture address for the top of the page |
| `stats` | optional, exactly three `{ "n": "24", "label": "…" }` |
| `lead` | a news item (below) plus `means: { "title": "מה זה אומר", "points": [{ "head": "…", "text": "…" }] }` |
| `news[]` | `cat` (one of: חלל ביטחוני, גאופוליטיקה, SpaceX, מדיניות, החלל החדש, טכנולוגיות פורצות דרך, שיגורים, חקר החלל, מדע), `il` (true for an Israeli item), `date` ("20.12", "13–19.12"), `src`, `title`, `teaser` (what the wall shows under the title, 50 to 420 characters), `more` (a paragraph or a list of paragraphs for the page), `url`, optional `image` + `credit`, `en: { "title", "teaser" }` (and `en.src` when `src` is in Hebrew) |
| `launches[]` | `id` (Launch Library uuid), `net` (UTC, `2026-12-22T00:36:00Z`), `status` (Go, TBC, TBD, Hold, Success, Failure, Partial, In Flight), `title`, `text`, `meta` ("אריאן 62 · אריאנספייס · גיאנה הצרפתית"), `url` |
| `forum[]` | `when` ("שלישי-חמישי · 17–19.11" or with hours "יום שלישי · 13.10 · 09:30–15:00"), `title`, `place`, `text`, `url`, optional `image`, `en: { "title", "place" }` |
| `opps[]` | `chip` (מענק, קול קורא, תחרות, האצה…), `deadline` ("הגשה עד 24.12", shown in green) or the date first in `meta`, `title`, `text` and/or `meta`, `url`, optional `cta`, `en: { "title" }` |
| `oppsExtra[]` | smaller ones behind "עוד הזדמנויות": `chip`, `title`, `meta` (the date first: "הגשה עד 15.2.2027 · …"), `url`, `en: { "title" }` |
| `events[]` | `when` ("12–14.1.2027"), `title`, optional `place` and `note`, `url`, `en: { "title", "place" }` |
| `videos[]` | `youtube` (the 11-character id), `title`, optional `note` |
| `en` | extra Hebrew → English pairs the wall may need (a Hebrew source name, a place) |

The wall takes from an issue: the lead and the news (title, teaser, source, date, category, picture), the six
"central" stories (the lead, then the Israeli items, then the rest in order, so put the strongest first), and the
ticker (opportunities and events that have a date and have not passed, 14 at most).

## Checking and publishing

```
node scripts/build-newsletter.mjs --check          # says what is wrong, in Hebrew
npx tsx agent/test/newsletter-build.test.mts       # the wall's own parser reads every issue back
node scripts/build-pages.mjs                       # the whole site into _site/, to look at the page
```

Then commit **only the issue file**, push the branch and open a pull request. The workflow publishes it. If the
pull request has anything else in it, it waits for the owner.

After publishing, check: the page answers at `/rakia-weekly/<date>/`, the archive lists it, and the next morning
`https://rrbivwhratkmzcfxqjih.supabase.co/functions/v1/api/feed` shows the new range in `issue`.
