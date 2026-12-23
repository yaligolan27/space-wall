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
  `credit` is shown under the story, so write who took it and what it shows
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

**Short. This is the rule that matters most.** The reader stands in a lobby or holds a phone, and the owner sent back
an earlier version because it went on and on. A story is a title and one sentence (two very short ones at most). There
is no longer text anywhere: whoever wants more opens the link. Choose, do not collect. If a story would not make
someone in the office stop, leave it out. The limits below are enforced, and the week should sit under them.

What goes in, most important first:

- **lead**: the story of the week, with `means`: exactly three points on what it means (the price, the Moon, Israel…),
  each one short sentence. This is the part readers asked for by name; do not skip it.
- **news**: 6 to 8 stories, the **Israeli ones first** (`"il": true`), then the world's. The lead and the first five
  get a full screen each, with a picture; the last ones are one screen of headlines ("ועוד השבוע"). So the order is the
  choice: the five that deserve a screen come first. On a phone a picture is cropped to a tall frame, so one with its
  subject near the middle works best. The office this wall hangs in is the Ministry of Defense's Space Program Office, so the choice leans to
  defense space, geopolitics (China, Russia, India, Europe), policy and budgets, launch and SpaceX, breakthrough
  technology. Science only when it is big.
- **place** (every story): where the globe turns to. The name as a reader would say it ("סטארבייס, טקסס"), and the
  longitude and latitude. For a story with no place on the ground, only a name ("מסלול סביב הירח"). **fx** (a few
  stories): what moves around the globe, only when it is the story itself: `swarm` (many satellites), `launch` (a
  rocket climbs from the place), `strike` (a shot fired from orbit).
- **launches**: 3 to 5 of the coming launches worth knowing, with the Launch Library `id` so the page keeps the time
  current. The page counts down to the nearest one.
- **opps**: up to 5 calls, grants, competitions open to Israelis. Re-check each one's deadline every week and drop the
  closed ones. **events**: the 6 nearest world and Israeli space events; carry them from the previous issue and
  re-check dates. **forum**: see above.

Every item: what happened, when (the real date, checked against the source), who says so (`src`), and one link to
the best source (`url`). Numbers and names exactly as the source gives them. If something is a claim or an estimate,
write whose. Nothing from memory: a fact that could not be found this week stays out. Shortening must not make a
statement stronger than the source: "approved a possible sale" does not become "sold".

Hebrew: plain, short sentences, no hype, no em-dashes. Hebrew quote marks are ״ and ׳ (מו״פ, ארה״ב, נאס״א).
Date spans with an en dash, "13–19.12". Company and mission names in Latin letters when that is how they are
known (SpaceX, Starlink, Rocket Lab), common ones in Hebrew (סטארשיפ, פאלקון 9, נאס״א).
English (`en`): a real translation of the title and the teaser, natural English, "Space Program Office" for
מנהלת החלל.

## The file

`newsletter/issues/<YYYY-MM-DD>.json`. `2026-12-23.json` is a full example. Fields (limits are enforced by
`validateIssue` in `scripts/build-newsletter.mjs`, which says in Hebrew what is wrong):

| field | what |
|---|---|
| `date` | the issue's date, the same as the file name |
| `range` | the days covered, exactly like `"13 עד 20 בדצמבר 2026"` or `"27 בדצמבר עד 3 בינואר 2027"` |
| `intro` | the week in one sentence, 40 to 160 characters; shown in the archive and when the link is shared |
| `lead` | a news item (below) plus `means: { "title": "מה זה אומר", "points": [{ "head": "המחיר", "text": "…" }] }`: three points, `head` up to 16 characters, `text` up to 80 |
| `news[]` | up to 8, Israeli ones first. `cat` (one of: חלל ביטחוני, גאופוליטיקה, SpaceX, מדיניות, החלל החדש, טכנולוגיות פורצות דרך, שיגורים, חקר החלל, מדע), `il` (true for an Israeli item), `date` ("20.12", "13–19.12"), `src`, `title` (up to 60 characters, about 35 is best), `teaser` (30 to 85 characters; the wall shows it too), `url`, `place: { "name", "lon", "lat" }` (east and north are positive; a name alone for a story from orbit), optional `fx` (`swarm`, `launch`, `strike`), `image` + `credit`, `en: { "title", "teaser" }` (and `en.src` when `src` is in Hebrew) |
| `launches[]` | up to 5. `id` (Launch Library uuid), `net` (UTC, `2026-12-22T00:36:00Z`), `status` (Go, TBC, TBD, Hold, Success, Failure, Partial, In Flight), `title` ("לווייני ביון של ארה״ב"), `meta` (rocket and place: "פאלקון 9 · קליפורניה"), `pad: [lon, lat]` (the globe turns to it; Vandenberg is `[-120.6, 34.7]`, Cape Canaveral `[-80.6, 28.5]`, Starbase `[-97.16, 26.0]`), `url` |
| `forum[]` | `when` ("שלישי-חמישי · 17–19.11" or with hours "יום שלישי · 13.10 · 09:30–15:00"), `title`, `place`, optional `text` (one sentence), `url`, `en: { "title", "place" }` |
| `opps[]` | up to 5. `title`, `deadline` ("הגשה עד 24.12") when there is one, `meta` (who, or "הגשה מתגלגלת"), `url`, `en: { "title" }` |
| `events[]` | up to 6. `when` ("12–14.1.2027"), `title`, optional `place`, `url`, `en: { "title", "place" }` |
| `en` | extra Hebrew → English pairs the wall may need (a Hebrew source name, a place) |

## The page's design

One screen at a time, over a living Earth. The globe is drawn on the reader's phone (`app/rakia-weekly/assets/earth.js`,
WebGL, no library): real day and night at this moment, city lights, clouds, aurora. `issue.js` flies it: swipe, and it
turns to where the next story happened, a shooting star lands there, and the picture opens out of that point while the
globe waits, small, beside the headline. "השבוע בדקה" plays the whole issue by itself. Then the nearest launch with a
countdown (the globe turns to its pad), the nearest dates, and a share button.

It speaks the Israel Space Forum's language (israelspaceforum.com and its brand): black and off-white, Almoni with
Space Grotesk for digits and Latin, one blue-to-green light "inspired by the polar lights", and the shooting star from
the Forum's logo, which is also the progress mark on the orbit at the top. The Earth itself is grey; only light has colour.

Kept light on purpose: pictures load only for the story on screen and the next one, the drawing gets softer on a slow
phone, half the frames are skipped while a picture is open. Without WebGL the pictures cross-fade, with "reduce motion"
nothing flies, and without scripts it is a plain page. The maps come from `scripts/build-newsletter-earth.py`; the markup
is in `scripts/build-newsletter.mjs`. When changing the page, look at it on a narrow phone (375×667) too.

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
