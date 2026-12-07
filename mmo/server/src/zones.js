/* Zone layouts for Lantern Debt Online. Built from a fixed seed, so every server start gives the same world. */
export const ZONES = {
  camp: { name: 'The Camp', safe: true, portals: [{ to: 'works' }] },
  works: { name: 'The Upper Works', seed: 1207, portals: [{ to: 'camp' }, { to: 'deeps' }], mobs: { pale: 16 } },
  deeps: { name: 'The Deeps', seed: 4411, portals: [{ to: 'works' }], mobs: { pale: 8, ear: 12, auditor: 1 } }
};

export const MOBS = {
  pale: { name: 'Pale One', hp: 8, dmg: 1, sp: 46, xp: 5, gold: [1, 3], respawn: 20 },
  ear: { name: 'Listener', hp: 22, dmg: 3, sp: 58, xp: 14, gold: [3, 7], respawn: 30 },
  auditor: { name: 'The Auditor', hp: 400, dmg: 8, sp: 38, xp: 160, gold: [40, 60], respawn: 300 }
};

function rng(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function camp() {
  const w = 30, h = 18, g = [];
  for (let y = 0; y < h; y++) {
    g.push([]);
    for (let x = 0; x < w; x++) g[y].push(x === 0 || y === 0 || x === w - 1 || y === h - 1 ? '#' : '.');
  }
  for (const [x, y] of [[9, 5], [20, 5], [9, 12], [20, 12]]) { g[y][x] = '#'; g[y][x + 1] = '#'; }
  g[3][6] = 'V'; g[8][14] = 'B'; g[9][27] = '0';
  return { w, h, g, portals: [{ x: 27, y: 9 }], spawns: [], start: { x: 14, y: 10 } };
}

function cave(def) {
  const w = 56, h = 36, r = rng(def.seed);
  let g = [];
  for (let y = 0; y < h; y++) { g.push([]); for (let x = 0; x < w; x++) g[y].push(x < 2 || y < 2 || x > w - 3 || y > h - 3 || r() < 0.43 ? '#' : '.'); }
  for (let it = 0; it < 5; it++) {
    const n = g.map(row => row.slice());
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g[y + dy][x + dx] === '#') c++;
      n[y][x] = c >= 5 ? '#' : '.';
    }
    g = n;
  }
  // keep only the cave joined to the middle
  let sx = w >> 1, sy = h >> 1;
  for (let d = 0; g[sy][sx] === '#' && d < w; d++) sx = (w >> 1) + (d % 2 ? d : -d) / 2 | 0;
  const seen = new Set([sx + ',' + sy]), q = [[sx, sy]], dist = { [sx + ',' + sy]: 0 };
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = (x + dx) + ',' + (y + dy);
      if (g[y + dy][x + dx] === '#' || seen.has(k)) continue;
      seen.add(k); q.push([x + dx, y + dy]);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y][x] === '.' && !seen.has(x + ',' + y)) g[y][x] = '#';
  const cells = q.slice();
  const west = cells.reduce((a, b) => b[0] < a[0] ? b : a), east = cells.reduce((a, b) => b[0] > a[0] ? b : a);
  const portals = [{ x: west[0], y: west[1] }];
  if (def.portals.length > 1) portals.push({ x: east[0], y: east[1] });
  portals.forEach((p, i) => { g[p.y][p.x] = String(i); });
  const far = (c) => Math.hypot(c[0] - west[0], c[1] - west[1]);
  const spawns = [];
  for (const kind in def.mobs) {
    for (let i = 0; i < def.mobs[kind]; i++) {
      let c, tries = 0;
      if (kind === 'auditor') c = cells.reduce((a, b) => far(b) > far(a) && g[b[1]][b[0]] === '.' ? b : a);
      else do { c = cells[Math.floor(r() * cells.length)]; } while ((far(c) < 9 || g[c[1]][c[0]] !== '.') && tries++ < 200);
      spawns.push({ kind, x: c[0], y: c[1] });
    }
  }
  return { w, h, g, portals, spawns, start: { x: west[0], y: west[1] } };
}

export function buildZone(id) {
  const def = ZONES[id], z = def.seed ? cave(def) : camp();
  return {
    id, name: def.name, safe: !!def.safe, w: z.w, h: z.h, rows: z.g.map(r => r.join('')),
    portals: z.portals.map((p, i) => ({ x: p.x, y: p.y, to: def.portals[i].to, name: ZONES[def.portals[i].to].name })),
    spawns: z.spawns, start: z.start
  };
}
