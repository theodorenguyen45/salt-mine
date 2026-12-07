/* Salt Brawl client. The server runs the match; this predicts your own movement, draws, and sends input. */
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var COLORS = ['#7c5cff', '#22d3ee', '#ff5d8f', '#ffb347', '#6fd08c', '#f472b6', '#60a5fa', '#facc15'];
  var UPS = ['pow', 'rapid', 'haste', 'vigor', 'reach'];
  var CLS = [{ n: 'Bruiser', role: 'Tough. Wide hammer swings.', sk: 'Slam', skd: 'Smash everything around you and brace for impact.', sp: 145, skcd: 8, range: 58, arc: 1.9 },
    { n: 'Blade', role: 'Fast and fragile. Quick cuts.', sk: 'Blink', skd: 'Jump forward and slash where you land.', sp: 172, skcd: 5, range: 50, arc: 1.3 },
    { n: 'Ranger', role: 'Long spear. Hits from far away.', sk: 'Volley', skd: 'A long, wide strike for double damage.', sp: 150, skcd: 7, range: 150, arc: 0.3 },
    { n: 'Warden', role: 'Hits all around. Hard to kill.', sk: 'Shield', skd: 'Block most damage for a moment and heal.', sp: 150, skcd: 9, range: 64, arc: 6.3 }];
  var UP = {
    pow: { name: 'Power', c: '#ff5d8f', d: 'M13 2 4 14h6l-1 8 9-12h-6z', fill: 1 },
    rapid: { name: 'Rapid', c: '#ffb347', d: 'M4 6l6 6-6 6M12 6l6 6-6 6' },
    haste: { name: 'Haste', c: '#22d3ee', d: 'M3 12h13M11 6l6 6-6 6M3 7h5M3 17h5' },
    vigor: { name: 'Vigor', c: '#6fd08c', d: 'M12 21s-7-4.6-9.3-9.2C1 8.3 3 4.5 6.6 4.5c2 0 3.6 1 5.4 3 1.8-2 3.4-3 5.4-3C21 4.5 23 8.3 21.3 11.8 19 16.4 12 21 12 21z', fill: 1 },
    reach: { name: 'Reach', c: '#a78bfa', d: 'M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0' }
  };
  var PHASE = { lobby: 'Lobby', hunt: 'Hunt', ready: 'Get ready', brawl: 'Brawl', result: 'Results' };
  var $ = function (id) { return document.getElementById(id); };
  var qs = new URLSearchParams(location.search);
  var SERVER = qs.get('server') || window.BRAWL_SERVER, HTTP = SERVER.replace(/^ws/, 'http');
  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  var token = qs.get('token') || store.get('brawl.token');
  if (!token) token = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  store.set('brawl.token', token);
  var myCls = Math.max(0, Math.min(3, +(qs.get('class') || store.get('brawl.class') || 0) || 0));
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
  function paintClasses() {
    $('classes').innerHTML = CLS.map(function (k, i) { return '<button class="cls' + (i === myCls ? ' on' : '') + '" data-cls="' + i + '"><canvas width="132" height="150" data-cls="' + i + '"></canvas><b>' + k.n + '</b><span>' + k.role + '</span><em>' + k.sk + ': ' + k.skd + '</em></button>'; }).join('');
    [].forEach.call($('classes').children, function (b) { b.onclick = function () { myCls = +b.getAttribute('data-cls'); store.set('brawl.class', myCls); beep(520, 0.05); paintClasses(); }; });
  }
  paintClasses();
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
    for (var i = 0; i < list.length; i++) { var g = list[i].getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 144, 144); g.setTransform(2.7, 0, 0, 2.7, 0, 0); hero(g, 22, 36, 0.35, COLORS[myColor], myCls, +list[i].getAttribute('data-skin'), t, 0, 0, false); }
    list = $('classes').querySelectorAll('canvas');
    for (i = 0; i < list.length; i++) { g = list[i].getContext('2d'); var ci = +list[i].getAttribute('data-cls'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 132, 150); g.setTransform(2.6, 0, 0, 2.6, 0, 0); hero(g, 21, 38, 0.35, COLORS[myColor], ci, 0, t, ci === myCls ? 1 : 0, ci === myCls ? (t * 0.9) % 1 : 0, false); }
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
  var me = { x: 0, y: 0, aim: 0, alive: 1, skCd: 0 };
  var roster = {}, ents = {}, mobs = {}, drops = [], parts = [], nums = [], swings = [], rings = [];
  var keys = {}, mouse = { x: 480, y: 272, down: false }, wantDash = false, sentAt = 0;
  var cv = $('c'), ctx = cv.getContext('2d'), scale = 1, dpr = 1, floor = null;

  function join(r) {
    var n = nameEl.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 12);
    if (!n) { errEl.textContent = 'Pick a name first: letters and numbers.'; nameEl.focus(); return; }
    nameEl.value = n; store.set('brawl.name', n); errEl.textContent = 'Joining ' + r + '...'; beep(520, 0.06);
    room = r;
    var sock = new WebSocket(SERVER + '/ws?room=' + encodeURIComponent(r) + '&token=' + encodeURIComponent(token) + '&name=' + encodeURIComponent(n) + '&color=' + myColor + '&class=' + myCls + (qs.get('fast') ? '&fast=1' : ''));
    ws = sock;
    sock.onmessage = function (e) { if (sock === ws) onMsg(JSON.parse(e.data)); };
    sock.onclose = function () { if (sock !== ws) return; var was = live; live = false; ws = null; home(was ? 'Connection lost.' : 'Could not join that room. It may be full.'); };
  }
  function home(msg) {
    $('game').style.cssText = ''; $('game').style.display = 'none'; $('home').style.display = 'block'; errEl.textContent = msg || '';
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
    if (ph === 'hunt') { banner('HUNT', 'Hit the monsters. Grab what they drop.', '#6fd08c'); beep(392, 0.15); beep(523, 0.2, 'triangle', 0.04, 784); }
    else if (ph === 'ready') { banner('GET READY', 'Next: everyone against everyone.', '#ffb347'); beep(330, 0.3); }
    else if (ph === 'brawl') { banner('BRAWL!', 'Last one standing wins. Stay inside the ring.', '#ff5d6c'); beep(196, 0.4, 'sawtooth', 0.06, 392); }
  }
  function onMsg(m) {
    var i, o, a;
    if (m.t === 'hi') {
      live = true; myId = m.id; me.x = m.x; me.y = m.y; me.alive = 1; setMap(m.map); roster = {}; ents = {}; mobs = {}; swings = []; rings = []; me.skCd = 0; drops = []; parts = []; nums = [];
      $('home').style.display = 'none'; $('game').style.display = 'block'; window.scrollTo(0, 0); $('roomtag').textContent = m.room; errEl.textContent = '';
      $('lobbyhint').textContent = 'The match starts by itself when the timer runs out. Empty seats are filled with bots.';
      history.replaceState(null, '', location.pathname + '?room=' + encodeURIComponent(m.room) + (qs.get('server') ? '&server=' + encodeURIComponent(qs.get('server')) : ''));
      showYou(m.you); phase = ''; setPhase(m.phase, m.left); resize();
      if (m.phase !== 'lobby' && m.phase !== 'result') toast('Match in progress. You are in the next one.');
    } else if (m.t === 'ro') {
      roster = {}; for (i = 0; i < m.list.length; i++) roster[m.list[i].id] = m.list[i];
      for (o in ents) if (!roster[o]) delete ents[o];
      paintChips();
    } else if (m.t === 'ph') setPhase(m.phase, m.left);
    else if (m.t === 'map') setMap(m.map);
    else if (m.t === 'tp') { me.x = m.x; me.y = m.y; }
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
    else if (e.k === 'sw') {
      var w = ents[e.id]; if (!w) return;
      w.sw = 1; swings.push({ x: w.x, y: w.y, a: e.a / 100, r: e.r, w: e.w / 100, l: 0.22, m: 0.22, c: colorOf(e.id) });
      if (e.id === myId) beep(e.w > 600 ? 300 : e.w < 50 ? 700 : 440, 0.07, 'triangle', 0.03, 160);
    } else if (e.k === 'sk') {
      var c = colorOf(e.id), k = ents[e.id];
      if (e.c === 0) { rings.push({ x: e.x, y: e.y, r: e.r, l: 0.45, m: 0.45, c: c }); shake = Math.max(shake, 6); if (k) k.guard = 2; beep(90, 0.3, 'sawtooth', 0.06, 40); }
      else if (e.c === 1) { for (var q = 0; q <= 10; q++) parts.push({ x: e.fx + (e.x - e.fx) * q / 10, y: e.fy + (e.y - e.fy) * q / 10, vx: 0, vy: 0, l: 0.15 + q * 0.03, m: 0.45, c: c, r: 8 }); rings.push({ x: e.x, y: e.y, r: e.r, l: 0.3, m: 0.3, c: c }); if (k && e.id !== myId) { k.x = e.x; k.y = e.y; } beep(400, 0.15, 'sine', 0.05, 1200); }
      else if (e.c === 2) { swings.push({ x: e.x, y: e.y, a: e.a / 100, r: e.r, w: 0.9, l: 0.4, m: 0.4, c: '#fff' }); if (k) k.sw = 1; beep(900, 0.25, 'square', 0.03, 200); }
      else { if (k) k.guard = 2.5; burst(e.x, e.y, '#6fd08c', 14, 90); beep(520, 0.12); beep(780, 0.25, 'triangle', 0.04); }
    }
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
    $('chips').innerHTML = UPS.map(function (k) { return '<div class="chip' + (u[k] ? ' has' : '') + '" style="--c:' + UP[k].c + '">' + svg(k) + UP[k].name + ' <em>' + (u[k] || 0) + '</em></div>'; }).join('') + '<div class="chip has" style="--c:#22d3ee"><em>' + CLS[roster[myId] ? roster[myId].k : myCls].sk + '</em><div id="dash"><b id="dashfill"></b></div></div>';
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
    else if (e.key === ' ' || e.key === 'Shift' || e.key === 'e' || e.key === 'E') { wantDash = true; e.preventDefault(); }
    else if (e.key === 'Enter' && phase === 'lobby') send({ t: 'start' });
  });
  window.addEventListener('keyup', function (e) { if (MOVE[e.key]) keys[MOVE[e.key]] = false; });
  window.addEventListener('blur', function () { keys = {}; mouse.down = false; });
  function point(e) { var r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / scale; mouse.y = (e.clientY - r.top) / scale; }
  cv.addEventListener('mousemove', point);
  cv.addEventListener('mousedown', function (e) { point(e); if (e.button === 2) wantDash = true; else mouse.down = true; e.preventDefault(); });
  window.addEventListener('mouseup', function () { mouse.down = false; });
  /* Touch: a movement stick under the left thumb, Attack and Skill buttons under the right. Aim locks onto the nearest target. */
  var touchMode = false, mv = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, atkHeld = false, aimA = 0, gameEl = $('game');
  var rot = false;
  function tx(tc) { return rot ? tc.clientY : tc.clientX; }
  function ty(tc) { return rot ? window.innerWidth - tc.clientX : tc.clientY; }
  function sticks() {
    var el = $('stickL');
    if (mv.id === null) { el.style.display = 'none'; return; }
    el.style.display = 'block'; el.style.left = mv.ox + 'px'; el.style.top = mv.oy + 'px'; el.firstElementChild.style.transform = 'translate(' + mv.x * 38 + 'px,' + mv.y * 38 + 'px)';
  }
  gameEl.addEventListener('touchstart', function (e) {
    if (!touchMode) { touchMode = true; document.body.classList.add('touch'); }
    if (e.target.closest && e.target.closest('button')) return;
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var tc = e.changedTouches[i];
      if (mv.id !== null || tx(tc) > (rot ? window.innerHeight : window.innerWidth) * 0.6) continue;
      mv.id = tc.identifier; mv.ox = tx(tc); mv.oy = ty(tc); mv.x = mv.y = 0;
    }
    sticks();
  }, { passive: false });
  gameEl.addEventListener('touchmove', function (e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var tc = e.changedTouches[i]; if (tc.identifier !== mv.id) continue;
      var dx = (tx(tc) - mv.ox) / 38, dy = (ty(tc) - mv.oy) / 38, l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      mv.x = dx; mv.y = dy;
    }
    sticks();
  }, { passive: false });
  function touchEnd(e) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === mv.id) { mv.id = null; mv.x = mv.y = 0; } sticks(); }
  gameEl.addEventListener('touchend', touchEnd); gameEl.addEventListener('touchcancel', touchEnd);
  function hold(el, on, off) {
    el.addEventListener('touchstart', function (e) { e.preventDefault(); on(); }, { passive: false });
    el.addEventListener('touchend', function (e) { e.preventDefault(); off(); }, { passive: false });
    el.addEventListener('touchcancel', off);
  }
  hold($('atkbtn'), function () { atkHeld = true; }, function () { atkHeld = false; });
  hold($('skbtn'), function () { wantDash = true; }, function () {});
  function autoAim() {
    var best = 300, tx = null, ty = 0, id, o, d;
    if (phase === 'hunt') { for (id in mobs) { o = mobs[id]; d = Math.hypot(o.x - me.x, o.y - me.y); if (d < best) { best = d; tx = o.x; ty = o.y; } } }
    else if (phase === 'brawl') for (id in ents) { o = ents[id]; if (+id === myId || o.alive !== 1) continue; d = Math.hypot(o.x - me.x, o.y - me.y); if (d < best) { best = d; tx = o.x; ty = o.y; } }
    if (tx !== null) aimA = Math.atan2(ty - me.y, tx - me.x); else if (Math.hypot(mv.x, mv.y) > 0.25) aimA = Math.atan2(mv.y, mv.x);
    mouse.x = me.x + Math.cos(aimA) * 100; mouse.y = me.y + Math.sin(aimA) * 100; mouse.down = atkHeld;
  }
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------- world ---------- */
  function solid(x, y) { var tx = Math.floor(x / map.tile), ty = Math.floor(y / map.tile); return ty < 0 || tx < 0 || ty >= map.rows.length || tx >= map.rows[0].length || map.rows[ty][tx] === '#'; }
  function free(x, y) { return !solid(x - 10, y - 10) && !solid(x + 10, y - 10) && !solid(x - 10, y + 10) && !solid(x + 10, y + 10); }
  function resize() {
    if (!map) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    // A phone held upright gets the whole game turned on its side, so it plays the same with rotation lock on.
    var iw = window.innerWidth, ih = window.innerHeight, g = $('game');
    rot = ih > iw && window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
    g.style.cssText = (g.style.display === 'block' ? 'display:block;' : '') + (rot ? 'inset:auto;left:0;top:0;width:' + ih + 'px;height:' + iw + 'px;transform-origin:0 0;transform:rotate(90deg) translateY(-100%)' : '');
    if (rot) { iw = window.innerHeight; ih = window.innerWidth; }
    scale = Math.min((iw - 24) / map.w, (ih - 24) / map.h);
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
    for (i = swings.length - 1; i >= 0; i--) { swings[i].l -= dt; if (swings[i].l <= 0) swings.splice(i, 1); }
    for (i = rings.length - 1; i >= 0; i--) { rings[i].l -= dt; if (rings[i].l <= 0) rings.splice(i, 1); }
    for (id in ents) {
      o = ents[id];
      if (!(+id === myId && me.alive === 1)) { o.moving = Math.hypot(o.tx - o.x, o.ty - o.y) > 2.5; o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; var da = ((o.ta - o.aim + Math.PI * 3) % TAU) - Math.PI; o.aim += da * k; }
      o.walk = (o.walk || 0) + ((o.moving ? 1 : 0) - (o.walk || 0)) * Math.min(1, dt * 10);
      if (o.sw > 0) o.sw = Math.max(0, o.sw - dt * 4.5);
      if (o.guard > 0) o.guard -= dt;
    }
    for (id in mobs) { o = mobs[id]; o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; o.w += dt * 6; }
    if (!live || !map) return;

    var my = roster[myId], K = CLS[my ? my.k : myCls], dashed = false;
    if (me.skCd > 0) me.skCd -= dt;
    if (touchMode) autoAim();
    me.aim = Math.atan2(mouse.y - me.y, mouse.x - me.x);
    if (me.alive === 1) {
      var ix = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), iy = (keys.d ? 1 : 0) - (keys.u ? 1 : 0), l;
      if (Math.hypot(mv.x, mv.y) > 0.25) { ix = mv.x; iy = mv.y; }
      l = Math.hypot(ix, iy);
      if (wantDash && me.skCd <= 0 && phase !== 'ready' && phase !== 'result') { me.skCd = K.skcd; dashed = true; }
      if (l) {
        var sp = (K.sp + 12 * (my ? my.u.haste || 0 : 0)) * dt, nx = me.x + ix / l * sp, ny = me.y + iy / l * sp;
        if (free(nx, me.y)) me.x = nx;
        if (free(me.x, ny)) me.y = ny;
      }
      o = ents[myId]; if (o) { o.x = me.x; o.y = me.y; o.aim = me.aim; o.moving = l > 0; }
    } else { o = ents[myId]; if (o) { me.x = o.tx; me.y = o.ty; } }
    wantDash = false;
    var df = $('dashfill'); if (df) df.style.width = Math.round(100 * (1 - Math.max(0, me.skCd) / K.skcd)) + '%';
    var sb = $('skbtn'); if (touchMode) { sb.textContent = K.sk.toUpperCase(); sb.style.opacity = me.skCd > 0 ? 0.35 : 1; }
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
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), m = function (v) { return Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1)))); };
    return 'rgb(' + m(n >> 16) + ',' + m((n >> 8) & 255) + ',' + m(n & 255) + ')';
  }
  var INK = 'rgba(8,11,20,.75)';
  /* Draws one character: class outfit and weapon, skin on top. Used in the arena, the class picker and the locker. */
  function hero(g, x, y, aim, c, cls, skin, tt, walk, sw, mine) {
    var dir = Math.cos(aim) >= 0 ? 1 : -1, bob = Math.sin(tt * 10) * 1.1 * walk + Math.sin(tt * 2.4) * 0.5, step = Math.sin(tt * 14) * 3 * walk, i;
    var tone = '#ffd9b3', suit = c, alpha = 1;
    if (skin === 6) { suit = '#dfe7ff'; tone = '#f3f6ff'; alpha = 0.72; } else if (skin === 7) { suit = '#ff6a2e'; tone = '#ffd27a'; } else if (skin === 8) { suit = '#4c1d95'; tone = '#c4b5fd'; } else if (skin === 4) tone = '#c9d1e3';
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 14, 12, 4.5, 0, 0, TAU); g.fill();
    g.strokeStyle = mine ? '#fff' : c; g.globalAlpha = mine ? 0.9 : 0.75; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 14, 14, 5.5, 0, 0, TAU); g.stroke(); g.globalAlpha = 1;
    if (skin === 7) for (i = 0; i < 6; i++) { var fy = (tt * 1.7 + i * 0.17) % 1; g.globalAlpha = (1 - fy) * 0.8; g.fillStyle = i % 2 ? '#ffb347' : '#ff5d2e'; g.beginPath(); g.arc(Math.sin(tt * 7 + i * 1.9) * 8, -20 - fy * 18, 4.5 * (1 - fy) + 1, 0, TAU); g.fill(); }
    g.globalAlpha = alpha;
    if (skin >= 6) { g.shadowColor = skin === 7 ? '#ff7b2e' : skin === 8 ? '#a78bfa' : '#cfd9ff'; g.shadowBlur = 14; }
    g.save(); g.scale(dir, 1);
    g.lineWidth = 1.6; g.strokeStyle = INK; g.lineJoin = 'round';
    // legs
    if (cls !== 3) { g.fillStyle = shade(suit, 0.45); for (i = 0; i < 2; i++) { g.beginPath(); g.roundRect(i ? 0.8 : -6, 6 + (i ? -step : step) * 0.5, 5.2, 8 - Math.abs(step) * 0.2, 2); g.fill(); g.stroke(); } }
    // body
    var bg = g.createLinearGradient(0, -5, 0, 12); bg.addColorStop(0, shade(suit, 1.25)); bg.addColorStop(1, shade(suit, 0.8));
    g.fillStyle = bg; g.beginPath();
    if (cls === 3) { g.moveTo(-7, -4 + bob); g.lineTo(7, -4 + bob); g.lineTo(10, 13); g.lineTo(-10, 13); g.closePath(); } else g.roundRect(-8, -5 + bob, 16, 13, 5);
    g.fill(); g.stroke(); g.shadowBlur = 0;
    if (cls === 0) { g.fillStyle = '#aeb6cc'; for (i = -1; i <= 1; i += 2) { g.beginPath(); g.arc(i * 8, -3 + bob, 4.2, Math.PI, 0); g.closePath(); g.fill(); g.stroke(); } g.fillStyle = '#3a2a1c'; g.fillRect(-7.2, 3.5 + bob, 14.4, 2.4); g.fillStyle = '#ffd23f'; g.fillRect(-1.5, 3.2 + bob, 3, 3); }
    else if (cls === 1) { g.fillStyle = '#1c2233'; g.beginPath(); g.moveTo(-7, -5 + bob); g.lineTo(7, -5 + bob); g.lineTo(-3, 3 + bob); g.lineTo(-7, 1 + bob); g.closePath(); g.fill(); g.fillStyle = '#ff5d6c'; g.beginPath(); g.moveTo(-6, -4 + bob); g.lineTo(-13 - walk * 2, -1 + bob + Math.sin(tt * 9) * 1.5); g.lineTo(-6, -1 + bob); g.closePath(); g.fill(); }
    else if (cls === 2) { g.strokeStyle = '#6b4a2b'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-6, -4 + bob); g.lineTo(6, 6 + bob); g.stroke(); g.strokeStyle = INK; g.lineWidth = 1.6; g.fillStyle = '#3a2a1c'; g.fillRect(-7.2, 3.5 + bob, 14.4, 2.2); }
    else { g.fillStyle = '#ffd23f'; g.fillRect(-9.2, 10.5, 18.4, 2); g.fillStyle = '#22d3ee'; g.beginPath(); g.arc(0, 1 + bob, 2.2, 0, TAU); g.fill(); }
    // head
    var hy = -14 + bob;
    g.fillStyle = tone; g.beginPath(); if (skin === 4) g.roundRect(-9, hy - 9, 18, 18, 5); else g.arc(0, hy, 9.5, 0, TAU); g.fill(); g.stroke();
    if (skin === 4) { g.fillStyle = '#0b0f1a'; g.beginPath(); g.roundRect(-4, hy - 4, 12.5, 7, 3); g.fill(); g.fillStyle = '#22d3ee'; g.beginPath(); g.arc(1, hy - 0.5, 1.6, 0, TAU); g.arc(6, hy - 0.5, 1.6, 0, TAU); g.fill(); g.strokeStyle = '#9aa3bd'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, hy - 9); g.lineTo(0, hy - 15); g.stroke(); g.fillStyle = '#22d3ee'; g.beginPath(); g.arc(0, hy - 16, 2.3, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; }
    else {
      if (skin === 1) { g.fillStyle = '#141824'; g.save(); g.beginPath(); g.arc(0, hy, 9.5, 0, TAU); g.clip(); g.fillRect(-10, hy - 4.2, 20, 6.4); g.restore(); g.beginPath(); g.moveTo(-9, hy - 2); g.lineTo(-15, hy - 4); g.lineTo(-14, hy + 1); g.closePath(); g.fill(); }
      if (cls === 1 && skin !== 1) { g.fillStyle = '#1c2233'; g.save(); g.beginPath(); g.arc(0, hy, 9.5, 0, TAU); g.clip(); g.fillRect(-10, hy + 2, 20, 9); g.restore(); }
      g.fillStyle = skin === 1 ? '#fff' : '#1a1f2e'; g.beginPath(); g.ellipse(1.6, hy - 0.8, 1.5, 2.3, 0, 0, TAU); g.ellipse(6.2, hy - 0.8, 1.4, 2.2, 0, 0, TAU); g.fill();
      if (skin !== 1) { g.fillStyle = '#fff'; g.beginPath(); g.arc(2.1, hy - 1.6, 0.6, 0, TAU); g.arc(6.6, hy - 1.6, 0.6, 0, TAU); g.fill(); }
      if (cls !== 1) { g.fillStyle = 'rgba(255,120,120,.45)'; g.beginPath(); g.ellipse(-0.6, hy + 3, 1.8, 1.1, 0, 0, TAU); g.fill(); }
      // headgear: crown and horns skins replace the class hat
      if (skin === 5) { g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(-8, hy - 6); g.lineTo(-9.5, hy - 16); g.lineTo(-4, hy - 11); g.lineTo(0, hy - 18); g.lineTo(4, hy - 11); g.lineTo(9.5, hy - 16); g.lineTo(8, hy - 6); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#ff5d8f'; g.beginPath(); g.arc(0, hy - 9.5, 1.6, 0, TAU); g.fill(); }
      else if (skin === 3) { g.fillStyle = '#3a2a1c'; g.beginPath(); g.arc(0, hy, 9.8, Math.PI * 1.05, Math.PI * 1.95); g.closePath(); g.fill(); g.fillStyle = '#e5484d'; for (i = -1; i <= 1; i += 2) { g.beginPath(); g.moveTo(i * 8.5, hy - 4); g.lineTo(i * 12, hy - 16); g.lineTo(i * 3, hy - 8.5); g.closePath(); g.fill(); g.stroke(); } }
      else if (cls === 0) { g.fillStyle = '#aeb6cc'; g.beginPath(); g.arc(0, hy, 10, Math.PI, 0); g.lineTo(10, hy - 2); g.lineTo(-10, hy - 2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#7d869e'; g.fillRect(-1.2, hy - 10, 2.4, 8); g.fillStyle = '#f4ead5'; for (i = -1; i <= 1; i += 2) { g.beginPath(); g.moveTo(i * 9, hy - 5); g.quadraticCurveTo(i * 16, hy - 7, i * 14, hy - 15); g.quadraticCurveTo(i * 11, hy - 9, i * 8, hy - 9); g.closePath(); g.fill(); g.stroke(); } }
      else if (cls === 1) { g.fillStyle = '#1c2233'; g.beginPath(); g.arc(0, hy, 10.2, Math.PI * 0.75, Math.PI * 1.95); g.quadraticCurveTo(2, hy - 5, -3, hy + 2); g.closePath(); g.fill(); g.stroke(); }
      else if (cls === 2) { g.fillStyle = shade(suit, 0.65); g.beginPath(); g.moveTo(-10.5, hy - 2); g.quadraticCurveTo(-8, hy - 17, 5, hy - 12); g.lineTo(13, hy - 4); g.lineTo(-10.5, hy - 2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(-5, hy - 10); g.quadraticCurveTo(-12, hy - 20, -15, hy - 12); g.quadraticCurveTo(-10, hy - 12, -5, hy - 10); g.fill(); g.stroke(); }
      else { g.fillStyle = shade(suit, 0.7); g.beginPath(); g.moveTo(-9, hy - 5); g.quadraticCurveTo(-3, hy - 14, -5 + Math.sin(tt * 3) * 1.2, hy - 24); g.quadraticCurveTo(4, hy - 14, 9, hy - 5); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.ellipse(0, hy - 5, 13, 3.2, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#ffd23f'; g.fillRect(-6, hy - 9, 12, 2); }
    }
    if (skin === 8) { g.fillStyle = '#fff'; for (i = 0; i < 7; i++) { g.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(tt * 3 + i * 1.3)); g.beginPath(); g.arc(Math.cos(i * 2.4) * (2 + i), 2 + bob + Math.sin(i * 2.4) * (1 + i * 0.7), 0.8, 0, TAU); g.fill(); } g.globalAlpha = alpha; }
    g.restore();
    if (skin === 2) { g.strokeStyle = '#ffe066'; g.lineWidth = 2.4; g.shadowColor = '#ffe066'; g.shadowBlur = 10; g.beginPath(); g.ellipse(0, -14 + bob - (cls === 3 ? 27 : 16) + Math.sin(tt * 3), 8, 2.8, 0, 0, TAU); g.stroke(); g.shadowBlur = 0; }
    // weapon, swung around the hand
    var arc = cls === 2 || cls === 3 ? 0 : (0.5 - sw) * 2 * (sw > 0 ? 1 : 0), thrust = cls === 2 ? Math.sin(sw * Math.PI) * 9 : 0;
    g.translate(dir * 5, 2 + bob); g.rotate(aim + arc); g.translate(thrust, 0);
    g.strokeStyle = INK; g.lineWidth = 1.4;
    if (cls === 0) { g.fillStyle = '#8a5a34'; g.fillRect(0, -1.6, 19, 3.2); g.fillStyle = '#c5ccdd'; g.beginPath(); g.roundRect(15, -8, 10, 16, 2.5); g.fill(); g.stroke(); g.fillStyle = '#8f98b0'; g.fillRect(18.5, -8, 3, 16); }
    else if (cls === 1) { g.fillStyle = '#eef1f8'; g.beginPath(); g.moveTo(4, -2.8); g.lineTo(21, 0); g.lineTo(4, 2.8); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#ffd23f'; g.fillRect(2.5, -4.5, 2.2, 9); }
    else if (cls === 2) { g.fillStyle = '#8a5a34'; g.fillRect(-8, -1.3, 34, 2.6); g.fillStyle = '#eef1f8'; g.beginPath(); g.moveTo(25, -4.2); g.lineTo(36, 0); g.lineTo(25, 4.2); g.closePath(); g.fill(); g.stroke(); }
    else { g.fillStyle = '#8a5a34'; g.fillRect(-5, -1.3, 22, 2.6); g.fillStyle = '#22d3ee'; g.shadowColor = '#22d3ee'; g.shadowBlur = 8 + sw * 14; g.beginPath(); g.arc(19, 0, 4.6 + sw * 2, 0, TAU); g.fill(); g.shadowBlur = 0; g.stroke(); }
    g.fillStyle = tone; g.beginPath(); g.arc(1, 0, 3, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }
  function drawPlayer(id, o) {
    var r = roster[id]; if (!r || o.alive !== 1) return;
    var x = o.x, mine = +id === myId, skin = r.s || 0, cls = r.k || 0, y = o.y - (cls === 3 ? 41 : 31) - (skin === 2 ? 6 : 0);
    hero(ctx, x, o.y, o.aim, COLORS[r.c], cls, skin, t + id * 1.7, o.walk || 0, o.sw || 0, mine);
    if (o.guard > 0) { ctx.strokeStyle = cls === 3 ? '#6fd08c' : '#ffb347'; ctx.fillStyle = cls === 3 ? 'rgba(111,208,140,.14)' : 'rgba(255,179,71,.1)'; ctx.lineWidth = 2.5; ctx.globalAlpha = Math.min(1, o.guard * 2); ctx.beginPath(); ctx.arc(x, o.y - 6, 25 + Math.sin(t * 9), 0, TAU); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.font = '700 11px Inter, ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var w = ctx.measureText(r.n).width + 12;
    ctx.fillStyle = 'rgba(8,11,20,.72)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 17, w, 15, 7.5); ctx.fill();
    ctx.fillStyle = mine ? '#fff' : '#cfd5e6'; ctx.fillText(r.n, x, y - 9);
    ctx.fillStyle = 'rgba(8,11,20,.72)'; ctx.beginPath(); ctx.roundRect(x - 16, y, 32, 5, 2.5); ctx.fill();
    var f = Math.max(0, o.hp / (o.mhp || 100));
    ctx.fillStyle = f > 0.5 ? '#6fd08c' : f > 0.25 ? '#ffb347' : '#ff5d6c'; ctx.beginPath(); ctx.roundRect(x - 15, y + 1, 30 * f, 3, 1.5); ctx.fill();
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
      var sq = Math.sin(o.w) * 0.08, mg = ctx.createRadialGradient(o.x - r * 0.3, o.y - r * 0.5, 1, o.x, o.y, r * 1.2);
      mg.addColorStop(0, big ? '#ffc09a' : '#e9d5ff'); mg.addColorStop(0.5, big ? '#ff7b54' : '#b06cf5'); mg.addColorStop(1, big ? '#b8371f' : '#6d28d9');
      ctx.fillStyle = mg; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath();
      ctx.moveTo(o.x - r * (1 + sq) * grow, o.y + r * 0.75); ctx.bezierCurveTo(o.x - r * (1.15 + sq) * grow, o.y - r * (1.25 - sq) * grow, o.x + r * (1.15 + sq) * grow, o.y - r * (1.25 - sq) * grow, o.x + r * (1 + sq) * grow, o.y + r * 0.75);
      ctx.quadraticCurveTo(o.x, o.y + r * 1.05, o.x - r * (1 + sq) * grow, o.y + r * 0.75); ctx.fill(); ctx.stroke();
      if (big) { ctx.fillStyle = '#f4ead5'; for (var hs = -1; hs <= 1; hs += 2) { ctx.beginPath(); ctx.moveTo(o.x + hs * r * 0.55, o.y - r * 0.6); ctx.lineTo(o.x + hs * r * 0.95, o.y - r * 1.25); ctx.lineTo(o.x + hs * r * 0.2, o.y - r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(o.x - r * 0.4, o.y - r * 0.45, r * 0.22, r * 0.12, -0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(o.x - r * 0.32, o.y - 1, r * 0.24, 0, TAU); ctx.arc(o.x + r * 0.32, o.y - 1, r * 0.24, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a1f2e'; ctx.beginPath(); ctx.arc(o.x - r * 0.28, o.y - 0.5, r * 0.12, 0, TAU); ctx.arc(o.x + r * 0.36, o.y - 0.5, r * 0.12, 0, TAU); ctx.fill();
      if (big) { ctx.strokeStyle = '#1a1f2e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(o.x - r * 0.6, o.y - r * 0.42); ctx.lineTo(o.x - r * 0.1, o.y - r * 0.22); ctx.moveTo(o.x + r * 0.6, o.y - r * 0.42); ctx.lineTo(o.x + r * 0.1, o.y - r * 0.22); ctx.stroke(); }
      var full = big ? 95 : 30;
      if (o.hp < full) { ctx.fillStyle = 'rgba(8,11,20,.7)'; ctx.fillRect(o.x - 14, o.y - r - 9, 28, 4); ctx.fillStyle = '#ff5d6c'; ctx.fillRect(o.x - 13, o.y - r - 8, 26 * Math.max(0, o.hp / full), 2); }
    }
    for (i = 0; i < parts.length; i++) { o = parts[i]; ctx.globalAlpha = Math.max(0, o.l / o.m) * 0.9; ctx.fillStyle = o.c; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (o.l / o.m), 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (i = 0; i < swings.length; i++) {
      o = swings[i]; var q = o.l / o.m, rr = o.r * (0.55 + 0.45 * (1 - q));
      ctx.globalAlpha = q * 0.3; ctx.fillStyle = o.c; ctx.beginPath(); if (o.w < 6) { ctx.moveTo(o.x, o.y); ctx.arc(o.x, o.y, rr, o.a - o.w / 2, o.a + o.w / 2); ctx.closePath(); } else ctx.arc(o.x, o.y, rr, 0, TAU); ctx.fill();
      ctx.globalAlpha = q * 0.95; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(o.x, o.y, rr, o.a - o.w / 2, o.a + o.w / 2); ctx.stroke();
      if (o.w < 0.5) { ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(o.x + Math.cos(o.a) * 18, o.y + Math.sin(o.a) * 18); ctx.lineTo(o.x + Math.cos(o.a) * rr, o.y + Math.sin(o.a) * rr); ctx.stroke(); }
    }
    for (i = 0; i < rings.length; i++) { o = rings[i]; var rq = o.l / o.m; ctx.globalAlpha = rq * 0.25; ctx.fillStyle = o.c; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (1 - rq * 0.7), 0, TAU); ctx.fill(); ctx.globalAlpha = rq; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke(); }
    ctx.globalAlpha = 1;
    var mr = roster[myId];
    if (mr && me.alive === 1 && phase !== 'result') {
      var mk = CLS[mr.k || 0], rg = mk.range * (1 + 0.12 * (mr.u.reach || 0));
      ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1; ctx.beginPath();
      if (mk.arc < 6) { ctx.moveTo(me.x, me.y); ctx.arc(me.x, me.y, rg, me.aim - mk.arc / 2, me.aim + mk.arc / 2); ctx.closePath(); } else ctx.arc(me.x, me.y, rg, 0, TAU);
      ctx.fill(); ctx.stroke();
    }
    Object.keys(ents).sort(function (a, b) { return ents[a].y - ents[b].y; }).forEach(function (pid) { drawPlayer(pid, ents[pid]); });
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
  window.BRAWL = { me: me, skill: function () { wantDash = true; }, cls: function () { return myCls; }, keys: keys, mouse: mouse, send: send, join: join, 
    shop: function () { return { you: you, shop: shop, msg: shopMsg }; }, state: function () { return { live: live, room: room, phase: phase, left: left, ring: ring, id: myId, alive: me.alive, x: me.x, y: me.y, roster: roster, ents: ents, mobs: Object.keys(mobs).map(function (k) { return [mobs[k].tx, mobs[k].ty, mobs[k].hp]; }), drops: drops, map: map && map.name, result: $('result').style.display === 'block' ? $('result').textContent : '' }; } };
  loadHome();
  if (qs.get('room') && nameEl.value) join(qs.get('room'));
  else if (qs.get('room')) errEl.textContent = 'Pick a name, then you will join room ' + qs.get('room') + '.';
  if (qs.get('room') && !nameEl.value) $('quick').onclick = function () { join(qs.get('room')); };
})();
