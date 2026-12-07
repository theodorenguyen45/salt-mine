# Salt Brawl

A room-based arena game on one screen. Players pick a class (Bruiser, Blade, Ranger or Warden), join a room, hunt monsters for upgrades, then fight each other; the last one standing wins. Attacks hit whatever is within reach; each class has its own attack shape and one skill. It plays with keyboard and mouse or with touch.

- `client/` is the page players open. It is copied to `docs/brawl/` by `node build.js`.
- `server/` is a Cloudflare Worker. Each room is one Durable Object that runs the match; profiles, skins and purchases live in D1.

## Run it locally

    cd server
    npx wrangler d1 execute lantern-debt-online --local --file schema.sql
    npx wrangler dev --port 8788
    cd ../client && python3 -m http.server 8768

Open `http://localhost:8768/?server=ws://localhost:8788`. Rooms named `test-...` joined with `&fast=1` run short matches.

## Skins and money

Skins change looks only. Some cost coins, earned by playing; some cost gems, bought with real money.

Gem purchases stay closed until a Stripe account is connected:

    cd server
    npx wrangler secret put STRIPE_KEY              # the Stripe secret key
    npx wrangler secret put STRIPE_WEBHOOK_SECRET   # from the webhook below

In Stripe, add a webhook to `https://salt-brawl.saltmine-games.workers.dev/stripe` for the event `checkout.session.completed`. The checkout and webhook code has not been run against Stripe yet; test it with Stripe test keys before taking real payments.
