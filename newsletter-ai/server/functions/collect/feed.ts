// Reads a feed, RSS or Atom, as feeds really are: CDATA or not, HTML inside HTML, dates in every form.
/** `at` is empty when the feed gives no date: the database then goes by the day it was first seen. */
export type Item = { url: string; title: string; summary: string; image?: string; at: string | null };

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»', middot: '·', bull: '•', copy: '©', reg: '®', trade: '™', euro: '€', pound: '£', eacute: 'é', uuml: 'ü', ouml: 'ö', auml: 'ä', shy: '', zwj: '', zwnj: '' };
const decode = (s: string) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (m, d, h, n) => { if (n) return NAMED[n.toLowerCase()] ?? m; const c = d ? +d : parseInt(h, 16); return c > 31 && c < 0x110000 && !(c >= 0xd800 && c < 0xe000) ? String.fromCodePoint(c) : ' '; });
const bare = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
/** Plain words out of whatever stood there. HTML that was escaped once is HTML too. */
export const words = (s: string) => decode(decode(bare(s)).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?[a-z!][^>]*>/gi, ' ')).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');
const inside = (xml: string, ...tags: string[]) => { for (const t of tags) { const m = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i').exec(xml); if (m && bare(m[1]).trim()) return m[1]; } return ''; };
const attr = (tag: string, name: string) => { const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag); return m ? decode(m[2] ?? m[3] ?? '').trim() : ''; };

/** An address in one form, without the marks that say who sent the reader. */
export function address(s: string, base: string) {
  try { const u = new URL(decode(bare(s)).trim(), base); if (!/^https?:$/.test(u.protocol)) return ''; for (const k of [...u.searchParams.keys()]) if (/^(utm_|mc_|fbclid|gclid|ref$|source$|cmpid|partner$)/i.test(k)) u.searchParams.delete(k); u.hash = ''; return u.href.length <= 1000 ? u.href : ''; } catch { return ''; }
}
function link(block: string, base: string) {
  const orig = inside(block, 'feedburner:origLink'); if (orig) return address(orig, base);
  const tags = block.match(/<link\b[^>]*>/gi) || [], own = tags.find((t) => attr(t, 'href') && /^(alternate)?$/i.test(attr(t, 'rel')));
  if (own) return address(attr(own, 'href'), base);
  const text = inside(block, 'link'); if (text) return address(text, base);
  const id = words(inside(block, 'guid', 'id')); return /^https?:/.test(id) ? address(id, base) : '';
}
function picture(block: string, base: string) {
  const https = (u: string) => { const a = u && address(u, base); return a && a.startsWith('https:') && !/\.(mp3|mp4|m4a|svg)(\?|$)|pixel|spacer|1x1|feedburner|gravatar|emoji/i.test(a) ? a : undefined; };
  for (const t of block.match(/<(media:content|media:thumbnail|enclosure|itunes:image)\b[^>]*>/gi) || []) { const kind = `${attr(t, 'type')} ${attr(t, 'medium')}`; if (/video|audio/i.test(kind) || (/^<enclosure/i.test(t) && !/image/i.test(kind))) continue; const u = https(attr(t, 'url') || attr(t, 'href')); if (u) return u; }
  const html = decode(bare(inside(block, 'content:encoded', 'content', 'description', 'summary'))), m = /<img\b[^>]*>/i.exec(html); return m ? https(attr(m[0], 'src')) : undefined;
}
const when = (s: string, now: number) => { const t = Date.parse(words(s)); return Number.isFinite(t) ? Math.min(t, now) : null; };

/** What a feed must be about, when it isn't only about AI. */
const AI = /\b(a\.?i\.?|artificial intelligence|machine learning|deep learning|llms?|gpts?|chatgpt|openai|anthropic|claude|gemini|copilot|codex|deepmind|deepfakes?|chatbots?|neural|generative|agentic|nvidia|gpus?|hugging ?face|mistral|deepseek|qwen|grok|xai|data cent(?:er|re)s?)\b|בינה מלאכותית|למידת מכונה|מודל(?:י)? שפה|צ['׳]?[א]?טבוט|אנבידיה|דאטה סנטר/i;

/** The items of a feed, newest first. `narrow`: 'ai', or a pattern of its own; without it everything is taken. */
export function read(xml: string, base: string, narrow?: string | null, now = Date.now(), most = 40): Item[] {
  const must = !narrow ? null : narrow === 'ai' ? AI : new RegExp(narrow, 'i'), out: Item[] = [], seen = new Set<string>();
  for (const m of xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
    const block = m[2], title = cut(words(inside(block, 'title')), 280), url = link(block, base); if (title.length < 3 || !url || seen.has(url)) continue;
    const summary = cut(words(inside(block, 'description', 'summary', 'media:description', 'content:encoded', 'content')), 500);
    if (must && !must.test(title) && !must.test(summary)) continue;
    const date = inside(block, 'pubDate', 'published', 'dc:date', 'updated', 'date'), at = date ? when(date, now) : 0; if (at === null || (date && at < now - 21 * 864e5)) continue;
    seen.add(url); out.push({ url, title, summary: summary === title ? '' : summary, image: picture(block, base), at: date ? new Date(at).toISOString() : null });
  }
  return out.sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, most);
}
