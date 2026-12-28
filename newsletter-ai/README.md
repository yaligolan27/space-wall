# השבוע בבינה: the weekly AI newsletter

A site of its own, https://hashavua-babina.vercel.app: a weekly newsletter in Hebrew about artificial intelligence, first of
all for people who build with it, with the week's news and a little of its geopolitics. It took the place of "רדאר AI", whose
five issues are in its archive. It shares no code with the wall or with "השבוע בחלל" (`newsletter/`), so a change here cannot
hurt them.

| where | what |
| --- | --- |
| `issues/<date>.json` | an issue, dated on the Sunday it is read (the first is from Monday, 2026-12-28). `"radar": true` marks the five of "רדאר AI" |
| `sources.json` | where the headlines are collected from |
| `build.mjs` | checks everything (`--check`) and builds the site. Nothing to install |
| `site/` | scripts, styles, fonts and pictures, served as `/assets/` |
| `server/` | the database and its two functions, on Supabase |
| `tools/` | `look.mjs` photographs an issue. The others say how `site/google.js` and the map of the world were made |
| `../agent/test/newsletter-ai.test.mts` | part of `npm test` |

## The idea

About two thousand items on AI come out every week. That is noise, and an image model starts from noise too. So the site works
the way such a model does: 22,000 grains stand scattered, and settle into a picture of the story.

- **Every grain is data.** 435 seats and 331 of them lit, 130 aircraft, 100 tax returns, 861 attempts, one dot on the cover for
  each item published that week and a coloured one for each story chosen from them. Never draw a decoration.
- **The surer the source, the sharper the picture** (`sure`). A rumour never settles.
- **One flat colour a topic**, black condensed headlines, and Handjet, whose letters are made of dots, for numbers.
- After the grains told the story, the article's own picture opens through halftone dots.

## The site

- **Home** (`home.js`): the newest issue, or the story where the reader stopped; what the sources say right now, raw, as it
  comes in; and a wall of every story of every issue, by topic or by a word. Older weeks load as the wall is scrolled.
- **An issue** (`issue.js`, at `/<date>/`): a screen a story, and its depth in a sheet, with code to copy. It remembers the
  screen the reader is on, forward only, and offers to go on from there.
- **The reader** (`me.js`): everything works without an account, and is kept in the browser. With one, the place, the stories
  read and the stories kept are the same on every device: each side sends what changed, and the newer wins.
- **An app** (`sw.js`, `manifest.webmanifest`): it can be put on the home screen, and what was opened once opens without a network.
- `grain.js` is the canvas and `forms.js` what the grains draw. Without WebGL, without scripts and with less motion the pages
  are still whole.
- The fonts are Noto Sans Hebrew and Handjet. In `handjet-la.woff2` the zero is the font's own letter O, because its dotted zero
  reads as an 8 when it is small. `og.jpg`, the picture a forwarded link shows, is the cover drawn at 1200 by 630.
- An article's picture comes through Vercel's resizer (`/_vercel/image`), which takes only the hosts that the issues name:
  `build.mjs` writes them into the build. Where it cannot take one, the page goes to the article's own address.

**Publishing.** Vercel (project `hashavua-babina`) builds `main` whenever something in this folder changed. Previews are off in
its settings: the wall's `gh-pages` branch has no such folder, and every push to it failed a build. A pull request that changes
only issue files is checked and merged by `.github/workflows/newsletter.yml`, so the weekly issue goes out with nobody pressing a
button; the owner asked for that on 2026-12-28. Code waits for a person.

**The older address.** This newsletter replaced "רדאר AI", whose five issues are in its archive. Its address,
weekly-ai-newsletter-cto-mata.vercel.app, sends everyone here, each old issue to its page, and only shows our `/enter/` for
signing in with Google. That is a deployment of a `vercel.json` with redirects, made by hand, and its project no longer builds from
its repository (the ignored build step is `exit 0`). To bring the old site back: clear that setting, and promote the deployment
of 2026-10-11.

## The server

