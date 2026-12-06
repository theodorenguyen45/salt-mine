# Wobble as a TikTok effect

A pole balances on its tip over your camera view. You are always pushing left or right.
Every tap flips the push. Wind gusts shove the pole too, so you have to keep up. Let it
lean past the dotted lines and the run ends. The screen tells you how it fell.

Everything you need is in this folder:

- `WobbleGame.ts`: the whole game.
- `assets/dot.png`, `assets/limit.png`, `assets/head.png`: the pole dots, the limit dots and the weight.
- `assets/arrow_left.png`, `assets/arrow_right.png`: the push arrows. The game shows one at a time.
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
2. **Import the files.** Drag all six PNGs in `assets/` and `WobbleGame.ts` into the Assets panel.
3. **Add the pole.** In the scene (Hierarchy) panel add eight **Screen Images** named
   `Pole1` to `Pole8`, texture `dot.png`. Leave the size as it is; the script sets it.
   `Pole1` is the bottom of the pole (the base), `Pole8` is the top.
4. **Add the limit lines.** Add six **Screen Images** named `Limit1` to `Limit6`, texture
   `limit.png`. These are the red dotted lines that mark where the pole falls.
5. **Add the weight and arrows.**
   - One **Screen Image** named `Head`, texture `head.png`. This is the weight on the tip.
   - One **Screen Image** named `ArrowLeft`, texture `arrow_left.png`.
   - One **Screen Image** named `ArrowRight`, texture `arrow_right.png`.
   The script shows the arrow for the way you are pushing and hides the other.
6. **Add the text.**
   - One **2D Text** named `Score`. Move it near the top, make it large (around 90) and white.
   - One **2D Text** named `Message`. Put it in the middle, size around 40, white, centre aligned.
7. **Leave the anchors alone.** Every object should keep the default centre anchor (0.5, 0.5).
   The script moves and resizes the pole, limit lines, weight and arrows itself.
8. **Add the controller.** Create an empty object named `GameController` and add the
   `WobbleGame` script to it as a component.
9. **Wire it up.** Select `GameController`. In the Inspector drag:
   - `Pole1` to `Pole8` into **poleDots** (it is a list; add eight slots, bottom first)
   - `Limit1` to `Limit6` into **limitDots** (add six slots)
   - `Head` into **head**
   - `ArrowLeft` into **arrowLeft**
   - `ArrowRight` into **arrowRight**
   - `Score` into **scoreText**
   - `Message` into **messageText**
10. **Try it.** In the Preview panel, click to simulate a tap. You should see the title, then
    the pole swaying; click to flip the push and watch the arrow change.
11. **Try it on your phone.** Use Preview in TikTok (scan the QR code) and play a few rounds.
    Wind shows as `WIND >>>` or `<<< WIND` in the middle of the screen a moment before it hits.

That is 19 objects you place by hand plus the controller. Each one is a single drag.

## If something is off

| What you see | Fix |
| --- | --- |
| The game is tiny, huge or off-centre | Change **layoutWidth** and **layoutHeight** on GameController. I used 720 x 1280 because one official tutorial does; your project may use a different size. |
| The pole points down or the arrows are on the wrong side | In `WobbleGame.ts`, in `place`, change `(this.H / 2 - gy)` to `(gy - this.H / 2)` for upside down. For a mirrored game, check the arrow fields are wired to the right objects. |
| The pole dots do not turn red near a fall | The red is a colour tint on the dots. If your version ignores `Image.color`, the pole just stays white; the game still works. |
| A red error on `@serializeProperty()` | Remove the brackets so it reads `@serializeProperty`. The official tutorials show both forms. |
| An error mentioning `HapticsModule` | Delete the line that calls `APJS.HapticsModule.triggerVibration`. It only adds a buzz when you fall. |
| Nothing appears at all | Check every field on GameController is filled in. The script waits until they are. |

Differences from the web version, on purpose: no sound, the wind streaks are replaced by the
`WIND >>>` text, the pole does not tilt its weight (the weight stays upright), and the best
score lasts only for the session because effects cannot save between sessions.

Send me any error text and I can fix the script.

## Submit it

1. Click **Test performance** then **Run test**. The package must be under 8 MB and load in under 4 seconds; this one is a few kilobytes.
2. Click **Submit** and fill in the form:
   - **Icon:** `assets/icon.png`
   - **Name:** `Wobble` (25 characters max, must be unique to you)
   - **Hint:** "Tap screen"
   - **Category:** Games (or the closest game or interactive category offered)
   - **Tags:** up to five, for example `game`, `challenge`, `balance`
   - **Demo video:** optional, but record 10 seconds of you playing; reviewers use it.
3. Review normally takes about one business day. You can resubmit up to 10 times.

Rules worth knowing: no links, QR codes or brand logos in the effect, and nothing that
looks like gambling.

For how the money works (Effect Creator Rewards), see ../fumble/BUILD.md.
