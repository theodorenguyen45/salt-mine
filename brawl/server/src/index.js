/* Salt Brawl server. One Durable Object per room runs the match: a hunt phase against monsters
   for upgrades, then a brawl between players. Profiles (trophies, wins) live in D1. */
import { MAPS, buildMap, TILE, COLS, ROWS, W, H } from './maps.js';

const LOBBY = 12000, TICK = 50, MAX_PLAYERS = 8, FILL_TO = 4;
const PUBLIC_ROOMS = ['Quarry', 'Furnace', 'Brine Pit', 'Lamp Room', 'The Cage', 'Deep End'];
const UPS = ['pow', 'rapid', 'haste', 'vigor', 'reach'];
const UP_MAX = { pow: 6, rapid: 5, haste: 5, vigor: 5, reach: 3 };
const UP_BAG = ['pow', 'pow', 'pow', 'rapid', 'rapid', 'rapid', 'haste', 'haste', 'vigor', 'vigor', 'vigor', 'reach', 'reach'];
const BOTS = ['Mara', 'Odd', 'Pell', 'Rook', 'Tam', 'Vix', 'Sable'];
const COLORS = 8;
const MOB = [{ hp: 30, sp: 78, dmg: 12, r: 12, drops: 1 }, { hp: 95, sp: 48, dmg: 22, r: 17, drops: 2 }];
/* Skins change looks only, never stats. Some cost coins (earned by playing), some cost gems (bought). */
const SKINS = [{ n: 'Classic' }, { n: 'Bandit', coins: 150 }, { n: 'Halo', coins: 250 }, { n: 'Horns', coins: 400 }, { n: 'Robot', coins: 600 },
  { n: 'Crown', gems: 80 }, { n: 'Ghost', gems: 120 }, { n: 'Inferno', gems: 200 }, { n: 'Galaxy', gems: 300 }];
const PACKS = [{ id: 'small', n: '100 gems', gems: 100, cents: 99 }, { id: 'mid', n: '550 gems', gems: 550, cents: 499 }, { id: 'big', n: '1200 gems', gems: 1200, cents: 999 }];
const TOKEN = /^[A-Za-z0-9-]{16,64}$/;
const owned = row => { try { const a = JSON.parse(row.skins || '[0]'); return Array.isArray(a) ? a : [0]; } catch (e) { return [0]; } };
const shape = row => row ? { name: row.name, trophies: row.trophies, wins: row.wins, matches: row.matches, coins: row.coins, gems: row.gems, skin: row.skin, skins: owned(row) }
  : { name: '', trophies: 0, wins: 0, matches: 0, coins: 0, gems: 0, skin: 0, skins: [0] };
const getRow = (env, token) => env.DB.prepare('SELECT name, trophies, wins, matches, coins, gems, skin, skins FROM profiles WHERE token = ?').bind(token).first();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

async function checkout(env, token, pack) {
  if (!env.STRIPE_KEY) return json({ error: 'Gem purchases are not open yet.' }, 503);
  const site = env.SITE_URL || 'https://theodorenguyen45.github.io/salt-mine/brawl/';
  const f = new URLSearchParams({ mode: 'payment', success_url: site + '?bought=1', cancel_url: site, client_reference_id: token,
    'metadata[gems]': String(pack.gems), 'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(pack.cents), 'line_items[0][price_data][product_data][name]': 'Salt Brawl: ' + pack.n });
  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', body: f, headers: { authorization: 'Bearer ' + env.STRIPE_KEY, 'content-type': 'application/x-www-form-urlencoded' } });
  const d = await r.json();
  return d.url ? json({ url: d.url }) : json({ error: 'Could not start the purchase.' }, 502);
}
async function paid(req, env) {
  if (!env.STRIPE_WEBHOOK_SECRET) return new Response('off', { status: 503 });
  const body = await req.text(), sig = Object.fromEntries((req.headers.get('stripe-signature') || '').split(',').map(x => x.split('=')));
  if (!sig.t || !sig.v1 || Math.abs(Date.now() / 1000 - +sig.t) > 600) return new Response('bad signature', { status: 400 });
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(sig.t + '.' + body)));
  let diff = want.length ^ sig.v1.length; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.v1.charCodeAt(i % sig.v1.length);
  if (diff) return new Response('bad signature', { status: 400 });
  const ev = JSON.parse(body), o = ev.data && ev.data.object;
  if (ev.type !== 'checkout.session.completed' || !o || o.payment_status !== 'paid') return new Response('ignored');
  const token = o.client_reference_id || '', gems = Math.floor(+(o.metadata && o.metadata.gems) || 0);
  if (!TOKEN.test(token) || !PACKS.some(p => p.gems === gems)) return new Response('ignored');
  // the purchases row makes a repeated delivery of the same event credit only once
  const ins = await env.DB.prepare('INSERT OR IGNORE INTO purchases (id, token, gems, ts) VALUES (?, ?, ?, ?)').bind(o.id, token, gems, Date.now()).run();
  if (ins.meta.changes) await env.DB.prepare("INSERT INTO profiles (token, name, gems, ts) VALUES (?1, 'Miner', ?2, ?3) ON CONFLICT(token) DO UPDATE SET gems = gems + ?2").bind(token, gems, Date.now()).run();
  return new Response('ok');
}

