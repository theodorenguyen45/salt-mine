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
    tagline: 'Drop the swinging ball into the bucket. The bucket has other plans.' }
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
    </a>`).join('\n');
const tip = cfg.supportUrl
  ? `<a class="tip" target="_blank" rel="noopener" href="${esc(cfg.supportUrl)}">Tip the dev</a>` : '';
const hub = fs.readFileSync(path.join(root, 'src/hub.html'), 'utf8')
  .replace('<!--CARDS-->', cards).replace('<!--TIP-->', tip);
fs.writeFileSync(path.join(root, 'docs/index.html'), hub);
fs.writeFileSync(path.join(root, 'docs/.nojekyll'), '');
fs.rmSync(path.join(root, '.build'), { recursive: true, force: true });

console.log('Site: docs/  (ads: ' + targets.web.ads + ')');
console.log('Zips: ' + fs.readdirSync(path.join(root, 'dist')).join(', '));
