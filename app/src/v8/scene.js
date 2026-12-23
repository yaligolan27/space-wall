// The wall's window: the Earth as it is lit right now, seen from orbit over the Red Sea with Israel under the
// directorate's emblem. One canvas behind everything (raw WebGL2, no library), used by the home wall and by every
// full-screen moment, which only move its camera and dim it. <space-window> attributes:
//   view    home | wide | high | site (site: over `lat`,`lon`, a launch pad)   the camera; it flies between them
//   shade   0..1   how dark the sides and the foot are, for the text over them
//   emblem  0..1   the emblem (the spear and its two orbits) shown
//   sway    on|off the camera's slow swing around Israel          fx  on|off  everything that moves by itself
//   sats    how many satellites cross the sky (0 = none)          quality  high (1×) | ultra (up to 2×)
//   time    ISO time or ms to show instead of now (previews)      paused
// Methods: timelapse(seconds): a day and a night pass over the Earth and it is back at now; project(lat, lon): where a
// place is on the stage (1920×1080 px), or null behind the Earth; renderAt(ms, tSec): one frame (films, tests).
// Real things in it: the sun's and the moon's places (so dawn, dusk and city lights come at their own hour), the bright
// stars (down to magnitude 7, at their own places), towns' lights by their population. Sources: scripts/earth/README.md.
(() => {
  if (window.customElements.get('space-window')) return;
  const D2R = Math.PI / 180, ASSETS = '/assets/earth/';
  const ISR = { lat: 31.6, lon: 34.95 };
  // Views: the camera looks at `at` from `back` degrees of arc behind it (from the bearing `az`), `alt` Earth radii up;
  // `fov` is the picture's full width; the horizon stands `hy` of the height from the top.
  const VIEWS = {
    home: { at: ISR, back: 19.5, az: 186, alt: 0.335, fov: 62, hy: 0.452 },
    wide: { at: ISR, back: 24, az: 190, alt: 0.52, fov: 66, hy: 0.60 },
    high: { at: ISR, back: 24, az: 186, alt: 0.62, fov: 62, hy: 0.24 },
    site: { back: 17, az: 178, alt: 0.42, fov: 58, hy: 0.14, amb: 4 },   // (moonlight helps: most launches are far from any town)
  };
  const VIEW_KEYS = ['back', 'az', 'alt', 'fov', 'hy', 'amb'];

  // ---- the sky's clockwork (Astronomical Almanac, low precision) ------------------------------------
  const days = (ms) => ms / 864e5 + 2440587.5 - 2451545.0;
  const gmst = (ms) => ((280.46061837 + 360.98564736629 * days(ms)) % 360) * D2R;
  const eci = (lam, bet, eps) => {
    const x = Math.cos(bet) * Math.cos(lam), y = Math.cos(eps) * Math.cos(bet) * Math.sin(lam) - Math.sin(eps) * Math.sin(bet), z = Math.sin(eps) * Math.cos(bet) * Math.sin(lam) + Math.cos(eps) * Math.sin(bet);
    return [x, y, z];
  };
  const toEarth = (v, g) => [v[0] * Math.cos(g) + v[1] * Math.sin(g), -v[0] * Math.sin(g) + v[1] * Math.cos(g), v[2]];
  function sunAt(ms) {
    const n = days(ms), g = (357.528 + 0.9856003 * n) * D2R, L = 280.460 + 0.9856474 * n;
    return toEarth(eci((L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R, 0, (23.439 - 4e-7 * n) * D2R), gmst(ms));
  }
  function moonAt(ms) {
    const T = days(ms) / 36525, s = (a, b) => Math.sin((a + b * T) * D2R);
    const lam = 218.32 + 481267.881 * T + 6.29 * s(135.0, 477198.87) - 1.27 * s(259.3, -413335.36) + 0.66 * s(235.7, 890534.22) + 0.21 * s(269.9, 954397.74) - 0.19 * s(357.5, 35999.05) - 0.11 * s(186.5, 966404.03);
    const bet = 5.13 * s(93.3, 483202.02) + 0.28 * s(228.2, 960400.89) - 0.28 * s(318.3, 6003.15) - 0.17 * s(217.6, -407332.21);
    return toEarth(eci(lam * D2R, bet * D2R, 23.439 * D2R), gmst(ms));
  }

  // ---- small vector kit --------------------------------------------------------------------------------
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const ll = (lat, lon) => [Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.cos(lat * D2R) * Math.sin(lon * D2R), Math.sin(lat * D2R)];
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const slerp = (a, b, t) => { const c = Math.min(1, Math.max(-1, dot(a, b))), o = Math.acos(c); if (o < 1e-5) return b; const s = Math.sin(o); return add(mul(a, Math.sin((1 - t) * o) / s), mul(b, Math.sin(t * o) / s)); };

  /** The camera for a view: its place, and its right, up and forward directions. */
  function camera(v, swing) {
    const T = ll(v.at.lat, v.at.lon), east = norm(cross([0, 0, 1], T)), north = cross(T, east);
    const b = (v.az + swing) * D2R, dir = add(mul(north, Math.cos(b)), mul(east, Math.sin(b)));   // from the target towards the camera
    const U = norm(add(mul(T, Math.cos(v.back * D2R)), mul(dir, Math.sin(v.back * D2R)))), P = mul(U, 1 + v.alt);
    const H = norm(add(T, mul(U, -dot(T, U)))), R = cross(H, U);              // level, towards the target
    const tx = Math.tan(v.fov / 2 * D2R), ty = tx * 1080 / 1920, dip = Math.asin(1 / (1 + v.alt));   // the horizon's angle from straight down
    const p = dip - Math.atan((1 - 2 * v.hy) * ty), F = add(mul(H, Math.sin(p)), mul(U, -Math.cos(p))), Up = add(mul(H, Math.cos(p)), mul(U, Math.sin(p)));
    return { P, R, U: Up, F, tx, ty };
  }

  // ---- shaders ----------------------------------------------------------------------------------------------
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
  const QUAD = HEAD + 'out vec2 v; void main(){ v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(v * 2. - 1., 0., 1.); }';
  const EARTH = HEAD + `
in vec2 v; out vec4 o;
uniform vec3 uP, uR, uU, uF, uSun, uMoon; uniform vec2 uT; uniform vec4 uReg; uniform float uMoonL, uCloudX, uShade, uGlow, uSteps, uHasReg, uG, uMw, uAmb;
uniform sampler2D tDay, tNight, tLand, wDay, wNight, wLand, wCloud;
const float K = 1.9, HR = .001256 * K, HM = .000235 * K, RT = 1. + .0140 * K, HC = 1.0016;
const vec3 BR = vec3(36.95, 86.0, 210.9) / K, BO = vec3(4.6, 13.2, .7) / K; const float BM = 24. / K;
const float PI = 3.14159265;
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return .5 * vn(p) + .27 * vn(p * 2.13 + 7.1) + .15 * vn(p * 4.41 + 3.3) + .08 * vn(p * 9.1); }
// the air's thickness towards a direction, without marching to the sun (Schüler's approximation of Chapman's function)
float chap(float X, float h, float c){ float k = sqrt(X + h); if (c >= 0.) return k / (k * c + 1.) * exp(-h);
  float x0 = sqrt(1. - c * c) * (X + h), c0 = sqrt(x0); return 2. * c0 * exp(clamp(X - x0, -60., 60.)) - k / (1. - k * c) * exp(-h); }
vec3 sunT(vec3 p){ float r = length(p), c = dot(p, uSun) / r; float a = chap(1. / HR, (r - 1.) / HR, c) * HR, m = chap(1. / HM, (r - 1.) / HM, c) * HM; return exp(-min((BR + BO) * a + BM * m, vec3(50.))); }
vec2 sph(vec3 p, vec3 d, float r){ float b = dot(p, d), c = dot(p, p) - r * r, q = b * b - c; if (q < 0.) return vec2(1e9, -1e9); q = sqrt(q); return vec2(-b - q, -b + q); }
vec2 lonlat(vec3 n){ return vec2(atan(n.y, n.x), asin(clamp(n.z, -1., 1.))); }
vec2 wuv(vec2 l){ return vec2(l.x / (2. * PI) + .5, .5 - l.y / PI); }
vec4 wtex(sampler2D t, vec2 uv, vec2 gx, vec2 gy){ return textureGrad(t, uv, gx, gy); }
float cloudAt(vec3 n, vec2 gx, vec2 gy, out float raw){
  vec2 uv = wuv(lonlat(n)); uv.x += uCloudX; raw = wtex(wCloud, uv, gx, gy).r;
  float d = fbm(n * 230. + vec3(uCloudX * 60.)), e = clamp(raw * 1.45 - (d - .42) * .62, 0., 1.);
  return smoothstep(.16, .90, e) * smoothstep(.05, .30, raw) * .92;
}
void main(){
  vec2 s = v * 2. - 1.; vec3 d = normalize(uF + uR * s.x * uT.x + uU * s.y * uT.y);
  vec2 g = sph(uP, d, 1.), a = sph(uP, d, RT); bool hit = g.x > 0. && g.x < 1e8;
  vec3 col = vec3(0.), T = vec3(1.);
  float mu = dot(d, uSun);
  vec3 ground = vec3(0.);
  if (hit) {
    vec3 n = normalize(uP + d * g.x); vec2 L = lonlat(n), uv = wuv(L);
    vec2 gx = dFdx(uv), gy = dFdy(uv); gx.x = fract(gx.x + .5) - .5; gy.x = fract(gy.x + .5) - .5;
    vec2 ru = vec2((L.x / PI * 180. - uReg.x) / (uReg.y - uReg.x), (uReg.w - L.y / PI * 180.) / (uReg.w - uReg.z));
    vec2 e = smoothstep(vec2(0.), vec2(.05), ru) * smoothstep(vec2(0.), vec2(.05), 1. - ru); float inR = e.x * e.y * uHasReg;
    vec2 rs = vec2(360. / (uReg.y - uReg.x), 180. / (uReg.w - uReg.z));
    vec3 day = pow(wtex(wDay, uv, gx, gy).rgb, vec3(2.2)); float land = wtex(wLand, uv, gx, gy).r, li = pow(wtex(wNight, uv, gx, gy).r, 1.6) * .8;
    float glow = pow(textureLod(wNight, uv, 3.5).r, 1.6);
    if (inR > 0.) {
      vec2 rx = gx * rs, ry = gy * rs;
      day = mix(day, pow(textureGrad(tDay, ru, rx, ry).rgb, vec3(2.2)), inR); land = mix(land, textureGrad(tLand, ru, rx, ry).r, inR);
      li = mix(li, pow(textureGrad(tNight, ru, rx, ry).r, 1.6), inR); glow = mix(glow, pow(textureLod(tNight, ru, 4.5).r, 1.6), inR);
    } else day = mix(day * vec3(.30, .56, .78), day, land);
    // the clouds, a little above the ground (they slide over it as the camera moves), and their shadow
    vec2 q = sph(uP, d, HC); vec3 cn = normalize(uP + d * q.x); float raw, raw2, raw3;
    float c = cloudAt(cn, gx, gy, raw); vec3 st = normalize(uSun - n * dot(uSun, n) + 1e-5);
    float cs = cloudAt(normalize(cn + st * .0045), gx * 2., gy * 2., raw2), sh = cloudAt(normalize(n + st * .0035), gx * 2., gy * 2., raw3);
    float mu0 = dot(n, uSun); vec3 E = sunT(n * 1.0002) * max(mu0, 0.) * 1.0;
    vec3 sky = vec3(.10, .19, .36) * smoothstep(-.16, .35, mu0) * .55 + vec3(.05, .035, .05) * smoothstep(-.2, .02, mu0) * smoothstep(.25, -.02, mu0);
    ground = day * (E * (1. - .72 * sh) + sky) * 2.05;
    // the sea: the sun's glint, and the sky at a low angle
    vec3 hv = normalize(uSun - d); float ndv = max(dot(n, -d), 0.), fr = .02 + .98 * pow(1. - ndv, 5.);
    float rough = .085 + .05 * vn(n * 900.), nh = max(dot(n, hv), 0.), tn = (1. - nh * nh) / max(nh * nh, 1e-4);
    ground += (1. - land) * (E * exp(-tn / (rough * rough)) / (rough * rough) * .035 * (1. - sh) + sky * fr * .55);
    // clouds lit by the sun, with a side in shade
    vec3 lit = sunT(cn * 1.0012) * (max(mu0, 0.) * .9 + .08 * smoothstep(-.1, .1, mu0)) * clamp(1. - (cs - c) * .9, .45, 1.35);
    ground = mix(ground, (lit * 1.02 + sky * 1.5) * 1.5, c * .93);
    // moonlight, and a trace of starlight so the coast is never lost
    float ml = max(dot(n, uMoon), 0.) * uMoonL; vec3 dark = vec3(.36, .55, 1.) * (ml * .07 + .0150) * uAmb;
    ground += mix(day * .8 + vec3(.012, .016, .022), vec3(.62), c * .85) * dark * smoothstep(.12, -.08, mu0) * mix(.55, 1., land);
    // towns, by night
    float nf = smoothstep(.035, -.10, mu0) * (1. - c * .80);
    vec3 lamp = mix(vec3(1., .47, .15), vec3(1., .80, .52), smoothstep(.25, .95, li));
    ground += (lamp * li * 1.75 + vec3(1., .50, .20) * glow * .42) * nf * uGlow;
  }
  // the air
  if (a.y > 0. && a.x < 1e8) {
    float t0 = max(a.x, 0.), t1 = hit ? g.x : a.y; int N = int(uSteps); float odr = 0., odm = 0.; vec3 sr = vec3(0.), sm = vec3(0.), ms = vec3(0.);
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    for (int i = 0; i < N; i++) {
      float x = (float(i) + .35 + .3 * jit) / float(N), t, w;
      if (hit) { t = 1. - (1. - x) * (1. - x); w = 2. * (1. - x); }                       // denser near the ground
      else { float y = x * 2. - 1.; t = .5 + .5 * y * (.25 + .75 * y * y); w = .25 + 2.25 * y * y; }   // denser at the closest point
      vec3 p = uP + d * mix(t0, t1, t); float ds = (t1 - t0) * w / float(N), h = length(p) - 1.;
      float dr = exp(-max(h, 0.) / HR) * ds, dm = exp(-max(h, 0.) / HM) * ds; odr += dr * .5; odm += dm * .5;
      vec3 vt = exp(-((BR + BO) * odr + BM * odm)), st = sunT(p); odr += dr * .5; odm += dm * .5;
      sr += vt * st * dr; sm += vt * st * dm; ms += vt * dr * smoothstep(-.22, .25, dot(p, uSun));
    }
    float pr = 3. / (16. * PI) * (1. + mu * mu), gg = .76, pm = 3. / (8. * PI) * ((1. - gg * gg) * (1. + mu * mu)) / ((2. + gg * gg) * pow(1. + gg * gg - 2. * gg * mu, 1.5));
    T = exp(-((BR * .8 + BO) * odr + BM * odm));
    col = (sr * BR * pr + sm * BM * pm) * 13. + ms * BR * vec3(.018, .022, .026);
  }
  if (hit) col += ground * mix(T, vec3(1.), .12);
  // airglow: a hair of green and a softer red over the night's horizon, brightest where the line of sight runs along it
  float b2 = dot(uP, uP) - pow(dot(uP, d), 2.), b = sqrt(max(b2, 0.));
  { float ht = (b - 1.) / K, z = ht - .0086; vec3 tp = uP - d * dot(uP, d); float nite = smoothstep(.06, -.16, dot(normalize(tp), uSun));
    float ln = exp(-z * z / (z > 0. ? 1.7e-6 : 5.0e-6)), red = exp(-pow((ht - .0150) / .0060, 2.));
    col += nite * (hit ? vec3(.04, .09, .10) * exp(-(1. - b) * 60.) * .10 : vec3(.13, .34, .24) * ln * .13 + vec3(.22, .08, .11) * red * .020 + vec3(.05, .13, .20) * exp(-max(ht, 0.) * 260.) * .30); }
  // the Milky Way, faint, along its own plane
  if (!hit && uMw > 0.) { vec3 e = vec3(d.x * cos(uG) - d.y * sin(uG), d.x * sin(uG) + d.y * cos(uG), d.z), gp = vec3(-.867666, -.198076, .455984), gc = vec3(-.054876, -.873437, -.483835);
    float la = dot(e, gp), bd = exp(-la * la * 26.), cn = .55 + .45 * dot(e, gc), f = fbm(e * 7.) * .7 + fbm(e * 23.) * .3, dk = smoothstep(.50, .66, fbm(e * 11. + 4.)) * exp(-la * la * 130.);
    col += vec3(.30, .36, .50) * bd * cn * (.30 + f) * (1. - .75 * dk) * .070 * uMw * smoothstep(1.0, 1.05, b); }
  col = 1. - exp(-col * 1.18); col = mix(col, col * col * (3. - 2. * col), .28);
  col = pow(max(col, 0.), vec3(1. / 2.2));
  // darker at the sides and the foot, where the words are
  float y = 1. - v.y, side = max(smoothstep(.43, .20, v.x), smoothstep(.57, .80, v.x)) * mix(.55, 1., smoothstep(.15, .62, y)), foot = smoothstep(.60, .86, y);
  col = mix(col, col * vec3(.10, .125, .17) + vec3(.004, .010, .026), clamp(1. - (1. - .86 * side) * (1. - .80 * foot), 0., 1.) * uShade);
  float dn = h13(vec3(gl_FragCoord.xy, 1.)) - .5; col += dn / 255.;
  o = vec4(col, 1.);
}`;
  const STARS_V = HEAD + `
layout(location=0) in vec4 a;   // direction (fixed among the stars) + magnitude, and colour in a second attribute
layout(location=1) in float bv; uniform vec3 uP, uR, uU, uF; uniform vec2 uT; uniform float uG, uPx, uDim, uTime; out vec3 c; out float q;
void main(){ vec3 e = vec3(a.x * cos(uG) + a.y * sin(uG), -a.x * sin(uG) + a.y * cos(uG), a.z);
  float z = dot(e, uF); vec2 s = vec2(dot(e, uR) / uT.x, dot(e, uU) / uT.y) / max(z, 1e-3);
  float b = dot(uP, e), m = b > 0. ? 2. : sqrt(max(dot(uP, uP) - b * b, 0.)), vis = smoothstep(1.004, 1.05, m);
  float f = pow(10., -.4 * (a.w - 1.2)), sz = clamp(2.6 + 4.0 * pow(f, .36), 3., 14.);
  q = clamp(pow(f, .34) * 1.9, .16, 1.3) * vis * uDim * (1. + .10 * sin(uTime * (1.1 + fract(a.x * 91.) * 1.7) + a.y * 60.));
  float t = clamp((bv + .3) / 2., 0., 1.); c = mix(mix(vec3(.70, .81, 1.), vec3(1.), smoothstep(0., .38, t)), vec3(1., .80, .58), smoothstep(.38, 1., t));
  gl_Position = z > 0. ? vec4(s, 0., 1.) : vec4(9.); gl_PointSize = sz * uPx; }`;
  const STARS_F = HEAD + 'in vec3 c; in float q; out vec4 o; void main(){ float r = length(gl_PointCoord - .5) * 2.; float k = (exp(-r * r * 6.) + .22 * exp(-r * r * 1.6) * (1. - r)) * q; o = vec4(c * k, k); }';
  // satellites: real speeds on real kinds of orbits, their paths made up
  const SATS_V = HEAD + `
layout(location=0) in vec4 a; layout(location=1) in vec2 b; uniform vec3 uP, uR, uU, uF, uSun; uniform vec2 uT; uniform float uTime, uPx, uN; out float q; out float l; out float w;
vec3 at(float t){ float n = 7.9 / 6371. / pow(a.w, 1.5), u = b.x + n * t; vec3 p = vec3(cos(u), sin(u) * cos(a.x), sin(u) * sin(a.x)); float c = cos(a.y), s = sin(a.y); return a.w * vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
void main(){ int id = gl_VertexID % 6; float e = (id == 1 || id == 2 || id == 4) ? 1. : 0., side = (id == 2 || id == 4 || id == 5) ? 1. : -1.;
  vec3 p0 = at(uTime), p1 = at(uTime - 16.); vec3 r0 = p0 - uP, r1 = p1 - uP; float z0 = dot(r0, uF), z1 = dot(r1, uF);
  vec2 s0 = vec2(dot(r0, uR) / uT.x, dot(r0, uU) / uT.y) / z0, s1 = vec2(dot(r1, uR) / uT.x, dot(r1, uU) / uT.y) / z1, asp = vec2(960., 540.);
  vec2 dv = normalize((s0 - s1) * asp + 1e-4), nv = vec2(-dv.y, dv.x); vec2 s = mix(s0, s1, e) * asp + nv * side * mix(2.4, .8, e) * uPx + dv * (e > .5 ? 0. : 2. * uPx);
  vec3 dr = normalize(r0); float bb = dot(uP, dr), disc = bb * bb - dot(uP, uP) + 1.; bool hid = disc > 0. && -bb - sqrt(max(disc, 0.)) > 0. && -bb - sqrt(max(disc, 0.)) < length(r0);
  float sh = dot(p0, uSun), lit = sh > 0. ? 1. : smoothstep(.98, 1.02, length(p0 - uSun * sh));
  q = (hid || z0 < 0. || b.y > uN) ? 0. : mix(.10, 1., lit); l = e; w = side; gl_Position = vec4(s / asp, 0., 1.); }`;
  const SATS_F = HEAD + 'in float q, l, w; out vec4 o; void main(){ float k = q * exp(-w * w * 2.6) * (pow(1. - l, 3.) * .5 + smoothstep(.94, .99, 1. - l) * .6); o = vec4(vec3(.86, .94, 1.) * k, k); }';
  // the emblem's two orbits, with a light on each side of either
  const ORB_V = HEAD + `
uniform vec4 uBox; uniform float uTilt, uOpen, uRr, uPhase, uDir, uPx, uFade; uniform vec2 uC; out float w, vA, vZ;
const int S = 256;
vec3 pt(float a){ vec3 p = vec3(cos(a), sin(a) * cos(uOpen), sin(a) * sin(uOpen)) * uRr; float c = cos(uTilt), s = sin(uTilt); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
vec2 pj(vec3 p){ float k = 11. / (11. - p.z); return uC + p.xy * k * uBox.z; }
void main(){ int i = gl_VertexID / 2; float side = float(gl_VertexID % 2) * 2. - 1., a = float(i) / float(S) * 6.2831853;
  vec2 p = pj(pt(a)), q = pj(pt(a + .01)), d = normalize(q - p); p += vec2(-d.y, d.x) * side * 7. * uPx; w = side * 7.; vA = a; vZ = pt(a).z / uRr;
  gl_Position = vec4(p.x / 960. - 1., 1. - p.y / 540., 0., 1.); }`;
  const ORB_F = HEAD + `
in float w, vA, vZ; out vec4 o; uniform float uPhase, uDir, uFade; uniform vec3 uTint;
void main(){ float core = exp(-w * w * 1.1), halo = exp(-abs(w) * .62) * .22, near = mix(.34, 1., smoothstep(-.6, .7, vZ)), tr = 0., hd = 0.;
  for (int k = 0; k < 2; k++) { float d = mod((uPhase + float(k) * 3.14159265 - vA) * uDir, 6.2831853); tr += exp(-d * 2.1); hd += exp(-d * 34.) ; }
  float b = (core * .42 + halo * .35 + (core * 1.0 + halo * 1.5) * tr + (core + halo * 2.) * hd) * near * uFade; o = vec4(uTint * b, b * .6); }`;
  const DOT_V = HEAD + `uniform vec4 uBox; uniform vec2 uC; uniform float uTilt, uOpen, uRr, uA, uPx; out float z;
void main(){ vec3 p = vec3(cos(uA), sin(uA) * cos(uOpen), sin(uA) * sin(uOpen)) * uRr; float c = cos(uTilt), s = sin(uTilt); p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); float k = 11. / (11. - p.z);
  vec2 q = uC + p.xy * k * uBox.z; z = p.z / uRr; gl_Position = vec4(q.x / 960. - 1., 1. - q.y / 540., 0., 1.); gl_PointSize = 58. * uPx; }`;
  const DOT_F = HEAD + 'in float z; out vec4 o; uniform float uFade; void main(){ float r = length(gl_PointCoord - .5) * 58.; float k = (smoothstep(5.2, 3.9, r) + exp(-r * .30) * .55) * mix(.55, 1., smoothstep(-.5, .5, z)) * uFade; o = vec4(vec3(.93, .97, 1.) * k, k); }';
  // the spear: flat faces of dark and pale metal that mirror the horizon behind the viewer and the sun where it is
  const SPEAR_V = HEAD + `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 e; layout(location=3) in float m; uniform vec4 uBox; uniform vec2 uC; uniform float uTurn, uNod; out vec3 P, N, E; out float M, Y, X, Fi;
vec3 rot(vec3 a){ float c = cos(uTurn), s = sin(uTurn); a = vec3(a.x * c + a.z * s, a.y, -a.x * s + a.z * c); c = cos(uNod); s = sin(uNod); return vec3(a.x, a.y * c - a.z * s, a.y * s + a.z * c); }
void main(){ P = rot(p); N = rot(n); E = e; M = mod(m, 2.); Fi = step(1.5, m); Y = p.y; X = p.x; float k = 11. / (11. - P.z); vec2 q = uC + vec2(P.x, -P.y) * k * uBox.z; gl_Position = vec4(q.x / 960. - 1., 1. - q.y / 540., -P.z * .2, 1.); }`;
  const SPEAR_F = HEAD + `
in vec3 P, N, E; in float M, Y, X, Fi; out vec4 o; uniform vec3 uL, uLimb; uniform float uDay, uFade, uPx, uTime, uEx, uTurn;
float h1(float x){ return fract(sin(x * 127.1) * 43758.5); } float n1(float x){ float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
vec3 env(vec3 d, float r){   // what the metal sees: black sky, the Earth's bright edge, the ground below it, the sun
  float y = d.y + .16 + .10 * d.x * d.x, w = .05 + r * .35; vec3 c = mix(vec3(.012, .02, .045), vec3(.05, .09, .18), smoothstep(.9, 0., y));
  c += uLimb * exp(-y * y / (w * w)) * (1.15 - r); c += mix(vec3(.045, .06, .10), uLimb * .42, uDay) * smoothstep(.02, -.5, y);
  c += vec3(.30, .42, .62) * smoothstep(.35, 1., d.x * -.55 + d.y * .5 + .35) * .55;                    // a soft light over the left shoulder
  float s = max(dot(d, uL), 0.); c += vec3(1., .93, .82) * (pow(s, mix(90., 14., r)) * 1.9 + pow(s, 5.) * .22) * uEx; return c; }
void main(){ vec3 V = normalize(vec3(0., 0., 11.) - P), Nn = normalize(N);
  vec3 fw = fwidth(E), ed = E / max(fw, 1e-5) / uPx; float dm = min(ed.x, min(ed.y, ed.z));        // px from the nearest real edge
  float br = (n1(P.x * 260.) - .5) * .010 + (n1(P.x * 90. + Y * .7) - .5) * .008; Nn = normalize(Nn + vec3(br, 0., 0.));
  float rough = mix(.14, .26, M), ndv = max(dot(Nn, V), 0.), f0 = mix(.055, .20, M), fr = f0 + (1. - f0) * pow(1. - ndv, 5.);
  vec3 base = mix(vec3(.007, .009, .062), vec3(.085, .215, .42), M);
  float dl = max(dot(Nn, uL), 0.) * uEx, key = max(dot(Nn, normalize(vec3(-.62, .30, .72))), 0.), low = smoothstep(.55, -1.15, Y);
  vec3 c = base * (mix(vec3(.12, .15, .24), vec3(.24, .30, .42), uDay) + vec3(1., .94, .86) * dl * 1.2 + vec3(.42, .54, .78) * key * .5);
  // polished: each face mirrors the horizon ahead of it, a bright curved line with the dark of space over it and the Earth under it
  float hw = Y > -.6 ? .28 * (1.26 - Y) / 1.86 : .28 * (Y + 1.172) / .572, u = clamp(abs(X) / max(hw, 1e-3), 0., 1.), sd = X < 0. ? -1. : 1.;
  float yr = mix(-.02 + .20 * u * u - .10 * u + sd * uTurn * .55, -.90 + .42 * (abs(X) - .28) + sd * uTurn * .3, Fi) + (M > .5 ? .16 : 0.) * (1. - Fi), q = Y - yr + (n1(P.x * 60.) - .5) * .004;
  float soft = mix(1., .45, M); vec3 land = uLimb * mix(vec3(.20, .30, .46), vec3(.34, .40, .44), n1(X * 9. + Y * 5.) * .6) * (.62 + .38 * n1(Y * 13. + X * 21.)) * exp(max(q, -1.4) * .55);
  vec3 mir = mix(land, vec3(.008, .014, .040) + vec3(.020, .040, .100) * exp(-max(q, 0.) * 2.2), smoothstep(-.012 / soft, .012 / soft, q));
  mir += uLimb * (exp(-abs(q) * (q > 0. ? 17. : 48.) * soft) * .85 + exp(-max(q, 0.) * 5.) * .10 * step(0., q)) * mix(1.1, .8, M);
  c += mir * mix(vec3(.30, .37, .92) * .46, vec3(.72, .90, 1.05) * .62, M) * (.55 + .45 * smoothstep(1.3, .1, abs(Y - yr)));
  vec3 R = normalize(P * vec3(1.5, .62, .62) + reflect(-V, Nn)); c += env(R, rough) * fr * mix(vec3(.40, .48, 1.), vec3(.86, .95, 1.), M) * .8;
  c *= mix(1., .55, smoothstep(-.1, 1.25, Y)); c *= mix(.86, 1.12, mix(u, 1. - u, M));                // darker towards the ridge on one side, brighter on the other
  float bev = exp(-dm * dm / .9); c += (vec3(.45, .62, 1.) * .10 + env(normalize(R + vec3(0., .25, .3)), .5) * .42) * bev * mix(.45, .8, M) * mix(1., .55, smoothstep(-.2, 1.2, Y));
  float sw = mod(uTime, 16.) / 3.4, g = exp(-pow((Y - 1.35 + sw * 3.2) * 4.2 + P.x * 1.6, 2.)) * step(sw, 1.); c += vec3(.50, .72, 1.) * g * (.035 + .55 * bev);   // light runs down it
  c = 1. - exp(-c * 1.5); o = vec4(pow(c, vec3(1. / 2.2)), 1.) * uFade; }`;
  const GLOW_V = HEAD + 'uniform vec2 uC; uniform float uSz; out vec2 q; void main(){ q = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.; vec2 p = uC + q * uSz * vec2(1., 1.); gl_Position = vec4(p.x / 960. - 1., 1. - p.y / 540., 0., 1.); }';
  const GLOW_F = HEAD + 'in vec2 q; out vec4 o; uniform vec3 uTint; uniform float uK; void main(){ float r = length(q); if (r > 1.) discard; float k = pow(1. - r, 2.6) * uK; o = vec4(uTint * k, k * .5); }';

  // ---- the spear's faces, in the logo's own coordinates (globe radius 1; app/src/emblem-v7/emblem.js) ------------
  function spearMesh() {
    const hd = 0.19, A = [0, 1.26, 0], T = [0, -1.172, 0], L = [-0.28, -0.6, 0], R = [0.28, -0.6, 0], F = [0, -0.6, hd], B = [0, -0.6, -hd], out = [];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(...a);
    // e: each corner's distance to the three sides; a side that is only a seam inside one face is pushed far away
    const tri = (a, b, c, ctr, m, real = [1, 1, 1]) => {
      let n = norm(cross(sub(b, a), sub(c, a))); const cen = mul(add(add(a, b), c), 1 / 3); if (dot(n, sub(cen, ctr(cen))) < 0) n = mul(n, -1);
      const ar = len(cross(sub(b, a), sub(c, a))), H = [ar / len(sub(c, b)), ar / len(sub(a, c)), ar / len(sub(b, a))];
      [a, b, c].forEach((p, i) => { const e = [0, 1, 2].map((k) => (real[k] ? (k === i ? H[k] : 0) : 9)); out.push(...p, ...n, ...e, m); });
    };
    const axis = (c) => [0, c[1], 0];
    for (const [a, b, c] of [[A, L, F], [A, B, L], [T, L, F], [T, B, L]]) tri(a, b, c, axis, 0);
    for (const [a, b, c] of [[A, F, R], [A, R, B], [T, F, R], [T, R, B]]) tri(a, b, c, axis, 1);
    for (const sx of [-1, 1]) {
      const P1 = [0.28 * sx, -0.6, 0], P2 = [0.862 * sx, -1.16, 0], P3 = [0.12 * sx, -0.932, 0], cx = (P1[0] + P2[0] + P3[0]) / 3, cy = (P1[1] + P2[1] + P3[1]) / 3, ctr = () => [cx, cy, 0], m = sx < 0 ? 3 : 2;
      for (const z of [0.055, -0.055]) { const M = [cx, cy, z]; tri(P1, P2, M, ctr, m, [0, 0, 1]); tri(P2, P3, M, ctr, m, [0, 0, 1]); tri(P3, P1, M, ctr, m, [0, 0, 0]); }
    }
    return new Float32Array(out);
  }

  class SpaceWindow extends HTMLElement {
    static get observedAttributes() { return ['view', 'shade', 'emblem', 'paused', 'lat', 'lon', 'sats', 'quality']; }
    connectedCallback() {
      if (this._on) return; this._on = true;
      this.style.display = 'block';
      const c = this.cv = document.createElement('canvas'); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; this.appendChild(c);
      const gl = this.gl = c.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: this.hasAttribute('keep') });
      if (!gl) { this._noGl(); return; }
      c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this._lost = true; });
      c.addEventListener('webglcontextrestored', () => { this._lost = false; this._setup(); });
      this._t0 = performance.now(); this._ratio = 1; this._slow = 0; this._offset = 0;
      this._V = this._target(); this._A = { shade: this._num('shade', 1), emblem: this._num('emblem', 1) };
      this._setup();
      this._loop = (now) => { if (!this._on) return; this._raf = requestAnimationFrame(this._loop); this._tick(now); };
      this._raf = requestAnimationFrame(this._loop);
    }
    disconnectedCallback() { this._on = false; cancelAnimationFrame(this._raf); const e = this.gl && this.gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); this.gl = null; this.innerHTML = ''; }
    _noGl() { this.cv.remove(); this.style.background = `#02050c url(${ASSETS}still.jpg) center/cover no-repeat`; this.dispatchEvent(new CustomEvent('window-ready')); }
    _num(k, d) { const v = parseFloat(this.getAttribute(k)); return Number.isFinite(v) ? v : d; }
    _on1(k) { return this.getAttribute(k) !== 'off'; }
    _target() {
      const n = this.getAttribute('view') || 'home', v = VIEWS[n] || VIEWS.home;
      return Object.assign({ amb: 1 }, v, { at: n === 'site' ? { lat: this._num('lat', 28.5), lon: this._num('lon', -80.6) } : v.at });
    }
    attributeChangedCallback(k, a, b) {
      if (!this._on || a === b) return;
      if (k === 'view' || k === 'lat' || k === 'lon') this._fly();
      else if (k === 'shade' || k === 'emblem') this._fade = { from: Object.assign({}, this._A), to: { shade: this._num('shade', 1), emblem: this._num('emblem', 1) }, t: performance.now(), ms: this._num('fade-ms', 1400) };
    }
    /** The camera's flight to the view named now; a far place is reached over the top, higher the farther it is. */
    _fly() {
      const to = this._target(), ms = this._num('fly-ms', 4200);
      if (ms <= 0) { this._V = to; this._F = null; return; }
      const from = this._V, a = ll(from.at.lat, from.at.lon), b = ll(to.at.lat, to.at.lon);
      this._F = { from, to, a, b, far: Math.acos(Math.min(1, Math.max(-1, dot(a, b)))), t: performance.now(), ms };
    }
    /** One day and one night over the Earth in `sec` seconds, then now again. */
    timelapse(sec = 40) { if (!this._lapse) this._lapse = { t: performance.now(), ms: sec * 1000 }; }
    now() { const f = this.getAttribute('time'); const base = f ? (/^\d+$/.test(f) ? Number(f) : Date.parse(f)) : (window.wallNow ? window.wallNow() : Date.now()); return base + this._offset; }

    // ---- GL set-up --------------------------------------------------------------------------------------
    _prog(vs, fs) {
      const gl = this.gl, p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error('window shader', gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
      gl.linkProgram(p); const u = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
      return { p, u };
    }
    _setup() {
      const gl = this.gl; this._ready = false;
      this.P = { earth: this._prog(QUAD, EARTH), stars: this._prog(STARS_V, STARS_F), sats: this._prog(SATS_V, SATS_F), orb: this._prog(ORB_V, ORB_F), dot: this._prog(DOT_V, DOT_F), spear: this._prog(SPEAR_V, SPEAR_F), glow: this._prog(GLOW_V, GLOW_F) };
      this.vao0 = gl.createVertexArray();
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      const small = max < 4096 || Math.max(screen.width, screen.height) < 1000;      // a phone, also in a frame (the remote's preview): half-size pictures
      const tex = (px) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px)); return t; };
      this.T = {};
      const load = (k, file, wrap, gray) => new Promise((res) => {
        this.T[k] = tex(gray ? [0, 0, 0, 255] : [6, 14, 30, 255]);
        const im = new Image(); im.decoding = 'async'; im.crossOrigin = 'anonymous';
        im.onload = () => { if (!this.gl || gl !== this.gl) return res(); let src = im;
          if (small && im.width > 2048) { src = document.createElement('canvas'); src.width = im.width >> 1; src.height = im.height >> 1; src.getContext('2d').drawImage(im, 0, 0, src.width, src.height); }
          gl.bindTexture(gl.TEXTURE_2D, this.T[k]); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
          gl.texImage2D(gl.TEXTURE_2D, 0, gray ? gl.R8 : gl.RGBA, gray ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); res(k); };
        im.onerror = () => { im.onerror = () => { console.warn('window picture failed', file); res(); };     // once more, by another way
          fetch(ASSETS + file).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((b) => { im.src = URL.createObjectURL(b); }).catch(() => im.onerror()); };
        im.src = ASSETS + file; });
      const reg = Promise.all([load('tDay', 'region-day.jpg'), load('tNight', 'region-night.jpg', 0, 1), load('tLand', 'region-land.png', 0, 1)]).then((r) => { this._hasReg = r.every(Boolean) ? 1 : 0; });
      const wor = Promise.all([load('wDay', 'world-day.jpg', 1), load('wNight', 'world-night.jpg', 1, 1), load('wLand', 'world-land.png', 1, 1), load('wCloud', 'clouds.jpg', 1, 1)]);
      const sta = fetch(ASSETS + 'stars.bin').then((r) => r.arrayBuffer()).then((buf) => {
        const n = buf.byteLength / 8, dv = new DataView(buf), f = new Float32Array(n * 5);
        for (let i = 0; i < n; i++) { const ra = dv.getUint16(i * 8, true) / 65535 * 2 * Math.PI, de = dv.getInt16(i * 8 + 2, true) / 300 * D2R; f.set([Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de), dv.getInt16(i * 8 + 4, true) / 100, dv.getInt16(i * 8 + 6, true) / 100], i * 5); }
        if (!this.gl) return; this.nStars = n; this.vStars = this._vao(f, [4, 1]); }).catch((e) => console.warn('stars failed', e));
      this.vSpear = this._vao(this._mesh = this._mesh || spearMesh(), [3, 3, 3, 1]); this.nSpear = this._mesh.length / 10;
      let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, S = []; this.nSats = 64;
      for (let i = 0; i < this.nSats; i++) { const r = [[53, 550], [97.6, 520], [51.6, 415], [43, 600], [87.9, 1200], [70, 780]][i % 6], row = [r[0] * D2R, rnd() * 6.283, rnd(), 1 + r[1] / 6371, rnd() * 6.283, i + 1]; for (let k = 0; k < 6; k++) S.push(...row); }
      this.vSats = this._vao(new Float32Array(S), [4, 2]);
      Promise.all([reg, wor, sta]).then(() => { if (!this.gl) return; this._ready = true; this._readyAt = performance.now(); this.dispatchEvent(new CustomEvent('window-ready', { bubbles: true })); });
    }
    _vao(data, sizes) {
      const gl = this.gl, v = gl.createVertexArray(), b = gl.createBuffer(), st = sizes.reduce((x, y) => x + y, 0) * 4; gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      let o = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, o); o += n * 4; }); gl.bindVertexArray(null); return v;
    }

    // ---- frames -------------------------------------------------------------------------------------------
    /** Drawing pixels per stage pixel: the screen's own (its density × the stage's scale × the browser's zoom), at most
     *  1 (2 with quality="ultra"), lowered step by step on a computer that cannot keep up. */
    _size() {
      const r = this.getBoundingClientRect(), w = this.clientWidth || 1920, z = window.__pageScale ? window.__pageScale() : 1;
      const k = Math.min(this.getAttribute('quality') === 'ultra' ? 2 : 1.34, (r.width / w || 1) * (window.devicePixelRatio || 1) * z) * this._ratio;
      const W = Math.max(320, Math.round(w * k)), H = Math.max(180, Math.round((this.clientHeight || 1080) * k));
      if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
      return k;
    }
    /** Keeps the window light on a weak computer: fewer pixels when pictures take over 40 ms, and with the fewest still
     *  not enough (no graphics card at all), a picture every 20 seconds: the Earth turns slowly, so little is lost. */
    _govern(now) {
      const d = now - (this._last || now); this._last = now; if (d <= 0 || d > 4000 || !this._readyAt || now - this._readyAt < 4000) return;
      this._sum = (this._sum || 0) + d; this._n = (this._n || 0) + 1; if (this._sum < 6000 || this._n < 8) return;
      const avg = this._sum / this._n; this._sum = this._n = 0; if (avg <= 42) return;
      if (this._ratio > .4) this._ratio *= avg > 90 ? .6 : .82; else if (avg > 120) this._slow = true;
    }
    _tick(now) {
      if (!this.gl || this._lost || this.hasAttribute('paused') || document.hidden) { this._last = 0; return; }
      if (this._hold) return;
      // 30 pictures a second are plenty for a scene this calm; the emblem's light and the flights ask for all of them
      const busy = this._F || this._fade || this._lapse; if (!busy && now - (this._drawn || 0) < (this._slow ? 20e3 : 30)) return; this._drawn = now;
      this._govern(now); this._draw((now - this._t0) / 1000, now);
    }
    renderAt(ms, tSec) { this._hold = true; this.setAttribute('time', String(ms)); this._size(); this._draw(tSec, tSec * 1000 + (this._t0 || 0)); this.gl.finish(); }
    _state(now) {
      let f = this._F;
      if (f) {
        const u = Math.min(1, (now - f.t) / f.ms), k = ease(u), at = slerp(f.a, f.b, k), v = { at: { lat: Math.asin(at[2]) / D2R, lon: Math.atan2(at[1], at[0]) / D2R } };
        for (const q of VIEW_KEYS) v[q] = f.from[q] + (f.to[q] - f.from[q]) * k; v.alt += Math.sin(Math.PI * k) * f.far * .55; this._V = v; if (u >= 1) { this._V = f.to; this._F = null; }
      }
      f = this._fade;
      if (f) { const u = Math.min(1, (now - f.t) / f.ms), k = ease(u); for (const q in f.to) this._A[q] = f.from[q] + (f.to[q] - f.from[q]) * k; if (u >= 1) this._fade = null; }
      f = this._lapse;
      if (f) { const u = Math.min(1, (now - f.t) / f.ms); this._offset = ease(u) * 864e5; if (u >= 1) { this._offset = 0; this._lapse = null; } }
    }
    _draw(t, now) {
      const gl = this.gl, P = this.P; if (!gl || gl.isContextLost()) return;
      this._state(now); const k = this._size(), ms = this.now(), fx = this._on1('fx');
      const swing = fx && this._on1('sway') ? Math.sin(t / 95) * 11 : 0, C = this._C = camera(this._V, swing), sun = sunAt(ms), moon = moonAt(ms);
      const lum = (1 - dot(sun, moon)) / 2, here = dot(norm(add(C.P, mul(C.F, 0.6))), sun), day = Math.min(1, Math.max(0, (dot(ll(this._V.at.lat, this._V.at.lon), sun) + .12) / .4));
      gl.viewport(0, 0, this.cv.width, this.cv.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.vao0);
      const cam = (p) => { gl.useProgram(p.p); gl.uniform3fv(p.u.uP, C.P); gl.uniform3fv(p.u.uR, C.R); gl.uniform3fv(p.u.uU, C.U); gl.uniform3fv(p.u.uF, C.F); gl.uniform2f(p.u.uT, C.tx, C.ty); if (p.u.uSun) gl.uniform3fv(p.u.uSun, sun); };
      let e = P.earth; cam(e); gl.uniform3fv(e.u.uMoon, moon); gl.uniform1f(e.u.uMoonL, lum * lum); gl.uniform4f(e.u.uReg, 4, 68, 13, 51.4); gl.uniform1f(e.u.uHasReg, this._hasReg || 0);
      gl.uniform1f(e.u.uCloudX, .018 + .016 * Math.sin(ms / 864e5 * 2.1) + (fx ? .0016 * Math.sin(t / 700) : 0)); gl.uniform1f(e.u.uShade, this._A.shade); gl.uniform1f(e.u.uGlow, 1); gl.uniform1f(e.u.uG, gmst(ms)); gl.uniform1f(e.u.uMw, 1 - .6 * day); gl.uniform1f(e.u.uAmb, this._V.amb || 1); gl.uniform1f(e.u.uSteps, this._ratio < .7 ? 9 : 14);
      ['tDay', 'tNight', 'tLand', 'wDay', 'wNight', 'wLand', 'wCloud'].forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.T[n]); gl.uniform1i(e.u[n], i); });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      if (this.vStars) { e = P.stars; cam(e); gl.uniform1f(e.u.uG, gmst(ms)); gl.uniform1f(e.u.uPx, Math.max(.6, k)); gl.uniform1f(e.u.uDim, (1 - .45 * day) * Math.min(1, (k / .6) ** 1.6)); gl.uniform1f(e.u.uTime, fx ? t : 0); gl.bindVertexArray(this.vStars); gl.drawArrays(gl.POINTS, 0, this.nStars); }
      const ns = Math.min(this.nSats, this._num('sats', 24)); if (ns > 0) { e = P.sats; cam(e); gl.uniform1f(e.u.uTime, 900 + t); gl.uniform1f(e.u.uPx, 1); gl.uniform1f(e.u.uN, ns + .5); gl.bindVertexArray(this.vSats); gl.drawArrays(gl.TRIANGLES, 0, this.nSats * 6); }
      if (this._A.emblem > .002) this._emblem(t, k, C, sun, day, fx);
      gl.bindVertexArray(null);
      this._frames = (this._frames || 0) + 1; if (this._ready && !this._shown) { this._shown = true; this.dispatchEvent(new CustomEvent('window-frame', { bubbles: true })); }
    }
    /** The directorate's emblem, standing over Israel: the spear, its two crossing orbits behind it. */
    _emblem(t, k, C, sun, day, fx) {
      const gl = this.gl, P = this.P, A = this._A.emblem, U = 252, cx = 960, cy = 372 + (1 - A) * 26, box = [0, 0, U, 0];
      const L = norm([dot(sun, C.R), dot(sun, C.U), -dot(sun, C.F)]), up = dot(ll(this._V.at.lat, this._V.at.lon), sun);
      const limb = [0, 1, 2].map((i) => [.10, .22, .26][i] * (1 - day) + [.62, .86, 1.12][i] * day), sunK = Math.min(1, Math.max(0, (up + .16) / .2));
      const tint = [.62, .82, 1];
      gl.bindVertexArray(this.vao0); gl.blendFunc(gl.ONE, gl.ONE);
      let e = P.glow; gl.useProgram(e.p); gl.uniform2f(e.u.uC, cx, cy + 40); gl.uniform1f(e.u.uSz, 520); gl.uniform3f(e.u.uTint, .10, .20, .42); gl.uniform1f(e.u.uK, .34 * A); gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (const r of [{ tilt: 30, dir: 1, ph: 2.5 }, { tilt: -30, dir: -1, ph: .64 }]) {
        const a = r.ph + r.dir * (fx ? t : 0) * 2 * Math.PI / 64; e = P.orb; gl.useProgram(e.p); gl.uniform4fv(e.u.uBox, box); gl.uniform2f(e.u.uC, cx, cy - 6); gl.uniform1f(e.u.uTilt, r.tilt * D2R); gl.uniform1f(e.u.uOpen, 79 * D2R); gl.uniform1f(e.u.uRr, 1.45 * (.9 + .1 * A));
        gl.uniform1f(e.u.uPhase, a); gl.uniform1f(e.u.uDir, r.dir); gl.uniform1f(e.u.uPx, 1); gl.uniform1f(e.u.uFade, A); gl.uniform3fv(e.u.uTint, tint); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 514);
        for (const h of [0, Math.PI]) { e = P.dot; gl.useProgram(e.p); gl.uniform4fv(e.u.uBox, box); gl.uniform2f(e.u.uC, cx, cy - 6); gl.uniform1f(e.u.uTilt, r.tilt * D2R); gl.uniform1f(e.u.uOpen, 79 * D2R); gl.uniform1f(e.u.uRr, 1.45 * (.9 + .1 * A)); gl.uniform1f(e.u.uA, a + h); gl.uniform1f(e.u.uPx, k); gl.uniform1f(e.u.uFade, A); gl.drawArrays(gl.POINTS, 0, 1); }
      }
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      e = P.spear; gl.useProgram(e.p); gl.uniform4fv(e.u.uBox, box); gl.uniform2f(e.u.uC, cx, cy); gl.uniform1f(e.u.uTurn, (fx ? Math.sin(t / 21) * 15 : 0) * D2R); gl.uniform1f(e.u.uNod, -4 * D2R);
      gl.uniform3fv(e.u.uL, L); gl.uniform3fv(e.u.uLimb, limb); gl.uniform1f(e.u.uDay, day); gl.uniform1f(e.u.uFade, A); gl.uniform1f(e.u.uPx, k); gl.uniform1f(e.u.uTime, fx ? t : 9); gl.uniform1f(e.u.uEx, sunK);
      gl.bindVertexArray(this.vSpear); gl.drawArrays(gl.TRIANGLES, 0, this.nSpear); gl.disable(gl.DEPTH_TEST);
    }
    /** A place's point on the stage (1920×1080 px), or null when the Earth hides it or it is out of the picture's plane. */
    project(lat, lon, h = 0) {
      const C = this._C || camera(this._V || VIEWS.home, 0), p = mul(ll(lat, lon), 1 + h), r = add(p, mul(C.P, -1)), z = dot(r, C.F);
      if (z <= 0 || dot(p, C.P) < 1 + h * .5) return null;
      return { x: 960 + dot(r, C.R) / z / C.tx * 960, y: 540 - dot(r, C.U) / z / C.ty * 540 };
    }
  }
  customElements.define('space-window', SpaceWindow);
  window.wallSky = { sunAt, moonAt };
})();
