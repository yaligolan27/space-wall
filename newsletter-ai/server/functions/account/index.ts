// The door of "השבוע בבינה": signing up with a mail address and a password, coming in with Google, and leaving for good.
//
//   POST {do: 'join', name, email, password}   -> {ok}      and then the site signs in with the password
//   POST {do: 'google', token}                 -> {hash}    a one-time ticket, which the site trades for a session
//   POST {do: 'leave'}  with the reader's own token -> {ok}  deletes the reader and all they had here
//
// Nobody gets a mail from us (this project has no mail sender), so an address signed up with a password is not proven to be
// its owner's. Google's is. So whoever comes with Google for an address takes the account over, and an older password and
// the devices that used it are out.
//
// Google knows the newsletter through the Firebase project of "רדאר AI", the newsletter this one replaced: only the
// "who is this" of it is used, and nothing is kept there. The Auth server's own sign in with Google would need a client
// secret that only the owner of a Google Cloud project can make.
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@6.1.3';

const API = Deno.env.get('SUPABASE_URL')!, FIREBASE = 'radar-ai-a231a';
const secret = (() => { try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); return k.default || Object.values(k)[0]; } catch { return null; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const GOOGLE = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST' };
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Talks to this project's own server with the key that may do everything. */
async function server(method: string, path: string, body?: unknown, as = secret) {
  const r = await fetch(API + path, { method, headers: { apikey: secret, authorization: `Bearer ${as}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let json = null; try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { ok: r.ok, status: r.status, json };
}
const rpc = async (name: string, args: unknown) => { const r = await server('POST', `/rest/v1/rpc/${name}`, args); if (!r.ok) throw new Error(`${name} ${r.status} ${JSON.stringify(r.json)}`); return r.json; };
const clean = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
const isMail = (s: string) => s.length <= 120 && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(s);

async function join(b: Record<string, unknown>) {
  const email = String(b.email ?? '').trim().toLowerCase(), password = String(b.password ?? '');
  if (!isMail(email)) return answer(400, { error: 'mail' });
  if (password.length < 8 || password.length > 72) return answer(400, { error: 'password' });
  const r = await server('POST', '/auth/v1/admin/users', { email, password, email_confirm: true, user_metadata: { name: clean(b.name) } });
  if (r.ok) return answer(200, { ok: true });
  const why = `${r.json?.error_code || ''} ${r.json?.msg || ''}`;
  if (/exists|registered/i.test(why)) return answer(409, { error: 'known' });
  if (/password/i.test(why)) return answer(400, { error: 'password' });
  console.error('join', r.status, why); return answer(502, { error: 'server' });
}

async function google(b: Record<string, unknown>) {
  let who;
  try { who = (await jwtVerify(String(b.token ?? ''), GOOGLE, { issuer: `https://securetoken.google.com/${FIREBASE}`, audience: FIREBASE, algorithms: ['RS256'] })).payload as Record<string, any>; } catch { return answer(401, { error: 'google' }); }
  const uid = String(who.sub || ''), email = String(who.email || '').toLowerCase(), name = clean(who.name);
  if (!uid || !isMail(email) || who.email_verified !== true || who.firebase?.sign_in_provider !== 'google.com') return answer(401, { error: 'google' });
  let reader = await rpc('google_reader', { given_uid: uid, given_email: email });
  if (!reader) {
    const r = await server('POST', '/auth/v1/admin/users', { email, email_confirm: true, user_metadata: { name } });
    if (!r.ok) { console.error('google, new', r.status, JSON.stringify(r.json)); return answer(502, { error: 'server' }); }
    reader = { id: r.json.id, email };
  } else if (!reader.known) {   // the address had a password that nobody proved: a new one that nobody knows closes that way in
    const r = await server('PUT', `/auth/v1/admin/users/${reader.id}`, { password: `${crypto.randomUUID()}${crypto.randomUUID()}`.slice(0, 70), user_metadata: { name } });
    if (!r.ok) { console.error('google, taking over', r.status, JSON.stringify(r.json)); return answer(502, { error: 'server' }); }
  }
  if (!reader.known) await rpc('google_is', { given_uid: uid, given_reader: reader.id });
  const l = await server('POST', '/auth/v1/admin/generate_link', { type: 'magiclink', email: reader.email });
  const hash = l.json?.hashed_token || l.json?.properties?.hashed_token;
  if (!hash) { console.error('google, ticket', l.status, JSON.stringify(l.json?.msg || l.json?.error_code || '')); return answer(502, { error: 'server' }); }
  return answer(200, { hash });
}

async function leave(req: Request) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, ''), me = token ? await server('GET', '/auth/v1/user', undefined, token) : null;
  if (!me?.ok || !me.json?.id) return answer(401, { error: 'session' });
  const r = await server('DELETE', `/auth/v1/admin/users/${me.json.id}`);
  return r.ok ? answer(200, { ok: true }) : answer(502, { error: 'server' });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return answer(405, { error: 'method' });
  try {
    const text = await req.text(); if (text.length > 8000) return answer(413, { error: 'size' });
    const b = JSON.parse(text || '{}');
    if (b.do === 'leave') return await leave(req);
    if (b.do !== 'join' && b.do !== 'google') return answer(400, { error: 'what' });
    const who = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
    if (!await rpc('knock', { who, most: 30, all_most: 600 })) return answer(429, { error: 'often' });
    return b.do === 'join' ? await join(b) : await google(b);
  } catch (e) { console.error(e instanceof Error ? e.message : e); return answer(e instanceof SyntaxError ? 400 : 500, { error: 'server' }); }
});
