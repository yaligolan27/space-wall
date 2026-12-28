// The home page of "השבוע בבינה" (made by newsletter-ai/build.mjs): the week's first stories come out of noise one after
// another on the canvas, below them stands the noise itself, live, and then the wall of every story there ever was, with
// search, topics and what the reader kept. Also the account sheet, the way back from Google's door, and adding the site to
// the phone's screen. What the reader did is kept by me.js. The page of the sources uses the last part of this file.
(() => {
  const $ = (q, el = document) => [...el.querySelectorAll(q)], one = (q, el = document) => el.querySelector(q);
  const root = document.documentElement, body = document.body, Me = window.Me, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { min, max, pow, sin, exp, hypot } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
  const thousands = (n) => n.toLocaleString('en-US');

  // ---- what the sources bring ----
  /** The week's collecting, as the server counts it. Without an answer its place on the page simply stays closed. */
  const pulse = (since) => Promise.all([Me.pulse(since), fetch('/sources.json').then((r) => r.json())]).then(([p, list]) => ({ ...p, names: Object.fromEntries(list.map((s) => [s.id, s])) }));

  if (body.classList.contains('sources')) {
    pulse(new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)).then((p) => {
      if (!p.items) return; const n = Object.fromEntries(p.sources.map((s) => [s.id, s.n])), top = max(...Object.values(n));
      $('li[data-src]').forEach((li) => { const b = one('b', li), k = n[li.dataset.src]; if (!b || k == null) return; b.textContent = k; one('.dots', li).style.setProperty('--n', k / top); });
      const big = one('.big'); one('.n', big).textContent = thousands(p.items); one('.what', big).textContent = `כותרות נאספו בשבעת הימים האחרונים, ${thousands(p.day)} מהן ביממה האחרונה.`; big.hidden = false;
    }).catch((e) => console.warn('pulse:', e.message)); return;
  }
  if (!body.classList.contains('home')) return;
  const newest = body.dataset.newest;

  // ---- the first stories, on the canvas ----
  const FULL = .34, JIT = { 4: .0012, 3: .006, 2: .0115, 1: .032 }, HOLD = 3.4, N = 22000;
  const hero = () => {
    const box = one('.hero'), scenes = JSON.parse(box.dataset.scenes), tx = one('.tx', box), title = one('h2 a', box), cap = one('.cap', box), canvas = document.getElementById('grain'), shots = one('.shots', box), theme = one('meta[name="theme-color"]'), heads = [one('.bar'), one('.dock')];
    let G = null; try { G = !calm && window.Grain && window.FORMS && window.Grain(canvas, N); } catch (e) { console.warn(e); }
    if (!G) { root.classList.add('flat'); return; }
    const paint = (t) => { const e = make('i', t); body.append(e); const c = getComputedStyle(e), v = (k) => c.getPropertyValue(k).trim(), p = { bg: v('--bg'), gl: ['--bg', '--grain', '--lit'].map((k) => G.hex(v(k))) }; e.remove(); return p; };
    scenes.forEach((s) => { s.paint = paint(s.topic); });
    const turns = one('.turns', box), bars = scenes.map((s, i) => { const b = make('button'); b.setAttribute('aria-label', s.title); b.append(make('i')); b.addEventListener('click', () => { next = i; wake(); }); turns.append(b); return b; }); turns.hidden = false;

    let W = 1, H = 1, dpr = 1, phone = true, k = -1, from = scenes[0].paint, age = 0, wipe = 1, next = null, leaving = 0, step = -1, lit = 0, lit0 = 0, lit1 = 0, litAt = 9, open = 0, clock = 0, phase = 0, all = 0, raf = 0, last = 0, seen = true, inked = false, words = [], f = null, slow = 16, frames = 0, sharp = 1, geo = null;
    const forms = new Map(), form = (s) => { if (!forms.has(s.id)) forms.set(s.id, window.FORMS.make(s.form.f, N, s.form)); return forms.get(s.id); };
    const picture = (s) => {
      if (s.asked) return; s.asked = true; const im = new Image(); im.alt = ''; im.referrerPolicy = 'no-referrer';
      im.onload = () => { const p = make('div', `print ${s.topic}`), two = im.cloneNode(); im.className = 'one'; two.className = 'two'; p.append(im, two); shots.append(p); s.pic = p; };
      im.onerror = () => { if (s.raw && im.src !== s.raw) im.src = s.raw; }; im.src = s.src;
    };
    const size = () => { W = box.clientWidth; H = box.clientHeight; phone = W < 860; dpr = min(devicePixelRatio || 1, 2) * sharp; if (W * H * dpr * dpr > 4e6) dpr = Math.sqrt(4e6 / (W * H)); G.size(W, H, dpr); geo = null; wake(); };
    const tell = (i) => { const q = scenes[k].steps[i]; step = i; lit0 = lit; lit1 = q.light; litAt = 0; one('b', cap).textContent = q.n; one('span', cap).textContent = q.text; cap.classList.toggle('long', q.n.length > 5); cap.classList.remove('off'); };
    /** Another story takes the canvas: its colour comes up from below, and its picture out of the noise. */
    const show = (i) => {
      const s = scenes[i], old = scenes[k]; from = old ? old.paint : s.paint; wipe = old ? 0 : 1; if (old && old.pic) old.pic.classList.remove('up'); k = i; age = old ? -.35 : 0; next = null; leaving = 0; step = -1; lit = lit0 = lit1 = 0; litAt = 9; open = 0; f = inked ? form(s) : null; if (f) G.put(f);
      box.className = `hero ${s.topic}`; heads.forEach((e, j) => { e.className = `${j ? 'dock' : 'bar'} ${s.topic}`; }); theme.content = s.paint.bg; cap.classList.add('off'); title.href = `/${newest}/#${s.id}`; title.textContent = '';
      words = s.title.split(' ').map((w, j, l) => { const e = make('span', 'w', w); title.append(e, j < l.length - 1 ? ' ' : ''); return e; }); title.classList.add('wait'); title.setAttribute('aria-label', s.title);
      bars.forEach((b, j) => { b.style.setProperty('--p', j < i ? 1 : 0); b.classList.toggle('on', j === i); }); picture(s); picture(scenes[(i + 1) % scenes.length]); geo = null; wake();
    };
    const place = () => {
      const c = cap.offsetTop + cap.offsetHeight / 2 + tx.offsetTop, r = phone ? 40 : 60, dx = tx.offsetLeft + (phone ? r - 4 : r), top = phone ? 58 : 84, fit = (w, h) => min(w, f.tall ? h / f.tall : h) * f.zoom;
      if (phone) { const y1 = tx.offsetTop - 6, h = y1 - top; return { x: W / 2, y: top + h / 2 + (f.y || 0) * h * .4, s: fit(W * .46, h * .49), dx, dy: c, r, fade: [y1 - 60, y1 + 12, 0, 0], top: [top - 14, top + 54], pic: [0, 0, W, y1 + 30] }; }
      return { x: W * .3, y: top + (H - top) * .49, s: fit(W * .26, (H - top) * .43), dx, dy: c, r, fade: [W * .48, W * .585, 1, 0], top: [top - 16, top + 80], pic: [0, 0, W * .6, H] };
    };
    const frame = (t) => {
      raf = 0; if (!seen || document.hidden) return; const dt = clamp((t - last) / 1000, .001, .1); last = t; all = min(1, all + dt * 1.6); clock += dt; frames += 1;
      if (frames > 90 && slow > 30 && sharp > .55) { sharp *= .8; frames = 0; slow = 16; size(); } slow = mix(slow, dt * 1000, .05);
      const s = scenes[k]; if (!f) { const p = s.paint.gl; phase += dt * 9; G.draw({ ...REST, t: clock, phase, sig: FULL, x: W / 2, y: H / 2, scale: W / 2, all, grain: 1.8, cut: H * 2, up: p, down: p }); return wake(); }
      age += dt; wipe = min(1, wipe + dt / .75); const n = s.steps.length, at = [.9, 2.5, 4.1], long = at[n - 1] + 1.9 + 1.35 + HOLD;
      if (age > long && next == null) next = (k + 1) % scenes.length; if (next != null) { if (!leaving) box.classList.add('off'); leaving = min(1, leaving + dt / .42); if (leaving >= 1) { show(next); return; } }
      const sig = max(FULL * pow(1 - clamp(age / 1.35), 2.4), FULL * smooth(0, 1, leaving));
      { const m = Math.floor((age - .1) / .075); if (title.classList.contains('wait')) { words.forEach((w, i) => { w.classList.toggle('in', i <= m); w.classList.toggle('cur', i === m); }); if (m >= words.length) { title.classList.remove('wait'); words.forEach((w) => w.classList.remove('in', 'cur')); } } }
      while (step < n - 1 && age >= at[step + 1]) tell(step + 1);
      litAt += dt; lit = mix(lit0, lit1, smooth(0, .95, litAt)); const ripe = age > at[n - 1] + 1.9 && s.pic; if (ripe && !open) s.pic.classList.add('up'); if (ripe) open = min(1 - leaving, open + dt / 1.35); bars[k].style.setProperty('--p', clamp(age / long));
      geo ||= place(); const g = geo, o1 = smooth(0, .8, open), o2 = smooth(.3, 1, open), x = mix(g.x, g.dx, o2), y = mix(g.y, g.dy, o2), sc = mix(g.s, g.r * .84 * min(1, f.zoom), o2), edge = phone ? 72 : 110;
      if (s.pic) { const p = s.pic.style, [a, b, w, h] = g.pic; p.left = a + 'px'; p.top = b + 'px'; p.width = w + 'px'; p.height = h + 'px'; }
      phase += dt * (2 + 7 * clamp(sig * 14) + (4 - s.sure) * .9); const far = hypot(max(g.x - g.pic[0], g.pic[0] + g.pic[2] - g.x), max(g.y - g.pic[1], g.pic[1] + g.pic[3] - g.y)) + (phone ? 120 : 220);
      G.draw({ ...REST, t: clock, phase, sig, jit: JIT[s.sure] * (f.fine || 1), lit, mode: f.mode, x, y, scale: sc, yaw: f.yaw[0] + f.yaw[1] * sin(clock * .42), pitch: f.pitch, all, grain: f.dot ? f.dot * sc * .86 : max(.62, sc * .0098), cut: mix(H + edge, -edge, smooth(0, 1, wipe)), edge, cell: phone ? 8 : 10, up: from.gl, down: s.paint.gl,
        hole: [g.x, g.y, open ? o1 * far : 0, phone ? 120 : 220], fade: g.fade, top: g.top, keep: [g.fade[1] - 22, g.fade[1], g.fade[2], (1 - o2) * (1 - clamp(sig * 14))], mini: [g.dx, g.dy, g.r * smooth(.55, 1, open), open > .55 ? 1 : 0], disc: [g.dx, g.dy, g.r, smooth(.8, 1, open)] });
      wake();
    };
    const REST = { jit: 0, lit: 0, mode: 0, yaw: 0, pitch: 0, edge: 60, cell: 8, hole: [0, 0, 0, 1], fade: [0, 1, 0, 0], top: [0, 1], keep: [0, 1, 0, 0], mini: [0, 0, 0, 0], disc: [0, 0, 1, 0], ptr: [0, 0, 0] };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { last = performance.now(); wake(); } }).observe(box);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); wake(); } }); addEventListener('resize', size);
    let x0 = null, y0 = 0; box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    box.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) { next = (k + (dx > 0 ? 1 : scenes.length - 1)) % scenes.length; wake(); } }, { passive: true });   // the next one waits on the left, as pages do in Hebrew
    show(0); size(); last = performance.now();
    const abc = '900 60px "Noto Sans Hebrew"', letters = document.fonts ? Promise.all([document.fonts.load(abc, 'אבג'), document.fonts.load(abc, 'A19')]).catch(() => {}) : Promise.resolve();
    Promise.race([letters, new Promise((r) => { setTimeout(r, 3000); })]).then(() => { inked = true; age = 0; f = form(scenes[k]); G.put(f); geo = null; const idle = window.requestIdleCallback || ((g) => setTimeout(g, 400)); scenes.slice(1).reduce((p, s) => p.then(() => new Promise((r) => { idle(() => { form(s); r(); }); })), Promise.resolve()); });
  };

  // ---- where the reader stopped ----
  const stripes = $('.stripes a'), ids = stripes.map((a) => a.dataset.id.split('/')[1]), where = one('.where'), read = one('.play.read');
  const resume = () => {
    const p = Me.place(newest), at = p ? ids.indexOf(p.story) : -1; let n = 0;
    stripes.forEach((a, i) => { const on = i <= at || Me.has('read', newest, ids[i]); a.classList.toggle('read', on); if (on) n += 1; });
    read.textContent = p && p.done ? 'לפתוח שוב את הגיליון' : at > 0 ? `להמשיך מסיפור ${at + 1}` : 'לקרוא את הגיליון';
    let e = one('i', where); if (n && !e) { e = make('i'); where.append(' ', e); } if (e) e.textContent = !n ? '' : p && p.done ? 'קראת עד הסוף' : `עברת על ${n}`;
  };

  // ---- the noise ----
  const noise = () => {
    const big = one('.noise .big .n'), total = +big.textContent.replace(/\D/g, ''), live = one('.live'), ul = one('ul', live);
    if (total && !calm) new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); let t0 = 0; const up = (t) => { t0 ||= t; const k = clamp((t - t0) / 1500); big.textContent = thousands(Math.round(total * (1 - pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(up); }; requestAnimationFrame(up); }, { threshold: .6 }).observe(big);
    const days = (7 - new Date().getDay()) % 7 || 7; one('.next .left').textContent = days === 1 ? ', מחר' : `, בעוד ${days} ימים`;
    pulse(newest).then((p) => {
      const list = (p.latest || []).filter((x) => /^https?:\/\//.test(x.u)).slice(0, 28); if (list.length < 6) return;
      const row = (x) => { const li = make('li'), a = make('a'), s = p.names[x.s]; a.href = x.u; a.target = '_blank'; a.rel = 'noopener nofollow'; a.dir = 'auto'; a.append(make('b', '', s ? s.name : x.s), make('span', '', x.t)); li.append(a); return li; };
      ul.append(...list.map(row)); if (!calm) { ul.append(...list.map((x) => { const li = row(x); li.setAttribute('aria-hidden', 'true'); one('a', li).tabIndex = -1; return li; })); ul.style.setProperty('--s', list.length * 3.2 + 's'); }
      one('.lbl', live).append(`${thousands(p.items)} כותרות נאספו מאז יום ראשון, עוד לפני בדיקה`); live.hidden = false;
    }).catch((e) => console.warn('pulse:', e.message));
  };

  // ---- the wall ----
  const wall = one('#wall'), chips = $('.chips button', wall), field = one('.search input', wall), none = one('.none', wall), weeks = $('.week', wall); let topic = '', asked = [], texts = null;
  /** For searching: small letters, no quote marks and no vowel points. */
  const flat = (s) => s.toLowerCase().replace(/[\u0591-\u05c7"'״׳“”‘’]/g, '').replace(/[־–-]/g, ' ');
  const develop = 'IntersectionObserver' in window ? new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); develop.unobserve(e.target); } }), { rootMargin: '0px 0px -18% 0px' }) : null;
  const marks = (el = wall) => $('.p', el).forEach((p) => { const [issue, id] = p.dataset.id.split('/'), k = Me.has('kept', issue, id), b = one('.keep', p); b.setAttribute('aria-pressed', k); b.setAttribute('aria-label', k ? 'להסיר מהשמורים' : 'לשמור'); p.classList.toggle('seen', Me.has('read', issue, id)); });
  const dress = (el) => {
    $('.p', el).forEach((p) => {
      const [issue, id] = p.dataset.id.split('/'), b = one('.keep', p), im = one('img', p); b.hidden = false; b.addEventListener('click', () => Me.mark('kept', issue, id, !Me.has('kept', issue, id)));
      if (im) { const lost = () => { if (im.dataset.raw && im.src !== im.dataset.raw) im.src = im.dataset.raw; else p.classList.add('bare', 'lost'); }; im.addEventListener('error', lost); if (im.complete && !im.naturalWidth && im.currentSrc) lost(); }
      if (develop) develop.observe(p); else p.classList.add('in');
    }); marks(el);
  };
  /** An older week comes in when it is asked for. */
  const fill = (w) => (w.dataset.more ? (w.filling ||= fetch(w.dataset.more).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((h) => { w.insertAdjacentHTML('beforeend', h); delete w.dataset.more; dress(w); }).catch(() => { w.filling = null; })) : Promise.resolve());
  const apply = async () => {
    const on = topic || asked.length; if (on) { await Promise.all(weeks.map(fill)); if (asked.length && !texts) texts = await fetch('/search.json').then((r) => r.json()).then((j) => Object.fromEntries(Object.entries(j).map(([k, v]) => [k, flat(v)]))).catch(() => ({})); }
    let n = 0; weeks.forEach((w) => { let here = 0; $('.p', w).forEach((p) => { const t = asked.length ? (texts && texts[p.dataset.id]) || flat(p.textContent) : '', ok = (!topic || (topic === 'kept' ? Me.has('kept', ...p.dataset.id.split('/')) : p.dataset.t === topic)) && asked.every((q) => t.includes(q)); p.hidden = !ok; if (ok) here += 1; }); w.hidden = !!on && !here; n += here; });
    wall.classList.toggle('narrow', !!on); chips.forEach((c) => c.setAttribute('aria-pressed', c.dataset.f === topic)); none.hidden = !on || n > 0;
    if (on && !n) none.textContent = topic === 'kept' && !asked.length ? 'עוד אין כאן כלום. הסימנייה שעל כל סיפור שומרת אותו לכאן.' : `לא נמצא סיפור${asked.length ? ` על ״${field.value.trim()}״` : ' בנושא הזה'}.`;
  };
  const choose = (f) => { topic = f; return apply(); };
  const toWall = () => { const y = wall.getBoundingClientRect().top + scrollY; scrollTo({ top: y + 1, behavior: calm ? 'auto' : 'smooth' }); };
  { one('.search', wall).hidden = false; one('.chips', wall).hidden = false; dress(wall); let t = 0;
    field.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { asked = flat(field.value).split(/\s+/).filter((w) => w.length > 1); apply(); }, 160); });
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') field.blur(); });
    chips.forEach((c) => c.addEventListener('click', () => choose(c.dataset.f === topic ? '' : c.dataset.f)));
    if (develop) { const near = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { near.unobserve(e.target); fill(e.target); } }), { rootMargin: '900px 0px' }); weeks.filter((w) => w.dataset.more).forEach((w) => near.observe(w)); } else weeks.forEach(fill); }

  // ---- adding the site to the phone's screen ----
  let offer = null; const standing = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, apple = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const install = async () => { if (offer) { offer.prompt(); const { outcome } = await offer.userChoice; if (outcome === 'accepted') offer = null; } else openMe('install'); offers(); };
  const offers = () => { one('.install').hidden = standing || !(offer || apple); };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; offers(); }); one('.install').addEventListener('click', install); offers();

  // ---- the account ----
  const WHY = { mail: 'כתובת המייל לא נראית תקינה.', password: 'הסיסמה צריכה להיות באורך 8 תווים לפחות.', weak_password: 'הסיסמה קלה מדי לניחוש. כדאי לבחור אחת אחרת.', known: 'המייל הזה כבר רשום. אפשר להיכנס עם הסיסמה, או עם Google.', invalid_credentials: 'המייל או הסיסמה לא נכונים. שכחת את הסיסמה? אפשר להיכנס עם Google באותו מייל.', often: 'היו יותר מדי ניסיונות. אפשר לנסות שוב בעוד שעה.', over_request_rate_limit: 'היו יותר מדי ניסיונות. אפשר לנסות שוב בעוד כמה דקות.', session: 'הכניסה פגה בדרך. אפשר לנסות שוב.', otp_expired: 'הכניסה פגה בדרך. אפשר לנסות שוב.', google: 'Google לא אישרה את הכניסה. אפשר לנסות שוב, או להירשם עם מייל.' };
  const why = (e) => (e instanceof TypeError ? 'אין כרגע חיבור לשרת. אפשר לנסות שוב עוד רגע.' : /popup|cancelled/.test(e.code || '') ? 'החלון של Google נסגר לפני הסוף.' : WHY[e.message] || 'משהו השתבש. אפשר לנסות שוב עוד רגע.');
  const sheet = make('dialog', 'account'), inside = make('div', 'in'), shut = make('button', 'x'); shut.setAttribute('aria-label', 'סגירה'); sheet.setAttribute('aria-label', 'האזור האישי'); sheet.append(shut, inside); body.append(sheet);
  shut.addEventListener('click', () => sheet.close()); sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); }); sheet.addEventListener('close', () => { if (location.hash === '#me') history.replaceState(null, '', location.pathname); light(); });
  let first = false, note = '';
  const say = (t) => { note = t; const p = one('.status', inside); if (p) p.textContent = t; };
  /** Runs something that takes a moment: the button waits, and a failure is said in words. */
  const run = (b, f) => async (e) => { if (e) e.preventDefault(); if (b.classList.contains('busy')) return; b.classList.add('busy'); say(''); try { await f(); } catch (x) { say(why(x)); console.warn(x.message); } b.classList.remove('busy'); };
  const G_LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>';
  const guest = () => {
    const g = make('button', 'google'), f = make('form'), tabs = make('div', 'tabs'), go = make('button', 'play', first ? 'להירשם' : 'להיכנס'); g.innerHTML = G_LOGO; g.append('כניסה עם Google'); g.addEventListener('click', run(g, () => Me.google.start().then(done)));
    for (const [on, t] of [[false, 'כבר יש לי חשבון'], [true, 'פעם ראשונה']]) { const b = make('button', '', t); b.setAttribute('aria-pressed', on === first); b.addEventListener('click', () => { const was = Object.fromEntries(new FormData(f)); first = on; note = ''; draw(); for (const [k, v] of Object.entries(was)) { const i = one(`[name="${k}"]`, inside); if (i) i.value = v; } }); tabs.append(b); }
    const input = (label, name, type, more) => { const l = make('label', '', label), i = make('input'); Object.assign(i, { name, type, ...more }); if (type !== 'text') i.dir = 'ltr'; l.append(i); return l; };
    f.noValidate = true; go.type = 'submit'; f.append(...(first ? [input('שם, לא חובה', 'name', 'text', { autocomplete: 'name', maxLength: 40 })] : []), input('מייל', 'email', 'email', { autocomplete: 'email', inputMode: 'email', maxLength: 120 }), input(first ? 'סיסמה, 8 תווים לפחות' : 'סיסמה', 'password', 'password', { autocomplete: first ? 'new-password' : 'current-password', maxLength: 72 }), go);
    f.addEventListener('submit', run(go, async () => { const v = Object.fromEntries(new FormData(f)), mail = v.email.trim(); if (!/^\S+@\S+\.\S+$/.test(mail)) throw new Error('mail'); if (v.password.length < 8) throw new Error(first ? 'password' : 'invalid_credentials'); await (first ? Me.join(v.name.trim(), mail, v.password) : Me.enter(mail, v.password)); done(); }));
    return [make('h2', '', 'להמשיך מכל מכשיר'), make('p', 'say', 'עם כניסה, המקום שעצרת בו והסיפורים ששמרת מחכים לך גם בטלפון וגם במחשב.'), g, make('p', 'or', 'או עם מייל וסיסמה'), tabs, f, make('p', 'status', note), make('p', 'note', 'נשמרים רק השם, המייל, מה קראת ומה שמרת. אפשר למחוק את החשבון בכל רגע.')];
  };
  const reader = (who) => {
    const stats = make('ul', 'facts'), out = make('button', 'index', 'לצאת'), gone = make('button', 'index', 'למחוק את החשבון'), acts = make('div', 'go'), sure = make('div', 'sure-of'), yes = make('button', 'play', 'למחוק הכול'), no = make('button', 'index', 'להשאיר'), more = make('a', 'play', read.textContent), h = make('h2', '', who.name ? 'שלום ' : 'שלום'), mail = make('p', 'say'); if (who.name) h.append(make('bdi', '', who.name)); mail.append(make('bdi', '', who.email));
    const done = $('.week').filter((w) => (Me.place(w.dataset.week) || {}).done).length; for (const [n, t] of [[Me.list('read').length, 'סיפורים לעומק'], [done, 'גיליונות עד הסוף'], [Me.list('kept').length, 'סיפורים שמורים']]) { const li = make('li'); li.append(make('b', '', n), ' ', make('span', '', t)); stats.append(li); }
    more.href = `/${newest}/`; out.addEventListener('click', run(out, async () => { await Me.out(); draw(); })); acts.append(more, out);
    sure.hidden = true; sure.append(make('p', '', 'למחוק את החשבון ואת כל מה שנשמר בו? אי אפשר לבטל את זה.')); const two = make('div', 'go'); two.append(yes, no); sure.append(two);
    gone.addEventListener('click', () => { sure.hidden = false; gone.hidden = true; yes.focus(); }); no.addEventListener('click', () => { sure.hidden = true; gone.hidden = false; }); yes.addEventListener('click', run(yes, async () => { await Me.leave(); note = 'החשבון נמחק.'; draw(); }));
    return [h, mail, stats, acts, make('p', 'status', note), sure, gone];
  };
  const adding = () => { if (standing) return []; const box = make('div', 'adding'); box.append(make('h3', '', 'לפתוח כמו אפליקציה')); if (offer) { const b = make('button', 'play', 'להוסיף למסך הבית'); b.addEventListener('click', install); box.append(b); } else box.append(make('p', '', apple ? 'ב־Safari: ללחוץ על כפתור השיתוף, ואז על ״הוספה למסך הבית״.' : 'ב־Chrome: בתפריט שלוש הנקודות לבחור ״הוספה למסך הבית״ או ״התקנה״.')); return [box]; };
  const draw = () => { inside.replaceChildren(...(Me.who ? reader(Me.who) : guest()), ...adding()); one('.status', inside).setAttribute('role', 'status'); };
  const done = () => { note = ''; draw(); };
  const openMe = (at) => { Me.google.prepare(); draw(); if (!sheet.open) sheet.showModal(); inside.scrollTop = 0; if (at === 'install') { const a = one('.adding', inside); if (a) a.scrollIntoView(); } light('me'); };

  // ---- moving around ----
  const dock = $('.dock a'); let now = '';
  const light = (as) => { const w = wall.getBoundingClientRect().top < innerHeight * .4, k = as || (sheet.open ? 'me' : w ? (topic === 'kept' ? 'kept' : 'all') : 'week'); if (k === now) return; now = k; dock.forEach((a) => { if (a.dataset.go === k) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); };
  const go = { week: () => scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }), all: () => choose('').then(toWall), kept: () => choose('kept').then(toWall), me: () => openMe() };
  dock.forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go[a.dataset.go](); setTimeout(light, 60); }));
  let queued = false; addEventListener('scroll', () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; light(); root.classList.toggle('under', scrollY > one('.hero').offsetHeight - 50); }); }, { passive: true });

  // ---- a newer issue: the page brings itself up to date ----
  let lately = 0;
  const fresh = async () => {
    if (Date.now() - lately < 6e5) return; lately = Date.now(); let n = null; try { n = (await (await fetch('/index.json', { cache: 'no-cache' })).json()).newest; } catch { return; } if (!n || n <= newest) return;
    let tried = null; try { tried = sessionStorage.getItem('sb.fresh'); sessionStorage.setItem('sb.fresh', n); } catch { tried = n; }
    if (tried !== n && scrollY < 200 && !sheet.open) { location.reload(); return; }
    if (one('.fresh')) return; const b = make('button', 'fresh', 'יצא גיליון חדש, לפתוח אותו'); b.addEventListener('click', () => { scrollTo(0, 0); location.reload(); }); body.append(b);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fresh(); }); setTimeout(fresh, 1500);

  hero(); resume(); noise(); light();
  Me.on(() => { resume(); marks(); if (topic === 'kept') apply(); if (sheet.open && !inside.contains(document.activeElement && document.activeElement.closest('form'))) draw(); });
  const back = Me.back(); if (back) { openMe(); say('עוד רגע נכנסים.'); back.then(done, (e) => { say(why(e)); }); }
  else if (location.hash === '#me') openMe(); else if (location.hash === '#kept') choose('kept').then(() => scrollTo(0, wall.offsetTop + 1)); else if (location.hash === '#wall') scrollTo(0, wall.offsetTop + 1);
})();
