/* =========================================================
   Shark Dash — an underwater side-scroller (vanilla JS, canvas)
   Tap / click / Space to swim up. Dodge fishing hooks and coral.
   Score = distance travelled in meters.
   ========================================================= */
(function () {
  'use strict';

  var canvas = document.getElementById('sharkGame');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var live = document.getElementById('sharkLive');

  /* ---------- Tunables (logical pixels; the game is 480 units tall) ---------- */
  var H = 480;
  var SAND = 44;                 // sand height at the bottom
  var PLAY_H = H - SAND;         // swimmable height
  var GRAVITY = 1050;            // sink acceleration
  var SWIM = -340;               // upward kick per tap
  var MAX_FALL = 430;
  var START_SPEED = 170;
  var MAX_SPEED = 275;
  var PX_PER_M = 40;             // scroll distance per meter of score
  var SHARK_X = 130;

  var W = 853, scale = 1;
  var state = 'ready';           // ready | playing | paused | over
  var shark, obstacles, distance, speed, untilNext, overAt = 0, newBest = false, shake = 0;
  var time = 0, last = 0, running = false, visible = false;
  var bubbles = [], fish = [], weeds = [], puffs = [];
  var rockOffset = 0, sandOffset = 0, seaOffset = 0;

  // Painted backdrop (AI-generated). The game falls back to drawn water until it loads.
  var sea = new Image(), seaReady = false;
  sea.onload = function () { seaReady = true; if (!running) draw(); };
  sea.src = 'media/shark-sea.webp';
  var CORAL_COLORS = ['#ff7f6b', '#f472b6', '#fb923c', '#c084fc', '#f87171'];

  var best = 0;
  try { best = parseInt(localStorage.getItem('sharkBest'), 10) || 0; } catch (e) { /* storage off */ }

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function meters() { return Math.floor(distance / PX_PER_M); }

  /* ---------- Setup ---------- */
  function buildScenery() {
    bubbles = [];
    for (var i = 0; i < 26; i++) {
      bubbles.push({ x: rand(0, W), y: rand(0, PLAY_H), r: rand(1.5, 4.5), v: rand(18, 45), p: rand(0, 6.28) });
    }
    fish = [];
    for (var j = 0; j < 5; j++) {
      fish.push({ x: rand(0, W), y: rand(40, PLAY_H - 120), s: rand(.6, 1.1), v: rand(10, 30), c: Math.random() < .5 ? '255, 196, 120' : '150, 220, 255' });
    }
    weeds = [];
    for (var k = 0; k < Math.ceil(W / 70) + 2; k++) {
      weeds.push({ x: k * 70 + rand(-20, 20), h: rand(40, 95), p: rand(0, 6.28) });
    }
  }

  function reset() {
    shark = { y: PLAY_H * 0.45, vy: 0, angle: 0, tail: 0 };
    obstacles = [];
    distance = 0;
    speed = START_SPEED;
    untilNext = 260;
    newBest = false;
    puffs = [];
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    // The game world is at least 480 units tall and 420 wide. A tall phone screen gets more
    // water above and below rather than a squashed, narrow game.
    var unit = Math.min(rect.height / 480, rect.width / 420);
    var oldW = W, oldH = H;
    H = rect.height / unit;
    W = rect.width / unit;
    PLAY_H = H - SAND;
    scale = canvas.height / H;
    if (shark && shark.y > PLAY_H - 12) shark.y = PLAY_H - 12;
    if (!weeds.length || Math.abs(oldW - W) > 40 || Math.abs(oldH - H) > 40) buildScenery();
    draw();
  }

  /* ---------- Obstacles ---------- */
  function spawnColumn() {
    var m = distance / PX_PER_M;
    var gap = Math.max(132, 172 - m * 0.12);
    var col = { x: W + 40, hookY: null, coralTop: null, color: CORAL_COLORS[(Math.random() * CORAL_COLORS.length) | 0], seed: Math.random() };
    var r = Math.random();
    if (m < 8 || r < 0.64) {
      var center = rand(70 + gap / 2, PLAY_H - 50 - gap / 2);
      col.hookY = center - gap / 2;
      col.coralTop = center + gap / 2;
    } else if (r < 0.82) {
      col.hookY = rand(PLAY_H * 0.5, PLAY_H * 0.66);       // long line: swim underneath
    } else {
      col.coralTop = rand(PLAY_H * 0.34, PLAY_H * 0.5);     // tall coral: swim over
    }
    obstacles.push(col);
  }

  // Hitboxes are a little smaller than the drawings, so near misses feel fair.
  function hitShapes(col) {
    var shapes = [];
    if (col.hookY !== null) {
      shapes.push({ t: 'rect', x: col.x - 3, y: 0, w: 6, h: col.hookY - 30 });
      shapes.push({ t: 'circle', x: col.x + 7, y: col.hookY - 10, r: 11 });
    }
    if (col.coralTop !== null) {
      shapes.push({ t: 'rect', x: col.x - 14, y: col.coralTop + 4, w: 28, h: PLAY_H - col.coralTop });
    }
    return shapes;
  }

  function sharkCircles() {
    var pts = [{ x: 18, y: 1, r: 9 }, { x: 2, y: 0, r: 11 }, { x: -15, y: 1, r: 7 }];
    var c = Math.cos(shark.angle), s = Math.sin(shark.angle);
    return pts.map(function (p) {
      return { x: SHARK_X + p.x * c - p.y * s, y: shark.y + p.x * s + p.y * c, r: p.r };
    });
  }

  function collides() {
    var circles = sharkCircles();
    for (var i = 0; i < obstacles.length; i++) {
      var col = obstacles[i];
      if (col.x < SHARK_X - 80 || col.x > SHARK_X + 80) continue;
      var shapes = hitShapes(col);
      for (var j = 0; j < shapes.length; j++) {
        for (var k = 0; k < circles.length; k++) {
          var c = circles[k], sh = shapes[j];
          if (sh.t === 'rect') {
            var nx = clamp(c.x, sh.x, sh.x + sh.w), ny = clamp(c.y, sh.y, sh.y + sh.h);
            if ((c.x - nx) * (c.x - nx) + (c.y - ny) * (c.y - ny) < c.r * c.r) return true;
          } else {
            var dx = c.x - sh.x, dy = c.y - sh.y, rr = c.r + sh.r;
            if (dx * dx + dy * dy < rr * rr) return true;
          }
        }
      }
    }
    return false;
  }

  /* ---------- Game flow ---------- */
  function swim() {
    shark.vy = SWIM;
    for (var i = 0; i < 3; i++) {
      puffs.push({ x: SHARK_X - 30 + rand(-4, 4), y: shark.y + rand(-6, 6), r: rand(2, 4), life: 0.6 });
    }
  }

  /* ---------- Scroll lock: the page stays put while a game is running ---------- */
  var locked = false;
  function syncScrollLock() {
    var lock = state === 'playing' || isOpen;
    if (lock === locked) return;
    locked = lock;
    document.documentElement.classList.toggle('game-active', lock);
  }
  // Block touch scrolling anywhere on the page, and wheel scrolling over the game, mid-game.
  document.addEventListener('touchmove', function (e) {
    if (locked && e.cancelable) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('wheel', function (e) {
    if (locked) e.preventDefault();
  }, { passive: false });

  /* ---------- Full-screen mode for phones and tablets ---------- */
  var gameBox = canvas.parentNode;
  var closeBtn = document.getElementById('sharkClose');
  var placeholder = document.createComment('shark-game');
  var isOpen = false;
  var touchFirst = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  function openGame() {
    if (isOpen) return;
    isOpen = true;
    gameBox.parentNode.insertBefore(placeholder, gameBox);
    document.body.appendChild(gameBox);
    gameBox.classList.add('is-open');
    document.documentElement.classList.add('game-open');
    try { history.pushState({ sharkGame: true }, ''); } catch (e) { /* ignore */ }
    if (state !== 'playing') { reset(); state = 'ready'; }
    visible = true;
    syncScrollLock();
    resize();
    start();
    focusCanvas();
  }

  function closeGame(fromHistory) {
    if (!isOpen) return;
    isOpen = false;
    gameBox.classList.remove('is-open');
    document.documentElement.classList.remove('game-open');
    placeholder.parentNode.insertBefore(gameBox, placeholder);
    placeholder.parentNode.removeChild(placeholder);
    if (state !== 'over') { reset(); state = 'ready'; }
    syncScrollLock();
    resize();
    if (!fromHistory && history.state && history.state.sharkGame) {
      try { history.back(); } catch (e) { /* ignore */ }
    }
  }

  closeBtn.addEventListener('click', function () { closeGame(false); });
  // The phone's Back button/gesture closes the game instead of leaving the page
  window.addEventListener('popstate', function () { closeGame(true); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) closeGame(false);
  });

  function press() {
    if (state === 'ready') { state = 'playing'; swim(); }
    else if (state === 'playing') { swim(); }
    else if (state === 'paused') { state = 'playing'; swim(); }
    else if (state === 'over' && time - overAt > 0.6) { reset(); state = 'playing'; swim(); }
    syncScrollLock();
    start();
  }

  function gameOver() {
    state = 'over';
    overAt = time;
    shake = 0.3;
    shark.vy = -80;
    var m = meters();
    if (m > best) {
      best = m;
      newBest = m > 0;
      try { localStorage.setItem('sharkBest', String(best)); } catch (e) { /* storage off */ }
    }
    if (live) live.textContent = 'Game over. You swam ' + m + ' meters. Best: ' + best + ' meters.';
    syncScrollLock();
  }

  /* ---------- Update ---------- */
  function update(dt) {
    time += dt;
    shake = Math.max(0, shake - dt);
    var scroll = state === 'playing' ? speed : state === 'ready' ? 45 : 0;

    if (state === 'playing') {
      shark.vy = Math.min(shark.vy + GRAVITY * dt, MAX_FALL);
      shark.y += shark.vy * dt;
      if (shark.y < 24) { shark.y = 24; shark.vy = Math.max(shark.vy, 0); }

      speed = Math.min(MAX_SPEED, START_SPEED + (distance / PX_PER_M) * 0.35);
      distance += speed * dt;
      untilNext -= speed * dt;
      if (untilNext <= 0) { spawnColumn(); untilNext = rand(250, 310); }

      for (var i = obstacles.length - 1; i >= 0; i--) {
        obstacles[i].x -= speed * dt;
        if (obstacles[i].x < -90) obstacles.splice(i, 1);
      }
      if (shark.y > PLAY_H - 12 || collides()) gameOver();
    } else if (state === 'ready') {
      shark.y = PLAY_H * 0.45 + Math.sin(time * 2.4) * 10;
      shark.vy = Math.cos(time * 2.4) * 24;
    } else if (state === 'over') {
      // Drift slowly down to the sand
      shark.vy = Math.min(shark.vy + 260 * dt, 90);
      shark.y = Math.min(shark.y + shark.vy * dt, PLAY_H - 10);
    }

    var target = state === 'over' ? 0.9 : clamp(shark.vy / 600, -0.5, 0.7);
    shark.angle += (target - shark.angle) * Math.min(1, dt * (state === 'over' ? 3 : 10));
    shark.tail += dt * (state === 'playing' ? 14 : state === 'over' ? 2 : 7);

    // Scenery
    rockOffset += scroll * 0.2 * dt;
    seaOffset += scroll * 0.12 * dt;
    sandOffset += scroll * dt;
    bubbles.forEach(function (b) {
      b.y -= b.v * dt;
      b.x += Math.sin(time * 2 + b.p) * 8 * dt - scroll * 0.3 * dt;
      if (b.y < -10) { b.y = PLAY_H + rand(0, 40); b.x = rand(0, W); }
      if (b.x < -10) b.x += W + 20;
    });
    fish.forEach(function (f) {
      f.x -= (f.v + scroll * 0.35) * dt;
      if (f.x < -30) { f.x = W + rand(20, 120); f.y = rand(40, PLAY_H - 120); }
    });
    weeds.forEach(function (w) {
      w.x -= scroll * 0.6 * dt;
      if (w.x < -30) w.x += weeds.length * 70;
    });
    for (var p = puffs.length - 1; p >= 0; p--) {
      puffs[p].life -= dt;
      puffs[p].y -= 30 * dt;
      puffs[p].x -= (scroll * 0.6 + 20) * dt;
      if (puffs[p].life <= 0) puffs.splice(p, 1);
    }
  }

  /* ---------- Drawing ---------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Tile the backdrop, mirroring every other copy so the seams never show
  function drawSea() {
    var ih = PLAY_H + 20, iw = ih * sea.width / sea.height;
    var x = -(seaOffset % (iw * 2));
    for (var k = 0; x < W; k++, x += iw) {
      if (k % 2) {
        ctx.save();
        ctx.translate(x + iw, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sea, 0, 0, iw, ih);
        ctx.restore();
      } else {
        ctx.drawImage(sea, x, 0, iw, ih);
      }
    }
    ctx.fillStyle = '#0b3558';
    ctx.fillRect(0, ih - 1, W, H - ih + 1);
  }

  function drawWater() {
    if (seaReady) {
      drawSea();
    } else {
      drawPlainWater();
    }
    drawLife();
  }

  function drawPlainWater() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0f6a8b');
    g.addColorStop(0.5, '#0a4569');
    g.addColorStop(1, '#062a45');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Light rays from the surface
    for (var i = 0; i < 5; i++) {
      var x = ((i * W / 4 + time * 6) % (W + 260)) - 130;
      ctx.fillStyle = 'rgba(200, 240, 255,' + (0.05 + 0.03 * Math.sin(time * 0.8 + i)) + ')';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 70, 0);
      ctx.lineTo(x + 200, PLAY_H);
      ctx.lineTo(x + 90, PLAY_H);
      ctx.closePath();
      ctx.fill();
    }

    // Surface shimmer
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, 0, W, 6);

    // Distant rocks
    ctx.fillStyle = 'rgba(4, 30, 52, 0.75)';
    ctx.beginPath();
    ctx.moveTo(0, PLAY_H);
    for (var x2 = 0; x2 <= W + 20; x2 += 20) {
      var t = x2 + rockOffset;
      ctx.lineTo(x2, PLAY_H - 50 - Math.sin(t * 0.011) * 22 - Math.sin(t * 0.027) * 12);
    }
    ctx.lineTo(W + 20, PLAY_H);
    ctx.closePath();
    ctx.fill();
  }

  function drawLife() {
    // Background fish
    fish.forEach(function (f) {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.s, f.s);
      ctx.fillStyle = 'rgba(' + f.c + ', 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(17, -5 + Math.sin(time * 10 + f.x) * 1.5);
      ctx.lineTo(17, 5 + Math.sin(time * 10 + f.x) * 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Bubbles
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.55)';
    ctx.lineWidth = 1.2;
    bubbles.forEach(function (b) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Seaweed
    ctx.lineCap = 'round';
    weeds.forEach(function (w) {
      var sway = Math.sin(time * 1.6 + w.p) * 10;
      ctx.strokeStyle = 'rgba(46, 160, 110, 0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(w.x, PLAY_H + 6);
      ctx.quadraticCurveTo(w.x + sway, PLAY_H - w.h * 0.5, w.x + sway * 1.4, PLAY_H - w.h);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(34, 130, 90, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w.x + 8, PLAY_H + 6);
      ctx.quadraticCurveTo(w.x + 8 - sway, PLAY_H - w.h * 0.35, w.x + 8 - sway * 0.8, PLAY_H - w.h * 0.65);
      ctx.stroke();
    });
  }

  function drawHook(col) {
    var x = col.x, y = col.hookY;
    ctx.strokeStyle = 'rgba(235, 245, 250, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, -2);
    ctx.lineTo(x, y - 40);
    ctx.stroke();
    // Sinker
    ctx.fillStyle = '#7b8794';
    ctx.beginPath();
    ctx.ellipse(x, y - 42, 4.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hook
    ctx.strokeStyle = '#d6dde5';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - 35);
    ctx.lineTo(x, y - 9);
    ctx.arc(x + 7, y - 9, 7, Math.PI, 0, true);
    ctx.lineTo(x + 14, y - 18);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 14, y - 18);
    ctx.lineTo(x + 10, y - 14);
    ctx.stroke();
    // Bait worm
    ctx.strokeStyle = '#f9a8d4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 14, y - 16);
    ctx.quadraticCurveTo(x + 22, y - 24 + Math.sin(time * 6 + col.seed * 9) * 3, x + 17, y - 32);
    ctx.stroke();
  }

  function drawCoral(col) {
    var x = col.x, top = col.coralTop, h = PLAY_H - top;
    ctx.lineCap = 'round';
    ctx.strokeStyle = col.color;
    // Side branches (only on taller coral), always below the trunk tip
    if (h > 80) {
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(x - 4, top + h * 0.55);
      ctx.quadraticCurveTo(x - 26, top + h * 0.5, x - 24, top + h * 0.28 + 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 4, top + h * 0.7);
      ctx.quadraticCurveTo(x + 27, top + h * 0.66, x + 24, top + h * 0.45 + 12);
      ctx.stroke();
    }
    // Trunk
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(x, PLAY_H + 20);
    ctx.lineTo(x, top + 15);
    ctx.stroke();
    // Polyps
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (var i = 0; i < 6; i++) {
      var py = top + 14 + ((col.seed * 97 + i * 37) % Math.max(20, h - 20));
      var px = x + (((col.seed * 53 + i * 23) % 18) - 9);
      ctx.beginPath();
      ctx.arc(px, py, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSand() {
    var g = ctx.createLinearGradient(0, PLAY_H, 0, H);
    g.addColorStop(0, '#d9bd84');
    g.addColorStop(1, '#a8874f');
    ctx.fillStyle = g;
    ctx.fillRect(0, PLAY_H, W, SAND);
    ctx.strokeStyle = 'rgba(120, 90, 40, 0.35)';
    ctx.lineWidth = 2;
    for (var i = -1; i < W / 60 + 2; i++) {
      var x = i * 60 - (sandOffset % 60);
      ctx.beginPath();
      ctx.arc(x + 30, PLAY_H + 26, 14, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  }

  function drawShark() {
    ctx.save();
    ctx.translate(SHARK_X, shark.y);
    ctx.rotate(shark.angle);

    var dark = '#4c6c86', body = '#6f93ad';

    // Tail
    ctx.save();
    ctx.translate(-30, 0);
    ctx.rotate(Math.sin(shark.tail) * 0.32);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(2, -4);
    ctx.lineTo(-20, -19);
    ctx.quadraticCurveTo(-13, 0, -19, 15);
    ctx.lineTo(2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Dorsal fin
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-4, -12);
    ctx.lineTo(-13, -30);
    ctx.quadraticCurveTo(4, -22, 10, -12);
    ctx.closePath();
    ctx.fill();

    // Body
    var g = ctx.createLinearGradient(0, -14, 0, 12);
    g.addColorStop(0, '#557894');
    g.addColorStop(1, body);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(40, 2);
    ctx.quadraticCurveTo(31, -14, 4, -14);
    ctx.quadraticCurveTo(-20, -13, -33, -3);
    ctx.lineTo(-33, 3);
    ctx.quadraticCurveTo(-18, 12, 4, 12);
    ctx.quadraticCurveTo(29, 12, 40, 2);
    ctx.closePath();
    ctx.fill();

    // Belly
    ctx.fillStyle = '#e4edf2';
    ctx.beginPath();
    ctx.moveTo(38, 4);
    ctx.quadraticCurveTo(27, 11, 4, 11);
    ctx.quadraticCurveTo(-16, 11, -29, 3);
    ctx.quadraticCurveTo(-8, 6, 10, 4.5);
    ctx.quadraticCurveTo(26, 3, 38, 4);
    ctx.closePath();
    ctx.fill();

    // Pectoral fin
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(10, 6);
    ctx.lineTo(-5, 21);
    ctx.quadraticCurveTo(1, 10, 18, 8);
    ctx.closePath();
    ctx.fill();

    // Gills
    ctx.strokeStyle = 'rgba(40, 60, 80, 0.6)';
    ctx.lineWidth = 1.3;
    for (var i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(16 + i * 4, -6);
      ctx.quadraticCurveTo(14 + i * 4, -1, 16 + i * 4, 4);
      ctx.stroke();
    }

    // Eye
    if (state === 'over') {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(25, -6); ctx.lineTo(30, -1);
      ctx.moveTo(30, -6); ctx.lineTo(25, -1);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0b1320';
      ctx.beginPath();
      ctx.arc(28, -3.5, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(28.8, -4.3, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mouth
    ctx.strokeStyle = 'rgba(30, 45, 60, 0.7)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(29, 6);
    ctx.quadraticCurveTo(34, 6, 37, 3.5);
    ctx.stroke();

    ctx.restore();

    // Swim bubbles
    ctx.strokeStyle = 'rgba(230, 248, 255, 0.8)';
    ctx.lineWidth = 1.2;
    puffs.forEach(function (p) {
      ctx.globalAlpha = Math.max(0, p.life / 0.6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  function text(str, x, y, size, weight, align, color) {
    ctx.font = weight + ' ' + size + 'px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0, 20, 40, 0.45)';
    ctx.fillText(str, x + 1.5, y + 2);
    ctx.fillStyle = color || '#ffffff';
    ctx.fillText(str, x, y);
  }

  function panel(lines) {
    var w = Math.min(W - 40, 360), h = 34 + lines.length * 34;
    var x = (W - w) / 2, y = (PLAY_H - h) / 2;
    ctx.fillStyle = 'rgba(3, 22, 40, 0.72)';
    roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160, 220, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    lines.forEach(function (l, i) {
      text(l[0], W / 2, y + 34 + i * 34, l[1], l[2], 'center', l[3]);
    });
  }

  function draw() {
    if (!shark) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (shake > 0) ctx.translate(rand(-4, 4) * shake * 3, rand(-4, 4) * shake * 3);

    drawWater();
    obstacles.forEach(function (col) {
      if (col.coralTop !== null) drawCoral(col);
      if (col.hookY !== null) drawHook(col);
    });
    drawSand();
    drawShark();

    // HUD
    if (state !== 'ready') text(meters() + ' m', 18, 30, 26, '800', 'left');
    if (isOpen) text('Best ' + best + ' m', 18, state === 'ready' ? 30 : 60, 15, '700', 'left', 'rgba(220, 240, 255, 0.85)');
    else text('Best ' + best + ' m', W - 18, 30, 16, '700', 'right', 'rgba(220, 240, 255, 0.85)');

    if (state === 'ready') {
      panel([
        ['Shark Dash', 30, '800'],
        [touchFirst ? (isOpen ? 'Tap anywhere to swim up' : 'Tap to play full screen') : 'Tap, click or press Space to swim', 16, '600', '#cfeaff'],
        ['Dodge the hooks and the coral', 16, '600', '#cfeaff']
      ].concat(isOpen ? [['Press and hold anywhere to exit', 14, '600', '#9fc7e6']] : []));
    } else if (state === 'paused') {
      panel([['Paused', 28, '800'], ['Tap to keep swimming', 16, '600', '#cfeaff']].concat(isOpen ? [['Press and hold anywhere to exit', 14, '600', '#9fc7e6']] : []));
    } else if (state === 'over') {
      var lines = [['You swam ' + meters() + ' m', 28, '800']];
      if (newBest) lines.push(['New best!', 18, '800', '#fde68a']);
      lines.push([time - overAt > 0.6 ? 'Tap to try again' : ' ', 16, '600', '#cfeaff']);
      if (isOpen) lines.push(['Press and hold anywhere to exit', 14, '600', '#9fc7e6']);
      panel(lines);
    }

    // Hold-to-exit progress ring under the finger (appears after a short moment, so taps don't flash it)
    if (hold && isOpen) {
      var p = (performance.now() - hold.t) / HOLD_MS;
      if (p > 0.2) {
        var k = Math.min(1, (p - 0.2) / 0.8);
        ctx.lineCap = 'round';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.beginPath();
        ctx.arc(hold.lx, hold.ly, 36, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hold.lx, hold.ly, 36, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
        ctx.stroke();
        text('Exiting…', hold.lx, hold.ly - 56, 15, '700', 'center');
      }
    }
  }

  /* ---------- Loop (runs only while the game is on screen) ---------- */
  function frame(now) {
    if (!running) return;
    var dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function start() {
    if (running || !visible || document.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (state === 'playing') { state = 'paused'; draw(); }
    syncScrollLock();
  }

  /* ---------- Input ---------- */
  // Mouse clicks, and touches during a game, act instantly.
  // On touch screens a game only starts (or restarts) on a real tap — a short touch that
  // doesn't move — so swiping over the game to scroll the page never starts a game.
  var tapStart = null;
  function focusCanvas() {
    try { canvas.focus({ preventScroll: true }); } catch (err) { canvas.focus(); }
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.pointerType === 'mouse' || state === 'playing' || isOpen) {
      e.preventDefault();
      focusCanvas();
      press();
      if (isOpen) startHold(e);
      return;
    }
    tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  });
  // Full screen: press and hold anywhere (without moving) to exit the game.
  var HOLD_MS = 900;
  var hold = null;
  function startHold(e) {
    var rect = canvas.getBoundingClientRect();
    hold = {
      id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(),
      lx: (e.clientX - rect.left) / rect.width * W,
      ly: (e.clientY - rect.top) / rect.height * H
    };
    clearTimeout(hold.timer);
    hold.timer = setTimeout(function () {
      if (hold && isOpen) { hold = null; closeGame(false); }
    }, HOLD_MS);
  }
  function endHold(e) {
    if (hold && (!e || e.pointerId === hold.id)) { clearTimeout(hold.timer); hold = null; }
  }
  canvas.addEventListener('pointermove', function (e) {
    if (hold && e.pointerId === hold.id && (Math.abs(e.clientX - hold.x) > 14 || Math.abs(e.clientY - hold.y) > 14)) endHold(e);
  });
  canvas.addEventListener('pointerup', endHold);
  canvas.addEventListener('pointercancel', endHold);
  canvas.addEventListener('contextmenu', function (e) { if (isOpen) e.preventDefault(); });

  canvas.addEventListener('pointerup', function (e) {
    if (!tapStart || e.pointerId !== tapStart.id) return;
    var moved = Math.abs(e.clientX - tapStart.x) > 10 || Math.abs(e.clientY - tapStart.y) > 10;
    var quick = performance.now() - tapStart.t < 600;
    tapStart = null;
    if (!moved && quick) {
      // On touch screens, a tap on the in-page game opens it full screen
      if (e.pointerType === 'touch' || touchFirst) openGame();
      else { focusCanvas(); press(); }
    }
  });
  canvas.addEventListener('pointercancel', function () { tapStart = null; });
  canvas.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === 'w' || e.key === 'W') {
      e.preventDefault();
      if (!e.repeat) press();
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else start();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start(); else stop();
    }, { threshold: 0.25 }).observe(canvas);
  } else {
    visible = true;
  }

  window.addEventListener('resize', resize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (isOpen) resize(); });
  reset();
  resize();
  start();
})();