const cors = { 'access-control-allow-origin': '*' };
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', ...cors } });
const cleanName = s => String(s || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 12) || 'Miner';
const cleanRoom = s => String(s || '').replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 24) || PUBLIC_ROOMS[0];

/* Classes. Every attack hits whatever is inside its reach and arc; nothing is fired.
   Bruiser: wide swing; skill Slam hits all around and braces. Blade: fast cuts; skill Blink jumps and slashes.
   Ranger: long narrow thrust; skill Volley is a long cone. Warden: pulse all around; skill Shield blocks and heals. */
const CLS = [{ n: 'Bruiser', hp: 130, sp: 145, dmg: 16, cd: 480, range: 58, arc: 1.9, skcd: 8000 },
  { n: 'Blade', hp: 85, sp: 172, dmg: 13, cd: 300, range: 50, arc: 1.3, skcd: 5000 },
  { n: 'Ranger', hp: 90, sp: 150, dmg: 12, cd: 520, range: 150, arc: 0.3, skcd: 7000 },
  { n: 'Warden', hp: 115, sp: 150, dmg: 10, cd: 520, range: 64, arc: 6.3, skcd: 9000 }];
const TAU = Math.PI * 2;
const speed = p => CLS[p.cls].sp + 12 * p.ups.haste;
const cooldown = p => CLS[p.cls].cd * Math.pow(0.86, p.ups.rapid);
const dmg = p => Math.round(CLS[p.cls].dmg * (1 + 0.3 * p.ups.pow));
const maxHp = p => CLS[p.cls].hp + 25 * p.ups.vigor;
const reach = p => CLS[p.cls].range * (1 + 0.12 * p.ups.reach);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const stub = name => env.ROOM.get(env.ROOM.idFromName(name));
    if (url.pathname === '/ws') {
      const room = cleanRoom(url.searchParams.get('room'));
      const u = new URL(req.url); u.searchParams.set('room', room);
      return stub(room).fetch(new Request(u, req));
    }
    if (url.pathname === '/rooms') {
      const list = await Promise.all(PUBLIC_ROOMS.map(async r => {
        try { return await (await stub(r).fetch('https://room/status?room=' + encodeURIComponent(r))).json(); } catch (e) { return { room: r, players: 0, phase: 'lobby', map: '' }; }
      }));
      return json({ rooms: list, max: MAX_PLAYERS });
    }
    if (url.pathname === '/top') {
      const r = await env.DB.prepare('SELECT name, trophies, wins FROM profiles WHERE trophies > 0 ORDER BY trophies DESC, ts ASC LIMIT 10').all();
      return json({ top: r.results });
    }
    if (url.pathname === '/stripe' && req.method === 'POST') return paid(req, env);
    const token = url.searchParams.get('token') || '';
    if (url.pathname === '/me') {
      if (!TOKEN.test(token)) return json({ error: 'bad token' }, 400);
      return json({ you: shape(await getRow(env, token)), skins: SKINS, packs: PACKS, store: !!env.STRIPE_KEY });
    }
    if ((url.pathname === '/buy' || url.pathname === '/equip' || url.pathname === '/checkout') && req.method === 'POST') {
      if (!TOKEN.test(token)) return json({ error: 'bad token' }, 400);
      if (url.pathname === '/checkout') { const pack = PACKS.find(p => p.id === url.searchParams.get('pack')); return pack ? checkout(env, token, pack) : json({ error: 'no such pack' }, 400); }
      const id = Math.floor(+url.searchParams.get('skin')), skin = SKINS[id], row = await getRow(env, token);
      if (!skin) return json({ error: 'no such skin' }, 400);
      const have = row ? owned(row) : [0];
      if (url.pathname === '/equip') {
        if (!have.includes(id)) return json({ error: 'You do not own that skin.' }, 403);
        await env.DB.prepare("INSERT INTO profiles (token, name, skin, ts) VALUES (?1, 'Miner', ?2, ?3) ON CONFLICT(token) DO UPDATE SET skin = ?2").bind(token, id, Date.now()).run();
      } else {
        if (have.includes(id)) return json({ error: 'You already own that skin.' }, 400);
        const cur = skin.gems ? 'gems' : 'coins', price = skin.gems || skin.coins || 0;
        // the balance check is in the UPDATE itself, so two quick buys cannot both spend the same money
        const r = row && await env.DB.prepare(`UPDATE profiles SET ${cur} = ${cur} - ?1, skins = ?2, skin = ?3 WHERE token = ?4 AND ${cur} >= ?1 AND skins = ?5`)
          .bind(price, JSON.stringify(have.concat(id)), id, token, row.skins).run();
        if (!r || !r.meta.changes) return json({ error: 'Not enough ' + cur + '.' }, 402);
      }
      return json({ you: shape(await getRow(env, token)) });
    }
    return new Response('Salt Brawl server', { headers: cors });
  }
};