Supabase, project `hashavua-babina` (free plan). `server/schema.sql` is all of the database; a change goes in as a migration
with the same text. The page knows the public key only, and may call two things: `sync` (a signed-in reader's own places and
marks) and `pulse` (how the collecting goes). Row level security keeps every reader to their own rows.

- `account` signs up with a mail address and a password, takes Google's word, and deletes an account with all it had. Google
  knows the newsletter through the Firebase project of "רדאר AI", and that is all that is used of it. Its window opens in place
  only on the addresses listed there (Firebase console, Authentication, Settings, Authorized domains); on any other the reader
  goes through the older address and back (`enter.js`). There is no mail sender, so a forgotten password is replaced by coming
  in with Google for the same address.
- `collect` reads the feeds. The database's clock calls it twelve times in a row at 04:00 and at 14:00 UTC, and each call reads the
  next eight that nobody asked for five hours. It takes the list from the live site, so adding a source is a change of
  `sources.json` and nothing else. A free project is paused after a quiet week, and this also keeps it awake.
- To look: `select id, status, ok_at from sources where live order by ok_at nulls first`, and
  `select source, published_at, title, url, summary from items where published_at > now() - interval '7 days'`.
- Threads cannot open vercel.app or supabase.co by themselves: check the live site with the Vercel tool that fetches a page, and
  the functions from SQL (`net.http_post`, then `net._http_response`).

## The sources

`sources.json`: `id`, `name`, `home`, `topic`, and `feed` for one that is collected by itself. `narrow` keeps only the items a
pattern finds (`"ai"` is a ready one), for a feed that is not only about AI. `lang` is `he` for Hebrew. Without a feed, Claude reads
it once a week: in the mail, or with `"how": "web"` on its site. Some refuse to be read by a program (Calcalist, Geektime, The
Times of Israel), and are left on `web`.

What is collected is a checklist, never a source for a fact. For the facts, in this order:

