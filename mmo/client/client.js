/* Lantern Debt Online client. The server owns monsters, damage, experience and scrip; this draws and sends input. */
(function () {
  'use strict';
  var W = 480, H = 270, T = 16, HUDY = 256, TAU = Math.PI * 2;
  var FONT = 'ui-monospace, Menlo, Consolas, monospace';
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var KINDS = { pale: { name: 'Pale One', r: 6 }, ear: { name: 'Listener', r: 7 }, auditor: { name: 'The Auditor', r: 12 } };
  var SHOP = [{ id: 'tonic', name: 'Tonic', desc: 'Restores 8 health. Q to drink.', base: 5, max: 5 },
    { id: 'edge', name: 'Pick edge', desc: '+2 damage a swing.', base: 30, max: 5 },
    { id: 'coat', name: 'Stout coat', desc: '+5 maximum health.', base: 30, max: 5 }];
  var qs = new URLSearchParams(location.search);
  var SERVER = qs.get('server') || window.MMO_SERVER;
  var cv = document.getElementById('c'), ctx = cv.getContext('2d');
  var dark = document.createElement('canvas'), dctx = dark.getContext('2d'), S = 1;
  var joinEl = document.getElementById('join'), nameEl = document.getElementById('name'), errEl = document.getElementById('err'), chatEl = document.getElementById('chat');

  function resize() {
    var fit = Math.min(window.innerWidth / W, window.innerHeight / H);
    S = Math.max(1, Math.min(6, Math.ceil(fit * (window.devicePixelRatio || 1))));
    cv.width = dark.width = W * S; cv.height = dark.height = H * S;
    cv.style.width = Math.floor(W * fit) + 'px'; cv.style.height = Math.floor(H * fit) + 'px';
  }
  window.addEventListener('resize', resize); resize();

  var store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  var token = qs.get('token') || store.get('ldo.token');
  if (!token) { token = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); }
  store.set('ldo.token', token);
  nameEl.value = qs.get('name') || store.get('ldo.name') || '';

  /* ---------- sound ---------- */
  var ac = null;
  function beep(f, d, type, vol, slide) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      var o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime;
      o.type = type || 'square'; o.frequency.setValueAtTime(f, at);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + d);
      g.gain.setValueAtTime(vol || 0.04, at); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + d);
    } catch (e) { /* no audio */ }
  }

  /* ---------- state ---------- */
  var ws = null, live = false, zone = null, myId = 0, me = { x: 0, y: 0, d: 2, walk: 0, swing: 0, cool: 0 }, you = null;
  var others = {}, mobs = {}, fx = [], chat = [], toast = { s: '', t: 0 }, t = 0, armed = false, shop = false, shopSel = 0, status = '', sentAt = 0, sentX = 0, sentY = 0, sentD = 0, typing = false;
  var keys = {}, hit = {};
  var MAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
    ' ': 'atk', j: 'atk', J: 'atk', e: 'act', E: 'act', q: 'tonic', Q: 'tonic', Escape: 'esc' };

  function say(s) { toast.s = s; toast.t = 3; }
  function log(n, s) { chat.push({ n: n, s: s, t: 14 }); if (chat.length > 7) chat.shift(); }
  function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }

  function connect(zoneId, from) {
    live = false; status = 'Going down...';
    var url = SERVER + '/ws?zone=' + encodeURIComponent(zoneId) + '&token=' + encodeURIComponent(token) + '&name=' + encodeURIComponent(nameEl.value) + (from ? '&from=' + encodeURIComponent(from) : '');
    var sock = new WebSocket(url); ws = sock;
    sock.onmessage = function (e) { if (sock === ws) onMsg(JSON.parse(e.data)); };
    sock.onclose = function () { if (sock !== ws) return; if (live) status = 'Connection lost. Press Enter to reconnect.'; else if (!zone) { joinEl.style.display = 'flex'; errEl.textContent = 'Could not reach the server.'; } live = false; };
    sock.onerror = function () { /* onclose follows */ };
  }

  function onMsg(m) {
    var i, o;
    if (m.t === 'hi') {
      zone = m.zone; myId = m.id; you = m.you; me.x = m.x; me.y = m.y; others = {}; mobs = {}; fx = []; armed = false; shop = false; live = true; status = '';
      for (i = 0; i < m.players.length; i++) others[m.players[i].id] = { n: m.players[i].n, l: m.players[i].l, x: -99, y: -99, tx: -99, ty: -99, d: 2, hp: 1, mhp: 1, sw: 0 };
      for (i = 0; i < m.mobs.length; i++) mobs[m.mobs[i].id] = { k: m.mobs[i].k, mhp: m.mobs[i].mhp, x: -99, y: -99, tx: -99, ty: -99, hp: 0, wob: Math.random() * 9 };
      joinEl.style.display = 'none'; store.set('ldo.name', you.c.name);
      say(zone.name + (zone.safe ? '. Nothing bites here.' : ''));
    } else if (m.t === 's') {
      for (i = 0; i < m.p.length; i++) {
        var a = m.p[i];
        if (a[0] === myId) { you.hp = a[4]; you.mhp = a[5]; continue; }
        o = others[a[0]]; if (!o) continue;
        if (o.x < -50) { o.x = a[1]; o.y = a[2]; }
        o.tx = a[1]; o.ty = a[2]; o.d = a[3]; o.hp = a[4]; o.mhp = a[5]; if (a[6]) o.sw = 0.2; o.l = a[7];
      }
      for (i = 0; i < m.m.length; i++) {
        var b = m.m[i]; o = mobs[b[0]]; if (!o) continue;
        if (o.x < -50 || o.hp <= 0) { o.x = b[1]; o.y = b[2]; }
        o.tx = b[1]; o.ty = b[2]; o.hp = b[3];
      }
      if (m.e) for (i = 0; i < m.e.length; i++) {
        var e = m.e[i];
        if (e.k === 'hit') { fx.push({ x: e.x, y: e.y - 8, s: String(e.n), c: '#ffd166', l: 0.7 }); beep(520, 0.05, 'square', 0.03, 200); }
        else if (e.k === 'ouch') { fx.push({ x: e.x, y: e.y - 10, s: '-' + e.n, c: '#ff6b6b', l: 0.8 }); if (e.id === myId) beep(160, 0.2, 'sawtooth', 0.07, 70); }
        else if (e.k === 'kill') { fx.push({ x: e.x, y: e.y - 14, s: e.n + ' down', c: '#e9edf5', l: 1.2 }); beep(300, 0.25, 'sawtooth', 0.05, 60); }
        else if (e.k === 'lvl') { log('', e.n + '.'); beep(523, 0.12, 'square', 0.04); }
      }
    } else if (m.t === 'j') { others[m.id] = { n: m.n, l: m.l, x: -99, y: -99, tx: -99, ty: -99, d: 2, hp: 1, mhp: 1, sw: 0 }; log('', m.n + ' came down.'); }
    else if (m.t === 'l') { if (others[m.id]) { log('', others[m.id].n + ' left.'); delete others[m.id]; } }
    else if (m.t === 'c') log(m.n, m.s);
    else if (m.t === 'u') { you = m; if (m.note) say(m.note); }
    else if (m.t === 'pos') { me.x = m.x; me.y = m.y; }
    else if (m.t === 'go') {
      var from = zone.id;
      if (m.dead) log('', 'You were carried out. The Company kept ' + m.lost + ' scrip for the trouble.');
      connect(m.to, m.dead ? '' : from);
    }
  }

  /* ---------- input ---------- */
  window.addEventListener('keydown', function (e) {
    if (document.activeElement === nameEl) { if (e.key === 'Enter') start(); return; }
    if (typing) {
      if (e.key === 'Enter') { var s = chatEl.value.trim(); if (s) { send({ t: 'c', s: s }); log(you ? you.c.name : '', s); } chatEl.value = ''; chatEl.style.display = 'none'; typing = false; chatEl.blur(); }
      else if (e.key === 'Escape') { chatEl.value = ''; chatEl.style.display = 'none'; typing = false; chatEl.blur(); }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!live && zone) { connect(zone.id); return; }
      if (live) { typing = true; chatEl.style.display = 'block'; chatEl.focus(); for (var k in keys) keys[k] = false; }
      return;
    }
    var k2 = MAP[e.key]; if (!k2) return;
    e.preventDefault(); if (!keys[k2]) hit[k2] = true; keys[k2] = true;
  });
  window.addEventListener('keyup', function (e) { var k = MAP[e.key]; if (k) keys[k] = false; });
  window.addEventListener('blur', function () { for (var k in keys) keys[k] = false; });
  function start() {
    var n = nameEl.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 12);
    if (!n) { errEl.textContent = 'Pick a name: letters and numbers.'; return; }
    nameEl.value = n; errEl.textContent = ''; nameEl.blur(); beep(440, 0.05);
    connect('camp');
  }
  document.getElementById('go').onclick = start;

  /* ---------- world helpers ---------- */
  function tile(tx, ty) { return !zone || tx < 0 || ty < 0 || tx >= zone.w || ty >= zone.h ? '#' : zone.rows[ty][tx]; }
  function solid(px, py) { var ch = tile(Math.floor(px / T), Math.floor(py / T)); return ch === '#' || ch === 'B' || ch === 'V'; }
  function free(x, y) { return !solid(x - 5, y - 5) && !solid(x + 5, y - 5) && !solid(x - 5, y + 5) && !solid(x + 5, y + 5); }
  function near(ch, r) {
    var tx = Math.floor(me.x / T), ty = Math.floor(me.y / T);
    for (var y = ty - r; y <= ty + r; y++) for (var x = tx - r; x <= tx + r; x++) if (tile(x, y) === ch) return true;
    return false;
  }
  function price(it) { return it.id === 'tonic' ? it.base : it.base * (you.c[it.id] + 1); }
  function owned(it) { return it.id === 'tonic' ? you.c.tonics : you.c[it.id]; }

  /* ---------- update ---------- */
  function update(dt) {
    t += dt;
    var id, o, i;
    if (toast.t > 0) toast.t -= dt;
    for (i = chat.length - 1; i >= 0; i--) chat[i].t -= dt;
    for (i = fx.length - 1; i >= 0; i--) { fx[i].l -= dt; fx[i].y -= 14 * dt; if (fx[i].l <= 0) fx.splice(i, 1); }
    for (id in others) { o = others[id]; o.x += (o.tx - o.x) * Math.min(1, dt * 12); o.y += (o.ty - o.y) * Math.min(1, dt * 12); if (o.sw > 0) o.sw -= dt; }
    for (id in mobs) { o = mobs[id]; o.x += (o.tx - o.x) * Math.min(1, dt * 12); o.y += (o.ty - o.y) * Math.min(1, dt * 12); o.wob += dt * 5; }
    if (!live || !zone) return;
    if (me.swing > 0) me.swing -= dt;
    if (me.cool > 0) me.cool -= dt;

    if (shop) {
      if (hit.up) shopSel = (shopSel + SHOP.length - 1) % SHOP.length;
      if (hit.down) shopSel = (shopSel + 1) % SHOP.length;
      if (hit.act || hit.atk) send({ t: 'buy', id: SHOP[shopSel].id });
      if (hit.esc || !near('V', 2)) shop = false;
      return;
    }
    var ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (ix || iy) {
      me.d = ix > 0 ? 0 : ix < 0 ? 1 : iy > 0 ? 2 : 3;
      var sp = 72 * (ix && iy ? 0.7071 : 1), nx = me.x + ix * sp * dt, ny = me.y + iy * sp * dt;
      if (free(nx, me.y)) me.x = nx;
      if (free(me.x, ny)) me.y = ny;
      me.walk += dt * 9;
    }
    if (hit.atk && me.cool <= 0) { me.swing = 0.2; me.cool = 0.36; send({ t: 'a', d: me.d }); beep(900, 0.04, 'triangle', 0.02, 500); }
    if (hit.tonic) send({ t: 'q' });
    if (hit.act && near('V', 2)) { shop = true; shopSel = 0; }
    var here = tile(Math.floor(me.x / T), Math.floor(me.y / T));
    if (here >= '0' && here <= '9') { if (armed) { armed = false; send({ t: 'm', x: me.x, y: me.y, d: me.d }); send({ t: 'go' }); status = 'Travelling...'; } }
    else armed = true;
    if (t - sentAt > 0.1 && (me.x !== sentX || me.y !== sentY || me.d !== sentD)) { sentAt = t; sentX = me.x; sentY = me.y; sentD = me.d; send({ t: 'm', x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, d: me.d }); }
  }

  /* ---------- drawing ---------- */
  function hash(x, y) { var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
  function rect(c, x, y, w, h) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function text(s, x, y, c, size, align) { ctx.font = 'bold ' + (size || 8) + 'px ' + FONT; ctx.textAlign = align || 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = c || '#fff'; ctx.fillText(s, x, y); }
  function drawTile(ch, x, y, tx, ty) {
    var h = hash(tx, ty);
    if (ch === '#') {
      rect('#1d2130', x, y, T, T);
      if (h > 0.6) rect('#252a3c', x + 3 + h * 6, y + 4, 4, 3);
      if (tile(tx, ty + 1) !== '#') { rect('#343b52', x, y + 10, T, 6); rect('#454e6b', x, y + 10, T, 1); }
      return;
    }
    rect(zone.safe ? '#1a1712' : '#12141c', x, y, T, T);
    if (h > 0.7) rect(zone.safe ? '#242018' : '#191c27', x + 2 + h * 9, y + 3 + h * 7, 2, 2);
    if (ch === 'B') { rect('#3b3f4d', x + 3, y + 9, 10, 5); rect('#5b6074', x + 2, y + 8, 12, 2); var fl = 3 + Math.sin(t * 13) * 1.5; rect('#ff7b00', x + 5, y + 8 - fl, 6, fl); rect('#ffd166', x + 7, y + 9 - fl, 2, fl - 1); }
    else if (ch === 'V') { rect('#2e2a22', x, y, T, T); rect('#6b4a2b', x, y + 9, T, 6); rect('#8a6a43', x, y + 8, T, 2); rect('#d9b38c', x + 5, y + 2, 6, 5); rect('#3d6ea8', x + 4, y + 6, 8, 3); rect('#ffd166', x + 1, y + 10, 3, 3); }
    else if (ch >= '0' && ch <= '9') { rect('#3b3f4d', x, y, T, T); rect('#ffb347', x + 2, y + 2 + ((t * 6) % 4 | 0) * 3, 12, 2); }
  }
  function drawMiner(x, y, d, walk, coat, swing, hat) {
    var bob = Math.sin(walk) > 0 ? 1 : 0, px = Math.round(x), py = Math.round(y);
    rect(coat, px - 4, py - 3 + bob, 8, 8); rect('#d9b38c', px - 3, py - 7 + bob, 6, 4); rect(hat, px - 4, py - 9 + bob, 8, 3);
    rect('#1b2433', px - 4, py + 5, 3, 2 - bob); rect('#1b2433', px + 1, py + 5, 3, 1 + bob);
    var lx = px + DIRS[d][0] * 6 + (DIRS[d][1] ? 5 : 0), ly = py + DIRS[d][1] * 4;
    rect('#5b6074', lx - 2, ly - 2, 4, 5); rect('#ffd166', lx - 1, ly - 1, 2, 3);
    if (swing > 0) {
      var ang = Math.atan2(DIRS[d][1], DIRS[d][0]), k = 1 - swing / 0.2;
      ctx.strokeStyle = '#e9edf5'; ctx.lineWidth = 2; ctx.globalAlpha = 0.9 - k * 0.6;
      ctx.beginPath(); ctx.arc(px, py, 14, ang - 1.1 + k * 1.2, ang - 0.2 + k * 1.3); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  function bar(x, y, w, f, c) { rect('#07080c', x - w / 2 - 1, y - 1, w + 2, 4); rect(c, x - w / 2, y, Math.max(0, Math.round(w * f)), 2); }
  function hole(x, y, r) {
    var g = dctx.createRadialGradient(x, y, r * 0.4, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g; dctx.beginPath(); dctx.arc(x, y, r, 0, TAU); dctx.fill();
  }
  function draw() {
    ctx.setTransform(S, 0, 0, S, 0, 0); ctx.imageSmoothingEnabled = false;
    rect('#000', 0, 0, W, H);
    if (!zone) return;
    var cx = Math.round(Math.max(0, Math.min(zone.w * T - W, me.x - W / 2))), cy = Math.round(Math.max(0, Math.min(zone.h * T - HUDY, me.y - HUDY / 2)));
    if (zone.w * T < W) cx = -Math.round((W - zone.w * T) / 2);
    if (zone.h * T < HUDY) cy = -Math.round((HUDY - zone.h * T) / 2);
    var x0 = Math.floor(cx / T), y0 = Math.floor(cy / T), x, y, id, o, i;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, HUDY); ctx.clip(); ctx.translate(-cx, -cy);
    for (y = y0; y <= y0 + 17; y++) for (x = x0; x <= x0 + 31; x++) if (x >= 0 && y >= 0 && x < zone.w && y < zone.h) drawTile(zone.rows[y][x], x * T, y * T, x, y);
    for (id in mobs) {
      o = mobs[id]; if (o.hp <= 0 || o.x < -50) continue;
      var w = Math.sin(o.wob) * 1.2;
      if (o.k === 'ear') {
        ctx.fillStyle = '#39424f'; ctx.beginPath(); ctx.ellipse(o.x, o.y, 6, 7 - w * 0.3, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#56616f'; ctx.beginPath(); ctx.ellipse(o.x - 7, o.y - 4, 3, 5 + w * 0.5, -0.4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(o.x + 7, o.y - 4, 3, 5 + w * 0.5, 0.4, 0, TAU); ctx.fill();
      } else if (o.k === 'auditor') {
        ctx.fillStyle = '#1b1b24'; ctx.beginPath(); ctx.ellipse(o.x, o.y - 2, 11, 15 - w * 0.5, 0, 0, TAU); ctx.fill();
        rect('#e9e2cf', o.x - 6, o.y - 12, 12, 8); rect('#e63946', o.x - 4, o.y - 9, 2, 2); rect('#e63946', o.x + 2, o.y - 9, 2, 2); rect('#ffd166', o.x - 1, o.y - 2, 2, 8);
      } else {
        ctx.fillStyle = '#d9dee8'; ctx.beginPath(); ctx.ellipse(o.x, o.y - 2, 5 + w * 0.4, 8 - w * 0.4, 0, 0, TAU); ctx.fill();
        rect('#0a0b10', o.x - 3, o.y - 5, 2, 3); rect('#0a0b10', o.x + 1, o.y - 5, 2, 3);
      }
    }
    for (id in others) { o = others[id]; if (o.x > -50) drawMiner(o.x, o.y, o.d, t * 6, '#7a4fa3', o.sw, '#c9d3e6'); }
    drawMiner(me.x, me.y, me.d, me.walk, '#3d6ea8', me.swing, '#e8c24a');
    ctx.restore();

    // darkness, with a hole for every lantern and fire
    dctx.setTransform(S, 0, 0, S, 0, 0); dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, W, H);
    dctx.fillStyle = zone.safe ? 'rgba(3,4,8,.55)' : 'rgba(3,4,8,.93)'; dctx.fillRect(0, 0, W, HUDY);
    dctx.globalCompositeOperation = 'destination-out';
    var fl = Math.sin(t * 17) * 1.2 + Math.sin(t * 7.3) * 1.5;
    hole(me.x - cx, me.y - cy, 104 + fl);
    for (id in others) { o = others[id]; if (o.x > -50) hole(o.x - cx, o.y - cy, 80 + fl); }
    for (y = y0; y <= y0 + 17; y++) for (x = x0; x <= x0 + 31; x++) { var ch = tile(x, y); if (ch === 'B') hole(x * T + 8 - cx, y * T + 8 - cy, 90 + fl); else if (ch >= '0' && ch <= '9') hole(x * T + 8 - cx, y * T + 8 - cy, 30); }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dark, 0, 0); ctx.restore();

    // names, health bars, numbers: drawn over the dark so friends are findable
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, HUDY); ctx.clip(); ctx.translate(-cx, -cy);
    for (id in mobs) { o = mobs[id]; if (o.hp > 0 && o.hp < o.mhp && o.x > -50) bar(o.x, o.y - (o.k === 'auditor' ? 22 : 14), o.k === 'auditor' ? 40 : 14, o.hp / o.mhp, '#e63946'); if (o.k === 'auditor' && o.hp > 0) text('THE AUDITOR', o.x, o.y - 32, '#e63946', 7, 'center'); }
    for (id in others) { o = others[id]; if (o.x < -50) continue; text(o.n + ' ' + o.l, o.x, o.y - 20, '#c9b6e6', 7, 'center'); if (o.hp < o.mhp) bar(o.x, o.y - 11, 14, o.hp / o.mhp, '#6fd08c'); }
    for (i = 0; i < zone.portals.length; i++) text('to ' + zone.portals[i].name, zone.portals[i].x * T + 8, zone.portals[i].y * T - 9, '#ffb347', 7, 'center');
    for (i = 0; i < fx.length; i++) { ctx.globalAlpha = Math.min(1, fx[i].l * 2); text(fx[i].s, fx[i].x, fx[i].y, fx[i].c, 8, 'center'); }
    ctx.globalAlpha = 1; ctx.restore();

    // HUD
    rect('#07080c', 0, HUDY, W, H - HUDY); rect('#22283a', 0, HUDY, W, 1);
    if (you) {
      rect('#22283a', 6, HUDY + 4, 62, 6); rect(you.hp / you.mhp > 0.3 ? '#e63946' : '#ff6b6b', 7, HUDY + 5, Math.round(60 * Math.max(0, you.hp) / you.mhp), 4);
      text(Math.max(0, you.hp) + '/' + you.mhp, 72, HUDY + 3, '#e9edf5');
      text('LV' + you.c.lvl, 112, HUDY + 3, '#ffd166');
      rect('#22283a', 136, HUDY + 6, 50, 3); rect('#ffd166', 136, HUDY + 6, Math.round(50 * you.c.xp / you.need), 3);
      text('TONIC ' + you.c.tonics, 196, HUDY + 3, '#5fd0c5');
      text(zone.name.toUpperCase() + '  ' + (Object.keys(others).length + 1) + ' here', 330, HUDY + 3, '#4a5066', 8, 'center');
      text('SCRIP ' + you.c.gold, W - 6, HUDY + 3, '#c9d3e6', 8, 'right');
    }
    for (i = 0; i < chat.length; i++) {
      if (chat[i].t <= 0 && !typing) continue;
      ctx.globalAlpha = typing ? 1 : Math.min(1, chat[i].t);
      var line = (chat[i].n ? chat[i].n + ': ' : '') + chat[i].s;
      rect('rgba(7,8,12,.6)', 4, HUDY - 14 - (chat.length - 1 - i) * 10, line.length * 4.3 + 6, 10);
      text(line, 7, HUDY - 13 - (chat.length - 1 - i) * 10, chat[i].n ? '#e9edf5' : '#8a8fa3', 7);
    }
    ctx.globalAlpha = 1;
    if (toast.t > 0) { ctx.globalAlpha = Math.min(1, toast.t * 2); text(toast.s, W / 2, 20, '#e9edf5', 12, 'center'); ctx.globalAlpha = 1; }
    if (near('V', 2) && !shop && zone.safe) text('E: Company Store', W / 2, HUDY - 30, '#ffb347', 8, 'center');
    if (shop && you) {
      rect('rgba(7,8,12,.95)', 110, 60, 260, 120); ctx.strokeStyle = '#454e6b'; ctx.lineWidth = 1; ctx.strokeRect(110.5, 60.5, 259, 119);
      text('COMPANY STORE', 122, 68, '#ffb347', 10); text('SCRIP ' + you.c.gold, 358, 69, '#c9d3e6', 8, 'right');
      for (i = 0; i < SHOP.length; i++) {
        var it = SHOP[i], on = i === shopSel, full = owned(it) >= it.max;
        text((on ? '> ' : '  ') + it.name, 122, 90 + i * 16, on ? '#ffd166' : '#c9d3e6'); text(owned(it) + '/' + it.max, 240, 90 + i * 16, '#8a8fa3');
        text(full ? 'SOLD OUT' : price(it) + ' scrip', 358, 90 + i * 16, full ? '#4a5066' : you.c.gold >= price(it) ? '#6fd08c' : '#e63946', 8, 'right');
      }
      text(SHOP[shopSel].desc, 122, 146, '#8a8fa3'); text('E buy    Esc leave', 122, 162, '#4a5066');
    }
    if (status) { rect('rgba(0,0,0,.7)', 0, 110, W, 30); text(status, W / 2, 120, '#ffd166', 10, 'center'); }
  }

  var last = performance.now(), acc = 0, STEP = 1 / 120;
  function frame(now) {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= STEP) { update(STEP); hit = {}; acc -= STEP; }
    draw(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.MMO = { me: me, keys: keys, hit: function (k) { hit[k] = true; }, send: send, start: start,
    state: function () { return { live: live, zone: zone && zone.id, id: myId, you: you, x: me.x, y: me.y, others: Object.keys(others).map(function (k) { return [others[k].n, Math.round(others[k].tx), Math.round(others[k].ty)]; }),
      mobs: Object.keys(mobs).map(function (k) { return [mobs[k].k, Math.round(mobs[k].tx), Math.round(mobs[k].ty), mobs[k].hp]; }), chat: chat.map(function (c) { return c.n + ': ' + c.s; }), status: status, portals: zone && zone.portals }; },
    rows: function () { return zone ? zone.rows : []; } };
  if (qs.get('auto')) start();
})();
