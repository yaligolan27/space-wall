// The newsletter page's behaviour (issues built by scripts/build-newsletter.mjs): reveal on scroll, launch countdowns
// refreshed from Launch Library, folding long texts, the opportunities toggle, sharing and the category filter.
(function(){
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = 'IntersectionObserver' in window;
  if(!hasIO){ document.querySelectorAll('.rv').forEach(function(el){ el.classList.add('in'); }); }
  var io = hasIO && new IntersectionObserver(function(es){
    es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } });
  }, {threshold:.08});
  if(io) document.querySelectorAll('.rv').forEach(function(el){ io.observe(el); });

  // stat count-up
  function countUp(el){
    var raw = el.getAttribute('data-n'); var target = parseFloat(raw.replace(/,/g,''));
    if(reduce || isNaN(target)){ return; }
    var t0 = null, dur = 1200;
    function fmt(v){ return raw.indexOf(',')>-1 ? Math.round(v).toLocaleString('en-US') : String(Math.round(v)); }
    function step(ts){ if(!t0) t0=ts; var p=Math.min(1,(ts-t0)/dur); p=1-Math.pow(1-p,3);
      el.firstChild.nodeValue = fmt(target*p); if(p<1) requestAnimationFrame(step); }
    requestAnimationFrame(step);
  }
  var so = hasIO && new IntersectionObserver(function(es){
    es.forEach(function(e){ if(e.isIntersecting){ countUp(e.target); so.unobserve(e.target); } });
  }, {threshold:.5});
  if(so) document.querySelectorAll('.stat b[data-n]').forEach(function(el){ so.observe(el); });

  // long texts on the small cards: folded, with a button
  document.querySelectorAll('.news-grid .card').forEach(function(card){
    var more = card.querySelectorAll('.more-p'); if (!more.length) return;
    more.forEach(function(p){ p.classList.add('fold'); });
    var b = document.createElement('button'); b.type = 'button'; b.className = 'more-btn'; b.textContent = 'להרחבה +';
    b.addEventListener('click', function(){
      var open = more[0].classList.toggle('fold') === false;
      more.forEach(function(p){ p.classList.toggle('fold', !open); });
      b.textContent = open ? 'לסגור −' : 'להרחבה +';
    });
    more[0].parentNode.insertBefore(b, more[0]);
  });

  // launch countdown: ticks locally, and refreshes dates and statuses from Launch Library (The Space Devs)
  var lnSec = document.getElementById('launches');
  if (lnSec) {
    var fmtIL = new Intl.DateTimeFormat('he-IL', {timeZone:'Asia/Jerusalem', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false});
    var STH = {Go:'אושר לשיגור', TBC:'ממתין לאישור', TBD:'מועד לא סופי', Hold:'מושהה', Success:'שוגר בהצלחה', Failure:'השיגור נכשל', Partial:'הצלחה חלקית', 'In Flight':'בטיסה', Auto:'עדכון אוטומטי'};
    var HEB = {'Falcon 9 Block 5':'פאלקון 9','Falcon 9':'פאלקון 9','Falcon Heavy':'פאלקון הבי','Starship':'סטארשיפ','Starship V3':'סטארשיפ','Electron':'אלקטרון','Neutron':'ניוטרון','Ariane 64 Block 2':'אריאן 6','Ariane 62 Block 2':'אריאן 6','Ariane 64':'אריאן 6','Ariane 62':'אריאן 6','Vega-C':'וגה-C','Vulcan VC2S':'וולקן','Vulcan VC4S':'וולקן','Vulcan VC6L':'וולקן','New Glenn':'ניו גלן','Atlas V 551':'אטלס 5','Soyuz 2.1b':'סויוז 2.1b','Soyuz 2.1a':'סויוז 2.1a','H3-22':'H3','PSLV-XL':'PSLV','GSLV Mk III':'LVM3','LVM-3':'LVM3','KSLV-2 Nuri':'נורי','SpaceX':'SpaceX','Rocket Lab':'רוקט לאב','Arianespace':'אריאנספייס','United Launch Alliance':'ULA','Blue Origin':'בלו אוריג׳ין','Russian Federal Space Agency (ROSCOSMOS)':'רוסקוסמוס','Indian Space Research Organization':'ISRO','Japan Aerospace Exploration Agency':'JAXA','China Aerospace Science and Technology Corporation':'CASC','National Aeronautics and Space Administration':'נאס״א'};
    var TYPE = {Communications:'לווייני תקשורת','Earth Science':'תצפית על כדור הארץ','Government/Top Secret':'מטען ממשלתי מסווג','Human Exploration':'טיסה מאוישת','Dedicated Rideshare':'שיגור שיתוף','Test Flight':'טיסת ניסוי',Navigation:'ניווט',Resupply:'אספקה לתחנת חלל','Planetary Science':'חקר כוכבי לכת',Astrophysics:'אסטרופיזיקה','Technology':'הדגמת טכנולוגיה'};
    function heb(s){ return HEB[s] || s || ''; }
    function pad2(n){ return (n<10?'0':'')+n; }
    function whenIL(d){ return fmtIL.format(d).replace(',', ' ·') + ' שעון ישראל'; }
    function paint(el){
      var net = new Date(el.getAttribute('data-net')), st = el.getAttribute('data-status') || 'TBD';
      var when = el.querySelector('.ln-when'); if (when) when.textContent = whenIL(net);
      var sb = el.querySelector('.ln-st'); if (sb && st !== 'Auto') { sb.textContent = STH[st] || st; sb.className = 'ln-st st-' + st.toLowerCase().replace(/[^a-z]+/g,'-'); }
      var diff = net - Date.now(), b = el.querySelectorAll('.cd-u b');
      if (diff <= 0 || /Success|Failure|Partial|In Flight/.test(st)) {
        el.classList.add('past');
        var lbl = el.querySelector('.ln-past'); if (lbl) lbl.textContent = /Success|Failure|Partial/.test(st) ? STH[st] : 'המועד עבר, לעדכון החי ←';
        return;
      }
      el.classList.remove('past');
      b[0].textContent = pad2(Math.floor(diff/864e5)); b[1].textContent = pad2(Math.floor(diff%864e5/36e5)); b[2].textContent = pad2(Math.floor(diff%36e5/6e4));
    }
    function paintAll(){ lnSec.querySelectorAll('.ln[data-net]').forEach(paint); }
    paintAll(); setInterval(paintAll, 30000);
    if (window.fetch && location.protocol.indexOf('http') === 0) {
      fetch('https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=14&mode=normal&hide_recent_previous=true').then(function(r){ return r.ok ? r.json() : null; }).then(function(j){
        if (!j || !j.results) return;
        var list = j.results.map(function(l){ return {id:l.id, slug:l.slug, name:l.name, mission:l.mission&&l.mission.name, type:l.mission&&l.mission.type, net:l.net, status:l.status&&l.status.abbrev, rocket:l.rocket&&l.rocket.configuration&&l.rocket.configuration.name, provider:l.launch_service_provider&&l.launch_service_provider.name, site:l.pad&&l.pad.location&&l.pad.location.name}; });
        var byId = {}, curated = {};
        list.forEach(function(l){ byId[l.id] = l; });
        lnSec.querySelectorAll('.ln[data-id]').forEach(function(el){
          var id = el.getAttribute('data-id'); if (!id) return; curated[id] = 1; var l = byId[id];
          if (l) { el.setAttribute('data-net', l.net); el.setAttribute('data-status', l.status || 'TBD'); }
        });
        paintAll();
        // a card whose launch already happened makes room for the next launch on the board
        var grid = document.getElementById('ln-grid'), want = Math.max(4, lnSec.querySelectorAll('.ln[data-net]').length), live = 0;
        lnSec.querySelectorAll('.ln[data-net]').forEach(function(el){ if (!el.classList.contains('past')) live++; });
        list.forEach(function(l){
          if (live >= want || curated[l.id] || /Unknown Payload/i.test(l.name) || new Date(l.net) < Date.now()) return;
          var a = document.createElement('a'); a.className = 'ln rv in'; a.href = 'https://www.spacelaunchschedule.com/launch/' + l.slug + '/'; a.target = '_blank'; a.rel = 'noopener';
          a.setAttribute('data-net', l.net); a.setAttribute('data-status', l.status || 'TBD');
          a.innerHTML = '<div class="ln-top"><span class="ln-st"></span><span class="ln-st st-auto">עדכון אוטומטי</span><span class="ln-when"></span></div>'
            + '<div class="ln-cd"><span class="cd-u"><b>--</b><i>ימים</i></span><span class="cd-u"><b>--</b><i>שעות</i></span><span class="cd-u"><b>--</b><i>דקות</i></span></div><div class="ln-past"></div>'
            + '<h3></h3><p class="ln-pay"></p><div class="ln-meta"></div>';
          a.querySelector('h3').textContent = l.mission || l.name;
          a.querySelector('.ln-pay').textContent = (TYPE[l.type] || l.type || '') + (l.provider ? ' · ' + heb(l.provider) : '');
          a.querySelector('.ln-meta').textContent = [heb(l.rocket), heb(l.provider), heb(l.site)].filter(Boolean).join(' · ');
          grid.appendChild(a); paint(a); live++;
        });
        var up = document.getElementById('ln-updated'); if (up) up.textContent = 'המועדים מתעדכנים מלוח השיגורים החי (Launch Library) · עודכן ' + fmtIL.format(new Date()).replace(',', ' ·');
      }).catch(function(){});
    }
  }

  // extra opportunities toggle
  var mb = document.getElementById('opps-more-btn'), ox = document.getElementById('opps-extra');
  if (mb && ox) mb.addEventListener('click', function(){
    var open = ox.classList.toggle('open');
    mb.textContent = open ? mb.getAttribute('data-less') : mb.getAttribute('data-more');
  });
  // floating buttons: appear once scrolling starts, stay for the whole page
  var fabs = document.getElementById('fabs'), tt = document.getElementById('to-top');
  if (fabs) {
    var onScroll = function(){ fabs.classList.toggle('show', scrollY > 250); };
    addEventListener('scroll', onScroll, {passive:true});
    onScroll();
  }
  if (tt) tt.addEventListener('click', function(){ scrollTo({top:0, behavior: reduce ? 'auto' : 'smooth'}); });
  // share: menu toggle, copy link, native share
  var sb = document.getElementById('share-btn'), sm = document.getElementById('share-menu');
  if (sb && sm) {
    sb.addEventListener('click', function(){ sm.classList.toggle('open'); });
    document.addEventListener('click', function(e){
      if (!e.target.closest('.share-wrap')) sm.classList.remove('open');
    });
  }
  document.querySelectorAll('.copy-link').forEach(function(el){
    el.addEventListener('click', function(){
      var u = el.getAttribute('data-url');
      function done(){ var t = el.textContent; el.textContent = 'הקישור הועתק'; setTimeout(function(){ el.textContent = t; }, 1800); }
      function fallback(){ var ta = document.createElement('textarea'); ta.value = u; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch(e){} document.body.removeChild(ta); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(done, fallback);
      else fallback();
    });
  });
  document.querySelectorAll('.native-share').forEach(function(el){
    if (!navigator.share) { el.style.display = 'none'; return; }
    el.addEventListener('click', function(){
      navigator.share({ title: 'השבוע בחלל', text: el.getAttribute('data-text'), url: el.getAttribute('data-url') }).catch(function(){});
    });
  });
  // category filter
  var btns = document.querySelectorAll('.fbtn'), cards = document.querySelectorAll('.news-grid .card');
  btns.forEach(function(b){ b.addEventListener('click', function(){
    btns.forEach(function(x){ x.classList.remove('on'); }); b.classList.add('on');
    var f = b.getAttribute('data-f'), g = document.querySelector('.news-grid');
    if (g) g.classList.toggle('filtered', f !== '*');   // the magazine rhythm is for the whole list only
    cards.forEach(function(c){
      var show = f==='*' || c.getAttribute('data-cat')===f || (f==='il' && c.getAttribute('data-scope')==='il');
      c.classList.toggle('hide', !show);
    });
  }); });
})();
