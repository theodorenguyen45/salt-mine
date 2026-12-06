/* Salt Mine leaderboard: one best score per player per game, stored in Cloudflare D1.
   GET  /top?game=<id>                 -> { top: [{name, score}] }
   POST /score {game, pid, name, score} -> { top, rank, total, best } */
const GAMES = ['hairline', 'upside-frown', 'let-go', 'flinch', 'wobble', 'fumble', 'swerve', 'blind-spot', 'greedy',
  'u-turn', 'liar', 'overhang', 'fifty-fifty', 'keep-time', 'trip', 'edge-case'];
// Ceilings well above what a person can reach; anything higher is rejected as fake.
const MAX_SCORE = { hairline: 1500, 'upside-frown': 1500, 'let-go': 800, flinch: 400, wobble: 3600, fumble: 800,
  swerve: 800, 'blind-spot': 1000, greedy: 1500, 'u-turn': 400, liar: 250, overhang: 300, 'fifty-fifty': 300,
  'keep-time': 400, trip: 600, 'edge-case': 300 };
const MAX_PLAYERS_PER_IP = 20;

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '86400'
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors } });

async function top(db, game) {
  const r = await db.prepare(
    'SELECT name, score FROM scores WHERE game = ? ORDER BY score DESC, ts ASC LIMIT 5').bind(game).all();
  return r.results;
}

// Keyed with a secret (IP_KEY) so stored values cannot be reversed by trying every address.
async function hashIp(ip, game, key) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode((key || '') + '|' + game + '|' + ip));
  return [...new Uint8Array(buf)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (e) {
      console.error(e && e.stack || e);
      return json({ error: 'server error' }, 500);
    }
  }
};

async function handle(req, env) {
  {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (req.method === 'GET' && url.pathname === '/top') {
      const game = url.searchParams.get('game');
      if (!GAMES.includes(game)) return json({ error: 'unknown game' }, 400);
      const res = json({ top: await top(env.DB, game) });
      res.headers.set('cache-control', 'public, max-age=15');
      return res;
    }

    if (req.method === 'POST' && url.pathname === '/score') {
      let b;
      if (Number(req.headers.get('content-length') || 0) > 1024) return json({ error: 'too large' }, 413);
      try {
        const text = await req.text();
        if (text.length > 1024) return json({ error: 'too large' }, 413);
        b = JSON.parse(text);
      } catch (e) { return json({ error: 'bad json' }, 400); }
      const game = b && b.game, pid = b && b.pid, score = b && b.score;
      if (!GAMES.includes(game)) return json({ error: 'unknown game' }, 400);
      if (typeof pid !== 'string' || !/^[A-Za-z0-9-]{8,40}$/.test(pid)) return json({ error: 'bad player' }, 400);
      if (!Number.isInteger(score) || score < 1 || score > MAX_SCORE[game]) return json({ error: 'bad score' }, 400);
      const name = String(b.name || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'ANON';

      const ip = await hashIp(req.headers.get('cf-connecting-ip') || 'local', game, env.IP_KEY);
      const existing = await env.DB.prepare('SELECT 1 AS x FROM scores WHERE game = ? AND pid = ?').bind(game, pid).first();
      if (!existing) {
        const others = await env.DB.prepare(
          'SELECT COUNT(*) AS c FROM scores WHERE game = ? AND ip = ?').bind(game, ip).first();
        if (others.c >= MAX_PLAYERS_PER_IP) return json({ error: 'too many players from this address' }, 429);
      }

      await env.DB.prepare(
        `INSERT INTO scores (game, pid, name, score, ip, ts) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (game, pid) DO UPDATE SET
           ts = CASE WHEN excluded.score > score THEN excluded.ts ELSE ts END,
           score = MAX(score, excluded.score),
           name = CASE WHEN excluded.score >= score THEN excluded.name ELSE name END`).bind(game, pid, name, score, ip, Date.now()).run();

      const me = await env.DB.prepare('SELECT score FROM scores WHERE game = ? AND pid = ?').bind(game, pid).first();
      const above = await env.DB.prepare(
        'SELECT COUNT(*) AS c FROM scores WHERE game = ? AND score > ?').bind(game, me.score).first();
      const total = await env.DB.prepare('SELECT COUNT(*) AS c FROM scores WHERE game = ?').bind(game).first();
      return json({ top: await top(env.DB, game), rank: above.c + 1, total: total.c, best: me.score });
    }

    return json({ error: 'not found' }, 404);
  }
}
