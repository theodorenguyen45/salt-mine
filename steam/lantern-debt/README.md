# Lantern Debt

A top-down adventure about owing money to a salt mine. You go down with a lamp on credit.
Scrip you find comes off the debt. Every death goes on it.

Chapter One, "The Upper Works", is playable start to finish: seven rooms, about 10 to 20 minutes.

## How it plays

- **Lamp:** oil drains while it is lit. Braziers refill it and act as checkpoints.
- **Shutter (F):** closes the lamp. Pale ones cannot find a dark lamp, but stay dark for
  six seconds and the dark kills you instead.
- **Crates:** push them onto weigh plates to open gates, or into pits to make a bridge.
- **Keys, levers, pick:** the usual, each introduced in its own room.

Controls: WASD or arrows to move, E to use, F for the shutter, R to reset a room, Esc to pause.
A gamepad works too (stick or d-pad, A to use, X for the shutter, Start to pause).

## Layout

- `app/world.js`: the rooms, drawn as text maps, and all the writing.
- `app/game.js`: the engine (movement, light, creatures, puzzles, saves, drawing).
- `main.js`, `package.json`: the desktop wrapper (Electron).

## Run and build

    npm install
    npm start            # run on this machine
    npm run pack         # Windows, Mac (Intel) and Linux builds into build/
    npm run pack:mac-arm # Apple silicon build

The game also runs in a browser: open `app/index.html`.

## What is tested

An automated run plays the whole chapter in a browser and reaches the ending, and separate
checks cover pit, creature and darkness deaths, respawning, and hiding with the shutter.
The Apple silicon desktop build was launched and showed the title screen. The Windows and
Linux builds were produced but not run. No person has played it yet, so difficulty and
pacing are untuned.

## Putting it on Steam

These steps need the account owner.

1. Join Steamworks at partner.steamgames.com: identity, tax and bank details.
2. Pay the Steam Direct fee, 100 USD per game. Steam returns it after the game earns 1,000 USD.
3. Build the store page: capsule images in several sizes, at least five screenshots,
   a short and long description, and ideally a trailer. Steam reviews the page.
4. The page must be public as "Coming soon" for at least two weeks, and release cannot
   be sooner than 30 days after the fee is paid.
5. Fill in the content survey. It asks about AI-made content, and this game's code and
   art were made with AI, so say so.
6. Upload the folders from `build/` with SteamPipe as one depot per platform. Steam
   reviews the build before release.

Before release the game still needs: more chapters (one chapter is a demo, not a product),
music and ambient sound, an options menu (volume, fullscreen, key rebinding), Steam
achievements and cloud saves, an app icon, and play-testing by real people.