export class Room {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.players = new Map(); this.nextId = 1; this.name = ''; this.mapIndex = Math.floor(Math.random() * MAPS.length); this.map = buildMap(this.mapIndex);
    this.phase = 'lobby'; this.tEnd = 0; this.tStart = 0; this.timer = null;
    this.mobs = []; this.drops = []; this.events = []; this.order = []; this.eid = 1; this.spawnAt = 0; this.dirty = false; this.cfg = null;
  }

  /* ----- helpers ----- */
  solid(x, y) {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    return tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS || this.map.rows[ty][tx] === '#';
  }
  free(x, y, r) { return !this.solid(x - r, y - r) && !this.solid(x + r, y - r) && !this.solid(x - r, y + r) && !this.solid(x + r, y + r); }
  los(ax, ay, bx, by) {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 14);
    for (let i = 1; i < n; i++) if (this.solid(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
    return true;
  }
  humans() { return [...this.players.values()].filter(p => !p.bot); }
  all() { return [...this.players.values()]; }
  send(p, m) { if (p.ws) { try { p.ws.send(JSON.stringify(m)); } catch (e) { /* closing */ } } }
  cast(m) { const s = JSON.stringify(m); for (const p of this.players.values()) if (p.ws) { try { p.ws.send(s); } catch (e) { /* closing */ } } }
  roster() { return { t: 'ro', list: this.all().map(p => ({ id: p.id, n: p.name, c: p.color, b: p.bot ? 1 : 0, s: p.skin, k: p.cls, u: p.ups, tr: p.prof ? p.prof.trophies : 0 })) }; }
  mapMsg() { return { name: this.map.name, rows: this.map.rows, w: W, h: H, tile: TILE }; }
  place(p, i) { const s = this.map.spawns[i % this.map.spawns.length]; p.x = s.x; p.y = s.y; if (p.ws) this.send(p, { t: 'tp', x: p.x, y: p.y }); }

  async loadProfile(token, name) {
    const prof = shape(await getRow(this.env, token));
    prof.name = cleanName(name || prof.name);
    return prof;
  }
  saveProfile(p, tr, win, coins) {
    return this.env.DB.prepare('INSERT INTO profiles (token, name, trophies, wins, matches, coins, ts) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?6) ' +
      'ON CONFLICT(token) DO UPDATE SET name = ?2, trophies = trophies + ?3, wins = wins + ?4, matches = matches + 1, coins = coins + ?5, ts = ?6')
      .bind(p.token, p.name, tr, win, coins, Date.now()).run().catch(e => console.error('save failed', e && e.message));
  }

  newPlayer(o) {
    return Object.assign({ id: this.nextId++, ws: null, token: '', bot: false, name: 'Miner', color: 0, skin: 0, cls: 0, skAt: 0, guardUntil: 0, guard: 1, prof: null, x: 0, y: 0, aim: 0, fire: false,
      hp: 100, alive: 1, ups: { pow: 0, rapid: 0, haste: 0, vigor: 0, reach: 0 }, cdAt: 0, dashAt: 0, dashUntil: 0, inv: 0, respawnAt: 0, kills: 0, moveAt: Date.now(), strafe: 1, strafeAt: 0 }, o);
  }

  /* ----- connections ----- */
  async fetch(req) {
    const url = new URL(req.url);
    this.name = this.name || cleanRoom(url.searchParams.get('room'));
    if (req.headers.get('Upgrade') !== 'websocket') return json({ room: this.name, players: this.humans().length, phase: this.phase, map: this.map.name });
    const token = url.searchParams.get('token') || '';
    if (!TOKEN.test(token)) return new Response('bad token', { status: 400 });
    if (this.humans().length >= MAX_PLAYERS) return new Response('room full', { status: 503 });
    if (!this.cfg) this.cfg = url.searchParams.get('fast') && /^test-/.test(this.name) ? { hunt: 9000, ready: 1500, ringWait: 3000, ringShrink: 8000, result: 2500 } : { hunt: 45000, ready: 4000, ringWait: 25000, ringShrink: 40000, result: 9000 };
    const prof = await this.loadProfile(token, url.searchParams.get('name'));
    for (const q of this.all()) if (q.token === token) { try { q.ws.close(4000, 'signed in elsewhere'); } catch (e) { /* gone */ } this.drop(q); }

    const pair = new WebSocketPair(), client = pair[0], ws = pair[1];
    ws.accept();
    const used = new Set(this.all().map(q => q.color));
    let color = Math.max(0, Math.min(COLORS - 1, +url.searchParams.get('color') || 0));
    for (let i = 0; i < COLORS && used.has(color); i++) color = (color + 1) % COLORS;
    const p = this.newPlayer({ ws, token, name: prof.name, prof, color, skin: prof.skin, cls: Math.max(0, Math.min(CLS.length - 1, Math.floor(+url.searchParams.get('class')) || 0)), alive: this.phase === 'lobby' || this.phase === 'result' ? 1 : 2 });
    p.hp = maxHp(p); this.players.set(p.id, p);
    const s = this.map.spawns[(p.id - 1) % this.map.spawns.length]; p.x = s.x; p.y = s.y;
    this.send(p, { t: 'hi', id: p.id, room: this.name, map: this.mapMsg(), phase: this.phase, left: Math.max(0, this.tEnd - Date.now()), x: p.x, y: p.y, you: prof, caps: UP_MAX });
    this.cast(this.roster());
    if (this.phase === 'lobby' && !this.tEnd) this.setPhase('lobby', LOBBY);
    ws.addEventListener('message', e => { try { this.onMsg(p, e.data); } catch (err) { console.error(err && err.stack || err); } });
    const bye = () => this.drop(p);
    ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    if (!this.timer) this.timer = setInterval(() => { try { this.tick(); } catch (err) { console.error(err && err.stack || err); } }, TICK);
    return new Response(null, { status: 101, webSocket: client });
  }

  drop(p) {
    if (!this.players.delete(p.id)) return;
    if (this.phase === 'brawl' && p.alive === 1) this.order.push(p);
    if (!this.humans().length) {
      for (const q of this.all()) this.players.delete(q.id);
      this.phase = 'lobby'; this.tEnd = 0; this.mobs = []; this.drops = [];
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
      return;
    }
    this.cast(this.roster());
  }

  onMsg(p, raw) {
    if (typeof raw !== 'string' || raw.length > 300) return;
    const m = JSON.parse(raw), now = Date.now();
    if (m.t === 'i') {
      const x = +m.x, y = +m.y, a = +m.a;
      if (isFinite(a)) p.aim = a;
      p.fire = !!m.f;
      if (m.d) this.skill(p, now);
      if (p.alive !== 1 || !isFinite(x) || !isFinite(y)) return;
      const el = Math.min(1, (now - p.moveAt) / 1000), lim = speed(p) * 1.2 * el + 34;
      p.moveAt = now;
      if (Math.hypot(x - p.x, y - p.y) > lim || !this.free(x, y, 10)) { this.send(p, { t: 'tp', x: p.x, y: p.y }); return; }
      p.x = x; p.y = y;
    } else if (m.t === 'start') {
      if (this.phase === 'lobby') this.begin();
    }
  }

  /* ----- match flow ----- */
  setPhase(ph, ms) { this.phase = ph; this.tStart = Date.now(); this.tEnd = ms ? this.tStart + ms : 0; this.cast({ t: 'ph', phase: ph, left: ms || 0 }); }
  begin() {
    const names = BOTS.slice().sort(() => Math.random() - 0.5), used = new Set(this.all().map(q => q.color));
    while (this.players.size < FILL_TO) {
      let c = 0; while (used.has(c)) c++;
      used.add(c);
      const b = this.newPlayer({ bot: true, name: names.pop(), color: c % COLORS, cls: Math.floor(Math.random() * CLS.length), skin: Math.random() < 0.5 ? 1 + Math.floor(Math.random() * (SKINS.length - 1)) : 0 });
      this.players.set(b.id, b);
    }
    this.all().forEach((p, i) => { p.ups = { pow: 0, rapid: 0, haste: 0, vigor: 0, reach: 0 }; p.hp = maxHp(p); p.alive = 1; p.kills = 0; p.inv = 0; p.skAt = 0; p.guardUntil = 0; this.place(p, i); });
    this.mobs = []; this.drops = []; this.order = []; this.spawnAt = Date.now() + 800;
    this.cast(this.roster()); this.setPhase('hunt', this.cfg.hunt);
  }
  toReady() {
    this.mobs = [];
    this.all().forEach((p, i) => { if (p.alive !== 2) { p.alive = 1; p.hp = maxHp(p); p.inv = Date.now() + this.cfg.ready + 600; this.place(p, i); } });
    this.setPhase('ready', this.cfg.ready);
  }
  finish() {
    const alive = this.all().filter(p => p.alive === 1).sort((a, b) => b.hp - a.hp);
    const ranked = alive.concat(this.order.slice().reverse());
    const list = ranked.map((p, i) => {
      const tr = [30, 15, 5][i] || 0, coins = 10 + p.kills * 5 + (i === 0 ? 20 : 0);
      if (p.prof && this.players.has(p.id)) {
        p.prof.trophies += tr; p.prof.matches++; p.prof.coins += coins; if (i === 0) p.prof.wins++;
        this.state.waitUntil(this.saveProfile(p, tr, i === 0 ? 1 : 0, coins));
        this.send(p, { t: 'you', you: p.prof });
      }
      return { id: p.id, n: p.name, c: p.color, b: p.bot ? 1 : 0, s: p.skin, k: p.cls, place: i + 1, kills: p.kills, tr, coins };
    });
   
    this.cast({ t: 'res', list });
    this.setPhase('result', this.cfg.result);
  }
  toLobby() {
    for (const p of this.all()) if (p.bot) this.players.delete(p.id);
    this.mapIndex = (this.mapIndex + 1) % MAPS.length; this.map = buildMap(this.mapIndex);
    this.mobs = []; this.drops = []; this.order = [];
    this.cast({ t: 'map', map: this.mapMsg() });
    this.all().forEach((p, i) => { p.ups = { pow: 0, rapid: 0, haste: 0, vigor: 0, reach: 0 }; p.hp = maxHp(p); p.alive = 1; p.kills = 0; this.place(p, i); });
    this.cast(this.roster()); this.setPhase('lobby', LOBBY);
  }

  /* ----- combat ----- */
  hurt(p, n, by, now) {
    if (p.alive !== 1 || now < p.inv) return;
    if (now < p.guardUntil) n *= p.guard;
    p.hp -= n;
    this.events.push({ k: 'hit', x: Math.round(p.x), y: Math.round(p.y), n: Math.round(n), id: p.id });
    if (p.hp > 0) return;
    p.hp = 0; p.alive = 0;
    this.events.push({ k: 'ko', x: Math.round(p.x), y: Math.round(p.y), id: p.id, by: by ? by.id : 0 });
    if (this.phase === 'hunt') {
      p.respawnAt = now + 2500;
      const own = UPS.filter(u => p.ups[u] > 0);
      if (own.length) { const u = own[Math.floor(Math.random() * own.length)]; p.ups[u]--; this.drops.push({ id: this.eid++, k: u, x: p.x, y: p.y, till: now + 20000 }); this.dirty = true; }
    } else {
      this.order.push(p);
      if (by && by !== p) by.kills++;
    }
  }
  /* Hit everything within range of p and inside the arc centred on angle a. */
  strike(p, a, range, arc, amount, now) {
    const ok = (x, y, r) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d > range + r) return false;
      if (d > 16 && arc < 6) { let da = (Math.atan2(y - p.y, x - p.x) - a) % TAU; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU; if (Math.abs(da) > arc / 2) return false; }
      return this.los(p.x, p.y, x, y);
    };
    if (this.phase === 'hunt') {
      for (let j = this.mobs.length - 1; j >= 0; j--) {
        const m = this.mobs[j];
        if (!ok(m.x, m.y, MOB[m.k].r)) continue;
        m.hp -= amount;
        this.events.push({ k: 'hit', x: Math.round(m.x), y: Math.round(m.y), n: Math.round(amount), o: p.id });
        if (m.hp <= 0) {
          this.mobs.splice(j, 1); this.events.push({ k: 'pop', x: Math.round(m.x), y: Math.round(m.y), m: m.k });
          for (let d = 0; d < MOB[m.k].drops; d++) this.drops.push({ id: this.eid++, k: UP_BAG[Math.floor(Math.random() * UP_BAG.length)], x: m.x + (d ? 18 : 0), y: m.y + (d ? 10 : 0), till: now + 20000 });
        }
      }
    } else if (this.phase === 'brawl') {
      for (const q of this.all()) if (q !== p && q.alive === 1 && ok(q.x, q.y, 12)) this.hurt(q, amount, p, now);
    }
  }
  attack(p, now) {
    p.cdAt = now + cooldown(p);
    const c = CLS[p.cls], r = reach(p);
    this.strike(p, p.aim, r, c.arc, dmg(p), now);
    this.events.push({ k: 'sw', id: p.id, a: Math.round(p.aim * 100), r: Math.round(r), w: Math.round(c.arc * 100) });
  }
  skill(p, now) {
    if (p.alive !== 1 || now < p.skAt || this.phase === 'ready' || this.phase === 'result') return;
    p.skAt = now + CLS[p.cls].skcd;
    const ev = { k: 'sk', id: p.id, c: p.cls, fx: Math.round(p.x), fy: Math.round(p.y), a: Math.round(p.aim * 100), r: 0 }, mult = 1 + 0.12 * p.ups.reach;
    if (p.cls === 0) { ev.r = Math.round(105 * mult); this.strike(p, 0, ev.r, 7, dmg(p) * 1.7, now); p.guardUntil = now + 2000; p.guard = 0.6; }
    else if (p.cls === 1) {
      const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
      for (let d = 0; d < 150 && this.free(p.x + dx * 6, p.y + dy * 6, 10); d += 6) { p.x += dx * 6; p.y += dy * 6; }
      p.moveAt = now; if (p.ws) this.send(p, { t: 'tp', x: p.x, y: p.y });
      ev.r = Math.round(62 * mult); this.strike(p, 0, ev.r, 7, dmg(p) * 1.8, now);
    } else if (p.cls === 2) { ev.r = Math.round(reach(p) * 1.35); this.strike(p, p.aim, ev.r, 0.9, dmg(p) * 2, now); }
    else { p.guardUntil = now + 2500; p.guard = 0.3; p.hp = Math.min(maxHp(p), p.hp + 30); }
    ev.x = Math.round(p.x); ev.y = Math.round(p.y);
    this.events.push(ev);
  }
  botThink(b, dt, now) {
    let tgt = null, best = 1e9, goal = null; const rng = reach(b), keep = rng * 0.7;
    if (this.phase === 'hunt') {
      for (const d of this.drops) { const dd = Math.hypot(d.x - b.x, d.y - b.y); if (dd < 220 && UP_MAX[d.k] > b.ups[d.k] && dd < best) { best = dd; goal = d; } }
      best = 1e9;
      for (const m of this.mobs) { const dd = Math.hypot(m.x - b.x, m.y - b.y); if (dd < best) { best = dd; tgt = m; } }
    } else if (this.phase === 'brawl') {
      for (const q of this.players.values()) { if (q === b || q.alive !== 1) continue; const dd = Math.hypot(q.x - b.x, q.y - b.y); if (dd < best) { best = dd; tgt = q; } }
    }
    let vx = 0, vy = 0;
    if (goal) { vx = goal.x - b.x; vy = goal.y - b.y; }
    else if (tgt) {
      const dx = tgt.x - b.x, dy = tgt.y - b.y, d = best || 1, dir = d > keep + 10 ? 1 : d < keep - 25 ? -1 : 0;
      if (now > b.strafeAt) { b.strafeAt = now + 700 + Math.random() * 900; b.strafe = Math.random() < 0.5 ? -1 : 1; }
      vx = dx / d * dir + -dy / d * b.strafe * 0.8; vy = dy / d * dir + dx / d * b.strafe * 0.8;
    }
    if (this.phase === 'brawl') {
      const cx = W / 2 - b.x, cy = H / 2 - b.y, dc = Math.hypot(cx, cy);
      if (dc > this.ring(now) - 40) { vx = cx; vy = cy; }
    }
    const l = Math.hypot(vx, vy);
    if (l > 0.01) {
      const s = speed(b) * 0.92 * dt, nx = b.x + vx / l * s, ny = b.y + vy / l * s;
      if (this.free(nx, b.y, 10)) b.x = nx; else b.strafe = -b.strafe;
      if (this.free(b.x, ny, 10)) b.y = ny; else b.strafe = -b.strafe;
    }
    b.fire = false;
    if (tgt && this.los(b.x, b.y, tgt.x, tgt.y)) {
      b.aim = Math.atan2(tgt.y - b.y, tgt.x - b.x) + (Math.random() - 0.5) * 0.16;
      b.fire = best < rng + 14;
      if (now >= b.skAt && (b.cls === 0 ? best < 95 : b.cls === 1 ? best < 190 && best > 60 : b.cls === 2 ? best < rng * 1.3 : b.hp < maxHp(b) * 0.6)) this.skill(b, now);
    }
  }
  ring(now) {
    const c = this.cfg, t = now - this.tStart;
    return t < c.ringWait ? 640 : Math.max(0, 640 - 540 * (t - c.ringWait) / c.ringShrink);
  }

  /* ----- the loop ----- */
  tick() {
    const now = Date.now(), dt = TICK / 1000, ph = this.phase, list = this.all();
    if (ph === 'lobby' && this.tEnd && now >= this.tEnd) this.begin();
    else if (ph === 'hunt' && now >= this.tEnd) this.toReady();
    else if (ph === 'ready' && now >= this.tEnd) this.setPhase('brawl', 0);
    else if (ph === 'result' && now >= this.tEnd) this.toLobby();

    for (const p of list) {
      if (p.bot && p.alive === 1) this.botThink(p, dt, now);
      if (this.phase === 'hunt' && p.alive === 0 && now >= p.respawnAt) { p.alive = 1; p.hp = maxHp(p); p.inv = now + 1500; this.place(p, Math.floor(Math.random() * 8)); }
      if (p.alive === 1 && p.fire && now >= p.cdAt && this.phase !== 'ready' && this.phase !== 'result') this.attack(p, now);
    }

    if (this.phase === 'hunt') {
      const active = list.filter(p => p.alive === 1), cap = 4 + 2 * list.length;
      if (now >= this.spawnAt && this.mobs.length < cap && active.length) {
        this.spawnAt = now + 1100;
        const far = this.map.lairs.filter(l => active.every(p => Math.hypot(p.x - l.x, p.y - l.y) > 130));
        const at = (far.length ? far : this.map.lairs)[Math.floor(Math.random() * (far.length || this.map.lairs.length))];
        const kind = now - this.tStart > 12000 && Math.random() < 0.22 ? 1 : 0;
        this.mobs.push({ id: this.eid++, k: kind, x: at.x, y: at.y, hp: MOB[kind].hp, cd: 0 });
      }
      for (const m of this.mobs) {
        const def = MOB[m.k]; let tgt = null, best = 1e9;
        for (const p of active) { const d = Math.hypot(p.x - m.x, p.y - m.y); if (d < best) { best = d; tgt = p; } }
        if (!tgt) continue;
        if (best > 18) {
          const vx = (tgt.x - m.x) / best * def.sp * dt, vy = (tgt.y - m.y) / best * def.sp * dt;
          if (this.free(m.x + vx, m.y, 9)) m.x += vx; else if (this.free(m.x, m.y + Math.sign(vy || 1) * def.sp * dt, 9)) m.y += Math.sign(vy || 1) * def.sp * dt;
          if (this.free(m.x, m.y + vy, 9)) m.y += vy; else if (this.free(m.x + Math.sign(vx || 1) * def.sp * dt, m.y, 9)) m.x += Math.sign(vx || 1) * def.sp * dt;
        }
        if (best < def.r + 14 && now >= m.cd) { m.cd = now + 800; this.hurt(tgt, def.dmg, null, now); }
      }
    }

    // pickups
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (now >= d.till) { this.drops.splice(i, 1); continue; }
      for (const p of list) {
        if (p.alive !== 1 || Math.hypot(p.x - d.x, p.y - d.y) > 24 || p.ups[d.k] >= UP_MAX[d.k]) continue;
        p.ups[d.k]++; if (d.k === 'vigor') p.hp = Math.min(maxHp(p), p.hp + 25);
        this.events.push({ k: 'pick', x: Math.round(d.x), y: Math.round(d.y), id: p.id, u: d.k });
        this.drops.splice(i, 1); this.dirty = true; break;
      }
    }

    let ring = 0;
    if (this.phase === 'brawl') {
      ring = this.ring(now);
      for (const p of list) {
        if (p.alive !== 1 || Math.hypot(p.x - W / 2, p.y - H / 2) <= ring) continue;
        p.hp -= 14 * dt;
        if (p.hp <= 0) { p.hp = 0; p.alive = 0; this.order.push(p); this.events.push({ k: 'ko', x: Math.round(p.x), y: Math.round(p.y), id: p.id, by: 0 }); }
      }
      const left = this.all().filter(p => p.alive === 1);
      if (left.length <= 1 || !left.some(p => !p.bot)) this.finish();
    }

    if (this.dirty) { this.dirty = false; this.cast(this.roster()); }
    const snap = { t: 's', l: this.tEnd ? Math.max(0, this.tEnd - now) : 0, r: Math.round(ring),
      p: this.all().map(p => [p.id, Math.round(p.x), Math.round(p.y), Math.round(p.aim * 100), Math.max(0, Math.ceil(p.hp)), maxHp(p), p.alive, p.kills]),
      m: this.mobs.map(m => [m.id, m.k, Math.round(m.x), Math.round(m.y), Math.max(0, Math.ceil(m.hp))]),
      d: this.drops.map(d => [d.id, UPS.indexOf(d.k), Math.round(d.x), Math.round(d.y)]) };
    if (this.events.length) { snap.e = this.events; this.events = []; }
    this.cast(snap);
  }
}
