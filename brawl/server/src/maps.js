/* Salt Brawl arenas: one screen each, 30 x 17 tiles of 32 px. Wall blocks are given for one corner and mirrored. */
export const TILE = 32, COLS = 30, ROWS = 17, W = COLS * TILE, H = ROWS * TILE;

const DEFS = [
  { name: 'Crossroads', blocks: [[6, 4, 2, 2], [11, 2, 1, 3], [3, 7, 3, 1]], centre: [[14, 7, 2, 3]] },
  { name: 'Pillar Hall', blocks: [[5, 4, 1, 1], [9, 4, 1, 1], [13, 4, 1, 1], [7, 7, 1, 1], [11, 7, 1, 1]], centre: [] },
  { name: 'The Vault', blocks: [[9, 4, 4, 1], [9, 5, 1, 2], [5, 8, 2, 1]], centre: [[14, 8, 2, 1]] },
  { name: 'Trenches', blocks: [[4, 4, 6, 1], [12, 6, 1, 2], [7, 7, 2, 1]], centre: [[13, 8, 4, 1]] }
];
const PLAYER_SPAWNS = [[2, 2], [27, 14], [27, 2], [2, 14], [15, 2], [14, 14], [2, 8], [27, 8]];
const MONSTER_SPAWNS = [[15, 5], [14, 11], [8, 8], [21, 8], [8, 2], [21, 14], [21, 2], [8, 14]];

export const MAPS = DEFS.map(d => d.name);

export function buildMap(i) {
  const d = DEFS[i % DEFS.length], g = [];
  for (let y = 0; y < ROWS; y++) { g.push([]); for (let x = 0; x < COLS; x++) g[y].push(x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 ? '#' : '.'); }
  const put = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let k = x; k < x + w; k++) if (j > 0 && k > 0 && j < ROWS - 1 && k < COLS - 1) g[j][k] = '#'; };
  for (const [x, y, w, h] of d.blocks) {
    put(x, y, w, h); put(COLS - x - w, y, w, h); put(x, ROWS - y - h, w, h); put(COLS - x - w, ROWS - y - h, w, h);
  }
  for (const [x, y, w, h] of d.centre) put(x, y, w, h);
  const open = ([x, y]) => g[y][x] === '.';
  return { name: d.name, rows: g.map(r => r.join('')), spawns: PLAYER_SPAWNS.filter(open).map(([x, y]) => ({ x: x * TILE + 16, y: y * TILE + 16 })),
    lairs: MONSTER_SPAWNS.filter(open).map(([x, y]) => ({ x: x * TILE + 16, y: y * TILE + 16 })) };
}
