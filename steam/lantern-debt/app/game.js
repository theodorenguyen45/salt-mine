/* LANTERN DEBT: a top-down adventure about owing money to a salt mine. */
(function () {
  'use strict';
  var W = 480, H = 270, T = 16, COLS = 30, ROWS = 16, HUDY = 256, TAU = Math.PI * 2;
  var FONT = 'ui-monospace, Menlo, Consolas, monospace';
  var cv = document.getElementById('c'), ctx = cv.getContext('2d');
  var dark = document.createElement('canvas'), dctx = dark.getContext('2d');
  var S = 1;

  function resize() {
    var fit = Math.min(window.innerWidth / W, window.innerHeight / H);
    S = Math.max(1, Math.min(6, Math.ceil(fit * (window.devicePixelRatio || 1))));
    cv.width = dark.width = W * S; cv.height = dark.height = H * S;
    cv.style.width = Math.floor(W * fit) + 'px'; cv.style.height = Math.floor(H * fit) + 'px';
  }
  window.addEventListener('resize', resize); resize();

  /* ---------- sound ---------- */
  var ac = null;
  function beep(f, d, type, vol, slide) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime(vol || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d);
    } catch (e) { /* no audio */ }
  }

  /* ---------- input ---------- */
  var keys = {}, hit = {};
  var MAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
    ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
    e: 'act', E: 'act', ' ': 'act', Enter: 'act', f: 'lamp', F: 'lamp', q: 'lamp', Q: 'lamp',
    Escape: 'pause', r: 'reset', R: 'reset' };
  window.addEventListener('keydown', function (e) {
    var k = MAP[e.key]; if (!k) return;
    e.preventDefault();
    if (!keys[k]) hit[k] = true;
    keys[k] = true;
  });
  window.addEventListener('keyup', function (e) { var k = MAP[e.key]; if (k) keys[k] = false; });
  window.addEventListener('blur', function () { keys = {}; });
  var padPrev = {};
  function pollPad() {
    var p = navigator.getGamepads ? navigator.getGamepads()[0] : null;
    if (!p) return;
    var st = { left: p.axes[0] < -0.4 || (p.buttons[14] && p.buttons[14].pressed), right: p.axes[0] > 0.4 || (p.buttons[15] && p.buttons[15].pressed),
      up: p.axes[1] < -0.4 || (p.buttons[12] && p.buttons[12].pressed), down: p.axes[1] > 0.4 || (p.buttons[13] && p.buttons[13].pressed),
      act: p.buttons[0] && p.buttons[0].pressed, lamp: p.buttons[2] && p.buttons[2].pressed,
      pause: p.buttons[9] && p.buttons[9].pressed, reset: p.buttons[3] && p.buttons[3].pressed };
    for (var k in st) {
      if (st[k] && !padPrev[k]) hit[k] = true;
      if (st[k] !== padPrev[k]) keys[k] = !!st[k];
      padPrev[k] = st[k];
    }
  }

  /* ---------- save ---------- */
  var SAVEKEY = 'lanternDebt.save.v1';
  function freshSave() {
    return { room: WORLD.start, x: 0, y: 0, flags: {}, scrip: 0, keys: 0, pick: false, deaths: 0, time: 0, done: false, started: false };
  }
  function readSave() { try { return JSON.parse(localStorage.getItem(SAVEKEY)); } catch (e) { return null; } }
  function writeSave() { try { localStorage.setItem(SAVEKEY, JSON.stringify(sv)); } catch (e) { /* private mode */ } }
  var sv = freshSave();

  /* ---------- state ---------- */
  var mode = 'title', menuSel = 0, t = 0;
  var R = null;            // current room
  var P = { x: 0, y: 0, dx: 0, dy: 1, walk: 0, on: true, oil: 100, dread: 0, push: 0 };
  var entry = { x: 0, y: 0 };
  var dialog = null, toast = { text: '', t: 0 }, deadMsg = '', deadT = 0, fade = 0, parts = [], roomTitle = 0;

  function debt() { return WORLD.debt + sv.deaths * WORLD.deathFee - sv.scrip * WORLD.scripValue; }
  function say(text) { toast.text = text; toast.t = 2.8; }
  function fkey(tx, ty) { return R.key + ':' + tx + ',' + ty; }

  /* ---------- rooms ---------- */
  function loadRoom(key) {
    var src = WORLD.rooms[key], g = [], x, y, ch, n = 0, ci = 0;
    R = { key: key, name: src.name, src: src, g: g, crates: [], foes: [], braziers: [], plates: [], noteAt: {}, start: null, open: false, lever: !!sv.flags['lever:' + key] };
    for (y = 0; y < ROWS; y++) {
      g.push([]);
      for (x = 0; x < COLS; x++) {
        ch = src.map[y][x];
        if (ch === '@') { R.start = { x: x, y: y }; ch = '.'; }
        else if (ch === 'C') { if (!sv.flags['cg:' + key + ':' + ci]) R.crates.push({ id: ci, tx: x, ty: y, x: x * T, y: y * T }); ci++; ch = '.'; }
        else if (ch === 'E') { R.foes.push({ x: x * T + 8, y: y * T + 8, hx: x, hy: y, st: 'idle', think: 0, path: null, gx: x, gy: y, wob: Math.random() * 9 }); ch = '.'; }
        else if (ch === 'B') R.braziers.push({ x: x * T + 8, y: y * T + 8 });
        else if (ch === 'P') R.plates.push({ x: x, y: y });
        else if (ch === 'N') R.noteAt[x + ',' + y] = n++;
        if (sv.flags[fkey(x, y)]) ch = '.';
        g[y].push(ch);
      }
    }
    if (sv.flags['solved:' + key]) openGates('G');
    if (R.lever) openGates('g');
    parts = []; roomTitle = 2.2;
  }
  function openGates(kind) {
    for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) if (R.g[y][x] === kind) R.g[y][x] = kind === 'G' ? '_' : '-';
  }
  function closeGates() {
    for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) if (R.g[y][x] === '-') R.g[y][x] = 'g';
  }
  function tile(tx, ty) { return tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS ? '.' : R.g[ty][tx]; }
  function solidCh(ch) { return '#SGgDBLnN'.indexOf(ch) >= 0; }
  function crateAt(tx, ty) { for (var i = 0; i < R.crates.length; i++) if (R.crates[i].tx === tx && R.crates[i].ty === ty) return R.crates[i]; return null; }
  function blocked(tx, ty) { return solidCh(tile(tx, ty)) || !!crateAt(tx, ty); }
  function boxFree(x, y) {
    for (var i = 0; i < 4; i++) {
      var cx = x + (i & 1 ? 5 : -5), cy = y + (i & 2 ? 5 : -5);
      if (blocked(Math.floor(cx / T), Math.floor(cy / T))) return false;
    }
    return true;
  }
  function nearBrazier(x, y, r) {
    for (var i = 0; i < R.braziers.length; i++) if (Math.hypot(R.braziers[i].x - x, R.braziers[i].y - y) < r) return true;
    return false;
  }
  function lit() { return P.on && P.oil > 0; }
  function burst(x, y, col, n) {
    for (var i = 0; i < n; i++) { var a = Math.random() * TAU, v = 20 + Math.random() * 50; parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.5, c: col }); }
  }

  /* ---------- game flow ---------- */
  function newGame() {
    sv = freshSave(); sv.started = true;
    loadRoom(WORLD.start);
    sv.x = R.start.x * T + 8; sv.y = R.start.y * T + 8;
    spawn(); writeSave(); mode = 'play';
  }
  function continueGame() { sv = readSave() || freshSave(); loadRoom(sv.room); spawn(); mode = 'play'; }
  function spawn() {
    if (R.key !== sv.room) loadRoom(sv.room);
    P.x = sv.x; P.y = sv.y; P.oil = 100; P.on = true; P.dread = 0; P.push = 0; P.dx = 0; P.dy = 1;
    entry.x = P.x; entry.y = P.y; fade = 1;
  }
  function checkpoint(b) {
    var x = b.x, y = b.y + T;
    if (sv.room === R.key && sv.x === x && sv.y === y) return;
    sv.room = R.key; sv.x = x; sv.y = y; writeSave(); say('Checkpoint. The fire remembers you.'); beep(520, 0.12, 'triangle', 0.05, 780);
  }
  function die(msg) {
    if (mode !== 'play') return;
    mode = 'dead'; deadMsg = msg; deadT = 0; sv.deaths++; writeSave();
    burst(P.x, P.y, '#ffb347', 14); beep(180, 0.5, 'sawtooth', 0.07, 40);
  }
  function talk(lines, title) { dialog = { lines: lines, i: 0, c: 0, title: title || '' }; mode = 'dialog'; }
  function changeRoom(dx, dy) {
    var k = R.key.split(','), nk = (+k[0] + dx) + ',' + (+k[1] + dy);
    if (!WORLD.rooms[nk]) { P.x = Math.max(6, Math.min(W - 6, P.x)); P.y = Math.max(6, Math.min(ROWS * T - 6, P.y)); return; }
    loadRoom(nk);
    if (dx > 0) P.x = 7; else if (dx < 0) P.x = W - 7;
    if (dy > 0) P.y = 7; else if (dy < 0) P.y = ROWS * T - 7;
    entry.x = P.x; entry.y = P.y; fade = 0.6;
  }

  /* ---------- player ---------- */
  function tryPush(dx, dy) {
    var tx = Math.floor((P.x + dx * 9) / T), ty = Math.floor((P.y + dy * 9) / T), c = crateAt(tx, ty);
    if (!c) { P.push = 0; return; }
    P.push += 1 / 120;
    if (P.push < 0.16) return;
    P.push = 0;
    var nx = tx + dx, ny = ty + dy, ch = tile(nx, ny);
    if (nx < 1 || ny < 1 || nx >= COLS - 1 || ny >= ROWS - 1 || solidCh(ch) || crateAt(nx, ny) || 'ko$TX'.indexOf(ch) >= 0) { beep(90, 0.05, 'square', 0.03); return; }
    for (var i = 0; i < R.foes.length; i++) if (Math.floor(R.foes[i].x / T) === nx && Math.floor(R.foes[i].y / T) === ny) return;
    if (ch === '~') {
      R.crates.splice(R.crates.indexOf(c), 1);
      R.g[ny][nx] = '.'; sv.flags[fkey(nx, ny)] = 1; sv.flags['cg:' + R.key + ':' + c.id] = 1; writeSave();
      burst(nx * T + 8, ny * T + 8, '#8a6a43', 10); beep(120, 0.2, 'triangle', 0.06, 60); say('The crate fills the hole.');
      return;
    }
    c.tx = nx; c.ty = ny; beep(140, 0.06, 'triangle', 0.04);
    checkPlates();
  }
  function checkPlates() {
    if (!R.plates.length || sv.flags['solved:' + R.key]) return;
    for (var i = 0; i < R.plates.length; i++) if (!crateAt(R.plates[i].x, R.plates[i].y)) return;
    sv.flags['solved:' + R.key] = 1; writeSave(); openGates('G');
    say('Somewhere, a gate gives up.'); beep(330, 0.25, 'square', 0.05, 660);
  }
  function interact() {
    var tx = Math.floor((P.x + P.dx * 12) / T), ty = Math.floor((P.y + P.dy * 12) / T), ch = tile(tx, ty);
    if (ch === 'N') talk(R.src.notes[R.noteAt[tx + ',' + ty]], 'NOTICE');
    else if (ch === 'n') talk(R.src.npc, 'WINCHMAN');
    else if (ch === 'L') {
      R.lever = !R.lever; sv.flags['lever:' + R.key] = R.lever ? 1 : 0; writeSave();
      if (R.lever) openGates('g'); else closeGates();
      beep(R.lever ? 300 : 200, 0.12, 'square', 0.05); say(R.lever ? 'Chains run. Something opened.' : 'Chains run. Something shut.');
    } else if (ch === 'S') {
      if (!sv.pick) { say('Solid salt. You would need a pick.'); beep(110, 0.06, 'square', 0.03); return; }
      R.g[ty][tx] = '.'; sv.flags[fkey(tx, ty)] = 1; writeSave();
      burst(tx * T + 8, ty * T + 8, '#cfe9f2', 12); beep(700, 0.08, 'square', 0.05, 240);
    } else if (ch === 'D') say(sv.keys ? '' : 'Locked. The Company has the key. Or had.');
  }
  function pickup() {
    var tx = Math.floor(P.x / T), ty = Math.floor(P.y / T), ch = tile(tx, ty);
    if ('ko$T'.indexOf(ch) < 0) return;
    R.g[ty][tx] = '.'; sv.flags[fkey(tx, ty)] = 1;
    if (ch === 'k') { sv.keys++; say('A key. Company issue.'); beep(880, 0.1, 'square', 0.05, 1320); }
    if (ch === 'o') { P.oil = Math.min(100, P.oil + 60); say('Lamp oil. It goes on your account.'); beep(440, 0.12, 'triangle', 0.05, 660); }
    if (ch === '$') { sv.scrip++; say('Scrip. Debt now ' + debt() + '.'); beep(990, 0.07, 'square', 0.05, 1480); }
    if (ch === 'T') { sv.pick = true; say('A pick. Face salt and press E.'); beep(520, 0.2, 'square', 0.05, 1040); }
    writeSave();
  }
  function updatePlayer(dt) {
    var ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (ix || iy) {
      if (ix && iy) { P.dx = ix; P.dy = 0; } else { P.dx = ix; P.dy = iy; }
      var sp = 72 * (ix && iy ? 0.7071 : 1), nx = P.x + ix * sp * dt, ny = P.y + iy * sp * dt, stuck = false;
      if (ix) { if (boxFree(nx, P.y)) P.x = nx; else stuck = true; }
      if (iy) { if (boxFree(P.x, ny)) P.y = ny; else stuck = true; }
      P.walk += dt * 9;
      if (stuck && (!ix || !iy)) {
        tryPush(ix, iy);
        var ax = Math.floor((P.x + ix * 9) / T), ay = Math.floor((P.y + iy * 9) / T);
        if (tile(ax, ay) === 'D' && sv.keys > 0) {
          sv.keys--; R.g[ay][ax] = '.'; sv.flags[fkey(ax, ay)] = 1; writeSave();
          say('The lock turns. The key snaps off in it.'); beep(260, 0.15, 'square', 0.05, 520);
        }
      } else P.push = 0;
    } else P.push = 0;

    if (P.x < 0) return changeRoom(-1, 0);
    if (P.x > W) return changeRoom(1, 0);
    if (P.y < 0) return changeRoom(0, -1);
    if (P.y > ROWS * T) return changeRoom(0, 1);

    var here = tile(Math.floor(P.x / T), Math.floor(P.y / T));
    if (here === '~') return die('You walked into a hole. It was not hiding.');
    if (here === 'X') { sv.done = true; writeSave(); mode = 'end'; beep(392, 0.4, 'triangle', 0.06, 784); return; }
    pickup();

    if (hit.lamp) {
      if (P.oil <= 0) say('No oil. The shutter is the least of your problems.');
      else { P.on = !P.on; beep(P.on ? 600 : 300, 0.05, 'square', 0.04); }
    }
    if (hit.act) interact();
    if (hit.reset) { loadRoom(R.key); P.x = entry.x; P.y = entry.y; say('Room reset.'); }

    var safe = false;
    for (var i = 0; i < R.braziers.length; i++) {
      if (Math.hypot(R.braziers[i].x - P.x, R.braziers[i].y - P.y) < 30) { safe = true; checkpoint(R.braziers[i]); P.oil = Math.min(100, P.oil + 45 * dt); }
    }
    if (P.on && P.oil > 0) {
      P.oil = Math.max(0, P.oil - 1.5 * dt);
      if (P.oil === 0) { say('The lamp is out.'); beep(200, 0.3, 'sawtooth', 0.05, 80); }
    }
    if (!lit() && !safe) P.dread += dt / 6; else P.dread = Math.max(0, P.dread - dt / 2);
    if (P.dread >= 1) die(P.oil <= 0 ? 'Your oil ran out. Then your luck did.' : 'You stayed dark too long. The dark noticed first.');
  }

  /* ---------- pale ones ---------- */
  function sees(f) {
    if (!lit()) return false;
    var d = Math.hypot(P.x - f.x, P.y - f.y);
    if (d > 118) return false;
    var n = Math.ceil(d / 6);
    for (var i = 1; i < n; i++) {
      var ch = tile(Math.floor((f.x + (P.x - f.x) * i / n) / T), Math.floor((f.y + (P.y - f.y) * i / n) / T));
      if ('#SGgD'.indexOf(ch) >= 0) return false;
    }
    return true;
  }
  function foeOk(tx, ty) {
    if (tx < 1 || ty < 1 || tx >= COLS - 1 || ty >= ROWS - 1) return false;
    var ch = tile(tx, ty);
    if (solidCh(ch) || ch === '~' || crateAt(tx, ty)) return false;
    return !nearBrazier(tx * T + 8, ty * T + 8, 40);
  }
  function route(f, gx, gy) {
    var sx = Math.floor(f.x / T), sy = Math.floor(f.y / T), prev = {}, q = [[sx, sy]], qi = 0, k, c, i, D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    prev[sx + ',' + sy] = 0;
    while (qi < q.length) {
      c = q[qi++];
      if (c[0] === gx && c[1] === gy) {
        while (prev[c[0] + ',' + c[1]] && !(prev[c[0] + ',' + c[1]][0] === sx && prev[c[0] + ',' + c[1]][1] === sy)) c = prev[c[0] + ',' + c[1]];
        return c;
      }
      for (i = 0; i < 4; i++) {
        var nx = c[0] + D[i][0], ny = c[1] + D[i][1]; k = nx + ',' + ny;
        if (prev[k] !== undefined || !foeOk(nx, ny)) continue;
        prev[k] = c; q.push([nx, ny]);
      }
    }
    return null;
  }
  function updateFoes(dt) {
    for (var i = 0; i < R.foes.length; i++) {
      var f = R.foes[i], see = sees(f);
      f.wob += dt * 5; f.think -= dt;
      if (see) { if (f.st !== 'chase') beep(95, 0.25, 'sawtooth', 0.04, 140); f.st = 'chase'; f.gx = Math.floor(P.x / T); f.gy = Math.floor(P.y / T); }
      else if (f.st === 'chase') { f.st = 'seek'; f.lost = 3; }
      if (f.st === 'seek') { f.lost -= dt; if (f.lost <= 0) f.st = 'idle'; }
      if (f.think <= 0) {
        f.think = 0.25;
        if (f.st === 'idle' && Math.random() < 0.3) {
          var D = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(Math.random() * 4)], cx = Math.floor(f.x / T), cy = Math.floor(f.y / T);
          if (foeOk(cx + D[0], cy + D[1]) && Math.abs(cx + D[0] - f.hx) + Math.abs(cy + D[1] - f.hy) < 6) { f.gx = cx + D[0]; f.gy = cy + D[1]; }
        }
        f.step = route(f, f.gx, f.gy);
      }
      var sp = f.st === 'chase' ? 50 : f.st === 'seek' ? 34 : 16, gx, gy;
      if (f.st === 'chase' && Math.hypot(P.x - f.x, P.y - f.y) < 20) { gx = P.x; gy = P.y; }
      else if (f.step) { gx = f.step[0] * T + 8; gy = f.step[1] * T + 8; }
      else continue;
      var d = Math.hypot(gx - f.x, gy - f.y);
      if (d > 0.5) { f.x += (gx - f.x) / d * Math.min(d, sp * dt); f.y += (gy - f.y) / d * Math.min(d, sp * dt); }
      if (Math.hypot(P.x - f.x, P.y - f.y) < 9) die('It only wanted the light. You were holding it.');
    }
  }

  /* ---------- update ---------- */
  function update(dt) {
    t += dt;
    if (toast.t > 0) toast.t -= dt;
    if (fade > 0) fade = Math.max(0, fade - dt * 2);
    if (roomTitle > 0) roomTitle -= dt;
    for (var i = parts.length - 1; i >= 0; i--) { var p = parts[i]; p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.l <= 0) parts.splice(i, 1); }
    if (R) for (i = 0; i < R.crates.length; i++) { var c = R.crates[i]; c.x += (c.tx * T - c.x) * Math.min(1, dt * 18); c.y += (c.ty * T - c.y) * Math.min(1, dt * 18); }

    if (mode === 'title') {
      var has = !!(readSave() && readSave().started);
      if (hit.up || hit.down) { menuSel = has ? 1 - menuSel : 0; beep(300, 0.03); }
      if (!has) menuSel = 0;
      if (hit.act) { if (has && menuSel === 0) continueGame(); else newGame(); }
    } else if (mode === 'play') {
      sv.time += dt;
      if (hit.pause) { mode = 'pause'; menuSel = 0; return; }
      updatePlayer(dt);
      if (mode === 'play') updateFoes(dt);
    } else if (mode === 'dialog') {
      dialog.c += dt * 45;
      if (hit.act) {
        if (dialog.c < dialog.lines[dialog.i].length) dialog.c = 999;
        else if (++dialog.i >= dialog.lines.length) { dialog = null; mode = 'play'; }
        else dialog.c = 0;
      }
    } else if (mode === 'dead') {
      deadT += dt;
      if (deadT > 0.8 && hit.act) { mode = 'play'; sv = readSave() || sv; spawn(); loadRoom(sv.room); }
    } else if (mode === 'pause') {
      if (hit.pause) mode = 'play';
      if (hit.up || hit.down) { menuSel = 1 - menuSel; beep(300, 0.03); }
      if (hit.act) { if (menuSel === 0) mode = 'play'; else { mode = 'title'; menuSel = 0; } }
    } else if (mode === 'end') {
      if (hit.act) { mode = 'title'; menuSel = 0; }
    }
  }

  /* ---------- drawing ---------- */
  function hash(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
  function rect(c, x, y, w, h) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function text(s, x, y, c, size, align) {
    ctx.font = 'bold ' + (size || 8) + 'px ' + FONT; ctx.textAlign = align || 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = c || '#fff'; ctx.fillText(s, x, y);
  }
  function wrap(s, max) {
    var out = [], line = '', w = s.split(' ');
    for (var i = 0; i < w.length; i++) { if ((line + ' ' + w[i]).length > max && line) { out.push(line); line = w[i]; } else line = line ? line + ' ' + w[i] : w[i]; }
    if (line) out.push(line);
    return out;
  }
  function drawTile(ch, x, y, tx, ty) {
    var h = hash(tx + R.key.length * 7, ty + R.key.charCodeAt(0));
    if (ch === '#') {
      rect('#1d2130', x, y, T, T);
      if (h > 0.6) rect('#252a3c', x + 3 + h * 6, y + 4, 4, 3);
      if (tile(tx, ty + 1) !== '#') { rect('#343b52', x, y + 10, T, 6); rect('#454e6b', x, y + 10, T, 1); }
      return;
    }
    rect('#12141c', x, y, T, T);
    if (h > 0.7) rect('#191c27', x + 2 + h * 9, y + 3 + h * 7, 2, 2);
    if (h < 0.12) rect('#0d0f15', x + 5, y + 9, 3, 1);
    if (ch === '~') { rect('#030304', x, y, T, T); if (tile(tx, ty - 1) !== '~') rect('#22283a', x, y, T, 3); }
    else if (ch === 'S') {
      rect('#8fb4c2', x + 1, y + 2, 14, 13); rect('#cfe9f2', x + 2, y + 1, 5, 9); rect('#e9f7fb', x + 8, y + 4, 5, 8); rect('#a9cbd6', x + 5, y + 9, 6, 6);
    } else if (ch === 'G' || ch === 'g') {
      rect(ch === 'G' ? '#3b3f4d' : '#4d3b3b', x, y + 1, T, 2);
      for (var i = 0; i < 4; i++) rect(ch === 'G' ? '#7c8296' : '#96807c', x + 1 + i * 4, y + 1, 2, 14);
    } else if (ch === '_' || ch === '-') { for (i = 0; i < 4; i++) rect('#2a2d38', x + 1 + i * 4, y + 13, 2, 2); }
    else if (ch === 'D') { rect('#5a3d22', x + 1, y, 14, T); rect('#7a5530', x + 2, y + 1, 12, 14); rect('#1a1208', x + 7, y + 7, 2, 4); rect('#d9b24a', x + 6, y + 6, 4, 2); }
    else if (ch === 'P') { var down = !!crateAt(tx, ty); rect('#3a3f52', x + 2, y + 2, 12, 12); rect(down ? '#6fd08c' : '#262a39', x + 4, y + 4, 8, 8); }
    else if (ch === 'k') { var b = Math.sin(t * 4 + tx) * 1; rect('#e8c24a', x + 4, y + 6 + b, 5, 5); rect('#12141c', x + 6, y + 8 + b, 1, 1); rect('#e8c24a', x + 9, y + 8 + b, 5, 2); rect('#e8c24a', x + 12, y + 10 + b, 1, 2); }
    else if (ch === 'o') { rect('#c98a2b', x + 5, y + 6, 6, 8); rect('#ffb347', x + 6, y + 9, 4, 4); rect('#8a8fa3', x + 7, y + 3, 2, 3); }
    else if (ch === '$') { var w2 = Math.abs(Math.cos(t * 3 + tx)) * 5 + 1; rect('#c9d3e6', x + 8 - w2, y + 5, w2 * 2, 7); rect('#8fa0bf', x + 8 - w2, y + 11, w2 * 2, 1); }
    else if (ch === 'T') { rect('#8a6a43', x + 7, y + 3, 2, 11); rect('#c9d3e6', x + 3, y + 3, 10, 2); rect('#c9d3e6', x + 2, y + 4, 2, 2); rect('#c9d3e6', x + 12, y + 4, 2, 2); }
    else if (ch === 'B') { rect('#3b3f4d', x + 3, y + 9, 10, 5); rect('#5b6074', x + 2, y + 8, 12, 2); var fl = 3 + Math.sin(t * 13 + tx) * 1.5; rect('#ff7b00', x + 5, y + 8 - fl, 6, fl); rect('#ffd166', x + 7, y + 9 - fl, 2, fl - 1); }
    else if (ch === 'N') { rect('#6b5236', x + 7, y + 8, 2, 7); rect('#b89868', x + 2, y + 2, 12, 8); rect('#5a4428', x + 4, y + 4, 8, 1); rect('#5a4428', x + 4, y + 6, 6, 1); }
    else if (ch === 'L') { rect('#3b3f4d', x + 4, y + 10, 8, 4); ctx.strokeStyle = '#c9d3e6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 8, y + 11); ctx.lineTo(x + (R.lever ? 13 : 3), y + 3); ctx.stroke(); rect('#e63946', x + (R.lever ? 12 : 2), y + 2, 3, 3); }
    else if (ch === 'n') { rect('#4a5568', x + 4, y + 6, 8, 9); rect('#d9b38c', x + 5, y + 2, 6, 5); rect('#8a8fa3', x + 4, y + 1, 8, 2); rect('#12141c', x + 6, y + 4, 1, 1); rect('#12141c', x + 9, y + 4, 1, 1); }
    else if (ch === 'X') { rect('#3b3f4d', x, y, T, T); rect('#ffb347', x + 2, y + 2 + ((t * 6 + tx) % 4 | 0) * 3, 12, 2); }
  }
  function drawWorld() {
    var x, y, i;
    for (y = 0; y < ROWS; y++) for (x = 0; x < COLS; x++) drawTile(R.g[y][x], x * T, y * T, x, y);
    for (i = 0; i < R.crates.length; i++) {
      var c = R.crates[i]; rect('#6b4a2b', c.x + 1, c.y + 1, 14, 14); rect('#8a6a43', c.x + 2, c.y + 2, 12, 12);
      rect('#6b4a2b', c.x + 2, c.y + 7, 12, 2); rect('#6b4a2b', c.x + 7, c.y + 2, 2, 12);
    }
    for (i = 0; i < R.foes.length; i++) {
      var f = R.foes[i], w = Math.sin(f.wob) * 1.2;
      ctx.fillStyle = '#d9dee8'; ctx.beginPath(); ctx.ellipse(f.x, f.y - 2, 5 + w * 0.4, 8 - w * 0.4, 0, 0, TAU); ctx.fill();
      rect('#0a0b10', f.x - 3, f.y - 5, 2, 3); rect('#0a0b10', f.x + 1, f.y - 5, 2, 3);
    }
    if (mode !== 'dead') {
      var bob = Math.sin(P.walk) > 0 ? 1 : 0, px = Math.round(P.x), py = Math.round(P.y);
      rect('#3d6ea8', px - 4, py - 3 + bob, 8, 8); rect('#d9b38c', px - 3, py - 7 + bob, 6, 4); rect('#e8c24a', px - 4, py - 9 + bob, 8, 3);
      rect('#1b2433', px - 4, py + 5, 3, 2 - bob); rect('#1b2433', px + 1, py + 5, 3, 1 + bob);
      var lx = px + P.dx * 6 + (P.dy ? 5 : 0), ly = py + P.dy * 4;
      rect('#5b6074', lx - 2, ly - 2, 4, 5); if (lit()) rect('#ffd166', lx - 1, ly - 1, 2, 3);
    }
    for (i = 0; i < parts.length; i++) { ctx.globalAlpha = Math.max(0, parts[i].l * 2); rect(parts[i].c, parts[i].x - 1, parts[i].y - 1, 2, 2); }
    ctx.globalAlpha = 1;
  }
  function hole(x, y, r) {
    var g = dctx.createRadialGradient(x, y, r * 0.4, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g; dctx.beginPath(); dctx.arc(x, y, r, 0, TAU); dctx.fill();
  }
  function drawDark() {
    var i, fl = Math.sin(t * 17) * 1.2 + Math.sin(t * 7.3) * 1.5;
    if (lit()) {
      var gl = ctx.createRadialGradient(P.x, P.y, 4, P.x, P.y, 80);
      gl.addColorStop(0, 'rgba(255,170,70,.20)'); gl.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = gl; ctx.fillRect(0, 0, W, HUDY);
    }
    dctx.setTransform(S, 0, 0, S, 0, 0);
    dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, W, H);
    dctx.fillStyle = 'rgba(3,4,8,.93)'; dctx.fillRect(0, 0, W, HUDY);
    dctx.globalCompositeOperation = 'destination-out';
    hole(P.x, P.y, lit() ? 58 + P.oil * 0.55 + fl : 20);
    for (i = 0; i < R.braziers.length; i++) hole(R.braziers[i].x, R.braziers[i].y, 54 + fl);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dark, 0, 0); ctx.restore();
    for (i = 0; i < R.foes.length; i++) {
      var f = R.foes[i], d = Math.hypot(P.x - f.x, P.y - f.y);
      if (d < 130) { ctx.globalAlpha = f.st === 'chase' ? 0.9 : 0.35; rect(f.st === 'chase' ? '#ff6b6b' : '#cfd6e6', f.x - 3, f.y - 5, 1, 1); rect(f.st === 'chase' ? '#ff6b6b' : '#cfd6e6', f.x + 2, f.y - 5, 1, 1); ctx.globalAlpha = 1; }
    }
    if (P.dread > 0) {
      var v = ctx.createRadialGradient(W / 2, HUDY / 2, 60, W / 2, HUDY / 2, 280);
      v.addColorStop(0, 'rgba(120,0,20,0)'); v.addColorStop(1, 'rgba(160,0,30,' + Math.min(0.85, P.dread).toFixed(3) + ')');
      ctx.fillStyle = v; ctx.fillRect(0, 0, W, HUDY);
    }
  }
  function drawHud() {
    rect('#07080c', 0, HUDY, W, H - HUDY); rect('#22283a', 0, HUDY, W, 1);
    text('OIL', 6, HUDY + 3, '#8a8fa3');
    rect('#22283a', 26, HUDY + 4, 62, 6); rect(P.oil > 25 ? '#ffb347' : '#e63946', 27, HUDY + 5, Math.round(60 * P.oil / 100), 4);
    text(P.oil <= 0 ? 'OUT' : P.on ? 'LIT' : 'SHUT', 94, HUDY + 3, P.oil > 0 && P.on ? '#ffd166' : '#8a8fa3');
    text('KEYS ' + sv.keys, 150, HUDY + 3, sv.keys ? '#e8c24a' : '#4a5066');
    text(sv.pick ? 'PICK' : '', 200, HUDY + 3, '#c9d3e6');
    text(R.name.toUpperCase(), W / 2 + 40, HUDY + 3, '#4a5066', 8, 'center');
    text('DEBT ' + debt(), W - 6, HUDY + 3, '#e63946', 8, 'right');
    if (toast.t > 0 && toast.text) {
      ctx.globalAlpha = Math.min(1, toast.t * 2);
      var tw = toast.text.length * 4.9 + 12; rect('rgba(7,8,12,.85)', W / 2 - tw / 2, HUDY - 18, tw, 13);
      text(toast.text, W / 2, HUDY - 15, '#e9edf5', 8, 'center'); ctx.globalAlpha = 1;
    }
    if (roomTitle > 0) { ctx.globalAlpha = Math.min(1, roomTitle); text(R.name, W / 2, 20, '#e9edf5', 14, 'center'); ctx.globalAlpha = 1; }
  }
  function panel(x, y, w, h) { rect('rgba(7,8,12,.94)', x, y, w, h); ctx.strokeStyle = '#454e6b'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
  function drawDialog() {
    panel(40, 168, 400, 78);
    text(dialog.title, 50, 174, '#ffb347');
    var lines = wrap(dialog.lines[dialog.i].slice(0, Math.floor(dialog.c)), 74);
    for (var i = 0; i < lines.length; i++) text(lines[i], 50, 188 + i * 11, '#e9edf5');
    if (dialog.c >= dialog.lines[dialog.i].length && Math.sin(t * 6) > 0) text('E', 426, 232, '#ffb347');
  }
  function menu(items, y) {
    for (var i = 0; i < items.length; i++) text((i === menuSel ? '> ' : '  ') + items[i], W / 2 - 40, y + i * 14, i === menuSel ? '#ffd166' : '#8a8fa3', 10);
  }
  function drawTitle() {
    rect('#07080c', 0, 0, W, H);
    for (var i = 0; i < 60; i++) rect('#12141c', hash(i, 1) * W, hash(i, 2) * H, 2, 2);
    var fl = Math.sin(t * 9) * 3, g = ctx.createRadialGradient(W / 2, 92, 4, W / 2, 92, 150 + fl);
    g.addColorStop(0, 'rgba(255,170,70,.35)'); g.addColorStop(1, 'rgba(255,170,70,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    text('LANTERN DEBT', W / 2, 62, '#ffd166', 34, 'center');
    text('Chapter One: The Upper Works', W / 2, 104, '#c9d3e6', 10, 'center');
    var s = readSave(), has = !!(s && s.started);
    menu(has ? ['Continue', 'New descent'] : ['Begin descent'], 140);
    text('Move: WASD or arrows    Use: E    Lamp shutter: F    Reset room: R    Pause: Esc', W / 2, 228, '#4a5066', 8, 'center');
    text('You owe the Company ' + WORLD.debt + '. It is all downhill from here.', W / 2, 244, '#4a5066', 8, 'center');
  }
  function fmtTime(s) { return Math.floor(s / 60) + ':' + ('0' + Math.floor(s % 60)).slice(-2); }
  function draw() {
    ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false;
    if (mode === 'title') { drawTitle(); return; }
    rect('#000', 0, 0, W, H);
    drawWorld(); drawDark(); drawHud();
    if (mode === 'dialog') drawDialog();
    if (fade > 0) { ctx.globalAlpha = fade; rect('#000', 0, 0, W, HUDY); ctx.globalAlpha = 1; }
    if (mode === 'dead') {
      ctx.globalAlpha = Math.min(0.88, deadT * 1.5); rect('#12030a', 0, 0, W, H); ctx.globalAlpha = 1;
      if (deadT > 0.4) {
        text('DEATH ' + sv.deaths, W / 2, 84, '#e63946', 22, 'center');
        text(deadMsg, W / 2, 118, '#e9edf5', 10, 'center');
        text('Funeral deposit: ' + WORLD.deathFee + '. Debt now ' + debt() + '.', W / 2, 136, '#8a8fa3', 8, 'center');
        if (deadT > 0.8) text('Press E to wake at the last fire', W / 2, 170, '#ffd166', 8, 'center');
      }
    }
    if (mode === 'pause') { ctx.globalAlpha = 0.8; rect('#000', 0, 0, W, H); ctx.globalAlpha = 1; text('PAUSED', W / 2, 90, '#ffd166', 20, 'center'); menu(['Resume', 'Quit to title'], 130); }
    if (mode === 'end') {
      rect('#07080c', 0, 0, W, H);
      text('THE LIFT TAKES YOU DOWN', W / 2, 56, '#ffd166', 20, 'center');
      text('Chapter One complete.', W / 2, 92, '#e9edf5', 10, 'center');
      text('Debt remaining   ' + debt(), W / 2, 120, '#e63946', 10, 'center');
      text('Deaths   ' + sv.deaths + '      Scrip   ' + sv.scrip + ' of 10      Time   ' + fmtTime(sv.time), W / 2, 138, '#c9d3e6', 8, 'center');
      text(debt() >= WORLD.debt ? 'You owe more than when you started. The Company thanks you.' : 'Balance carried below with you.', W / 2, 162, '#8a8fa3', 8, 'center');
      text('Chapter Two is still being dug.    Press E', W / 2, 200, '#4a5066', 8, 'center');
    }
  }

  /* ---------- loop ---------- */
  var last = performance.now(), acc = 0, STEP = 1 / 120;
  function frame(now) {
    pollPad();
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= STEP) { update(STEP); hit = {}; acc -= STEP; }
    draw();
    requestAnimationFrame(frame);
  }
  window.LD = { P: P, keys: keys, hit: function (k) { hit[k] = true; }, step: function (n) { for (var i = 0; i < n; i++) { update(STEP); hit = {}; } draw(); },
    state: function () { return { mode: mode, room: R && R.key, x: P.x, y: P.y, oil: P.oil, dread: P.dread, debt: debt(), sv: sv, crates: R && R.crates.map(function (c) { return [c.tx, c.ty]; }), foes: R && R.foes.map(function (f) { return [Math.round(f.x), Math.round(f.y), f.st]; }), toast: toast.text, dead: deadMsg }; },
    warp: function (key, tx, ty) { loadRoom(key); P.x = tx * T + 8; P.y = ty * T + 8; entry.x = P.x; entry.y = P.y; }, tile: function (x, y) { return tile(x, y); }, blocked: function (x, y) { return blocked(x, y); }, room: function () { return R; } };
  requestAnimationFrame(frame);
})();
