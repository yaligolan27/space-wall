// Flies the newsletter (pages built by scripts/build-newsletter.mjs): one screen at a time, the globe (earth.js) turns to
// where the story happened, the star lands there and the story's picture opens out of that point, while the globe waits
// small beside the headline. Also the "week in a minute" button, the launch countdown with live times, and the calendar.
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
  var point = function (el) { var a = el && el.getAttribute('data-at'); return a ? a.split(',').map(Number) : null; };

  // ---- the scenes ----
  var scenes = $('.scene').map(function (el) {
    var img = el.querySelector('.pic span'), m = img && /url\(["']?([^"')]+)/.exec(img.getAttribute('style') || '');
    return { el: el, tx: el.querySelector('.tx'), view: el.getAttribute('data-view'), at: point(el), fx: el.getAttribute('data-fx'), pic: m ? el.querySelector('.pic') : null, src: m && m[1], ready: false, orb: el.querySelector('.orb') };
  });
  var active = 0, pos = 0, W = 1, H = 1, phone = true;
  $('.story h3 a').forEach(function (a) {   // the headline comes in word by word
    if (a.children.length) return;
    var words = a.textContent.split(' '); a.textContent = '';
    words.forEach(function (w, i) { var s = document.createElement('span'); s.className = 'w'; s.style.setProperty('--i', i); s.textContent = w; a.appendChild(s); if (i < words.length - 1) a.appendChild(document.createTextNode(' ')); });
  });
  /** Only the pictures around the reader stay unpacked in memory, and the one still closing. */
  var keepNear = function () { scenes.forEach(function (s, k) { if (s.pic) s.pic.classList.toggle('near', s.ready && (Math.abs(k - active) < 2 || k === shown)); }); };
  /** A picture is fetched when its story is the next one, so the phone doesn't load the whole issue at once. */
  var fetchPic = function (s) {
    if (!s || !s.src || s.asked) return; s.asked = true;
    var im = new Image(); im.onload = function () { s.ready = true; keepNear(); wake(); }; im.src = s.src;
  };

  // ---- the globe ----
  var canvas = document.getElementById('earth'), base = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
  var maps = window.EARTH_MAPS || { day: base + 'earth/day.jpg', lights: base + 'earth/lights.jpg', clouds: base + 'earth/clouds.jpg' };
  var earth = null; try { earth = window.Earth && window.Earth(canvas, maps); } catch (e) { earth = null; }
  var live = false, flat = function () { live = false; earth = null; canvas.style.display = 'none'; root.classList.add('flat'); };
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

  /** The camera for a scene: where the globe stands (CSS pixels), which way it is turned, how dark the text's side is. */
  var camera = function (s) {
    var v = s.view, at = s.at, c, words = Math.min(.86, (s.tx.offsetHeight + parseFloat(getComputedStyle(s.el).paddingBottom)) / H);   // the share of the height the text takes
    if (v === 'open') c = phone ? { r: W * 1.18, cx: W * .5, top: H * .5 } : { r: Math.max(W * .62, H * .9), cx: W * .5, top: H * .56 };
    if (c) { c.cy = c.top + c.r; c.lon = opening.lon; c.lat = opening.lat; c.roll = opening.roll; c.scrim = [1, -.05, phone ? .42 : .34, 0]; return c; }
    if ((v === 'story' || v === 'launch') && at) {
      var r = phone ? Math.max(W * .98, H * .42) : H * (v === 'launch' ? .66 : .74), up = v === 'launch' ? .6 : s.fx === 'launch' ? .5 : .3;
      var px = phone ? W * .5 : W * .33, py = phone ? H * (v === 'launch' ? Math.min(.31, (1 - words) * .78) : .33) : H * (v === 'launch' ? .47 : .44);
      return { r: r, cx: px, cy: py + up * r, lon: at[0], lat: at[1] - Math.asin(up) / RAD, roll: 0, px: px, py: py, words: words, scrim: phone ? [1, words - .24, words + .09, 0] : [1, -.2, .1, .62] };
    }
    if (v === 'hang') return { r: phone ? W * .62 : H * .36, cx: phone ? W * .5 : W * .24, cy: phone ? -W * .2 : H * .5, lon: 40, lat: phone ? 42 : 12, roll: phone ? 0 : -14, scrim: [0, .3, .6, 0], spin: 1 };
    return { r: phone ? Math.min(W * .3, H * .16) : H * (v === 'end' ? .3 : .34), cx: phone ? W * .5 : W * .27, cy: phone ? H * (v === 'end' ? .3 : .26) : H * .5, lon: 35, lat: 16, roll: -14, scrim: [0, .3, .6, 0], spin: 1 };
  };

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
    starFrom = pin; starTo = s.at || null; pin = null; pulse = 0;
  };
  var copy = function (o) { var c = {}; for (var k in o) c[k] = Array.isArray(o[k]) ? o[k].slice() : o[k]; return c; };
  var matrix = function (lon, lat, roll) {
    var ca = Math.cos(-lon * RAD), sa = Math.sin(-lon * RAD), cb = Math.cos(lat * RAD), sb = Math.sin(lat * RAD), cr = Math.cos(roll * RAD), sr = Math.sin(roll * RAD);
    // roll * tilt * turn
    var a = [ca, 0, sa, sb * sa, cb, -sb * ca, -cb * sa, sb, cb * ca];
    return [cr * a[0] - sr * a[3], cr * a[1] - sr * a[4], cr * a[2] - sr * a[5], sr * a[0] + cr * a[3], sr * a[1] + cr * a[4], sr * a[2] + cr * a[5], a[6], a[7], a[8]];
  };

  // ---- points of light ----
  var MAX = 900, dots = new Float32Array(MAX * 7), n = 0, pulse = 0;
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
  var FX = {
    swarm: function (t, on, small) {
      fleet.forEach(function (f, i) {
        var a = (f[2] + t * 9 * (f[3] > 1.1 ? .8 : 1)) * RAD, inc = f[1] * RAD, node = f[0] * RAD, r = f[3] + .03 * (1 - on);
        var x = Math.cos(a), y = Math.sin(a) * Math.sin(inc), z = Math.sin(a) * Math.cos(inc);
        dot([r * (x * Math.cos(node) + z * Math.sin(node)), r * y, r * (z * Math.cos(node) - x * Math.sin(node))], small ? 2.6 : 6.5, on * f[4] * step(i / 150 * .8, i / 150 * .8 + .2, on), i % 5 / 4 * .9 + .1);
      });
    },
    launch: function (t, on, small, at) {
      var e = (t % 5.2) / 5.2, p = arc(at, [at[0] + 62, clamp(at[1] - 10, -60, 60)], 0), up = function (u) { u = clamp(u, 0, 1); var q = p(Math.pow(u, 1.7)), h = 1 + .3 * out(u); return [q[0] * h, q[1] * h, q[2] * h]; };
      var u = Math.pow(clamp(e / .82, 0, 1), 1.7);
      comet(up, u, .5, small ? 9 : 24, on * (1 - step(.82, 1, e)));
      if (!small) dot(up(0), 60, on * .7 * Math.exp(-e * 14), 1);
    },
    strike: function (t, on, small, at) {
      var e = (t % 5.6) / 5.6, a = [at[0] - 34, at[1] + 13], b = [at[0] + 30, at[1] - 17], g = arc(a, b, 0), h = function (u) { var q = g(clamp(u, 0, 1)), r = 1.2 - .1 * u * u; return [q[0] * r, q[1] * r, q[2] * r]; };
      var sat = h(0); dot(sat, small ? 7 : 17, on * .9, 2, 1);
      if (e > .25) { var u = out((e - .25) / .75); comet(h, u, .6, small ? 8 : 20, on * (1 - step(.8, 1, u))); if (!small) dot(sat, 70, on * .8 * Math.exp(-(e - .25) * 22), 2); }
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
    var s = scenes[active], gap = Math.abs(pos - active);
    if (playing) play(real);
    if (!earth || !live) { if (playing) wake(); return; }
    if (open === 1 && flown >= 1 && !calm && (skip = !skip)) { last -= dt; return wake(); }   // a picture at rest needs half the frames
    if (!calm) clock += dt / 1000;

    if (!cam) { flyTo(active, now); cam = copy(toCam); flown = 1; if (!calm) { fromCam = copy(toCam); fromCam.cy += H * .42; fromCam.lon -= 26; fly0 = now; flyFor = 2300; flown = 0; dist = 0; } if (s.at) pin = s.at; }
    if (flown < 1) {
      flown = clamp((now - fly0) / flyFor, 0, 1);
      var e = flyFor > 2000 ? out(flown) : inOut(flown), dip = 1 - .42 * Math.sin(Math.PI * e) * Math.min(1, dist / 1.1);
      ['lon', 'lat', 'roll', 'cx', 'cy', 'r'].forEach(function (q) { cam[q] = mix(fromCam[q], toCam[q], e); });
      cam.r *= dip; cam.scrim = toCam.scrim.map(function (v, i) { return mix(fromCam.scrim[i], v, e); });
      if (flown >= 1) { cam = copy(toCam); pin = starTo; }
    }
    else cam.scrim = cam.scrim.map(function (v, i) { return v + (toCam.scrim[i] - v) * (1 - Math.exp(-dt / 170)); });
    pulse = clamp(pulse + (pin && flown >= 1 ? dt / 900 : -dt / 200), 0, 1);
    if (toCam.spin) turn += dt * .004; spin[0] += push * dt; if (!held) { push *= Math.pow(.994, dt); if (s.at) { spin[0] *= Math.pow(.997, dt); spin[1] *= Math.pow(.997, dt); } }

    // the picture: opens when the globe has arrived, closes with the finger as the page moves on
    var gate = 1 - step(.05, .3, gap), want = s.pic && s.ready && (flown > .97) && shown === active ? gate : 0;
    if (want > open) open = Math.min(want, open + dt / (calm ? 1 : 1150)); else open = Math.max(want, open - dt / (calm ? 1 : 300));
    if (open <= .001 && shown !== active) { if (scenes[shown]) scenes[shown].el.classList.remove('shown'); shown = active; s.el.classList.add('shown'); keepNear(); }
    if (open <= .001) mouth = [toCam.px || W / 2, toCam.py || H / 2];
    var big = clamp(open / .74, 0, 1), small = clamp((open - .74) / .26, 0, 1), front = small > 0, far = Math.hypot(Math.max(mouth[0], W - mouth[0]), Math.max(mouth[1], H - mouth[1])) * 1.12;

    var g = { cx: cam.cx + mouse[0] * 14, cy: cam.cy + mouse[1] * 10, r: cam.r }, box = front && s.orb && s.orb.getBoundingClientRect();
    if (box) { g = { cx: box.left + box.width / 2, cy: box.top + box.height / 2, r: box.width / 2 * (1 + 1.5 * Math.pow(1 - small, 2) * small) * out(small) }; }
    var lon = cam.lon + turn + spin[0] - mouse[0] * 5, lat = clamp(cam.lat + spin[1], -80, 80), m = matrix(lon, lat, cam.roll);

    n = 0;
    var glow = front ? small : 1 - step(.0, .35, big), tiny = front;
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
        if (s.fx && FX[s.fx]) FX[s.fx](clock, pulse * glow, tiny, pin);
        else if (s.view === 'launch') FX.launch(clock, pulse * glow, tiny, pin);
      }
    }
    var rim = front ? 0 : Math.min(1, big * 7) * (1 - step(.7, 1, big)), scr = cam.scrim.slice();
    earth.draw({ t: clock + 20, m: m, cx: g.cx, cy: g.cy, r: g.r, sun: vec(sun[0], sun[1]), pin: pin ? vec(pin[0], pin[1]) : null, pulse: front ? 0 : pulse, sky: s.view === 'open' && !(shown !== active) ? 0 : 1, front: front, aurora: s.view === 'open' ? 1.7 : 1, stars: 1,
      drift: [cam.lon * 5 + mouse[0] * 20, pos * 60 - cam.lat * 3], iris: big > 0 ? [mouth[0], mouth[1], far * (big < 1 ? Math.pow(big, 1.7) : 4), rim] : [0, 0, 0, 0], scrim: scr, dots: dots, n: n });
    pace(dt);
    if (!calm || flown < 1 || open !== want || pulse < 1 && pin) wake();
  };
  var raf = 0, shown = 0, wake = function () { if (!raf) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', wake);

  $('details').forEach(function (d) { d.addEventListener('toggle', function () { if (cam && phone) { toCam.scrim = camera(scenes[active]).scrim; wake(); } }); });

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
    if (!live) { scenes.forEach(function (s, k) { s.el.classList.toggle('shown', k === i); }); shown = i; }
    if (live && cam) flyTo(i, performance.now());
  };
  var to = function (i) { reel.scrollTo({ top: scenes[clamp(i, 0, scenes.length - 1)].el.offsetTop, behavior: calm ? 'auto' : 'smooth' }); };
  reel.addEventListener('scroll', scrolled, { passive: true });
  addEventListener('resize', size);
  addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    var d = { ArrowDown: 1, PageDown: 1, ArrowLeft: 1, ArrowUp: -1, PageUp: -1, ArrowRight: -1 }[e.key]; if (!d && e.key === ' ' && !/A|BUTTON|SUMMARY/.test(e.target.tagName)) d = e.shiftKey ? -1 : 1;
    if (!d) return; e.preventDefault(); stop(); to(active + d);
  });
  nav.hidden = false;
  nav.addEventListener('click', function (e) { stop(); var r = nav.getBoundingClientRect(); to(Math.round((1 - (e.clientX - r.left) / r.width) * (scenes.length - 1))); });

  // a finger or a mouse sideways turns the globe
  var hold = null;
  reel.addEventListener('pointerdown', function (e) { if (e.target.closest('a,button,summary')) return; hold = [e.clientX, e.clientY]; });
  addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse' && !calm) mouse = [mix(mouse[0], e.clientX / W * 2 - 1, .2), mix(mouse[1], e.clientY / H * 2 - 1, .2)];
    if (!hold || !cam) return; var dx = e.clientX - hold[0], dy = e.clientY - hold[1]; hold = [e.clientX, e.clientY]; held = true;
    var k = 57 / Math.max(120, cam.r); spin[0] -= dx * k; if (e.pointerType === 'mouse') spin[1] = clamp(spin[1] + dy * k, -50, 50); push = -dx * k / 40; wake();
  });
  ['pointerup', 'pointercancel'].forEach(function (x) { addEventListener(x, function () { hold = null; held = false; }); });

  // ---- the week in a minute ----
  var playing = false, idle = 0, SECONDS = { open: 1.2, story: 7.2, launch: 6.5, far: 6, hang: 6 };
  var start = document.querySelector('.play'), run = document.querySelector('.run'), word = 'השבוע בדקה';
  var stop = function () { if (!playing) return; playing = false; root.classList.remove('playing'); run.setAttribute('aria-label', word); progress(pos); };
  var play = function (dt) {
    var s = scenes[active], T = (SECONDS[s.view] || 6) * 1000; if (document.querySelector('.scene.on details[open]')) return;
    idle += dt; progress(active + clamp(idle / T, 0, 1) * (active < scenes.length - 1 ? 1 : 0));
    if (active >= scenes.length - 1) return stop();
    if (idle > T && Math.abs(pos - active) < .02) { idle = 0; to(active + 1); }
  };
  var toggle = function () { if (playing) return stop(); playing = true; idle = 0; root.classList.add('playing'); run.setAttribute('aria-label', 'עצירה'); if (active >= scenes.length - 1) to(0); else if (active === 0) to(1); wake(); };
  if (!calm) { start.hidden = run.hidden = false; run.setAttribute('aria-label', word); start.addEventListener('click', toggle); run.addEventListener('click', toggle); }
  ['wheel', 'touchmove'].forEach(function (x) { reel.addEventListener(x, stop, { passive: true }); });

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
  var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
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
