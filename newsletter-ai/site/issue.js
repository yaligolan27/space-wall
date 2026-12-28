// Plays an issue of "השבוע בבינה" (pages: newsletter-ai/build.mjs): one poster at a time over one canvas. The grains
// (grain.js) come out of noise into the story's form (forms.js) and light up step by step with the sentence that counts
// them. Then the article's picture opens through halftone dots, and the form goes on in a small disc beside the sentence;
// a tap swaps the two. The noise that stays in a form says how sure its story is (JIT).
// Also here: "the week in a minute", the list of the issue, the sheet with a story's depth, the rows of a list, which take
// turns on the canvas, sharing, and the reader's place: the page opens where they stopped, and me.js carries it to their
// other devices. Without WebGL the posters and the pictures simply stand in a row; with reduced motion every form is
// already settled.
(() => {
  const $ = (q, el = document) => [...el.querySelectorAll(q)], one = (q, el = document) => el.querySelector(q);
  const root = document.documentElement, reel = one('.reel'), canvas = document.getElementById('grain');
  if (!reel) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { min, max, abs, hypot, sin, pow, exp } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
  const read = (el, k) => (el.dataset[k] ? JSON.parse(el.dataset[k]) : null);
  const TOPICS = document.body.dataset.topics.split(','), issue = document.body.dataset.issue, Me = window.Me;

  const N = 22000;   // grains
  let G = null; try { G = window.Grain && window.FORMS && window.Grain(canvas, N); } catch (e) { console.warn(e); }
  if (!G) root.classList.add('flat');

  // ---- what there is to show ----
  const paint = (el) => { const c = getComputedStyle(el), v = (k) => c.getPropertyValue(k).trim(); return { bg: v('--bg'), fg: v('--fg'), gl: G ? ['--bg', '--grain', '--lit'].map((k) => G.hex(v(k))) : null }; };
  /** A scene is what the grains can show: a story, or a row of a list. */
  const sceneOf = (el) => {
    const img = one('.shot img', el);
    return { el, id: el.id, topic: TOPICS.find((t) => el.classList.contains(t)) || '', form: read(el, 'form'), steps: read(el, 'steps') || [], sure: +el.dataset.sure || 4, cap: null,
      src: img ? img.getAttribute('src').replace(/&w=828&/, innerWidth * (devicePixelRatio || 1) > 1100 && !/\.gif&/i.test(img.getAttribute('src')) ? '&w=1200&' : '&w=828&') : '', raw: img ? img.dataset.raw : '', alt: img ? img.alt : '', credit: img ? one('.shot figcaption', el).textContent : '', pic: null, asked: false, paint: paint(el) };
  };
  const screens = $('.scr').map((el) => {
    const rows = $('.row[data-form]', el), s = { el, kind: el.dataset.kind, name: el.dataset.name || '', tx: one('.tx', el), list: rows.length > 0, k: 0, y: 0, paint: paint(el) };
    s.scenes = (s.list ? rows : [el]).map(sceneOf); s.scenes.forEach((c) => { c.on = s; }); if (!s.list) s.scenes[0].cap = one('.cap', el);
    return s;
  });
  const stories = screens.flatMap((s) => s.scenes).filter((c) => c.el.matches('.story, .brief'));
  const titleOf = (c) => one('h2, h3', c.el).textContent;

  // ---- sheets: the depth of a story, and the list of the issue ----
  const dialog = (cls, label, closed) => {
    const d = make('dialog', cls), x = make('button', 'x'), box = make('div', 'in'); d.setAttribute('aria-label', label); x.setAttribute('aria-label', 'סגירה'); d.append(x, box); document.body.append(d);
    x.addEventListener('click', () => d.close()); d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); d.addEventListener('close', closed);
    let y0 = null, dy = 0;   // pulled down from its top, it closes
    box.addEventListener('touchstart', (e) => { y0 = box.scrollTop <= 0 && innerWidth < 860 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    box.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = max(0, e.touches[0].clientY - y0); if (box.scrollTop > 0) y0 = null; d.style.transform = y0 != null && dy > 8 ? `translateY(${dy - 8}px)` : ''; }, { passive: true });
    box.addEventListener('touchend', () => { d.style.transform = ''; if (y0 != null && dy > 90) d.close(); y0 = null; });
    return { d, box };
  };
  const shareUrl = () => one('.share').dataset.url, wa = (text, url) => `https://wa.me/?text=${encodeURIComponent(text)}%0A${encodeURIComponent(url)}`;
  /** A share link opens the phone's own sharing where there is one, and WhatsApp where there isn't. */
  const sharing = (a, text, url) => { a.href = wa(text, url); a.target = '_blank'; a.rel = 'noopener'; a.addEventListener('click', (e) => { if (!navigator.share) return; e.preventDefault(); navigator.share({ title: text, url }).catch(() => {}); }); return a; };

  let focus = null;   // the story whose sheet is open
  const sheet = dialog('sheet', 'הסיפור לעומק', () => { focus = null; root.classList.remove('deepen'); leaveUrl(); wake(); });
  const sheetCap = make('p', 'cap off'); sheetCap.append(make('b'), ' ', make('span')); sheetCap.firstChild.dir = 'ltr';
  const keep = make('button', 'keep'), kept = () => { if (!focus) return; const k = Me.has('kept', issue, focus.id); keep.setAttribute('aria-pressed', k); keep.setAttribute('aria-label', k ? 'להסיר מהשמורים' : 'לשמור'); };
  keep.addEventListener('click', () => Me.mark('kept', issue, focus.id, !Me.has('kept', issue, focus.id))); Me.on(kept); sheet.d.append(keep, sheetCap);
  const stamp = (id) => { try { const s = { deep: id }, u = '#' + id; if (history.state && history.state.deep) history.replaceState(s, '', u); else history.pushState(s, '', u); } catch { /* a page inside another page may have no address of its own */ } };
  const leaveUrl = () => { try { if (history.state && history.state.deep) history.back(); } catch { /* as above */ } };
  addEventListener('popstate', () => { if (sheet.d.open && !(history.state && history.state.deep)) sheet.d.close(); });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  /** Opens a story's sheet: the scene goes on above it (beside it on a wide screen). */
  const deepen = (c) => {
    stop(); const n = c.el, src = one('.from a', n), head = make('p', 'head'), h = make('h3', '', titleOf(c)), act = make('div', 'act'), go = make('a', 'read', src.textContent.length > 12 ? 'לקריאה במקור' : `לקריאה באתר ${src.textContent}`), after = stories[stories.indexOf(c) + 1];
    const when = one('.foot time', n); head.append(make('b', '', n.dataset.name)); if (when) head.append(when.cloneNode(true)); h.tabIndex = -1; go.href = src.href; go.target = '_blank'; go.rel = 'noopener';
    act.append(go, sharing(make('a', 'send', 'לשתף'), titleOf(c), `${shareUrl()}#${c.id}`));
    sheet.d.className = `sheet ${c.topic}`; sheet.box.replaceChildren(head, h, make('p', 'say', one('.say', n).textContent), one('.more', n).cloneNode(true), act);
    if (c.src && !c.bare) sheet.box.append(make('p', 'shot-by', c.credit));
    if (after) { const b = make('button', 'next'); b.append(make('i', '', 'הסיפור הבא'), make('b', '', titleOf(after))); b.addEventListener('click', () => deepen(after)); sheet.box.append(b); }
    focus = c; kept(); Me.mark('read', issue, c.id); root.classList.add('deepen'); if (G && c === st.c && st.step >= 0) { tellAgain(); thumb(sheetSwap, c); } if (!sheet.d.open) sheet.d.showModal(); sheet.box.scrollTop = 0; h.focus({ preventScroll: true }); stamp(c.id);
    c.on.k = c.on.scenes.indexOf(c); if (screens[active] !== c.on) { goTo(screens.indexOf(c.on)); active = screens.indexOf(c.on); }   // when it closes, the reader is where the story is
    wake();
  };

  const toc = dialog('toc', 'תוכן הגיליון', () => {});
  const contents = () => {
    const cols = make('div', 'cols');
    screens.forEach((s, i) => {
      const add = (text, cls, f) => { const b = make('button', 'go-to ' + cls, text); b.addEventListener('click', () => { toc.d.close(); f(); }); cols.append(b); if (i === active && (!s.list || cls === 'side')) b.classList.add('here'); };
      if (s.kind === 'story') add(titleOf(s.scenes[0]), s.scenes[0].topic, () => goTo(i));
      else if (one('.brief', s.el)) s.scenes.forEach((c) => add(titleOf(c), c.topic, () => { goTo(i); deepen(c); }));
      else if (s.name) add(s.kind === 'end' ? 'לשתף את הגיליון' : s.name, 'side', () => goTo(i));
    });
    toc.box.replaceChildren(make('h2', '', 'בגיליון'), cols); toc.d.showModal(); toc.box.scrollTop = 0;
  };
  $('.menu, .cover .index').forEach((b) => { b.hidden = false; b.addEventListener('click', () => { stop(); contents(); }); });
  sharing(one('.share'), one('.share').dataset.text, shareUrl());
  $('.copy').forEach((b) => { b.hidden = false; });
  document.addEventListener('click', (e) => {   // here and not on the buttons: a sheet holds copies of them
    const b = e.target.closest && e.target.closest('.copy'); if (!b) return; const text = one('.prompt, pre', b.parentNode), done = () => { b.textContent = 'הועתק'; setTimeout(() => { b.textContent = 'להעתיק'; }, 2200); };
    const pick = () => { const r = document.createRange(); r.selectNodeContents(text); getSelection().removeAllRanges(); getSelection().addRange(r); };
    if (navigator.clipboard) navigator.clipboard.writeText(text.textContent).then(done, pick); else pick();
  });
  { const today = new Date(); const d = new Date(today - today.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); $('.date[data-end]').forEach((e) => { if (e.dataset.end < d) e.classList.add('gone'); }); }

  // ---- moving between the screens ----
  let W = 1, H = 1, phone = true, dpr = 1, TOP = 60, active = 0, pos = 0;
  let jumped = -1;   // a screen that was called for, not read up to
  let goTo = (i, glide) => { if (!glide) jumped = i; reel.scrollTo({ top: screens[i].el.offsetTop, behavior: glide && !calm ? 'smooth' : 'auto' }); };

  // ---- the reader's place: the furthest story they came to, in the order of the page ----
  const order = stories.map((c) => c.id), rank = (id) => order.indexOf(id);
  /** The reader stayed on a screen for a moment. A jump from the list or from a link is not yet reading up to there. */
  const reached = (s) => {
    const i = screens.indexOf(s); if (i === jumped || playing) return; jumped = -1; const p = Me.place(issue);
    if (s.kind === 'end') Me.at(issue, order[order.length - 1], true); else { const own = s.scenes.filter((c) => order.includes(c.id)), id = own.length && own[own.length - 1].id; if (id && (!p || rank(id) > rank(p.story))) Me.at(issue, id); }
  };
  /** A line on top that goes away by itself: where we are, or that something new came out, and what can be done about it. */
  const chip = (text, does, f) => { const old = one('.chip'); if (old) old.remove(); const p = make('p', 'chip', text), b = make('button', '', does); p.setAttribute('role', 'status'); b.addEventListener('click', () => { p.remove(); f(); }); p.append(' ', b); document.body.append(p); return p; };
  const resume = () => {
    const p = Me.place(issue), c = p && !p.done && stories[rank(p.story)]; if (!c || c === stories[0]) return; goTo(screens.indexOf(c.on)); c.on.k = c.on.scenes.indexOf(c);
    const line = chip('ממשיכים מאיפה שעצרת.', 'לחזור להתחלה', () => { goTo(0); Me.at(issue, order[0]); }); setTimeout(() => line.remove(), 7000);
  };
  /** The page may stay open, or be kept by an app, for longer than a week. */
  let asked = Date.now(); document.addEventListener('visibilitychange', () => { if (document.hidden || Date.now() - asked < 6e5 || document.body.dataset.newest !== issue) return; asked = Date.now(); fetch('/index.json', { cache: 'no-cache' }).then((r) => r.json()).then((j) => { if (j.newest > issue) chip('יצא גיליון חדש.', 'לפתוח אותו', () => { location.href = '/'; }); }).catch(() => {}); });
  { const join = one('.join'); if (join && !Me.who) join.hidden = false; }
  addEventListener('keydown', (e) => {
    if (one('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey || (e.key === ' ' && e.target.closest && e.target.closest('a, button, summary'))) return;
    const d = { ArrowDown: 1, PageDown: 1, ArrowLeft: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1, ArrowRight: -1, Home: -1e3, End: 1e3 }[e.key]; if (!d) return;
    e.preventDefault(); stop(); const to = clamp(active + d, 0, screens.length - 1); goTo(to, true); if (abs(d) > 1) jumped = to;
  });

  var playing = false;
  if (!G) {   // no stage: the page is a long one, and the place is the last story that came into view
    var stop = () => {}, wake = () => {}; const seen = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) reached(screens.find((s) => s.el === e.target)); }), { rootMargin: '-45% 0px -45% 0px' }); screens.forEach((s) => seen.observe(s.el));
    goTo = (i) => screens[i].el.scrollIntoView(); const c = stories.find((x) => '#' + x.id === location.hash); if (c) deepen(c); else Me.ready.then(resume); return;
  }

  // ---- the line of tokens on top: one block a screen, as long as its title ----
  const bar = one('.bar'), strip = one('.strip', bar), nowName = one('.now', bar), theme = one('meta[name="theme-color"]');
  const blocks = screens.map((s) => { const b = make('i'); b.style.flexGrow = clamp((s.kind === 'story' ? titleOf(s.scenes[0]) : s.name).length, 12, 44); strip.append(b); return b; });

  // ---- titles arrive word by word ----
  const words = (s) => { // splits a title once; runs of Latin words stay in one piece of text, so their order holds
    const a = one('h2 a', s.el); if (s.words || !a || a.children.length) return s.words || [];
    const parts = a.textContent.split(' '); a.textContent = ''; s.words = parts.map((w, i) => { const e = make('span', 'w', w); a.append(e, i < parts.length - 1 ? ' ' : ''); return e; });
    return s.words;
  };
  if (!calm) screens.forEach((s) => { if (words(s).length) s.el.classList.add('wait'); if (s.scenes[0].cap) s.scenes[0].cap.classList.add('off'); });
  const type = (s, sec) => { // `sec` seconds after the screen came
    if (!s.el.classList.contains('wait')) return; const n = Math.floor((sec - .1) / .075);
    s.words.forEach((w, i) => { w.classList.toggle('in', i <= n); w.classList.toggle('cur', i === n); });
    if (n >= s.words.length) { s.el.classList.remove('wait'); s.words.forEach((w) => w.classList.remove('in', 'cur')); }
  };

  // ---- the forms ----
  const cache = new Map(); let inked = false;   // inked: the letters are here, so words can be drawn
  const formOf = (c) => {
    let o = c.form; if (o.f === 'title') o = phone ? { ...o, box: [1100, 50 * Math.round(22 * clamp((c.on.tx.offsetTop - TOP) / W, .7, 1.12))] } : { ...o, text: o.text.replace(/\n/g, ' '), box: [2300, 620] };
    const key = JSON.stringify(o); let f = cache.get(key); if (f) cache.delete(key); else f = window.FORMS.make(o.f, N, o);
    cache.set(key, f); if (cache.size > 18) cache.delete(cache.keys().next().value); return f;
  };
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 1200 }) : (f) => setTimeout(f, 80);
  /** The next screens' forms are made while nothing moves, so a swipe never waits for them. */
  let preparing = 0; const prepare = () => { const token = ++preparing, q = [active + 1, active - 1, active + 2].flatMap((i) => (screens[i] ? screens[i].scenes.slice(0, 5) : [])); const go = () => { if (token !== preparing) return; const c = q.shift(); if (!c) return; if (inked && !c.made) { c.made = true; formOf(c); } idle(go); }; idle(go); };

  // ---- the pictures ----
  const shots = one('.shots');
  /** A picture is fetched when its story is the next one, so a phone doesn't load the whole issue at once. */
  const fetchPic = (c) => {
    if (!c || !c.src || c.asked) return; c.asked = true;
    const im = new Image(); im.referrerPolicy = 'no-referrer'; im.alt = c.alt;
    im.onload = () => { const p = make('div', `print ${c.topic}`), two = im.cloneNode(); im.className = 'one'; two.className = 'two'; two.alt = ''; p.append(im, two); shots.append(p); c.pic = p; [c.swap, c === focus && sheetSwap].forEach((b) => b && thumb(b, c)); if (c.on.kind === 'story') { c.by = make('p', 'credit', c.credit); c.on.tx.append(c.by); } wake(); };
    im.onerror = () => { if (c.raw && c.src !== c.raw) { c.src = im.src = c.raw; return; } c.bare = true; if (c.cap) c.cap.classList.add('alone'); wake(); }; im.src = c.src;
  };
  const thumb = (b, c) => { b.style.backgroundImage = c.pic ? `url("${c.src}")` : ''; };
  const swapper = (cap) => { const b = make('button', 'swap'); b.setAttribute('aria-label', 'להחליף בין התמונה לאנימציה'); b.addEventListener('click', () => { stop(); if (!st.c || !st.c.pic) return; st.wish = st.want ? 'form' : 'picture'; if (st.wish === 'form') st.age = 0, st.step = -1, st.held = true; wake(); }); cap.append(b); return b; };
  screens.forEach((s) => { if (s.kind === 'story') s.scenes[0].swap = swapper(s.scenes[0].cap); }); const sheetSwap = swapper(sheetCap);

  // ---- the stage ----
  const FULL = .34, ROW = .1, JIT = { 4: .0012, 3: .006, 2: .0115, 1: .032 };
  const st = { c: null, f: null, sig0: FULL, age: 0, heat: 0, cool: 1.35, leave: 0, lit: 0, lit0: 0, lit1: 0, litAt: 9, step: -1, n0: 0, n1: null, open: 0, want: 0, wish: null, held: false, geo: null, came: 0 };
  const wipe = { from: null, to: null, w: 1 };   // the ground changes under a sheet
  let raf = 0, last = 0, clock = 0, phase = 0, all = 0, first = true, turnAt = 0, hold = false, ptr = [0, 0, 0], tilt = [0, 0], skip = false, slow = 16, frames = 0;

  const sharp = () => { dpr = min(devicePixelRatio || 1, 2) * sharp.k; if (W * H * dpr * dpr > 5e6) dpr = Math.sqrt(5e6 / (W * H)); G.size(W, H, dpr); }; sharp.k = 1;
  const size = () => {
    W = reel.clientWidth; H = reel.clientHeight; phone = W < 860; sharp();
    root.style.setProperty('--h', H + 'px'); TOP = bar.offsetHeight; screens.forEach((s) => { if (!s.list) return; s.el.style.removeProperty('--z'); const over = s.el.offsetHeight - H; if (over > 1) s.el.style.setProperty('--z', max(.7, 1 - (over + 4) / one('.rows', s.el).offsetHeight).toFixed(3)); });   // a long list shrinks until it fits
    screens.forEach((s) => { s.y = s.el.offsetTop; s.h = s.el.offsetHeight; }); if (st.c && st.c.form.f === 'title') { st.c = null; } st.geo = null; wake();
  };
  /** Where the form, the disc and the picture stand for a scene, before the page is scrolled: one flat list, so all of it can glide. */
  const place = (c, f) => {
    const s = c.on, cap = focus ? sheetCap : c.cap, box = (el) => { let x = 0, y = 0; for (let e = el; e && e !== s.el && e !== document.body; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; if (e === sheet.d) break; } return [x, y]; };
    const b = focus ? sheetSwap : c.swap; let disc = [W / 2, H * 2, 0]; if (b && cap) { const [x, y] = box(b); disc = [x + b.offsetWidth / 2, y + b.offsetHeight / 2, b.offsetWidth / 2]; }
    const fit = (w, h) => min(w, f.tall ? h / f.tall : h) * f.zoom;
    if (focus) {
      if (phone) { const h = sheet.d.offsetTop; return [W * .24, h * .5 + 2, fit(W * .215, h * .42), disc, [h - 4, h + 60], [-3, -2], [0, 0, W, h + 24]].flat(); }
      const w = sheet.d.offsetLeft; return [w * .5, H * .45, fit(w * .4, H * .36), disc, [w - 20, w + 60], [-3, -2], [0, 0, w + 24, H]].flat();
    }
    if (phone || s.kind === 'cover') {
      const y0 = TOP + (s.kind === 'cover' ? -22 : 10), y1 = s.tx.offsetTop - (s.kind === 'cover' ? 18 : 10), h = max(80, y1 - y0);
      return [W / 2, y0 + h / 2 + (f.y || 0) * h * .4, f.name === 'title' ? min(W / 2 - (phone ? 18 : W * .04), h / 2 / f.tall) : fit(W * .46, h * .48), disc, [y1 - 66, y1 + 10], [TOP - 12, TOP + 58], [0, TOP - 16, W, h + 34]].flat();
    }
    return [W * .3, TOP + (H - TOP) * .48, f.name === 'title' ? W * .25 : fit(W * .255, H * .38), disc, [W * .47, W * .585], [TOP - 16, TOP + 84], [0, 0, W * .6, H]].flat();
  };

  const num = (s) => { const m = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(s); return m && { a: m[1], v: +m[2].replace(/,/g, ''), d: (m[2].split('.')[1] || '').length, k: m[2].includes(','), z: m[3] }; };
  const say = (q, v) => q.a + v.toLocaleString('en-US', { minimumFractionDigits: q.d, maximumFractionDigits: q.d, useGrouping: q.k }) + q.z;
  const caps = () => [st.c.cap, focus && sheetCap].filter(Boolean);
  /** One step of a story: how far the light goes, and the sentence that says so. */
  const tell = (k) => { const q = st.c.steps[k], before = st.n1; st.step = k; st.lit0 = st.lit; st.lit1 = q.light; st.litAt = 0; st.n1 = num(q.n); st.n0 = before ? before.v : 0; tellAgain(); };
  const tellAgain = () => { const q = st.c.steps[st.step]; caps().forEach((el) => { one('span', el).textContent = q.text; el.classList.toggle('long', q.n.length > 5); el.classList.remove('off'); }); count(); };
  const count = () => { if (st.step < 0) return; const q = st.c.steps[st.step], e = clamp(st.litAt / .9), v = q.count === 'on' ? mix(st.n0, st.n1.v, smooth(0, 1, e)) : q.count && q.light > 0 ? st.n1.v * clamp(st.lit / q.light) : null; const t = v == null || !st.n1 ? q.n : say(st.n1, v); caps().forEach((el) => { const b = one('b', el); if (b.textContent !== t) b.textContent = t; }); };

  /** Another scene takes the canvas. It is seen as noise at first, `sig` deep, and settles in `cool` seconds. */
  const bring = (c, sig, cool) => {
    const same = st.c && st.c.on === c.on; if (st.c) { if (st.c.pic) st.c.pic.classList.remove('up'); if (st.c.cap) st.c.cap.classList.add('off'); }
    st.f = formOf(c); G.put(st.f); Object.assign(st, { c, sig0: calm ? 0 : sig, cool, heat: calm ? 1 : 0, leave: 0, age: 0, lit: 0, lit0: 0, lit1: c.steps.length && !c.on.list ? 0 : 1, litAt: 0, step: -1, n1: null, open: 0, want: 0, wish: null, held: false }); if (!same || !phone) st.geo = null;
    if (c.steps.length && c.on.list && !focus) { st.lit1 = c.steps[c.steps.length - 1].light; }
    caps().forEach((el) => el.classList.add('off')); fetchPic(c); if (focus) thumb(sheetSwap, c);
    c.on.scenes.forEach((x) => x.el.classList.toggle('at', x === c && c.on.list)); turnAt = 0;
    if (calm && c.steps.length && (!c.on.list || focus)) { tell(c.steps.length - 1); st.lit = st.lit1; st.litAt = 9; count(); }
  };
  const arrive = (i) => { active = i; const s = screens[i]; st.came = 0; frame.visit = (frame.visit || 0) + 1; fetchPic(screens[i + 1] && screens[i + 1].scenes[0]); fetchPic(s.scenes[0]); root.classList.toggle('top', s.kind === 'cover'); prepare(); blocks.forEach((b, k) => b.style.setProperty('--p', k <= i ? 1 : 0)); };

  // ---- "the week in a minute": the stories pass by themselves ----
  const run = one('.run', bar), BEAT = 5.2; run.hidden = false;
  const label = () => { root.classList.toggle('playing', playing); run.setAttribute('aria-label', playing ? 'לעצור' : 'השבוע בדקה'); }; label();
  const start = () => { playing = true; label(); const k = screens.findIndex((s, i) => s.kind === 'story' && i >= active); if (screens[active].kind !== 'story') goTo(k < 0 ? screens.findIndex((s) => s.kind === 'story') : k, true); else { bring(st.c, ROW, .75); } wake(); };
  var stop = () => { if (!playing) return; playing = false; label(); if (blocks[active]) blocks[active].style.setProperty('--p', 1); };
  run.addEventListener('click', () => (playing ? stop() : start())); $('.cover .play').forEach((b) => { b.hidden = false; b.addEventListener('click', start); });
  if (calm) $('.run, .cover .play').forEach((b) => { b.hidden = true; });
  addEventListener('wheel', () => stop(), { passive: true }); reel.addEventListener('touchstart', () => { stop(); hold = false; }, { passive: true });

  // ---- the rows of a list: each takes its turn, and a tap calls one ----
  const TURN = 3; root.style.setProperty('--turn', TURN + 's');
  screens.filter((s) => s.list).forEach((s) => s.scenes.forEach((c, k) => {
    const call = () => { if (s.k !== k) { s.k = k; wake(); } hold = true; };
    c.el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') call(); }); c.el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hold = false; }); c.el.addEventListener('focusin', call);
    c.el.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; const to = c.id ? c : c.el.dataset.story && stories.find((x) => x.id === c.el.dataset.story);
      if (to && !e.target.closest('.from')) { e.preventDefault(); deepen(to); } else call();
    });
  }));
  screens.filter((s) => s.kind === 'story').forEach((s) => $('h2 a, summary', s.el).forEach((a) => a.addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); deepen(s.scenes[0]); })));

  // ---- a frame ----
  const frame = (t) => {
    raf = 0; if (document.hidden) return; const dt = clamp((t - last) / 1000, .001, .1); last = t;
    if (frames > 90 && slow > 30 && sharp.k > .55) { sharp.k *= .8; frames = 0; slow = 16; sharp(); }   // a slow phone gets fewer pixels: now, since this empties the canvas and the frame fills it again
    if (!inked) { all = min(1, all + dt * 1.6); phase += dt * 9; clock += dt; if (!st.f) { st.f = window.FORMS.make('noise', N); G.put(st.f); } }

    // where the page stands: `pos` is the screen under the top edge, and the share of the window that the next one took
    const y = reel.scrollTop; let i = 0; while (i < screens.length - 1 && screens[i + 1].y <= y + .5) i++;
    const share = screens[i + 1] ? clamp((y + H - screens[i + 1].y) / H) : 0; pos = i + share; const near = min(screens.length - 1, share > .5 ? i + 1 : i), gap = abs(pos - near);
    const leaving = screens[i].tx, dim = (1 - smooth(.26, .5, share)).toFixed(2); if (leaving !== frame.leaving && frame.leaving) frame.leaving.style.opacity = ''; frame.leaving = leaving; if (leaving.style.opacity !== dim) leaving.style.opacity = dim;   // words fade before they reach the bar
    if (near !== active || first) { if (!focus) arrive(near); }
    const s = screens[active], c = focus || s.scenes[min(s.k, s.scenes.length - 1)]; st.came += dt; type(s, st.came); if (st.came > .8 && s.seen !== frame.visit) { s.seen = frame.visit; reached(s); }

    // whose turn it is on the canvas
    if (inked && c !== st.c) {
      const far = !st.c || st.c.on !== c.on;
      if (first || !st.c) { bring(c, FULL, first ? 2.4 : 1.35); first = false; }
      else if (far && !focus) bring(c, FULL, 1.35); else { st.leave += dt / .2; if (st.leave >= 1 || calm) bring(c, far ? .16 : ROW, .8); }
    }
    if (!st.c) { G.draw(draw0(s)); return wake(); }
    const f = st.f, still = gap < .04 && c === st.c; if (still) { st.heat += dt / st.cool; st.age += dt; } all = min(1, all + dt * 2);
    const cold = st.sig0 * pow(1 - clamp(st.heat), 2.4), sig = calm ? 0 : max(cold, focus ? 0 : FULL * smooth(0, .42, gap), ROW * smooth(0, 1, st.leave));

    // the story: step by step the light spreads and the sentence changes, and then the picture
    const n = st.c.steps.length, told = !st.c.on.list || focus, at = playing ? [.4, 1.2, 2] : [.9, 2.5, 4.1];
    if (told) while (st.step < n - 1 && st.age >= at[st.step + 1] && !calm) tell(st.step + 1);
    st.litAt += dt; st.lit = mix(st.lit0, st.lit1, smooth(0, told ? .95 : .8, st.litAt)); if (told && st.litAt < 1.2) count();
    const ripe = st.wish ? st.wish === 'picture' : !st.held && (calm || st.age > (n ? at[n - 1] : .4) + (playing ? .7 : 1.9)); st.want = st.c.pic && told && ripe && c === st.c ? 1 : 0;
    if (st.want && !st.open) st.c.pic.classList.add('up');
    st.open = calm ? st.want : clamp(st.open + (st.want ? dt / (playing ? 1 : 1.35) : -dt / .5)); if (!focus) st.open = min(st.open, 1 - smooth(.02, .32, gap)); if (!st.open && !st.want && st.c.pic) st.c.pic.classList.remove('up');
    if (st.c.swap) { st.c.swap.classList.toggle('on', !!st.c.pic && st.age > .3); st.c.swap.classList.toggle('photo', !st.want); }
    if (focus) { sheetSwap.classList.toggle('on', !!st.c.pic && (st.open > .5 || st.wish === 'form')); sheetSwap.classList.toggle('photo', !st.want); sheetCap.classList.toggle('bare', st.open > .25); }
    st.c.on.el.classList.toggle('open', !focus && st.open > .5);

    // where things stand: at once when the page moves, gliding when a sheet opens
    const to = place(st.c, f); if (!st.geo || calm) st.geo = to; else { const e = 1 - exp(-dt / .1); st.geo = st.geo.map((v, k) => (abs(to[k] - v) < .3 ? to[k] : mix(v, to[k], e))); }
    const [gx, gy, gs, dx, dy, dr, f0, f1, t0, t1, bx, by, bw, bh] = st.geo, off = focus ? 0 : screens[active].y - y;
    const o1 = smooth(0, .8, st.open), o2 = smooth(.3, 1, st.open), x = mix(gx, dx, o2), yy = mix(gy, dy, o2) + off, sc = mix(gs, dr * .84 * min(1, f.zoom), o2);
    if (st.c.pic) { const p = st.c.pic.style; p.left = bx + 'px'; p.width = bw + 'px'; p.top = by + 'px'; p.height = bh + 'px'; p.transform = off ? `translateY(${off}px)` : ''; }

    // the grounds: two posters meet in a halftone edge, and a wipe changes the ground under a sheet
    const edge = phone ? 72 : 110, cell = phone ? 8 : 10; let up = screens[i].paint, down = (screens[i + 1] || screens[i]).paint, cut = screens[i + 1] ? screens[i + 1].y - y : H * 2; if (cut >= H) cut = H + edge / 2 - 9;
    const ground = focus ? st.c.paint : null; if (wipe.goal !== ground) { wipe.from = wipe.w < 1 ? wipe.to : wipe.goal || up; wipe.to = ground || screens[active].paint; wipe.goal = ground; wipe.w = calm ? 1 : 0; }
    if (wipe.w < 1 || focus) { wipe.w = min(1, wipe.w + dt / .5); up = wipe.from; down = wipe.to; cut = mix(H + edge, -edge, smooth(0, 1, wipe.w)); }
    const face = cut > TOP * .55 ? up : down; if (face !== frame.face) { frame.face = face; bar.style.setProperty('--ink', face.fg); theme.content = face.bg; }
    const name = screens[cut > TOP * .55 || focus ? i : min(i + 1, screens.length - 1)].name; if (nowName.textContent !== name) nowName.textContent = name;

    if (!calm) { clock += dt; phase += dt * (2 + 7 * clamp(sig * 14) + (4 - st.c.sure) * .9); } ptr[2] *= exp(-dt / .5);
    const jit = JIT[st.c.sure] * (f.fine || 1) * (st.c.sure < 3 ? 1 + .35 * sin(clock * .9) : 1) * (calm ? .7 : 1);
    G.draw({ t: clock, phase, sig, jit, lit: focus ? st.lit : st.lit * (1 - smooth(.2, .47, gap)), mode: f.mode, x, y: yy, scale: sc, yaw: f.yaw[0] + f.yaw[1] * sin(clock * .42) * (calm ? 0 : 1) + tilt[0] * .12, pitch: f.pitch + tilt[1] * .08, all: all * (o2 > .98 && dr < 1 ? 0 : 1),
      grain: f.dot ? f.dot * sc * .86 : max(.62, sc * .0098), cut, edge, cell, up: up.gl, down: down.gl, hole: [gx, gy + off, st.open ? o1 * (hypot(max(gx - bx, bx + bw - gx), max(gy - by, by + bh - gy)) + (phone ? 120 : 220)) : 0, phone ? 120 : 220], fade: [f0 + (phone ? off : 0), f1 + (phone ? off : 0), phone ? 0 : 1, 0], top: [t0 + (focus ? 0 : off), t1 + (focus ? 0 : off)], keep: focus ? [...(phone ? [W * .45, W * .49, 1] : [H * .93 - sheetCap.offsetHeight - 80, H * .93 - sheetCap.offsetHeight - 10, 0]), (1 - o1) * (1 - clamp(sig * 14)) * smooth(.4, 1, wipe.w)] : [f1 - 16 + (phone ? off : 0), f1 + 6 + (phone ? off : 0), phone ? 0 : 1, st.c.on.kind === 'cover' ? 0 : (1 - o2) * (1 - clamp(sig * 14))], mini: [dx, dy + off, dr * smooth(.55, 1, st.open), st.open > .55 ? 1 : 0], disc: [dx, dy + off, dr, smooth(.8, 1, st.open)], ptr, pal });

    // the rows take turns, and the minute goes on
    if (s.list && !focus && still && !hold && !calm && !s.el.classList.contains('tries')) { turnAt += dt; if (turnAt > TURN) { s.k = (s.k + 1) % s.scenes.length; turnAt = -9; } }
    if (playing && !focus) { blocks[active].style.setProperty('--p', clamp(st.age / BEAT)); if (still && st.age > BEAT) { const nx = screens.findIndex((q, k) => k > active && q.kind === 'story'); if (nx < 0) stop(); else { st.age = -9; goTo(nx, true); } } }

    // a page at rest needs half the frames, and with reduced motion none
    const rest = still && st.heat >= 1 && (st.open === 0 || st.open === 1) && ptr[2] < 1 && wipe.w >= 1; if (calm && rest && st.geo === to) return;
    slow = rest ? 16 : mix(slow, dt * 1000, .05); frames += 1;
    wake(rest && (skip = !skip));
  };
  const draw0 = (s) => ({ t: clock, phase, sig: FULL, jit: 0, lit: 0, mode: 0, x: W / 2, y: H / 2, scale: W / 2, yaw: 0, pitch: 0, all, grain: 1.8, cut: H * 2, edge: 60, cell: 8, up: s.paint.gl, down: s.paint.gl, hole: [0, 0, 0, 1], fade: [0, 1, 0, 0], top: [0, 1], keep: [0, 1, 0, 0], mini: [0, 0, 0, 0], disc: [0, 0, 1, 0], ptr: [0, 0, 0], pal });
  const pal = (() => { const e = make('i'); document.body.append(e); const p = TOPICS.flatMap((t) => { e.className = t; return paint(e).gl[0]; }); e.remove(); return p; })();
  var wake = (later) => { if (raf) return; raf = later ? requestAnimationFrame(() => { raf = requestAnimationFrame(frame); }) : requestAnimationFrame(frame); };

  addEventListener('resize', size); document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); wake(); } }); reel.addEventListener('scroll', () => wake(), { passive: true });
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || calm) return; ptr = [e.clientX, e.clientY, min(110, ptr[2] + 24)]; tilt = [e.clientX / W * 2 - 1, e.clientY / H * 2 - 1]; wake(); }, { passive: true });

  size(); last = performance.now(); wake();
  const abc = '900 60px "Noto Sans Hebrew"', letters = document.fonts ? Promise.all([document.fonts.load(abc, 'אבג'), document.fonts.load(abc, 'A19')]).catch(() => {}) : Promise.resolve();
  Promise.race([letters, new Promise((r) => { setTimeout(r, 3000); })]).then(() => {
    inked = true; size(); const c = stories.find((x) => '#' + x.id === location.hash), minute = location.hash === '#play';
    if (c || minute) { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* as above */ } }
    if (c) { goTo(screens.indexOf(c.on)); c.on.k = c.on.scenes.indexOf(c); if (c.on.list) deepen(c); } else if (minute && !calm) start(); else Me.ready.then(() => { if (active === 0 && reel.scrollTop < 5 && !one('dialog[open]')) resume(); });
    wake();
  });
})();
