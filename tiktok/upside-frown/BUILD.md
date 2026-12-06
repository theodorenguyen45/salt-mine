# Upside Frown as a TikTok effect

One tap flips gravity. You stand on the floor or hang from the ceiling, and red bars come at
you in the middle. Tap to switch sides. Clip a spike or a bar and the screen tells you by how
many pixels you missed. Your camera view stays visible behind the game.

Everything you need is in this folder:

- `UpsideFrownGame.ts`: the whole game.
- `assets/player.png`, `assets/spike.png`, `assets/bar.png`, `assets/white.png`: the pictures
  the game uses. `white.png` is a plain white square; the script tints it into the dark bands.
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
2. **Import the files.** Drag all five images from `assets/` and `UpsideFrownGame.ts` into the Assets panel.
3. **Add the scene objects.** In the scene (Hierarchy) panel add the objects below. Each one is
   a **Screen Image** unless it says otherwise. Effect House creates a 2D Camera with the first one.
   The script sets every size and position itself, so you can leave the sizes as they come.

   | Name | Type | Texture | Approximate size as made by the script |
   | --- | --- | --- | --- |
   | `CeilingBand` | Screen Image | `white.png` | full width, dark blue band at the top |
   | `FloorBand` | Screen Image | `white.png` | full width, dark blue band at the bottom |
   | `CeilingLine` | Screen Image | `white.png` | full width, thin line under the top band |
   | `FloorLine` | Screen Image | `white.png` | full width, thin line on top of the bottom band |
   | `Spike1` to `Spike6` | Screen Image | `spike.png` | 36 x 44 to 36 x 150 (the script resizes them) |
   | `Bar1` to `Bar4` | Screen Image | `bar.png` | 26 x 70 to 26 x 120 (the script resizes them) |
   | `Player` | Screen Image | `player.png` | 26 x 26, the yellow face |
   | `Score` | 2D Text | none | big number at the top, size around 90, white, centre aligned |
   | `Message` | 2D Text | none | title and messages in the middle, size around 36, white, centre aligned |

4. **Leave the anchors alone.** Every object should keep the default centre anchor (0.5, 0.5).
5. **Add the controller.** Create an empty object named `GameController` and add the
   `UpsideFrownGame` script to it as a component.
6. **Wire it up.** Select `GameController`. In the Inspector drag:
   - `Player` into **player**
   - `CeilingBand` into **ceilingBand**
   - `FloorBand` into **floorBand**
   - `CeilingLine` into **ceilingLine**
   - `FloorLine` into **floorLine**
   - `Spike1` to `Spike6` into **spikeList** (it is a list; add six slots)
   - `Bar1` to `Bar4` into **bars** (it is a list; add four slots)
   - `Score` into **scoreText**
   - `Message` into **messageText**
7. **Try it.** In the Preview panel, click to simulate a tap. You should see the title, then
   click again to start. Each click flips the player between floor and ceiling.
8. **Try it on your phone.** Use Preview in TikTok (scan the QR code) and play a few rounds.

## If something is off

| What you see | Fix |
| --- | --- |
| The game is tiny, huge or off-centre | Change **layoutWidth** and **layoutHeight** on GameController. I used 720 x 1280 because one official tutorial does; your project may use a different size. |
| Everything is upside down | In `UpsideFrownGame.ts`, in `place`, change `(this.H / 2 - gy)` to `(gy - this.H / 2)`. |
| The player or ceiling spikes are the wrong way round | The script mirrors them with the image's `flipY`. Look for `flipY = type === "c"` in `addObs` (ceiling spikes) and `playerImg.flipY` in `render` (player) and invert the one that is wrong. |
| A red error on `@serializeProperty()` | Remove the brackets so it reads `@serializeProperty`. The official tutorials show both forms. |
| An error mentioning `HapticsModule` | Delete the two lines that call `APJS.HapticsModule.triggerVibration` (one in `flip`, one in `die`). They only add a buzz. |
| Obstacles stop appearing after a while | The pools are full. Add more `Spike` or `Bar` objects to the **spikeList** or **bars** lists. |
| Nothing appears at all | Check all nine fields on GameController are filled in. The script waits until **player**, **scoreText** and **messageText** are filled in, and the bands will not show until their fields are too. |
| The bands or edge lines are solid white, not dark blue or see-through | The **Image** colour is set by the script on the first frame. If it stays white, check that the Image component is on `CeilingBand`, `FloorBand`, `CeilingLine` and `FloorLine`. |

Send me any error text and I can fix the script.

## Submit it

1. Click **Test performance** then **Run test**. The package must be under 8 MB and load in under 4 seconds; this one is a few kilobytes.
2. Click **Submit** and fill in the form:
   - **Icon:** `assets/icon.png`
   - **Name:** `Upside Frown` (25 characters max, must be unique to you)
   - **Hint:** "Tap screen"
   - **Category:** Games (or the closest game or interactive category offered)
   - **Tags:** up to five, for example `game`, `challenge`, `reaction`
   - **Demo video:** optional, but record 10 seconds of you playing; reviewers use it.
3. Review normally takes about one business day. You can resubmit up to 10 times.

Rules worth knowing: no links, QR codes or brand logos in the effect, and nothing that
looks like gambling.

For the creator rewards side (who can join and what the Gold Badge needs), see
`../fumble/BUILD.md`, which has the same notes for every game in this set.
