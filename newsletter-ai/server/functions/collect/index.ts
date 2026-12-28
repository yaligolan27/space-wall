// Draws the week's headlines from the sources of "השבוע בבינה" into the database. The database's own clock calls it twelve
// times in a row, twice a day (schema.sql), and each call reads the next few feeds. What comes in is raw: Claude reads it once
// a week, opens the articles themselves and writes the issue.
//
//   POST {key, n?}   the key is private.settings 'collect'; without the right one nothing happens
import { read } from './feed.ts';

const API = Deno.env.get('SUPABASE_URL')!, SITE = 'https://hashavua-babina.vercel.app';
const secret = (() => { try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return k.default || Object.values(k)[0]; } catch { return null; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const HEAD = { apikey: secret, authorization: `Bearer ${secret}`, 'content-type': 'application/json' };
const rpc = async (name: string, args: unknown) => { const r = await fetch(`${API}/rest/v1/rpc/${name}`, { method: 'POST', headers: HEAD, body: JSON.stringify(args) }); if (!r.ok) throw Object.assign(new Error(`${name}: ${(await r.text()).slice(0, 300)}`), { status: r.status }); return r.json(); };

/** A feed's text, no more than 4 MB of it and no longer than 20 seconds. */
async function get(url: string) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; weekly-news-reader/1.0)', accept: 'application/rss+xml, application/atom+xml, application/xml;q=.9, text/xml;q=.9, */*;q=.5' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) { r.body?.cancel(); throw new Error(`HTTP ${r.status}`); }
  const parts: Uint8Array[] = []; let size = 0; for await (const p of r.body!) { parts.push(p); size += p.length; if (size > 4e6) break; }
  const all = new Uint8Array(size); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
  const named = /charset=["']?([\w-]+)/i.exec(r.headers.get('content-type') || '')?.[1] || /<\?xml[^>]*encoding=["']([\w-]+)/i.exec(new TextDecoder('latin1').decode(all.subarray(0, 200)))?.[1] || 'utf-8';
  let text; try { text = new TextDecoder(named).decode(all); } catch { text = new TextDecoder().decode(all); }
  return { text, url: r.url };
}
/** The site's own list, so that adding a source is only a change of a file. */
const list = async () => { try { const r = await fetch(`${SITE}/sources.json`, { signal: AbortSignal.timeout(8000) }); const l = r.ok ? await r.json() : null; return Array.isArray(l) && l.length > 10 ? l : null; } catch { return null; } };

Deno.serve(async (req) => {
  const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  try {
    const b = await req.json().catch(() => ({})); if (typeof b.key !== 'string') return say(403, { error: 'key' });
    const due = await rpc('due', { given: b.key, n: Math.min(Math.max(1, b.n | 0 || 8), 16), list: b.list === false ? null : await list() });
    const batch = await Promise.all(due.map(async (s: { id: string; feed: string; narrow: string | null }) => {
      try { const { text, url } = await get(s.feed); const items = read(text, url || s.feed, s.narrow); return { id: s.id, status: /<(item|entry|rss|feed)[\s>]/i.test(text) ? 'ok' : 'not a feed', items }; }
      catch (e) { return { id: s.id, status: String(e instanceof Error ? (e.name === 'TimeoutError' ? 'no answer in 20 seconds' : e.message) : e).slice(0, 120), items: [] }; }
    }));
    const { fresh } = batch.length ? await rpc('take', { given: b.key, batch }) : { fresh: 0 };
    if (batch.length) await fetch(`${API}/rest/v1/items?published_at=lt.${new Date(Date.now() - 120 * 864e5).toISOString()}`, { method: 'DELETE', headers: { ...HEAD, prefer: 'return=minimal' } }).then((r) => r.body?.cancel());   // four months are enough
    return say(200, { fresh, read: batch.map((x) => ({ id: x.id, status: x.status, items: x.items.length })) });
  } catch (e) { const status = (e as { status?: number }).status; console.error(e instanceof Error ? e.message : e); return say(status === 401 || status === 403 ? 403 : 500, { error: status === 401 || status === 403 ? 'key' : 'server' }); }
});
