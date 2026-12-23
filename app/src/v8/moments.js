// The new wall's full-screen moments (?ui=new): most are the same window as the home wall with its camera moved (scene.js)
// and large words on the nine TVs' grid; the props are those of app/src/overlays.js, whose pieces they replace. Yizkor, the
// ribbon cutting, the 12:00 film, the remote agent's own screens, a picture and a broadcast stay as they were.
window.makeWallV8Moments = (React, { tr, EN }) => {
  const h = React.createElement, { useState, useEffect, useRef } = React;
  const p2 = (n) => String(n).padStart(2, '0');
  const fmtHM = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false });
  const now0 = () => (window.wallNow ? window.wallNow() : Date.now());
  const useNow = (ms) => { const [n, set] = useState(now0()); useEffect(() => { const id = setInterval(() => set(now0()), ms); return () => clearInterval(id); }, [ms]); return n; };
  /** Hours, dates and Latin names keep their own direction inside a Hebrew line; the server's ' · ' reads as a comma. */
  const own = (t) => h(/[\u0590-\u05FF]/.test(t) ? 'bdi' : 'span', { className: /[\u0590-\u05FF]/.test(t) ? '' : 'num' }, t);
  const say = (t) => String(t || '').replace(/\s+·\s+/g, ', ');
  const win = () => document.querySelector('space-window');
  const row = (n, style) => Object.assign({ position: 'absolute', left: 0, right: 0, top: (n - 1) * 360, height: 360, boxSizing: 'border-box', padding: '0 58px' }, style);
  const shell = (...kids) => h('div', { className: 'v8', style: { zIndex: 50 } }, ...kids);
  const rise = (d) => ({ animation: `v8In 1.2s cubic-bezier(.22,.8,.3,1) ${d}s both` });
  const shade = '0 2px 24px rgba(2,5,12,.8), 0 0 3px rgba(2,5,12,.6)';

  // ---- where the world launches from (for the camera and the mark on the ground) --------------------------------------
  const PADS = [[/canaveral|kennedy|florida|קנוורל|קנדי|פלורידה/i, 28.5, -80.6], [/vandenberg|california|ונדנברג|קליפורניה/i, 34.7, -120.6], [/starbase|boca|texas|סטארבייס|טקסס/i, 26, -97.2], [/wallops|virginia|וואלופס|וירג/i, 37.8, -75.5],
    [/kourou|guiana|קורו|גיאנה/i, 5.2, -52.8], [/mahia|zealand|מאהיה|ניו זילנד/i, -39.3, 177.9], [/baikonur|kazakh|בייקונור|קזחסטן/i, 46, 63.3], [/plesetsk|פלסצק/i, 62.9, 40.6], [/vostochny|ווסטוצ/i, 51.9, 128.3],
    [/jiuquan|ג׳יוצ|ג'יוצ|גיוצ/i, 41, 100.3], [/taiyuan|טאי/i, 38.8, 111.6], [/xichang|שיצ/i, 28.2, 102], [/wenchang|hainan|וונצ|ונצ|היינאן/i, 19.6, 110.9], [/haiyang|yellow sea|היי?אנג/i, 36.7, 121.2],
    [/sriharikota|satish|india|סרי|הודו/i, 13.7, 80.2], [/tanegashima|japan|טאנגשימה|יפן/i, 30.4, 131], [/naro|korea|נארו|קוריאה/i, 34.4, 127.5], [/palmachim|israel|פלמחים|ישראל/i, 31.9, 34.7], [/kodiak|alaska|קודיאק|אלסקה/i, 57.4, -152.3], [/and[oø]ya|norway|נורווגיה/i, 69.3, 16]];
  const padOf = (l) => { const s = [l.siteEn, l.site].join(' '), p = PADS.find((x) => x[0].test(s)); return p ? { lat: p[1], lon: p[2] } : null; };

  /** What the window shows under a moment: a view, how dark it is at the sides and foot, the emblem on or off; null when
   *  the moment covers it whole (then it rests). */
  const viewFor = (ov) => {
    if (!ov || ov.out) return { view: 'home', shade: 1, emblem: 1 };
    if (ov.kind === 'launch') { const p = padOf(ov.launch); return p ? { view: 'site', lat: p.lat, lon: p.lon, shade: .62, emblem: 0 } : { view: 'wide', shade: .8, emblem: 0 }; }
    if (ov.kind === 'celebrate') return { view: 'high', shade: .35, emblem: 0 };
    if (ov.kind === 'bdays') return { view: 'high', shade: .55, emblem: 0 };
    if (ov.kind === 'event' || ov.kind === 'occasion' && !(ov.occ && ov.occ.kind === 'guest')) return { view: 'wide', shade: .6, emblem: 0 };
    if (ov.kind === 'welcome') return ov.leaving ? { view: 'home', shade: 1, emblem: 1 } : { view: 'home', shade: .3, emblem: 1 };
    return null;
  };

  // ---- a launch: the camera over its pad, the time left on the lobby's bottom row ----------------------------------------
  const Pad = ({ at, live }) => {
    const [p, set] = useState(null);
    useEffect(() => { const id = setInterval(() => { const w = win(), q = w && w.project && !w._F ? w.project(at.lat, at.lon) : null; set((o) => (q && o && Math.abs(o.x - q.x) < .3 && Math.abs(o.y - q.y) < .3 ? o : q)); }, 66); return () => clearInterval(id); }, [at.lat, at.lon]);
    if (!p) return null;
    const west = at.lon < -100 || (at.lat > 30 && at.lat < 32.5 && at.lon > 34 && at.lon < 35.5), s = west ? -1 : 1;   // (California flies south-west, Israel west)
    return h('svg', { width: 1920, height: 1080, viewBox: '0 0 1920 1080', style: { position: 'absolute', inset: 0, overflow: 'visible', animation: 'v8Fade 1.2s ease both' }, 'aria-hidden': true },
      h('defs', null, h('linearGradient', { id: 'v8arc', gradientUnits: 'userSpaceOnUse', x1: p.x, y1: p.y, x2: p.x + s * 560, y2: p.y - 400 }, h('stop', { offset: 0, stopColor: '#ffb45e', stopOpacity: .25 }), h('stop', { offset: 1, stopColor: '#fff3df' }))),
      live ? h('path', { d: `M${p.x} ${p.y} C ${p.x + s * 14} ${p.y - 210}, ${p.x + s * 190} ${p.y - 370}, ${p.x + s * 640} ${p.y - 440}`, pathLength: 1, fill: 'none', stroke: 'url(#v8arc)', strokeWidth: 6, strokeLinecap: 'round', strokeDasharray: 1, style: { animation: 'v8Rise 13s cubic-bezier(.5,0,.8,.7) both' } }) : null,
      h('g', { transform: `translate(${p.x} ${p.y})` }, [0, 1].map((i) => h('circle', { key: i, r: 96, fill: 'none', stroke: '#ffb45e', strokeWidth: 3, style: { animation: `v8Pulse 3.2s ease-out ${i * 1.6}s infinite`, opacity: 0 } })), h('circle', { r: 30, fill: '#ffb45e', opacity: .22 }), h('circle', { r: 11, fill: '#ffb45e' }), h('circle', { r: 5, fill: '#fff3df' })));
  };
  const LaunchMode = ({ launch }) => {
    const now = useNow(100), d = Date.parse(launch.at) - now, live = d <= 0, a = Math.max(0, live ? -d : d + 999), at = padOf(launch);
    const hh = Math.floor(a / 3600e3), m = Math.floor(a / 60e3) % 60, s = Math.floor(a / 1e3) % 60, big = hh ? [[hh, tr('שעות', 'hours')], [m, tr('דקות', 'minutes')]] : [[m, tr('דקות', 'minutes')], [s, tr('שניות', 'seconds')]];
    const num = ([v, u], i) => h('div', { key: i, style: { width: 640, textAlign: 'center' } }, h('div', { className: 'heavy num', style: { fontSize: 316, lineHeight: .9, letterSpacing: '-.02em', color: live ? 'var(--lamp)' : 'var(--ink)' } }, p2(v)), h('div', { className: 'soft', style: { fontSize: 32, fontWeight: 600, marginTop: -4 } }, u));
    return shell(at ? h(Pad, { key: 'pad', at, live }) : null,
      live ? h('div', { key: 'fl', style: { position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 62%, #fff3df, rgba(255,180,94,.5) 40%, rgba(255,180,94,0) 75%)', animation: 'v8Flash 2.4s ease-out both', pointerEvents: 'none' } }) : null,
      h('div', { key: 'r', dir: 'ltr', style: row(3, { padding: 0, display: 'flex', flexDirection: EN() ? 'row-reverse' : 'row', textShadow: shade }) },
        h('div', { style: { display: 'flex', paddingTop: 10 } }, big.map(num)),
        h('div', { dir: EN() ? 'ltr' : 'rtl', style: { width: 640, boxSizing: 'border-box', padding: EN() ? '26px 30px 0 58px' : '26px 58px 0 30px', display: 'flex', flexDirection: 'column', gap: 8 } },
          h('div', { className: 'lamp', style: { fontSize: 38, fontWeight: 700, lineHeight: 1.15 } }, live ? tr('שוגר', 'Liftoff') : tr('עוד רגע שיגור', 'About to launch')),
          h('div', { className: 'heavy cut', style: { fontSize: 72, WebkitLineClamp: 2 } }, launch.mission),
          h('div', { className: 'cut', style: { fontSize: 32, lineHeight: 1.25, WebkitLineClamp: 2 } }, h('bdi', null, say(launch.vehicle)), h('br'), h('span', { className: 'soft' }, launch.site)))));
  };

  // ---- one person's day: a shower of shooting stars over the Earth ------------------------------------------------------
  const Meteors = ({ n = 46 }) => {
    const ref = useRef(null);
    useEffect(() => {
      const c = ref.current, z = window.__pageScale ? window.__pageScale() : 1, k = Math.min(1, z * (window.devicePixelRatio || 1)); c.width = 1920 * k; c.height = 1080 * k;
      const g = c.getContext('2d'); let raf = 0, on = true; const t0 = performance.now(), COL = ['255,196,122', '255,243,223', '150,205,255'];
      const make = (i, t) => { const a = Math.random() * 6.283, r = 260 + Math.random() * 420; return { a, r, v: 330 + Math.random() * 430, len: 170 + Math.random() * 330, w: 1.4 + Math.random() * 2.6, c: COL[i % 3], t: t + Math.random() * 2.6 }; };
      const M = Array.from({ length: n }, (_, i) => make(i, 0));
      const loop = (now) => { if (!on) return; raf = requestAnimationFrame(loop); const t = (now - t0) / 1000; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, 1920, 1080); g.lineCap = 'round';
        M.forEach((m, i) => { const u = t - m.t; if (u < 0) return; const d = m.r + u * m.v, x = Math.cos(m.a), y = Math.sin(m.a) * .72, tail = Math.min(m.len, u * m.v), fade = Math.min(1, u * 3) * Math.min(1, Math.max(0, (1300 - d) / 500)); if (d > 1400) { M[i] = make(i, t); return; }
          const X = 960 + x * d, Y = 330 + y * d, gx = 960 + x * (d - tail), gy = 330 + y * (d - tail), q = g.createLinearGradient(X, Y, gx, gy); q.addColorStop(0, `rgba(${m.c},${fade})`); q.addColorStop(1, `rgba(${m.c},0)`); g.strokeStyle = q; g.lineWidth = m.w; g.beginPath(); g.moveTo(X, Y); g.lineTo(gx, gy); g.stroke(); }); };
      raf = requestAnimationFrame(loop); return () => { on = false; cancelAnimationFrame(raf); };
    }, []);
    return h('canvas', { ref, style: { position: 'absolute', inset: 0, width: 1920, height: 1080 }, 'aria-hidden': true });
  };
  const TITLES = { 'יום הולדת': 'יום הולדת שמח', 'שחרור': 'בהצלחה בהמשך הדרך', 'ברוכים הבאים': 'ברוכים הבאים למנהלת', 'מזל טוב': 'מזל טוב', Birthday: 'Happy birthday', Farewell: 'All the best ahead', Welcome: 'Welcome aboard', Congratulations: 'Congratulations' };
  const Face = ({ p, s, ring }) => h('div', { style: { position: 'relative', width: s, height: s, flex: 'none' } },
    ring ? h('div', { style: { position: 'absolute', inset: -9, borderRadius: '50%', background: 'var(--lamp)', boxShadow: '0 0 70px rgba(255,180,94,.45)' } }) : null,
    h('img', { className: 'v8-face', src: window.wallAvatar(Math.min(640, s * 2), p.photo, p.name), alt: '', style: { position: 'relative', width: s, height: s } }));
  const Celebration = ({ person: p }) => { const t = TITLES[p.type] || tr('מזל טוב', 'Congratulations');
    return shell(h(Meteors, { key: 'm' }),
      h('div', { key: '1', style: row(1, { display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 14 }) }, h('div', { style: rise(.3) }, h(Face, { p, s: 318, ring: true }))),
      h('div', { key: '2', style: row(2, { display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', textShadow: shade }) }, h('div', { className: 'heavy', style: Object.assign({ fontSize: t.length > 17 ? 188 : 236, lineHeight: 1, whiteSpace: 'nowrap' }, rise(.6)) }, t)),
      h('div', { key: '3', style: row(3, { textAlign: 'center', paddingTop: 22, textShadow: shade }) },
        h('div', { className: 'heavy one', style: Object.assign({ fontSize: 118, lineHeight: 1.12 }, rise(.9)) }, p.name),
        p.line ? h('div', { className: 'one', style: Object.assign({ fontSize: 40, marginTop: 10 }, rise(1.1)) }, say(p.line)) : null,
        h('div', { className: 'soft', style: Object.assign({ fontSize: 34, marginTop: 8 }, rise(1.3)) }, tr('כל המנהלת מברכת', 'From all of us at the Space Program Office')))); };

  // ---- the birthdays ahead: faces along the horizon -------------------------------------------------------------------------
  /** Where the birthday faces stand, from the reading side: never on a seam between two of the lobby's TVs. */
  const SEATS = { 1: [960], 2: [480, 1440], 3: [320, 960, 1600], 4: [320, 800, 1120, 1600], 5: [160, 480, 960, 1440, 1760], 6: [160, 480, 800, 1120, 1440, 1760] };
  const BirthdayBoard = ({ people, today }) => {
    const list = (people || []).slice(0, 6), n = list.length, one = n === 1 || n === 3, s = one ? 310 : n === 2 ? 290 : 240, w = one ? 600 : 304;
    const seat = (i, y, more) => Object.assign({ position: 'absolute', top: (y - 1) * 360, height: 360, insetInlineStart: SEATS[n][i] - w / 2, width: w, boxSizing: 'border-box' }, more);
    const diff = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 864e5);
    const DOWS = EN() ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] : ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
    const when = (iso) => { const d = diff(iso); return d === 0 ? tr('היום', 'Today') : d === 1 ? tr('מחר', 'Tomorrow') : d < 7 ? tr('ביום ', '') + DOWS[new Date(iso + 'T00:00:00Z').getUTCDay()] : tr('בעוד ' + d + ' ימים', 'In ' + d + ' days'); };
    return shell(list.some((p) => diff(p.on) === 0) ? h(Meteors, { key: 'm', n: 14 }) : null,
      h('div', { key: 't', style: row(1, { display: 'flex', alignItems: 'center', justifyContent: 'center', textShadow: shade }) }, h('div', { className: 'heavy', style: Object.assign({ fontSize: 168, lineHeight: 1 }, rise(.2)) }, tr('ימי הולדת קרובים', 'Birthdays ahead'))),
      list.map((p, i) => h('div', { key: 'f' + i, style: seat(i, 2, { display: 'flex', alignItems: 'center', justifyContent: 'center' }) }, h('div', { style: rise(.5 + i * .12) }, h(Face, { p, s, ring: diff(p.on) === 0 })))),
      list.map((p, i) => h('div', { key: 'n' + i, style: seat(i, 3, { paddingTop: 20, textAlign: 'center', textShadow: shade }) }, h('div', { style: rise(.7 + i * .12) },
        h('div', { className: 'heavy cut', style: { fontSize: one ? 68 : 48, WebkitLineClamp: 2 } }, p.name),
        h('div', { className: diff(p.on) === 0 ? 'lamp' : '', style: { fontSize: one ? 38 : 32, fontWeight: 700, marginTop: 8 } }, when(p.on)), p.date ? h('div', { className: 'soft num', style: { fontSize: one ? 34 : 28 } }, p.date) : null))));
  };

  // ---- an event that is on now --------------------------------------------------------------------------------------------------
  const EventTakeover = ({ event, until }) => { const img = event.img, w = img ? 1190 : 1804;
    return shell(img ? h('img', { key: 'i', src: img, alt: '', onError: (e) => { e.currentTarget.style.display = 'none'; }, style: Object.assign({ position: 'absolute', insetInlineEnd: 58, top: 58, width: 524, height: 964, objectFit: 'contain' }, rise(.3)) }) : null,
      h('div', { key: '1', style: row(1, { width: w, right: 'auto', left: 'auto', insetInlineStart: 0, display: 'flex', alignItems: 'flex-end', paddingBottom: 18, textShadow: shade }) }, h('div', { className: 'lamp', style: Object.assign({ fontSize: 60, fontWeight: 700, lineHeight: 1.1 }, rise(.2)) }, tr('עכשיו במנהלת', 'On now'))),
      h('div', { key: '2', style: row(2, { width: w, right: 'auto', left: 'auto', insetInlineStart: 0, textShadow: shade }) }, h('div', { className: 'heavy cut', style: Object.assign({ fontSize: event.title.length > (img ? 26 : 44) ? 132 : 166, lineHeight: 1.04, WebkitLineClamp: 2 }, rise(.4)) }, event.title)),
      h('div', { key: '3', style: row(3, { width: w, right: 'auto', left: 'auto', insetInlineStart: 0, paddingTop: 22, textShadow: shade }) },
        event.place ? h('div', { className: 'one', style: Object.assign({ fontSize: 62, fontWeight: 600 }, rise(.6)) }, event.place) : null,
        h('div', { className: 'soft', style: Object.assign({ fontSize: 48 }, rise(.7)) }, event.when != null && event.when !== '' ? own(say(event.when)) : until ? tr('עד ', 'Until ') + fmtHM.format(new Date(until)) : own([event.start, event.end].filter(Boolean).join('–'))))); };

  // ---- a holiday, a national day, a day of space -----------------------------------------------------------------------------------
  const makeOccasion = (Glyph) => ({ occ }) => shell(
    h('div', { key: 'g', style: { position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, background: `radial-gradient(ellipse 900px 620px at 50% 24%, ${occ.color}3d, ${occ.color}00 70%)`, animation: 'v8Fade 2.4s ease both' } }),
    h('div', { key: '1', style: row(1, { display: 'flex', alignItems: 'center', justifyContent: 'center' }) }, h('div', { style: rise(.2) }, h(Glyph, { k: occ.key, c: occ.color, s: 300, w: 3.6 }))),
    h('div', { key: '2', style: row(2, { display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', textShadow: shade }) }, h('div', { className: 'heavy', style: Object.assign({ fontSize: String(occ.greet || occ.title).length > 20 ? 150 : 226, lineHeight: 1 }, rise(.5)) }, occ.greet || occ.title)),
    h('div', { key: '3', style: row(3, { textAlign: 'center', paddingTop: 26, textShadow: shade }) }, String(occ.greet).includes(occ.title) ? null : h('div', { style: Object.assign({ fontSize: 62, fontWeight: 600 }, rise(.8)) }, occ.title), h('div', { className: 'soft', style: Object.assign({ fontSize: 40, marginTop: 8 }, rise(1)) }, tr('מנהלת החלל', 'Space Program Office'))));

  // ---- visitors ----------------------------------------------------------------------------------------------------------------------
  const Welcome = ({ guest, leaving, onReveal }) => {
    useEffect(() => { onReveal && onReveal(performance.now(), false, null); }, []);
    return h('div', { className: 'v8', style: { zIndex: 50, opacity: leaving ? 0 : 1, transition: 'opacity 900ms ease' } },
      h('div', { style: row(3, { textAlign: 'center', paddingTop: guest ? 4 : 44, textShadow: shade }) },
        h('div', { className: 'heavy', style: Object.assign({ fontSize: 206, lineHeight: 1.04 }, rise(.8)) }, tr('ברוכים הבאים', 'Welcome')),
        h('div', { className: 'one', style: Object.assign({ fontSize: guest ? 66 : 44, fontWeight: 600, lineHeight: 1.2 }, rise(1.2)) }, guest || tr('למנהלת החלל', 'to the Space Program Office'))));
  };

  // ---- one story on the whole wall ---------------------------------------------------------------------------------------------------
  const NewsMoment = ({ item: n, secs, qr, fx }) => { const dir = EN() ? 'to right' : 'to left', long = n.title.length > 62;
    return h('div', { className: 'v8', style: { zIndex: 50, background: '#02050c', overflow: 'hidden' } },
      n.image ? h('div', { key: 'i', style: { position: 'absolute', inset: 0, backgroundImage: `url("${n.image}")`, backgroundSize: 'cover', backgroundPosition: 'center 30%', animation: fx ? `v8Near ${secs + 2}s linear both` : 'none' } }) : null,
      h('div', { key: 'd', style: { position: 'absolute', inset: 0, background: `linear-gradient(to bottom, rgba(2,5,12,0) 26%, rgba(2,5,12,.62) 52%, rgba(2,5,12,.93) 74%, #02050c), linear-gradient(${dir}, rgba(2,5,12,.55), rgba(2,5,12,0) 60%)` } }),
      h('div', { key: '2', style: row(2, { display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 12, paddingBottom: 14, textShadow: shade }) },
        h('div', { className: 'one', style: Object.assign({ fontSize: 34 }, rise(.3)) }, h('b', { style: { fontWeight: 700 } }, h('bdi', null, n.il ? tr('ישראל, ', 'Israel, ') + n.cat : n.cat)), '\u2003', h('span', { className: 'soft' }, h('bdi', null, n.src), '\u2002', h('bdi', null, n.date))),
        h('div', { className: 'heavy cut', style: Object.assign({ fontSize: long ? 112 : 132, lineHeight: 1.03, WebkitLineClamp: 2 }, rise(.45)) }, n.title)),
      h('div', { key: '3', style: row(3, { display: 'flex', gap: 70, alignItems: 'flex-start', paddingTop: 20 }) },
        h('div', { className: 'cut', style: Object.assign({ flex: 1, minWidth: 0, fontSize: 38, lineHeight: 1.38, WebkitLineClamp: 5, textWrap: 'pretty', color: '#dbe6f7' }, rise(.7)) }, n.dek),
        qr ? h('div', { style: Object.assign({ flex: 'none', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', fontSize: 26 }, rise(.9)) }, h('img', { className: 'qr', src: qr, alt: '', width: 206, height: 206 }), h('span', { className: 'soft' }, tr('לכתבה המלאה', 'Full story'))) : null)); };

  const Toast = ({ title, line }) => h('div', { className: 'v8', style: { zIndex: 40, pointerEvents: 'none' } }, h('div', { style: { position: 'absolute', left: 640, width: 640, top: 0, display: 'flex', justifyContent: 'center' } },
    h('div', { className: 'one', style: Object.assign({ maxWidth: 600, padding: '10px 26px 13px', borderRadius: '0 0 10px 10px', background: 'var(--lamp)', color: '#1a0f02', fontSize: 30, fontWeight: 700 }, rise(0)) }, title, '  ', h('span', { style: { fontWeight: 600 } }, line))));
  /** Every moment's way in and out: it comes up over the wall and goes; the camera makes the rest of the move. */
  const Moment = ({ out, fx, children }) => (!fx ? (out ? null : children) : h('div', { style: { position: 'absolute', inset: 0, zIndex: 50, animation: out ? 'v8Out 1100ms ease both' : 'v8Fade 1100ms ease both' } }, children));

  return { viewFor, padOf, own, say, pieces: (O) => ({ LaunchMode, Celebration, BirthdayBoard, EventTakeover, NewsMoment, OccasionMoment: makeOccasion(O.Glyph), Welcome: (p) => h(p.host ? O.Welcome : Welcome, p), Toast, Moment }) };
};
