/* Lantern Debt Online: one Durable Object per zone holds the live world; characters are saved in D1. */
import { ZONES, MOBS, buildZone } from './zones.js';

const T = 16, TICK = 100, MAX_PLAYERS = 60;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SHOP = { tonic: { base: 5, max: 5 }, edge: { base: 30, max: 5 }, coat: { base: 30, max: 5 } };
const cors = { 'access-control-allow-origin': '*' };

export const maxHp = c => 12 + (c.lvl - 1) * 2 + c.coat * 5;
export const damage = c => 2 + (c.lvl - 1) + c.edge * 2;
export const xpNeed = l => 10 + l * l * 6;
const price = (c, id) => id === 'tonic' ? SHOP.tonic.base : SHOP[id].base * (c[id] + 1);
const cleanName = s => String(s || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 12) || 'Miner';

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ws' || url.pathname === '/zone') {
      const zone = url.searchParams.get('zone') || 'camp';
      if (!ZONES[zone]) return new Response('unknown zone', { status: 400, headers: cors });
      return env.ZONE.get(env.ZONE.idFromName(zone)).fetch(req);
    }
    return new Response('Lantern Debt Online server', { headers: cors });
  }
};

export class Zone {
  constructor(state, env) {
    this.state = state; this.env = env;
    this.players = new Map(); this.nextId = 1; this.zone = null; this.mobs = []; this.timer = null; this.ticks = 0; this.events = [];
  }

  init(id) {
    if (this.zone) return;
    this.zone = buildZone(id);
    this.mobs = this.zone.spawns.map((s, i) => ({
      id: i, kind: s.kind, hx: s.x * T + 8, hy: s.y * T + 8, x: s.x * T + 8, y: s.y * T + 8,
      hp: MOBS[s.kind].hp, cd: 0, deadUntil: 0, tgt: 0, wx: 0, wy: 0, wt: 0, by: new Set()
    }));
  }

  solid(px, py) {
    const tx = Math.floor(px / T), ty = Math.floor(py / T), z = this.zone;
    if (tx < 0 || ty < 0 || tx >= z.w || ty >= z.h) return true;
    const ch = z.rows[ty][tx];
    return ch === '#' || ch === 'B' || ch === 'V';
  }
  free(x, y, r) { return !this.solid(x - r, y - r) && !this.solid(x + r, y - r) && !this.solid(x - r, y + r) && !this.solid(x + r, y + r); }

  async load(token, name) {
    const row = await this.env.DB.prepare('SELECT data FROM chars WHERE token = ?').bind(token).first();
    if (row) { try { return JSON.parse(row.data); } catch (e) { /* fall through to a new character */ } }
    return { name: cleanName(name), lvl: 1, xp: 0, gold: 0, edge: 0, coat: 0, tonics: 2, hp: 12, kills: 0, deaths: 0 };
  }
  save(p) {
    p.c.hp = Math.max(1, Math.round(p.hp));
    return this.env.DB.prepare('INSERT INTO chars (token, name, data, ts) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(token) DO UPDATE SET name = ?2, data = ?3, ts = ?4')
      .bind(p.token, p.c.name, JSON.stringify(p.c), Date.now()).run().catch(e => console.error('save failed', e && e.message));
  }

  async fetch(req) {
    const url = new URL(req.url), id = url.searchParams.get('zone') || 'camp';
    this.init(id);
    if (req.headers.get('Upgrade') !== 'websocket') {
      return new Response(JSON.stringify({ zone: id, name: this.zone.name, players: this.players.size }), { headers: { 'content-type': 'application/json', ...cors } });
    }
    const token = url.searchParams.get('token') || '';
    if (!/^[A-Za-z0-9-]{16,64}$/.test(token)) return new Response('bad token', { status: 400 });
    if (this.players.size >= MAX_PLAYERS) return new Response('zone full', { status: 503 });
    const c = await this.load(token, url.searchParams.get('name'));
    for (const q of this.players.values()) if (q.token === token) { try { q.ws.close(4000, 'signed in elsewhere'); } catch (e) { /* gone */ } this.drop(q, false); }

    const pair = new WebSocketPair(), client = pair[0], ws = pair[1];
    ws.accept();
    const from = url.searchParams.get('from'), gate = this.zone.portals.find(g => g.to === from);
    const at = gate || this.zone.start;
    const p = { id: this.nextId++, ws, token, c, x: at.x * T + 8, y: at.y * T + 8, d: 2, hp: this.zone.safe ? maxHp(c) : Math.min(maxHp(c), c.hp || maxHp(c)),
      atk: 0, sw: 0, chatAt: 0, moveAt: Date.now() };
    this.players.set(ws, p);
    this.send(p, { t: 'hi', id: p.id, zone: { id, name: this.zone.name, safe: this.zone.safe, w: this.zone.w, h: this.zone.h, rows: this.zone.rows, portals: this.zone.portals },
      you: this.sheet(p), x: p.x, y: p.y,
      players: [...this.players.values()].filter(q => q !== p).map(q => ({ id: q.id, n: q.c.name, l: q.c.lvl })),
      mobs: this.mobs.map(m => ({ id: m.id, k: m.kind, mhp: MOBS[m.kind].hp })) });
    this.cast({ t: 'j', id: p.id, n: c.name, l: c.lvl }, p);
    ws.addEventListener('message', e => { try { this.onMsg(p, e.data); } catch (err) { console.error(err && err.stack || err); } });
    const bye = () => this.drop(p, true);
    ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    if (!this.timer) this.timer = setInterval(() => { try { this.tick(); } catch (err) { console.error(err && err.stack || err); } }, TICK);
    return new Response(null, { status: 101, webSocket: client });
  }

