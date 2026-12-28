# השבוע בבינה: the weekly AI newsletter

A second newsletter beside "השבוע בחלל" (`newsletter/`), about artificial intelligence, for the same office and whoever the
link is passed on to. It is a page of its own, https://yaligolan27.github.io/space-wall/ai-weekly/, and the wall does not
show it. The two share no code, so a change here cannot hurt the space newsletter.

- `newsletter-ai/issues/<date>.json`: an issue, dated on the Sunday it is read (the first is from Monday, 2026-12-28).
- `scripts/build-newsletter-ai.mjs`: checks the issues (`--check`) and builds the pages. `scripts/build-pages.mjs` runs it.
- `app/ai-weekly/assets/`: `grain.js` (the canvas), `forms.js` (what the grains draw), `issue.js` (plays the page), `issue.css`.
  The fonts are Noto Sans Hebrew and Handjet. In `handjet-la.woff2` the zero is the font's own letter O, because its dotted
  zero reads as an 8 when it is small. `og.jpg`, the picture a forwarded link shows, is the cover drawn at 1200 by 630.
- `agent/test/newsletter-ai.test.mts`: part of `npm test`.

**Nothing here publishes itself.** The standing approval to publish automatically is for the space issues only, and
`.github/workflows/newsletter.yml` merges nothing outside `newsletter/issues/`. A pull request with an AI issue waits for the
owner, until the owner decides otherwise.

## The idea

About two thousand items on AI come out every week. That is noise, and an image model starts from noise too. So the page
works the way such a model does: 22,000 grains stand scattered, and settle into a picture of the story.

- **Every grain is data.** 435 seats and 331 of them lit, 130 aircraft, 100 tax returns, 861 attempts, one dot on the cover for
  each item published that week and a coloured one for each story chosen from them. Never draw a decoration.
- **The surer the source, the sharper the picture** (`sure`). A rumour never settles.
- **One flat colour a topic**, black condensed headlines, and Handjet, whose letters are made of dots, for numbers.
- After the grains told the story, the article's own picture opens through halftone dots.

## Where the news comes from

1. **Whoever did it.** The labs' own pages (OpenAI, Anthropic, Google DeepMind, Meta, Microsoft, Nvidia, xAI, Mistral, DeepSeek,
   Qwen, Moonshot, Z.ai, Hugging Face); those who measure (METR, Epoch AI, Artificial Analysis, LMArena); papers (Science, Nature,
   arXiv); governments (Congress, the White House, NIST and CAISI, the EU AI Office, the UK's AISI). In Israel: the National AI
   Directorate, the Innovation Authority, the Ministry of Defense and its R&D directorate, the National Cyber Directorate, the Tax Authority.
2. **Those who collect,** as a checklist of what must not be missed, never as a source: The Rundown, The Batch, Import AI,
   Interconnects, Simon Willison, Zvi, ChinAI, Transformer, ai-weekly, aienews.org. A story that several of them chose is a candidate.
   aienews.org also gives the week's number of items (`scanned`).
3. **Defense and cyber:** DefenseScoop, Defense One, Breaking Defense, SecurityWeek, The Hacker News, Hunt.io.
4. **Israel:** Calcalist and CTech, Globes, ynet, Geektime, New-Tech, The Times of Israel, letsai.co.il.
5. **To confirm:** Axios, CNBC, the FT, The Next Web, The Decoder, Quanta. Hacker News shows what engineers argue about.

A story goes in if the reader could use it or should know it: Israel and defense first, then what changes how people work, then
science. Take it from the first source, or from two that do not lean on each other. What only a company says is `sure: 2` and says
whose claim it is, and a report from unnamed sources goes in only as a headline, `sure: 1`. No company fills an issue: at most four of the
21 stories, never on two screens in a row, and Anthropic at most two, because Claude writes this and the page says so.
Open every page you cite. A fact not found this week stays out, and nothing is written from memory.

## A week

1. Read last week's issue, so nothing is told twice. Collect 60 to 80 candidates from the lists above, for Sunday to Saturday.
2. Choose about 21: 10 or 11 with a screen of their own, and the rest headlines (`"brief": true`) on three shelves: security
   (`sec`), models and tools (`mod`, `sci`), money and society (`law`, `il`). At least three Israeli stories, with a screen.
3. For each, find the picture its article runs (WebFetch: "full URLs of the article's images, with credit and what each shows"). No
   pictures of news agencies (AP, Reuters, AFP, Getty) and no general ones. The site build asks every picture and leaves out one that
   is gone; its log says which.
4. Write the file, then check every number, name, date and quote again on the page it came from.
5. `node scripts/build-newsletter-ai.mjs --check`, then `npx tsx agent/test/newsletter-ai.test.mts`.
6. Look at every screen on a phone (390 by 844, and 375 by 667). Without a GPU: Chromium with
   `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, and step the page's clock by hand.
7. Open a pull request with the issue file. Its check asks for every picture and names the ones that do not answer: replace those.
8. Show it before it is public: `node scripts/build-newsletter-ai.mjs --preview <dir>` writes `index.html` with its files, for a
   private link on claude.ai (which blocks the articles' pictures), and the same page as one HTML file, pictures and all.

## Writing

Plain Hebrew, short sentences, no hype, no long dashes, no arrows. The limits are enforced by `--check`.

| field | what it is |
| --- | --- |
| `title`, `teaser` | up to 44 and 100 characters. The title says what happened, not what it is about |
| `steps` | one to three beats that the grains play: `light` (0 to 1, how much of the form lights up), `n` (the number), `text` (up to 44) |
| `steps[].count` | `true`: the number climbs with the light, so `n` must be what `light` shows. `"on"`: it goes on from the number before. Leave out for a year or a word |
| `sure`, `why` | 4 official, a ruling, a vote or a reviewed study; 3 several sources agree, or part is still unchecked; 2 one side says so; 1 unnamed sources. `why` says it in a sentence |
| `facts`, `quote`, `points` | what opens on a tap: two or three figures, a true translation of words the source prints in quote marks, two to four short paragraphs |
| `image`, `alt`, `credit` | the article's picture, as a link |
| `numbers`, `word`, `tries`, `table`, `dates` | the week in numbers, one term explained, prompts to paste, the leading models by Artificial Analysis, and what is coming |

`form.f` is what the grains draw. Choose the one that is the story, and do not repeat one in an issue:

| form | draws | options |
| --- | --- | --- |
| `seats` | a chamber; seats light from one side | `of` |
| `planes`, `robots`, `sheets`, `racks`, `towers`, `count` | that many aircraft, humanoids, documents, server racks, buildings, or plain dots | `of` |
| `bubble` | a speech bubble full of answers | `of` |
| `rings`, `glasses` | two linked rings; glasses with a camera | `grains`: exactly that many |
| `layers` | a model's layers, some of them passed twice | `of`, `from`, `to` |
| `curve`, `wafer`, `core`, `lock`, `pentagon`, `puzzle`, `wave`, `laptop`, `cart`, `cap`, `agent` | an elliptic curve, a photonic wafer, a chip's floor plan, a padlock, the Pentagon, a jigsaw, a voice, a laptop, a shopping cart, a graduation cap, a loop of goal, action and check | |
| `text` | a word or a number, two lines at most | `text` |
| `shape` | anything else: SVG paths in a 100 by 100 box | `fill`, `line`, `lit` (what lights up), `w` (line width) |

A new form is a function in `forms.js` that gives every grain a place, a size and its turn to light up.
