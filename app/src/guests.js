// A delegation from abroad at the office: the wall greets its country. On the home wall the two flags fly on poles beside
// the greeting (the host's on the viewer's left, as protocol has it), a garland of marigolds hangs over the emblem and a
// few petals drift down; every few minutes the greeting takes the whole screen. India is the first country drawn here;
// another one is an entry in COUNTRIES (its flag, its words) and nothing else.
//
// Who is hosted (window.wallGuests, shared with the remote, no React):
//   1. the remote's button: it keeps a marker page in the decoration layer (design.decor), `<div data-guest="in">`, which
//      the wall reads and never draws ("off": no guest, even on a planned day). The server needs no change for it.
//      (The same slot as the remote's "חג אורים ושלג" and the agent's decorations: one of them at a time.)
//   2. a visit planned here (VISITS, days in Israel time): the wall dresses itself on those days and undresses after.
//   3. ?host=in on the wall's address shows it anywhere (demos); ?host=0 never.
//
// Light, like festive.js: every picture is a flat SVG drawn once; what moves (the garland's hanging strings, petals) is
// small elements animated on transform and opacity only, and the flags' cloth is two small canvases. With effects off
// everything stands still.
window.wallGuests = (() => {
  const COUNTRIES = {
    // lang: while this delegation is hosted the whole wall is in that language (wall.js guestLang), whatever the remote's switch says
    in: { he: 'הודו', en: 'India', lang: 'en', fromHe: 'משלחת מהודו', fromEn: 'Delegation of India', toHe: 'למשלחת מהודו' },
  };
  /** Visits known ahead: the country and its days (Israel time, both included). */
  const VISITS = [{ code: 'in', from: '2026-12-20', to: '2026-12-21' }, { code: 'in', from: '2026-12-23', to: '2026-12-23' }];
  // The marker is kept under a name of its own too: the remote is told a decoration's name, not its page.
  const html = (code) => `<div data-guest="${code}"></div>`;
  const OFF_NAME = 'קבלת הפנים למשלחת · כבויה', nameOf = (code) => (COUNTRIES[code] ? 'קבלת פנים · ' + COUNTRIES[code].fromHe : OFF_NAME);
  /** The marker in a decoration layer: a country's code, 'off', or null when the layer is something else (or empty). */
  const marker = (decor) => {
    if (!decor) return null;
    if (typeof decor.html === 'string') { const m = /data-guest="([a-z]{2,3})"/.exec(decor.html); return m ? m[1] : null; }
    if (decor.name === OFF_NAME) return 'off';
    return Object.keys(COUNTRIES).find((c) => nameOf(c) === decor.name) || null;
  };
  const planned = (iso) => VISITS.find((v) => v.from <= iso && iso <= v.to) || null;
  /** The country the wall hosts on the day `iso`, given the decoration layer: the remote's word first, else the plan. */
  const hosted = (decor, iso) => { const m = marker(decor); if (m) return COUNTRIES[m] ? m : null; const p = planned(iso); return p && COUNTRIES[p.code] ? p.code : null; };
  return { COUNTRIES, VISITS, html, nameOf, marker, planned, hosted };
})();

