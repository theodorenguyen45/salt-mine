# Let Go as a TikTok effect

You swing around a planet over your camera view. Tap to let go at the right moment so you
land in the next dashed ring. A red zone rises from below; if it catches you, or you miss
the ring, the run ends and the screen tells you why.

Everything you need is in this folder:

- `LetGoGame.ts`: the whole game.
- `assets/ring.png`, `assets/dot.png`, `assets/red.png`: the three images the game uses.
- `assets/icon.png`: the effect icon (162 x 162, the size TikTok asks for).

A ready-made Effect House project is in the `project` folder next to this file: open
`project/effect.ehproj` in Effect House (File > Open) and skip to "Submit it". It was built
and played in the Effect House 5.17 preview (menu, a round, losing, retry) with no script
errors. It has not been tried on a phone yet, so do the "Try it on your phone" step below before submitting. The
build steps are only needed if you want to rebuild it by hand.

## Before you start

1. Download Effect House from https://effecthouse.tiktok.com (free). You need version 5.9.0 or later.
2. Open it and log in by scanning the QR code with the TikTok app
   (Profile > Add friends > scanner icon), then tap Confirm.

## Build it (about 30 minutes)

The exact menu names below are my best reading of the docs. If a name differs slightly in
your version, pick the closest match.

1. **New project.** Create an empty project.
2. **Import the files.** Drag `ring.png`, `dot.png`, `red.png` and `LetGoGame.ts` into the Assets panel.
3. **Add the planets.** Add these Screen Images in the scene (Hierarchy) panel. Effect House
   may create a 2D Camera with the first one; if the preview stays blank, add a 2D Camera. The script sets the real sizes, so
   the sizes below only matter for the first frame.
   - Six **Screen Images** named `Ring1` to `Ring6`, texture `ring.png`, about 116 x 116.
   - Six **Screen Images** named `PlanetDot1` to `PlanetDot6`, texture `dot.png`, about 20 x 20.
   - Two **Screen Images** named `Aim1` and `Aim2`, texture `dot.png`, about 5 x 5.
     These are the small dots that show where the ball would fly.
4. **Add the ball and the red zone.**
   - One **Screen Image** named `Ball`, texture `dot.png`, about 14 x 14. This is the white ball.
   - One **Screen Image** named `Red`, texture `red.png`, about 400 x 700. This is the red zone.
5. **Add the text.**
   - One **2D Text** named `Score`. Move it near the top, about an eighth of the way down
     the screen, make it large (around 90) and white.
   - One **2D Text** named `Message`. Put it in the middle, size around 36, white, centre aligned.
6. **Keep the order.** Put the objects in the Hierarchy in the order listed above: rings,
   dots, aim dots, `Ball`, `Red`, `Score`, `Message`. The script does not depend on the order,
   but things lower in the list are normally drawn on top, and the red zone should sit over
   the planets.
7. **Leave the anchors alone.** Every object should keep the default centre anchor (0.5, 0.5).
   The script moves and resizes everything itself.
8. **Add the controller.** Create an empty object named `GameController` and add the
   `LetGoGame` script to it as a component.
9. **Wire it up.** Select `GameController`. In the Inspector drag:
   - `Ring1` to `Ring6` into **planetRings** (a list; add six slots, in order)
   - `PlanetDot1` to `PlanetDot6` into **planetDots** (add six slots, in order)
   - `Aim1` and `Aim2` into **aimDots** (add two slots)
   - `Ball` into **player**
   - `Red` into **redZone**
   - `Score` into **scoreText**
   - `Message` into **messageText**
10. **Try it.** In the Preview panel, click to simulate a tap. You should see the title first.
    Click once more to start: the ball swings around the first planet, and a click lets it go
    to catch the next ring.
11. **Try it on your phone.** Use Preview in TikTok (scan the QR code) and play a few rounds.

## If something is off

| What you see | Fix |
| --- | --- |
| The game is tiny, huge or off-centre | Change **layoutWidth** and **layoutHeight** on GameController. I used 720 x 1280 because one official tutorial does; your project may use a different size. |
| Everything is upside down | In `LetGoGame.ts`, in `place`, change `(this.H / 2 - gy)` to `(gy - this.H / 2)`. |
| A red error on `@serializeProperty()` | Remove the brackets so it reads `@serializeProperty`. The official tutorials show both forms. |
| The planets are white, not green, and the red zone is white, not red | The script sets the colours in code. If nothing changes at all, send me the error text. |
| An error mentioning `HapticsModule` | Delete the lines that call `APJS.HapticsModule.triggerVibration`. They only add a buzz. |
| A planet list slot is empty and the game stops | Every list slot on GameController must have an object in it, even if you have fewer planets. |
| Nothing appears at all | Check GameController has these fields filled in: planetRings, planetDots, player, redZone, scoreText, messageText. Also fill aimDots (the two aim dots). The script waits until the first six are filled in. |

Send me any error text and I can fix the script.

## Submit it

1. Click **Test performance** then **Run test**. The package must be under 8 MB and load in under 4 seconds; this one is a few kilobytes.
2. Click **Submit** and fill in the form:
   - **Icon:** `assets/icon.png`
   - **Name:** `Let Go` (25 characters max, must be unique to you)
   - **Hint:** "Tap screen"
   - **Category:** Games (or the closest game or interactive category offered)
   - **Tags:** up to five, for example `game`, `challenge`, `reaction`
   - **Demo video:** optional, but record 10 seconds of you playing; reviewers use it.
3. Review normally takes about one business day. You can resubmit up to 10 times.

Rules worth knowing: no links, QR codes or brand logos in the effect, and nothing that
looks like gambling.

For how the effect earns money, see `../fumble/BUILD.md`.
