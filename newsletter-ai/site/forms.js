// The forms of "השבוע בבינה": what the grains become for each story. A form is only places: for every grain a point in a
// box of about -1..1 (x right, y up, z towards the reader), a size, and its turn to light up. The count is the content:
// 435 seats are 435 seats, and issue.js lights the ones the story says. newsletter-ai/README.md lists them for writers.
//
//   FORMS.make('seats', 22000, { of: 435 })  ->  { p, d, m, yaw, pitch, zoom, mode }
//   p  place, 3 a grain      d  size, turn (lights when the light reaches it; 2 never, -1 always), phase, kind
//   m  movement, 3 a grain   mode 1: the grain waits at place + movement until its turn, 0: it sways by that much,
//                            2: it turns around the point (m.x, m.y) at the speed m.z, as a turbine's blades do
globalThis.FORMS = (function () {
  const PI = Math.PI, TAU = PI * 2, { sin, cos, sqrt, abs, min, max, floor, round, pow, hypot, atan2 } = Math;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => min(b, max(a, x));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const seedOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const shuffled = (n, r) => { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /** Each item's turn, 1/n .. 1, in a random or a given order. */
  const turns = (order) => { const t = new Float32Array(order.length); order.forEach((k, i) => { t[k] = (i + 1) / order.length; }); return t; };

  /** Fills n grains from weighted parts: [weight, (r, i, n) => [x, y, z, size, turn, phase, kind, mx, my, mz]]. */
  function fill(n, r, parts) {
    const p = new Float32Array(n * 3), d = new Float32Array(n * 4), m = new Float32Array(n * 3), sum = parts.reduce((s, q) => s + q[0], 0);
    let i = 0, acc = 0;
    for (const [w, f] of parts) {
      acc += w; const from = i, end = round(acc / sum * n), k = end - from;
      for (; i < end; i++) { const g = f(r, i - from, k); if (!g) continue; p.set([g[0], g[1], g[2] || 0], i * 3); d.set([g[3] ?? 1, g[4] ?? 2, g[5] || 0, g[6] || 0], i * 4); m.set([g[7] || 0, g[8] || 0, g[9] || 0], i * 3); }
    }
    return { p, d, m };
  }
  // ---- small shapes: each returns a point, [x, y] or [x, y, z]
  const disc = (r, R) => { const a = r() * TAU, q = sqrt(r()) * R; return [cos(a) * q, sin(a) * q]; };
  const gauss = (r) => sqrt(-2 * Math.log(max(1e-6, r()))) * cos(TAU * r());
  const along = (pts, r, w = 0) => { const L = pts.len ||= pts.reduce((s, q, i) => (i ? s.concat(s[i - 1] + hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1], (q[2] || 0) - (pts[i - 1][2] || 0))) : [0]), []); const u = r() * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < u) i++; const t = (u - L[i - 1]) / (L[i] - L[i - 1] || 1), a = pts[i - 1], b = pts[i]; return [lerp(a[0], b[0], t) + (r() - .5) * w, lerp(a[1], b[1], t) + (r() - .5) * w, lerp(a[2] || 0, b[2] || 0, t) + (r() - .5) * w, u / L[L.length - 1]]; };
  const roundRect = (w, h, q, n = 10) => { const o = []; for (const [cx, cy, a0] of [[w - q, h - q, 0], [q - w, h - q, PI / 2], [q - w, q - h, PI], [w - q, q - h, PI * 1.5]]) for (let i = 0; i <= n; i++) o.push([cx + cos(a0 + i / n * PI / 2) * q, cy + sin(a0 + i / n * PI / 2) * q]); o.push(o[0].slice()); return o; };
  const area = (poly, r) => { // a point inside a small polygon (rejection)
    if (!poly.box) { const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]); poly.box = [min(...xs), min(...ys), max(...xs), max(...ys)]; }
    const [x0, y0, x1, y1] = poly.box;
    for (let k = 0; k < 40; k++) { const x = lerp(x0, x1, r()), y = lerp(y0, y1, r()); let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > y) !== (poly[j][1] > y) && x < (poly[j][0] - poly[i][0]) * (y - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; if (c) return [x, y]; }
    return poly[0];
  };

  const F = {};

  /** The curves y² = x³ - x + b side by side as a sheet; the one with b = 1/4 is lit, and on it true solutions in fractions. */
  F.curve = (n, o, r) => {
    const roots = (c) => { const D = 4 - 27 * c * c; if (D < 0) { const s = sqrt(c * c / 4 - 1 / 27), k = (x) => Math.cbrt(x); return [k(-c / 2 + s) + k(-c / 2 - s)]; } const t = Math.acos(clamp(-c / 2 * sqrt(27), -1, 1)) / 3, m = 2 / sqrt(3); return [m * cos(t), m * cos(t - TAU / 3), m * cos(t + TAU / 3)]; };
    const at = (x, y, b) => [(x - .28) / 1.62, y / 2.35, (b - .25) * .92];
    // multiples of (0,0) on y² + y = x³ - x, drawn with y shifted by a half. Every x is an exact fraction, and so is its y
    const sols = [0, 1, -1, 1 / 4, -5 / 9, 21 / 25, -20 / 49, 116 / 529, 1357 / 841, -3741 / 3481, 18526 / 16641, 8385 / 98596, -239785 / 2337841, 12551561 / 13608721, -59997896 / 67387681].flatMap((x) => { const y = sqrt(x * x * x - x + .25); return [[x, y], [x, -y]]; });
    const one = (b, w, size, turn) => (q) => { const y = lerp(-2.35, 2.35, q()), c = roots(b(q) - y * y), x = c[floor(q() * c.length)], g = at(x, y, b.last ?? .25); return [g[0] + (q() - .5) * w, g[1] + (q() - .5) * w, g[2], size, turn]; };
    const lines = 27, fam = (q) => { const b = -1.05 + floor(q() * lines) / (lines - 1) * 2.6; fam.last = b; return b; }, mid = () => .25; mid.last = .25;
    return { ...fill(n, r, [[62, one(fam, .004, .82, 2)], [20, one(mid, .012, 1.25, -1)], [18, (q, i, k) => { const j = floor(i / k * sols.length), [dx, dy] = disc(q, .036), g = at(...sols[j], .25); return [g[0] + dx, g[1] + dy, g[2] + .02, 1.5, (floor(j / 2) + 1) / (sols.length / 2)]; }]]), yaw: [-.5, .3], pitch: .2, zoom: .92 };
  };

  /** A hall of racks; each lights whole. */
  F.racks = (n, o, r) => {
    const C = o.of || 100, side = round(sqrt(C)), s = 1.86 / side, w = s * .27, h = s * .52, dz = s * .3, T = turns(shuffled(side * side, r).sort((a, b) => { const q = (k) => hypot((k % side) - side * .62, (floor(k / side) - side + 2.5) * 1.05) + sin(k * 12.9898) * .5; return q(a) - q(b); }));
    const rack = (q) => { const k = floor(q() * side * side); return [((k % side) - (side - 1) / 2) * s, (floor(k / side) - (side - 1) / 2) * s, T[k]]; };
    return { ...fill(n, r, [
      [46, (q) => { const [x, z, t] = rack(q), row = floor(q() * 7); return [x + (q() * 2 - 1) * w * .9, -h + (row + .5) / 7 * h * 2, z + dz, 1.12, t]; }],
      [30, (q) => { const [x, z, t] = rack(q); return [x + (q() * 2 - 1) * w, h, z + (q() * 2 - 1) * dz, .92, t]; }],
      [16, (q) => { const [x, z, t] = rack(q); return [x + w, lerp(-h, h, q()), z + (q() * 2 - 1) * dz, .62, 2]; }],
      [8, (q) => { const a = q() < .5, u = (floor(q() * (side + 1)) - side / 2) * s, v = (q() * 2 - 1) * .95; return a ? [u, -h - .01, v, .5, 2] : [v, -h - .01, u, .5, 2]; }],
    ]), yaw: [.62, .2], pitch: .86, zoom: .93 };
  };

  /** Sheets of paper in the air. */
  F.sheets = (n, o, r) => {
    const C = o.of || 100, col = round(sqrt(C)), T = turns(shuffled(C, r)), w = .074, h = .096;
    const k10 = min(1.5, 10 / col), S = Array.from({ length: C }, (_, k) => { const i = k % col, j = floor(k / col), x = (i - (col - 1) / 2) * .2, y = ((C / col - 1) / 2 - j) * .215, I = i * k10, J = j * k10; return { x, y, z: .2 * sin(I * .62 + J * .45) - .1 * cos(J * .8), a: (r() - .5) * .34, b: .34 * cos(I * .62 + J * .45), t: T[k], f: (I * .07 + J * .11) % 1 }; });   // ten in a row fill the box, and more of them get smaller
    const put = (s, u, v, z, q) => { const ca = cos(s.a), sa = sin(s.a), x = u * ca - v * sa, y = u * sa + v * ca; return [(s.x + x * cos(s.b)) * k10, (s.y + y) * k10, s.z + x * sin(s.b) * k10, z * (k10 < .7 ? .8 : 1), s.t, s.f, 0, 0, .012, .035]; };
    const one = (q) => S[floor(q() * C)];
    return { ...fill(n, r, [
      [34, (q) => { const s = one(q), e = q() * 4, t = q() * 2 - 1; return put(s, e < 2 ? t * w : (e < 3 ? w : -w), e < 1 ? h : e < 2 ? -h : t * h, 1, q); }],
      [46, (q) => { const s = one(q), row = floor(q() * 6), len = [.62, 1, .86, 1, .7, .4][row]; return put(s, w * .74 - q() * len * w * 1.48, h * (.62 - row * .25), 1.05, q); }],
      [20, (q) => put(one(q), (q() * 2 - 1) * w, (q() * 2 - 1) * h, .62, q)],
    ]), yaw: [-.42, .26], pitch: .3, zoom: .98 };
  };

  /** A wafer with light running through its guides and rings. */
  F.wafer = (n, o, r) => {
    const G = Array.from({ length: 11 }, (_, i) => { const y = (i - 5) * .115, bend = (i % 2 ? 1 : -1) * .055, x0 = -.35 + (i * .37 % .7), R = sqrt(.93 - y * y), pts = []; for (let k = 0; k <= 60; k++) { const x = lerp(-R, R, k / 60); pts.push([x, y + bend * (Math.tanh((x - x0) * 9) - Math.tanh((x - x0 - .32) * 9)) * .5, .05]); } return { pts, f: i * .37 % 1, ring: [x0 + .16, y + bend + (bend > 0 ? .058 : -.058), .043] }; });
    return { ...fill(n, r, [
      [16, (q) => { const a = q() * TAU, R = .985 + (q() - .5) * .02; return a > 4.6 && a < 4.82 ? [cos(a) * .95, sin(a) * .95, 0, .9] : [cos(a) * R, sin(a) * R, (q() - .5) * .05, 1]; }],
      [22, (q) => { for (;;) { const a = q() < .5, u = round((q() * 2 - 1) * 6) * .155, v = q() * 2 - 1; if (hypot(u, v) < .96) return a ? [u, v, 0, .62] : [v, u, 0, .62]; } }],
      [44, (q) => { const g = G[floor(q() * G.length)], a = along(g.pts, q, .008); return [a[0], a[1], a[2], 1.02, 2, a[3] * .8 + g.f, 1]; }],
      [18, (q) => { const g = G[floor(q() * G.length)], a = q() * TAU, [x, y, R] = g.ring; return [x + cos(a) * R, y + sin(a) * R, .05, 1.05, 2, a / TAU * .4 + g.f + .45, 1]; }],
    ]), yaw: [.5, .32], pitch: -.72, zoom: 1.04 };
  };

  /** Aircraft in formation, seen from above. */
  F.planes = (n, o, r) => {
    const C = o.of || 130, col = 10, rows = Math.ceil(C / col), T = turns(shuffled(C, r));
    const S = Array.from({ length: C }, (_, k) => { const j = floor(k / col), i = k % col; return [(i - 4.5 + (j % 2 ? .25 : -.25)) * .2, ((rows - 1) / 2 - j) * .168, T[k], (i * .13 + j * .07) % 1]; });
    const body = [[0, 1], [.09, .62], [.1, -.62], [.05, -1], [-.05, -1], [-.1, -.62], [-.09, .62]], wing = [[.05, .28], [1, -.34], [1, -.5], [.05, -.2]], tail = [[.03, -.66], [.42, -.94], [.42, -1.04], [.03, -.9]], u = .088;
    const shape = (poly, two) => (q) => { const s = S[floor(q() * C)], [x, y] = area(poly, q), k = two && q() < .5 ? -1 : 1; return [s[0] + x * k * u, s[1] + y * u, 0, 1.05, s[2], s[3], 0, 0, .012, .03]; };
    return { ...fill(n, r, [[36, shape(body)], [48, shape(wing, 1)], [16, shape(tail, 1)]]), yaw: [.24, .2], pitch: -.5, zoom: 1.04, fine: .35 };
  };

  /** A chamber of seats; they light from one side to the other. */
  F.seats = (n, o, r) => {
    const C = o.of || 435, rows = C > 250 ? 11 : 7, R0 = .4, R1 = 1.02, Rs = Array.from({ length: rows }, (_, i) => lerp(R0, R1, i / (rows - 1))), sum = Rs.reduce((a, b) => a + b, 0); let left = C;
    const S = Rs.flatMap((R, i) => { const k = i === rows - 1 ? left : round(C * R / sum); left -= k; return Array.from({ length: k }, (_, j) => { const a = PI * (1 - (j + .5) / k); return [cos(a) * R, sin(a) * R, (R - R0) * .55, a]; }); });
    const order = S.map((_, i) => i).sort((a, b) => S[a][3] - S[b][3] || S[a][2] - S[b][2]), T = turns(order);
    return { ...fill(n, r, [[94, (q, i, k) => { const j = floor(i / k * C), s = S[j], [dx, dy] = disc(q, .0215); return [s[0] + dx, s[1] - .5 + dy, s[2] - .15, 1.02, T[j]]; }], [6, (q) => { const a = q() * PI, R = .27 + (q() - .5) * .012; return [cos(a) * R, sin(a) * R - .5, -.17, .8]; }]]), yaw: [0, .3], pitch: -.3, zoom: .95, y: .02 };
  };

  /** A speech bubble full of answers. */
  F.bubble = (n, o, r) => {
    const C = o.of || 360, col = 20, rows = Math.ceil(C / col), T = turns(shuffled(C, r)), edge = roundRect(1, .92, .24, 12), cut = edge.map(([x, y]) => [x, y + .12]);
    const pts = []; for (const q of cut) { if (q[1] < -.79 && q[0] > .3 && q[0] < .72) continue; pts.push(q); if (pts.length > 1 && q[1] < -.79 && q[0] <= .76 && pts.tail === undefined && q[0] < .3) pts.tail = 1; }
    const tail = [[.64, -.8], [.78, -1.12], [.3, -.8]];
    return { ...fill(n, r, [
      [84, (q, i, k) => { const j = floor(i / k * C), [dx, dy] = disc(q, .0245); return [((j % col) - (col - 1) / 2) * .0915 + dx, ((rows - 1) / 2 - floor(j / col)) * .0915 + .12 + dy, 0, 1, T[j]]; }],
      [13, (q) => { for (;;) { const a = along(cut, q, .012); if (!(a[1] < -.79 && a[0] > .3 && a[0] < .64)) return [a[0], a[1], 0, 1.15]; } }], [3, (q) => { const a = along(tail, q, .012); return [a[0], a[1], 0, 1.15]; }],
    ]), yaw: [.12, .3], pitch: .08, zoom: .95 };
  };

  /** A processor's floor plan: its blocks come down into place one by one. */
  F.core = (n, o, r) => {
    const B = []; (function cut(x, y, w, h, d) { if (d === 0 || (d < 3 && r() < .16) || min(w, h) < .16) { B.push([x, y, w, h]); return; } const v = w > h * (.8 + r() * .5), t = .34 + r() * .32; if (v) { cut(x, y, w * t, h, d - 1); cut(x + w * t, y, w * (1 - t), h, d - 1); } else { cut(x, y, w, h * t, d - 1); cut(x, y + h * t, w, h * (1 - t), d - 1); } })(-.8, -.8, 1.6, 1.6, 6);
    const T = turns(B.map((_, i) => i).sort((a, b) => hypot(B[a][0], B[a][1]) - hypot(B[b][0], B[b][1]))), sum = B.reduce((s, b) => s + b[2] * b[3], 0), pick = (q) => { let u = q() * sum; for (let i = 0; i < B.length; i++) { u -= B[i][2] * B[i][3]; if (u <= 0) return i; } return 0; }, g = .016;
    const D = B.map((b, i) => ({ up: .1 + r() * .34, row: [.026, .034, .046, .06][floor(r() * 4)], dir: r() < .5, h: .02 + (i % 5) * .018 }));
    return { ...fill(n, r, [
      [46, (q) => { const i = pick(q), [x, y, w, h] = B[i], e = D[i], L = e.dir ? h : w, k = floor(q() * max(1, floor((L - g * 2) / e.row))), s = g + (k + .5) * e.row, u = g + q() * ((e.dir ? w : h) - g * 2); return e.dir ? [x + u, y + s, e.h, 1, T[i], 0, 0, 0, 0, e.up] : [x + s, y + u, e.h, 1, T[i], 0, 0, 0, 0, e.up]; }],
      [36, (q) => { const i = pick(q), [x, y, w, h] = B[i], e = D[i], s = q() * 2 * (w + h), f = q() * e.h; const c = s < w ? [x + s, y + g] : s < w * 2 ? [x + s - w, y + h - g] : s < w * 2 + h ? [x + g, y + s - w * 2] : [x + w - g, y + s - w * 2 - h]; return [c[0], c[1], q() < .75 ? e.h : f, 1.1, T[i], 0, 0, 0, 0, e.up]; }],
      [18, (q) => { const s = floor(q() * 4), k = (floor(q() * 26) - 12.5) * .062, u = .84 + q() * .13, a = s % 2 ? [k, u] : [u, k]; return [a[0] * (s > 1 ? -1 : 1), a[1] * (s > 1 ? -1 : 1), 0, .95]; }],
    ]), yaw: [.42, .24], pitch: -.62, zoom: .98, mode: 1, fine: .4 };
  };

  /** Two rings, one through the other. `grains` of them, no more: each grain is one of something. */
  F.rings = (n, o, r) => {
    const k = min(n, o.grains || n), R = .57, w = .1;
    const f = fill(n, r, [[k, (q, i) => { const a = q() * TAU, b = q() * TAU, one = i % 2, l = max(0, cos(b) * .35 + sin(b) * .8), t = R + cos(b) * w, u = cos(a) * t, v = sin(a) * t, z = sin(b) * w, s = .72 + l * .95, ph = a / TAU; return one ? [u - .33, v + .2, z, s, -1, ph, 0] : [u + .33, z * .8 + v * .6 - .24, v * .8 - z * .6, s, 2, ph, 0]; }], [n - k, () => [0, 0, 0, 0]]]);
    return { ...f, yaw: [.3, .5], pitch: .3, zoom: .98 };
  };

  /** Glasses with a camera that is recording. */
  F.glasses = (n, o, r) => {
    const k = min(n, o.grains || n), lens = roundRect(.43, .345, .2, 12), side = (q) => (q() < .5 ? -1 : 1);
    const arm = [[.95, .2, 0], [.985, .2, -.16], [.97, .18, -.9], [.95, .04, -1.3], [.93, -.16, -1.5]];
    return { ...fill(n, r, [
      [k * .5, (q) => { const a = along(lens, q), t = q() * TAU, w = .052, s = side(q), l = hypot(a[0], a[1]) || 1; return [s * (a[0] * (1 + cos(t) * w / l) + .5), a[1] * (1 + cos(t) * w / l), sin(t) * w, .8 + max(0, sin(t + .7)) * .75]; }],
      [k * .08, (q) => { const x = q() * 2 - 1; return [x * .1, .17 - x * x * .04 + (q() - .5) * .075, .03, 1.1]; }],
      [k * .2, (q) => { const a = along(arm, q, .075), s = side(q); return [s * a[0], a[1], a[2], .9]; }],
      [k * .08, (q) => { const s = side(q), u = (floor(q() * 5) - 2) * .15, v = q() * 2 - 1, x = u + v * .13, y = v * .26; return abs(x) < .36 ? [s * .5 + x, y, 0, .72] : [s * .5 + disc(q, .2)[0], (q() - .5) * .4, 0, .6]; }],
      [k * .05, (q) => { const [x, y] = disc(q, .055); return [.93 + x, .29 + y, .08, 1.5, -1]; }],
      [k * .09, (q) => { const a = lerp(-.15, 1.75, q()), i = floor(q() * 3), R = .17 + i * .115 + (q() - .5) * .012; return [.93 + cos(a) * R, .29 + sin(a) * R, .1, 1.15, 2, .9 - i * .09, 5]; }],
      [n - k, () => [0, 0, 0, 0]],
    ]), yaw: [-.3, .36], pitch: .14, zoom: .9, y: -.06 };
  };

  /** A crowd of humanoids, set like bowling pins behind the first one; the light goes from it to the last row. */
  F.robots = (n, o, r) => {
    const C = o.of || 400, S = [], rows = [];
    for (let j = 0; S.length < C; j++) { const k = min(j + 1, C - S.length), d = 1 + j * .2, u = .43 / d; rows.push([]); for (let i = 0; i < k; i++) { const s = { x: (i - (k - 1) / 2) * .6 / d, y: 1 - 2.1 / d + .95 * u, z: .36 - j * .035, u, j, t: (S.length + .99) / C, f: (i * .37 + j * .21) % 1 }; rows[j].push(s); S.push(s); } }
    const body = (x, y) => { const X = abs(x); return y > .55 ? X < .18 && y < .99 && y > .6 && hypot(max(0, X - .1), max(0, abs(y - .8) - .1)) < .1 : y > -.13 && y < .52 && X < lerp(.2, .34, (y + .13) / .65) ? 1 : X > .4 && X < .53 && y < .5 && y > -.24 ? 1 : X > .05 && X < .24 && y <= -.17 && y > -.95; };
    const visor = (x, y) => abs(x) < .125 && abs(y - .82) < .045, sum = S.reduce((q, s) => q + s.u * s.u + 4e-4, 0), acc = []; S.reduce((q, s, i) => (acc[i] = q + s.u * s.u + 4e-4), 0);
    const pick = (v) => { let a = 0, b = C - 1; v *= sum; while (a < b) { const m = (a + b) >> 1; if (acc[m] < v) a = m + 1; else b = m; } return S[a]; };
    const near = (x, y) => body(x, y) || body(x - .09, y) || body(x + .09, y) || body(x, y - .1) || body(x, y + .06);
    const hid = (s, x, y) => { for (let j = max(0, s.j - 5); j < s.j; j++) for (const g of rows[j]) if (abs(x - g.x) < g.u * .66 && near((x - g.x) / g.u, (y - g.y) / g.u)) return true; return false; };   // whoever stands in front covers the ones behind, with a thin line around
    return { ...fill(n, r, [[1, (q) => { for (let k = 0; k < 60; k++) { const s = pick(q()), x = (q() * 2 - 1) * .54, y = q() * 1.95 - .95; if (!body(x, y) || visor(x, y) || hid(s, s.x + x * s.u, s.y + y * s.u)) continue; return [s.x + x * s.u, s.y + y * s.u, s.z, .62 + 1.5 * s.u, s.t, s.f, 0, 0, .02 * s.u, 0]; } return null; }]]), yaw: [.06, .16], pitch: .04, zoom: 1, fine: .22 };
  };

  /** Towers of equal size. */
  F.towers = (n, o, r) => {
    const C = o.of || 20, col = 4, rows = Math.ceil(C / col), w = .125, h = .3, S = Array.from({ length: C }, (_, k) => [((k % col) - (col - 1) / 2) * .46, (floor(k / col) - (rows - 1) / 2) * .46]);
    const T = turns(S.map((_, i) => i).sort((a, b) => S[b][1] - S[a][1] || S[a][0] - S[b][0]));
    const win = (q) => { const c = floor(q() * 4), l = floor(q() * 9); return [((c + .5) / 4 * 2 - 1) * w * .84 + (q() - .5) * .032, -h + (l + .55) / 9 * h * 2 + (q() - .5) * .036]; };
    return { ...fill(n, r, [
      [38, (q) => { const k = floor(q() * C), [a, b] = win(q); return [S[k][0] + a, b, S[k][1] + w, 1.1, T[k]]; }], [22, (q) => { const k = floor(q() * C), [a, b] = win(q); return [S[k][0] + w, b, S[k][1] + a, .72, T[k]]; }],
      [26, (q) => { const k = floor(q() * C); return [S[k][0] + (q() * 2 - 1) * w, h, S[k][1] + (q() * 2 - 1) * w, 1.05, T[k]]; }], [14, (q) => { const k = floor(q() * C), e = floor(q() * 3); return [S[k][0] + (e ? w : -w), lerp(-h, h, q()), S[k][1] + (e === 2 ? -w : w), .9, T[k]]; }],
    ]), yaw: [.56, .22], pitch: .74, zoom: .92 };
  };

  /** A padlock whose body is a lattice of points; the shackle lifts. */
  F.lock = (n, o, r) => ({ ...fill(n, r, [
    [50, (q) => { const x = floor(q() * 13) - 6, y = floor(q() * 10), z = floor(q() * 4), [a, b] = disc(q, .021); if (hypot(x * .118, y * .108 - .5) < .17 || (abs(x) < 1 && y > 1 && y < 5)) return [x * .118 + a, -.95 + y * .108 + b, -.2, .7, 2]; return [x * .118 + a, -.95 + y * .108 + b, (z - 1.5) * .135, 1.05, (y + 1) / 10]; }],
    [14, (q) => { const e = roundRect(.8, .55, .12), a = along(e, q, .014); return [a[0], a[1] - .46, q() < .5 ? .25 : -.25, 1]; }],
    [36, (q) => { const t = q() * TAU, w = .085, u = q() * (PI + 1.1), s = u < .55 ? [.46, .1 + u] : u > PI + .55 ? [-.46, .1 + PI + 1.1 - u] : [cos(u - .55) * .46, .65 + sin(u - .55) * .4], a = u < .55 ? 0 : u > PI + .55 ? PI : u - .55; return [s[0] + cos(a) * cos(t) * w, s[1] + sin(a) * cos(t) * w - .06, sin(t) * w, .75 + max(0, cos(t - 1)) * .7, 2, 0, 0, 0, .05, 0]; }],
  ]), yaw: [.4, .4], pitch: .14, zoom: .96 });

  /** The Pentagon: five rings of wall, with messages running along them. */
  F.pentagon = (n, o, r) => {
    const P5 = (R) => { const c = []; for (let i = 0; i <= 5; i++) { const a = PI / 2 + i * TAU / 5; c.push([cos(a) * R, sin(a) * R]); } return c; }, W = [1.02, .86, .71, .56, .41].map(P5), at = (q) => { const k = floor(pow(q(), .72) * 5), i = 4 - k; return [along(W[i], q), i]; };
    return { ...fill(n, r, [
      [44, (q) => { const [a, i] = at(q); return [a[0], a[1], .16 + (q() - .5) * .012, 1.15, 2, a[3] * 1.5 + i * .21, 1]; }],
      [30, (q) => { const [a] = at(q), row = floor(q() * 4); return [a[0], a[1], -.08 + row * .055, .8]; }],
      [14, (q) => { const [a, i] = at(q), s = 1 - q() * .115 * (i < 4 ? 1 : .3); return [a[0] * s, a[1] * s, .16, .62]; }],
      [12, (q) => { const i = floor(q() * 5), a = PI / 2 + (i + .5) * TAU / 5, u = lerp(.33, .83, q()), v = (q() < .5 ? -1 : 1) * .03; return [cos(a) * u - sin(a) * v, sin(a) * u + cos(a) * v, .16, 1]; }],
    ]), yaw: [.3, .5], pitch: -.88, zoom: 1.02, y: .03 };
  };

  /** A jigsaw that comes together. */
  F.puzzle = (n, o, r) => {
    const X = 5, Y = 6, s = .36, knob = [[0, 0], [.36, 0], [.4, .05], [.35, .12], [.36, .2], [.43, .26], [.5, .275], [.57, .26], [.64, .2], [.65, .12], [.6, .05], [.64, 0], [1, 0]];
    const flip = {}, sign = (a, b, c) => (flip[[a, b, c]] ??= r() < .5 ? 1 : -1), T = turns(shuffled(X * Y, r)), M = Array.from({ length: X * Y }, () => { const a = r() * TAU, k = .7 + r() * .9; return [cos(a) * k, sin(a) * k, (r() - .3) * 1.6]; });
    const edge = (i, j, e, t) => { // e: 0 top 1 bottom 2 left 3 right; a point along that edge, knob included
      const a = along(knob, () => t), hor = e < 2, line = hor ? j + (e === 1 ? 1 : 0) : i + (e === 3 ? 1 : 0), rim = hor ? line === 0 || line === Y : line === 0 || line === X, k = rim ? 0 : sign(hor, line, hor ? i : j) * a[1]; return hor ? [i + a[0], line + k] : [line + k, j + a[0]]; };
    const put = (k, u, v, z, size) => { const m = M[k]; return [(u - X / 2) * s, (Y / 2 - v) * s, z, size, T[k], 0, 0, m[0], m[1], m[2]]; };
    return { ...fill(n, r, [[70, (q) => { const k = floor(q() * X * Y), i = k % X, j = floor(k / X), [u, v] = edge(i, j, floor(q() * 4), q()); return put(k, i + .5 + (u - i - .5) * .965, j + .5 + (v - j - .5) * .965, (q() - .5) * .05, 1.08); }], [30, (q) => { const k = floor(q() * X * Y), i = k % X, j = floor(k / X); return put(k, i + .08 + round(q() * 6) / 6 * .84, j + .08 + q() * .84, .02, .72); }]]), yaw: [.24, .28], pitch: .3, zoom: .94, mode: 1 };
  };

  /** A voice: bars that move, lit as far as it was heard. */
  F.wave = (n, o, r) => { const K = 41, A = Array.from({ length: K }, (_, i) => { const x = (i / (K - 1)) * 2 - 1; return (.16 + .84 * abs(sin(i * 1.37) * cos(i * .41) + .35 * sin(i * 2.9))) * pow(cos(x * 1.42), .8) * .82 + .03; }); return { ...fill(n, r, [[1, (q) => { const i = floor(q() * K), y = q() * 2 - 1, w = .0125 * sqrt(max(0, 1 - pow(abs(y), 14))); return [(i - (K - 1) / 2) * .05 + (q() * 2 - 1) * w, y * A[i], (q() - .5) * .03, 1, 1 - i / K, (i * .083) % 1, 0, 0, y * A[i] * .34, 0]; }]]), yaw: [-.3, .3], pitch: .1, zoom: .98 }; };

  /** Layers one over the other; a token goes up through them, and through the middle ones twice. */
  F.layers = (n, o, r) => {
    const L = o.of || 78, a = o.from || 26, b = o.to || 54, y = (i) => (i / (L - 1) - .5) * 1.86, box = roundRect(.62, .4, .1, 6), mid = [y(a), y(b)];
    const path = [[0, -1.12, 0], [0, mid[1] + .06, 0], [.2, mid[1] + .13, .1], [.72, mid[1] + .1, .3], [.86, mid[1] - .05, .36], [.86, mid[0] + .05, .36], [.72, mid[0] - .1, .3], [.2, mid[0] - .13, .1], [.06, mid[0] - .06, .04], [.06, 1.12, .04]];
    return { ...fill(n, r, [[74, (q) => { const i = floor(q() * L), p = along(box, q); return [p[0], y(i), p[1], i >= a && i < b ? 1.1 : .78, i >= a && i < b ? .5 : 2]; }], [6, (q) => [(q() * 2 - 1) * .6, y(q() < .5 ? 0 : L - 1), (q() * 2 - 1) * .38, .7, 2]], [20, (q) => { const p = along(path, q, .02); return [p[0], p[1], p[2], 1.25, -1, p[3] * 1.4, 0]; }]]), yaw: [.55, .5], pitch: .3, zoom: .9 };
  };

  /** A laptop that writes. */
  F.laptop = (n, o, r) => {
    const tilt = .3, scr = (x, h, z = 0) => [x, -.42 + h * cos(tilt), -.35 - h * sin(tilt) + z], len = Array.from({ length: 11 }, () => .35 + r() * .6);
    return { ...fill(n, r, [
      [18, (q) => { const e = roundRect(.86, .56, .06), a = along(e, q, .012), p = scr(a[0], a[1] + .58); return [...p, 1.1]; }],
      [38, (q) => { const l = floor(q() * 11), u = q() * len[l] * 1.44, p = scr(.72 - u, 1.02 - l * .088 + (q() - .5) * .03, .01); return [...p, 1.08, (l + u / 1.44) / 11.6]; }],
      [16, (q) => { const e = roundRect(.86, .52, .06), a = along(e, q, .014); return [a[0], -.45, .2 + a[1], 1.05]; }],
      [20, (q) => { const c = floor(q() * 14), w = floor(q() * 5); return [(c - 6.5) * .112 + (q() - .5) * .08, -.44, -.17 + w * .105 + (q() - .5) * .07, .78]; }],
      [8, (q) => [(q() - .5) * .44, -.44, .5 + (q() - .5) * .24, .55]],
    ]), yaw: [.5, .34], pitch: .36, zoom: 1.02, y: -.02 };
  };

  /** A graduation cap with a tassel. */
  F.cap = (n, o, r) => {
    const w = .82, tas = [[0, .235, 0], [.5, .2, .42], [.62, .1, .5], [.64, -.28, .52]];
    return { ...fill(n, r, [
      [34, (q) => { const u = q() * 2 - 1, v = q() * 2 - 1; return [(u - v) * w * .5 * 1.3, .22, (u + v) * w * .5 * 1.3, .78, (floor((u + 1) * 11) + 1) / 22]; }],
      [22, (q) => { const e = floor(q() * 4), t = q() * 2 - 1, u = e < 2 ? t : e === 2 ? 1 : -1, v = e < 2 ? (e ? 1 : -1) : t; return [(u - v) * w * .5 * 1.3, .22 - q() * .05, (u + v) * w * .5 * 1.3, 1.15]; }],
      [28, (q) => { const a = q() * TAU, y = q(); return [cos(a) * lerp(.5, .54, y), lerp(-.32, .16, y) - .05 * cos(a), sin(a) * lerp(.5, .54, y), .7 + max(0, sin(a + .6)) * .5]; }],
      [9, (q) => { const a = along(tas, q, .022); return [a[0], a[1], a[2], 1.25, -1, .2, 0, .02 * a[3], 0, .03 * a[3]]; }],
      [7, (q) => { const u = q(); return [.64 + (q() - .5) * lerp(.03, .12, u), -.28 - u * .26, .52 + (q() - .5) * lerp(.03, .12, u), 1.2, -1, .2, 0, .04, 0, .05]; }],
    ]), yaw: [.3, .45], pitch: .5, zoom: .98 };
  };

  /** Any number of things, as the seeds of a sunflower: the light spreads from the middle, so its area is its share. */
  F.count = (n, o, r) => {
    const C = o.of || 100, k = 1 / sqrt(C), S = Array.from({ length: C }, (_, i) => { const a = i * 2.399963, R = sqrt(i + .5) * k; return [cos(a) * R, sin(a) * R]; }), T = turns(S.map((_, i) => i)), q0 = min(.055, .74 * k);
    return { ...fill(n, r, [[1, (q, i, m) => { const j = floor(i / m * C), [x, y] = disc(q, q0), s = S[j], R = hypot(s[0], s[1]); return [s[0] + x, s[1] + y, .34 * (1 - R * R) - .15, 1.04, T[j]]; }]]), yaw: [.3, .4], pitch: .34, zoom: 1 };
  };

  /** Goal, action, check, and round again: what makes a chatbot an agent. */
  F.agent = (n, o, r) => {
    const N3 = [PI / 2, PI / 2 - TAU / 3, PI / 2 + TAU / 3], R = .74;
    return { ...fill(n, r, [
      [52, (q) => { const a = q() * TAU, w = gauss(q) * .012; return [cos(a) * (R + w), sin(a) * (R + w), gauss(q) * .012, 1.05, 2, a / TAU, 2]; }],
      [36, (q) => { const k = floor(q() * 3), [x, y] = disc(q, .17); return [cos(N3[k]) * R + x, sin(N3[k]) * R + y, .02 * cos(x * 9), 1.1, (k + 1) / 3]; }],
      [12, (q) => { const k = floor(q() * 3), a = q() * TAU, w = .215; return [cos(N3[k]) * R + cos(a) * w, sin(N3[k]) * R + sin(a) * w, 0, .9]; }],
    ]), yaw: [.1, .42], pitch: .12, zoom: .94 };
  };

  /** Two teams of agents, the two arms of one whirl, and the messages that run between them. In the middle: what they build. */
  F.swarm = (n, o, r) => {
    const C = o.of || 200, half = C / 2, S = []; for (let k = 0, a = 0, R = .34; k < C; k++) { const i = k % half, team = k < half ? 0 : 1; if (!i) { a = team * PI + .5; R = .34; } const w = (i % 5 - 2) * .088; S.push([cos(a) * (R + w), sin(a) * (R + w), .2 * sin(a * 2) * R, (k + 1) / C]); if (i % 5 === 4) { a += .1 / R; R += .0245 * 100 / half; } else a += .012; }
    const M = Array.from({ length: 64 }, () => { const a = S[floor(r() * C)], b = S[floor(r() * C)], k = .1 + r() * .14, t = r() * TAU; return [a, [cos(t) * k, sin(t) * k, (r() - .5) * .3], b, r()]; }), e = .036;
    return { ...fill(n, r, [
      [58, (q, i, k) => { const s = S[floor(i / k * C)], u = q() * 2 - 1, a = q() * TAU, w = sqrt(1 - u * u) * e; return [s[0] + cos(a) * w, s[1] + sin(a) * w, s[2] + u * e, .8 + max(0, sin(a) * .5 + u * .5) * .7, s[3]]; }],
      [32, (q) => { const [a, m, b, f] = M[floor(q() * M.length)], t = q(), v = 1 - t, g = (k) => v * v * a[k] + 2 * v * t * m[k] + t * t * b[k]; return [g(0), g(1), g(2), .66, 2, t * .8 + f, 1.5]; }],
      [10, (q) => { const g = () => (floor(q() * 6) - 2.5) * .05, [x, y] = disc(q, .012), a = g(); return [a + x, g() + y, g(), 1.05, .1 + (a / .25 + 1) * .44]; }],
    ]), yaw: [.1, .4], pitch: -.42, zoom: .96 };
  };

  // Natural Earth's map of the world (public domain) as rows of dots, west to east: a dot for the sea, three letters for a country, and how many in a row
  const WORLD = '.13CAN.4CAN3.5GRL9.17RUS2.6RUS6.6RUS.RUS|.10CAN3.CAN6.7GRL7.18RUS.5RUS12.2RUS|.2USA2.9CAN2.2CAN.CAN4.4GRL6.12NOR2.8RUS.RUS20|.USA5CAN6.2CAN.CAN4.CAN3.3GRL5.11NORSWEFINRUS3.2RUS31|USA6CAN13.3CAN3.2GRL3.4ISL2.6NORSWE2FINRUS2.RUS35|.USA5CAN12.5CAN.4GRL.12NORSWE2FIN3RUS35|USA5.USACAN10.4CAN2.18NORSWE2.ESTRUS30.RUS2|.2USA2.4CAN10.3CAN4.13GBR.2DNKSWE.LVA2RUS26.4RUS2|.8CAN12.CAN5.11IRL.2NLDDEU2POL2LTUBLRRUS7KAZ3RUS15.4RUS|.10CAN16.12GBRLUXBELDEUSVKCZEPOLUKR3RUS3KAZRUS2KAZ5RUS3MNGRUS4CHN2RUS3|.10USA9CAN5.2CAN.12FRA2CHEAUTHRVHUNROUMDAUKRRUS3KAZ9CHNMNG6CHN4RUS|.10USA10CAN2USA.16FRA2.SVNBIHSRBBGR.3ARM.KAZ2UZBKAZ4CHN4MNG4CHN4RUS.2JPN|.10USA12.15PRTESP2.ITAMNEMKDALBXKXTUR3GEOAZE.TKM2UZBKAZKGZCHN12PRK.2JPN|.11USA11.15PRTESP.2TUN.2GRC.TURLBNSYRIRQIRN.IRNTKM2AFGTJKCHN11.KOR.JPN|.12USA9.16MAR2DZA2TUN.4CYPISRJORIRQIRN4AFG2PAKINDCHN10.2JPN|.12MEX4USA.20MARDZA4LBY3EGY2PSESAU2KWTIRN3PAK3INDNPLCHNBTNCHN7|.14MEX3.3USABHS.14ESHMRTDZA4LBY3EGY3SAU3QATAREIRNPAK2IND4BGDINDCHN5TWN|.15MEX2.BLZ.CUB.HTI.12MARMRT2MLI2DZANER2TCDLBYSDN3.SAU3OMN.3IND4.MMR2LAOVNM|.16MEX2GTMHND.JAMDOMPRI.11GNBMRT2MLI2NER3TCD2SDN3ERISAU2YEM.5IND2.3THA2VNM|.18SLVNIC.15GMBSENMLIBFABENNGANERNGATCD2SDN3ETHDJI.7IND.5KHM2.3PHL|.19CRIPANCOLVEN3TTO.10SLEGINCIVGHATGONGACMRTCDCAFSSD2ETH3SOM.6INDLKA.3THA|.21COL3VENGUYSUR.10LBR.3CMR2CAF2CODSSD2ETH2SOM.12MYS.2BRN|.21ECUCOLBRA5.13GNQGABCOGCOD2UGAKEN2SOM.13IDN.IDN2.IDN2|.20PER3BRA7.12COGCOD2RWABDITZAKEN.14IDN.2IDN2.3IDN2|.21PERBRA9.11AGO3COD2TZA2.16IDN.2TLS.3IDNPNG.2SLB|.21PER2BOLBRA7.12AGO2ZMB2MWIMOZ.21AUS2|.22PERBOL3BRA4.12AGO3ZMBZWEMOZ2.MDG.17AUS4.AUS.4VUT.2FJI|.23BOL2PRYBRA4.13NAMBWA2ZWEMOZ.2MDG.16AUS7.4NCL|.23ARG3PRYBRA.15NAMBWA2SWZMOZ.18AUS9|.23ARG3BRA2.15NAMZAF2LSO.19AUS9|.23ARG3URY.17ZAF2.21AUS2.2AUS4|.22CHLARG3.46AUS3|.22CHLARG2.55NZL|.22CHLARG.55NZL|.22CHLARG|.22ARG.2FLK|.22CHL';
  /** The world in dots. The countries of `lit` rise and light up one after another, from the first one outwards. */
  F.map = (n, o, r) => {
    const D = []; WORLD.split('|').forEach((s, j) => { let i = 0; for (const [, id, k] of s.matchAll(/(\.|[A-Z]{3})(\d*)/g)) { const m = +k || 1; if (id !== '.') for (let q = 0; q < m; q++) D.push([(i + q - 41.5) / 42, (18 - j) / 42 + .04, id]); i += m; } });
    const L = o.lit || [], at = {}; for (const [x, y, id] of D) { const a = (at[id] ||= [0, 0, 0]); a[0] += x; a[1] += y; a[2] += 1; }
    const far = (id) => hypot(at[id][0] / at[id][2] - at[L[0]][0] / at[L[0]][2], at[id][1] / at[id][2] - at[L[0]][1] / at[L[0]][2]), T = {}; L.filter((id) => at[id]).sort((a, b) => far(a) - far(b)).forEach((id, i, a) => { T[id] = (i + 1) / a.length; });
    const on = D.filter((d) => T[d[2]]), bend = (x, y) => .16 * cos(x * 1.4) * cos(y * 2), dot = (l, R, size, up) => (q, i, k) => { const [x, y, id] = l[floor(i / k * l.length)], [dx, dy] = disc(q, R); return [x + dx, (y + dy) * 1.26, bend(x, y) + up, size, T[id] || 2, 0, 0, 0, 0, -up]; };
    return { ...fill(n, r, [[52, dot(D.filter((d) => !T[d[2]]), .0062, .84, 0)], ...(on.length ? [[48, dot(on, .0072, 1, .11)]] : [])]), yaw: [0, .3], pitch: -.2, zoom: 1.02, mode: 1 };
  };

  /** A day on a dial, and the endless loop inside it: the light on the dial is the share of 24 hours. */
  F.loop = (n, o, r) => {
    const eight = (a) => { const k = 1 / (1 + sin(a) * sin(a)); return [cos(a) * .7 * k, sin(a) * cos(a) * 1.02 * k, .15 * sin(a)]; };
    return { ...fill(n, r, [
      [30, (q) => { const u = q(), a = PI / 2 - u * TAU, R = 1 + (q() - .5) * .05; return [cos(a) * R, sin(a) * R, (q() - .5) * .04, 1.08, max(u, 1e-4)]; }],
      [14, (q) => { const k = floor(q() * 24), a = PI / 2 - k / 24 * TAU, R = lerp(k % 6 ? .9 : .82, .95, q()), w = (q() - .5) * .016; return [cos(a) * R - sin(a) * w, sin(a) * R + cos(a) * w, 0, 1, 2]; }],
      [56, (q) => { const a = q() * TAU, b = q() * TAU, p = eight(a), g = eight(a + .01), dx = g[0] - p[0], dy = g[1] - p[1], l = hypot(dx, dy) || 1, w = .078; return [p[0] - dy / l * cos(b) * w, p[1] + dx / l * cos(b) * w, p[2] + sin(b) * w, .74 + max(0, sin(b)) * .75, 2, a / TAU * 2, 2]; }],
    ]), yaw: [.16, .42], pitch: .16, zoom: .94 };
  };

  /** Halls of servers under the ground, and drones above it. */
  F.bunker = (n, o, r) => {
    const top = (x) => .22 + .045 * sin(x * 3.1 + .6) + .02 * sin(x * 7.3), S = [], w = .068, h = .1; for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) S.push([(i - 4) * .19, -.16 - j * .3]);
    const T = turns(S.map((_, i) => i).sort((a, b) => hypot(S[a][0] * .6, S[a][1] + .1) - hypot(S[b][0] * .6, S[b][1] + .1))), hall = roundRect(.93, .475, .07), wing = [[0, 1], [.95, -.6], [.95, -.86], [.28, -.66], [.16, -.92], [-.16, -.92], [-.28, -.66], [-.95, -.86], [-.95, -.6]], D = [[-.5, .92, .15, 2.5], [.16, .66, .2, 2.25], [.72, .98, .13, 2.45]];
    const B = Array.from({ length: 26 }, () => { const y = -.02 - r() * 1.05, x = (r() < .5 ? -1 : 1) * (.97 + r() * .06); return [x, y, .05 + r() * .12]; });
    return { ...fill(n, r, [
      [40, (q) => { const k = floor(q() * S.length), row = floor(q() * 5), z = q() < .7 ? .1 : (q() * 2 - 1) * .1; return [S[k][0] + (q() * 2 - 1) * w, S[k][1] + ((row + .5) / 5 * 2 - 1) * h + (q() - .5) * .018, z, 1.06, T[k]]; }],
      [9, (q) => { const k = floor(q() * S.length); return [S[k][0] + (q() * 2 - 1) * w, S[k][1] + h * 1.12, (q() * 2 - 1) * .1, .8, T[k]]; }],
      [12, (q) => { const a = along(hall, q, .012); return [a[0], a[1] - .46, (q() < .5 ? 1 : -1) * .12, 1, 2]; }],
      [16, (q) => { const x = (q() * 2 - 1) * 1.12, z = (q() * 2 - 1) * .3; return [x, top(x) + z * .12 - pow(q(), 3) * .05, z, .95, 2]; }],
      [5, (q) => { const y = lerp(0, .24, q()); return [(q() < .5 ? -1 : 1) * .07 + (q() - .5) * .012, y, (q() - .5) * .14, .95, 2]; }],
      [4, (q) => { const b = B[floor(q() * B.length)]; return [b[0] + (b[0] > 0 ? 1 : -1) * q() * b[2], b[1], 0, .7, 2]; }],
      [14, (q) => { const [x, y, s, a] = D[floor(q() * 3)], [u, v] = area(wing, q); return [x + (u * cos(a) - v * sin(a)) * s, y + (u * sin(a) + v * cos(a)) * s * .78, .1, 1.12, 2, x, 0, .022, .03, 0]; }],
    ]), yaw: [.2, .34], pitch: .12, zoom: .92, y: .02 };
  };

  /** Wind turbines that turn. The light goes from the near ones to the far ones. */
  F.turbines = (n, o, r) => {
    const C = o.of || 34, S = [], acc = []; for (let j = 0; S.length < C; j++) { const full = 4 + j, k = min(full, C - S.length), d = 1 + j * .3; for (let i = 0; i < k; i++) S.push({ x: (k > 1 ? .5 - i / (k - 1) : 0) * (full - 1) * .52 / d + (j % 2 ? .05 : -.03), y: .56 - 1.5 / d, u: 1 / d, v: (.9 + r() * .8) * (r() < .5 ? 1 : -1) * 1.1, a: r() * TAU }); }
    S.reduce((s, q, i) => (acc[i] = s + q.u), 0); const pick = (q) => { const v = q() * acc[C - 1]; let i = 0; while (acc[i] < v) i++; return i; }, z = (s) => .3 - (1 - s.u) * .6;
    return { ...fill(n, r, [
      [36, (q) => { const k = pick(q), s = S[k], t = q(); return [s.x + (q() * 2 - 1) * lerp(.03, .016, t) * s.u, s.y + t * .98 * s.u, z(s), .72 + .4 * s.u, (k + 1) / C]; }],
      [54, (q) => { const k = pick(q), s = S[k], b = floor(q() * 3), t = pow(q(), .8), a = s.a + b * TAU / 3, l = t * .37 * s.u, w = (q() - .3) * .062 * (1 - t * .8) * s.u, hx = s.x, hy = s.y + s.u; return [hx + cos(a) * l - sin(a) * w, hy + sin(a) * l + cos(a) * w, z(s) + .03, .74 + .42 * s.u, (k + 1) / C, 0, 0, hx, hy, s.v]; }],
      [4, (q) => { const k = pick(q), s = S[k], [x, y] = disc(q, .036 * s.u); return [s.x + x, s.y + s.u + y, z(s) + .05, .8 + .4 * s.u, (k + 1) / C]; }],
      [6, (q) => { const x = (q() * 2 - 1) * 1.1, j = q(); return [x, lerp(-.96, .06, sqrt(j)) + .02 * sin(x * 5), .2 - j * .5, .55, 2]; }],
    ]), yaw: [.08, .22], pitch: .06, zoom: .98, mode: 2, y: .02 };
  };

  /** A phone: a message comes in, a change is read line by line, and a button accepts it. */
  F.phone = (n, o, r) => {
    const e = roundRect(.5, 1, .14), btn = roundRect(.36, .085, .08), card = roundRect(.4, .1, .05), L = Array.from({ length: 11 }, (_, i) => ({ y: .5 - i * .098, x: -.38 + [0, 1, 2, 2, 1, 1, 2, 3, 2, 1, 0][i] * .075, w: .2 + r() * .3, k: [0, 0, -1, 1, 1, 0, 0, 1, 1, 0, 0][i] })), tick = [[-.07, 0], [-.02, -.045], [.08, .05]];
    return { ...fill(n, r, [
      [24, (q) => { const a = along(e, q, .014), z = (q() * 2 - 1) * .07; return [a[0], a[1], q() < .6 ? .07 : z, 1.05]; }],
      [3, (q) => [(q() - .5) * .22, .93, .07, 1]],
      [38, (q) => { const l = L[floor(q() * L.length)], t = q(), k = L.indexOf(l); if (l.k && q() < .16) { const v = (q() - .5) * .036; return l.k > 0 && q() < .5 ? [-.44, l.y + v, .08, 1.1, .2 + k * .06] : [-.44 + v, l.y, .08, 1.1, .2 + k * .06]; } return [l.x + t * l.w, l.y + (q() - .5) * .036, .08, 1.06, .2 + k * .06 + t * .05]; }],
      [13, (q) => { const v = q(); if (v < .4) { const a = along(card, q, .01); return [a[0], a[1] + .74, .12, 1.1, .1]; } if (v < .58) { const [x, y] = disc(q, .045); return [.28 + x, .74 + y, .12, 1.15, .1]; } const t = q() < .55; return [.18 - q() * (t ? .42 : .28), (t ? .77 : .71) + (q() - .5) * .026, .12, 1.05, .1]; }],
      [22, (q) => { for (let k = 0; k < 30; k++) { const x = (q() * 2 - 1) * .36, y = (q() * 2 - 1) * .085, c = max(0, abs(x) - .28), d = abs(x - .02) < .1 ? min(...[0, 1].map((i) => { const [a, b] = [tick[i], tick[i + 1]], u = clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), 0, 1); return hypot(x - lerp(a[0], b[0], u), y - lerp(a[1], b[1], u)); })) : 1; if (hypot(c, y) > .085 || d < .017) continue; return [x, y - .76, .1, 1.12, 1]; } const a = along(btn, q); return [a[0], a[1] - .76, .1, 1.1, 1]; }],
    ]), yaw: [.34, .4], pitch: .1, zoom: .96 };
  };

  /** A castle that rises out of a heap of sand, and stays inside its box. */
  F.castle = (n, o, r) => {
    const base = -.72, notch = (u, k) => (floor(u * k) % 2 ? .085 : 0), up = (q, x, y, z, size) => { const a = q() * TAU, R = sqrt(q()) * .78, X = cos(a) * R, Z = sin(a) * R, Y = base + q() * .5 * exp(-R * R * 3.2); return [x, y, z, size, .08 + clamp((y - base) / 1.55, 0, 1) * .92, 0, 0, X - x, Y - y, Z - z]; }, exp = Math.exp;
    const tower = (cx, cz, R, H, k) => (q) => { const a = q() * TAU, lit = .7 + max(0, sin(a + .5)) * .6, u = a / TAU; if (q() < .12) { const [x, z] = disc(q, R); return up(q, cx + x, base + H - .02, cz + z, .9); } return up(q, cx + cos(a) * R, lerp(base, base + H + notch(u, k), q()), cz + sin(a) * R, lit); };
    const C = [[-.55, -.55], [.55, -.55], [-.55, .55], [.55, .55]], keep = tower(0, -.05, .25, 1.1, 10);
    return { ...fill(n, r, [
      [30, (q) => { const c = C[floor(q() * 4)]; return tower(c[0], c[1], .165, .74, 8)(q); }],
      [26, keep],
      [22, (q) => { for (;;) { const s = floor(q() * 4), t = (q() * 2 - 1) * .4, y = lerp(0, .44 + notch((t + .4) / .8, 9), q()); if (s === 0 && abs(t) < .11 && y < .24 + .06 * sqrt(max(0, 1 - (t / .11) ** 2))) continue; return s === 0 ? up(q, t, base + y, .55, 1.12) : s === 1 ? up(q, t, base + y, -.55, .8) : up(q, s === 2 ? -.55 : .55, base + y, t, .95); } }],
      [4, (q) => (q() < .3 ? up(q, (q() - .5) * .012, base + lerp(1.1, 1.62, q()), -.05, 1.1) : (() => { const u = q(), v = q(); return up(q, u * .3, base + 1.6 - v * .17 * (1 - u * .5) - u * .03, -.05, 1.15); })())],
      [14, (q) => { const s = floor(q() * 4), t = (q() * 2 - 1) * .98, y = base + (floor(q() * 4) / 4) * .2 - .07 + q() * .012, z = q() < .8; return s === 0 ? [t, y, .98, 1.05, 2] : s === 1 ? [t, y, -.98, .7, 2] : [s === 2 ? -.98 : .98, y, t, .85, 2]; }],
      [4, (q) => [(q() * 2 - 1) * .94, base - .04, (q() * 2 - 1) * .94, .55, 2]],
    ]), yaw: [.55, .3], pitch: .52, zoom: .8, mode: 1, y: .1 };
  };

  /** A plug and its socket: as the light comes, the plug goes in. */
  F.plug = (n, o, r) => {
    const out = .42, rod = (x0, x1, cy, R) => (q) => { const a = q() * TAU, x = lerp(x0, x1, q()); return [x, cy + cos(a) * R, sin(a) * R, .74 + max(0, sin(a) * .6 + cos(a) * .5) * .7]; }, cap = (x, R, holes) => (q) => { for (let k = 0; k < 20; k++) { const [u, v] = disc(q, R); if (holes && hypot(abs(u) - .13, v) < .048) continue; return [x, u, v, .95]; } return null; };
    const go = (g, t) => g && [g[0], g[1], g[2], g[3], t, 0, 0, out, 0, 0], T = (x) => clamp(.3 + (x + .3) * .5, .3, 1), wire = [[.46, 0, 0], [.62, 0, 0], [.76, -.07, 0], [.83, -.24, 0], [.84, -.6, 0], [.9, -.86, 0], [1.06, -1, 0]], back = wire.map(([x, y]) => [-x - .1, -y, 0]), body = rod(0, .4, 0, .25), end = cap(.4, .25), face = cap(0, .25), sock = rod(-.52, -.1, 0, .3), front = cap(-.1, .3, true), tail = cap(-.52, .3);
    return { ...fill(n, r, [
      [24, (q) => { const g = body(q), rib = g[0] > .14 && g[0] < .34 && floor(g[0] / .025) % 2; return go([g[0], g[1], g[2], rib ? g[3] * 1.25 : g[3] * .8], T(g[0])); }], [7, (q) => go(q() < .5 ? end(q) : face(q), T(.4))],
      [11, (q) => { const g = rod(-.3, 0, q() < .5 ? .13 : -.13, .036)(q); return go([g[0], g[1], g[2], 1.25], .3); }],
      [13, (q) => { const a = along(wire, q, .05); return go([a[0], a[1], a[2], 1], T(a[0])); }],
      [22, (q) => { const g = sock(q); return [...g, 2]; }], [10, (q) => { const g = q() < .75 ? front(q) : tail(q); return g && [...g.slice(0, 3), 1.05, 2]; }],
      [8, (q) => { const a = along(back, q, .05); return [a[0], a[1], a[2], 1, 2]; }],
      [5, (q) => { const a = along(back, q, .012); return [a[0], a[1], a[2] + .04, 1.2, 2, 1 - a[3], 1.4]; }],
    ]), yaw: [-.42, .36], pitch: .2, zoom: .93, mode: 1 };
  };

  /** What is in a skill, one sheet over the other: a name and a line, the steps, the files. */
  F.skill = (n, o, r) => {
    const w = .78, d = .5, y = (k) => .62 - k * .62, e = roundRect(w, d, .07), P = [-.46, 0, .46], doc = [[-.13, -.19], [.07, -.19], [.13, -.12], [.13, .19], [-.13, .19], [-.13, -.19]], t = (k) => (k + 1) / 3 - .01;
    const at = (k, x, z, s) => [x, y(k), -z, s, t(k)], ln = (k, x0, x1, z, h, s = 1.05) => (q) => at(k, lerp(x0, x1, q()), z + (q() - .5) * h, s);
    const one = [ln(0, -.62, .3, .22, .13, 1.15), ln(0, -.62, .55, -.04, .035), ln(0, -.62, .2, -.17, .035)], two = [0, 1, 2, 3].flatMap((i) => [(q) => { const [x, z] = disc(q, .034); return at(1, -.58 + x, .3 - i * .2 + z, 1.15); }, ln(1, -.46, [.5, .28, .56, .1][i], .3 - i * .2, .04)]);
    return { ...fill(n, r, [
      [30, (q) => { const k = floor(q() * 3), a = along(e, q, .016); return [a[0], y(k) + (q() - .5) * .02, a[1], 1.05, t(k)]; }],
      [12, (q) => { const k = floor(q() * 3); return [(q() * 2 - 1) * w * .97, y(k) - .012, (q() * 2 - 1) * d * .96, .5, t(k)]; }],
      [20, (q) => one[floor(pow(q(), 1.5) * 3)](q)], [20, (q) => two[floor(q() * 8)](q)],
      [15, (q) => { const c = P[floor(q() * 3)], a = q(); if (a < .62) { const g = along(doc, q, .014); return at(2, c + g[0], -g[1], 1.12); } const i = floor(q() * 4); return at(2, c - .08 + q() * [.16, .1, .16, .07][i], .1 - i * .075 + (q() - .5) * .02, 1); }],
      [3, (q) => { const k = floor(q() * 2), s = q() < .5 ? -1 : 1; return [s * w * .94, lerp(y(k), y(k + 1), q()), (q() < .5 ? -1 : 1) * d * .9, .7, 2]; }],
    ]), yaw: [.42, .3], pitch: .66, zoom: .93 };
  };

  // ---- forms drawn from a picture of ink: words, numbers, silhouettes (browser only)
  const inkCache = {};
  function ink(key, draw, W = 420, H = 420) {
    if (inkCache[key]) return inkCache[key];
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.lineJoin = g.lineCap = 'round'; draw(g, W, H);
    const px = g.getImageData(0, 0, W, H).data, on = []; for (let i = 0; i < W * H; i++) if (px[i * 4 + 3] > 110) on.push(i);
    return (inkCache[key] = { on, W, H, px });
  }
  /** The titles' cut, black and condensed: Safari takes the width from the shorthand, Chrome from a property of its own. */
  const face = (g, z) => { g.font = `900 extra-condensed ${z}px "Noto Sans Hebrew", sans-serif`; if ('fontStretch' in g) g.fontStretch = 'extra-condensed'; };
  /** Sets lines of words as large as the box takes them. They grow upwards too, by `up` at most, which suits Hebrew letters: their horizontals are the thick strokes. */
  const setText = (g, lines, W, H, up) => {
    let s = 900; for (; s > 12; s -= 4) { face(g, s); if (max(...lines.map((l) => g.measureText(l).width)) <= W * .985) break; }
    const he = /[א-ת]/.test(lines.join('')), tall = he ? .6 : .72, gap = lines.some((l, i) => i && /ל/.test(l) && /[קךןףץ]/.test(lines[i - 1])) ? .34 : .13, k = min(up, H * .98 / (s * (tall + gap) * lines.length - s * gap)), step = s * (tall + gap) * k;   // tall: the height of the letters, in ems
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.direction = he ? 'rtl' : 'ltr';
    lines.forEach((l, i) => { g.setTransform(1, 0, 0, k, W / 2, H / 2 + (i - (lines.length - 1) / 2) * step + s * tall * k / 2); g.fillText(l, 0, 0); }); g.setTransform(1, 0, 0, 1, 0, 0);
  };
  /** A word or a number, full of grains. */
  F.text = (n, o, r) => {
    const lines = String(o.text || '?').split('\n'), I = ink('t' + o.text, (g, W, H) => setText(g, lines, W, H, 1.4)), he = /[א-ת]/.test(o.text);
    return { ...fill(n, r, [[1, (q) => { const k = I.on[floor(q() * I.on.length)], x = ((k % I.W) + q()) / I.W * 2 - 1, y = 1 - (floor(k / I.W) + q()) / I.H * 2, z = pow(q(), 2.2); return [x, y, .1 - z * .2, 1.05 - z * .35, (he ? 1.02 - x : x + 1.02) / 2.04]; }]]), yaw: [.2, .3], pitch: .1, zoom: .98, tall: 1 - floor(I.on[0] / I.W) / I.H * 2 };
  };
  /** A silhouette drawn by the writer: SVG paths in a 100 by 100 box. `fill` and `line` are ink, `lit` lights up. */
  F.shape = (n, o, r) => {
    const layer = (k, lit) => ink(k + JSON.stringify(o[k]) + (o.w || 5), (g, W) => { g.scale(W / 100, W / 100); g.lineWidth = o.w || 5; for (const d of [].concat(o[k])) { const p = new Path2D(d); if (k === 'line') g.stroke(p); else g.fill(p); } });
    const parts = ['fill', 'line', 'lit'].filter((k) => o[k]).map((k) => { const I = layer(k); return [I.on.length * (k === 'fill' ? .8 : 1.25), (q) => { const j = I.on[floor(q() * I.on.length)], x = ((j % I.W) + q()) / I.W * 2 - 1, y = 1 - (floor(j / I.W) + q()) / I.H * 2, z = q() < .7 ? .1 : (q() - .5) * .2; return [x, y, z, k === 'fill' ? .85 : 1.05, k === 'lit' ? (1 - y) / 2 : 2]; }]; });
    return { ...fill(n, r, parts), yaw: [.24, .4], pitch: .14, zoom: .94 };
  };
  F.cart = (n, o, r) => F.shape(n, { w: 4.6, line: ['M4 16H18L31 62H80L92 27H24', 'M26 36H89', 'M28.5 45H86', 'M31 54H83', 'M40 28L45 61', 'M54 28L56 61', 'M68 28L67 61', 'M80 28L77 61'], fill: ['M42 75a7 7 0 1 0 .1 0z', 'M72 75a7 7 0 1 0 .1 0z'], lit: o.lit2 || ['M44 6h14v17h-14z', 'M62 10h12v13h-12z'] }, r);
  /** The horse of Troy, on its wheels, with somebody inside. */
  F.horse = (n, o, r) => F.shape(n, { w: 2.6, line: ['M10 79H92V85H10Z', 'M28 79L31 60L27 47L31 26', 'M38 79L40 62H64L66 79', 'M76 79L78 60L82 44Q80 37 71 37H48L42 21Q40 12 34 10L32 4L28 11L9 25Q6 29 10 33L15 34L26 29L31 26', 'M42 21L50 24L46 29L54 32L50 36', 'M82 44Q91 50 88 68', 'M31 45H50', 'M31 54H50', 'M20 23.5L21 24', 'M71 47H80', 'M71 54H79'], fill: ['M30 60L27 47L31 26L42 21L48 37H71Q80 37 82 44L78 60L76 79H66L64 62H40L38 79H28Z', 'M42 21Q40 12 34 10L32 4L28 11L9 25Q6 29 10 33L15 34L26 29L31 26Z', 'M10 79H92V85H10Z', 'M22 85a6.5 6.5 0 1 0 .1 0z', 'M42 85a6.5 6.5 0 1 0 .1 0z', 'M62 85a6.5 6.5 0 1 0 .1 0z', 'M81 85a6.5 6.5 0 1 0 .1 0z'], lit: ['M50 39.5H70V58H50ZM52 41.5V56H68V41.5Z', 'M56.4 46.5a1.9 1.9 0 1 0 .1 0z', 'M63.5 46.5a1.9 1.9 0 1 0 .1 0z'] }, r);
  /** The cover: exactly `of` dots in the shape of the words, on one screen of dots; `picks` of them take the topics' colours.
   *  `box` is the width and height of the drawing: about [1100, 960] for two lines, [2300, 620] for one. */
  F.title = (n, o, r) => {
    const lines = o.text.split('\n'), [W, H] = o.box || [1100, 960], I = ink('T' + o.text + H, (g) => setText(g, lines, W, H, 2), W, H);
    const has = (x, y) => { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < W && y < H && I.px[(y * W + x) * 4 + 3] > 120; }, K = 130, lay = (s) => { const o2 = []; for (let j = -K; j < K; j++) for (let i = -K; i < K; i++) { const x = W / 2 + (i - j) * s * .7071, y = H / 2 + (i + j) * s * .7071; if (has(x, y)) o2.push([x, y]); } return o2; };
    let a = 5, b = 60, dots = []; for (let k = 0; k < 24; k++) { const m = (a + b) / 2, l = lay(m); if (l.length >= o.of) { a = m; dots = l; } else b = m; }
    const picks = o.picks || [], all = shuffled(dots.length, r).slice(0, o.of), rim = ([x, y]) => [[a, 0], [-a, 0], [0, a], [0, -a]].map(([u, v]) => [u * 1.5, v * 1.5]).every(([u, v]) => has(x + u, y + v)), lead2 = [];   // the coloured ones stand inside the letters, apart from each other
    for (const k of all) { if (lead2.length === picks.length) break; const q = dots[k]; if (rim(q) && lead2.every((m) => hypot(dots[m][0] - q[0], dots[m][1] - q[1]) > a * 5)) lead2.push(k); }
    const chosen = new Set(lead2), keep = [...all.filter((k) => !chosen.has(k)), ...lead2], first = keep.length - lead2.length;   // drawn last, so nothing covers them
    const f = fill(n, r, [[1, (q, i) => { if (i >= keep.length) return [0, 0, 0, 0]; const [x, y] = dots[keep[i]], c = i >= first ? picks[i - first] : null; return [(x / W * 2 - 1), (1 - y / H * 2) * H / W, 0, c == null ? 1 : 2.05, c == null ? 2 : -1, r(), c == null ? 0 : -1 - c]; }]]);
    return { ...f, yaw: [0, .1], pitch: 0, zoom: 1, dot: a / W * 2, tall: H / W };
  };
  /** Nothing yet: the noise itself. */
  F.noise = (n, o, r) => ({ ...fill(n, r, [[1, (q) => [(q() * 2 - 1) * 1.6, (q() * 2 - 1) * 2, (q() - .5), .5 + q() * .7, 2]]]), yaw: [0, .1], pitch: 0, zoom: 1 });

  return { names: Object.keys(F), make: (name, n, opts = {}) => { const f = F[name] || F.noise, out = f(n, opts, rng(seedOf(name + JSON.stringify(opts)))); return { mode: 0, y: 0, name, ...out }; } };
})();
