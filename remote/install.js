// "Install the remote as an app" pill (phones only, never inside the installed app).
// Android/Chrome: the browser's own install dialog (beforeinstallprompt). iPhone/iPad Safari: a short how-to, since
// Safari has no install button a page can press. Closing it with × hides it on this device for good.
(() => {
  const KEY = 'sw-install-dismissed';
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const touch = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const iosSafari = ios && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
  const dismissed = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  if (standalone() || !touch() || dismissed()) return;

  let deferred = null, pill = null, sheet = null;
  const css = document.createElement('style');
  css.textContent = `
.swi-pill{position:fixed;z-index:9999;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:10px;
  background:linear-gradient(135deg,#123a7a,#0a1f45);color:#e6f1ff;border:1px solid rgba(159,220,255,.45);border-radius:40px;padding:8px 8px 8px 14px;
  box-shadow:0 8px 30px rgba(0,0,0,.55),0 0 18px rgba(60,130,255,.25);font:600 15px Heebo,sans-serif;direction:rtl;max-width:calc(100vw - 24px)}
.swi-pill span{white-space:nowrap}
.swi-pill img{width:34px;height:34px;border-radius:9px}
.swi-pill button{font:inherit;border:0;cursor:pointer}
.swi-go{background:#d4f25c;color:#0a1428;border-radius:30px;padding:7px 14px;font-weight:700!important}
.swi-x{background:transparent;color:#9fb3d4;font-size:20px!important;padding:0 6px;line-height:1}
.swi-back{position:fixed;inset:0;z-index:10000;background:rgba(2,6,16,.7);display:flex;align-items:flex-end;justify-content:center}
.swi-sheet{background:#0a1428;color:#e6f1ff;border:1px solid rgba(159,220,255,.3);border-radius:22px 22px 0 0;padding:22px 22px calc(26px + env(safe-area-inset-bottom));
  width:100%;max-width:520px;font:16px/1.55 Heebo,sans-serif;direction:rtl;box-sizing:border-box}
.swi-sheet h3{margin:0 0 4px;font-size:20px;display:flex;align-items:center;gap:10px}
.swi-sheet h3 img{width:44px;height:44px;border-radius:11px}
.swi-sheet ol{margin:12px 0 16px;padding-inline-start:22px}.swi-sheet li{margin:6px 0}
.swi-sheet b{color:#d4f25c}
.swi-ok{width:100%;background:#9fdcff;color:#0a1428;border:0;border-radius:12px;padding:11px;font:700 16px Heebo,sans-serif;cursor:pointer}
.swi-share{display:inline-block;vertical-align:-3px;width:18px;height:18px}`;
  document.head.appendChild(css);
  const icon = '/space-wall/assets/remote-app/apple-touch-icon.png';
  const share = '<svg class="swi-share" viewBox="0 0 24 24" fill="none" stroke="#9fdcff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';

  const hide = (forever) => { if (pill) pill.remove(); pill = null; if (forever) { try { localStorage.setItem(KEY, '1'); } catch (e) {} } };
  const closeSheet = () => { if (sheet) sheet.remove(); sheet = null; };
  const howTo = () => {
    closeSheet();
    sheet = document.createElement('div'); sheet.className = 'swi-back';
    sheet.innerHTML = `<div class="swi-sheet" role="dialog"><h3><img src="${icon}" alt="">התקנת השלט באייפון</h3>
      <ol><li>לוחצים על כפתור השיתוף ${share} בספארי. בגרסאות החדשות הוא מוסתר: לוחצים קודם על <b>⋯</b> ואז על "שיתוף".</li>
      <li>גוללים ובוחרים <b>"הוספה למסך הבית"</b>.</li>
      <li>לוחצים <b>"הוסף"</b>. האייקון של השלט יופיע במסך הבית.</li></ol>
      <div style="color:#9fb3d4;font-size:14px;margin:-6px 0 14px">בפתיחה הראשונה מהאייקון כותבים שוב את השם, וזהו.</div>
      <button class="swi-ok">הבנתי</button></div>`;
    sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.classList.contains('swi-ok')) closeSheet(); });
    document.body.appendChild(sheet);
  };
  const show = (label, onGo) => {
    if (pill || dismissed() || standalone()) return;
    pill = document.createElement('div'); pill.className = 'swi-pill';
    pill.innerHTML = `<img src="${icon}" alt=""><span>שלט החלל כאפליקציה</span><button class="swi-go">${label}</button><button class="swi-x" aria-label="סגירה">×</button>`;
    pill.querySelector('.swi-go').onclick = onGo;
    pill.querySelector('.swi-x').onclick = () => hide(true);
    document.body.appendChild(pill);
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e;
    setTimeout(() => show('התקנה', async () => {
      if (!deferred) return; deferred.prompt();
      try { const r = await deferred.userChoice; if (r && r.outcome === 'accepted') hide(true); } catch (err) {}
      deferred = null;
    }), 2500);
  });
  window.addEventListener('appinstalled', () => hide(true));
  if (iosSafari) setTimeout(() => show('איך מתקינים', howTo), 2500);
})();
