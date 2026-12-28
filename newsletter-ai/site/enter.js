// The door for Google (page: /enter/). Google opens its window only for addresses it knows, and it knows the newsletter's
// older one, weekly-ai-newsletter-cto-mata.vercel.app, which shows this page. The reader comes here with a word from the
// site in the address (#<24 letters>), signs in, and goes back with a pass that works once and only together with that
// word (me.js, `back`). Once the site's own address is on Google's list nobody passes here any more.
(() => {
  const { google } = window.Me, b = document.querySelector('button.play'), note = document.querySelector('.note'), word = (/^#([0-9a-f]{24})$/.exec(location.hash) || [])[1];
  if (!word) { b.hidden = true; note.textContent = 'הכניסה מתחילה בעמוד הראשי, באזור האישי.'; return; }
  google.load().catch(() => { note.textContent = 'אין כרגע חיבור ל־Google. אפשר לרענן את הדף.'; });
  b.addEventListener('click', async () => {
    if (b.classList.contains('busy')) return; b.classList.add('busy'); note.textContent = '';
    try { const pass = await google.once(await (await google.load()).open()); location.replace(`${google.HOME}/#enter=${pass}.${word}`); }
    catch (e) { b.classList.remove('busy'); note.textContent = /popup|cancelled/.test(e.code || '') ? 'החלון של Google נסגר לפני הסוף. אפשר לנסות שוב.' : 'הכניסה לא הצליחה. אפשר לנסות שוב.'; console.warn(e.message); }
  });
})();
