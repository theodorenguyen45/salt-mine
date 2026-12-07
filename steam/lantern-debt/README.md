# Lantern Debt

A top-down action RPG about owing money to a salt mine. You go down with a lamp on credit.
Scrip you find comes off the debt. Every death goes on it.

All three chapters are playable start to finish: seventeen rooms and an ending that depends on how much you still owe.

1. **The Upper Works:** lamp, crates, keys, levers, pale ones.
2. **The Brine Level:** flooded rooms and Listeners, which are blind and hunt by sound.
3. **The Deep Ledger:** veils that only part for a shut lamp, floors that hold one crossing, and the Auditor.

## How it plays

- **Health and combat:** you have health, shown as pips. Space swings your pick. Pale ones
  take 3 damage to put down, Listeners 6. Creatures you kill stay dead until you die.
- **Levels:** kills and quests give experience. Each level adds 1 health, and every second
  level adds 1 damage.
- **Company Store:** a hatch in the first room of each chapter sells tonics, a sharper pick,
  a coat (health), a bigger oil tank and quiet boots. You pay in scrip, and scrip is also what
  pays your debt, so every purchase puts the debt back up.
- **Work orders:** three people in the mine each have a job for you, paid in scrip and
  experience. Tab opens the character screen with your stats, gear and open jobs.
- **Tonic (Q):** restores 3 health. Braziers also heal you while you stand by them.

- **Lamp:** oil drains while it is lit. Braziers refill it and act as checkpoints.
- **Shutter (F):** closes the lamp. Pale ones cannot find a dark lamp, but stay dark for
  six seconds and the dark starts taking your health.
- **Crates:** push them onto weigh plates to open gates, or into pits to make a bridge.
- **Keys, levers, pick:** the usual, each introduced in its own room.
- **Creep (Shift):** slow and quiet. Listeners hear a walk from about four tiles and a creep
  from under two. Brine is slower and much louder, but pale ones will not enter it.
- **Veils:** solid to a lit lamp. Shut the lamp, walk through, light it again on the far side.
- **Rotten floor:** each board falls away when you step off it.
- **Sound:** a drone and sparse notes per chapter, footsteps, drips, and a heartbeat while
  something is hunting you. All generated in code, no audio files. M mutes.

Controls: WASD or arrows to move, Space to attack, E to use or talk, F for the shutter, Shift
to creep, Q to drink a tonic, Tab for the character screen, R to reset a room, M to mute, Esc
to pause. A gamepad works too (stick or d-pad, A to use, X to attack, Y for the shutter, B to
creep, RB for a tonic, Back for the character screen, Start to pause).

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

An automated run plays all three chapters in a browser, collects every scrip and reaches the
ending. Separate checks cover pit, creature and darkness deaths, respawning, hiding with the
shutter, creeping past a Listener, being heard when walking, pale ones staying out of brine,
veils stopping a lit lamp, rotten boards collapsing, killing each creature type, levelling
up, completing a work order, buying from the store and opening the character screen. The
automated run removes the creatures, so no run has yet beaten the game with them present,
and the combat numbers are first guesses. Sound starts without errors
but has not been listened to by anyone.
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

Before release the game still needs: more length (three chapters is about an hour), an
options menu (volume, fullscreen, key rebinding), Steam
achievements and cloud saves, an app icon, and play-testing by real people.