1. **Whoever did it.** The labs' own pages (OpenAI, Anthropic, Google DeepMind, Meta, Microsoft, Nvidia, xAI, Mistral, DeepSeek,
   Qwen, Moonshot, Z.ai, Hugging Face); those who measure (METR, Epoch AI, Artificial Analysis, LMArena); papers (Science, Nature,
   arXiv); governments (Congress, the White House, NIST and CAISI, the EU AI Office, the UK's AISI). In Israel: the National AI
   Directorate, the Innovation Authority, the Ministry of Defense and its R&D directorate, the National Cyber Directorate, the Tax Authority.
2. **Two outlets that do not lean on each other.** Axios, CNBC, the FT, SCMP, The Decoder, Quanta; for defense and cyber
   DefenseScoop, Defense One, Breaking Defense, SecurityWeek; in Israel Calcalist and CTech, Globes, ynet, Geektime, letsai.co.il.

A story that several newsletters chose is a candidate. aienews.org also gives the week's number of items (`scanned`).

A story goes in if the reader could use it or should know it: first what helps those who build (a new tool, a new way to use a
model, something a model can now do, with an example), then Israel and defense, then what changes how people work, a little
geopolitics, and science. What only a company says is `sure: 2` and says whose claim it is, and a report from unnamed sources goes
in only as a headline, `sure: 1`. No company fills an issue: at most four stories, never on two screens in a row, and Anthropic at
most two, because Claude writes this and the page says so. Open every page you cite. A fact not found this week stays out, and
nothing is written from memory.

## A week

1. Read last week's issue, so nothing is told twice. Collect 80 to 100 candidates for Sunday to Saturday: the headlines in `items`,
   the newsletters in the mail (newsletters only, never private mail, and never name the mailbox), and the sources on `web`.
2. Choose about 30: 12 to 15 with a screen of their own, and the rest headlines (`"brief": true`) on four shelves: more for
   developers (`dev`), defense and cyber (`sec`), models and science (`mod`, `sci`), money, society and countries (`law`, `il`, `geo`),
   two to five on each. At least five stories in all for developers and one about geopolitics, and three Israeli ones, one of them
   with a screen. In two or three of those for developers, put something to run or paste (`code`).
3. For each, find the picture its article runs (WebFetch: "full URLs of the article's images, with credit and what each shows"). No
   pictures of news agencies (AP, Reuters, AFP, Getty, EPA) and no general ones. A moving one (GIF) reaches the phone whole, so take a
   still when the article has one.
4. Write the file, then check every number, name, date and quote again on the page it came from.
5. `node newsletter-ai/build.mjs --check`, then `npx tsx agent/test/newsletter-ai.test.mts`.
6. Look at every screen: `node newsletter-ai/tools/look.mjs <date>` says which ones do not fit in six sizes of window, and
   photographs them all on a phone; once more with `--pictures`, and with `--size 1440x900` for a computer. Shorten what does not
   fit, and change a form that does not read as its story.
7. Open a pull request with the issue file and nothing else. Its check asks for every picture and names the ones that do not
   answer: replace those. Then it is merged, and the site is live about a minute later.

## Writing

Plain Hebrew, short sentences, no hype, no long dashes, no arrows, and no gendered address to the reader. The limits are
enforced by `--check`.

| field | what it is |
| --- | --- |
| `id`, `topic` | a few English words with hyphens, for good: readers' marks hang on it. One of `dev`, `mod`, `sec`, `geo`, `sci`, `law`, `il` |
| `title`, `teaser` | up to 44 and 100 characters. The title says what happened, not what it is about |
| `steps` | one to three beats that the grains play: `light` (0 to 1, how much of the form lights up), `n` (the number), `text` (up to 44) |
| `steps[].count` | `true`: the number climbs with the light, so `n` must be what `light` shows. `"on"`: it goes on from the number before. Leave out for a year or a word |
| `sure`, `why` | 4 official, a ruling, a vote or a reviewed study; 3 several sources agree, or part is still unchecked; 2 one side says so; 1 unnamed sources. `why` says it in a sentence |
| `facts`, `quote`, `points` | what opens on a tap: two or three figures, a true translation of words the source prints in quote marks, two to four short paragraphs |
| `code` | `head` says what it does, `text` is up to 16 lines to copy: a command, a prompt, a setting. Taken from the source's own page, never invented |
| `image`, `alt`, `credit` | the article's picture, as a link |
| `numbers`, `word`, `tries`, `table`, `dates` | the week in numbers, one term explained, prompts to paste, the leading models by Artificial Analysis, and what is coming |

`form.f` is what the grains draw. Choose the one that is the story, and do not repeat one in an issue (`count` and `shape` may):

| form | draws | options |
| --- | --- | --- |
| `seats` | a chamber; seats light from one side | `of` |
| `planes`, `robots`, `sheets`, `racks`, `towers`, `turbines`, `count` | that many aircraft, humanoids, documents, server racks, buildings, wind turbines, or plain dots | `of` |
| `swarm` | agents in two teams, sending each other messages | `of` |
| `bubble` | a speech bubble full of answers | `of` |
| `map` | the world in dots; the countries in the list light up | `lit`: ISO codes of three letters, the first one first |
| `rings`, `glasses` | two linked rings; glasses with a camera | `grains`: exactly that many |
| `layers` | a model's layers, some of them passed twice | `of`, `from`, `to` |
| `loop`, `agent`, `plug`, `skill` | an agent that keeps going, one round of goal, action and check, a plug and its socket, a folder of instructions | |
| `castle`, `horse`, `lock`, `bunker`, `pentagon` | a sandcastle that rises from a heap of sand, a Trojan horse, a padlock, server halls under the ground, the Pentagon | |
| `curve`, `wafer`, `core`, `puzzle`, `wave`, `laptop`, `phone`, `cart`, `cap` | an elliptic curve, a photonic wafer, a chip's floor plan, a jigsaw, a voice, a laptop, a phone, a shopping cart, a graduation cap | |
| `text` | a word or a number, two lines at most | `text` |
| `shape` | anything else: SVG paths in a 100 by 100 box | `fill`, `line`, `lit` (what lights up), `w` (line width) |

A new form is a function in `forms.js` that gives every grain a place, a size and its turn to light up. Five to ten lines, and a
new picture of the week's own story is worth more than one that was already used.
