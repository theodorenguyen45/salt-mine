# Fumble as a TikTok effect

A ball swings on a rope over your camera view. Tap to let go so it lands in a bucket that
moves and shrinks. Miss and the screen tells you by how many pixels.

Everything you need is in this folder:

- `FumbleGame.ts`: the whole game.
- `assets/ball.png`, `assets/dot.png`, `assets/bucket.png`: the three images.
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
2. **Import the files.** Drag `ball.png`, `dot.png`, `bucket.png` and `FumbleGame.ts` into the Assets panel.
3. **Add the images.** In the scene (Hierarchy) panel add these 2D objects. Effect House
   creates a 2D Camera automatically with the first one.
   - One **Screen Image** named `Ball`, texture `ball.png`.
   - One **Screen Image** named `Bucket`, texture `bucket.png`.
   - Six **Screen Images** named `Dot1` to `Dot6`, texture `dot.png`, each about 10 x 10 in size.
4. **Add the text.**
   - One **2D Text** named `Score`. Move it near the top, make it large (around 90) and white.
   - One **2D Text** named `Message`. Put it in the middle, size around 44, white, centre aligned.
5. **Leave the anchors alone.** Every object should keep the default centre anchor (0.5, 0.5).
   The script moves and resizes Ball, Bucket and the dots itself.
6. **Add the controller.** Create an empty object named `GameController` and add the
   `FumbleGame` script to it as a component.
7. **Wire it up.** Select `GameController`. In the Inspector drag:
   - `Ball` into **ball**
   - `Bucket` into **bucket**
   - `Dot1` to `Dot6` into **ropeDots** (it is a list; add six slots)
   - `Score` into **scoreText**
   - `Message` into **messageText**
8. **Try it.** In the Preview panel, click to simulate a tap. You should see the title, then
   the ball swinging; click to drop it.
9. **Try it on your phone.** Use Preview in TikTok (scan the QR code) and play a few rounds.

## If something is off

| What you see | Fix |
| --- | --- |
| The game is tiny, huge or off-centre | Change **layoutWidth** and **layoutHeight** on GameController. I used 720 x 1280 because one official tutorial does; your project may use a different size. |
| Everything is upside down | In `FumbleGame.ts`, in `place`, change `(this.H / 2 - gy)` to `(gy - this.H / 2)`. |
| A red error on `@serializeProperty()` | Remove the brackets so it reads `@serializeProperty`. The official tutorials show both forms. |
| An error mentioning `HapticsModule` | Delete the two lines that call `APJS.HapticsModule.triggerVibration`. They only add a buzz. |
| Nothing appears at all | Check all five fields on GameController are filled in. The script waits until they are. |

Send me any error text and I can fix the script.

## Submit it

1. Click **Test performance** then **Run test**. The package must be under 8 MB and load in under 4 seconds; this one is a few kilobytes.
2. Click **Submit** and fill in the form:
   - **Icon:** `assets/icon.png`
   - **Name:** `Fumble` (25 characters max, must be unique to you)
   - **Hint:** "Tap screen"
   - **Category:** Games (or the closest game or interactive category offered)
   - **Tags:** up to five, for example `game`, `challenge`, `reaction`
   - **Demo video:** optional, but record 10 seconds of you playing; reviewers use it.
3. Review normally takes about one business day. You can resubmit up to 10 times.

Rules worth knowing: no links, QR codes or brand logos in the effect, and nothing that
looks like gambling.

## Getting paid (Effect Creator Rewards)

From TikTok's own pages, read in December 2026. They contradict each other in places, so
check the Rewards Center in Effect House for the figures that apply to you.

- **Cost:** none to publish or to join.
- **Who can join:** 18 or older, in one of 53 regions (Australia and New Zealand are both
  listed), based on where your TikTok account was created, with tax and payout details set up.
- **Gold Badge first:** you need 5 published effects, 3 of which have each been used in
  1,000 videos. So one effect cannot earn on its own; turning all six games into effects is
  what gets you to the badge.
- **Then per effect:** TikTok's FAQ says a game effect starts earning once 5,000 different
  public videos use it within its first 30 days. Two other TikTok pages say 100,000 and
  200,000 within 90 days. Only effects published after you join count.
- **Limits:** up to $14,000 per effect and $50,000 per creator per month. Payouts over $10
  are made on the 15th of the following month.
- **One risk:** the FAQ says "AI-generated effects are not currently eligible" and does not
  define the term. It most likely means effects that use TikTok's generative AI features on
  the video, which this does not. I can't rule out that it covers AI-written code, so ask
  in the Effect House community before counting on the money.
