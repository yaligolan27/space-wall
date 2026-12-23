// A delegation from abroad at the office: the wall greets its country. On the home wall the two flags fly on poles beside
// the greeting (the host's on the viewer's left, as protocol has it) under a garland of marigolds; every few minutes the
// greeting takes the whole screen: the night side of the Earth from orbit, both countries in view and a line of light
// between them. India is the first country drawn here; another one is an entry in COUNTRIES (its flag, its words, where
// it is on its picture of the Earth: scripts/build-guest-earth.py) and nothing else.
//
// Who is hosted (window.wallGuests, shared with the remote, no React):
//   1. the remote's button: it keeps a marker page in the decoration layer (design.decor), `<div data-guest="in">`, which
//      the wall reads and never draws ("off": no guest, even on a planned day). The server needs no change for it.
//      (The same slot as the remote's "חג אורים ושלג" and the agent's decorations: one of them at a time.)
//   2. a visit planned here (VISITS, days in Israel time): the wall dresses itself on those days and undresses after.
//   3. ?host=in on the wall's address shows it anywhere (demos); ?host=0 never.
//
// Light, like festive.js: every picture is drawn once; what moves is small elements animated on transform and opacity
// only, and the flags' cloth: one small WebGL picture shared by every flag (without WebGL, two small 2D canvases). With
// effects off everything stands still.
window.wallGuests = (() => {
  const COUNTRIES = {
    // lang: while this delegation is hosted the whole wall is in that language (wall.js guestLang), whatever the remote's switch says
    in: { he: 'הודו', en: 'India', lang: 'en', fromHe: 'משלחת מהודו', fromEn: 'Delegation of India', toHe: 'למשלחת מהודו',
      // the full-screen greeting's picture and where the two countries are on it (stage pixels, printed by the script)
      earth: '/space-wall/assets/guests/earth-in.jpg', sky: { host: [576, 911], guest: [1344, 911] } },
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
  const TIRO = "'Tiro Devanagari Hindi','Heebo',serif";      // a book face drawn for Hindi and Latin together
  const SAFFRON = '#FF671F', GREEN = '#046A38', NAVY = '#06038D', IL_BLUE = '#0038B8', GOLD = '#f2c14e';
  const f1 = (v) => (Math.round(v * 10) / 10).toString();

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
  // The cloth itself: a mesh in WebGL whose folds run down the fly and lean a little, lit as satin. One small context
  // draws every flag in turn and each flag copies its picture; false when the screen has no WebGL (then the 2D cloth).
  let clothGL = null;
  const CLOTH_FN = `
    float fold(vec2 p, float t){ float a=.115*smoothstep(-.12,.95,p.x); return a*(sin(7.2*p.x-1.5*t+1.1*p.y)+.42*sin(12.6*p.x-2.3*t-1.7*p.y+1.)+.16*sin(3.*p.x+5.*p.y-1.1*t)); }`;
  const makeCloth = () => {
    try {
      const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
      if (!gl) return false;
      const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, `precision highp float; attribute vec2 p; uniform float t,ratio,pad; varying vec2 q; ${CLOTH_FN}
        void main(){ q=p; vec2 s=vec2(p.x*ratio,p.y); float z=fold(p,t); float x=s.x*.975-.10*z*p.x, y=s.y+.34*z+.022*p.x*p.x;
          gl_Position=vec4(2.*x/ratio-1., 1.-2.*(y+pad)/(1.+2.*pad), 0., 1.); }`));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float; varying vec2 q; uniform float t,ratio; uniform sampler2D art; ${CLOTH_FN}
        void main(){ float e=.004, z=fold(q,t); vec3 n=normalize(vec3(-(fold(q+vec2(e,0.),t)-z)/(e*ratio)*1.15, -(fold(q+vec2(0.,e),t)-z)/e, 1.));
          vec3 l=normalize(vec3(-.55,-.45,.8)); float d=dot(n,l)/l.z; vec3 c=texture2D(art,q).rgb;
          c*=clamp(.42+.58*d,.58,1.05); float s=pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),34.); c+=vec3(1.,.97,.9)*s*.10;
          c*=1.-.16*smoothstep(.05,0.,q.x); gl_FragColor=vec4(min(c,1.),1.); }`));
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
      gl.useProgram(pr);
      const NX = 72, NY = 10, v = [];
      for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const a = x / NX, b = (x + 1) / NX, c = y / NY, d = (y + 1) / NY; v.push(a, c, b, c, a, d, a, d, b, c, b, d); }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const U = {}; ['t', 'ratio', 'pad'].forEach((n) => { U[n] = gl.getUniformLocation(pr, n); });
      const tex = {}; gl.clearColor(0, 0, 0, 0);
      return { ok: () => !gl.isContextLost(),
        /** Flag `code` as it is at `t`, w×hh canvas pixels with `pad` above and below, drawn onto the 2D context g. */
        draw(g, code, art, w, hh, pad, t) {
          if (cv.width < w || cv.height < hh + 2 * pad) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, hh + 2 * pad); }
          if (!tex[code] || tex[code].art !== art) {
            if (tex[code]) gl.deleteTexture(tex[code].id);
            tex[code] = { art, id: gl.createTexture() }; gl.bindTexture(gl.TEXTURE_2D, tex[code].id);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
            [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
          }
          gl.bindTexture(gl.TEXTURE_2D, tex[code].id); const H2 = hh + 2 * pad;
          gl.viewport(0, cv.height - H2, w, H2); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.uniform1f(U.t, t); gl.uniform1f(U.ratio, w / hh); gl.uniform1f(U.pad, pad / hh);
          gl.drawArrays(gl.TRIANGLES, 0, NX * NY * 6);
          g.clearRect(0, 0, w, H2); g.drawImage(cv, 0, 0, w, H2, 0, 0, w, H2);
        } };
    } catch (e) { return false; }
  };
  /** A flag `H` px high whose cloth waves away from its hoist (the left edge): column by column the picture rides a wave
   *  that grows toward the fly, and each fold is shaded by its slope. With effects off it hangs in one still fold. */
  const Flag = ({ code, H = 110, fx = true }) => {
    const ref = React.useRef(null);
    const W = Math.round(H * (FLAGS[code] || FLAGS.il).ratio), PAD = Math.ceil(H * 0.13);
    React.useEffect(() => {
      const cv = ref.current, g = cv && cv.getContext('2d');
      if (!g) return undefined;
      const w = W * SCALE, hh = H * SCALE, pad = PAD * SCALE, STEP = 2, amp = H * SCALE * 0.052, k = 2 * Math.PI * 1.15 / w, seed = code === 'il' ? 0 : 1.9;
      let done = false;
      const draw = (t) => {
        if (fx && !cv.offsetParent) return;                    // not on screen (the home wall under a full-screen moment)
        const art = flagArt(code, w, hh);
        if (!art) return;
        if (clothGL === null) clothGL = makeCloth();
        if (clothGL && !clothGL.ok()) clothGL = false;
        if (clothGL) { clothGL.draw(g, code, art, w, hh, pad, t + seed); done = true; return; }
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
  const TONES = [['#cf5410', '#ec7a1c', '#f79a3c'], ['#d98a12', '#f0ae2e', '#f8cb62'], ['#b9430c', '#dd6614', '#ee8a2e']], SHADE = ['#7a2b06', '#8f5606', '#6b2205'];
  const LEAF = ['#2c6e3c', '#1f5730'];
  /** A closed ring of `n` round petals around (cx, cy). */
  const scallop = (cx, cy, r, n, rot) => {
    const rr = f1(2 * r * Math.sin(Math.PI / n) * 0.62); let d = '';
    for (let i = 0; i <= n; i++) { const a = (rot || 0) + i * 2 * Math.PI / n, p = f1(cx + r * Math.cos(a)) + ' ' + f1(cy + r * Math.sin(a)); d += i ? `A${rr} ${rr} 0 0 1 ${p}` : `M${p}`; }
    return d + 'Z';
  };
  /** A marigold seen from the front: a full head of ruffled petals, darker outside and deeper between the rings. */
  const flower = (cx, cy, r, t) => { const c = TONES[t % TONES.length];
    return `<path d="${scallop(cx, cy + r * 0.07, r * 1.02, 13, 0.1)}" fill="${SHADE[t % TONES.length]}"/><path d="${scallop(cx, cy, r * 0.95, 13, 0)}" fill="${c[0]}"/><path d="${scallop(cx, cy + r * 0.03, r * 0.79, 11, 0.3)}" fill="${SHADE[t % TONES.length]}" opacity=".4"/><path d="${scallop(cx, cy, r * 0.74, 11, 0.3)}" fill="${c[1]}"/>`
      + `<path d="${scallop(cx, cy + r * 0.02, r * 0.55, 8, 0.1)}" fill="${c[0]}" opacity=".55"/><path d="${scallop(cx, cy - r * 0.02, r * 0.5, 8, 0.1)}" fill="${c[2]}"/><path d="${scallop(cx, cy, r * 0.25, 6, 0.4)}" fill="${c[1]}"/>`; };
  /** A mango leaf hanging from (x, y), `len` long, turned `rot` degrees. */
  const leaf = (x, y, len, rot, k) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot})"><path d="M0 0C${f1(len * 0.26)} ${f1(len * 0.3)} ${f1(len * 0.22)} ${f1(len * 0.72)} 0 ${len}C${f1(-len * 0.22)} ${f1(len * 0.72)} ${f1(-len * 0.26)} ${f1(len * 0.3)} 0 0Z" fill="${LEAF[k % 2]}"/><path d="M0 ${f1(len * 0.12)}V${f1(len * 0.86)}" stroke="#8cc79a" stroke-width="0.8" opacity=".45" fill="none"/></g>`;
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

  /** A flag on its pole, `pole` px high: a brass staff with a turned finial, the cloth flying from its top to the right
   *  (`dir` -1: the whole picture mirrored, both flags here read the same either way), standing on a round brass foot. */
  const BRASS = 'linear-gradient(90deg, #5d4517, #b98d3c 22%, #ffeebd 44%, #cda04a 62%, #6f5319)';
  const FlagPole = ({ code, H = 110, pole = 300, fx = true, dir = 1, foot = true }) => {
    const id = React.useRef('gstBrass' + ++gradN).current;
    const W = Math.round(H * (FLAGS[code] || FLAGS.il).ratio), pw = Math.max(5, Math.round(H / 24)), fw = pw * 13, u = pw;
    return h('div', { 'data-w': 'flagpole', style: { position: 'relative', width: W + pw + 4, height: pole, flex: 'none', transform: dir < 0 ? 'scaleX(-1)' : 'none' } },
      h('div', { key: 'p', style: { position: 'absolute', left: 0, top: u * 3.4, width: pw, bottom: foot ? u * 1.4 : 0, background: BRASS } }),
      h('div', { key: 'f', style: { position: 'absolute', left: u / 2 - u * 1.5, top: 0 } }, h('svg', { width: u * 3, height: u * 4.2, viewBox: '0 0 30 42', style: { display: 'block' }, dangerouslySetInnerHTML: { __html:
        `<defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="#6a4f19"/><stop offset=".4" stop-color="#ffeebd"/><stop offset=".65" stop-color="#d0a24b"/><stop offset="1" stop-color="#6a4f19"/></linearGradient></defs><path d="M15 0C17 7 23 12 23 19C23 25 19 28 15 28C11 28 7 25 7 19C7 12 13 7 15 0Z" fill="url(#${id})"/><rect x="8" y="28.5" width="14" height="3.4" rx="1.7" fill="url(#${id})"/><rect x="10.5" y="32.5" width="9" height="9" fill="url(#${id})"/>` } })),
      h('div', { key: 'c', style: { position: 'absolute', left: pw - 0.5, top: u * 4.6 } }, h(Flag, { code, H, fx })),
      foot ? h('div', { key: 'm', style: { position: 'absolute', left: u / 2 - fw / 2, bottom: 0, width: fw, height: u * 3 } },
        h('div', { style: { position: 'absolute', left: fw * 0.36, right: fw * 0.36, top: 0, height: u * 1.6, borderRadius: `${u}px ${u}px 0 0`, background: BRASS } }),
        h('div', { style: { position: 'absolute', left: 0, right: 0, bottom: 0, height: u * 1.7, borderRadius: '50% 50% 18% 18% / 90% 90% 20% 20%', background: BRASS, boxShadow: '0 6px 14px rgba(0,0,0,.5)' } })) : null);
  };

  // ---- the word in Hindi, as a drawn outline (Tiro Devanagari Hindi, SIL Open Font License): the same on every screen,
  // with no Devanagari font to load: namaste "नमस्ते" -----------------------------------------------------------------
  const HINDI = {
    namaste: { box: [-28, -911, 2206, 931], d: 'M598 -545H481L483 10H473L393 -42L395 -293H219Q219 -235 213 -212Q207 -189 184 -189Q163 -189 139 -202Q115 -215 94 -236Q74 -257 61 -282Q48 -307 48 -330Q48 -358 70 -364Q93 -371 132 -371Q150 -371 191 -370Q232 -370 286 -368Q339 -367 395 -366L397 -545H6L-28 -610V-620H564L598 -555ZM648 -310H702L703 -545H576L542 -610V-620H1176L1210 -555V-545H1093L1095 10H1085L1005 -42L1006 -235H787V-163Q787 -138 764 -138Q749 -138 726 -154Q702 -169 678 -193Q655 -217 639 -242Q623 -268 623 -287Q623 -296 629 -303Q635 -310 648 -310ZM1009 -545H785L786 -310H1007ZM1498 20H1488L1311 -196Q1262 -257 1245 -289Q1228 -321 1228 -340Q1228 -358 1240 -366Q1251 -374 1278 -374Q1293 -374 1320 -372Q1347 -370 1365 -368Q1370 -393 1372 -426Q1373 -458 1373 -482Q1373 -499 1372 -516Q1372 -532 1371 -545H1188L1154 -610V-620H2144L2178 -555V-545H2061L2063 10H2053L1973 -42L1975 -360H1846Q1773 -360 1738 -328Q1702 -295 1702 -248Q1702 -226 1708 -206Q1715 -186 1730 -162Q1746 -138 1774 -106Q1801 -73 1843 -25L1800 10H1790Q1719 -82 1672 -156Q1648 -193 1637 -228Q1615 -224 1599 -224Q1571 -224 1528 -236Q1485 -247 1426 -293Q1415 -272 1394 -258Q1374 -243 1341 -237L1549 -22ZM1583 -545H1452Q1454 -525 1454 -502Q1455 -478 1455 -465Q1455 -434 1452 -399Q1450 -364 1441 -333Q1468 -318 1506 -310Q1545 -301 1573 -301Q1597 -301 1618 -307Q1622 -308 1626 -309Q1631 -372 1683 -402Q1740 -435 1835 -435H1976L1977 -545ZM1662 -893 1663 -900Q1702 -907 1730 -909Q1758 -911 1767 -911Q1818 -911 1862 -873Q1906 -835 1951 -766Q1996 -698 2049 -608H1995Q1947 -691 1914 -736Q1882 -782 1857 -800Q1832 -819 1804 -819Q1788 -819 1760 -816Q1731 -813 1708 -808Z' },
  };
  // A gradient's id is its own on every element: one in a hidden part of the page (the home wall under a full-screen
  // moment) paints nothing for the others.
  let gradN = 0;
  const FOIL = [[0, '#fff3cf'], [0.38, '#eec56f'], [0.62, '#c9963c'], [1, '#f6dc9c']];      // gold leaf, lit from above
  /** One of the Hindi lines, `s` px high. */
  const Hindi = ({ k, s, fill = GOLD, glow }) => { const id = React.useRef('gstFoil' + ++gradN).current, t = HINDI[k], [x, y, w, hh] = t.box;
    return h('svg', { viewBox: `${x} ${y} ${w} ${hh}`, width: Math.round(s * w / hh), height: s, 'aria-label': 'नमस्ते', style: { display: 'block', flex: 'none', overflow: 'visible', filter: glow ? `drop-shadow(0 0 ${glow}px rgba(255,180,90,.45))` : 'none' } },
      h('defs', null, h('linearGradient', { id, x1: 0, y1: 0, x2: 0.25, y2: 1 }, FOIL.map(([o, c]) => h('stop', { key: o, offset: o, stopColor: c })))),
      h('path', { d: t.d, fill: fill === 'foil' ? `url(#${id})` : fill })); };

  // ---- the greeting card under the emblem: an engraved plate ------------------------------------------------
  const Card = ({ code, fx = true }) => {
    const C = COUNTRIES[code], en = EN();
    return h('div', { 'data-w': 'guest', style: { flex: 'none', alignSelf: 'center', position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: 30, height: 112, padding: '0 40px', borderRadius: 6, background: 'linear-gradient(180deg, #10214a, #091531)', border: '1px solid rgba(226,184,102,.75)', boxShadow: '0 20px 50px rgba(0,0,0,.4), inset 0 0 0 5px #0b1838, inset 0 0 0 6px rgba(226,184,102,.35)', animation: 'rise 1.2s ease both' } },
      h(Hindi, { k: 'namaste', s: 50, fill: 'foil' }),
      h('span', { style: { width: 1, height: 56, background: 'rgba(226,184,102,.5)', flex: 'none' } }),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6, whiteSpace: 'nowrap', textAlign: 'start' } },
        h('span', { style: { fontFamily: en ? TIRO : 'inherit', fontSize: en ? 37 : 34, fontWeight: en ? 400 : 700, lineHeight: '42px', color: '#fff' } }, tr('ברוכים הבאים', 'Welcome')),
        h('span', { style: { fontFamily: en ? TIRO : 'inherit', fontSize: 21, lineHeight: '26px', color: '#eed8a6' } }, tr(C.toHe, 'to the delegation from ' + C.en))));
  };

  // ---- the greeting on the whole screen --------------------------------------------------------------------
  /** The line of light from the host's country to the guests', over the curve of the Earth, and the craft on its way. */
  const Bridge = ({ sky, fx, en, C }) => {
    const [[x1, y1], [x2, y2]] = [sky.host, sky.guest], top = Math.min(y1, y2) - 176;
    const d = `M${x1} ${y1}C${f1(x1 + (x2 - x1) * 0.24)} ${top} ${f1(x1 + (x2 - x1) * 0.76)} ${top} ${x2} ${y2}`;
    const place = (x, y, key, delay) => h('g', { key, style: { animation: `wlIn 1s ease ${delay}s both` } },
      h('circle', { cx: x, cy: y, r: 26, fill: 'url(#gstPt)' }), h('circle', { cx: x, cy: y, r: 5, fill: '#fff6dc' }),
      fx ? h('circle', { cx: x, cy: y, r: 13, fill: 'none', stroke: '#ffdf9a', strokeWidth: 1.6, style: { transformBox: 'fill-box', transformOrigin: 'center', animation: 'ping 4s ease-out infinite' } }) : null);
    const name = (x, y, t, key) => h('text', { key, x, y: y + 48, textAnchor: 'middle', fill: '#fff', style: { fontFamily: en ? TIRO : 'Heebo', fontSize: 30, animation: 'wlIn 1s ease 3.4s both', paintOrder: 'stroke', stroke: 'rgba(4,10,28,.85)', strokeWidth: 4, strokeLinejoin: 'round' } }, t);
    return h('svg', { width: 1920, height: 1080, viewBox: '0 0 1920 1080', style: { position: 'absolute', inset: 0, direction: 'ltr' } },
      h('defs', null,
        h('radialGradient', { id: 'gstPt' }, h('stop', { offset: 0, stopColor: '#ffdc93', stopOpacity: 0.85 }), h('stop', { offset: 1, stopColor: '#ffb84d', stopOpacity: 0 })),
        h('linearGradient', { id: 'gstLn', gradientUnits: 'userSpaceOnUse', x1, y1: 0, x2, y2: 0 }, h('stop', { offset: 0, stopColor: '#ffd98a' }), h('stop', { offset: 0.5, stopColor: '#fff6df' }), h('stop', { offset: 1, stopColor: '#ffd98a' }))),
      [['w', 12, 0.13], ['l', 2.6, 1]].map(([key, w, o]) => h('path', { key, d, pathLength: 100, fill: 'none', stroke: 'url(#gstLn)', strokeWidth: w, strokeLinecap: 'round', opacity: o, strokeDasharray: '100 100', style: { animation: 'gstDraw 2.2s cubic-bezier(.45,0,.2,1) 1.5s both' } })),
      place(x1, y1, 'a', 1.1), place(x2, y2, 'b', 3.3), name(x1, y1, tr('ישראל', 'Israel'), 'na'), name(x2, y2, tr(C.he, C.en), 'nb'),
      fx ? h('g', { key: 'c', style: { offsetPath: `path("${d}")`, offsetRotate: '0deg', animation: 'gstFly 9s cubic-bezier(.4,0,.6,1) 4s infinite both' } }, h('circle', { r: 20, fill: 'url(#gstPt)' }), h('circle', { r: 4.2, fill: '#fff' })) : null);
  };
  const Moment = ({ code, fx = true }) => {
    const C = COUNTRIES[code], en = EN(), kids = [];
    kids.push(h('div', { key: 'bg', style: { position: 'absolute', inset: 0, background: `#030714 url(${C.earth}) 50% 50%/cover no-repeat`, animation: 'gstEarth 3.2s cubic-bezier(.16,1,.3,1) both' } }));
    const stars = [];
    for (let i = 0; i < 46; i++) { const y = (i * 97.3 + (i % 5) * 31) % 600, x = (i * 211.7) % 1920, s = i % 9 ? (i % 3 ? 1.6 : 2.2) : 3.2;
      stars.push(h('span', { key: i, style: { position: 'absolute', left: x, top: y, width: s, height: s, borderRadius: '50%', background: '#e9f1ff', opacity: 0.45, animation: fx && i % 9 === 0 ? `twinkle ${4 + (i % 4)}s ease-in-out ${-(i * 0.7)}s infinite` : 'none' } })); }
    kids.push(h('div', { key: 'stars', style: { position: 'absolute', inset: 0 } }, stars));
    kids.push(h(Bridge, { key: 'bridge', sky: C.sky, fx, en, C }));
    // the two flags, the host's on the viewer's left, flying toward the words
    kids.push(h('div', { key: 'fl', style: { position: 'absolute', left: 96, bottom: -30, animation: 'rise 1.4s cubic-bezier(.16,1,.3,1) .4s both' } }, h(FlagPole, { code: 'il', H: 224, pole: 960, fx, foot: false })));
    kids.push(h('div', { key: 'fr', style: { position: 'absolute', right: 96, bottom: -30, animation: 'rise 1.4s cubic-bezier(.16,1,.3,1) .4s both' } }, h(FlagPole, { code, H: 224, pole: 960, fx, dir: -1, foot: false })));
    // the words, each line at its own height: on the lobby's 3×3 wall of TVs the seams between the screens cross the
    // stage at 360 and 720, and no line of words lies on one (the flags' emblems stand clear of them too)
    const line = (key, top, anim, el) => h('div', { key, style: { position: 'absolute', left: 430, right: 430, top, display: 'flex', justifyContent: 'center', alignItems: 'center', animation: anim } }, el);
    const face = en ? TIRO : 'inherit';
    kids.push(h('div', { key: 'words', dir: en ? 'ltr' : 'rtl', style: { position: 'absolute', inset: 0, textAlign: 'center' } },
      line('br', 66, 'wlIn 1.6s ease .5s both', h('div', { style: { display: 'flex', alignItems: 'center', gap: 16 } },
        h('img', { src: '/space-wall/assets/emblem-3d.png', alt: '', style: { width: 76, height: 76 } }),
        h('div', { style: { display: 'flex', flexDirection: 'column', textAlign: 'start', gap: 2 } },
          h('span', { style: { fontFamily: face, fontSize: 28, lineHeight: '34px', fontWeight: en ? 400 : 700, color: '#fff' } }, tr('מנהלת החלל', 'Space Program Office')),
          h('span', { style: { fontFamily: face, fontSize: 20, lineHeight: '26px', color: '#a9c0e6' } }, tr('מדינת ישראל', 'State of Israel'))))),
      line('nm', 206, 'rise 1.2s cubic-bezier(.16,1,.3,1) .8s both', h(Hindi, { k: 'namaste', s: 134, fill: 'foil', glow: 22 })),
      line('hd', 384, 'rise 1.1s cubic-bezier(.16,1,.3,1) 1.2s both', h('span', { style: { fontFamily: face, fontSize: en ? 46 : 48, lineHeight: '58px', color: '#eed8a6', whiteSpace: 'nowrap' } }, tr('ברוכים הבאים', 'It is our honour to welcome'))),
      line('sb', 446, 'rise 1.1s cubic-bezier(.16,1,.3,1) 1.4s both', h('span', { style: { fontFamily: face, fontSize: en ? 94 : 112, lineHeight: '124px', fontWeight: en ? 400 : 700, letterSpacing: en ? '-.01em' : 0, color: '#fff', whiteSpace: 'nowrap', textShadow: '0 4px 30px rgba(0,0,0,.5)' } }, tr(C.toHe, 'the delegation from ' + C.en)))));
    return h('div', { 'data-w': 'guest-moment', style: { position: 'absolute', inset: 0, zIndex: 50, overflow: 'hidden', background: '#030714', animation: 'ovIn .9s ease both', direction: en ? 'ltr' : 'rtl', fontFamily: 'Heebo, sans-serif', color: '#e6f1ff' } }, kids);
  };

  return { COUNTRIES, FLAGS, Flag, FlagPole, Garland, Hindi, Card, Moment };
};