window.makeWallGuests = (React) => {
  const h = React.createElement;
  const EN = () => window.wallLang === 'en';
  const tr = (he, en) => (EN() ? en : he);
  const COUNTRIES = window.wallGuests.COUNTRIES;
  const LEX = "'Lexend',sans-serif", MONO = "'IBM Plex Mono',monospace";
  const SAFFRON = '#FF671F', GREEN = '#046A38', NAVY = '#06038D', IL_BLUE = '#0038B8', GOLD = '#f2c14e', GOLD_L = '#ffe6a3';
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  const dataUrl = (svg) => 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';

  // ---- the flags, drawn to their official proportions ----------------------------------------------------
  /** The Ashoka Chakra: a rim, a hub, 24 spokes and the 24 small studs between them on the rim's inside. */
  const chakra = (cx, cy, R, c) => {
    let s = `<circle cx="${cx}" cy="${cy}" r="${f1(R * 0.92)}" fill="none" stroke="${c}" stroke-width="${f1(R * 0.16)}"/><circle cx="${cx}" cy="${cy}" r="${f1(R * 0.2)}" fill="${c}"/>`;
    for (let i = 0; i < 24; i++) {
      s += `<path transform="rotate(${i * 15} ${cx} ${cy})" d="M${cx} ${f1(cy - R * 0.16)}L${f1(cx + R * 0.052)} ${f1(cy - R * 0.44)}L${cx} ${f1(cy - R * 0.86)}L${f1(cx - R * 0.052)} ${f1(cy - R * 0.44)}Z" fill="${c}"/>`;
      const a = (i * 15 + 7.5) * Math.PI / 180;
      s += `<circle cx="${f1(cx + R * 0.795 * Math.sin(a))}" cy="${f1(cy - R * 0.795 * Math.cos(a))}" r="${f1(R * 0.05)}" fill="${c}"/>`;
    }
    return s;
  };
  const svgDoc = (w, hh, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hh}" width="${w}" height="${hh}">${body}</svg>`;
  const tri = (cx, cy, R, up) => [0, 1, 2].map((k) => { const a = (up ? -90 : 90) * Math.PI / 180 + k * 2 * Math.PI / 3; return f1(cx + R * Math.cos(a)) + ' ' + f1(cy + R * Math.sin(a)); }).join('L');
  const FLAGS = {
    // India, 3:2: three equal bands, the chakra three quarters of the white band's height
    in: { ratio: 1.5, svg: svgDoc(300, 200, `<rect width="300" height="200" fill="#fff"/><rect width="300" height="66.7" fill="${SAFFRON}"/><rect y="133.3" width="300" height="66.7" fill="${GREEN}"/>` + chakra(150, 100, 25, NAVY)) },
    // Israel, 11:8: two stripes 25/160 of the height, 15/160 from the edges, and the star of two triangles between them
    il: { ratio: 1.375, svg: svgDoc(275, 200, `<rect width="275" height="200" fill="#fff"/><rect y="18.75" width="275" height="31.25" fill="${IL_BLUE}"/><rect y="150" width="275" height="31.25" fill="${IL_BLUE}"/>`
      + `<path d="M${tri(137.5, 100, 36.2, true)}Z M${tri(137.5, 100, 36.2, false)}Z" fill="none" stroke="${IL_BLUE}" stroke-width="6.9" stroke-linejoin="miter"/>`) },
  };
  const CHAKRA_NAVY = dataUrl(svgDoc(100, 100, chakra(50, 50, 49, NAVY))), CHAKRA_LIGHT = dataUrl(svgDoc(100, 100, chakra(50, 50, 49, '#9fc2ff')));

  // The flags' cloth is drawn on a small canvas (the only thing here that is): one loop for every flag on the page, about
  // 30 pictures a second, a few hundredths of a millisecond each. A flag that is not on screen is skipped, and with no
  // flag left the loop stops.
  const cloths = new Set(); let clothRaf = 0, clothLast = 0;
  const clothLoop = (now) => {
    clothRaf = cloths.size ? requestAnimationFrame(clothLoop) : 0;
    if (now - clothLast < 30) return;
    clothLast = now;
    cloths.forEach((draw) => draw(now / 1000));
  };
  const SCALE = 2;                                           // canvas pixels per stage pixel (sharp on a 4K screen too)
  /** The flag's picture, w×h canvas pixels, once its drawing has loaded (null until then). */
  const flagArt = (code, w, hh) => {
    const f = FLAGS[code], key = w + 'x' + hh;
    if (f.art && f.artKey === key) return f.art;
    if (!f.img) { f.img = new Image(); f.img.src = 'data:image/svg+xml,' + encodeURIComponent(f.svg); }
    if (!f.img.complete || !f.img.naturalWidth) return null;
    const c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').drawImage(f.img, 0, 0, w, hh);
    f.art = c; f.artKey = key; return c;
  };
  /** A flag `H` px high whose cloth waves away from its hoist (the left edge): column by column the picture rides a wave
   *  that grows toward the fly, and each fold is shaded by its slope. With effects off it hangs in one still fold. */
  const Flag = ({ code, H = 110, fx = true }) => {
    const ref = React.useRef(null);
    const W = Math.round(H * (FLAGS[code] || FLAGS.il).ratio), PAD = Math.ceil(H * 0.1);
    React.useEffect(() => {
      const cv = ref.current, g = cv && cv.getContext('2d');
      if (!g) return undefined;
      const w = W * SCALE, hh = H * SCALE, pad = PAD * SCALE, STEP = 2, amp = H * SCALE * 0.052, k = 2 * Math.PI * 1.15 / w, seed = code === 'il' ? 0 : 1.9;
      let done = false;
      const draw = (t) => {
        if (fx && !cv.offsetParent) return;                    // not on screen (the home wall under a full-screen moment)
        const art = flagArt(code, w, hh);
        if (!art) return;
        g.clearRect(0, 0, cv.width, cv.height);
        const wt = t * 1.9 + seed;
        for (let x = 0; x < w; x += STEP) {
          const u = x / w, a = amp * (0.06 + 0.94 * Math.pow(u, 1.2)), ph = wt - k * x;
          const y = a * Math.sin(ph) + a * 0.32 * Math.sin(1.63 * wt - 2.1 * k * x + 1.3);
          const slope = -a * k * Math.cos(ph) - a * 0.32 * 2.1 * k * Math.cos(1.63 * wt - 2.1 * k * x + 1.3);   // dy/dx
          g.drawImage(art, x, 0, STEP, hh, x, pad + y, STEP, hh);
          const sh = slope * 2.6;                               // the side of a fold that turns away darkens, the other catches light
          if (sh > 0.01) { g.fillStyle = `rgba(0,12,46,${Math.min(0.3, sh).toFixed(3)})`; g.fillRect(x, pad + y, STEP, hh); }
          else if (sh < -0.01) { g.fillStyle = `rgba(255,255,255,${Math.min(0.11, -sh * 0.4).toFixed(3)})`; g.fillRect(x, pad + y, STEP, hh); }
        }
        done = true;
      };
      if (fx) { cloths.add(draw); if (!clothRaf) clothRaf = requestAnimationFrame(clothLoop); return () => { cloths.delete(draw); }; }
      // still: one picture, drawn as soon as the flag's drawing has loaded
      const once = () => { if (!done) draw(0.9); if (!done) timer = setTimeout(once, 120); };
      let timer = 0; once();
      return () => clearTimeout(timer);
    }, [code, H, fx]);
    return h('div', { 'data-w': 'flag', style: { position: 'relative', width: W, height: H, flex: 'none' } },
      h('canvas', { ref, width: W * SCALE, height: (H + 2 * PAD) * SCALE, style: { position: 'absolute', left: 0, top: -PAD, width: W, height: H + 2 * PAD, display: 'block' } }));
  };

  // ---- marigolds: the garland, its hanging strings, a few at a pole's foot ---------------------------------
  const TONES = [['#d9480f', '#ff8a1e', '#ffb648'], ['#e67700', '#ffc233', '#ffe27a'], ['#c2410c', '#ff7a12', '#ffa733']];
  const LEAF = ['#2f9e44', '#1f7a34'];
  /** A closed ring of `n` round petals around (cx, cy). */
  const scallop = (cx, cy, r, n, rot) => {
    const rr = f1(2 * r * Math.sin(Math.PI / n) * 0.62); let d = '';
    for (let i = 0; i <= n; i++) { const a = (rot || 0) + i * 2 * Math.PI / n, p = f1(cx + r * Math.cos(a)) + ' ' + f1(cy + r * Math.sin(a)); d += i ? `A${rr} ${rr} 0 0 1 ${p}` : `M${p}`; }
    return d + 'Z';
  };
  /** A marigold seen from the front: three rings of petals, darker outside. */
  const flower = (cx, cy, r, t) => { const c = TONES[t % TONES.length];
    return `<path d="${scallop(cx, cy, r, 12, 0)}" fill="${c[0]}"/><path d="${scallop(cx, cy, r * 0.7, 9, 0.3)}" fill="${c[1]}"/><path d="${scallop(cx, cy, r * 0.42, 6, 0.1)}" fill="${c[2]}"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * 0.13)}" fill="${c[0]}"/>`; };
  /** A mango leaf hanging from (x, y), `len` long, turned `rot` degrees. */
  const leaf = (x, y, len, rot, k) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})"><path d="M0 0C${f1(len * 0.26)} ${f1(len * 0.3)} ${f1(len * 0.22)} ${f1(len * 0.72)} 0 ${len}C${f1(-len * 0.22)} ${f1(len * 0.72)} ${f1(-len * 0.26)} ${f1(len * 0.3)} 0 0Z" fill="${LEAF[k % 2]}"/><path d="M0 ${f1(len * 0.12)}V${f1(len * 0.86)}" stroke="#8fe0a0" stroke-width="0.9" opacity=".55" fill="none"/></g>`;
  const inline = (w, hh, body, style) => h('svg', { width: w, height: hh, viewBox: `0 0 ${w} ${hh}`, style: Object.assign({ display: 'block', overflow: 'visible' }, style), dangerouslySetInnerHTML: { __html: body } });

  /** Across `w` px: the garland hangs in `spans` swags from the top edge, marigolds strung along it with mango leaves
   *  under them, and from each pin a string of flowers hangs (`drops`: its length per pin, 0 for none) and sways. */
  const Garland = ({ w, spans = 3, drop = 30, drops = [], fx = true }) => {
    const sw = w / spans; let leaves = '', flowers = '', wire = '';
    for (let s = 0, i = 0; s < spans; s++) {
      wire += `M${f1(s * sw)} 6Q${f1(s * sw + sw / 2)} ${6 + 2 * drop} ${f1((s + 1) * sw)} 6`;
      const per = Math.max(4, Math.round(sw / 15.5));
      for (let b = 0; b < per; b++, i++) {
        const t = (b + 0.5) / per, x = s * sw + sw * t, y = 6 + 4 * t * (1 - t) * drop;
        if (i % 2 === 0) leaves += leaf(x, y + 5, 21 + (i % 3) * 3, ((i * 7) % 5 - 2) * 4, i >> 1);
        flowers += flower(x, y, 10.5 + (i % 3 === 1 ? 1 : 0), i % 3 === 2 ? 1 : i % 3 === 1 ? 2 : 0);
      }
    }
    const kids = [h('div', { key: 'swag', style: { position: 'absolute', left: 0, top: 0 } }, inline(w, drop + 40, `<path d="${wire}" fill="none" stroke="rgba(255,214,150,.45)" stroke-width="1.4"/>` + leaves + flowers))];
    for (let p = 0; p <= spans; p++) {
      const len = drops[p] || 0; if (!len) continue;
      const nfl = Math.max(2, Math.round(len / 17)); let body = `<path d="M15 0V${len}" stroke="rgba(255,214,150,.45)" stroke-width="1.4" fill="none"/>` + leaf(15, len - 2, 24, 14, 0) + leaf(15, len - 2, 24, -14, 1);
      for (let k = 0; k < nfl; k++) body += flower(15, 8 + k * (len - 10) / nfl, 9.5 - (k === nfl - 1 ? 1 : 0), (p + k) % 3 === 0 ? 1 : (p + k) % 3 === 1 ? 0 : 2);
      body += flower(15, 2, 11.5, p % 2 ? 0 : 1);
      kids.push(h('div', { key: 'd' + p, style: { position: 'absolute', left: Math.min(w - 15, Math.max(-15, p * sw - 15)), top: 4, width: 30, transformOrigin: '50% 0', animation: fx ? `gstSway ${5.5 + (p % 3)}s ease-in-out ${-p * 1.7}s infinite alternate` : 'none' } }, inline(30, len + 26, body)));
    }
    return h('div', { 'data-w': 'garland', style: { position: 'absolute', left: 0, top: 0, width: w, height: 0, pointerEvents: 'none' } }, kids);
  };

  /** A flag on its pole, `pole` px high: a gold staff with a finial, the cloth flying from its top to the right (`dir` -1:
   *  the whole picture mirrored, both flags here read the same either way) and marigolds at its foot. */
  const FlagPole = ({ code, H = 110, pole = 300, fx = true, dir = 1, foot = true }) => {
    const W = Math.round(H * (FLAGS[code] || FLAGS.il).ratio), pw = Math.max(4, Math.round(H / 22)), k = H / 110;
    let mound = '';
    if (foot) {
      [[-34, 30, 20, -30], [34, 30, 20, 30], [-12, 26, 22, -12], [14, 26, 22, 12]].forEach(([x, y, l, r], i) => { mound += leaf(60 + x * k, (y - 14) * k, l * k, r + 180, i); });
      [[-36, 30, 11, 1], [36, 31, 11, 2], [-17, 24, 13, 0], [18, 25, 13, 1], [0, 30, 14, 2]].forEach(([x, y, r, t]) => { mound += flower(60 + x * k, y * k, r * k, t); });
    }
    return h('div', { 'data-w': 'flagpole', style: { position: 'relative', width: W + pw + 4, height: pole, flex: 'none', transform: dir < 0 ? 'scaleX(-1)' : 'none' } },
      h('div', { key: 'p', style: { position: 'absolute', left: 0, top: pw * 1.6, width: pw, bottom: 0, borderRadius: pw, background: 'linear-gradient(90deg, #8a6a24, #ffe6a3 42%, #c99a3a 70%, #7a5c1e)' } }),
      h('div', { key: 'f', style: { position: 'absolute', left: pw / 2 - pw * 1.15, top: 0, width: pw * 2.3, height: pw * 2.3, borderRadius: '50%', background: `radial-gradient(circle at 35% 30%, #fff6d8, ${GOLD} 45%, #9a7526)` } }),
      h('div', { key: 'c', style: { position: 'absolute', left: pw - 0.5, top: pw * 2.6 } }, h(Flag, { code, H, fx })),
      foot ? h('div', { key: 'm', style: { position: 'absolute', left: pw / 2 - 60, bottom: -4 * k } }, inline(120, 46 * k, mound)) : null);
  };

  // ---- petals drifting down --------------------------------------------------------------------------------
  const PETAL = ['#ff8a1e', '#ffc233', '#ff7a12', '#ffe27a', '#ffb648'];
  /** `n` marigold petals over a w×h box, each falling on a slow zigzag and turning. */
  const Petals = ({ n = 16, w = 1920, h: H = 1080, fx = true }) => {
    if (!fx) return null;
    const out = [];
    for (let i = 0; i < n; i++) {
      const x = (i * 137.5 + 61) % w, s = 9 + ((i * 5) % 7), dur = 19 + ((i * 7) % 13), amp = 16 + ((i * 3) % 18);
      out.push(h('div', { key: i, style: { position: 'absolute', left: x, top: -30, willChange: 'transform', '--fall': (H + 70) + 'px', '--amp': (i % 2 ? amp : -amp) + 'px', animation: `fstDrift ${dur}s linear ${-((i * 6.1) % dur).toFixed(1)}s infinite` } },
        h('div', { style: { width: s, height: s * 0.62, borderRadius: '62% 38% 62% 38% / 70% 30% 70% 30%', background: PETAL[i % PETAL.length], opacity: 0.55 + ((i * 11) % 4) * 0.1, animation: `spin ${7 + (i % 5) * 2}s linear ${-(i % 6)}s infinite${i % 2 ? ' reverse' : ''}` } })));
    }
    return h('div', { 'data-w': 'petals', style: { position: 'absolute', left: 0, top: 0, width: w, height: H, overflow: 'hidden', pointerEvents: 'none' } }, out);
  };

  // ---- the words in Hindi, as drawn outlines (Poppins, SIL Open Font License): the same on every screen, with no
  // Devanagari font to load: namaste "नमस्ते", swagat "आपका स्वागत है" (you are welcome here) -------------------------
  const HINDI = {
    namaste: { box: [-21, -993, 2899, 1002], d: 'M831 -632H720V0H591V-391H440Q475 -343 475 -276Q475 -217 448 -174Q421 -131 374 -109Q328 -87 271 -87Q211 -87 162 -112Q113 -137 84 -184Q55 -230 55 -293Q55 -359 85 -406Q115 -452 166 -476Q218 -499 282 -499H591V-632H-21V-740H831ZM372 -294Q372 -336 344 -364Q316 -391 273 -391Q228 -391 200 -364Q171 -336 171 -293Q171 -250 200 -223Q228 -196 273 -196Q316 -196 344 -224Q372 -251 372 -294ZM1652 -632H1541V0H1411V-355H1262V-296Q1262 -192 1210 -134Q1157 -76 1059 -76Q966 -76 910 -129Q853 -182 853 -269Q853 -361 912 -410Q972 -460 1066 -460H1142V-632H789V-740H1652ZM1411 -632H1262V-460H1411ZM1142 -355H1070Q1026 -355 1000 -332Q973 -310 973 -270Q973 -231 996 -208Q1020 -185 1057 -185Q1097 -185 1120 -213Q1142 -241 1142 -289ZM2878 -632H2768V0H2638V-383H2505Q2431 -383 2388 -347Q2345 -311 2345 -244Q2345 -178 2383 -140Q2421 -103 2494 -103H2514V-2H2474Q2358 -2 2286 -64Q2214 -126 2214 -247Q2214 -284 2222 -319H1830V-203Q1830 -157 1851 -129Q1872 -101 1914 -101Q1953 -101 1975 -127Q1997 -153 1997 -194V-207H2121Q2122 -199 2122 -188Q2122 -97 2067 -44Q2012 9 1916 9Q1814 9 1758 -52Q1702 -112 1702 -209V-411H1783Q1863 -411 1900 -450Q1937 -488 1937 -556V-632H1611V-740H2878ZM2638 -632H2065V-556Q2065 -480 2030 -424H2283Q2321 -459 2376 -476Q2432 -494 2499 -494H2638ZM2644 -736Q2599 -806 2571 -837Q2543 -868 2514 -878Q2486 -888 2437 -888H2388V-993H2434Q2514 -992 2561 -976Q2608 -960 2654 -906Q2700 -853 2766 -736Z' },
    swagat: { box: [70, -1050, 7083, 1156], d: 'M1156 -652H1034V0H929V-652H732V0H628V-308L490 -309Q500 -280 500 -248Q500 -161 444 -108Q388 -55 296 -55Q230 -55 178 -81Q127 -107 98 -154Q70 -200 70 -260H168Q168 -210 202 -178Q235 -145 289 -145Q342 -145 373 -176Q404 -207 404 -258Q404 -287 393 -309H391V-314Q359 -371 278 -371H237V-456H278Q333 -456 364 -486Q394 -515 394 -556Q394 -603 364 -632Q333 -660 287 -660Q239 -660 206 -632Q174 -605 174 -559H77Q77 -616 104 -659Q130 -702 178 -726Q226 -749 287 -749Q377 -749 432 -700Q488 -651 488 -570Q488 -513 458 -472Q428 -432 371 -417V-415Q399 -409 423 -395H628V-740H1156ZM1811 -652H1689V0H1585V-262Q1560 -226 1519 -206Q1478 -186 1423 -186Q1317 -186 1262 -254Q1206 -322 1206 -437V-652H1102V-740H1811ZM1585 -652H1311V-437Q1311 -361 1345 -318Q1379 -275 1449 -275Q1513 -275 1549 -316Q1585 -358 1585 -419ZM2337 -652V-457Q2359 -500 2400 -526Q2442 -551 2501 -551Q2562 -551 2609 -522Q2656 -492 2682 -440Q2708 -389 2708 -323Q2708 -252 2681 -200Q2654 -149 2607 -122Q2560 -94 2500 -94Q2464 -94 2436 -101V-184Q2451 -180 2473 -180Q2529 -180 2566 -218Q2602 -255 2602 -321Q2602 -383 2564 -422Q2527 -461 2470 -461Q2404 -461 2370 -417Q2337 -373 2337 -312V0H2236V-183Q2213 -140 2169 -114Q2125 -88 2063 -88Q2001 -88 1953 -117Q1905 -146 1878 -198Q1852 -251 1852 -321Q1852 -390 1879 -442Q1906 -494 1955 -522Q2004 -551 2067 -551Q2127 -551 2170 -526Q2213 -501 2236 -459V-652H1763V-740H2796V-652ZM2236 -319Q2236 -376 2200 -418Q2164 -461 2097 -461Q2038 -461 1998 -422Q1958 -384 1958 -320Q1958 -254 1997 -215Q2036 -176 2097 -176Q2142 -176 2174 -197Q2205 -218 2220 -251Q2236 -284 2236 -319ZM2871 0V-652H2749V-740H3098V-652H2976V0ZM4542 -652H4420V0H4318V-181Q4292 -137 4246 -112Q4201 -86 4138 -86Q4070 -86 4018 -116Q3967 -146 3939 -200Q3911 -254 3911 -324V-335H3514V-203Q3514 -148 3540 -114Q3565 -81 3615 -81Q3662 -81 3688 -112Q3715 -142 3715 -193V-205H3816Q3817 -198 3817 -188Q3817 -97 3764 -44Q3710 9 3617 9Q3518 9 3464 -51Q3411 -111 3411 -208V-411H3498Q3580 -411 3620 -453Q3661 -495 3661 -568V-652H3310V-740H4542ZM3929 -421Q3954 -483 4009 -519Q4064 -555 4138 -555Q4200 -555 4246 -530Q4292 -505 4318 -461V-652H3765V-568Q3765 -479 3717 -421ZM4318 -319V-320Q4318 -358 4301 -392Q4284 -427 4250 -448Q4215 -470 4165 -470Q4100 -470 4057 -429Q4014 -388 4014 -321Q4014 -252 4056 -211Q4099 -170 4165 -170Q4215 -170 4250 -192Q4284 -214 4301 -248Q4318 -282 4318 -319ZM4617 0V-652H4495V-740H4844V-652H4722V0ZM5609 -740V-652H5487V0H5383V-652H5220V-395Q5220 -312 5176 -260Q5133 -208 5044 -208Q4957 -208 4910 -256Q4864 -305 4864 -389Q4864 -410 4865 -420H4967V-389Q4967 -350 4984 -324Q5002 -298 5041 -298Q5082 -298 5098 -324Q5115 -351 5115 -391V-652H4796V-740ZM6308 -652H6186V0H6081V-406H5941Q5855 -406 5806 -365Q5757 -324 5757 -246Q5757 -170 5800 -128Q5844 -85 5926 -85H5947V-2H5911Q5793 -2 5722 -64Q5651 -127 5651 -248Q5651 -372 5729 -434Q5807 -496 5936 -496H6081V-652H5562V-740H6308ZM6742 -402Q6742 -376 6757 -358Q6772 -340 6798 -331Q6826 -336 6852 -336Q6952 -336 7008 -288Q7065 -239 7076 -165H6976Q6967 -200 6934 -226Q6902 -252 6850 -252Q6789 -252 6753 -214Q6717 -175 6717 -116Q6717 -56 6752 -18Q6788 19 6850 19Q6900 19 6933 -6Q6966 -31 6976 -66H7076Q7069 -18 7040 21Q7011 60 6962 83Q6914 106 6850 106Q6777 106 6724 77Q6670 48 6642 -2Q6614 -53 6614 -118Q6614 -179 6640 -226Q6667 -274 6716 -302Q6680 -320 6659 -350Q6638 -380 6638 -422Q6638 -483 6682 -516Q6726 -549 6800 -549H6916V-652H6520V-740H7153V-652H7016V-473H6836Q6794 -473 6768 -456Q6742 -439 6742 -402ZM7015 -737H6925Q6864 -783 6834 -800Q6803 -817 6774 -822Q6745 -827 6687 -827H6641V-894H6685Q6741 -894 6770 -890Q6799 -886 6829 -870Q6859 -855 6904 -819Q6862 -895 6829 -930Q6796 -965 6767 -974Q6738 -982 6689 -982H6641V-1050H6687Q6764 -1050 6804 -1033Q6845 -1016 6891 -952Q6937 -889 7015 -737Z' },
  };
  /** One of the Hindi lines, `s` px high. */
  const Hindi = ({ k, s, fill = GOLD, glow }) => { const t = HINDI[k], [x, y, w, hh] = t.box;
    return h('svg', { viewBox: `${x} ${y} ${w} ${hh}`, width: Math.round(s * w / hh), height: s, 'aria-label': k, style: { display: 'block', flex: 'none', overflow: 'visible', filter: glow ? `drop-shadow(0 0 ${glow}px rgba(255,180,90,.45))` : 'none' } },
      h('path', { d: t.d, fill })); };
  const Chakra = ({ s, light, fx, secs = 80 }) => h('div', { 'data-w': 'chakra', style: { width: s, height: s, flex: 'none', backgroundImage: light ? CHAKRA_LIGHT : CHAKRA_NAVY, backgroundSize: '100% 100%', animation: fx ? `spin ${secs}s linear infinite` : 'none' } });
  /** The three bands as a thin rule, saffron over white over green (stacked as on the flag, never side by side). */
  const Bands = ({ w, t = 2, style }) => h('div', { style: Object.assign({ width: w, flex: 'none', borderRadius: t, overflow: 'hidden' }, style) },
    [SAFFRON, '#ffffff', '#0a8a4a'].map((c, i) => h('div', { key: i, style: { height: t, background: c } })));

  // ---- the greeting card under the emblem ------------------------------------------------------------------
  const Card = ({ code, fx = true }) => {
    const C = COUNTRIES[code], en = EN();
    return h('div', { 'data-w': 'guest', style: { flex: 'none', alignSelf: 'center', position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 20, height: 112, padding: en ? '0 38px 0 20px' : '0 20px 0 38px', borderRadius: 26, overflow: 'hidden', background: 'linear-gradient(180deg, rgba(255,128,48,.17), rgba(8,18,44,.9))', border: '1px solid rgba(255,170,96,.4)', boxShadow: '0 20px 50px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,210,150,.14)', animation: 'rise 1.2s ease both' } },
      h('div', { style: { position: 'absolute', top: -60, [en ? 'left' : 'right']: -40, width: 220, height: 220, borderRadius: '50%', background: 'radial-gradient(circle closest-side, rgba(255,150,60,.2), transparent)', pointerEvents: 'none' } }),
      h('div', { style: { position: 'absolute', bottom: -70, [en ? 'right' : 'left']: -50, width: 220, height: 220, borderRadius: '50%', background: 'radial-gradient(circle closest-side, rgba(10,138,74,.22), transparent)', pointerEvents: 'none' } }),
      h('div', { style: { position: 'relative', width: 78, height: 78, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', background: 'radial-gradient(circle at 50% 35%, #ffffff, #e6ecfa 78%)', border: `2px solid ${GOLD}`, boxShadow: '0 0 28px rgba(255,170,80,.35)' } }, h(Chakra, { s: 60, fx })),
      h('div', { style: { position: 'relative', display: 'flex', flexDirection: 'column', gap: 9 } },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 14, lineHeight: 1 } },
          h('span', { style: { fontFamily: en ? LEX : 'inherit', fontSize: en ? 36 : 38, fontWeight: en ? 600 : 800, color: '#fff', whiteSpace: 'nowrap', textShadow: '0 0 24px rgba(255,160,80,.35)' } }, tr('ברוכים הבאים', 'Welcome')),
          h('span', { style: { width: 1.5, height: 30, background: 'rgba(255,190,120,.5)', flex: 'none' } }),
          h(Hindi, { k: 'namaste', s: 34, fill: '#ffc56b' })),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
          h(Bands, { w: 26, t: 2 }),
          h('span', { style: { fontSize: 17, color: '#ffb884', whiteSpace: 'nowrap' } }, tr(C.fromHe + ' · מנהלת החלל', C.fromEn + ' · Space Program Office')))));
  };

  // ---- the greeting on the whole screen --------------------------------------------------------------------
  const dither = () => window.__wlDither || '';
  const Moment = ({ code, fx = true }) => {
    const C = COUNTRIES[code], en = EN(), kids = [];
    kids.push(h('div', { key: 'bg', style: { position: 'absolute', inset: 0, background: (dither() ? `url(${dither()}) 0 0/128px 128px repeat, ` : '') + 'radial-gradient(ellipse 1000px 640px at 0% 0%, rgba(255,103,31,.26), transparent 72%), radial-gradient(ellipse 1000px 640px at 100% 100%, rgba(4,130,66,.34), transparent 72%), radial-gradient(circle 980px at 960px 520px, #14295e, #081431 56%, #02040a 100%)' } }));
    const stars = [];
    for (let i = 0; i < 30; i++) stars.push(h('span', { key: i, style: { position: 'absolute', left: (i * 211.7) % 1920, top: 120 + (i * 97.3) % 900, width: i % 4 ? 3 : 5, height: i % 4 ? 3 : 5, borderRadius: '50%', background: i % 3 ? '#fff' : '#ffc56b', boxShadow: '0 0 10px rgba(255,200,130,.8)', opacity: 0.5, animation: fx ? `twinkle ${3 + (i % 4)}s ease-in-out ${-(i * 0.7)}s infinite` : 'none' } }));
    kids.push(h('div', { key: 'stars', style: { position: 'absolute', inset: 0, pointerEvents: 'none' } }, stars));
    // the wheel, large and faint behind the words, turning slowly
    kids.push(h('div', { key: 'wheel', style: { position: 'absolute', left: 960 - 480, top: 540 - 480, width: 960, height: 960, opacity: 0.1 } }, h('div', { style: { animation: 'popIn 1.8s cubic-bezier(.2,1,.3,1) .1s both' } }, h(Chakra, { s: 960, light: true, fx, secs: 240 }))));
    kids.push(h('div', { key: 'halo', style: { position: 'absolute', left: 960 - 560, top: 540 - 560, width: 1120, height: 1120, borderRadius: '50%', background: 'radial-gradient(circle closest-side, rgba(90,140,255,.16), transparent)', animation: fx ? 'breathe 7s ease-in-out infinite' : 'none' } }));
    // the two flags, the host's on the viewer's left, flying toward the words
    kids.push(h('div', { key: 'fl', style: { position: 'absolute', left: 120, bottom: -40, animation: 'rise 1.4s cubic-bezier(.16,1,.3,1) .5s both' } }, h(FlagPole, { code: 'il', H: 236, pole: 780, fx, foot: false })));
    kids.push(h('div', { key: 'fr', style: { position: 'absolute', right: 120, bottom: -40, animation: 'rise 1.4s cubic-bezier(.16,1,.3,1) .7s both' } }, h(FlagPole, { code, H: 236, pole: 780, fx, dir: -1, foot: false })));
    kids.push(h('div', { key: 'gar', style: { position: 'absolute', left: 0, top: -4, width: 1920, height: 0, animation: 'fstIn 1.4s ease .2s both' } }, h(Garland, { w: 1920, spans: 6, drop: 40, drops: [230, 120, 90, 0, 90, 120, 230], fx })));
    kids.push(h(Petals, { key: 'petals', n: 22, fx }));
    // the words, each line at its own height: on the lobby's 3×3 wall of TVs the seams between the screens cross the
    // stage at 360 and 720, and no line of words lies on one (the flags stand clear of them too)
    const line = (key, top, anim, el) => h('div', { key, style: { position: 'absolute', left: 430, right: 430, top, display: 'flex', justifyContent: 'center', alignItems: 'center', animation: anim } }, el);
    kids.push(h('div', { key: 'words', dir: en ? 'ltr' : 'rtl', style: { position: 'absolute', inset: 0, textAlign: 'center' } },
      line('nm', 212, 'rise 1s ease .6s both', h(Hindi, { k: 'namaste', s: 128, fill: '#ffc56b', glow: 26 })),
      line('hd', 372, 'rise 1.1s cubic-bezier(.16,1,.3,1) .9s both', h('span', { style: { fontFamily: en ? LEX : 'inherit', fontSize: en ? 138 : 136, fontWeight: en ? 600 : 800, lineHeight: '144px', letterSpacing: en ? '.01em' : 0, color: '#fff', whiteSpace: 'nowrap', textShadow: '0 0 50px rgba(120,170,255,.4), 0 6px 30px rgba(0,0,0,.5)' } }, tr('ברוכים הבאים', 'Welcome'))),
      line('rl', 540, 'wlDrawX 1300ms cubic-bezier(.16,1,.3,1) 1.4s both', h(Bands, { w: 560, t: 3 })),
      line('sb', 568, 'rise 1s ease 1.6s both', h('span', { style: { fontFamily: en ? LEX : 'inherit', fontSize: 58, fontWeight: en ? 500 : 700, lineHeight: '68px', color: '#ffd9b0', whiteSpace: 'nowrap' } }, tr(C.toHe, C.fromEn))),
      line('hi', 654, 'rise 1s ease 2s both', h('div', { style: { display: 'flex', alignItems: 'center', gap: 22, direction: 'ltr', height: 44 } },
        h(Hindi, { k: 'swagat', s: 40, fill: 'rgba(230,241,255,.82)' }),
        en ? null : h('span', { style: { width: 6, height: 6, borderRadius: '50%', background: '#ffc56b', flex: 'none' } }),
        en ? null : h('span', { style: { fontFamily: LEX, fontSize: 30, fontWeight: 400, color: 'rgba(230,241,255,.82)', letterSpacing: '.02em', whiteSpace: 'nowrap' } }, 'Welcome, ' + C.fromEn))),
      line('br', 792, 'rise 1s ease 2.4s both', h('div', { style: { display: 'flex', alignItems: 'center', gap: 18 } },
        h('img', { src: '/assets/emblem-3d.png', alt: '', style: { width: 84, height: 84, margin: '-10px -6px -10px -8px', filter: 'drop-shadow(0 0 14px rgba(90,160,255,.3))' } }),
        h('span', { style: { fontSize: 26, fontWeight: 700, color: '#e6f1ff', letterSpacing: en ? '.06em' : '.01em' } }, tr('מנהלת החלל', 'SPACE PROGRAM OFFICE')),
        h('span', { style: { fontFamily: MONO, fontSize: 16, color: 'rgba(230,241,255,.55)', letterSpacing: '.24em' } }, tr('מדינת ישראל', 'STATE OF ISRAEL'))))));
    return h('div', { 'data-w': 'guest-moment', style: { position: 'absolute', inset: 0, zIndex: 50, overflow: 'hidden', animation: 'ovIn .9s ease both', direction: en ? 'ltr' : 'rtl', fontFamily: 'Heebo, sans-serif', color: '#e6f1ff' } }, kids);
  };

  return { COUNTRIES, FLAGS, Flag, FlagPole, Garland, Petals, Hindi, Chakra, Bands, Card, Moment };
};
