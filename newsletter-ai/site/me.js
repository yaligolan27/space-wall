// Who is reading, where they stopped and what they put aside. It all works on this device without an account; with one,
// the same comes up on every device (server: newsletter-ai/server). Every page loads this file and talks to `Me`:
//
//   Me.place(issue)                    { story, done } or null      Me.at(issue, story, done)        the reader got here
//   Me.has(kind, issue, story)         kind: 'read' or 'kept'       Me.mark(kind, issue, story, on)  marks it, or takes it off
//   Me.list(kind)                      ['2026-12-28/nebius'], newest first
//   Me.who                             { name, email } or null      Me.join, enter, google, out, leave
//   Me.ready                           settles once the server's copy is here, or after a moment without it
//   Me.on(f)                           calls f whenever any of this changes, also from another tab
window.Me = (() => {
  const API = 'https://kuebdwfimmpxfewmjubr.supabase.co', KEY = 'sb_publishable__eeoKtj1bfc1KaCcaE3_OQ_cSe6CDrt';   // public by design: the server lets a reader see only their own rows
  const memory = {}, disk = (() => { try { localStorage.setItem('sb.try', '1'); localStorage.removeItem('sb.try'); return localStorage; } catch { return null; } })();   // a page inside another page may have no storage
  const get = (k) => { try { return JSON.parse((disk ? disk.getItem(k) : memory[k]) || 'null'); } catch { return null; } };
  const put = (k, v) => { const s = JSON.stringify(v); try { if (!disk) memory[k] = s; else if (v == null) disk.removeItem(k); else disk.setItem(k, s); } catch { /* a full disk: this visit still works */ } };
  const listeners = [], tell = () => listeners.forEach((f) => { try { f(); } catch (e) { console.error(e); } });

  // places: { issue: { s: story, d: done, at, x: not sent yet } }   marks: { 'kept/issue/story': { h: here, at, x } }
  let S = get('sb.state') || { places: {}, marks: {} }, me = get('sb.session'), timer = 0, busy = null;
  const save = () => put('sb.state', S), now = () => new Date().toISOString();
  const changed = () => { save(); tell(); if (me) { clearTimeout(timer); timer = setTimeout(sync, 2500); } };
  addEventListener('storage', (e) => { if (e.key === 'sb.state') S = get('sb.state') || { places: {}, marks: {} }; else if (e.key === 'sb.session') me = get('sb.session'); else return; tell(); });

  // ---- the server ----
  const call = async (path, body, token, more) => {
    const r = await fetch(API + path, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), ...more });
    const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { /* an answer that is no JSON */ }
    if (!r.ok) throw Object.assign(new Error((j && (j.error_code || j.error || j.msg || j.message)) || `http ${r.status}`), { status: r.status });
    return j;
  };
  const enterWith = (j) => { me = { access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in || 3600) * 1000, email: (j.user && j.user.email) || (me && me.email) || '', name: (j.user && j.user.user_metadata && j.user.user_metadata.name) || (me && me.name) || '' }; put('sb.session', me); };
  const forget = () => { me = null; put('sb.session', null); };
  /** A pass that is still good. Two tabs never renew it together, since a used renewal is refused. */
  const pass = () => {
    const f = async () => {
      me = get('sb.session') || me; if (!me) throw new Error('session'); if (me.until - Date.now() > 60000) return me.access;
      try { enterWith(await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: me.refresh })); } catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { forget(); tell(); } throw e; }
      return me.access;
    };
    return navigator.locks ? navigator.locks.request('sb.session', f) : f();
  };

  /** Sends what changed here, and takes what is newer there. */
  const sync = (keepalive) => {
    if (!me) return Promise.resolve(); if (busy) return busy; clearTimeout(timer);
    const places = Object.entries(S.places).filter(([, p]) => p.x), marks = Object.entries(S.marks).filter(([, m]) => m.x);
    const mine = { places: places.map(([issue, p]) => ({ issue, story: p.s, done: p.d, at: p.at })), marks: marks.map(([k, m]) => { const [kind, issue, story] = k.split('/'); return { kind, issue, story, here: m.h, at: m.at }; }) };
    busy = pass().then((t) => call('/rest/v1/rpc/sync', { mine }, t, keepalive === true ? { keepalive: true } : {})).then((j) => {
      for (const [k, p] of places) if (S.places[k] && S.places[k].at === p.at) delete S.places[k].x;
      for (const [k, m] of marks) if (S.marks[k] && S.marks[k].at === m.at) delete S.marks[k].x;
      const newer = (a, b) => !a || (!a.x && Date.parse(b) >= Date.parse(a.at)) || Date.parse(b) > Date.parse(a.at);
      for (const p of j.places || []) { const a = S.places[p.issue]; if (newer(a, p.at)) S.places[p.issue] = { s: p.story, d: p.done || !!(a && a.d), at: p.at }; else if (p.done) a.d = true; }
      for (const m of j.marks || []) { const k = `${m.kind}/${m.issue}/${m.story}`; if (newer(S.marks[k], m.at)) S.marks[k] = { h: m.here, at: m.at }; }
      if (me && j.name && j.name !== me.name) { me.name = j.name; put('sb.session', me); } save(); tell();
    }).catch((e) => { if (!(e instanceof TypeError)) console.warn('sync:', e.message); }).finally(() => { busy = null; });   // a TypeError is a phone without a network: it goes with the next one
    return busy;
  };
  document.addEventListener('visibilitychange', () => { if (!me) return; if (document.hidden) { if ([...Object.values(S.places), ...Object.values(S.marks)].some((x) => x.x)) sync(true); } else sync(); });
  addEventListener('online', () => sync());

  /** A reader comes in: what they did here as a guest goes with them. */
  const settle = (j) => { enterWith(j); Object.values(S.places).forEach((p) => { p.x = 1; }); Object.values(S.marks).forEach((m) => { m.x = 1; }); save(); tell(); return sync(); };
  const password = (email, secret) => call('/auth/v1/token?grant_type=password', { email, password: secret }).then(settle);
  const account = (body, token) => call('/functions/v1/account', body, token);
  const clear = () => { forget(); S = { places: {}, marks: {} }; save(); tell(); };

  // ---- Google ----
  // Google opens its window only for addresses it knows. Until this one is on its list, the reader goes through the
  // newsletter's older address, which is, and comes back with a pass that works once (site/enter.js).
  const HOME = 'https://hashavua-babina.vercel.app', DOOR = 'https://weekly-ai-newsletter-cto-mata.vercel.app/enter/', FIRE = { apiKey: 'AIzaSyAUAeVXNqIM78djy6aJtMpWmOL-jznJ3Nc', authDomain: 'radar-ai-a231a.firebaseapp.com', projectId: 'radar-ai-a231a', appId: '1:283907907029:web:7f9221f81cc0486c1ab15c' };
  let known = null, loading = null;
  const google = {
    HOME,
    /** Asked when the sheet opens, so that the tap itself can open Google's window at once. */
    prepare() { known ||= fetch(`https://identitytoolkit.googleapis.com/v1/projects?key=${FIRE.apiKey}`).then((r) => r.json()).then((j) => (j.authorizedDomains || []).includes(location.hostname)).catch(() => false).then((ok) => { google.here = ok; if (ok) google.load(); return ok; }); return known; },
    load() { loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = document.querySelector('script[src*="/me.js"]').dataset.google; s.onload = () => { window.GoogleDoor.ready(FIRE); ok(window.GoogleDoor); }; s.onerror = () => { loading = null; no(new Error('google')); }; document.head.append(s); }); return loading; },
    here: false,
    async start() {
      if (google.here) return ticket(await (await google.load()).open());
      const state = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''); try { sessionStorage.setItem('sb.door', state); } catch { /* without it the way back is refused */ }
      location.href = `${DOOR}#${state}`; return new Promise(() => {});
    },
    /** Google's word about who this is, for a pass of ours that works once. */
    once: (token) => account({ do: 'google', token }).then((j) => j.hash),
  };
  const ticket = (token) => google.once(token).then((hash) => call('/auth/v1/verify', { type: 'magiclink', token_hash: hash })).then(settle);
  /** The way back from the older address: "#enter=<pass>.<state>", which counts only in the tab that left. */
  const back = () => {
    const m = /^#enter=([A-Za-z0-9_-]{16,200})\.([0-9a-f]{24})$/.exec(location.hash); if (!m) return null;
    let state = null; try { state = sessionStorage.getItem('sb.door'); sessionStorage.removeItem('sb.door'); } catch { /* as above */ }
    history.replaceState(null, '', `${location.pathname}#me`); if (state !== m[2]) return Promise.reject(new Error('session'));
    return call('/auth/v1/verify', { type: 'magiclink', token_hash: m[1] }).then(settle);
  };

  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const M = {
    place: (issue) => { const p = S.places[issue]; return p ? { story: p.s, done: !!p.d } : null; },
    at(issue, story, done) { const p = S.places[issue]; if (p && p.s === story && (!done || p.d)) return; S.places[issue] = { s: story, d: !!done || !!(p && p.d), at: now(), x: 1 }; changed(); },
    has: (kind, issue, story) => { const m = S.marks[`${kind}/${issue}/${story}`]; return !!m && m.h; },
    mark(kind, issue, story, on = true) { const k = `${kind}/${issue}/${story}`, m = S.marks[k]; if ((m ? m.h : false) === on) return; S.marks[k] = { h: on, at: now(), x: 1 }; changed(); },
    list: (kind) => Object.entries(S.marks).filter(([k, m]) => m.h && k.startsWith(kind + '/')).sort((a, b) => (a[1].at < b[1].at ? 1 : -1)).map(([k]) => k.slice(kind.length + 1)),
    get who() { return me ? { name: me.name, email: me.email } : null; },
    on: (f) => { listeners.push(f); return f; }, sync, google, back,
    enter: password,
    join: (name, email, secret) => account({ do: 'join', name, email, password: secret }).then(() => password(email, secret)),
    /** Out: what was read stays with the account, and this device starts clean. */
    out: async () => { await Promise.race([sync(), wait(2500)]); const t = me && me.access; clear(); if (t) call('/auth/v1/logout?scope=local', {}, t).catch(() => {}); },
    leave: async () => { await account({ do: 'leave' }, await pass()); clear(); },
    /** What the sources brought since a day: numbers and the last headlines, as they are. */
    pulse: (since) => call('/rest/v1/rpc/pulse', { since }),
  };
  M.ready = me ? Promise.race([sync(), wait(1400)]) : Promise.resolve();

  // The pages open without a network too, and the next visit starts at once (site/sw.js)
  if ('serviceWorker' in navigator && location.origin === HOME) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  return M;
})();
