// Builds the static site for GitHub Pages (free) into _site/: the wall (/), the remote (/remote/) and their files.
// GitHub Pages serves a project at https://<user>.github.io/<repo>/, so absolute paths ("/assets/...") get that
// prefix, and the server calls ("/api/...") go to the Supabase Edge Function "api" (edge/server.ts).
// The weekly newsletter (/rakia-weekly/) is built into it from newsletter/issues/ by scripts/build-newsletter.mjs,
// and the AI newsletter (/ai-weekly/) from newsletter-ai/issues/ by scripts/build-newsletter-ai.mjs.
// Run by .github/workflows/pages.yml on every push to main. Locally: node scripts/build-pages.mjs
//   SITE_BASE  path prefix, default "/space-wall" ("" when the site has its own domain)
//   API_BASE   where /api/... lives, default the Supabase project's functions
import { cpSync, readFileSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { buildNewsletter } from './build-newsletter.mjs';
import { buildNewsletterAi } from './build-newsletter-ai.mjs';

const BASE = process.env.SITE_BASE ?? '/space-wall';
const API = process.env.API_BASE ?? 'https://rrbivwhratkmzcfxqjih.supabase.co/functions/v1';
const OUT = '_site';

rmSync(OUT, { recursive: true, force: true });
cpSync('app', OUT, { recursive: true });
writeFileSync(join(OUT, '.nojekyll'), '');            // serve every file as is

// Each deploy's own scripts and styles carry ?v=<commit>, so a reload (F5, or the wall's own) always gets the new code:
// GitHub Pages lets browsers keep a file for 10 minutes, and F5 alone used last deploy's wall.js from the cache.
const V = (process.env.GITHUB_SHA || String(Date.now())).slice(0, 12);
const bust = (html) => html.replace(/((?:src|href)=")(\/(?:src|remote)\/[^"?]+\.(?:js|css)|\/styles\.css)"/g, `$1$2?v=${V}"`);
const TEXT = new Set(['.html', '.js', '.css', '.webmanifest', '.json']);
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== 'vendor' && name !== 'rakia-weekly' && name !== 'ai-weekly') walk(p); continue; }   // the newsletters' pages are served as sent
    if (!TEXT.has(extname(name))) continue;
    const before = readFileSync(p, 'utf8');
    const after = (extname(name) === '.html' ? bust(before) : before)
      .replace(/(["'(`])\/api\//g, `$1${API}/api/`)
      .replace(/(["'(`])\/(assets|src|vendor|remote|data)\//g, `$1${BASE}/$2/`)
      .replace(/(["'(`])\/(styles\.css|manifest\.webmanifest)/g, `$1${BASE}/$2`)
      .replace(/(["'`])\/\?/g, `$1${BASE}/?`)
      .replace(/"(start_url|scope)": "\/"/g, `"$1": "${BASE}/"`);
    if (after !== before) writeFileSync(p, after);
  }
}
walk(OUT);
// The weekly newsletter's pages, from newsletter/issues/*.json (on GitHub the newest issue's pictures are asked first,
// and one that does not answer is left out rather than shown broken).
const nl = await buildNewsletter(OUT, { verifyPictures: !!process.env.GITHUB_ACTIONS });
const ai = await buildNewsletterAi(OUT, { verifyPictures: !!process.env.GITHUB_ACTIONS });
console.log(`${OUT}/ built: base "${BASE}", api ${API}; newsletter ${nl.newest || 'none'} (${nl.issues.length} built from data); AI newsletter ${ai.newest || 'none'} (${ai.issues.length})`);
