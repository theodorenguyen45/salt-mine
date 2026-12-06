# Flinch as a TikTok effect

A big circle sits over your camera view. It waits, then turns green: tap fast. If it turns red,
do not tap. Jump the gun, tap red, or be too slow and the round is over. The window to tap
keeps getting shorter.

Everything you need is in this folder:

- `FlinchGame.ts`: the whole game.
- `assets/disc.png`, `assets/ring.png`, `assets/bar.png`: the three game images.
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
2. **Import the files.** Drag `disc.png`, `ring.png`, `bar.png` and `FlinchGame.ts` into the Assets panel.
3. **Add the images.** In the scene (Hierarchy) panel add these 2D objects. Effect House
   creates a 2D Camera automatically with the first one. The script sets every size and
   position itself, so you only need to pick the texture.
   - One **Screen Image** named `Disc`, texture `disc.png`.
   - One **Screen Image** named `Ring`, texture `ring.png`.
   - One **Screen Image** named `WindowBar`, texture `bar.png`.
4. **Add the text.** Each one is a **2D Text** object. The script moves them and sets their words,
   so you only set size, colour and alignment. Use centre alignment on all of them.
   - `WaitLabel`: size around 24, bold, white. Its text is set to WAIT by the script.
   - `GoLabel`: size around 54, bold, dark (#0F0F12). The script sets it to TAP or NO.
   - `WindowText`: size around 16, white.
   - `LastText`: size around 16, white.
   - `ScoreText`: size around 90, white.
   - `MessageText`: size around 28, white. It holds the title and the messages, so it may be several lines.
5. **Check the layering.** `GoLabel` and `WaitLabel` must sit above `Disc` and `Ring`. If a label
   is hidden behind the circle, drag the label lower in the Hierarchy list.
6. **Leave the anchors alone.** Every object should keep the default centre anchor (0.5, 0.5).
7. **Add the controller.** Create an empty object named `GameController` and add the
   `FlinchGame` script to it as a component.
8. **Wire it up.** Select `GameController`. In the Inspector drag:
   - `Disc` into **disc**
   - `Ring` into **ring**
   - `WaitLabel` into **waitLabel**
   - `GoLabel` into **goLabel**
   - `WindowBar` into **windowBar**
   - `WindowText` into **windowText**
   - `LastText` into **lastText**
   - `ScoreText` into **scoreText**
   - `MessageText` into **messageText**
9. **Try it.** In the Preview panel, click to start. Watch for the circle to turn green, then
   click to tap it. Click once more on red to see the game end.
10. **Try it on your phone.** Use Preview in TikTok (scan the QR code) and play a few rounds.

## If something is off

| What you see | Fix |
| --- | --- |
| The game is tiny, huge or off-centre | Change **layoutWidth** and **layoutHeight** on GameController. I used 720 x 1280 because one official tutorial does; your project may use a different size. |
| Everything is upside down | In `FlinchGame.ts`, in `place`, change `(this.H / 2 - gy)` to `(gy - this.H / 2)`. |
| A red error on `@serializeProperty()` | Remove the brackets so it reads `@serializeProperty`. The official tutorials show both forms. |
| An error mentioning `HapticsModule` | Delete the lines that call `APJS.HapticsModule.triggerVibration`. They only add a buzz. |
| The circle never changes colour | Check that **disc** and **ring** on GameController point at the right objects. |
| The TAP or NO word is hard to read | Make `GoLabel` darker or larger. It is drawn over a bright circle, so dark text reads best. |
| The message covers the circle | Select `MessageText` and reduce its size, or change the `190` in `init` to a lower number to move it up (the numbers count down the screen). |
| Nothing appears at all | Check all nine fields on GameController are filled in. The script waits until they are. |

Send me any error text and I can fix the script.

## Submit it

1. Click **Test performance** then **Run test**. The package must be under 8 MB and load in under 4 seconds; this one is a few kilobytes.
2. Click **Submit** and fill in the form:
   - **Icon:** `assets/icon.png`
   - **Name:** `Flinch` (25 characters max, must be unique to you)
   - **Hint:** "Tap screen"
   - **Category:** Games (or the closest game or interactive category offered)
   - **Tags:** up to five, for example `game`, `challenge`, `reaction`
   - **Demo video:** optional, but record 10 seconds of you playing; reviewers use it.
3. Review normally takes about one business day. You can resubmit up to 10 times.

Rules worth knowing: no links, QR codes or brand logos in the effect, and nothing that
looks like gambling.

For the money side (Effect Creator Rewards), see ../fumble/BUILD.md.
