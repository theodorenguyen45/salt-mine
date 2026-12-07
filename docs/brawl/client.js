/* Salt Brawl client. The server runs the match; this predicts your own movement, draws, and sends input. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var COLORS = ['#7c5cff', '#22d3ee', '#ff5d8f', '#ffb347', '#6fd08c', '#f472b6', '#60a5fa', '#facc15'];
  var UPS = ['pow', 'rapid', 'haste', 'vigor', 'multi'];
  var UP = {
    pow: { name: 'Power', c: '#ff5d8f', d: 'M13 2 4 14h6l-1 8 9-12h-6z', fill: 1 },
    rapid: { name: 'Rapid', c: '#ffb347', d: 'M4 6l6 6-6 6M12 6l6 6-6 6' },
    haste: { name: 'Haste', c: '#22d3ee', d: 'M3 12h13M11 6l6 6-6 6M3 7h5M3 17h5' },
    vigor: { name: 'Vigor', c: '#6fd08c', d: 'M12 21s-7-4.6-9.3-9.2C1 8.3 3 4.5 6.6 4.5c2 0 3.6 1 5.4 3 1.8-2 3.4-3 5.4-3C21 4.5 23 8.3 21.3 11.8 19 16.4 12 21 12 21z', fill: 1 },
    multi: { name: 'Split', c: '#a78bfa', d: 'M5 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM19 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', fill: 1 }
  };
  var PHASE = { lobby: 'Lobby', hunt: 'Hunt', ready: 'Get ready', brawl: 'Brawl', result: 'Results' };
  var $ = function (id) { return document.getElementById(id); };
  var qs = new URLSearchParams(location.search);
  var SERVER = qs.get('server') || window.BRAWL_SERVER, HTTP = SERVER.replace(/^ws/, 'http');
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  var token = qs.get('token') || store.get('brawl.token');
  if (!token) token = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  store.set('brawl.token', token);
  var myColor = +(store.get('brawl.color') || Math.floor(Math.random() * COLORS.length));

  /* ---------- sound ---------- */
  var ac = null;
  function beep(f, d, type, vol, slide) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      var o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime;
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f, at);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + d);
      g.gain.setValueAtTime(vol || 0.04, at); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + d);
    } catch (e) { /* no audio */ }
  }

  /* ---------- home screen ---------- */
  var nameEl = $('name'), errEl = $('err');
  nameEl.value = qs.get('name') || store.get('brawl.name') || '';
  COLORS.forEach(function (c, i) {
    var b = document.createElement('button'); b.style.setProperty('--c', c); b.setAttribute('aria-label', 'Colour ' + (i + 1));
    b.onclick = function () { myColor = i; store.set('brawl.color', i); paintSwatches(); };
    $('swatches').appendChild(b);
  });
  function paintSwatches() { [].forEach.call($('swatches').children, function (b, i) { b.className = i === myColor ? 'on' : ''; }); }
  paintSwatches();
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var roomList = [];
  function loadHome() {
    loadShop();
    fetch(HTTP + '/rooms').then(function (r) { return r.json(); }).then(function (d) {
      roomList = d.rooms;
      $('rooms').innerHTML = d.rooms.map(function (r) {
        var live = r.phase !== 'lobby';
        return '<button class="room" data-room="' + esc(r.room) + '"><div class="n">' + esc(r.room) + '</div><div class="m">' + esc(r.map) + '</div>' +
          '<div class="s"><span><span class="dot' + (live ? ' live' : '') + '"></span>' + (live ? 'In a match' : 'Open') + '</span><span>' + r.players + '/' + d.max + '</span></div></button>';
      }).join('');
      [].forEach.call($('rooms').children, function (b) { b.onclick = function () { join(b.getAttribute('data-room')); }; });
    }).catch(function () { $('rooms').innerHTML = '<div class="label">Could not reach the server.</div>'; });
    fetch(HTTP + '/top').then(function (r) { return r.json(); }).then(function (d) {
      if (d.top && d.top.length) $('top10').innerHTML = d.top.map(function (r) { return '<li><span>' + esc(r.name) + '</span><span>' + r.trophies + '</span></li>'; }).join('');
    }).catch(function () {});
  }
  var shop = null, you = null, shopMsg = '';
  function post(path) { return fetch(HTTP + path, { method: 'POST' }).then(function (r) { return r.json(); }); }
  function loadShop() {
    fetch(HTTP + '/me?token=' + encodeURIComponent(token)).then(function (r) { return r.json(); }).then(function (d) { if (d.skins) { shop = d; showYou(d.you); } }).catch(function () {});
  }
  function paintShop() {
    if (!shop || !you) return;
    $('bal').innerHTML = '<span class="coin">' + you.coins + ' coins</span><span class="gem">' + you.gems + ' gems</span>';
    $('skins').innerHTML = shop.skins.map(function (k, i) {
      var has = you.skins.indexOf(i) >= 0, on = you.skin === i, price = k.gems ? k.gems + ' gems' : k.coins + ' coins';
      return '<div class="skin' + (on ? ' on' : '') + (k.gems ? ' prem' : '') + '"><canvas width="144" height="144" data-skin="' + i + '"></canvas><b>' + esc(k.n) + '</b>' +
        (on ? '<span class="label">Wearing</span>' : has ? '<button class="btn ghost small" data-equip="' + i + '">Wear</button>' : '<button class="btn small' + (k.gems ? ' gemb' : '') + '" data-buy="' + i + '">' + price + '</button>') + '</div>';
    }).join('');
    $('packs').innerHTML = shop.packs.map(function (k) { return '<button class="btn ghost small" data-pack="' + k.id + '">' + esc(k.n) + ' · $' + (k.cents / 100).toFixed(2) + '</button>'; }).join('');
    $('shopmsg').textContent = shopMsg;
    [].forEach.call($('skins').querySelectorAll('button'), function (b) {
      b.onclick = function () {
        var buy = b.getAttribute('data-buy'), id = buy || b.getAttribute('data-equip');
        post((buy ? '/buy' : '/equip') + '?token=' + encodeURIComponent(token) + '&skin=' + id).then(function (d) {
          shopMsg = d.error || (buy ? 'Bought. You are wearing it now.' : ''); if (d.you) { beep(660, 0.08); beep(990, 0.14); showYou(d.you); } else paintShop();
        }).catch(function () { shopMsg = 'Could not reach the server.'; paintShop(); });
      };
    });
    [].forEach.call($('packs').children, function (b) {
      b.onclick = function () {
        post('/checkout?token=' + encodeURIComponent(token) + '&pack=' + b.getAttribute('data-pack')).then(function (d) { if (d.url) location.href = d.url; else { shopMsg = d.error || 'Could not start the purchase.'; paintShop(); } })
          .catch(function () { shopMsg = 'Could not reach the server.'; paintShop(); });
      };
    });
  }
  function paintPreviews() {
    var list = $('skins').querySelectorAll('canvas');
    for (var i = 0; i < list.length; i++) { var g = list[i].getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 144, 144); g.setTransform(3.4, 0, 0, 3.4, 0, 0); body(g, +list[i].getAttribute('data-skin'), 19, 25, 0.5, COLORS[myColor], t, false); }
  }
  function showYou(y) { if (!y) return; you = y; paintShop(); $('st-tr').textContent = y.trophies; $('st-w').textContent = y.wins; $('st-m').textContent = y.matches; }
  $('refresh').onclick = loadHome;
  if (qs.get('bought')) shopMsg = 'Thanks! Your gems arrive within a few seconds. Press Refresh if you do not see them.';
  $('quick').onclick = function () {
    var open = roomList.filter(function (r) { return r.players < 8; }).sort(function (a, b) { return (a.phase !== 'lobby') - (b.phase !== 'lobby') || b.players - a.players; })[0];
    join(open ? open.room : 'Quarry');
  };
  $('private').onclick = function () { join('P-' + Math.random().toString(36).slice(2, 7).toUpperCase()); };

  /* ---------- state ---------- */
  var ws = null, live = false, room = '', map = null, myId = 0, phase = 'lobby', left = 0, ring = 0, t = 0, shake = 0;
  var me = { x: 0, y: 0, aim: 0, alive: 1, dashT: 0, dashCd: 0, vx: 0, vy: 0, fireAnim: 0 };
  var roster = {}, ents = {}, mobs = {}, shots = {}, drops = [], parts = [], nums = [];
  var keys = {}, mouse = { x: 480, y: 272, down: false }, wantDash = false, sentAt = 0;
  var cv = $('c'), ctx = cv.getContext('2d'), scale = 1, dpr = 1, floor = null;

  function join(r) {
    var n = nameEl.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 12);
    if (!n) { errEl.textContent = 'Pick a name first: letters and numbers.'; nameEl.focus(); return; }
    nameEl.value = n; store.set('brawl.name', n); errEl.textContent = 'Joining ' + r + '...'; beep(520, 0.06);
    room = r;
    var sock = new WebSocket(SERVER + '/ws?room=' + encodeURIComponent(r) + '&token=' + encodeURIComponent(token) + '&name=' + encodeURIComponent(n) + '&color=' + myColor + (qs.get('fast') ? '&fast=1' : ''));
    ws = sock;
    sock.onmessage = function (e) { if (sock === ws) onMsg(JSON.parse(e.data)); };
    sock.onclose = function () { if (sock !== ws) return; var was = live; live = false; ws = null; home(was ? 'Connection lost.' : 'Could not join that room. It may be full.'); };
  }
  function home(msg) {
    $('game').style.display = 'none'; $('home').style.display = 'block'; errEl.textContent = msg || '';
    history.replaceState(null, '', location.pathname + (qs.get('server') ? '?server=' + encodeURIComponent(qs.get('server')) : ''));
    loadHome();
  }
  $('leave').onclick = function () { var s = ws; ws = null; live = false; if (s) s.close(); home(''); };
  $('start').onclick = function () { send({ t: 'start' }); };
  $('copy').onclick = function () {
    var url = location.origin + location.pathname + '?room=' + encodeURIComponent(room);
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Invite link copied'); }, function () { toast(url); }); else toast(url);
  };
  function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
  var toastT = 0;
  function toast(s) { $('toast').textContent = s; $('toast').className = 'hud panel show'; toastT = 2.4; }
  var bannerT = 0;
  function banner(h, p, c) { var b = $('banner'); b.firstElementChild.textContent = h; b.firstElementChild.style.color = c || '#fff'; b.lastElementChild.textContent = p || ''; b.className = 'hud show'; bannerT = 2.2; }

  function setMap(m) { map = m; floor = null; }
  function setPhase(ph, ms) {
    var prev = phase; phase = ph; left = ms || 0;
    $('ph-name').textContent = PHASE[ph] || ph;
    $('lobbybar').style.display = ph === 'lobby' ? 'flex' : 'none';
    if (ph !== 'result') $('result').style.display = 'none';
    if (ph === prev) return;
    if (ph === 'hunt') { banner('HUNT', 'Shoot the monsters. Grab what they drop.', '#6fd08c'); beep(392, 0.15); beep(523, 0.2, 'triangle', 0.04, 784); }
    else if (ph === 'ready') { banner('GET READY', 'Next: everyone against everyone.', '#ffb347'); beep(330, 0.3); }
    else if (ph === 'brawl') { banner('BRAWL!', 'Last one standing wins. Stay inside the ring.', '#ff5d6c'); beep(196, 0.4, 'sawtooth', 0.06, 392); }
  }
  function onMsg(m) {
    var i, o, a;
    if (m.t === 'hi') {
      live = true; myId = m.id; me.x = m.x; me.y = m.y; me.alive = 1; setMap(m.map); roster = {}; ents = {}; mobs = {}; shots = {}; drops = []; parts = []; nums = [];
      $('home').style.display = 'none'; $('game').style.display = 'block'; $('roomtag').textContent = m.room; errEl.textContent = '';
      $('lobbyhint').textContent = 'Empty seats are filled with bots, so you can start alone. Friends can join with the invite link.';
      history.replaceState(null, '', location.pathname + '?room=' + encodeURIComponent(m.room) + (qs.get('server') ? '&server=' + encodeURIComponent(qs.get('server')) : ''));
      showYou(m.you); phase = ''; setPhase(m.phase, m.left); resize();
      if (m.phase !== 'lobby' && m.phase !== 'result') toast('Match in progress. You are in the next one.');
    } else if (m.t === 'ro') {
      roster = {}; for (i = 0; i < m.list.length; i++) roster[m.list[i].id] = m.list[i];
      for (o in ents) if (!roster[o]) delete ents[o];
      paintChips();
    } else if (m.t === 'ph') setPhase(m.phase, m.left);
    else if (m.t === 'map') setMap(m.map);
    else if (m.t === 'tp') { me.x = m.x; me.y = m.y; me.dashT = 0; }
    else if (m.t === 'you') showYou(m.you);
    else if (m.t === 'res') showResult(m.list);
    else if (m.t === 's') {
      left = m.l; ring = m.r;
      for (i = 0; i < m.p.length; i++) {
        a = m.p[i]; o = ents[a[0]] || (ents[a[0]] = { x: a[1], y: a[2], aim: 0 });
        o.tx = a[1]; o.ty = a[2]; o.ta = a[3] / 100; o.hp = a[4]; o.mhp = a[5]; o.alive = a[6]; o.kills = a[7];
        if (a[0] === myId) me.alive = a[6];
      }
      var seen = {};
      for (i = 0; i < m.m.length; i++) { a = m.m[i]; seen[a[0]] = 1; o = mobs[a[0]] || (mobs[a[0]] = { x: a[2], y: a[3], k: a[1], w: Math.random() * 9, born: t }); o.tx = a[2]; o.ty = a[3]; o.hp = a[4]; }
      for (o in mobs) if (!seen[o]) delete mobs[o];
      seen = {};
      for (i = 0; i < m.b.length; i++) { a = m.b[i]; seen[a[0]] = 1; o = shots[a[0]]; if (!o) { o = shots[a[0]] = { x: a[1], y: a[2], px: a[1], py: a[2], o: a[3] }; if (a[3] === myId) beep(880, 0.04, 'square', 0.015, 440); } o.tx = a[1]; o.ty = a[2]; }
      for (o in shots) if (!seen[o]) delete shots[o];
      drops = m.d;
      if (m.e) for (i = 0; i < m.e.length; i++) fxEvent(m.e[i]);
      paintBoard();
    }
  }
  function colorOf(id) { return roster[id] ? COLORS[roster[id].c] : '#fff'; }
  function burst(x, y, c, n, sp) { for (var i = 0; i < n; i++) { var a = Math.random() * TAU, v = (sp || 120) * (0.3 + Math.random()); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.5, m: 0.5, c: c, r: 2 + Math.random() * 2.5 }); } }
  function fxEvent(e) {
    if (e.k === 'hit') { nums.push({ x: e.x, y: e.y - 16, s: String(e.n), c: e.id ? '#ff5d6c' : '#fff', l: 0.7 }); burst(e.x, e.y, e.id ? colorOf(e.id) : '#fff', 4, 90); if (e.id === myId) { shake = 7; beep(150, 0.18, 'sawtooth', 0.06, 70); } else if (e.o === myId) beep(620, 0.04, 'square', 0.02, 300); }
    else if (e.k === 'pop') { burst(e.x, e.y, e.m ? '#ff7b54' : '#c084fc', 16, 170); beep(260, 0.16, 'sawtooth', 0.04, 60); }
    else if (e.k === 'puff') burst(e.x, e.y, colorOf(e.o), 3, 60);
    else if (e.k === 'pick') { burst(e.x, e.y, UP[e.u].c, 12, 130); if (e.id === myId) { toast('+ ' + UP[e.u].name); beep(660, 0.08); beep(990, 0.14, 'triangle', 0.04); } }
    else if (e.k === 'ko') {
      burst(e.x, e.y, colorOf(e.id), 26, 240); shake = Math.max(shake, 5); beep(110, 0.4, 'sawtooth', 0.06, 40);
      if (phase === 'brawl' && roster[e.id]) toast(roster[e.id].n + (e.by && roster[e.by] ? ' was knocked out by ' + roster[e.by].n : ' was caught outside the ring'));
      if (e.id === myId && phase === 'hunt') toast('Down. You drop an upgrade and get back up in a moment.');
    }
  }

  /* ---------- HUD ---------- */
  function svg(u) { var p = UP[u]; return '<svg viewBox="0 0 24 24" fill="' + (p.fill ? 'currentColor' : 'none') + '" stroke="' + (p.fill ? 'none' : 'currentColor') + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + p.d + '"/></svg>'; }
  function paintChips() {
    var u = roster[myId] ? roster[myId].u : {};
    $('chips').innerHTML = UPS.map(function (k) { return '<div class="chip' + (u[k] ? ' has' : '') + '" style="--c:' + UP[k].c + '">' + svg(k) + UP[k].name + ' <em>' + (u[k] || 0) + '</em></div>'; }).join('') + '<div id="dash" title="Dash"><b id="dashfill"></b></div>';
  }
  var boardAt = 0;
  function paintBoard() {
    if (t - boardAt < 0.2) return; boardAt = t;
    var ids = Object.keys(roster).sort(function (a, b) { var A = ents[a] || {}, B = ents[b] || {}; return (B.alive === 1) - (A.alive === 1) || (B.kills || 0) - (A.kills || 0); });
    $('board').innerHTML = ids.map(function (id) {
      var r = roster[id], e = ents[id] || { hp: 100, mhp: 100, alive: 1, kills: 0 }, n = UPS.reduce(function (s, k) { return s + (r.u[k] || 0); }, 0);
      return '<div class="p' + (+id === myId ? ' me' : '') + (e.alive !== 1 && phase === 'brawl' ? ' out' : '') + '" style="--c:' + COLORS[r.c] + '"><i></i><span>' + esc(r.n) + (r.b ? ' <small>bot</small>' : '') + '</span><small>' +
        (phase === 'brawl' || phase === 'result' ? e.kills + ' KO' : n + ' up') + '</small><div class="hp"><b style="width:' + Math.round(100 * e.hp / (e.mhp || 100)) + '%"></b></div></div>';
    }).join('');
  }
  function showResult(list) {
    var mine = list.filter(function (r) { return r.id === myId; })[0];
    $('result').innerHTML = '<h3>' + (mine && mine.place === 1 ? 'You won' : esc(list[0].n) + ' wins') + '</h3><div class="label" style="margin-bottom:10px">' + (mine ? 'You placed ' + mine.place + ' of ' + list.length + '  ·  +' + mine.tr + ' trophies  ·  +' + mine.coins + ' coins' : 'You watched this one') + '</div>' +
      list.map(function (r) { return '<div class="p' + (r.id === myId ? ' me' : '') + '" style="--c:' + COLORS[r.c] + '"><b>' + r.place + '</b><i></i><span>' + esc(r.n) + (r.b ? ' <small>bot</small>' : '') + '</span><small>' + r.kills + ' KO</small></div>'; }).join('') +
      '<div class="label" style="margin-top:12px">Next match starts from the lobby</div>';
    $('result').style.display = 'block';
    if (mine && mine.place === 1) { beep(523, 0.15); beep(659, 0.15, 'triangle', 0.05); beep(784, 0.4, 'triangle', 0.05); }
  }

  /* ---------- input ---------- */
  var MOVE = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' };
  window.addEventListener('keydown', function (e) {
    if (document.activeElement === nameEl) { if (e.key === 'Enter') $('quick').click(); return; }
    if (!live) return;
    if (MOVE[e.key]) { keys[MOVE[e.key]] = true; e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'Shift') { wantDash = true; e.preventDefault(); }
    else if (e.key === 'Enter' && phase === 'lobby') send({ t: 'start' });
  });
  window.addEventListener('keyup', function (e) { if (MOVE[e.key]) keys[MOVE[e.key]] = false; });
  window.addEventListener('blur', function () { keys = {}; mouse.down = false; });
  function point(e) { var r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / scale; mouse.y = (e.clientY - r.top) / scale; }
  cv.addEventListener('mousemove', point);
  cv.addEventListener('mousedown', function (e) { point(e); mouse.down = true; e.preventDefault(); });
  window.addEventListener('mouseup', function () { mouse.down = false; });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------- world ---------- */
  function solid(x, y) { var tx = Math.floor(x / map.tile), ty = Math.floor(y / map.tile); return ty < 0 || tx < 0 || ty >= map.rows.length || tx >= map.rows[0].length || map.rows[ty][tx] === '#'; }
  function free(x, y) { return !solid(x - 10, y - 10) && !solid(x + 10, y - 10) && !solid(x - 10, y + 10) && !solid(x + 10, y + 10); }
  function resize() {
    if (!map) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    scale = Math.min((window.innerWidth - 24) / map.w, (window.innerHeight - 24) / map.h);
    cv.style.width = Math.floor(map.w * scale) + 'px'; cv.style.height = Math.floor(map.h * scale) + 'px';
    cv.width = Math.floor(map.w * scale * dpr); cv.height = Math.floor(map.h * scale * dpr); floor = null;
  }
  window.addEventListener('resize', resize);

  function update(dt) {
    t += dt;
    var id, o, i, k = Math.min(1, dt * 14);
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').className = 'hud panel'; }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').className = 'hud'; }
    if (shake > 0) shake = Math.max(0, shake - dt * 22);
    for (i = parts.length - 1; i >= 0; i--) { o = parts[i]; o.l -= dt; o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= 0.92; o.vy *= 0.92; if (o.l <= 0) parts.splice(i, 1); }
    for (i = nums.length - 1; i >= 0; i--) { nums[i].l -= dt; nums[i].y -= 30 * dt; if (nums[i].l <= 0) nums.splice(i, 1); }
    for (id in ents) { o = ents[id]; if (+id === myId && me.alive === 1) continue; o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; var da = ((o.ta - o.aim + Math.PI * 3) % TAU) - Math.PI; o.aim += da * k; }
    for (id in mobs) { o = mobs[id]; o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.w += dt * 6; }
    for (id in shots) { o = shots[id]; o.px = o.x; o.py = o.y; o.x += (o.tx - o.x) * Math.min(1, dt * 30); o.y += (o.ty - o.y) * Math.min(1, dt * 30); }
    if (!live || !map) return;

    me.aim = Math.atan2(mouse.y - me.y, mouse.x - me.x);
    if (me.dashCd > 0) me.dashCd -= dt;
    if (me.dashT > 0) me.dashT -= dt;
    var dashed = false;
    if (me.alive === 1) {
      var ix = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), iy = (keys.d ? 1 : 0) - (keys.u ? 1 : 0), l = Math.hypot(ix, iy);
      if (wantDash && me.dashCd <= 0 && l) { me.dashT = 0.2; me.dashCd = 2.5; dashed = true; burst(me.x, me.y, colorOf(myId), 10, 100); beep(300, 0.12, 'sine', 0.04, 900); }
      if (l) {
        var up = roster[myId] ? roster[myId].u : { haste: 0 }, sp = (150 + 12 * (up.haste || 0)) * (me.dashT > 0 ? 3.2 : 1) * dt;
        var nx = me.x + ix / l * sp, ny = me.y + iy / l * sp;
        if (free(nx, me.y)) me.x = nx;
        if (free(me.x, ny)) me.y = ny;
        if (me.dashT > 0) parts.push({ x: me.x, y: me.y, vx: 0, vy: 0, l: 0.25, m: 0.25, c: colorOf(myId), r: 9 });
      }
      o = ents[myId]; if (o) { o.x = me.x; o.y = me.y; o.aim = me.aim; }
    } else { o = ents[myId]; if (o) { me.x = o.tx; me.y = o.ty; } }
    wantDash = false;
    var df = $('dashfill'); if (df) df.style.width = Math.round(100 * (1 - Math.max(0, me.dashCd) / 2.5)) + '%';
    $('ph-time').textContent = left > 0 ? Math.ceil(left / 1000) + 's' : phase === 'brawl' ? (Object.keys(ents).filter(function (e) { return ents[e].alive === 1; }).length + ' left') : '';
    if (dashed || t - sentAt > 0.08) { sentAt = t; send({ t: 'i', x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, a: Math.round(me.aim * 100) / 100, f: mouse.down ? 1 : 0, d: dashed ? 1 : 0 }); }
  }

  /* ---------- drawing ---------- */
  function wallAt(tx, ty) { return ty < 0 || tx < 0 || ty >= map.rows.length || tx >= map.rows[0].length || map.rows[ty][tx] === '#'; }
  function buildFloor() {
    floor = document.createElement('canvas'); floor.width = cv.width; floor.height = cv.height;
    var f = floor.getContext('2d'), T = map.tile, x, y;
    f.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    var g = f.createRadialGradient(map.w / 2, map.h / 2, 60, map.w / 2, map.h / 2, map.w * 0.62);
    g.addColorStop(0, '#1b2238'); g.addColorStop(1, '#10141f'); f.fillStyle = g; f.fillRect(0, 0, map.w, map.h);
    f.fillStyle = 'rgba(255,255,255,.035)';
    for (y = 1; y < map.rows.length; y++) for (x = 1; x < map.rows[0].length; x++) { f.beginPath(); f.arc(x * T, y * T, 1.4, 0, TAU); f.fill(); }
    for (var pass = 0; pass < 2; pass++) for (y = 0; y < map.rows.length; y++) for (x = 0; x < map.rows[0].length; x++) {
      if (map.rows[y][x] !== '#') continue;
      var R = 9, rad = [!wallAt(x - 1, y) && !wallAt(x, y - 1) ? R : 0, !wallAt(x + 1, y) && !wallAt(x, y - 1) ? R : 0, !wallAt(x + 1, y) && !wallAt(x, y + 1) ? R : 0, !wallAt(x - 1, y) && !wallAt(x, y + 1) ? R : 0];
      f.beginPath();
      if (pass === 0) { f.fillStyle = 'rgba(0,0,0,.42)'; f.roundRect(x * T, y * T + 7, T, T, rad); f.fill(); }
      else {
        var wg = f.createLinearGradient(0, y * T, 0, y * T + T); wg.addColorStop(0, '#3a4468'); wg.addColorStop(1, '#2a3252');
        f.fillStyle = wg; f.roundRect(x * T - 0.3, y * T - 0.3, T + 0.6, T + 0.6, rad); f.fill();
        if (!wallAt(x, y - 1)) { f.fillStyle = 'rgba(255,255,255,.13)'; f.fillRect(x * T + (rad[0] ? 6 : 0), y * T, T - (rad[0] ? 6 : 0) - (rad[1] ? 6 : 0), 2); }
      }
    }
  }
  var paths = {};
  function icon(u, x, y, s) {
    var p = UP[u]; paths[u] = paths[u] || new Path2D(p.d);
    ctx.save(); ctx.translate(x - 12 * s, y - 12 * s); ctx.scale(s, s);
    if (p.fill) { ctx.fillStyle = '#0b0f1a'; ctx.fill(paths[u]); } else { ctx.strokeStyle = '#0b0f1a'; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(paths[u]); }
    ctx.restore();
  }
  /* One function draws a miner in any skin, for the arena and for the locker previews. */
  function body(g, skin, x, y, aim, c, tt, mine) {
    var ex = Math.cos(aim), ey = Math.sin(aim), i, gr;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y + 11, 12, 5, 0, 0, TAU); g.fill();
    g.save(); g.translate(x, y); g.rotate(aim);
    g.fillStyle = '#d7dcea'; g.beginPath(); g.roundRect(6, -3.5, 14, 7, 3); g.fill();
    g.fillStyle = '#7d869e'; g.fillRect(16, -3.5, 4, 7);
    g.restore();
    if (skin === 7) {
      for (i = 0; i < 6; i++) { var fy = (tt * 1.7 + i * 0.17) % 1; g.globalAlpha = (1 - fy) * 0.85; g.fillStyle = i % 2 ? '#ffb347' : '#ff5d2e'; g.beginPath(); g.arc(x + Math.sin(tt * 7 + i * 1.9) * 8, y - 7 - fy * 17, 4.5 * (1 - fy) + 1, 0, TAU); g.fill(); }
      g.globalAlpha = 1; gr = g.createRadialGradient(x, y + 3, 1, x, y, 13); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.5, '#ffb347'); gr.addColorStop(1, '#ff4d2e'); g.shadowColor = '#ff7b2e'; g.shadowBlur = 18;
    } else if (skin === 8) { gr = g.createRadialGradient(x - 4, y - 5, 1, x, y, 13); gr.addColorStop(0, '#c4b5fd'); gr.addColorStop(0.45, '#5b21b6'); gr.addColorStop(1, '#0f0a2e'); g.shadowColor = '#a78bfa'; g.shadowBlur = 16; }
    else if (skin === 6) { gr = g.createRadialGradient(x - 4, y - 5, 2, x, y, 14); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#cfd9ff'); g.shadowColor = c; g.shadowBlur = 16; g.globalAlpha = 0.8; }
    else { gr = g.createRadialGradient(x - 4, y - 5, 2, x, y, 13); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, c); gr.addColorStop(1, c); }
    g.fillStyle = gr; g.beginPath();
    if (skin === 4) g.roundRect(x - 11.5, y - 11.5, 23, 23, 6);
    else if (skin === 6) { g.arc(x, y - 1, 12, Math.PI, 0); for (i = 0; i <= 6; i++) g.lineTo(x + 12 - i * 4, y + (i % 2 ? 9 : 13) + Math.sin(tt * 6 + i) * 1.2); g.closePath(); }
    else g.arc(x, y, 12, 0, TAU);
    g.fill(); g.shadowBlur = 0;
    g.lineWidth = 2.5; g.strokeStyle = mine ? '#fff' : skin >= 6 ? c : 'rgba(0,0,0,.35)'; g.stroke(); g.globalAlpha = 1;
    if (skin === 8) { g.fillStyle = '#fff'; for (i = 0; i < 6; i++) { g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(tt * 3 + i * 1.3)); g.beginPath(); g.arc(x + Math.cos(i * 2.4) * (3 + i * 1.3), y + Math.sin(i * 2.4) * (3 + i * 1.3), 0.9, 0, TAU); g.fill(); } g.globalAlpha = 1; }
    g.save(); g.translate(x, y); g.rotate(aim);
    if (skin === 1) { g.save(); g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.clip(); g.fillStyle = '#141824'; g.fillRect(1.5, -12, 7.5, 24); g.restore(); }
    if (skin === 4) { g.fillStyle = '#0b0f1a'; g.beginPath(); g.roundRect(2, -8, 7.5, 16, 3); g.fill(); }
    g.fillStyle = skin === 1 || skin === 8 ? '#fff' : skin === 4 ? '#22d3ee' : '#0b0f1a';
    g.beginPath(); g.arc(5, 3.6, skin === 4 ? 1.7 : 2, 0, TAU); g.arc(5, -3.6, skin === 4 ? 1.7 : 2, 0, TAU); g.fill();
    g.restore();
    if (skin === 2) { g.strokeStyle = '#ffe066'; g.lineWidth = 2.5; g.shadowColor = '#ffe066'; g.shadowBlur = 10; g.beginPath(); g.ellipse(x, y - 16 + Math.sin(tt * 3) * 1.2, 9, 3.2, 0, 0, TAU); g.stroke(); g.shadowBlur = 0; }
    if (skin === 3) { g.fillStyle = '#f4ead5'; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.2; for (i = -1; i <= 1; i += 2) { g.beginPath(); g.moveTo(x + i * 10.5, y - 6); g.lineTo(x + i * 14, y - 19); g.lineTo(x + i * 4, y - 11); g.closePath(); g.fill(); g.stroke(); } }
    if (skin === 4) { g.strokeStyle = '#9aa3bd'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x, y - 18); g.stroke(); g.fillStyle = '#22d3ee'; g.shadowColor = '#22d3ee'; g.shadowBlur = 8; g.beginPath(); g.arc(x, y - 19, 2.4, 0, TAU); g.fill(); g.shadowBlur = 0; }
    if (skin === 5) { g.fillStyle = '#ffd23f'; g.strokeStyle = '#a8760a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 8, y - 10); g.lineTo(x - 9.5, y - 20); g.lineTo(x - 4, y - 15); g.lineTo(x, y - 22); g.lineTo(x + 4, y - 15); g.lineTo(x + 9.5, y - 20); g.lineTo(x + 8, y - 10); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#ff5d8f'; g.beginPath(); g.arc(x, y - 13.5, 1.6, 0, TAU); g.fill(); }
  }
  var LIFT = [0, 0, 8, 9, 9, 11, 0, 6, 0];
  function drawPlayer(id, o) {
    var r = roster[id]; if (!r || o.alive !== 1) return;
    var x = o.x, mine = +id === myId, skin = r.s || 0, y = o.y;
    body(ctx, skin, x, y, o.aim, COLORS[r.c], t, mine);
    y -= LIFT[skin] || 0;
    ctx.font = '700 11px Inter, ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var w = ctx.measureText(r.n).width + 12;
    ctx.fillStyle = 'rgba(8,11,20,.72)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 36, w, 15, 7.5); ctx.fill();
    ctx.fillStyle = mine ? '#fff' : '#cfd5e6'; ctx.fillText(r.n, x, y - 28);
    ctx.fillStyle = 'rgba(8,11,20,.72)'; ctx.beginPath(); ctx.roundRect(x - 16, y - 19, 32, 5, 2.5); ctx.fill();
    var f = Math.max(0, o.hp / (o.mhp || 100));
    ctx.fillStyle = f > 0.5 ? '#6fd08c' : f > 0.25 ? '#ffb347' : '#ff5d6c'; ctx.beginPath(); ctx.roundRect(x - 15, y - 18, 30 * f, 3, 1.5); ctx.fill();
  }
  function draw() {
    if (!map || !live) return;
    if (!floor) buildFloor();
    var id, o, i, s = scale * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(floor, 0, 0);
    ctx.setTransform(s, 0, 0, s, (Math.random() - 0.5) * shake * s, (Math.random() - 0.5) * shake * s);

    for (i = 0; i < drops.length; i++) {
      var d = drops[i], u = UPS[d[1]], by = Math.sin(t * 4 + d[0]) * 3;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(d[2], d[3] + 13, 9, 3.5, 0, 0, TAU); ctx.fill();
      ctx.shadowColor = UP[u].c; ctx.shadowBlur = 16; ctx.fillStyle = UP[u].c; ctx.beginPath(); ctx.arc(d[2], d[3] + by, 11, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
      icon(u, d[2], d[3] + by, 0.62);
    }
    for (id in mobs) {
      o = mobs[id]; var big = o.k === 1, r = big ? 17 : 12, grow = Math.min(1, (t - o.born) * 5), wob = Math.sin(o.w) * 1.5;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(o.x, o.y + r - 1, r, r * 0.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = big ? '#ff7b54' : '#c084fc'; ctx.beginPath();
      for (var k2 = 0; k2 < (big ? 6 : 9); k2++) { var an = k2 / (big ? 6 : 9) * TAU + o.w * (big ? 0.1 : 0.25), rr = (r + (k2 % 2 ? 3 : -1) + wob) * grow; ctx.lineTo(o.x + Math.cos(an) * rr, o.y + Math.sin(an) * rr); }
      ctx.closePath(); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.stroke();
      ctx.fillStyle = '#0b0f1a'; ctx.beginPath(); ctx.arc(o.x - r * 0.3, o.y - 2, r * 0.17, 0, TAU); ctx.arc(o.x + r * 0.3, o.y - 2, r * 0.17, 0, TAU); ctx.fill();
      var full = big ? 95 : 30;
      if (o.hp < full) { ctx.fillStyle = 'rgba(8,11,20,.7)'; ctx.fillRect(o.x - 14, o.y - r - 9, 28, 4); ctx.fillStyle = '#ff5d6c'; ctx.fillRect(o.x - 13, o.y - r - 8, 26 * Math.max(0, o.hp / full), 2); }
    }
    for (i = 0; i < parts.length; i++) { o = parts[i]; ctx.globalAlpha = Math.max(0, o.l / o.m) * 0.9; ctx.fillStyle = o.c; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (o.l / o.m), 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (id in ents) drawPlayer(id, ents[id]);
    for (id in shots) {
      o = shots[id]; var c = colorOf(o.o);
      ctx.strokeStyle = c; ctx.globalAlpha = 0.5; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(o.x - (o.x - o.px) * 3, o.y - (o.y - o.py) * 3); ctx.lineTo(o.x, o.y); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.shadowColor = c; ctx.shadowBlur = 14; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(o.x, o.y, 4, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    }
    if (phase === 'brawl' && ring > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, map.w, map.h); ctx.arc(map.w / 2, map.h / 2, ring, 0, TAU, true);
      ctx.fillStyle = 'rgba(255,60,80,.2)'; ctx.fill('evenodd'); ctx.restore();
      ctx.strokeStyle = 'rgba(255,93,108,.9)'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 30; ctx.beginPath(); ctx.arc(map.w / 2, map.h / 2, ring, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.font = '800 15px Inter, ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (i = 0; i < nums.length; i++) { o = nums[i]; ctx.globalAlpha = Math.min(1, o.l * 3); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,11,20,.8)'; ctx.strokeText(o.s, o.x, o.y); ctx.fillStyle = o.c; ctx.fillText(o.s, o.x, o.y); }
    ctx.globalAlpha = 1;
    if (me.alive !== 1) {
      ctx.fillStyle = 'rgba(8,11,20,.45)'; ctx.fillRect(0, 0, map.w, map.h);
      ctx.fillStyle = '#fff'; ctx.font = '800 22px Inter, ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(me.alive === 2 ? 'Match in progress. You join the next one.' : phase === 'hunt' ? 'Getting back up...' : 'Knocked out. Watching.', map.w / 2, map.h - 60);
    }
  }

  var last = performance.now();
  function frame(now) { var dt = Math.min(0.05, (now - last) / 1000); last = now; update(dt); draw(); if (!live) paintPreviews(); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
  window.BRAWL = { me: me, keys: keys, mouse: mouse, send: send, join: join, dash: function () { wantDash = true; },
    shop: function () { return { you: you, shop: shop, msg: shopMsg }; }, state: function () { return { live: live, room: room, phase: phase, left: left, ring: ring, id: myId, alive: me.alive, x: me.x, y: me.y, roster: roster, ents: ents, mobs: Object.keys(mobs).map(function (k) { return [mobs[k].tx, mobs[k].ty, mobs[k].hp]; }), drops: drops, shots: Object.keys(shots).length, map: map && map.name, result: $('result').style.display === 'block' ? $('result').textContent : '' }; } };
  loadHome();
  if (qs.get('room') && nameEl.value) join(qs.get('room'));
  else if (qs.get('room')) errEl.textContent = 'Pick a name, then you will join room ' + qs.get('room') + '.';
  if (qs.get('room') && !nameEl.value) $('quick').onclick = function () { join(qs.get('room')); };
})();