  sheet(p) { return { c: p.c, hp: p.hp, mhp: maxHp(p.c), dmg: damage(p.c), need: xpNeed(p.c.lvl) }; }
  send(p, m) { try { p.ws.send(JSON.stringify(m)); } catch (e) { /* closing */ } }
  cast(m, except) { const s = JSON.stringify(m); for (const q of this.players.values()) if (q !== except) { try { q.ws.send(s); } catch (e) { /* closing */ } } }
  drop(p, save) {
    if (!this.players.delete(p.ws)) return;
    if (save) this.state.waitUntil(this.save(p));
    this.cast({ t: 'l', id: p.id });
    if (!this.players.size && this.timer) { clearInterval(this.timer); this.timer = null; }
  }
  async move(p, to, extra) {
    await this.save(p);
    this.send(p, Object.assign({ t: 'go', to }, extra || {}));
    this.drop(p, false);
    try { p.ws.close(1000, 'travel'); } catch (e) { /* gone */ }
  }

  onMsg(p, raw) {
    if (typeof raw !== 'string' || raw.length > 400) return;
    const m = JSON.parse(raw), now = Date.now();
    if (m.t === 'm') {
      const x = +m.x, y = +m.y;
      if (!isFinite(x) || !isFinite(y)) return;
      const lim = 90 * Math.min(1, (now - p.moveAt) / 1000) + 26;
      if (Math.hypot(x - p.x, y - p.y) > lim || !this.free(x, y, 5)) { this.send(p, { t: 'pos', x: p.x, y: p.y }); p.moveAt = now; return; }
      p.x = x; p.y = y; p.d = m.d & 3; p.moveAt = now;
    } else if (m.t === 'a') {
      if (now - p.atk < 330) return;
      p.atk = now; p.sw = 3; p.d = m.d & 3;
      const hx = p.x + DIRS[p.d][0] * 13, hy = p.y + DIRS[p.d][1] * 13;
      for (const mob of this.mobs) {
        if (mob.deadUntil || Math.hypot(mob.x - hx, mob.y - hy) > (mob.kind === 'auditor' ? 26 : 20)) continue;
        const n = damage(p.c);
        mob.hp -= n; mob.tgt = p.id; mob.by.add(p.token);
        mob.x += DIRS[p.d][0] * 5 * (this.free(mob.x + DIRS[p.d][0] * 5, mob.y, 4) ? 1 : 0); mob.y += DIRS[p.d][1] * 5 * (this.free(mob.x, mob.y + DIRS[p.d][1] * 5, 4) ? 1 : 0);
        this.events.push({ k: 'hit', x: Math.round(mob.x), y: Math.round(mob.y), n });
        if (mob.hp <= 0) this.kill(mob);
      }
    } else if (m.t === 'c') {
      if (now - p.chatAt < 900) return;
      const s = String(m.s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 120);
      if (!s) return;
      p.chatAt = now; this.cast({ t: 'c', id: p.id, n: p.c.name, s });
    } else if (m.t === 'q') {
      if (p.c.tonics > 0 && p.hp < maxHp(p.c)) { p.c.tonics--; p.hp = Math.min(maxHp(p.c), p.hp + 8); this.send(p, Object.assign({ t: 'u', note: 'Tonic.' }, this.sheet(p))); }
    } else if (m.t === 'buy') {
      const it = SHOP[m.id];
      if (!it || !this.zone.safe) return;
      const own = m.id === 'tonic' ? p.c.tonics : p.c[m.id], cost = price(p.c, m.id);
      if (own >= it.max) return this.send(p, Object.assign({ t: 'u', note: 'You have all of that we sell.' }, this.sheet(p)));
      if (p.c.gold < cost) return this.send(p, Object.assign({ t: 'u', note: 'Not enough scrip.' }, this.sheet(p)));
      p.c.gold -= cost;
      if (m.id === 'tonic') p.c.tonics++; else p.c[m.id]++;
      p.hp = maxHp(p.c);
      this.state.waitUntil(this.save(p));
      this.send(p, Object.assign({ t: 'u', note: 'Bought.' }, this.sheet(p)));
    } else if (m.t === 'go') {
      const g = this.zone.portals.find(g => Math.hypot(g.x * T + 8 - p.x, g.y * T + 8 - p.y) < 22);
      if (g) this.state.waitUntil(this.move(p, g.to));
    }
  }

