// The new home wall (?ui=new): what the words over the window (scene.js) say and where. window.makeWallV8(React) →
// { Stage, Home, … }; wall.js keeps everything else (the feed, the remote, the schedules, the moments' timing) and hands
// over ready values. The office is on the reading side (right in Hebrew), the world on the far one:
//
//   the lead story's picture   the emblem      the clock, the date
//   the story                  over Israel     what is on now, then the next events
//   more, a page at a time     the next launch the people whose days are near
//
// Everything is on the lobby's grid of nine TVs (v8.css).
window.makeWallV8 = (React) => {
  const h = React.createElement, { useState, useEffect, useRef } = React;
  const EN = () => window.wallLang === 'en', tr = (he, en) => (EN() ? en : he);
  const cx = (...a) => a.filter(Boolean).join(' ');
  const p2 = (n) => String(n).padStart(2, '0');

  const M = window.makeWallV8Moments(React, { tr, EN });
  /** A summary cut to about `n` letters, at a sentence's end when one falls near it, else at a word. */
  const short = (s, n) => {
    s = String(s || '').trim(); if (s.length <= n) return s;
    const cut = s.slice(0, n + 1), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
    return end > n * .5 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:–-]$/, '') + '…';
  };

  /** What turns over in a pane: the old one goes while the new one comes, so the pane is never empty. */
  const Swap = ({ k, style, children }) => {
    const r = useRef({ k, el: children, was: null });
    if (r.current.k !== k) r.current = { k, el: children, was: { k: r.current.k, el: r.current.el } }; else r.current.el = children;
    const { was } = r.current;
    return h('div', { style: { position: 'relative' } }, was ? h('div', { key: was.k, 'aria-hidden': true, className: 'v8-gone', style } , was.el) : null, h('div', { key: k, className: 'v8-come', style }, children));
  };

  // ---- the window: one for the wall's whole life, moved by whatever is on ---------------------------------------
  const Window = React.memo(({ view, lat, lon, shade, emblem, fx, sway, sats, quality, paused }) => {
    const ref = useRef(null);
    // every quarter of an hour, eight minutes past it: a day and a night go by over the Earth in 40 seconds
    useEffect(() => { if (!fx || paused || view !== 'home') return; const id = setInterval(() => { const s = Math.floor((window.wallNow ? window.wallNow() : Date.now()) / 1000) % 900; if (s >= 480 && s < 482 && ref.current && ref.current.timelapse) ref.current.timelapse(40); }, 1000); return () => clearInterval(id); }, [fx, paused, view]);
    return h('space-window', { ref, view, lat, lon, shade, emblem, fx: fx ? 'on' : 'off', sway: sway ? 'on' : 'off', sats, quality, paused: paused ? '' : null, 'fly-ms': fx ? 4600 : 0, 'fade-ms': fx ? 1500 : 0,
      style: { position: 'absolute', inset: 0, background: '#02050c' } }); });

  // ---- the office -----------------------------------------------------------------------------------------------------
  const Clock = ({ time, utc, date, headline }) => h('div', { className: 'v8-pane v8-o v8-1' },
    h('div', { 'data-w': 'clock' },
      h('div', { className: 'v8-clock' }, h('span', { className: 'num' }, time)),
      h('div', { className: 'v8-date' }, date),
      h('div', { className: 'v8-utc soft' }, tr('שעון עולמי ', 'UTC '), h('span', { className: 'num' }, utc))),
    headline ? h('div', { 'data-w': 'headline', className: 'v8-headline heavy cut', style: { WebkitLineClamp: 2 } }, headline) : null);

  /** Now (or next) large, then the coming ones a line each. `rows`: { name, place, day, dow, mon, time, tag: now|next|over|'', until, today, tomorrow, occ, kind }. */
  const Events = ({ rows, free }) => {
    if (!rows.length) return h('div', { className: 'v8-pane v8-o v8-2', 'data-w': 'events', style: { justifyContent: 'center' } }, h('div', { className: 'soft', style: { fontSize: 28 } }, tr('אין אירועים קרובים ביומן', 'Nothing on the calendar')));
    let k = rows.findIndex((r) => r.tag === 'now'); if (k < 0) k = rows.findIndex((r) => r.tag !== 'over'); if (k < 0) k = 0;
    const lead = rows[k], rest = rows.filter((r, i) => i !== k).slice(0, free ? 7 : 4);
    const day = (r) => (r.today ? tr('היום', 'Today') : r.tomorrow ? tr('מחר', 'Tomorrow') : r.dow + ' ' + r.dm);
    const when = lead.tag === 'now' ? [tr('עכשיו', 'Now'), lead.until ? tr('עד ', 'until ') + lead.until : ''] : lead.tag === 'over' ? [tr('הסתיים', 'Ended')] : [day(lead), lead.occ ? '' : lead.time];
    return h('div', { className: 'v8-pane v8-o v8-2', 'data-w': 'events', style: { height: free ? 720 : 360, paddingTop: 18, gap: 20 } },
      h(Swap, { k: lead.name + lead.tag }, h('div', { className: 'v8-next' },
        h('div', { className: 'when' }, when.filter(Boolean).join(', ')),
        h('div', { className: 'name heavy cut', style: { WebkitLineClamp: 2 } }, lead.name),
        lead.place ? h('div', { className: 'soft one' }, lead.place) : null)),
      rest.length ? h('div', { className: 'v8-rows' }, rest.map((r, i) => { const c = r.tag === 'over' ? 'past' : '';
        return h(React.Fragment, { key: i }, h('span', { className: cx('soft one', c) }, day(r)), h('span', { className: cx('num', c) }, r.occ ? '' : r.time), h('span', { className: cx('one', c) }, r.name)); })) : null);
  };

  /** One person at a time, large; the others' names and days under it. */
  const People = ({ list, idx }) => {
    if (!list.length) return null;
    const p = list[idx % list.length], rest = list.filter((x) => x !== p).slice(0, 2);
    return h('div', { className: 'v8-pane v8-o v8-3', 'data-w': 'people', style: { paddingTop: 26, gap: 22 } },
      h(Swap, { k: String(idx % list.length), style: { display: 'flex', alignItems: 'center', gap: 26, minHeight: 184 } },
        h('img', { className: 'v8-face', src: window.wallAvatar(360, p.photo, p.name), alt: '', style: { width: 176, height: 176 } }),
        h('div', { style: { minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 } },
          h('div', { className: 'v8-label' }, p.type),
          h('div', { className: 'heavy cut', style: { fontSize: 46, WebkitLineClamp: 2 } }, p.name),
          h('div', { className: 'soft cut', style: { WebkitLineClamp: 2, fontSize: 24 } }, M.say(p.line)))),
      rest.length ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 25 } }, rest.map((x) => h('div', { key: x.name + x.date, className: 'one' }, x.name, h('span', { className: 'soft' }, '  ' + x.type + ' '), h('span', { className: 'soft num' }, x.date)))) : null);
  };

  // ---- the world ------------------------------------------------------------------------------------------------------
  /** The lead story's picture; the one before it stays under the new one while it comes up. */
  const Shot = ({ url, secs, fx, hold }) => {
    const [pair, setPair] = useState([null, url]);
    useEffect(() => { if (url !== pair[1]) setPair([pair[1], url]); }, [url]);
    const [was, is] = pair, near = (d) => (fx ? { animation: `v8Near ${d}s linear both` } : {});
    return h('div', { className: 'v8-shot', 'aria-hidden': true }, was && was !== is ? h('div', { key: was, style: { backgroundImage: `url("${was}")`, transform: 'scale(1.06)' } }) : null,
      is && !hold ? h('div', { key: is, className: 'v8-fade' }, h('div', { style: Object.assign({ position: 'absolute', inset: 0, backgroundImage: `url("${is}")`, backgroundSize: 'cover', backgroundPosition: 'center' }, near(secs + 3)) })) : null);
  };
  const Story = ({ n, k, qr, low }) => h('div', { className: 'v8-pane v8-w v8-2', style: { paddingTop: low ? 66 : 14 } },
    h(Swap, { k, style: { display: 'flex', flexDirection: 'column', gap: 10 } },
      h('div', { className: 'one soft', style: { fontSize: 24 } }, h('b', { style: { fontWeight: 700, color: 'var(--ink)' } }, h('bdi', null, n.il ? tr('ישראל, ', 'Israel, ') + n.cat : n.cat)), '\u2003', h('bdi', null, n.src), '\u2002', h('bdi', null, n.date)),
      h('h2', { className: 'heavy cut', style: { fontSize: (n.title.length > 74 ? 41 : 47) - (EN() ? 3 : 0), WebkitLineClamp: 3 } }, n.title),
      low ? null : h('div', { style: { display: 'flex', gap: 24, alignItems: 'flex-start', marginTop: 2 } },
        h('p', { className: 'soft cut', style: { flex: 1, minWidth: 0, fontSize: 24, lineHeight: 1.36, WebkitLineClamp: 4, textWrap: 'pretty' } }, short(n.dek, qr ? 170 : 210)),
        qr ? h('img', { className: 'qr', src: qr, alt: '', width: 112, height: 112 }) : null)));

  /** The world's lists, a page at a time: more of the newsletter, the community's events and calls, the launches after the next. */
  const Pages = ({ pages, k }) => {
    if (!pages.length) return null;
    const p = pages[k % pages.length];
    return h('div', { className: 'v8-pane v8-w v8-3', 'data-w': p.w, style: { paddingTop: 26 } },
      h(Swap, { k: p.key, style: { display: 'flex', flexDirection: 'column', gap: 14 } },
        h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 } }, h('div', { className: 'v8-label' }, p.title)),
        h('div', { style: { display: 'flex', gap: 24, alignItems: 'flex-end' } },
          h('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 13 } }, p.rows.map((r, i) => h('div', { key: i, className: 'cut', style: { WebkitLineClamp: r.lines || 2, fontSize: 27, lineHeight: 1.22, fontWeight: 600, textWrap: 'pretty' } }, r.lead ? h('span', { className: 'lead soft', style: { fontWeight: 500 } }, M.own(r.lead), '\u2002') : null, h('bdi', null, M.say(r.text)), r.tail ? h('span', { className: 'soft', style: { fontWeight: 500 } }, '\u2002', M.own(M.say(r.tail))) : null))),
          p.qr ? h('div', { style: { flex: 'none', display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center', fontSize: 21, lineHeight: 1.15 } }, h('span', { className: 'soft', style: { textAlign: 'center' } }, p.qrText), h('img', { className: 'qr', src: p.qr, alt: '', width: 112, height: 112 })) : null)));
  };

  // ---- the middle -----------------------------------------------------------------------------------------------------
  const Name = () => h('div', { 'data-w': 'title', className: 'heavy', style: { fontSize: EN() ? 56 : 82, lineHeight: 1, letterSpacing: EN() ? '.005em' : 0 } }, tr('מנהלת החלל', 'Space Program Office'));
  const Launch = ({ l }) => (!l ? null : h('div', { 'data-w': 'launch', className: 'v8-fade', key: l.at + l.mission, style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 'auto', marginBottom: 34, maxWidth: '100%' } },
    h('div', { className: 'one', style: { fontSize: 28, maxWidth: '100%' } }, h('span', { className: 'lamp', style: { fontWeight: 700 } }, l.gone ? l.status : tr('השיגור הבא', 'Next launch')), '\u2002', h('bdi', { style: { fontWeight: 700 } }, l.mission)),
    h('div', { className: 'v8-count' }, l.segs.map((s, i) => h('div', { key: i }, h('b', null, s.v), h('span', null, s.u || '\u00a0')))),
    h('div', { className: 'soft one', style: { maxWidth: '100%' } }, h('bdi', null, M.say(l.vehicle)), '\u2002', h('bdi', null, l.site))));

  /** The home wall's words. `v`: the values from wall.js; `out`: a moment is on, the words step back. */
  const Home = ({ v, out }) => h('div', { className: cx('v8', v.urgent && 'v8-urgent'), style: { opacity: out ? 0 : 1, transition: v.fx ? `opacity ${out ? 700 : 1500}ms ease ${out ? 0 : 500}ms` : 'none' } },
    v.shot ? h('div', { 'data-w': 'featured', style: { position: 'absolute', top: 0, insetInlineEnd: 0, width: 640, height: 360 } }) : null,
    v.shot ? h(Shot, { url: v.shot, secs: v.shotSecs, fx: v.fx, hold: v.streaming }) : null,
    h(Clock, v.clock),
    v.events ? h(Events, v.events) : null,
    v.people ? h(People, v.people) : null,
    v.story ? h(Story, v.story) : null,
    v.pages ? h(Pages, v.pages) : null,
    h('div', { className: 'v8-pane v8-c v8-3', 'data-w': 'launches', style: { paddingTop: 18 } }, v.guest ? null : h(Name), v.guest || v.center || (v.launch ? h(Launch, { l: v.launch }) : null), v.note ? h('div', { style: { marginTop: 'auto', marginBottom: 60, fontSize: 30, maxWidth: 560 }, className: 'soft' }, v.note) : null),
    v.stale ? h('div', { 'data-w': 'updated', className: 'lamp', style: { position: 'absolute', bottom: 14, insetInlineEnd: 58, fontSize: 21, lineHeight: 1 } }, v.stale) : null);

  /** Today's holiday or day of space, under the emblem in place of the next launch (which is then in the world's lists). */
  const Occasion = ({ o, Glyph, eve }) => h('div', { 'data-w': 'occasion', className: 'v8-fade', style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, marginTop: 14 } },
    h(Glyph, { k: o.key, c: o.color, s: 112, w: 4.5 }), h('div', { className: 'heavy', style: { fontSize: String(o.greet).length > 22 ? 46 : 62 } }, o.kind === 'remember' ? o.title : o.greet), eve || !String(o.greet).includes(o.title) ? h('div', { className: 'soft', style: { fontSize: 28 } }, o.kind === 'remember' ? o.greet : eve + o.title) : null);

  /** A delegation is here: its welcome and the two flags on their poles, with the office's name between them. */
  const Guest = React.memo(({ code, fx, lang }) => {
    const G = Guest.G, C = window.wallGuests.COUNTRIES[code], pole = (c, side, dir) => h('div', { style: { position: 'absolute', bottom: -2, [side]: 34 } }, h(G.FlagPole, { code: c, H: 112, pole: 214, fx, dir }));
    return h('div', { className: 'v8-fade', 'data-w': 'guest', style: { position: 'absolute', inset: 0 } },
      h('div', { style: { position: 'absolute', top: 14, left: 24, right: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 26 } },
        code === 'in' ? h('div', { style: { flex: 'none', marginTop: 6 } }, h(G.Hindi, { k: 'namaste', s: 62, fill: 'foil' })) : null,
        h('div', { style: { textAlign: 'start', whiteSpace: 'nowrap' } }, h('div', { className: 'heavy', style: { fontSize: 56, lineHeight: 1 } }, tr('ברוכים הבאים', 'Welcome')), h('div', { style: { fontSize: 26, fontWeight: 600, color: '#eed8a6', marginTop: 4 } }, tr(C.toHe, 'to the delegation from ' + C.en)))),
      pole('il', 'left', 1), pole(code, 'right', -1),
      h('div', { 'data-w': 'title', className: 'heavy', style: { position: 'absolute', left: 200, right: 200, bottom: 62, fontSize: lang === 'en' ? 43 : 58, lineHeight: 1.02 } }, tr('מנהלת החלל', 'Space Program Office')));
  });

  const DAY = 864e5;
  const dmOf = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric' });
  const dm = (ms) => { const o = {}; dmOf.formatToParts(new Date(ms)).forEach((x) => (o[x.type] = x.value)); return Number(o.day) + '.' + Number(o.month); };

  /** The wall as it is this second. `W`: the Wall (wall.js), `K`: its settings and formatters. */
  const render = (W, K) => {
    const { CFG, now, hm, utc, date, qr, rest, resting } = K, D = W.D, ov = W.state.ov, fx = CFG.ambientFx, t = performance.now() - (W._up8 || (W._up8 = performance.now()));   // (not the wall clock, which can be set back)
    const hidden = (k) => CFG.hide.includes(k), up = !!ov && !ov.out && !ov.leaving, V = M.viewFor(ov) || M.viewFor(null), covers = !!ov && !M.viewFor(ov);
    const today = W.ilParts(now).iso, tomorrow = W.ilParts(now + DAY).iso, at = (sec, n) => (n ? Math.floor(t / (sec * 1000)) % n : 0);
    const v = { fx, clock: { time: hm(now), utc: utc(now), date: date(now), headline: (EN() && CFG.headlineEn) || CFG.headline } };
    if (!D) { const no = W.state.feedErr === 401 || W.state.feedErr === 403; v.note = no ? tr('הצג לא קיבל גישה לנתונים: בדקו את מפתח התצוגה (key) בכתובת', 'The wall has no access to its data: check the display key (key) in the address') : tr('מתחבר לנתונים…', 'Connecting…'); }
    else {
      const people = hidden('people') ? [] : D.people;
      if (people.length) v.people = { list: people, idx: at(9, people.length) };
      if (!hidden('events')) {
        let tagged = false;
        v.events = { free: !people.length, rows: D.directorate.filter((d) => { const g = d.gone || d.end; return !g || Date.parse(g) > now; }).map((d) => {
          const s = Date.parse(d.start), e = Date.parse(d.end), over = !!d.end && e <= now, on = !over && !!d.start && s <= now, iso = s ? W.ilParts(on && d.occ ? now : s).iso : '';
          return { name: d.name, place: d.occ ? '' : d.place, dow: d.dow, dm: s ? dm(s) : d.day, time: d.time, occ: !!d.occ, today: iso === today, tomorrow: iso === tomorrow, until: on && e && !d.occ ? hm(e) : '',
            tag: over ? 'over' : on ? 'now' : tagged ? '' : ((tagged = true), 'next') }; }) };
      }
      const L = hidden('launches') ? [] : W.launchVals(D.launches, now), li = Math.max(0, L.findIndex((l) => Date.parse(l.at) > now)), l = L[li];
      if (l) {
        const left = Date.parse(l.at) - now, days = Math.floor(left / DAY), U = [tr('ימים', 'days'), tr('שעות', 'hours'), tr('דקות', 'minutes'), tr('שניות', 'seconds')], x = [days, Math.floor(left / 3600e3) % 24, Math.floor(left / 60e3) % 60, Math.floor(left / 1e3) % 60];
        if (days === 1) U[0] = tr('יום', 'day');
        v.launch = { at: l.at, mission: l.mission, vehicle: l.vehicle, site: l.site + (left > 0 && l.code !== 'Go' ? ', ' + l.status : ''), gone: left <= 0, status: l.status,
          segs: left > 0 ? x.map((n, i) => ({ v: i ? p2(n) : String(n), u: U[i] })).slice(days ? 0 : 1) : l.segs };
      }
      if (!hidden('news')) {
        const F = D.featured.length ? D.featured : D.news.length ? [0] : [], fi = at(CFG.featureSeconds, F.length), n = D.news[F[fi]], pages = [];
        if (n) {
          v.streaming = !!K.stream; v.shot = n.image || D.catImage[n.cat] || Object.values(D.catImage)[0] || ''; v.shotSecs = CFG.featureSeconds;
          v.story = { n, k: F[fi] + n.title, qr: CFG.showQr && n.url ? qr(n.url) : '', low: v.streaming };
          // the stories that never lead come here; an issue with too few of them lists every story but the one up now
          const quiet = D.news.filter((x, i) => !F.includes(i)), more = quiet.length > 2 ? quiet : D.news.filter((x) => x !== n && x.title !== n.title); for (let i = 0; i < Math.min(9, more.length); i += 3) pages.push({ key: 'n' + i, w: 'news-list', title: tr('עוד השבוע בחלל', 'More this week in space'), rows: more.slice(i, i + 3).map((x) => ({ text: x.title })) });
        }
        const other = [];
        if (!hidden('ticker')) for (let i = 0; i < D.ticker.length; i += 3) other.push({ key: 't' + i, w: 'ticker', title: tr('אירועים והזדמנויות', 'Events and opportunities'), rows: D.ticker.slice(i, i + 3).map((e) => ({ lead: e.date, text: e.name })) });
        const later = L.filter((x, i) => i !== li && Date.parse(x.at) > now).slice(0, 3);
        if (later.length) other.splice(1, 0, { key: 'l', w: 'launches-next', title: tr('שיגורים בהמשך', 'Launches after that'), rows: later.map((x) => ({ lead: dm(Date.parse(x.at)) + ' ' + hm(Date.parse(x.at)), text: x.mission, tail: x.vehicle })) });
        if (CFG.showQr && D.issue.url && n) other.push({ key: 'q', w: 'issue', title: tr('הגיליון המלא', 'The full issue'), rows: [{ text: tr('ניוזלטר החלל השבועי של רקיע', 'Rakia’s weekly space newsletter') }, { text: '', lead: D.issue.range }], qr: qr(D.issue.url), qrText: '' });
        const mix = []; for (let i = 0; i < Math.max(pages.length, other.length); i++) { if (pages.length) mix.push(pages[i % pages.length]); if (other[i]) mix.push(other[i]); }
        v.pages = { pages: mix, k: at(14, mix.length) };
      } else if (!hidden('ticker') && D.ticker.length) v.pages = { pages: [{ key: 't', w: 'ticker', title: tr('אירועים והזדמנויות', 'Events and opportunities'), rows: D.ticker.slice(0, 3).map((e) => ({ lead: e.date, text: e.name })) }], k: 0 };
      // a day with its own mark: Yizkor's candle, a delegation's flags, a holiday
      const O = W._O || (W._O = window.makeWallOverlays(React)), guest = W.guestOn(), occ = !guest && !W.memorialOn() && W.occasionToday();
      if (guest) { Guest.G = W.G(); v.guest = h(Guest, { code: guest, fx, lang: CFG.lang }); }
      else if (W.memorialOn()) v.center = h('div', { style: { marginTop: 40 } }, W.memorialCard());
      else if (occ) v.center = h(Occasion, { o: occ, Glyph: O.Glyph, eve: occ.kind !== 'remember' && occ.first > today ? tr('ערב ', 'Eve of ') : '' });
      const ago = W.updatedAgo(D); if (ago.stale) v.stale = ago.text;
    }
    v.urgent = !!(W.state.live && W.state.live.urgent);
    const wake = !!ov && !!ov.leaving;   // a welcome or Yizkor on its way out: the words come back under it
    return h('div', { style: { width: '100vw', height: '100vh', background: '#02050c', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', fontFamily: "'Orbit','Heebo',system-ui,sans-serif", color: '#f3f7ff' } },
      h('div', { 'data-w': 'stage', dir: EN() ? 'ltr' : 'rtl', lang: CFG.lang, style: { width: 1920, height: 1080, flex: 'none', position: 'relative', overflow: 'hidden', background: '#02050c', transform: `scale(${W.state.scale})`, transformOrigin: 'center center', WebkitFontSmoothing: 'antialiased' } },
        h('div', { key: 'win', 'data-w': 'emblem', style: { position: 'absolute', inset: 0 } }, h(Window, { view: V.view, lat: V.lat, lon: V.lon, shade: V.shade, emblem: V.emblem, fx, sway: CFG.cameraSway, sats: CFG.traffic ? CFG.maxSats : 0, quality: CFG.quality, paused: rest && (covers || resting) })),
        h('div', { key: 'home', style: { display: rest && !wake ? 'none' : 'contents' } }, h(Home, { v, out: up }), W.decorLayer(), D && W.festiveOn() && !W.guestOn() ? W.festiveStage([]) : null),
        h(React.Fragment, { key: 'sv' }, W.streamLayer()), h(React.Fragment, { key: 'ov' }, W.overlay()), W.liveLayers()));
  };

  return { render, pieces: M.pieces };
};
