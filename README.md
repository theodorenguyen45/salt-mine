# Salt Mine

Three one-tap browser games built to be hard, short and replayable.

| Game | Idea |
| --- | --- |
| Hairline | Stop a spinning needle inside a gap that keeps shrinking. |
| Upside Frown | One tap flips gravity. Spikes on both sides, bars in the middle. |
| Let Go | Orbit a planet, release at the right moment, land in the next ring. |

## Layout

- `src/kit.js`, `src/kit.css`: shared shell (loop, input, menus, sound, saves, ads).
- `src/games/<id>/game.js`: one file per game.
- `site.config.json`: your site URL, tip link and AdSense ID.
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
