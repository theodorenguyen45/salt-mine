# Lantern Debt Online

A small online RPG: one shared salt mine that every player is in at the same time.

Play: https://theodorenguyen45.github.io/salt-mine/online/

## What is in it

- **Shared world:** three zones (The Camp, The Upper Works, The Deeps). Everyone in a zone
  sees everyone else move and fight in real time, and you can see other players' lanterns in the dark.
- **Shared monsters:** the server owns every monster. Anyone can hit them, and everyone who
  hit one gets the experience and scrip when it dies. The Deeps has a boss, The Auditor.
- **Characters that persist:** level, experience, scrip, gear and tonics are saved on the
  server and come back when you return on the same browser.
- **Company Store** in the Camp: tonics, pick edges (damage), coats (health).
- **Chat:** Enter to type. Messages go to everyone in your zone.
- **Death:** you are carried back to the Camp and lose a fifth of your scrip.

Controls: WASD or arrows to move, Space to attack, E to use the store, Q for a tonic, Enter to chat.

## Layout

- `client/`: the browser game. `config.js` holds the server address.
- `server/`: a Cloudflare Worker. Each zone is one Durable Object holding the live world;
  characters are stored in a D1 database. `src/zones.js` builds the maps from fixed seeds.

## Run it on your own machine

    cd server
    npx wrangler d1 execute lantern-debt-online --local --file schema.sql   # first time only
    npx wrangler dev --port 8787
    # in another terminal
    cd client && python3 -m http.server 8767
    # then open http://localhost:8767/?server=ws://localhost:8787

Open it in two browser windows (one private) to be two players.

## Deploy

    cd server && npx wrangler deploy
    cd ../.. && node build.js     # copies the client into docs/online for the public site

## Limits to know about

- **Scale:** a zone is capped at 60 players. This is a small online world, not thousands
  of players in one place.
- **Cost:** it runs on Cloudflare's free plan, which allows roughly 50 to 60 player-hours
  a day in total before the daily limit stops new connections until the next day. More
  than that needs the paid plan (5 USD a month to start, then by usage).
- **Identity:** a character is tied to a secret kept in the browser. Clearing browser data
  or switching device loses it. There are no accounts or passwords yet.
- **Cheating:** the server decides damage, rewards and purchases, and rejects teleporting.
  It trusts the client for ordinary movement, so speed cheats inside that limit are possible.
- **Moderation:** chat has a length limit, a rate limit and strips markup. There is no
  word filter, mute, report or ban tool yet. A public game with chat needs those.
- **Earning:** nothing in it charges money or shows ads yet.