  kill(mob) {
    const def = MOBS[mob.kind];
    mob.deadUntil = Date.now() + def.respawn * 1000; mob.hp = 0;
    this.events.push({ k: 'kill', x: Math.round(mob.x), y: Math.round(mob.y), n: def.name });
    for (const p of this.players.values()) {
      if (!mob.by.has(p.token)) continue;
      const gold = def.gold[0] + Math.floor(Math.random() * (def.gold[1] - def.gold[0] + 1));
      p.c.gold += gold; p.c.xp += def.xp; p.c.kills = (p.c.kills || 0) + 1;
      let note = '+' + def.xp + ' xp, +' + gold + ' scrip';
      while (p.c.xp >= xpNeed(p.c.lvl)) { p.c.xp -= xpNeed(p.c.lvl); p.c.lvl++; p.hp = maxHp(p.c); note = 'Level ' + p.c.lvl + '!'; this.events.push({ k: 'lvl', x: Math.round(p.x), y: Math.round(p.y), n: p.c.name + ' is level ' + p.c.lvl }); }
      this.send(p, Object.assign({ t: 'u', note }, this.sheet(p)));
    }
    mob.by.clear();
  }

  tick() {
    const now = Date.now(), dt = TICK / 1000, list = [...this.players.values()];
    this.ticks++;
    for (const mob of this.mobs) {
      const def = MOBS[mob.kind];
      if (mob.deadUntil) {
        if (now < mob.deadUntil) continue;
        mob.deadUntil = 0; mob.hp = def.hp; mob.x = mob.hx; mob.y = mob.hy; mob.tgt = 0;
      }
      if (mob.cd > 0) mob.cd -= dt;
      let tgt = null, best = 150;
      for (const p of list) {
        const d = Math.hypot(p.x - mob.x, p.y - mob.y);
        if (d < best || (p.id === mob.tgt && d < 220)) { if (p.id === mob.tgt) { tgt = p; break; } tgt = p; best = d; }
      }
      mob.tgt = tgt ? tgt.id : 0;
      let gx, gy, sp = def.sp;
      if (tgt) { gx = tgt.x; gy = tgt.y; }
      else {
        mob.wt -= dt;
        if (mob.wt <= 0) { mob.wt = 1.5 + Math.random() * 3; mob.wx = mob.hx + (Math.random() - 0.5) * 80; mob.wy = mob.hy + (Math.random() - 0.5) * 80; }
        gx = mob.wx; gy = mob.wy; sp *= 0.35;
        if (mob.hp < def.hp) mob.hp = Math.min(def.hp, mob.hp + def.hp * 0.05 * dt);
      }
      const d = Math.hypot(gx - mob.x, gy - mob.y);
      if (d > 11) {
        const vx = (gx - mob.x) / d * sp * dt, vy = (gy - mob.y) / d * sp * dt;
        if (this.free(mob.x + vx, mob.y, 4)) mob.x += vx;
        if (this.free(mob.x, mob.y + vy, 4)) mob.y += vy;
      }
      if (tgt && d < (mob.kind === 'auditor' ? 20 : 14) && mob.cd <= 0) {
        mob.cd = 1; tgt.hp -= def.dmg; tgt.hitAt = now;
        this.events.push({ k: 'ouch', x: Math.round(tgt.x), y: Math.round(tgt.y), n: def.dmg, id: tgt.id });
      }
    }
    for (const p of list) {
      if (p.sw > 0) p.sw--;
      if (this.zone.safe && p.hp < maxHp(p.c)) p.hp = maxHp(p.c);
      else if (p.hp > 0 && p.hp < maxHp(p.c) && now - (p.hitAt || 0) > 6000 && this.ticks % 30 === 0) p.hp++;
      if (p.hp <= 0) {
        p.c.deaths = (p.c.deaths || 0) + 1;
        const lost = Math.floor(p.c.gold * 0.2); p.c.gold -= lost; p.hp = maxHp(p.c);
        this.cast({ t: 'c', id: 0, n: '', s: p.c.name + ' was carried out.' }, p);
        this.state.waitUntil(this.move(p, 'camp', { dead: 1, lost }));
      }
    }
    if (this.ticks % 300 === 0) for (const p of this.players.values()) this.state.waitUntil(this.save(p));
    const snap = { t: 's',
      p: [...this.players.values()].map(p => [p.id, Math.round(p.x), Math.round(p.y), p.d, Math.max(0, Math.round(p.hp)), maxHp(p.c), p.sw > 0 ? 1 : 0, p.c.lvl]),
      m: this.mobs.map(m => [m.id, Math.round(m.x), Math.round(m.y), Math.max(0, Math.ceil(m.hp))]) };
    if (this.events.length) { snap.e = this.events; this.events = []; }
    this.cast(snap);
  }
}
