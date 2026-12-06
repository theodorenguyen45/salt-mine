# Salt Mine

Sixteen one-tap browser games built to be hard, short and replayable.

| Game | Idea |
| --- | --- |
| Hairline | Stop a spinning needle inside a gap that keeps shrinking. |
| Upside Frown | One tap flips gravity. Spikes on both sides, bars in the middle. |
| Let Go | Orbit a planet, release at the right moment, land in the next ring. |
| Flinch | Tap on green, never on red, inside a window that keeps closing. |
| Wobble | Keep a pole upright with one button that flips which way you push. |
| Fumble | Drop a swinging ball into a bucket that will not sit still. |
| Swerve | Each tap flips your sideways drift. Thread the gaps in the falling walls. |
| Blind Spot | A dot slides behind a curtain. Tap when you think it is on the line. |
| Greedy | Pump the balloon, bank it before it bursts. |
| U-Turn | Circle a track, reverse with a tap, grab pips, avoid shards. |
| Liar | Tap only when the colour word matches its ink. |
| Overhang | Stack sliding slabs. Overhang is sliced off. |
| Fifty Fifty | Cut a lopsided shape into equal halves. |
| Keep Time | Hear four beats, then keep tapping the tempo in silence. |
| Trip | Auto-runner: jump blocks, stay under bars, slam down between them. |
| Edge Case | Brake a sliding block so it stops right at the cliff edge. |

## Layout

- `src/kit.js`, `src/kit.css`: shared shell (loop, input, menus, sound, saves, ads).
- `src/games/<id>/game.js`: one file per game.
- `worker/`: the online leaderboard server (Cloudflare Worker with a D1 database).
- `site.config.json`: your site URL, tip link, AdSense ID and leaderboard URL.
- `node build.js`: writes the public site to `docs/` and store upload zips to `dist/`.

## How the games earn

| Source | Where | What is built in |
| --- | --- | --- |
| Rewarded ad | Death screen: "Revive and keep your score", once per run | CrazyGames, Poki, AdSense |
| Interstitial ad | Before a retry, at most once a minute and after 3 deaths | CrazyGames, Poki, AdSense |
| Tips | "Tip the dev" button on menus and the hub | Any link (Ko-fi, itch.io, PayPal.me) |

Ads only show when an ad provider is configured. With none, the revive button is hidden
and no ad code loads.

## Switching the money on

Each of these needs an account in your name with your payout details, so they are yours to do.

1. **CrazyGames** (fastest ad revenue): sign up at developer.crazygames.com, create a game,
   upload `dist/<game>-crazygames.zip`. The SDK calls are already in the build.
2. **itch.io** (tips): create a project per game, kind "HTML", upload `dist/<game>-itch.zip`,
   tick "This file will be played in the browser", set viewport 400 x 700 with mobile
   friendly on, and set pricing to "No payments" off / "$0 or donate".
3. **Poki**: apply at developers.poki.com and send `dist/<game>-poki.zip`. Invite only, slower.
4. **Tip link on your own site**: put the link in `supportUrl` in `site.config.json`, run
   `node build.js`, commit and push.
5. **AdSense on your own site**: needs an approved AdSense account with H5 games ads and an
   `ads.txt` at the domain root, which a `github.io/salt-mine` address cannot serve. Use a
   custom domain, then put your `ca-pub-...` ID in `adsenseClient` and rebuild.

## Testing ads locally

Set `ads` to `"test"` in a built `config.js` to get fake 1.5 second ads and exercise the
revive and interstitial flow.

## Online leaderboard

Each game shows a world top 5 and the player's rank once `leaderboardUrl` is set in
`site.config.json`. Without it, scores are saved on the player's device only. The server
keeps one best score per player per game. Scores are sent by the browser, so a determined
cheat can fake one; the server only rejects impossible values and floods from one address.

To deploy (needs a free Cloudflare account):

```
cd worker
npx wrangler login
npx wrangler d1 create salt-mine-scores      # copy the database_id into wrangler.toml
npx wrangler d1 execute salt-mine-scores --remote --file schema.sql
npx wrangler deploy                          # prints the URL to put in leaderboardUrl
```

The leaderboard is left out of the CrazyGames and Poki builds, which restrict outside requests.
