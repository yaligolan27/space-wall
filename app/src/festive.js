// The festival of lights on the wall (חג אורים): light falling snow, a string of lights over the emblem, a hanukkiah whose
// candles follow the nights, sufganiyot and a dreidel, and beside them a little Christmas for variety: a tree with
// ornaments and gifts. window.makeWallFestive(React) → the pieces; wall.js puts them on the home wall while the wall
// greets the holiday (the feed's occasion "hanukkah"), and overlays.js on the holiday's full screen.
//
// Light on purpose (the lobby computer feeds a 3×3 wall of TVs, and the remote shows the wall on a phone): every picture
// is a small flat SVG drawn once, and what moves (flakes, bulbs, flames, a dreidel) is a small element of its own animated
// on transform and opacity only, so the compositor does the work. No full-screen layer moves, nothing blurs, and with
// effects off (?fx=0) everything stands still and no snow falls.
window.makeWallFestive = (React) => {
  const h = React.createElement;
  const EN = () => window.wallLang === 'en';
  const GOLD = '#f2c14e', GOLD_L = '#ffe6a3', GOLD_D = '#b98a2c', RED = '#f0525a', BLUE = '#5aa9ff', GREEN = '#58d48b', WHITE = '#f4f8ff', PINK = '#ff9ad5';
  const svg = (vb, s, kids, extra) => h('svg', Object.assign({ viewBox: vb, width: s, height: s, style: { display: 'block', overflow: 'visible' } }, extra), kids);
  const P = (d, fill, more) => h('path', Object.assign({ d, fill }, more));

  // ---- the candles: how many burn now, and the day's name --------------------------------------------
  /** The candles burning on `today` (ISO day) at `hour` (Israel time) of a holiday whose first day is `first`: the day is
   *  named for the candle lit the evening before it, and from 17:00 the evening's candle is lit too. 0 before the first. */
  const candles = (first, today, hour) => {
    const d = Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(first + 'T00:00:00Z')) / 864e5);
    return Math.max(0, Math.min(8, d + 1 + (hour >= 17 ? 1 : 0)));
  };
  const ORD_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי', 'שמיני'];
  const ORD_EN = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
  /** "נר חמישי" / "Fifth candle" ('' before the first candle). */
  const candleLine = (n) => (n >= 1 && n <= 8 ? (EN() ? ORD_EN[n - 1] + ' candle' : 'נר ' + ORD_HE[n - 1]) : '');

  // ---- small pictures (flat SVG, no gradients or filters: the same on every screen) --------------------
  const star5 = (cx, cy, R, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + q * Math.cos(a)).toFixed(1) + ' ' + (cy + q * Math.sin(a)).toFixed(1); } return d + 'Z'; };
  const ICONS = {
    dreidel: (c = BLUE) => [
      h('rect', { key: 'h', x: 45, y: 5, width: 10, height: 24, rx: 4, fill: '#d6e8ff' }),
      P('M24 27 H76 V58 L50 93 L24 58 Z', c, { key: 'b', stroke: '#d6e8ff', strokeWidth: 2.5, strokeLinejoin: 'round' }),
      P('M50 27 H76 V58 L50 93 Z', 'rgba(4,14,40,.28)', { key: 's' }),
      h('text', { key: 't', x: 50, y: 57, textAnchor: 'middle', fontFamily: 'Heebo, sans-serif', fontSize: 27, fontWeight: 800, fill: '#fff' }, 'ג')],
    sufganiya: () => [
      h('ellipse', { key: 'd', cx: 50, cy: 58, rx: 39, ry: 29, fill: '#b9772f' }),
      h('ellipse', { key: 't', cx: 50, cy: 53, rx: 39, ry: 27, fill: '#e2a655' }),
      h('ellipse', { key: 'l', cx: 50, cy: 62, rx: 37, ry: 9, fill: 'rgba(255,226,170,.45)' }),
      P('M22 46 C24 30 40 24 52 25 C66 24 78 32 79 46 C74 54 66 50 60 55 C52 60 46 52 38 56 C30 58 24 52 22 46 Z', '#fff', { key: 'p', opacity: 0.94 }),
      h('ellipse', { key: 'j', cx: 51, cy: 38, rx: 12, ry: 7, fill: '#d21f3c' }),
      h('ellipse', { key: 'g', cx: 47, cy: 36, rx: 3.6, ry: 1.8, fill: '#ff9aa8' })],
    gift: (c = RED, r = GOLD) => [
      h('rect', { key: 'b', x: 17, y: 46, width: 66, height: 46, rx: 4, fill: c }),
      h('rect', { key: 'bs', x: 50, y: 46, width: 33, height: 46, fill: 'rgba(4,14,40,.2)' }),
      h('rect', { key: 'l', x: 12, y: 33, width: 76, height: 16, rx: 4, fill: c }),
      h('rect', { key: 'lh', x: 12, y: 33, width: 76, height: 5, rx: 2.5, fill: 'rgba(255,255,255,.22)' }),
      h('rect', { key: 'r', x: 43.5, y: 33, width: 13, height: 59, fill: r }),
      P('M50 33 C40 8 16 14 27 28 C32 33 42 33 50 33 Z M50 33 C60 8 84 14 73 28 C68 33 58 33 50 33 Z', r, { key: 'w' }),
      h('circle', { key: 'k', cx: 50, cy: 31, r: 5, fill: r, stroke: 'rgba(4,14,40,.25)', strokeWidth: 1.5 })],
    ball: (c = RED) => [
      h('circle', { key: 'o', cx: 50, cy: 9, r: 4.5, fill: 'none', stroke: GOLD_L, strokeWidth: 2.5 }),
      h('rect', { key: 'c', x: 42, y: 13, width: 16, height: 10, rx: 2.5, fill: GOLD }),
      h('circle', { key: 'b', cx: 50, cy: 57, r: 34, fill: c }),
      P('M17.2 49 Q50 61 82.8 49 L83.7 61 Q50 73 16.3 61 Z', 'rgba(255,255,255,.34)', { key: 's' }),
      h('ellipse', { key: 'h', cx: 37, cy: 41, rx: 6, ry: 10, fill: 'rgba(255,255,255,.5)', transform: 'rotate(-28 37 41)' })],
    star: (c = GOLD) => [P(star5(50, 52, 44, 19), c, { key: 's', stroke: GOLD_L, strokeWidth: 2, strokeLinejoin: 'round' })],
    flake: (c = WHITE) => { const a = []; for (let i = 0; i < 6; i++) a.push(h('g', { key: i, transform: `rotate(${i * 60} 50 50)` }, h('path', { d: 'M50 50 V8 M50 22 L40 12 M50 22 L60 12 M50 36 L42 28 M50 36 L58 28', fill: 'none', stroke: c, strokeWidth: 5, strokeLinecap: 'round' }))); return a; },
    candle: (c = BLUE) => [
      h('rect', { key: 'b', x: 40, y: 42, width: 20, height: 50, rx: 3, fill: c }),
      h('rect', { key: 's', x: 50, y: 42, width: 10, height: 50, rx: 3, fill: 'rgba(4,14,40,.2)' }),
      P('M50 12 c8 9 10 17 4 23 c-5 4 -13 1 -12 -6 c0 -6 5 -10 8 -17 z', '#ffb648', { key: 'f' }),
      P('M50 22 c4 5 5 9 2 12 c-3 2 -7 0 -6 -3 c0 -3 3 -5 4 -9 z', '#fff3c4', { key: 'i' })],
    tree: () => [
      h('rect', { key: 'tr', x: 44, y: 80, width: 12, height: 14, fill: '#7a4a22' }),
      P('M50 34 L84 82 H16 Z', '#1f8a4c', { key: 'a' }), P('M50 20 L76 60 H24 Z', '#27a05a', { key: 'b' }), P('M50 8 L68 38 H32 Z', '#32b868', { key: 'c' }),
      h('circle', { key: 'o1', cx: 42, cy: 50, r: 4, fill: RED }), h('circle', { key: 'o2', cx: 60, cy: 68, r: 4, fill: GOLD }), h('circle', { key: 'o3', cx: 34, cy: 72, r: 4, fill: BLUE }),
      P(star5(50, 8, 9, 4), GOLD, { key: 's' })],
  };
  /** One of the pictures above at `s` px. */
  const Icon = ({ k, s, c, c2 }) => svg('0 0 100 100', s, (ICONS[k] || ICONS.star)(c, c2));

  // ---- falling snow -----------------------------------------------------------------------------------
  /** `n` flakes over a w×h box. A small flake is one soft dot that falls on a slow zigzag; every seventh is a crystal that
   *  falls straight (the outer element) while it sways and turns (the inner). */
  const Snow = ({ n = 34, w = 1920, h: H = 1080, fx = true, dim = 1 }) => {
    if (!fx) return null;
    const flakes = [];
    for (let i = 0; i < n; i++) {
      const x = (i * 137.5 + 23) % w, big = i % 7 === 3, size = big ? 16 + (i % 3) * 5 : 4 + ((i * 5) % 7), dur = (big ? 24 : 15) + ((i * 7) % 11), amp = 10 + ((i * 3) % 14);
      const op = (big ? 0.5 : 0.45 + ((i * 11) % 5) * 0.1) * dim, at = { position: 'absolute', left: x, top: -40, willChange: 'transform', '--fall': (H + 80) + 'px', '--amp': (i % 2 ? amp : -amp) + 'px' }, delay = -((i * 5.3) % dur).toFixed(1) + 's';
      flakes.push(big
        ? h('div', { key: i, style: Object.assign(at, { animation: `fstFall ${dur}s linear ${delay} infinite` }) },
          h('div', { style: { width: size, height: size, opacity: op, '--amp': amp + 'px', animation: `fstSwayTurn ${5 + (i % 5)}s ease-in-out ${-(i % 4)}s infinite alternate` } }, h(Icon, { k: 'flake', s: size })))
        : h('div', { key: i, style: Object.assign(at, { width: size, height: size, opacity: op, borderRadius: '50%', background: 'radial-gradient(circle, #fff 0%, rgba(255,255,255,.75) 38%, rgba(255,255,255,0) 72%)', animation: `fstDrift ${dur}s linear ${delay} infinite` }) }));
    }
    return h('div', { 'data-w': 'snow', style: { position: 'absolute', left: 0, top: 0, width: w, height: H, overflow: 'hidden', pointerEvents: 'none' } }, flakes);
  };

  // ---- a string of lights, with ornaments hanging from it ------------------------------------------------
  const BULBS = [GOLD, RED, GREEN, BLUE, WHITE];
  /** Across `w` px: the wire hangs in `spans` scallops from the top edge, a bulb every ~42px, and between the pins hang
   *  ornaments on threads (`hang`: [span, icon, colour, thread px, size]). */
  const Lights = ({ w, spans = 4, drop = 26, fx = true, hang = [] }) => {
    const sw = w / spans, pt = (s, t) => { const x0 = s * sw, x = x0 + sw * t, y = 4 + 4 * t * (1 - t) * drop; return [x, y]; };
    let d = ''; for (let s = 0; s < spans; s++) d += `M${(s * sw).toFixed(1)} 4 Q${(s * sw + sw / 2).toFixed(1)} ${4 + 2 * drop} ${((s + 1) * sw).toFixed(1)} 4 `;
    const kids = [h('svg', { key: 'wire', width: w, height: drop + 12, style: { position: 'absolute', left: 0, top: 0, overflow: 'visible' } }, h('path', { d, fill: 'none', stroke: 'rgba(190,214,245,.5)', strokeWidth: 1.6, strokeLinecap: 'round' }))];
    const per = Math.max(3, Math.round(sw / 42));
    for (let s = 0, i = 0; s < spans; s++) for (let b = 0; b < per; b++, i++) {
      const [x, y] = pt(s, (b + 0.5) / per), c = BULBS[i % BULBS.length];
      kids.push(h('div', { key: 'b' + i, style: { position: 'absolute', left: x - 5, top: y - 1, width: 10, height: 15 } },
        h('div', { style: { position: 'absolute', left: 2.5, top: 0, width: 5, height: 4, borderRadius: 1.5, background: '#33466b' } }),
        h('div', { style: { position: 'absolute', left: 0, top: 3, width: 10, height: 12, borderRadius: '50% 50% 50% 50% / 42% 42% 58% 58%', background: c, boxShadow: `0 0 10px 2px ${c}aa, 0 0 22px 4px ${c}44`, animation: fx ? `fstGlow ${2.6 + (i % 4) * 0.5}s ease-in-out ${-((i * 0.83) % 3).toFixed(2)}s infinite` : 'none' } })));
    }
    hang.forEach(([s, k, c, len, size], i) => {
      const [x, y] = pt(s, 0.5);
      kids.push(h('div', { key: 'h' + i, style: { position: 'absolute', left: x - size / 2, top: y, width: size, transformOrigin: '50% 0', animation: fx ? `fstSwing ${5 + (i % 3)}s ease-in-out ${-i * 1.3}s infinite alternate` : 'none' } },
        h('div', { style: { margin: '0 auto', width: 1.5, height: len, background: 'rgba(190,214,245,.5)' } }), h(Icon, { k, c, s: size })));
    });
    return h('div', { 'data-w': 'lights', style: { position: 'absolute', left: 0, top: 0, width: w, height: 0, pointerEvents: 'none' } }, kids);
  };

  // ---- the hanukkiah: gold, its candles from the right, as many flames as the night ----------------------
  const FLAME = { position: 'absolute', width: 11, height: 19, borderRadius: '50% 50% 50% 50% / 64% 64% 36% 36%', background: 'radial-gradient(ellipse at 50% 72%, #fffbe6 0%, #ffe08a 30%, #ffae3d 62%, rgba(255,120,30,0) 100%)', boxShadow: '0 0 12px 4px rgba(255,190,90,.5), 0 0 30px 10px rgba(255,170,60,.18)', transformOrigin: '50% 100%' };
  const WAX = [BLUE, WHITE, GOLD_L, PINK, '#8fe0d0', WHITE, BLUE, GOLD_L];
  /** A 220×200 hanukkiah scaled to `w` px wide with `lit` candles (0–8) and the shamash. */
  const Hanukkiah = ({ w = 220, lit = 8, fx = true }) => {
    const k = w / 220, order = [198, 176, 154, 132, 88, 66, 44, 22].slice(0, Math.max(0, Math.min(8, lit)));
    const parts = [
      P('M66 192 H154 L143 178 H77 Z', GOLD_D, { key: 'base' }), h('rect', { key: 'bt', x: 77, y: 174, width: 66, height: 6, rx: 3, fill: GOLD }),
      h('rect', { key: 'stem', x: 106, y: 46, width: 8, height: 130, rx: 3, fill: GOLD }), h('circle', { key: 'knob', cx: 110, cy: 150, r: 9, fill: GOLD }), h('circle', { key: 'knob2', cx: 110, cy: 118, r: 6, fill: GOLD }),
    ];
    for (const r of [22, 44, 66, 88]) {
      const d = `M${110 - r} 62 V78 A${r} ${(r * 0.8).toFixed(1)} 0 0 0 ${110 + r} 78 V62`;
      parts.push(P(d, 'none', { key: 'a' + r, stroke: GOLD, strokeWidth: 7, strokeLinecap: 'round' }), P(d, 'none', { key: 'l' + r, stroke: GOLD_L, strokeWidth: 1.6, strokeLinecap: 'round', opacity: 0.75 }));
    }
    for (const x of [22, 44, 66, 88, 132, 154, 176, 198]) parts.push(h('rect', { key: 'c' + x, x: x - 7, y: 56, width: 14, height: 7, rx: 2.5, fill: GOLD_L }));
    parts.push(h('rect', { key: 'cs', x: 103, y: 40, width: 14, height: 7, rx: 2.5, fill: GOLD_L }));
    order.forEach((x, i) => parts.push(h('rect', { key: 'w' + x, x: x - 3.5, y: 30, width: 7, height: 26, rx: 2, fill: WAX[i] })));
    if (lit > 0) parts.push(h('rect', { key: 'ws', x: 106.5, y: 12, width: 7, height: 28, rx: 2, fill: WHITE }));
    const flames = lit > 0 ? [[110, 12], ...order.map((x) => [x, 30])].map(([x, y], i) => h('div', { key: 'f' + i, style: Object.assign({}, FLAME, { left: (x - 5.5) * k, top: (y - 19) * k, width: 11 * k, height: 19 * k, animation: fx ? `mmFlick ${1.6 + (i % 4) * 0.35}s ease-in-out ${-i * 0.4}s infinite` : 'none' }) })) : [];
    return h('div', { 'data-w': 'hanukkiah', 'data-lit': lit, style: { position: 'relative', width: w, height: 200 * k, flex: 'none' } },
      lit > 0 ? h('div', { key: 'glow', style: { position: 'absolute', left: -20 * k, right: -20 * k, top: -46 * k, height: 150 * k, background: 'radial-gradient(ellipse closest-side, rgba(255,196,90,.2), rgba(255,196,90,0))', animation: fx ? 'fstGlow 4s ease-in-out infinite' : 'none' } }) : null,
      h('svg', { key: 's', viewBox: '0 0 220 200', width: w, height: 200 * k, style: { position: 'absolute', left: 0, top: 0, display: 'block', overflow: 'visible' } }, parts), flames);
  };

  // ---- the tree: three tiers with snow on their edges, a garland, coloured lights, a star and gifts under it ----
  // each tier: colour, apex y, half width, bottom y; its bottom edge hangs in four scallops (where the snow lies)
  const TIERS = [['#1c7f47', 112, 76, 254], ['#249a57', 64, 58, 188], ['#30b566', 24, 42, 124]].map(([c, a, hw, y]) => {
    const R = 100 + hw, L = 100 - hw, m1 = 100 + hw / 2, m2 = 100 - hw / 2;
    const half = `Q${(R + m1) / 2} ${y + 12} ${m1} ${y - 2} Q${(m1 + 100) / 2} ${y + 13} 100 ${y}`, edge = `M${R} ${y} ${half} Q${(100 + m2) / 2} ${y + 13} ${m2} ${y - 2} Q${(m2 + L) / 2} ${y + 12} ${L} ${y}`;
    return [c, `M100 ${a} L${edge.slice(1)} Z`, `M100 ${a} L${R} ${y} ${half} Z`, edge];
  });
  const TREE_LIGHTS = [[86, 96, RED], [117, 108, BLUE], [72, 158, GOLD], [104, 150, RED], [133, 168, WHITE], [58, 226, BLUE], [92, 218, GOLD], [125, 232, RED], [152, 224, PINK]];
  /** A 200×300 tree scaled to `w` px wide, two gifts at its foot on a little drift of snow. */
  const Tree = ({ w = 200, fx = true }) => {
    const k = w / 200, parts = [h('rect', { key: 'trunk', x: 90, y: 250, width: 20, height: 34, fill: '#7a4a22' })];
    TIERS.forEach(([c, d, shade, edge], i) => parts.push(P(d, c, { key: 't' + i }), P(shade, 'rgba(2,22,30,.2)', { key: 's' + i }),
      P(edge, 'none', { key: 'e' + i, stroke: WHITE, strokeWidth: 5.5, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.92 })));
    parts.push(P('M62 152 Q100 176 143 148', 'none', { key: 'g1', stroke: GOLD, strokeWidth: 2.6, strokeLinecap: 'round', opacity: 0.9 }), P('M46 216 Q100 244 158 210', 'none', { key: 'g2', stroke: GOLD, strokeWidth: 2.6, strokeLinecap: 'round', opacity: 0.9 }),
      P('M2 296 Q40 272 100 280 Q160 270 198 296 Z', '#e9f1ff', { key: 'drift', opacity: 0.92 }), P(star5(100, 20, 19, 8), GOLD, { key: 'star', stroke: GOLD_L, strokeWidth: 1.5, strokeLinejoin: 'round' }));
    return h('div', { 'data-w': 'tree', style: { position: 'relative', width: w, height: 300 * k, flex: 'none' } },
      h('div', { key: 'halo', style: { position: 'absolute', left: 70 * k, top: -10 * k, width: 60 * k, height: 60 * k, borderRadius: '50%', background: 'radial-gradient(circle closest-side, rgba(255,214,110,.55), rgba(255,214,110,0))', animation: fx ? 'fstGlow 3.2s ease-in-out infinite' : 'none' } }),
      h('svg', { key: 's', viewBox: '0 0 200 300', width: w, height: 300 * k, style: { position: 'absolute', left: 0, top: 0, display: 'block', overflow: 'visible' } }, parts),
      TREE_LIGHTS.map(([x, y, c], i) => h('div', { key: 'o' + i, style: { position: 'absolute', left: (x - 5.5) * k, top: (y - 5.5) * k, width: 11 * k, height: 11 * k, borderRadius: '50%', background: `radial-gradient(circle at 35% 30%, #fff 0%, ${c} 45%)`, boxShadow: `0 0 9px 2px ${c}99`, animation: fx ? `fstGlow ${2.4 + (i % 4) * 0.6}s ease-in-out ${-i * 0.7}s infinite` : 'none' } })),
      h('div', { key: 'g1', style: { position: 'absolute', left: -14 * k, top: 222 * k } }, h(Icon, { k: 'gift', s: 76 * k, c: RED, c2: GOLD })),
      h('div', { key: 'g2', style: { position: 'absolute', left: 138 * k, top: 240 * k } }, h(Icon, { k: 'gift', s: 58 * k, c: '#3f7fe0', c2: WHITE })));
  };

  /** The hanukkiah's corner: it stands on a drift of snow with two sufganiyot and a dreidel that rocks on its tip. */
  const Table = ({ w = 220, lit = 8, fx = true }) => {
    const k = w / 220;
    return h('div', { 'data-w': 'festive-table', style: { position: 'relative', width: w, height: 236 * k, flex: 'none' } },
      h('svg', { key: 'drift', viewBox: '0 0 220 40', width: w, height: 40 * k, style: { position: 'absolute', left: 0, bottom: 0, display: 'block', overflow: 'visible' } }, P('M2 38 Q44 12 110 20 Q176 10 218 38 Z', '#e9f1ff', { opacity: 0.92 })),
      h('div', { key: 'm', style: { position: 'absolute', left: 8 * k, top: 6 * k } }, h(Hanukkiah, { w: 204 * k, lit, fx })),
      h('div', { key: 's1', style: { position: 'absolute', left: 4 * k, top: 170 * k } }, h(Icon, { k: 'sufganiya', s: 60 * k })),
      h('div', { key: 's2', style: { position: 'absolute', left: 46 * k, top: 184 * k } }, h(Icon, { k: 'sufganiya', s: 50 * k })),
      h('div', { key: 'd', style: { position: 'absolute', left: 162 * k, top: 162 * k, transformOrigin: '50% 94%', animation: fx ? 'fstRock 3.6s ease-in-out infinite alternate' : 'none' } }, h(Icon, { k: 'dreidel', s: 64 * k })));
  };

  /** Snow settled on a panel's top edge: a white cap `w` px wide with a few drips (the panel's corners are round, so it
   *  stops short of them). */
  const SnowCap = ({ w }) => {
    const n = Math.max(4, Math.round(w / 52)), sw = w / n; let d = `M0 12 Q${(w * 0.02).toFixed(1)} 0 ${(w * 0.06).toFixed(1)} 2 L${(w * 0.94).toFixed(1)} 2 Q${(w * 0.98).toFixed(1)} 0 ${w} 12 `;
    for (let i = n - 1; i >= 0; i--) { const x1 = (i + 1) * sw, x0 = i * sw, dip = 13 + ((i * 7) % 4) * 4; d += `Q${(x1 - sw * 0.25).toFixed(1)} ${dip + 8} ${(x1 - sw * 0.5).toFixed(1)} ${dip} Q${(x0 + sw * 0.25).toFixed(1)} ${dip - 9} ${x0.toFixed(1)} 12 `; }
    return h('svg', { width: w, height: 30, viewBox: `0 0 ${w} 30`, style: { display: 'block', overflow: 'visible' } }, P(d + 'Z', '#f1f6ff', { opacity: 0.95 }), P(`M${(w * 0.06).toFixed(1)} 4.5 L${(w * 0.94).toFixed(1)} 4.5`, 'none', { stroke: '#fff', strokeWidth: 2.5, strokeLinecap: 'round' }));
  };

  // ---- the holiday's full screen: its things float up like lanterns ---------------------------------------
  const FLOAT = [['dreidel', BLUE], ['sufganiya'], ['gift', RED, GOLD], ['ball', GOLD], ['candle', BLUE], ['tree'], ['star', GOLD], ['ball', RED], ['dreidel', '#7c8cff'], ['gift', '#3f7fe0', WHITE], ['sufganiya'], ['candle', PINK], ['flake', WHITE], ['ball', BLUE], ['tree'], ['star', GOLD_L]];
  /** The elements for the full screen's scene (overlays.js OccasionMoment): 16 small pictures rising, each on its own path.
   *  Between x0 and x1 (the words' side) they are smaller and faint, so nothing competes with the greeting. */
  const floaters = (x0, x1) => FLOAT.map(([k, c, c2], i) => {
    const x = ((i * 137.5 + 40) % 1840), dur = 17 + ((i * 7) % 10), back = x + 90 > x0 && x < x1, sz = back ? 40 + ((i * 29) % 24) : 54 + ((i * 29) % 44);
    return h('div', { key: 'ff' + i, style: { position: 'absolute', left: x, top: 1110, opacity: 0, willChange: 'transform,opacity', '--r': ((i % 5) - 2) * 14 + 'deg', '--o': back ? 0.22 : 0.9, animation: `fstFloat ${dur}s linear ${-((i * 3.7) % dur)}s infinite` } }, h(Icon, { k, c, c2, s: sz }));
  });

  return { Snow, Lights, Hanukkiah, Tree, Table, SnowCap, Icon, floaters, candles, candleLine };
};
