#!/usr/bin/env node
/* Builds the public site into docs/ and one upload zip per game per store into dist/.
   Run: node build.js */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = __dirname;
const cfg = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const siteUrl = cfg.siteUrl.replace(/\/?$/, '/');

const games = [
  { id: 'hairline', name: 'Hairline', color: '#ff4d6d',
    tagline: 'Stop the needle inside the gap. The gap keeps shrinking.' },
  { id: 'upside-frown', name: 'Upside Frown', color: '#ffd23f',
    tagline: 'One tap flips gravity. Everything else is trying to kill you.' },
  { id: 'let-go', name: 'Let Go', color: '#5ef2c1',
    tagline: 'Let go at the right moment. Miss the next planet and drift forever.' },
  { id: 'flinch', name: 'Flinch', color: '#3ddc84',
    tagline: 'Tap on green. Never on red. The window keeps closing.' },
  { id: 'wobble', name: 'Wobble', color: '#ff9f43',
    tagline: 'Keep the pole up. Every tap flips which way you push.' },
  { id: 'fumble', name: 'Fumble', color: '#7bdff2',
    tagline: 'Drop the swinging ball into the bucket. The bucket has other plans.' },
  { id: 'swerve', name: 'Swerve', color: '#c77dff',
    tagline: 'Every tap flips your drift. The gaps do not care.' },
  { id: 'blind-spot', name: 'Blind Spot', color: '#ffb703',
    tagline: 'The dot goes behind the curtain. Tap when you think it is on the line.' },
  { id: 'greedy', name: 'Greedy', color: '#ff5d8f',
    tagline: 'One more pump. It will probably hold.' },
  { id: 'u-turn', name: 'U-Turn', color: '#4cc9f0',
    tagline: 'Round and round. Tap to turn back before something sharp turns up.' },
  { id: 'liar', name: 'Liar', color: '#f72585',
    tagline: 'Tap when the word tells the truth. Most of them are lying.' },
  { id: 'overhang', name: 'Overhang', color: '#80ed99',
    tagline: 'Stack the slabs. Whatever hangs over gets cut off.' },
  { id: 'fifty-fifty', name: 'Fifty Fifty', color: '#ffd166',
    tagline: 'Cut the shape exactly in half. Exactly.' },
  { id: 'keep-time', name: 'Keep Time', color: '#06d6a0',
    tagline: 'Four beats to learn the tempo. Then the music stops and you do not.' },
  { id: 'trip', name: 'Trip', color: '#ff7b00',
    tagline: 'Jump the blocks. Do not jump the bars. Simple.' },
  { id: 'edge-case', name: 'Edge Case', color: '#e63946',
    tagline: 'Brake as late as you dare. The cliff is not moving.' }
];

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function page(g) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>${esc(g.name)} | Salt Mine</title>
<meta name="description" content="${esc(g.tagline)}">
<meta property="og:title" content="${esc(g.name)}">
<meta property="og:description" content="${esc(g.tagline)}">
<meta name="theme-color" content="#0d0b14">
<link rel="stylesheet" href="kit.css">
</head>
<body>
<script src="config.js"></script>
<script src="kit.js"></script>
<script src="game.js"></script>
</body>
</html>
`;
}

function emit(dir, g, conf) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page(g));
  fs.writeFileSync(path.join(dir, 'config.js'), 'window.SALT_CONFIG = ' + JSON.stringify(conf, null, 2) + ';\n');
  fs.copyFileSync(path.join(root, 'src/kit.js'), path.join(dir, 'kit.js'));
  fs.copyFileSync(path.join(root, 'src/kit.css'), path.join(dir, 'kit.css'));
  fs.copyFileSync(path.join(root, 'src/games', g.id, 'game.js'), path.join(dir, 'game.js'));
}

const targets = {
  // The public site. Ads switch on as soon as adsenseClient is filled in.
  web: { ads: cfg.adsenseClient ? 'adsense' : 'none', adsenseClient: cfg.adsenseClient,
    supportUrl: cfg.supportUrl, hubUrl: '../', siteUrl, links: true,
    leaderboardUrl: cfg.leaderboardUrl || '' },
  // Store builds. CrazyGames and Poki pay through their own SDK and forbid outside links.
  crazygames: { ads: 'crazygames', links: false },
  poki: { ads: 'poki', links: false },
  itch: { ads: 'none', supportUrl: cfg.supportUrl, hubUrl: siteUrl, siteUrl, links: true,
    leaderboardUrl: cfg.leaderboardUrl || '' }
};

for (const d of ['docs', 'dist', '.build']) fs.rmSync(path.join(root, d), { recursive: true, force: true });
fs.mkdirSync(path.join(root, 'dist'));

for (const g of games) {
  emit(path.join(root, 'docs', g.id), g, targets.web);
  for (const t of ['crazygames', 'poki', 'itch']) {
    const dir = path.join(root, '.build', t, g.id);
    emit(dir, g, targets[t]);
    execFileSync('zip', ['-qr', path.join(root, 'dist', `${g.id}-${t}.zip`), '.'], { cwd: dir });
  }
}

const cards = games.map(g => `    <a class="card" href="${g.id}/" style="--c:${g.color}">
      <span class="name">${esc(g.name)}</span>
      <span class="tag">${esc(g.tagline)}</span>
      <span class="go">Play</span>
    </a>`).join('\n') + `
    <a class="card" href="online/" style="--c:#ffb347">
      <span class="name">Lantern Debt Online</span>
      <span class="tag">One mine, everyone in it. An online RPG: fight, level up, owe money together.</span>
      <span class="go">Play</span>
    </a>
    <a class="card" href="brawl/" style="--c:#7c5cff">
      <span class="name">Salt Brawl</span>
      <span class="tag">Join a room, hunt monsters for upgrades, then fight the other players.</span>
      <span class="go">Play</span>
    </a>`;
const tip = cfg.supportUrl
  ? `<a class="tip" target="_blank" rel="noopener" href="${esc(cfg.supportUrl)}">Tip the dev</a>` : '';
const hub = fs.readFileSync(path.join(root, 'src/hub.html'), 'utf8')
  .replace('<!--CARDS-->', cards).replace('<!--TIP-->', tip);
fs.writeFileSync(path.join(root, 'docs/index.html'), hub);
fs.writeFileSync(path.join(root, 'docs/.nojekyll'), '');
// The online RPG client is served as it is; its server lives in mmo/server.
fs.cpSync(path.join(root, 'mmo/client'), path.join(root, 'docs/online'), { recursive: true });
// Salt Brawl, the room-based arena game; its server lives in brawl/server.
fs.cpSync(path.join(root, 'brawl/client'), path.join(root, 'docs/brawl'), { recursive: true });
fs.rmSync(path.join(root, '.build'), { recursive: true, force: true });

console.log('Site: docs/  (ads: ' + targets.web.ads + ')');
console.log('Zips: ' + fs.readdirSync(path.join(root, 'dist')).join(', '));
