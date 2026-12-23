// The wall's content in English, finished in the browser.
// In English mode the server translates what changes (lib/translate.ts) and the wall's own labels are in wall.js. When
// the server can't translate (its API key is rejected, or it has no key), the feed's text arrives in Hebrew; this layer
// puts it into English here, so the English wall never shows Hebrew:
//   1. fixed vocabulary and the feed's own sentence patterns (weekdays, months, event kinds, people's lines, ranks);
//   2. a dictionary shipped with the site (app/data/en.json): the current newsletter issue, places, occasions;
//   3. for anything else (a new event, a person's name), Google Translate's public endpoint, asked once per text and
//      kept in this browser (localStorage). The same service is the server's own fallback; only text the wall already
//      shows in public is sent. If it can't be reached, that text stays in Hebrew and is tried again later.
// No React here. window.wallEnglish = { feed(data), live(L), onChange }.
(() => {
  const HE = /[\u0590-\u05FF]/;
  const has = (s) => typeof s === 'string' && HE.test(s);
  // one spelling for the Hebrew quote marks, so "רס"ן" / "רס״ן" and "ג'" / "ג׳" find the same entry
  const norm = (s) => String(s).replace(/["”“]/g, '״').replace(/['’`]/g, '׳').replace(/\s+/g, ' ').trim();

  const DOW = { 'א׳': 'Sun', 'ב׳': 'Mon', 'ג׳': 'Tue', 'ד׳': 'Wed', 'ה׳': 'Thu', 'ו׳': 'Fri', 'ש׳': 'Sat' };
  const DOW_LONG = { 'א׳': 'Sunday', 'ב׳': 'Monday', 'ג׳': 'Tuesday', 'ד׳': 'Wednesday', 'ה׳': 'Thursday', 'ו׳': 'Friday', 'ש׳': 'Saturday' };
  const WORDS = Object.assign({
    'ינו׳': 'Jan', 'פבר׳': 'Feb', 'מרץ': 'Mar', 'אפר׳': 'Apr', 'מאי': 'May', 'יוני': 'Jun', 'יולי': 'Jul', 'אוג׳': 'Aug', 'ספט׳': 'Sep', 'אוק׳': 'Oct', 'נוב׳': 'Nov', 'דצמ׳': 'Dec',
    'אירוע': 'Event', 'הזדמנות': 'Opportunity', 'הזמנה': 'Invitation', 'קול קורא': 'Call',
    'יום הולדת': 'Birthday', 'מזל טוב': 'Congratulations', 'עלייה בדרגה': 'Promotion', 'שחרור': 'Farewell', 'ברוכים הבאים': 'Welcome', 'משתתפים בצער': 'Condolences',
    'היום': 'today', 'מחר': 'tomorrow', 'אתמול': 'yesterday', 'חדש': 'New',
    'אושר': 'Go', 'ממתין': 'TBD', 'בהמתנה': 'On hold', 'שוגר': 'Launched',
  }, DOW);
  // A military rank before a name (the server's instructions to the model use the same abbreviations).
  const RANKS = { 'טוראי': 'Pvt.', 'רב״ט': 'Cpl.', 'סמל': 'Sgt.', 'סמ״ר': 'SSgt.', 'רס״ל': 'SFC', 'רס״ר': 'MSgt.', 'רס״מ': 'SgtMaj.', 'רס״ב': 'CWO', 'סג״ם': '2nd Lt.', 'סגן': 'Lt.', 'סרן': 'Capt.',
    'רס״ן': 'Maj.', 'סא״ל': 'Lt. Col.', 'אל״ם': 'Col.', 'תא״ל': 'Brig. Gen.', 'אלוף': 'Maj. Gen.', 'ד״ר': 'Dr.', 'פרופ׳': 'Prof.' };

  // ---- the shipped dictionary and this browser's own ------------------------------------------------------
  let DICT = {};
  const KEY = 'wall-en-v1', MAX = 1500;
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { store = {}; }
  const save = () => { try { const ks = Object.keys(store); for (const k of ks.slice(0, Math.max(0, ks.length - MAX))) delete store[k]; localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  // ---- what only a translator can do: asked in the background ---------------------------------------------
  const queue = new Map();                         // key → { text, name, tries, next }
  let running = 0, blockedUntil = 0, timer = 0, changeT = 0;
  const api = { has, onChange: null };
  const changed = () => { clearTimeout(changeT); changeT = setTimeout(() => { if (api.onChange) try { api.onChange(); } catch (e) { console.warn(e); } }, 400); };
  const want = (text, name) => { const k = (name ? 'n:' : 't:') + text; if (!queue.has(k) && text.length <= 600) queue.set(k, { text, name: !!name, tries: 0, next: 0 }); kick(); };
  async function ask(q) {
    const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=iw&tl=en&dt=t&q=' + encodeURIComponent(q), { signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    return (Array.isArray(j && j[0]) ? j[0] : []).map((x) => (Array.isArray(x) ? x[0] || '' : '')).join('').trim();
  }
  async function run(k, it) {
    running++;
    try {
      let en = '';
      if (it.name) {
        // a name by itself is often read as a word (טל: "dew"); said in a sentence it comes back as a name
        const m = /^my name is\s+(.+?)[.!]?$/i.exec(await ask('שמי ' + it.text));
        en = m ? m[1].trim() : '';
      }
      if (!en) en = await ask(it.text);
      if (en && !has(en)) { store[k] = en; queue.delete(k); save(); changed(); }
      else { it.tries++; it.next = Date.now() + 10 * 60e3; }
    } catch (e) {
      // out of reach (no network, blocked): everything waits, longer each time
      it.tries++; it.next = Date.now() + Math.min(10 * 60e3, 30e3 * 2 ** (it.tries - 1));
      blockedUntil = Date.now() + Math.min(5 * 60e3, 15e3 * 2 ** (it.tries - 1));
    } finally { running--; kick(); }
  }
  function kick() {
    clearTimeout(timer);
    const now = Date.now();
    if (now < blockedUntil) { timer = setTimeout(kick, blockedUntil - now + 50); return; }
    let soonest = 0;
    for (const [k, it] of queue) {
      if (it.tries >= 6) continue;
      if (it.next > now) { soonest = soonest ? Math.min(soonest, it.next) : it.next; continue; }
      if (running >= 3) return;
      it.next = now + 60e3;                         // in flight
      run(k, it);
    }
    if (soonest) timer = setTimeout(kick, Math.max(1000, soonest - Date.now()));
  }

  // ---- text → English (or null when nothing here knows it) ------------------------------------------------
  const known = (s) => { const k = norm(s); return WORDS[k] || DICT[k] || store['t:' + k] || null; };
  /** "ב-14.10" / "ביום ג׳" / "היום": when, as the feed words it (lib/feed.ts whenWord). */
  function when(w) {
    const k = norm(w), d = /^ביום (.׳)$/.exec(k), on = /^ב-(\d{1,2}\.\d{1,2})$/.exec(k);
    return WORDS[k] || (d && DOW_LONG[d[1]] ? 'on ' + DOW_LONG[d[1]] : on ? 'on ' + on[1] : null);
  }
  /** The first part of a person's line (lib/feed.ts LIFE), by its pattern. */
  function lifeLine(s) {
    const k = norm(s);
    let m;
    if ((m = /^(?:חוגג\/ת|חוגגת|חוגג|חוגגים) (.+)$/.exec(k)) && when(m[1])) return 'Celebrating ' + when(m[1]);
    if ((m = /^(?:חגג\/ה|חגגה|חגג|חגגו) (.+)$/.exec(k)) && when(m[1])) return 'Celebrated ' + when(m[1]);
    if (k === 'לרגל הנישואין') return 'On their wedding';
    if (/^להולדת (?:התינוק\/ת|התינוק|התינוקת|הבן|הבת)$/.test(k)) return k.endsWith('הבן') ? 'On the birth of their son' : k.endsWith('הבת') ? 'On the birth of their daughter' : 'On the birth of their baby';
    if ((m = /^(?:עולה|הועלה\/תה|הועלה|הועלתה) לדרגת (.+)$/.exec(k))) return 'Promoted to ' + (RANKS[m[1]] || known(m[1]) || m[1]);
    if (/^משתחרר(?:\/ת|ת)? מהמנהלת$/.test(k)) return 'Completing service at the office';
    if (/^השתחרר(?:\/ה|ה)? מהמנהלת$/.test(k)) return 'Completed service at the office';
    if (/^מצטרף(?:\/ת)?$|^מצטרפת$/.test(k)) return 'Joining the team';
    if (/^הצטרף(?:\/ה)?$|^הצטרפה$/.test(k)) return 'Joined the team';
    if (k === 'כל המנהלת משתתפת בצערך') return 'The whole office shares in your sorrow';
    return null;
  }
  /** Any text: the whole of it when known, else part by part around " · " (an event and its place, a line and a unit). */
  function text(s, first) {
    if (!has(s)) return s;
    const whole = known(s) || (first && first(s));
    if (whole) return whole;
    const parts = String(s).split(' · ');
    if (parts.length === 1) { want(norm(s)); return s; }
    // what is known now shows now; each part still missing is asked for by itself (a unit's name serves everyone in it)
    return parts.map((p, i) => { if (!has(p)) return p; const en = known(p) || (i === 0 && first && first(p)); if (!en) want(norm(p)); return en || p; }).join(' · ');
  }
  /** A person's name: the rank by the table, the name itself by the translator (never the dictionary of words). */
  function name(s) {
    if (!has(s)) return s;
    const k = norm(s), sp = k.indexOf(' '), head = sp > 0 ? k.slice(0, sp) : '', rank = RANKS[head] || '';
    const rest = rank ? k.slice(sp + 1) : k;
    const en = !has(rest) ? rest : DICT['n:' + rest] || store['n:' + rest];
    if (en) return (rank ? rank + ' ' : '') + en;
    want(rest, true);
    return s;
  }
  const line = (s) => text(s, lifeLine);

  // ---- the feed and the live state ------------------------------------------------------------------------
  const map = (a, f) => (Array.isArray(a) ? a.map(f) : a);
  const rekey = (m) => { const out = Object.assign({}, m); for (const k in m || {}) { const en = has(k) ? known(k) : null; if (en && out[en] === undefined) out[en] = m[k]; } return out; };
  /** The wall's feed with every Hebrew text it knows in English (what it doesn't know yet stays, and is asked for). */
  api.feed = (d) => {
    if (!d || typeof d !== 'object') return d;
    const o = Object.assign({}, d);
    if (d.issue) o.issue = Object.assign({}, d.issue, { range: text(d.issue.range) });
    o.summary = map(d.summary, (s) => text(s));
    o.news = map(d.news, (n) => Object.assign({}, n, { cat: text(n.cat), title: text(n.title), dek: text(n.dek), src: text(n.src), date: text(n.date) }));
    o.catColor = rekey(d.catColor); o.catImage = rekey(d.catImage);
    o.ticker = map(d.ticker, (x) => Object.assign({}, x, { kind: text(x.kind), date: text(x.date), name: text(x.name) }));
    o.launches = map(d.launches, (l) => Object.assign({}, l, { mission: text(l.mission), vehicle: text(l.vehicle), site: l.siteEn || text(l.site), status: text(l.status) }));
    o.directorate = map(d.directorate, (e) => {
      const occ = e.occ;
      return Object.assign({}, e, { name: (occ && occ.en) || text(e.name), place: text(e.place), dow: text(e.dow), mon: text(e.mon), time: text(e.time) },
        occ ? { occ: Object.assign({}, occ, { greet: occ.greetEn || text(occ.greet) }) } : {});
    });
    o.occasions = map(d.occasions, (x) => Object.assign({}, x, { title: x.en || text(x.title), greet: x.greetEn || text(x.greet) }));
    o.people = map(d.people, (p) => Object.assign({}, p, { type: text(p.type), name: name(p.name), line: line(p.line) }));
    o.birthdays = map(d.birthdays, (b) => Object.assign({}, b, { name: name(b.name) }));
    return o;
  };
  /** The live state: the urgent banner and the words of the moment on the whole screen. */
  api.live = (L) => {
    if (!L || typeof L !== 'object') return L;
    const tk = L.takeover, o = Object.assign({}, L);
    if (has(L.urgent)) o.urgent = text(L.urgent);
    if (tk && typeof tk === 'object') {
      const t = Object.assign({}, tk);
      for (const k of ['title', 'place', 'caption']) if (has(tk[k])) t[k] = text(tk[k]);
      if (tk.person) t.person = Object.assign({}, tk.person, { type: text(tk.person.type), name: name(tk.person.name), line: line(tk.person.line) });
      if (Array.isArray(tk.people)) t.people = tk.people.map((b) => Object.assign({}, b, { name: name(b.name) }));
      o.takeover = t;
    }
    return o;
  };
  api.text = text; api.name = name;

  fetch('/space-wall/data/en.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).then((j) => {
    const next = {};
    for (const k in j || {}) if (typeof j[k] === 'string' && k[0] !== '_') next[k.startsWith('n:') ? 'n:' + norm(k.slice(2)) : norm(k)] = j[k];
    DICT = next; changed();
  }).catch(() => {});
  window.wallEnglish = api;
})();
