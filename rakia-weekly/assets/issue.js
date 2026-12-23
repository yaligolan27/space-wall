// Flies the newsletter (pages built by scripts/build-newsletter.mjs): one screen at a time, the globe (earth.js) turns to
// where the story happened, the star lands there and the globe tells the story (FX). Then the picture from the article opens
// out of that point and floods the whole screen, while the globe goes on playing in the small circle beside the headline.
// A tap swaps the two. Also the "week in a minute" button, the list of all stories, the sheet with a story's depth, the
// launch countdown with live times, and the calendar.
// Without WebGL the pictures simply cross-fade; with reduced motion nothing flies.
(function () {
  var $ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var root = document.documentElement, reel = document.querySelector('.reel');
  if (!reel) return;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var RAD = Math.PI / 180, clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); }, mix = function (a, b, t) { return a + (b - a) * t; };
  var step = function (a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  var inOut = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }, out = function (t) { return 1 - Math.pow(1 - t, 3); };
  var vec = function (lon, lat, r) { r = r || 1; var c = Math.cos(lat * RAD); return [r * c * Math.sin(lon * RAD), r * Math.sin(lat * RAD), r * c * Math.cos(lon * RAD)]; };
  var make = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var point = function (el) { var a = el && el.getAttribute('data-at'); return a ? a.split(',').map(Number) : null; };

  // ---- the scenes ----
  var scenes = $('.scene').map(function (el) {
    var img = el.querySelector('.pic span'), m = img && /url\(["']?([^"')]+)/.exec(img.getAttribute('style') || '');
    return { el: el, tx: el.querySelector('.tx'), view: el.getAttribute('data-view'), at: point(el), fx: el.getAttribute('data-fx'), pic: m ? el.querySelector('.pic') : null, src: m && m[1], ready: false, orb: el.querySelector('.orb') };
  });
  scenes.forEach(function (s) {   // the small circle: the picture waits in it while the globe tells the story, and then the globe does
    if (!s.src || !s.orb) return; var b = s.swap = make('button', 'swap'); b.type = 'button'; b.setAttribute('aria-label', 'להחליף בין התמונה לאנימציה'); s.orb.appendChild(b); b.addEventListener('click', function () { swap(); });
  });
  var focus = null;   // the story open in the sheet, which the globe then shows
  var active = 0, pos = 0, W = 1, H = 1, phone = true;
  $('.story h3 a').forEach(function (a) {   // the headline comes in word by word
    if (a.children.length) return;
    var words = a.textContent.split(' '); a.textContent = '';
    words.forEach(function (w, i) { var s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i); s.textContent = w; a.appendChild(s); if (i < words.length - 1) a.appendChild(document.createTextNode(' ')); });
  });
  /** Who is telling now: the headline open in the sheet, or the scene on the screen. Each has a picture of its own. */
  var teller = function () { return focus && focus.tell || scenes[active]; };
  /** Only the pictures around the reader stay unpacked in memory, and the one still closing. */
  var keepNear = function () { scenes.concat(extra).forEach(function (s, k) { if (s.pic) s.pic.classList.toggle('near', s.ready && (Math.abs(k - active) < 2 && k < scenes.length || s === shown || s === teller())); }); };
  var extra = [], shown = null;   // extra: headlines whose picture was opened. shown: whose picture lies under the canvas
  var raise = function (s) { if (shown && shown.pic) shown.pic.classList.remove('up', 'lit'); shown = s; if (s.pic) s.pic.classList.add('up'); keepNear(); };
  /** The picture, and behind it the same picture as a wash of colour that covers the rest of the screen. */
  var dress = function (s, ratio) {
    if (!s.pic) { s.pic = make('div', 'pic strip'); s.pic.appendChild(make('span')).style.backgroundImage = 'url("' + s.src + '")'; reel.insertBefore(s.pic, reel.firstChild); extra.push(s); }
    s.pic.insertBefore(make('i', 'wash'), s.pic.firstChild).style.backgroundImage = 'url("' + s.src + '")'; s.pic.appendChild(make('i', 'tint'));
    s.pic.style.setProperty('--ratio', ratio); if (s.swap) s.swap.style.backgroundImage = 'url("' + s.src + '")';
    s.ready = true; if (s === shown) s.pic.classList.add('up'); keepNear(); wake();
  };
  /** A picture is fetched when its story is the next one, so the phone doesn't load the whole issue at once. */
  var fetchPic = function (s) {
    if (!s || !s.src || s.asked) return; s.asked = true;
    var im = new Image(); im.onload = function () { dress(s, im.naturalWidth / im.naturalHeight || 1.5); };
    im.onerror = function () {
      var still = !live && !earth && s.pic && s.el.getAttribute('data-still');   // no globe either: the drawn scene stands in
      if (still && still !== s.src) { s.src = still; s.asked = false; s.el.classList.add('bare'); s.pic.querySelector('span').style.backgroundImage = 'url("' + still + '")'; return fetchPic(s); }
      s.pic = null; s.el.classList.add('bare'); if (live && cam && scenes[active] === s && !focus) flyTo(active, performance.now());   // the globe tells it alone
    };
    im.src = s.src;
  };

  // ---- the globe ----
  var canvas = document.getElementById('earth'), base = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
  var maps = window.EARTH_MAPS || { day: base + 'earth/day.jpg', lights: base + 'earth/lights.jpg', clouds: base + 'earth/clouds.jpg' };
  var earth = null; try { earth = window.Earth && window.Earth(canvas, maps); } catch (e) { earth = null; }
  var live = false, flat = function () {
    live = false; earth = null; canvas.style.display = 'none'; root.classList.add('flat');
    scenes.forEach(function (s) {   // the drawn still of the same story stands in for the globe
      var still = s.view === 'story' && !s.pic && s.el.querySelector('.card-img[hidden],.lead-img[hidden]'), m = still && /url\(["']?([^"')]+)/.exec(still.getAttribute('style') || ''); if (!m) return;
      s.pic = document.createElement('div'); s.pic.className = 'pic'; still.hidden = false; s.pic.appendChild(still); s.el.insertBefore(s.pic, s.el.firstChild); s.src = m[1];
    });
    fetchPic(scenes[active]); fetchPic(scenes[active + 1]);
  };
  if (!earth) flat();
  else { earth.ready.then(function () { live = true; t0 = performance.now(); born = t0; canvas.classList.add('on'); wake(); }, flat); earth.onLost(flat); }

  /** Where the sun stands overhead right now, so day and night on the globe are the real ones. */
  var sunAt = function (ms) {
    var d = ms / 864e5 + 2440587.5 - 2451545, g = (357.529 + .98560028 * d) * RAD, l = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD;
    var ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD, dec = Math.asin(Math.sin(e) * Math.sin(l)) / RAD, gmst = (18.697374558 + 24.06570982441908 * d) * 15;
    return [((ra - gmst) % 360 + 540) % 360 - 180, dec];
  };
  var sun = sunAt(Date.now());
  /** The opening looks along the line between day and night, on the side that is nearer to Israel. */
  var opening = (function () {
    var wrap = function (x) { return ((x % 360) + 540) % 360 - 180; }, eve = wrap(sun[0] + 106), dawn = wrap(sun[0] - 106);
    return Math.abs(wrap(eve - 45)) <= Math.abs(wrap(dawn - 45)) ? { lon: eve, lat: 38, roll: -46 } : { lon: dawn, lat: 38, roll: 46 };
  })();

  /** How close the globe comes for each effect, and how far above its centre the place stands (in radii). */
  var FRAMING = { launch: [1, .5], swarm: [.84, .34], strike: [1.16, .4], watch: [1.4, .3], track: [1.5, .4], jam: [1.2, .36], links: [.86, .46] };
  /** The camera for a scene: where the globe stands (CSS pixels), which way it is turned, how dark the text's side is. */
  var camera = function (s) {
    if (focus && (phone || s.view !== 'story')) {
      if (!focus.at) return { r: phone ? H * .1 : H * .3, cx: phone ? W * .5 : W * .25, cy: phone ? H * .15 : H * .5, lon: 35, lat: 16, roll: -14, scrim: [0, .3, .6, 0], spin: 1 };
      var fr = phone ? Math.max(W * .8, H * .34) : H * .74, fx = phone ? W * .5 : W * .28, fy = phone ? H * .15 : H * .44;
      return { r: fr, cx: fx, cy: fy + .3 * fr, lon: focus.at[0], lat: focus.at[1] - Math.asin(.3) / RAD, roll: 0, px: fx, py: fy, scrim: [0, .3, .6, 0] };
    }
    var v = s.view, at = s.at, c, words = Math.min(.86, (s.tx.offsetHeight + parseFloat(getComputedStyle(s.el).paddingBottom)) / H);   // the share of the height the text takes
    if (v === 'open') c = phone ? { r: W * 1.18, cx: W * .5, top: H * .5 } : { r: Math.max(W * .62, H * .9), cx: W * .5, top: H * .56 };
    if (c) { c.cy = c.top + c.r; c.lon = opening.lon; c.lat = opening.lat; c.roll = opening.roll; c.scrim = [1, -.05, phone ? .42 : .34, 0]; return c; }
    if ((v === 'story' || v === 'launch') && at) {
      var f = v === 'launch' ? [1, .6] : FRAMING[s.fx] || [1, .3], r = f[0] * (phone ? Math.max(W * .98, H * .42) : H * (v === 'launch' ? .66 : .74)), up = f[1];
      var px = phone ? W * .5 : W * .33, py = phone ? H * (v === 'launch' ? Math.min(.31, (1 - words) * .78) : .33) : H * (v === 'launch' ? .47 : .44);
      return { r: r, cx: px, cy: py + up * r, lon: at[0], lat: at[1] - Math.asin(up) / RAD, roll: 0, px: px, py: py, words: words, scrim: phone ? [1, words - .17, words + .15, 0] : [1, -.2, .1, .62] };
    }
    if (v === 'story') return { r: phone ? Math.min(W * .37, H * .2) : H * .3, cx: phone ? W * .5 : W * .27, cy: phone ? H * .36 : H * .5, lon: 35, lat: 16, roll: -14, scrim: [0, .3, .6, 0], spin: 1 };
    if (v === 'hang') return { r: phone ? W * .62 : H * .36, cx: phone ? W * .5 : W * .24, cy: phone ? -W * .2 : H * .5, lon: 40, lat: phone ? 42 : 12, roll: phone ? 0 : -14, scrim: [0, .3, .6, 0], spin: 1 };
    var room = H * (1 - words) - 96, small = clamp(room * .46, H * .06, Math.min(W * .3, H * .16));   // between the bar and the heading
    return { r: phone ? small : H * (v === 'end' ? .3 : .34), cx: phone ? W * .5 : W * .27, cy: phone ? 96 + Math.max(small, room * .5) : H * .5, lon: 35, lat: 16, roll: -14, scrim: [0, .3, .6, 0], spin: 1 };
  };

  /** How long the globe tells a story, in seconds, before the picture opens. */
  var HOLD = { launch: 3.4, swarm: 2.8, strike: 4, watch: 3.6, track: 3.2, jam: 3.2, links: 3 };
  /** The reader asks for the other one: the picture, or the globe and what moves on it. */
  var swap = function () { var s = teller(); if (!live || !s.pic || !s.ready) return; stop(); s.wish = open > 0 && s.wish !== 'globe' ? 'globe' : 'picture'; wake(); };
  var cam = null, fromCam = null, toCam = null, fly0 = 0, flyFor = 1, flown = 1, dist = 0, turn = 0, open = 0, pin = null, spin = [0, 0], push = 0;
  var mouth = [0, 0];   // where the picture opens
  var starFrom = null, starTo = null, t0 = performance.now(), born = 0, last = 0, clock = 0;
  var angle = function (a, b) { a = vec(a[0], a[1]); b = vec(b[0], b[1]); return Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)); };
  var shortest = function (a, b) { return a + ((((b - a) % 360) + 540) % 360 - 180); };

  /** Leaves for a scene from wherever the camera is now. */
  var flyTo = function (i, now) {
    var s = scenes[i]; toCam = camera(s); fromCam = cam ? copy(cam) : copy(toCam); toCam.lon = shortest(fromCam.lon, toCam.lon);
    dist = angle([fromCam.lon, fromCam.lat], [toCam.lon, toCam.lat]);
    fly0 = now; flyFor = calm || !cam ? 1 : 850 + 420 * Math.min(1.6, dist); flown = 0; turn = 0;
    if (toCam.words) s.el.style.setProperty('--w', toCam.words.toFixed(3));
    starFrom = pin; starTo = (focus || s).at || null; pin = null; pulse = 0; teller().wish = null;
  };
  /** The camera moves without being seen, because an open picture covers it. */
  var settle = function () { var dark = cam.scrim; toCam = camera(scenes[active]); toCam.lon = shortest(cam.lon, toCam.lon); cam = copy(toCam); cam.scrim = dark; mouth = [toCam.px || toCam.cx, toCam.py || toCam.cy]; };
  var copy = function (o) { var c = {}; for (var k in o) c[k] = Array.isArray(o[k]) ? o[k].slice() : o[k]; return c; };
  var matrix = function (lon, lat, roll) {
    var ca = Math.cos(-lon * RAD), sa = Math.sin(-lon * RAD), cb = Math.cos(lat * RAD), sb = Math.sin(lat * RAD), cr = Math.cos(roll * RAD), sr = Math.sin(roll * RAD);
    // roll * tilt * turn
    var a = [ca, 0, sa, sb * sa, cb, -sb * ca, -cb * sa, sb, cb * ca];
    return [cr * a[0] - sr * a[3], cr * a[1] - sr * a[4], cr * a[2] - sr * a[5], sr * a[0] + cr * a[3], sr * a[1] + cr * a[4], sr * a[2] + cr * a[5], a[6], a[7], a[8]];
  };

  // ---- points of light ----
  var MAX = 1500, dots = new Float32Array(MAX * 7), n = 0, pulse = 0, began = 0;   // began: when the globe arrived, so every effect plays from its start
  var dot = function (p, size, bright, hue, kind) { if (n >= MAX || bright <= .004) return; dots.set([p[0], p[1], p[2], size, bright, hue, kind || 0], n * 7); n++; };
  /** From view space (x right, y up, 1 = the globe's radius) into the world, for what belongs to the picture and not to a place. */
  var toWorld = function (m, x, y, z) { return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]; };
  /** A path over the ground from a to b that climbs to `high` radii in the middle. */
  var arc = function (a, b, high) {
    var A = vec(a[0], a[1]), B = vec(b[0], b[1]), w = Math.max(.001, Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1))), k = Math.sin(w);
    return function (t) { var p = Math.sin((1 - t) * w) / k, q = Math.sin(t * w) / k, h = 1.004 + high * Math.sin(Math.PI * t); return [(A[0] * p + B[0] * q) * h, (A[1] * p + B[1] * q) * h, (A[2] * p + B[2] * q) * h]; };
  };
  /** The shooting star: a head and a tail that thins out behind it, like the Forum's mark. */
  var comet = function (path, t, tail, size, bright, many) {
    many = many || 90;
    for (var i = 0; i < many; i++) { var u = t - tail * i / many; if (u < 0) break; var f = 1 - i / many; dot(path(u), size * (.18 + .3 * f * f), bright * f * f * 52 / many, f); }
    dot(path(Math.max(0, t)), size, bright, 1, 1);
  };
  var fleet = []; for (var k = 0; k < 150; k++) { var x = Math.sin(k * 127.1) * 43758.5; x -= Math.floor(x); var y = Math.sin(k * 311.7) * 24634.6; y -= Math.floor(y); fleet.push([k % 10 * 36 + x * 5, 53 + (k % 3) * 12, y * 360 + Math.floor(k / 10) * 24, 1.07 + .05 * (k % 3), .75 + .25 * x]); }
  var BIG = 9000, mesh = new Float32Array(BIG * 10), nv = 0;
  var corner = function (p, q, side, wide, bright, hue) { if (nv >= BIG) return; mesh.set([p[0], p[1], p[2], q[0], q[1], q[2], side, wide, bright, hue], nv * 10); nv++; };
  var each = function (x, u) { return typeof x === 'function' ? x(u) : x; };
  /** A soft line of light along a path, from u0 to u1, so many pixels wide; its brightness and colour may change on the way. */
  var ribbon = function (path, u0, u1, parts, wide, bright, hue) {
    var a = path(u0), step1 = (u1 - u0) / parts, ua = u0, wa = each(wide, u0), la = each(bright, u0), ha = each(hue, u0);
    for (var i = 1; i <= parts; i++) {
      var ub = u0 + step1 * i, b = path(ub), c = [2 * b[0] - a[0], 2 * b[1] - a[1], 2 * b[2] - a[2]], wb = each(wide, ub), lb = each(bright, ub), hb = each(hue, ub);
      if (la > .003 || lb > .003) { corner(a, b, -1, wa, la, ha); corner(a, b, 1, wa, la, ha); corner(b, c, -1, wb, lb, hb); corner(b, c, -1, wb, lb, hb); corner(a, b, 1, wa, la, ha); corner(b, c, 1, wb, lb, hb); }
      a = b; ua = ub; wa = wb; la = lb; ha = hb;
    }
  };
  /** A beam: a filled fan of light from a point to a closed curve. */
  var beam = function (tip, curve, parts, bright0, bright1, hue) { var a = curve(0); for (var i = 1; i <= parts; i++) { var b = curve(i / parts); corner(tip, tip, 0, 0, bright0, hue); corner(a, a, 0, 0, bright1, hue); corner(b, b, 0, 0, bright1, hue); a = b; } };
  /** A place `away` degrees from `at`, in the direction `dir` (0 is east, 90 is north). */
  var near = function (at, away, dir) { return [at[0] + away * Math.cos(dir * RAD) / Math.max(.25, Math.cos(at[1] * RAD)), at[1] + away * Math.sin(dir * RAD)]; };
  /** A circle around a place, on the ground or `h` radii from the centre. */
  var circle = function (at, away, h) { return function (u) { var q = near(at, away, u * 360); return vec(q[0], q[1], h || 1.003); }; };
  var straight = function (a, b) { return function (u) { return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)]; }; };
  var lift = function (path, h) { return function (u) { var q = path(u); return [q[0] * h, q[1] * h, q[2] * h]; }; };
  var spot = function (q) { return [Math.atan2(q[0], q[2]) / RAD, Math.asin(clamp(q[1] / Math.hypot(q[0], q[1], q[2]), -1, 1)) / RAD]; };
  /** A bright head with a tail that thins out behind it. */
  var trail = function (path, u, tail, wide, bright, hue, head) {
    var from = Math.max(0, u - tail); if (u <= 0) return;
    ribbon(path, from, u, 22, function (x) { return .8 + wide * Math.pow((x - u + tail) / tail, 1.5); }, function (x) { return bright * Math.pow((x - u + tail) / tail, 1.6); }, hue);
    if (head) dot(path(u), head, bright, 2, 1);
  };
  /** Lines of trade end at the nearest of these. */
  var CITIES = [[34.8, 32.1], [-.1, 51.5], [13.4, 52.5], [77.2, 28.6], [139.7, 35.7], [149.1, -35.3], [-75.7, 45.4], [2.35, 48.9], [127, 37.5], [-99.1, 19.4], [103.8, 1.35], [12.5, 41.9]];
  var FX = {
    /** A warning satellite looks down on a region; a missile leaves the ground hot, and the alarm goes up and out. */
    watch: function (t, on, small, at) {
      var e = (t % 6.4) / 6.4, up = near(at, 15, 58), sat = vec(up[0], up[1], 1.14), wide = 8.6, k = on * step(.1, .7, on), rim = circle(at, wide * out(on));
      beam(sat, rim, 44, .34 * k, .1 * k, .35); ribbon(rim, 0, 1, 60, 2.4, .9 * k, .7);
      var x = Math.sin(t * 1.2) * wide, half = Math.sqrt(Math.max(0, wide * wide - x * x)), cos = Math.cos(at[1] * RAD), scan = function (d) { return function (u) { return vec(at[0] + clamp(x + d, -wide, wide) / cos, at[1] + mix(-half, half, u), 1.004); }; };
      beam(sat, scan(0), 10, .3 * k, .32 * k, .9); ribbon(scan(0), 0, 1, 12, 4, k, 1);
      var fire = near(at, 4.6, 200), F = vec(fire[0], fire[1], 1.004), go = clamp((e - .26) / .55, 0, 1);
      if (go > 0) {
        trail(arc(fire, near(at, 5, 10), .15), out(go) * .72, .5, 7, k * (1 - step(.72, 1, go)), 2, 20); dot(F, 74, k * Math.exp(-go * 5), 2); dot(F, 22, k * (1 - go), 2);
        var alarm = clamp((e - .36) / .12, 0, 1); if (alarm > 0) trail(straight(F, sat), alarm, .5, 6, k * (1 - step(.55, .66, e)), 2, alarm < 1 ? 14 : 0);
        var ring1 = clamp((e - .47) / .4, 0, 1); if (ring1 > 0) ribbon(circle(up, 3 + 34 * out(ring1), 1.02), 0, 1, 80, 3, k * .8 * (1 - ring1), .9);
      }
      dot(sat, (small ? 12 : 34) + 30 * Math.exp(-Math.pow((e - .49) * 14, 2)), k, 2, 1);
    },
    /** Satellites pass overhead one after another and hand an aircraft from one to the next. */
    track: function (t, on, small, at) {
      var way = arc([at[0] - 15, at[1] - 6], [at[0] + 15, at[1] + 4], .006), u = (t % 12) / 12, P = way(u), k = on * step(0, .06, u) * (1 - step(.94, 1, u));
      trail(way, u, .42, 3.4, k * .8, .9);
      var a = way(u + .034), l = way(u - .02), side = [a[1] * P[2] - a[2] * P[1], a[2] * P[0] - a[0] * P[2], a[0] * P[1] - a[1] * P[0]], sl = Math.hypot(side[0], side[1], side[2]) || 1, w = .021;   // the aircraft: a small delta wing
      var wing = function (d, q) { return [q[0] + side[0] / sl * w * d, q[1] + side[1] / sl * w * d, q[2] + side[2] / sl * w * d]; }, L = wing(1, l), R = wing(-1, l), M = way(u - .008);
      [[a, L, M], [a, M, R]].forEach(function (f) { f.forEach(function (q) { corner(q, q, 0, 0, k, 2); }); });
      var over = lift(arc([at[0] - 44, at[1] + 27], [at[0] + 42, at[1] - 10], 0), 1.13), best = null, least = 9;
      ribbon(over, .04, .96, 40, 1.6, function (v) { return on * .4 * Math.sin(v * Math.PI); }, .4);
      for (var i = 0; i < 6; i++) {
        var v = (t * .05 + i / 6) % 1, q = over(v), d = Math.hypot(q[0] - P[0], q[1] - P[1], q[2] - P[2]), vis = step(0, .12, v) * (1 - step(.88, 1, v));
        if (d < least) { least = d; best = q; } trail(over, v, .07, 4, on * vis * .8, .6, small ? 9 : 21);
      }
      var g = spot(P), ground = circle(g, 2.5 + .25 * Math.sin(t * 3));
      if (best) { beam(best, ground, 26, .5 * k, .22 * k, .8); dot(best, small ? 14 : 40, k, 2, 1); } ribbon(ground, 0, 1, 34, 2.4, k, .95);
    },
    /** Satellites that cross the zone over a place lose their light, and get it back on the way out. */
    jam: function (t, on, small, at) {
      var zone = 12, h = 1.085, G = vec(at[0], at[1], 1.002), top = circle(at, zone * out(on), h), flick = .82 + .18 * Math.sin(t * 23) * Math.sin(t * 7.3);
      beam(G, top, 48, .5 * on * flick, .1 * on, .25); ribbon(top, 0, 1, 70, 2.2, .75 * on, .4);
      for (var w = 0; w < 4; w++) { var g = (t * .3 + w / 4) % 1; ribbon(circle(at, .4 + zone * g, 1.002 + (h - 1.002) * g), 0, 1, 56, 3, on * .8 * (1 - g) * step(0, .12, g), .2 + .6 * g); }
      for (var o = 0; o < 3; o++) {
        var path = lift(arc([at[0] - 50, at[1] + 17 - o * 11], [at[0] + 48, at[1] + 1 - o * 11], 0), h), clear = function (v) { return step(zone * .86, zone * 1.1, angle(spot(path(v)), at) / RAD); };
        ribbon(path, .05, .95, 46, 1.4, function (v) { return on * .42 * clear(v) * Math.sin(v * Math.PI); }, .8);
        for (var i = 0; i < 5; i++) {
          var v = (t * .045 + i / 5 + o * .07) % 1, free = clear(v), lit = mix(Math.sin(t * 33 + i * 7 + o * 3) > .8 ? .7 : .12, 1, free);
          if (free > .5) trail(path, v, .05, 4, on * step(0, .1, v) * (1 - step(.9, 1, v)), .9); dot(path(v), small ? 7 : mix(13, 23, free), on * lit * step(0, .1, v) * (1 - step(.9, 1, v)), free > .5 ? 1 : 2, 1);
        }
      }
    },
    /** Lines of trade from one country to others. */
    links: function (t, on, small, at) {
      CITIES.map(function (c) { return [c, angle(at, c)]; }).filter(function (c) { return c[1] > .3 && c[1] < 1.9; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 9).forEach(function (c, i) {
        var path = arc(at, c[0], .05 + .11 * c[1]), grow = out(clamp(on * 1.7 - i * .08, 0, 1));
        ribbon(path, 0, grow, 40, small ? 1.2 : 2, on * .55, function (u) { return u; });
        if (grow > .98) { var u = (t * .2 + i * .37) % 1.3; if (u < 1) trail(path, u, .24, small ? 3 : 6, on, .9, small ? 7 : 17); dot(path(1), small ? 5 : 20 + 14 * Math.exp(-Math.pow((u - 1.02) * 12, 2)), on, 1, 1); }
      });
    },
    swarm: function (t, on, small) {
      fleet.forEach(function (f, i) {
        var a = (f[2] + t * 7 * (f[3] > 1.1 ? .8 : 1)) * RAD, inc = f[1] * RAD, node = f[0] * RAD, r = f[3] + .03 * (1 - on), lit = on * f[4] * step(i / 150 * .8, i / 150 * .8 + .2, on), hue = i % 5 / 4 * .9 + .1;
        var path = function (u) { var b = a - .16 * (1 - u), x = Math.cos(b), y = Math.sin(b) * Math.sin(inc), z = Math.sin(b) * Math.cos(inc); return [r * (x * Math.cos(node) + z * Math.sin(node)), r * y, r * (z * Math.cos(node) - x * Math.sin(node))]; };
        if (!small) ribbon(path, 0, 1, 3, function (u) { return .6 + 2 * u; }, function (u) { return lit * .75 * u * u; }, hue);
        dot(path(1), small ? 2.6 : 8.5, lit, hue);
      });
    },
    launch: function (t, on, small, at) {
      var e = (t % 5.2) / 5.2, p = arc(at, [at[0] + 62, clamp(at[1] - 10, -60, 60)], 0), up = function (u) { u = clamp(u, 0, 1); var q = p(Math.pow(u, 1.7)), h = 1 + .3 * out(u); return [q[0] * h, q[1] * h, q[2] * h]; };
      var u = Math.pow(clamp(e / .82, 0, 1), 1.7), k = on * (1 - step(.82, 1, e));
      trail(up, u, .55, small ? 4 : 9, k, function (x) { return x > u - .1 ? 2 : .9; }, small ? 9 : 27);
      if (!small) dot(up(0), 70, on * .8 * Math.exp(-e * 12), 2);
    },
    /** A satellite fires; the shot falls into the air and burns up. */
    strike: function (t, on, small, at) {
      var e = (t % 6 + .4) % 6 / 6, orbit = lift(arc([at[0] - 50, at[1] + 9], [at[0] + 46, at[1] + 1], 0), 1.1), v = .2 + .16 * e, sat = orbit(v), shot = orbit(.2 + .16 * .2), end = near(at, 9, -40), E = vec(end[0], end[1], 1.012);
      ribbon(orbit, .03, .97, 44, 1.6, function (x) { return on * .45 * Math.sin(x * Math.PI); }, .4); trail(orbit, v, .1, 4, on * .8, .6); dot(sat, small ? 10 : 33, on, 2, 1);
      var fall = function (x) { var a = mix(0, 1, x), bend = Math.sin(a * Math.PI) * .035; return [mix(shot[0], E[0], a) * (1 + bend), mix(shot[1], E[1], a) * (1 + bend), mix(shot[2], E[2], a) * (1 + bend)]; };
      var go = clamp((e - .2) / .42, 0, 1), burn = clamp((e - .6) / .34, 0, 1);
      if (go > 0) { dot(shot, small ? 20 : 84, on * Math.exp(-(e - .2) * 26), 2); if (burn < 1) trail(fall, Math.pow(go, 1.3), .55, small ? 3 : 8, on * (1 - burn), 2, burn ? 0 : small ? 8 : 22); }
      if (burn > 0) {
        dot(E, small ? 26 : 120 * (.4 + out(burn)), on * .9 * Math.pow(1 - burn, 2), 1); ribbon(circle(end, .5 + 5.5 * out(burn), 1.012), 0, 1, 40, 4, on * (1 - burn), .9);
        for (var i = 0; i < 9; i++) trail(straight(E, circle(end, 3 + 4.4 * ((i * .618) % 1), 1.004)((i / 9 + .04) % 1)), out(burn), .6, small ? 2 : 4.5, on * (1 - burn), 2);
      }
    }
  };

  // ---- a frame ----
  var scale = 1, slow = 0, frames = 0, mouse = [0, 0], held = false, skip = false;
  var size = function () {
    W = reel.clientWidth; H = reel.clientHeight; phone = W < 820;
    scale = Math.min(window.devicePixelRatio || 1, phone ? 2 : 1.5) * (window.EARTH_SCALE || 1); if (W * H * scale * scale > 2.6e6) scale = Math.sqrt(2.6e6 / (W * H));
    if (earth) earth.size(W, H, scale * quality);
    if (cam) { var c = camera(scenes[active]); c.lon = shortest(cam.lon, c.lon); toCam = c; if (flown >= 1) cam = copy(c); }
    scrolled(); wake();
  };
  var quality = 1;
  /** Softer drawing on a device that can't keep up. */
  var pace = function (dt) {
    if (dt > 200 || window.EARTH_SCALE) return; slow = mix(slow, dt, .06);
    if (++frames > 50 && slow > 27 && quality > .6) { quality *= .8; frames = 0; slow = 16; earth.size(W, H, scale * quality); }
  };

  var frame = function (now) {
    raf = 0; if (document.hidden) return;
    var real = clamp(now - last, 1, 400), dt = Math.min(60, real); last = now;
    var s = scenes[active], T = teller(), gap = focus ? 0 : Math.abs(pos - active);
    if (playing) play(real);
    if (!earth || !live) { if (playing) wake(); return; }
    if (open === 1 && flown >= 1 && !calm && (skip = !skip)) { last -= dt; return wake(); }   // a picture at rest needs half the frames
    if (!calm) clock += dt / 1000;

    if (!cam) { flyTo(active, now); cam = copy(toCam); flown = 1; if (!calm) { fromCam = copy(toCam); fromCam.cy += H * .42; fromCam.lon -= 26; fly0 = now; flyFor = 2300; flown = 0; dist = 0; } if ((focus || s).at) pin = (focus || s).at; }
    if (flown < 1) {
      flown = clamp((now - fly0) / flyFor, 0, 1);
      var e = flyFor > 2000 ? out(flown) : inOut(flown), dip = 1 - .42 * Math.sin(Math.PI * e) * Math.min(1, dist / 1.1);
      ['lon', 'lat', 'roll', 'cx', 'cy', 'r'].forEach(function (q) { cam[q] = mix(fromCam[q], toCam[q], e); });
      cam.r *= dip; cam.scrim = toCam.scrim.map(function (v, i) { return mix(fromCam.scrim[i], v, e); });
      if (flown >= 1) { cam = copy(toCam); pin = starTo; began = clock; }
    }
    else cam.scrim = cam.scrim.map(function (v, i) { return v + (toCam.scrim[i] - v) * (1 - Math.exp(-dt / 170)); });
    pulse = clamp(pulse + (pin && flown >= 1 ? dt / 900 : -dt / 200), 0, 1);
    if (toCam.spin) turn += dt * .004; spin[0] += push * dt; if (!held) { push *= Math.pow(.994, dt); if ((focus || s).at) { spin[0] *= Math.pow(.997, dt); spin[1] *= Math.pow(.997, dt); } }

    // the picture: opens after the globe told the story, closes with the finger as the page moves on
    var gate = 1 - step(.05, .3, gap), ripe = flown >= 1 && T.wish !== 'globe' && (calm || open > 0 || T.wish === 'picture' || clock - began > (HOLD[(focus || s).fx] || 1.2) * (playing ? .8 : 1));
    var want = T.pic && T.ready && ripe && shown === T ? gate : 0;
    if (open <= .001) { if (shown !== T) raise(T); if (T.pic) T.pic.classList.toggle('lit', want > 0); if (!focus || !want) mouth = [toCam.px || toCam.cx, toCam.py || toCam.cy]; }
    if (want > open) open = Math.min(want, open + dt / (calm ? 1 : 1500)); else if (want < open) { open = Math.max(want, open - dt / (calm ? 1 : T.wish === 'globe' && shown === T ? 1000 : 300)); if (open <= .001) began = clock; }
    if (T.swap) T.swap.classList.toggle('off', open > .5);
    var big = clamp(open / .76, 0, 1), small = clamp((open - .76) / .24, 0, 1), front = small > 0, far = Math.hypot(Math.max(mouth[0], W - mouth[0]), Math.max(mouth[1], H - mouth[1])) * 1.3;

    var g = { cx: cam.cx + mouse[0] * 14, cy: cam.cy + mouse[1] * 10, r: cam.r }, box = front && s.orb && s.orb.getBoundingClientRect();
    if (front && focus) g.r = 0; else if (box) { g = { cx: box.left + box.width / 2, cy: box.top + box.height / 2, r: box.width / 2 * (1 + 1.5 * Math.pow(1 - small, 2) * small) * out(small) }; }
    var lon = cam.lon + turn + spin[0] - mouse[0] * 5, lat = clamp(cam.lat + spin[1], -80, 80), m = matrix(lon, lat, cam.roll);

    n = nv = 0;
    var glow = front ? (focus ? 0 : small) : 1 - step(.0, .35, big), tiny = front;
    if (glow > 0) {
      if (s.view === 'open' && flown < 1 && flyFor > 2000 || s.view === 'open' && flown >= 1) {   // the star comes over the horizon and stops, as in the Forum's mark
        var a0 = phone ? .47 : .7, a1 = phone ? -.24 : -.44, fl = calm ? 1 : clamp((clock - .5) / 2.6, 0, 1), p = function (u) { var an = mix(a0, a1, u); return toWorld(m, 1.012 * Math.sin(an), 1.012 * Math.cos(an), .02); };
        comet(p, out(fl), mix(.9, .62, fl) + .03 * Math.sin(clock), phone ? 46 : 74, Math.min(1, fl * 6) * (1 + .12 * Math.sin(clock * 2.1)), 260);
      } else if (toCam.spin && flown > .4) {                                               // a satellite's orbit around the whole globe
        var or = phone ? 1.24 : 1.28, q2 = function (u) { var an = -u * 2 * Math.PI, px = or * Math.sin(an), pz = or * Math.cos(an); return toWorld(m, px * .97 - .24 * pz * .3, pz * .3 + px * .24, pz * .94); };
        comet(q2, 1 + (clock * .11) % 1, .55, phone ? 26 : 36, step(.4, 1, flown));
      }
      if (flown < 1 && starTo && flyFor <= 2000) {                                          // the star leads the way
        var src = starFrom || [starTo[0] + 62, clamp(starTo[1] + 24, -70, 70)], far2 = angle(src, starTo);
        if (far2 > .02) comet(arc(src, starTo, .12 + .1 * Math.min(1.5, far2)), inOut(clamp(flown * 1.12, 0, 1)), .55, 30, 1);
      }
      if (pin) {
        dot(vec(pin[0], pin[1], 1.004), (tiny ? 13 : 32) * (1 + .5 * Math.pow(1 - pulse, 2)) * (1 + .07 * Math.sin(clock * 3)), glow, 1, 1);
        var f = (focus || s).fx;
        if (f && FX[f]) FX[f](calm ? 2.9 : clock - began, pulse * glow, tiny, pin);
        else if (s.view === 'launch') FX.launch(clock, pulse * glow, tiny, pin);
      }
    }
    var rim = front ? 0 : Math.min(1, big * 7) * (1 - step(.7, 1, big)), scr = cam.scrim.slice(); scr[0] *= 1 - .7 * big;   // the wash of colour shows through the dark
    earth.draw({ t: clock + 20, m: m, cx: g.cx, cy: g.cy, r: g.r, sun: vec(sun[0], sun[1]), pin: pin ? vec(pin[0], pin[1]) : null, pulse: front || FX[(focus || s).fx] ? 0 : pulse, sky: s.view === 'open' && shown === s ? 0 : 1, front: front, aurora: s.view === 'open' ? 1.7 : 1, stars: 1,
      drift: [cam.lon * 5 + mouse[0] * 20, pos * 60 - cam.lat * 3], iris: big > 0 ? [mouth[0], mouth[1], far * (big < 1 ? Math.pow(big, 1.9) : 4), rim] : [0, 0, 0, 0], scrim: scr, dots: dots, n: n, mesh: mesh, v: nv });
    pace(dt);
    if (!calm || flown < 1 || open !== want || pulse < 1 && pin) wake();
  };
  var raf = 0, wake = function () { if (!raf) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', wake);

  // ---- moving through it ----
  var nav = document.querySelector('.orbit'), done = nav.querySelector('.done'), mark = nav.querySelector('.star');
  /** The line at the top is the Forum's orbit; the star on it is where the reader is. */
  var progress = function (p) {
    var x = 1 - clamp(p / (scenes.length - 1), 0, 1), X = x * 1000, d = [], b = [], c = 26;
    for (var i = 0; i <= c; i++) { var q = mix(1000, X, i / c), v = 1 - q / 1000, yy = (1 - v) * (1 - v) * 28 + 2 * v * (1 - v) * -26 + v * v * 28, th = .3 + 3.4 * Math.pow(1 - i / c, 1.4); d.push(q.toFixed(1) + ' ' + (yy - th / 2).toFixed(2)); b.unshift(q.toFixed(1) + ' ' + (yy + th / 2).toFixed(2)); }
    done.setAttribute('d', 'M' + d.join('L') + 'L' + b.join('L') + 'Z');
    var u = 1 - x; mark.style.left = x * 100 + '%'; mark.style.top = ((1 - u) * (1 - u) * 28 + 2 * u * (1 - u) * -26 + u * u * 28) / 30 * 100 + '%';
  };
  var scrolled = function () {
    var y = reel.scrollTop, best = 0, p = 0;
    for (var i = 0; i < scenes.length; i++) { var top = scenes[i].el.offsetTop, h = scenes[i].el.offsetHeight, over = Math.max(0, h - H); if (y + H / 2 >= top) { best = i; p = i + (y > top + over ? (y - top - over) / H : y < top ? (y - top) / H : 0); } }
    pos = p; if (best !== active || !scenes[best].el.classList.contains('on')) go(best);
    if (!playing) progress(pos);
    root.classList.toggle('begun', pos > .5);
    wake();
  };
  var go = function (i) {
    scenes.forEach(function (s, k) { s.el.classList.toggle('on', k === i); }); active = i;
    keepNear(); fetchPic(scenes[i]); fetchPic(scenes[i + 1]); idle = 0;
    if (scenes[i].view === 'num') $('.num', scenes[i].el).forEach(tally);
    if (!live) raise(scenes[i]);
    if (live && cam) flyTo(i, performance.now());
  };
  var to = function (i, now) { reel.scrollTo({ top: scenes[clamp(i, 0, scenes.length - 1)].el.offsetTop, behavior: calm || now ? 'instant' : 'smooth' }); };
  reel.addEventListener('scroll', scrolled, { passive: true });
  addEventListener('resize', size);
  addEventListener('keydown', function (e) {
    if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    var d = { ArrowDown: 1, PageDown: 1, ArrowLeft: 1, ArrowUp: -1, PageUp: -1, ArrowRight: -1 }[e.key]; if (!d && e.key === ' ' && !/A|BUTTON|SUMMARY/.test(e.target.tagName)) d = e.shiftKey ? -1 : 1;
    if (!d) return; e.preventDefault(); stop(); to(active + d);
  });
  nav.hidden = false;
  nav.addEventListener('click', function (e) { stop(); var r = nav.getBoundingClientRect(); to(Math.round((1 - (e.clientX - r.left) / r.width) * (scenes.length - 1))); });

  // a finger or a mouse sideways turns the globe
  var hold = null;
  var tap = null;
  reel.addEventListener('pointerdown', function (e) { tap = null; if (e.target.closest('a,button,summary')) return; hold = [e.clientX, e.clientY]; tap = [e.clientX, e.clientY, e.timeStamp]; });
  reel.addEventListener('pointerup', function (e) { if (tap && e.timeStamp - tap[2] < 350 && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 8 && scenes[active].view === 'story') swap(); tap = null; });
  addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse' && !calm) mouse = [mix(mouse[0], e.clientX / W * 2 - 1, .2), mix(mouse[1], e.clientY / H * 2 - 1, .2)];
    if (!hold || !cam) return; var dx = e.clientX - hold[0], dy = e.clientY - hold[1]; hold = [e.clientX, e.clientY]; held = true;
    var k = 57 / Math.max(120, cam.r); spin[0] -= dx * k; if (e.pointerType === 'mouse') spin[1] = clamp(spin[1] + dy * k, -50, 50); push = -dx * k / 40; wake();
  });
  ['pointerup', 'pointercancel'].forEach(function (x) { addEventListener(x, function () { hold = null; held = false; }); });

  // ---- the week in a minute ----
  var playing = false, idle = 0, SECONDS = { open: 1.2, story: 7.8, num: 6 };   // the headlines are for reading, so it ends there
  var start = document.querySelector('.play'), run = document.querySelector('.run'), word = 'השבוע בדקה';
  var stop = function () { if (!playing) return; playing = false; root.classList.remove('playing'); run.setAttribute('aria-label', word); progress(pos); };
  var play = function (dt) {
    var s = scenes[active], T = SECONDS[s.view] * 1000; if (!T) return stop();
    idle += dt; progress(active + clamp(idle / T, 0, 1) * (active < scenes.length - 1 ? 1 : 0));
    if (active >= scenes.length - 1) return stop();
    if (idle > T && Math.abs(pos - active) < .02) { idle = 0; to(active + 1); }
  };
  var toggle = function () { if (playing) return stop(); playing = true; idle = 0; root.classList.add('playing'); run.setAttribute('aria-label', 'עצירה'); if (active === 0) to(1); else if (!SECONDS[scenes[active].view]) to(1, true); wake(); };
  if (!calm) { start.hidden = run.hidden = false; run.setAttribute('aria-label', word); start.addEventListener('click', toggle); run.addEventListener('click', toggle); }
  ['wheel', 'touchmove'].forEach(function (x) { reel.addEventListener(x, stop, { passive: true }); });

  // ---- a story's depth: a sheet over the globe, which turns to the story and keeps playing above it ----
  var icon = { close: 'M5 5L19 19M19 5L5 19', share: 'M12 15V3M7.5 7L12 2.8L16.5 7M5 12V20.5H19V12' };
  var svg = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  $('.brief[data-until]').forEach(function (el) { if (el.getAttribute('data-until') < today) el.remove(); });
  var modal = window.HTMLDialogElement && HTMLDialogElement.prototype.showModal;
  var stories = $('.story,.brief').filter(function (el) { return el.querySelector('.deep'); }).map(function (el) {
    var scene = el.closest('.scene'), a = el.querySelector('h3 a'), src = el.querySelector('.src a'), name = el.querySelector('.place span') || el.querySelector('.at');
    var own = el.classList.contains('brief') && /url\(["']?([^"')]+)/.exec((el.querySelector('.card-img') || el).getAttribute('style') || ''), i = scenes.findIndex(function (s) { return s.el === scene; });
    var n = { el: el, scene: i, title: a.textContent, url: a.href, from: src ? src.textContent : '', place: name ? name.textContent : '', at: point(el), fx: el.getAttribute('data-fx'), src: own && !/\/assets\/art\//.test(own[1]) ? own[1] : null };
    n.tell = el === scene ? scenes[i] : n; return n;
  });
  var dialog = function (cls, label) {
    var d = make('dialog', cls), x = make('button', 'x'); d.setAttribute('aria-label', label); x.type = 'button'; x.setAttribute('aria-label', 'סגירה'); x.innerHTML = svg(icon.close);
    x.addEventListener('click', function () { d.close(); }); d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    var body = make('div', 'in'); d.appendChild(x); d.appendChild(body); document.body.appendChild(d); d.body = body;
    var y0 = null; d.addEventListener('touchstart', function (e) { y0 = body.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });   // pulled down, it closes
    d.addEventListener('touchend', function (e) { if (y0 != null && e.changedTouches[0].clientY - y0 > 90 && body.scrollTop <= 0) d.close(); y0 = null; }, { passive: true });
    return d;
  };
  var sheet = null, list = null, at = -1, aim = function (f) {
    var still = open > .6 && shown === (f && f.tell || scenes[active]); focus = f;   // the same story, and its picture is already open: it stays
    if (!live) raise(teller()); else if (!cam) return; else if (still) settle(); else flyTo(active, performance.now());
  };
  var show = function (k) {
    var n = stories[k], b = sheet.body, wasOpen = sheet.open; at = k; b.textContent = '';
    var top = make('div', 'top'), h = make('h3', '', n.title), p = make('p', 'say', n.el.querySelector('.teaser,.tx>p').textContent), deep = n.el.querySelector('.deep-in').cloneNode(true);
    top.appendChild(make('span', '', n.place)); top.appendChild(make('span', 'day', n.el.querySelector('.src').textContent.split(' · ')[0]));
    var act = make('div', 'act'), read = make('a', 'read', n.from ? 'לכתבה ב-' + n.from : 'לכתבה המלאה'), sh = make('button', 'send'); read.href = n.url; read.target = '_blank'; read.rel = 'noopener';
    sh.type = 'button'; sh.setAttribute('aria-label', 'לשתף את הסיפור'); sh.innerHTML = svg(icon.share); sh.addEventListener('click', function () { pass(n); });
    act.appendChild(read); act.appendChild(sh);
    [top, h, p, deep, act].forEach(function (e) { b.appendChild(e); });
    var shot = n.el.querySelector('.shot'); if (shot && !n.el.classList.contains('bare')) b.appendChild(make('p', 'shot', shot.textContent));
    fetchPic(n.tell); if (stories[k + 1]) fetchPic(stories[k + 1].tell);
    if (stories[k + 1]) { var nx = make('button', 'next'); nx.type = 'button'; nx.appendChild(make('i', '', 'הסיפור הבא')); nx.appendChild(make('b', '', stories[k + 1].title)); nx.addEventListener('click', function () { show(k + 1); }); b.appendChild(nx); }
    if (!wasOpen) sheet.showModal(); b.scrollTop = 0; b.classList.remove('fresh'); void b.offsetWidth; b.classList.add('fresh'); h.tabIndex = -1; h.focus({ preventScroll: true });
    stop(); root.classList.add('deepen'); if (n.scene !== active) { focus = n; to(n.scene, true); } aim(n);
  };
  var pass = function (n) {
    var end = document.querySelector('.share'), url = end.getAttribute('data-url') + '#' + n.el.id;
    if (navigator.share) navigator.share({ title: n.title, text: n.title, url: url }).catch(function () {}); else window.open('https://wa.me/?text=' + encodeURIComponent(n.title + '\n' + url), '_blank', 'noopener');
  };
  if (modal) {
    root.classList.add('sheets');
    sheet = dialog('sheet', 'הסיפור לעומק'); sheet.addEventListener('close', function () { root.classList.remove('deepen'); aim(null); });
    stories.forEach(function (n, k) {
      (n.el.classList.contains('brief') ? n.el : n.el.querySelector('summary')).addEventListener('click', function (e) { e.preventDefault(); show(k); });   // a headline opens wherever it is touched
    });
    $('.num[data-story]').forEach(function (a) { a.addEventListener('click', function (e) { var id = a.getAttribute('data-story'), k = stories.findIndex(function (n) { return n.el.id === id; }); if (k >= 0) { e.preventDefault(); show(k); } }); });

    // ---- the list of everything in the issue ----
    list = dialog('toc', 'תוכן הגיליון');
    list.body.appendChild(make('h2', '', 'בגיליון'));
    var row = function (box, text, go) { var b = make('button', 'row', text); b.type = 'button'; b.addEventListener('click', function () { list.close(); go(); }); box.appendChild(b); return b; };
    var rows = [], part = list.body.appendChild(make('div', 'cols'));
    scenes.forEach(function (s, i) {
      var mine = stories.map(function (n, k) { return [n, k]; }).filter(function (x) { return x[0].scene === i; }), name = s.el.querySelector('h2');
      if (s.view === 'story' && mine.length) rows.push([row(part, mine[0][0].title, function () { stop(); to(i, true); }), i]);
      else if (s.view === 'far' && mine.length) { part.appendChild(make('h4', '', name.textContent)); mine.forEach(function (x) { rows.push([row(part, x[0].title, function () { show(x[1]); }), i]); }); }
      else if (name && s.view !== 'end') { if (s.view !== 'num') { if (!list.last) part.appendChild(list.last = make('h4', '', 'ועוד')); } rows.push([row(part, s.view === 'hang' ? 'מועדי הגשה ואירועים' : name.textContent, function () { stop(); to(i, true); }), i]); }
    });
    var openList = function () { stop(); rows.forEach(function (x) { x[0].classList.toggle('here', x[1] === active && scenes[active].view !== 'far'); }); list.showModal(); list.body.scrollTop = 0; };
    $('.menu,.index').forEach(function (b) { b.hidden = false; b.addEventListener('click', openList); });
    if (/^#s\d+$/.test(location.hash)) { var asked = stories.findIndex(function (n) { return '#' + n.el.id === location.hash; }); if (asked >= 0) addEventListener('load', function () { setTimeout(function () { show(asked); }, 300); }); }
  }

  // ---- the numbers count up when their screen arrives ----
  var tally = function (el) {
    var b = el.querySelector('b'), full = b.textContent, goal = parseFloat(full.replace(',', '.')), dec = (full.split(/[.,]/)[1] || '').length, t1 = performance.now();
    var tick = function (now) { var u = out(clamp((now - t1 - 350) / 1300, 0, 1)); b.textContent = u < 1 ? (goal * u).toFixed(dec) : full; if (u < 1) requestAnimationFrame(tick); };
    if (!calm && !el.counted) { el.counted = 1; requestAnimationFrame(tick); }
  };

  // ---- launches: the nearest one gets the countdown, the ones that left go away ----
  var grid = document.getElementById('ln-grid'), sky = scenes.filter(function (s) { return s.view === 'launch'; })[0];
  if (grid) {
    var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
    var when = function (net) { var p = {}; parts.formatToParts(new Date(net)).forEach(function (x) { p[x.type] = x.value; }); return [+p.day + '.' + +p.month, p.hour + ':' + p.minute]; };
    var net = function (el) { return new Date(el.getAttribute('data-net')).getTime(); };
    var next = null, count = function () {
      if (!next) return; var s = Math.max(0, Math.floor((net(next) - Date.now()) / 1000)), left = next.querySelector('.ln-left');
      if (!s) return paint();
      var u = [[Math.floor(s / 86400), 'ימים'], [Math.floor(s % 86400 / 3600), 'שעות'], [Math.floor(s % 3600 / 60), 'דקות'], [s % 60, 'שניות']]; if (!u[0][0]) u.shift(); else if (u[0][0] === 1) u[0][1] = 'יום';
      if (left.children.length !== u.length) { left.textContent = ''; u.forEach(function () { var c = document.createElement('span'); c.appendChild(document.createElement('b')); c.appendChild(document.createElement('i')); left.appendChild(c); }); }
      u.forEach(function (x, i) { left.children[i].firstChild.textContent = i ? ('0' + x[0]).slice(-2) : x[0]; left.children[i].lastChild.textContent = x[1]; });
    };
    var paint = function () {
      var now = Date.now(), rest = 0; next = null;
      $('.ln', grid).sort(function (a, b) { return net(a) - net(b); }).forEach(function (el) {
        var past = net(el) <= now || /Success|Failure|Partial|In Flight/.test(el.getAttribute('data-status')), w = when(net(el));
        if (!past && !next) next = el;
        el.classList.toggle('past', past || el !== next && ++rest > (H < 700 ? 1 : 2)); el.classList.toggle('next', el === next);
        el.querySelector('.ln-day').textContent = w[0]; el.querySelector('.ln-hour').textContent = w[1]; if (el !== next) el.querySelector('.ln-left').textContent = '';
        grid.appendChild(el);
      });
      var at = point(next); if (at && sky && String(at) !== String(sky.at)) { sky.at = at; if (scenes[active] === sky && cam) flyTo(active, performance.now()); }
      if (next) count();
    };
    sky.at = null; paint(); setInterval(count, 1000); setInterval(paint, 30000);

    var ROCKETS = { 'Falcon 9 Block 5': 'פאלקון 9', 'Falcon 9': 'פאלקון 9', 'Falcon Heavy': 'פאלקון הבי', 'Starship V3': 'סטארשיפ', Starship: 'סטארשיפ', 'Ariane 62 Block 2': 'אריאן 6', 'Ariane 64 Block 2': 'אריאן 6', 'Ariane 62': 'אריאן 6', 'Ariane 64': 'אריאן 6', 'New Glenn': 'ניו גלן', 'Atlas V 551': 'אטלס V', 'Atlas V N22': 'אטלס V' };
    var TYPES = { Communications: 'לווייני תקשורת', 'Earth Science': 'תצפית על כדור הארץ', 'Government/Top Secret': 'מטען ממשלתי מסווג', 'Human Exploration': 'טיסה מאוישת', 'Dedicated Rideshare': 'שיגור משותף', 'Test Flight': 'טיסת ניסוי', Navigation: 'ניווט', Resupply: 'אספקה לתחנת החלל', 'Planetary Science': 'חקר כוכבי לכת', Astrophysics: 'אסטרופיזיקה', Technology: 'ניסוי טכנולוגיה' };
    if (window.fetch && /^http/.test(location.protocol)) fetch('https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=14&mode=normal&hide_recent_previous=true')
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.results) return;
        var want = $('.ln', grid).length, known = {}, model = grid.querySelector('.ln');
        $('.ln', grid).forEach(function (el) { known[el.getAttribute('data-id')] = el; });
        var set = function (el, l) {
          var pad = l.pad || {}; el.setAttribute('data-net', l.net); el.setAttribute('data-status', (l.status && l.status.abbrev) || 'TBD');
          if (isFinite(parseFloat(pad.longitude)) && isFinite(parseFloat(pad.latitude))) el.setAttribute('data-at', parseFloat(pad.longitude) + ',' + parseFloat(pad.latitude));
        };
        j.results.forEach(function (l) { if (known[l.id]) set(known[l.id], l); });
        var here = $('.ln', grid).filter(function (el) { return net(el) > Date.now(); }).length;
        j.results.forEach(function (l) {   // launches that left make room for the next ones on the live schedule
          if (!model || here >= want || known[l.id] || new Date(l.net) < Date.now() || /Unknown Payload/i.test(l.name)) return;
          var el = model.cloneNode(true), rocket = l.rocket && l.rocket.configuration && l.rocket.configuration.name, type = l.mission && l.mission.type;
          el.href = 'https://www.spacelaunchschedule.com/launch/' + encodeURIComponent(l.slug) + '/'; el.setAttribute('data-id', l.id); el.removeAttribute('data-at'); set(el, l);
          el.querySelector('b').textContent = (l.mission && l.mission.name) || l.name;
          el.querySelector('.ln-name i').textContent = [ROCKETS[rocket] || rocket, TYPES[type] || ''].filter(Boolean).join(' · ');
          grid.appendChild(el); here++;
        });
        paint();
      }).catch(function () {});
  }

  // ---- calendar: a day that passed leaves, the last two days before a deadline say so, the nearest few of each kind ----
  $('.dates section').forEach(function (sec) {
    var kept = 0;
    $('.opp,.ev', sec).forEach(function (el) {
      var end = el.getAttribute('data-end'), days = end ? Math.round((Date.parse(end) - Date.parse(today)) / 864e5) : 99, dl = el.querySelector('.deadline');
      el.classList.toggle('gone', days < 0 || ++kept > (sec.id === 'opps' ? 2 : 3));
      if (dl && (days === 0 || days === 1)) { el.classList.add('soon'); dl.textContent = days ? 'נסגר מחר' : 'נסגר היום'; }
    });
  });

  // ---- share: the phone's own sheet when there is one, WhatsApp otherwise ----
  $('.share').forEach(function (a) {
    if (navigator.share) a.addEventListener('click', function (e) {
      e.preventDefault(); navigator.share({ title: 'השבוע בחלל', text: a.getAttribute('data-text'), url: a.getAttribute('data-url') }).catch(function () {});
    });
  });

  window.addEventListener('load', size); size();
})();
