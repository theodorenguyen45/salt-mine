# Hairline as a TikTok effect

A needle sweeps round a ring over your camera view. Tap while it is over the bright arc.
The arc gets narrower as you score, and dead centre scores double. Miss and the screen tells
you by how many degrees.

Everything you need is in this folder:

- `HairlineGame.ts`: the whole game.
- `assets/ring.png`, `assets/dot.png`: the two images.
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

## Build it (about 20 minutes)

The exact menu names below are my best reading of the docs. If a name differs slightly in
your version, pick the closest match.

1. **New project.** Create an empty project.
2. **Import the files.** Drag `ring.png`, `dot.png` and `HairlineGame.ts` into the Assets panel.
3. **Add the ring.** In the scene (Hierarchy) panel add one **Screen Image** named `Ring`,
   texture `ring.png`. Put it at the top of the list so it sits underneath the dots.
   Its size does not matter; the script sets it.
4. **Add the arc dots.** Add one **Screen Image** named `Arc1`, texture `dot.png`, about 24 x 24.
   Duplicate it nine times and name the copies `Arc2` to `Arc10`. Keep them below `Ring`.
5. **Add the needle dots.** Add one **Screen Image** named `Needle1`, texture `dot.png`, about
   16 x 16. Duplicate it twice and name the copies `Needle2` and `Needle3`. Keep them below the arc dots.
6. **Add the text.** One **2D Text** named `Label`. Make it white, size around 56, and centre
   aligned. Leave it where it is; the script moves it.
7. **Leave the anchors alone.** Every object should keep the default centre anchor (0.5, 0.5).
8. **Add the controller.** Create an empty object named `GameController` and add the
   `HairlineGame` script to it as a component.
9. **Wire it up.** Select `GameController`. In the Inspector drag:
   - `Ring` into **ring**
   - `Arc1` to `Arc10` into **arcDots** (it is a list; add ten slots, in order)
   - `Needle1` to `Needle3` into **needleDots** (add three slots, in order)
   - `Label` into **label**
10. **Try it.** In the Preview panel, click to simulate a tap. You should see the title, then
    the needle sweeping once you tap to start. Tap when the needle is over the arc.
11. **Try it on your phone.** Use Preview in TikTok (scan the QR code) and play a few rounds.

That is 16 objects in total, including `GameController`.

## If something is off

| What you see | Fix |
| --- | --- |
| The game is tiny, huge or off-centre | Change **layoutWidth** and **layoutHeight** on GameController. I used 720 x 1280 because one official tutorial does; your project may use a different size. |
| Everything is upside down | In `HairlineGame.ts`, in `place`, change `(this.H / 2 - gy)` to `(gy - this.H / 2)`. |
| The arc or needle looks mirrored or sits in the wrong place | Check the arc and needle dots are in the right order in their lists, and that they all have the centre anchor. |
| The ring hides the arc, or the arc hides the needle | Move `Ring` to the top of the Hierarchy list, then the dots. Lower items draw on top. |
| The ring is too faint over the camera | Replace `ring.png` with a brighter one; the 0.35 white is set in the image itself. |
| The score is hard to read | Make `Label` bigger, or give it a stronger white. |
| A red error on `@serializeProperty()` | Remove the brackets so it reads `@serializeProperty`. The official tutorials show both forms. |
| An error mentioning `HapticsModule` | Delete the lines that call `APJS.HapticsModule.triggerVibration`. They only add a buzz. |
| Nothing appears at all | Check all four fields on GameController are filled in, and that all ten arc slots and all three needle slots have an object. The script waits until they do. |

Send me any error text and I can fix the script.

## Submit it

1. Click **Test performance** then **Run test**. The package must be under 8 MB and load in under 4 seconds; this one is a few kilobytes.
2. Click **Submit** and fill in the form:
   - **Icon:** `assets/icon.png`
   - **Name:** `Hairline` (25 characters max, must be unique to you)
   - **Hint:** "Tap screen"
   - **Category:** Games (or the closest game or interactive category offered)
   - **Tags:** up to five, for example `game`, `challenge`, `reaction`
   - **Demo video:** optional, but record 10 seconds of you playing; reviewers use it.
3. Review normally takes about one business day. You can resubmit up to 10 times.

Rules worth knowing: no links, QR codes or brand logos in the effect, and nothing that
looks like gambling.

For the Effect Creator Rewards (getting paid), see ../fumble/BUILD.md.
