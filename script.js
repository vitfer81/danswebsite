/* =========================================================
   Dan's Website — interactions and demos (vanilla JS)
   ========================================================= */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { return null; }
  }

  /* ---------- Toast ---------- */
  var toastEl = document.getElementById('toast');
  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }

  /* ---------- Theme toggle ---------- */
  var themeToggle = document.getElementById('themeToggle');
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    var next = theme === 'dark' ? 'light' : 'dark';
    themeToggle.setAttribute('aria-label', 'Switch to ' + next + ' mode');
    themeToggle.title = 'Switch to ' + next + ' mode';
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#0b0b14' : '#fbfbfe');
  }
  applyTheme(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  themeToggle.addEventListener('click', function () {
    var theme = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
    store('theme', theme);
  });

  /* ---------- Footer year ---------- */
  document.getElementById('year').textContent = new Date().getFullYear();

  /* ---------- Hero: typing terminal ---------- */
  var requests = [
    ['Build me a website that shows what you can do.', '✓ Planned 6 sections · wrote HTML, CSS and JavaScript'],
    ['Add a color palette generator I can play with.', '✓ Demo added · tested in a real browser'],
    ['Make a quick game that tests reaction time.', '✓ Game added · best score saved between visits'],
    ['Add a loan calculator with a chart.', '✓ Calculator added · chart updates as you type'],
    ['Publish it to danswebsite.com.', '✓ Pull request merged · live on the web'],
    ['Add a game: a shark dodging hooks and coral.', '✓ Shark Dash added · scored by distance']
  ];
  var typedEl = document.getElementById('typed');
  var statusEl = document.getElementById('typedStatus');

  if (reduceMotion) {
    typedEl.textContent = requests[0][0];
    statusEl.textContent = requests[0][1];
    statusEl.classList.add('show');
  } else {
    var r = 0;
    var typeRequest = function () {
      var text = requests[r][0];
      var i = 0;
      statusEl.classList.remove('show');
      typedEl.textContent = '';
      var tick = setInterval(function () {
        typedEl.textContent = text.slice(0, ++i);
        if (i >= text.length) {
          clearInterval(tick);
          setTimeout(function () {
            statusEl.textContent = requests[r][1];
            statusEl.classList.add('show');
            setTimeout(function () {
              r = (r + 1) % requests.length;
              typeRequest();
            }, 2400);
          }, 500);
        }
      }, 38);
    };
    typeRequest();
  }

  /* ---------- Demo 1: palette generator ---------- */
  var paletteEl = document.getElementById('palette');
  var modeEl = document.getElementById('paletteMode');
  var paletteBtn = document.getElementById('paletteBtn');
  var swatches = []; // { h, s, l, locked }
  var LOCK_OPEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';
  var LOCK_SHUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

  function rand(min, max) { return min + Math.random() * (max - min); }
  function wrap(h) { return ((h % 360) + 360) % 360; }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    var k = function (n) { return (n + h / 30) % 12; };
    var a = s * Math.min(l, 1 - l);
    var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
    return '#' + [f(0), f(8), f(4)].map(function (x) {
      return Math.round(x * 255).toString(16).padStart(2, '0');
    }).join('').toUpperCase();
  }

  function isLight(hex) {
    var n = parseInt(hex.slice(1), 16);
    var rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2] > 0.36;
  }

  function generatePalette() {
    var base = rand(0, 360);
    var mode = modeEl.value;
    var hues;
    if (mode === 'complementary') hues = [base, base + 15, base + 180, base + 195, base + 165];
    else if (mode === 'triadic') hues = [base, base + 120, base + 240, base + 20, base + 140];
    else if (mode === 'mono') hues = [base, base, base, base, base];
    else hues = [base - 40, base - 20, base, base + 20, base + 40];

    var lights = mode === 'mono' ? [18, 34, 50, 68, 86] : [30, 45, 58, 70, 84];

    for (var i = 0; i < 5; i++) {
      if (swatches[i] && swatches[i].locked) continue;
      swatches[i] = {
        h: wrap(hues[i] + rand(-6, 6)),
        s: mode === 'mono' ? rand(45, 70) : rand(55, 85),
        l: lights[i] + rand(-4, 4),
        locked: false
      };
    }
    renderPalette();
  }

  function renderPalette() {
    paletteEl.innerHTML = '';
    swatches.forEach(function (sw, i) {
      var hex = hslToHex(sw.h, sw.s, sw.l);
      var li = document.createElement('li');
      li.className = 'swatch';
      li.style.backgroundColor = hex;
      li.style.color = isLight(hex) ? '#15142b' : '#ffffff';

      var copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'swatch-copy';
      copy.setAttribute('aria-label', 'Copy color ' + hex);
      copy.addEventListener('click', function () { copyText(hex); });

      var info = document.createElement('div');
      info.className = 'swatch-info';
      var code = document.createElement('span');
      code.textContent = hex;

      var lock = document.createElement('button');
      lock.type = 'button';
      lock.className = 'swatch-lock';
      lock.setAttribute('aria-pressed', String(sw.locked));
      lock.setAttribute('aria-label', (sw.locked ? 'Unlock ' : 'Lock ') + 'color ' + (i + 1));
      lock.innerHTML = sw.locked ? LOCK_SHUT : LOCK_OPEN;
      lock.addEventListener('click', function () {
        sw.locked = !sw.locked;
        renderPalette();
        paletteEl.querySelectorAll('.swatch-lock')[i].focus();
      });

      info.appendChild(code);
      info.appendChild(lock);
      li.appendChild(copy);
      li.appendChild(info);
      paletteEl.appendChild(li);
    });
  }

  function copyText(text) {
    var done = function () { toast('Copied ' + text); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { toast(text); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast(text); }
      document.body.removeChild(ta);
    }
  }

  paletteBtn.addEventListener('click', generatePalette);
  modeEl.addEventListener('change', generatePalette);
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'Space' && e.key !== ' ') return;
    var t = e.target;
    if (t.closest && t.closest('input, textarea, select, button, a, [contenteditable], .game')) return;
    var rect = document.getElementById('demos').getBoundingClientRect();
    if (rect.top > window.innerHeight || rect.bottom < 0) return; // only when demos are on screen
    e.preventDefault();
    generatePalette();
  });
  generatePalette();

  /* ---------- Demo 2: reaction-time test ---------- */
  var pad = document.getElementById('reactPad');
  var big = document.getElementById('reactBig');
  var small = document.getElementById('reactSmall');
  var lastEl = document.getElementById('reactLast');
  var bestEl = document.getElementById('reactBest');
  var triesEl = document.getElementById('reactTries');
  var timer = null;
  var goAt = 0;
  var tries = 0;
  var best = parseInt(store('reactionBest'), 10) || 0;
  if (best) bestEl.textContent = best + ' ms';

  function setPad(state, title, sub) {
    pad.dataset.state = state;
    big.textContent = title;
    small.textContent = sub;
  }

  function rating(ms) {
    if (ms < 200) return 'Lightning fast!';
    if (ms < 260) return 'Great reflexes.';
    if (ms < 330) return 'Nice — about average.';
    return 'Warm-up round? Try again.';
  }

  // Mouse/touch respond on pointerdown for accuracy; keyboard (Enter/Space) arrives as a click with detail 0.
  pad.addEventListener('pointerdown', function (e) { if (e.button === 0) handlePad(); });
  pad.addEventListener('click', function (e) { if (e.detail === 0) handlePad(); });

  function handlePad() {
    var state = pad.dataset.state;
    if (state === 'idle' || state === 'result' || state === 'early') {
      setPad('waiting', 'Wait for green…', 'Don’t click yet.');
      timer = setTimeout(function () {
        goAt = performance.now();
        setPad('go', 'Click!', 'Now, now, now!');
      }, rand(1500, 4000));
    } else if (state === 'waiting') {
      clearTimeout(timer);
      setPad('early', 'Too soon!', 'Click to try again.');
    } else if (state === 'go') {
      var ms = Math.round(performance.now() - goAt);
      tries++;
      triesEl.textContent = tries;
      lastEl.textContent = ms + ' ms';
      if (!best || ms < best) {
        best = ms;
        bestEl.textContent = ms + ' ms';
        store('reactionBest', String(ms));
      }
      setPad('result', ms + ' ms', rating(ms) + ' Click to go again.');
    }
  }

  /* ---------- Demo 3: loan calculator ---------- */
  var amountEl = document.getElementById('loanAmount');
  var rateEl = document.getElementById('loanRate');
  var yearsEl = document.getElementById('loanYears');
  var donut = document.getElementById('donutPrincipal');
  var CIRC = 2 * Math.PI * 48;
  var money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  function readNumber(el) {
    var v = parseFloat(el.value);
    var ok = isFinite(v) && v >= parseFloat(el.min) && v <= parseFloat(el.max);
    el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    return ok ? v : null;
  }

  function calcLoan() {
    var P = readNumber(amountEl);
    var rate = readNumber(rateEl);
    var years = readNumber(yearsEl);
    if (P === null || rate === null || years === null) return;

    var n = Math.round(years * 12);
    var i = rate / 100 / 12;
    var monthly = i === 0 ? P / n : P * i / (1 - Math.pow(1 + i, -n));
    var total = monthly * n;
    var interest = total - P;

    document.getElementById('loanMonthly').textContent = money.format(monthly);
    document.getElementById('loanPrincipal').textContent = money.format(P);
    document.getElementById('loanInterest').textContent = money.format(interest);
    document.getElementById('loanTotal').textContent = money.format(total);

    var share = P / total;
    donut.style.strokeDasharray = (CIRC * share) + ' ' + CIRC;
  }

  [amountEl, rateEl, yearsEl].forEach(function (el) { el.addEventListener('input', calcLoan); });
  document.getElementById('loanForm').addEventListener('submit', function (e) { e.preventDefault(); });
  calcLoan();

  /* ---------- Reveal on scroll ---------- */
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var els = document.querySelectorAll('.step, .demo, .timeline li, .card, .shot');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1 });
    els.forEach(function (el, idx) {
      el.classList.add('reveal');
      el.style.transitionDelay = (idx % 3) * 80 + 'ms';
      io.observe(el);
    });
  }

  /* ---------- Hero video (AI-generated) ---------- */
  (function () {
    var video = document.getElementById('heroVideo');
    if (!video) return;
    var conn = navigator.connection || {};
    if (reduceMotion || conn.saveData) return;   // keep the still image
    var tall = window.matchMedia('(max-aspect-ratio: 1/1)');
    var current = '';
    function pick() {
      var src = tall.matches ? 'media/hero-tall.mp4' : 'media/hero-wide.mp4';
      if (src === current) return;
      current = src;
      video.classList.remove('playing');
      video.src = src;
      var p = video.play();
      if (p && p.catch) p.catch(function () { /* autoplay blocked: the still stays */ });
    }
    video.addEventListener('playing', function () { video.classList.add('playing'); });
    if (tall.addEventListener) tall.addEventListener('change', pick);
    pick();
    // Pause when scrolled away to save battery
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
        else video.pause();
      }).observe(video);
    }
  })();
})();
