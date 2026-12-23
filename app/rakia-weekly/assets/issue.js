// The newsletter page's behaviour (pages built by scripts/build-newsletter.mjs): the star's flight along the horizon,
// the countdown to the next launch with times from Launch Library, and calendar lines that go once their day passed.
(function () {
  var $ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  // The star comes in from the right along the orbit, once, and stops where the logo's does. Same ellipse as the page's.
  var star = document.querySelector('.star'), orbit = document.querySelector('.orbit');
  if (star && orbit && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var from = 1.04, to = 0.17, t0 = null;
    var place = function (x) {
      star.style.left = x * 100 + '%';
      star.style.top = 100 * (1 - Math.sqrt(1 - Math.pow((x - 0.5) / 0.85, 2))) + '%';
      orbit.style.clipPath = 'inset(-20% -5% -20% ' + x * 100 + '%)';
    };
    place(from);
    requestAnimationFrame(function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / 1900);
      place(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step); else { star.style.left = star.style.top = orbit.style.clipPath = ''; }
    });
  }

  // Launches: the nearest one gets the countdown, the ones that left go away.
  var grid = document.getElementById('ln-grid');
  if (grid) {
    var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
    var when = function (net) {
      var p = {}; parts.formatToParts(new Date(net)).forEach(function (x) { p[x.type] = x.value; });
      return [+p.day + '.' + +p.month, p.hour + ':' + p.minute];
    };
    var net = function (el) { return new Date(el.getAttribute('data-net')).getTime(); };
    var unit = function (n, one, many) {
      var u = document.createElement('span'); u.className = 'u';
      var b = document.createElement('b'); b.textContent = n; u.appendChild(b); u.appendChild(document.createTextNode(' ' + (n === 1 ? one : many))); return u;
    };
    var paint = function () {
      var now = Date.now(), next = null;
      $('.ln', grid).sort(function (a, b) { return net(a) - net(b); }).forEach(function (el) {
        var past = net(el) <= now || /Success|Failure|Partial|In Flight/.test(el.getAttribute('data-status')), w = when(net(el));
        el.classList.toggle('past', past);
        if (!past && !next) next = el;
        el.classList.toggle('next', el === next);
        el.querySelector('.ln-day').textContent = el === next ? w[0] + ' בשעה ' + w[1] : w[0];
        el.querySelector('.ln-hour').textContent = w[1];
        var left = el.querySelector('.ln-left'); left.textContent = '';
        if (el === next) {
          var m = Math.max(1, Math.ceil((net(el) - now) / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
          if (d) left.appendChild(unit(d, 'יום', 'ימים'));
          if (h) left.appendChild(unit(h, 'שעה', 'שעות'));
          if (!d) left.appendChild(unit(m % 60, 'דקה', 'דקות'));
        } else if (!past && !/^Go$/.test(el.getAttribute('data-status'))) left.textContent = 'מועד לא סופי';
        grid.appendChild(el);
      });
    };
    paint(); setInterval(paint, 30000);

    var ROCKETS = { 'Falcon 9 Block 5': 'פאלקון 9', 'Falcon 9': 'פאלקון 9', 'Falcon Heavy': 'פאלקון הבי', 'Starship V3': 'סטארשיפ', Starship: 'סטארשיפ', 'Ariane 62 Block 2': 'אריאן 6', 'Ariane 64 Block 2': 'אריאן 6', 'Ariane 62': 'אריאן 6', 'Ariane 64': 'אריאן 6', 'New Glenn': 'ניו גלן', 'Atlas V 551': 'אטלס V', 'Atlas V N22': 'אטלס V' };
    var TYPES = { Communications: 'לווייני תקשורת', 'Earth Science': 'תצפית על כדור הארץ', 'Government/Top Secret': 'מטען ממשלתי מסווג', 'Human Exploration': 'טיסה מאוישת', 'Dedicated Rideshare': 'שיגור משותף', 'Test Flight': 'טיסת ניסוי', Navigation: 'ניווט', Resupply: 'אספקה לתחנת החלל', 'Planetary Science': 'חקר כוכבי לכת', Astrophysics: 'אסטרופיזיקה', Technology: 'ניסוי טכנולוגיה' };
    if (window.fetch && /^http/.test(location.protocol)) fetch('https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=14&mode=normal&hide_recent_previous=true')
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.results) return;
        var want = $('.ln', grid).length, known = {};
        $('.ln', grid).forEach(function (el) { known[el.getAttribute('data-id')] = el; });
        j.results.forEach(function (l) {
          var el = known[l.id];
          if (el) { el.setAttribute('data-net', l.net); el.setAttribute('data-status', (l.status && l.status.abbrev) || 'TBD'); }
        });
        paint();
        // launches that left make room for the next ones on the live schedule
        var live = $('.ln:not(.past)', grid).length, model = document.querySelector('.ln');
        j.results.forEach(function (l) {
          if (!model || live >= want || known[l.id] || new Date(l.net) < Date.now() || /Unknown Payload/i.test(l.name)) return;
          var el = model.cloneNode(true), rocket = l.rocket && l.rocket.configuration && l.rocket.configuration.name, type = l.mission && l.mission.type;
          el.href = 'https://www.spacelaunchschedule.com/launch/' + encodeURIComponent(l.slug) + '/';
          el.setAttribute('data-id', l.id); el.setAttribute('data-net', l.net); el.setAttribute('data-status', (l.status && l.status.abbrev) || 'TBD');
          el.querySelector('b').textContent = (l.mission && l.mission.name) || l.name;
          el.querySelector('i').textContent = [ROCKETS[rocket] || rocket, TYPES[type] || ''].filter(Boolean).join(' · ');
          grid.appendChild(el); live++;
        });
        paint();
      }).catch(function () {});
  }

  // Calendar: a day that passed leaves, and the last two days before a deadline say so.
  var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
  $('.dates [data-end]').forEach(function (el) {
    var days = Math.round((Date.parse(el.getAttribute('data-end')) - Date.parse(today)) / 864e5), dl = el.querySelector('.deadline');
    el.classList.toggle('gone', days < 0);
    if (dl && (days === 0 || days === 1)) { el.classList.add('soon'); dl.textContent = days ? 'נסגר מחר' : 'נסגר היום'; }
  });

  // Share: the phone's own sheet when there is one, WhatsApp otherwise.
  $('.share').forEach(function (a) {
    if (navigator.share) a.addEventListener('click', function (e) {
      e.preventDefault(); navigator.share({ title: 'השבוע בחלל', text: a.getAttribute('data-text'), url: a.getAttribute('data-url') }).catch(function () {});
    });
  });
})();
