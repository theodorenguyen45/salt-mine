// FLINCH for TikTok Effect House (5.9.0 or later).
// A circle waits. When it turns green, tap fast. When it turns red, do not tap.
// The time you have to tap keeps getting shorter.
//
// Attach this to an empty SceneObject (call it GameController) and drag the scene objects
// listed below into its fields in the Inspector. See BUILD.md next to this file.

@component()
export class FlinchGame extends APJS.BasicScriptComponent {
  @serializeProperty() disc!: APJS.SceneObject;          // Screen Image using disc.png
  @serializeProperty() ring!: APJS.SceneObject;          // Screen Image using ring.png
  @serializeProperty() waitLabel!: APJS.SceneObject;     // 2D Text: WAIT (white)
  @serializeProperty() goLabel!: APJS.SceneObject;       // 2D Text: TAP or NO (dark)
  @serializeProperty() windowBar!: APJS.SceneObject;     // Screen Image using bar.png
  @serializeProperty() windowText!: APJS.SceneObject;    // 2D Text: window length
  @serializeProperty() lastText!: APJS.SceneObject;      // 2D Text: last reaction time
  @serializeProperty() scoreText!: APJS.SceneObject;     // 2D Text: score, top of screen
  @serializeProperty() messageText!: APJS.SceneObject;   // 2D Text: title and messages

  // Layout size in pixels. One official tutorial script uses 720 x 1280; change here if
  // the game looks off-centre or too small on your project.
  @serializeProperty() layoutWidth: number = 720;
  @serializeProperty() layoutHeight: number = 1280;

  // The game runs in its own 400 x 700 coordinate space (x right, y down) and is scaled to fit.
  private readonly W = 400;
  private readonly H = 700;
  private readonly CX = 200;
  private readonly CY = 370;
  private readonly R = 112;             // radius of the big circle
  // The images draw their shape inside a little margin, so the object is scaled up to match.
  private readonly RING_K = 128 / 120;  // ring.png stroke sits at radius 120 of 128
  private readonly DISC_K = 128 / 127;  // disc.png fills radius 127 of 128
  private readonly BAR_MAX = 260;       // full width of the time bar
  private readonly BAR_LEFT = 70;       // the bar shrinks toward this left edge
  private readonly BAR_Y = 520;
  private readonly LOCK = 0.4;          // seconds after a loss before a tap can retry

  private ready = false;
  private discImg!: APJS.Image;
  private discST!: APJS.ScreenTransform;
  private ringST!: APJS.ScreenTransform;
  private barST!: APJS.ScreenTransform;
  private waitComp!: APJS.Text;
  private goComp!: APJS.Text;
  private infoComp!: APJS.Text;
  private lastComp!: APJS.Text;
  private scoreComp!: APJS.Text;
  private msgComp!: APJS.Text;

  // Last value sent to each object, so we only touch the scene when something changes.
  private shown: { [key: string]: string } = {};

  private state: "menu" | "play" | "dead" = "menu";
  private score = 0;
  private best = 0;
  private phase: "wait" | "go" | "no" | "late" = "wait";
  private t = 0;          // time left in the current phase
  private win = 0.6;      // length of the tap window, shrinks as you do well
  private el = 0;         // time since the window opened
  private decoys = 0;     // red flashes in a row
  private pop = 0;        // brief growth after a good tap
  private rt = 0;         // last reaction time
  private deadFor = 0;

  onUpdate(deltaTime: number) {
    if (!this.ready) {
      if (!this.init()) return;
    }
    // Clamp long frames so timing stays the same on slow phones.
    let left = Math.min(deltaTime, 0.1);
    while (left > 0) {
      const dt = Math.min(left, 1 / 120);
      this.step(dt);
      left -= dt;
    }
    this.render();
  }

  onDestroy() {
    APJS.EventManager.getGlobalEmitter().off(APJS.EventType.Touch, this.onTouch, this);
  }

  // Inspector references can be empty on the very first frame, so set up lazily.
  private init(): boolean {
    if (!this.disc || !this.ring || !this.waitLabel || !this.goLabel || !this.windowBar ||
        !this.windowText || !this.lastText || !this.scoreText || !this.messageText) return false;
    this.discImg = this.disc.getComponent("Image") as APJS.Image;
    this.discST = this.st(this.disc);
    this.ringST = this.st(this.ring);
    this.barST = this.st(this.windowBar);
    // Lighter than the web game's outline so it reads over the camera picture.
    const ringImg = this.ring.getComponent("Image") as APJS.Image;
    ringImg.color = new APJS.Color(1, 1, 1, 0.7);

    this.waitComp = this.waitLabel.getComponent("Text") as APJS.Text;
    this.goComp = this.goLabel.getComponent("Text") as APJS.Text;
    this.infoComp = this.windowText.getComponent("Text") as APJS.Text;
    this.lastComp = this.lastText.getComponent("Text") as APJS.Text;
    this.scoreComp = this.scoreText.getComponent("Text") as APJS.Text;
    this.msgComp = this.messageText.getComponent("Text") as APJS.Text;

    // Fixed positions, in game coordinates. Everything else is placed by the script.
    this.place(this.discST, this.CX, this.CY);
    this.place(this.ringST, this.CX, this.CY);
    this.place(this.st(this.waitLabel), this.CX, this.CY);
    this.place(this.st(this.goLabel), this.CX, this.CY);
    this.place(this.st(this.windowText), this.CX, 560);
    this.place(this.st(this.lastText), this.CX, 586);
    this.place(this.st(this.scoreText), this.CX, 70);
    this.place(this.st(this.messageText), this.CX, 190);

    APJS.EventManager.getGlobalEmitter().on(APJS.EventType.Touch, this.onTouch, this);
    this.toMenu();
    this.ready = true;
    return true;
  }

  private onTouch(event: any) {
    const touch = event.args[0] as APJS.TouchData;
    if (touch.phase !== APJS.TouchPhase.Began) return;
    if (this.state === "menu") {
      this.start();
    } else if (this.state === "dead") {
      if (this.deadFor >= this.LOCK) this.start();
    } else {
      this.tap();
    }
  }

  private toMenu() {
    this.state = "menu";
    this.setText("msg", this.msgComp,
      "FLINCH\nWait for green, then tap fast.\nTap early or on red and it is over.");
  }

  private start() {
    this.resetRun();
    this.state = "play";
    this.setText("msg", this.msgComp, "");
  }

  private resetRun() {
    this.score = 0;
    this.win = 0.6;
    this.phase = "wait";
    this.t = this.rnd(1, 2);
    this.el = 0;
    this.decoys = 0;
    this.pop = 0;
    this.rt = 0;
  }

  private tap() {
    if (this.phase === "wait") {
      this.die("Jumped the gun by " + Math.max(0.01, this.t).toFixed(2) + "s.");
    } else if (this.phase === "no") {
      this.die("That was red. Red means no.");
    } else if (this.phase === "late") {
      this.die("Too slow by " + Math.max(0.01, this.el - this.win).toFixed(2) + "s.");
    } else {
      // Good tap: score a point, shorten the next window, go back to waiting.
      this.rt = this.el;
      this.pop = 1;
      this.score += 1;
      this.win = Math.max(0.27, this.win * 0.96);
      this.phase = "wait";
      this.t = this.rnd(0.6, 2.2);
      this.decoys = 0;
      APJS.HapticsModule.triggerVibration(20, 0.5, 0.5);
    }
  }

  private step(dt: number) {
    if (this.state === "dead") { this.deadFor += dt; return; }
    if (this.state !== "play") return;

    this.t -= dt;
    this.pop = Math.max(0, this.pop - dt * 4);
    if (this.phase === "go" || this.phase === "late") this.el += dt;
    if (this.t > 0) return;

    if (this.phase === "wait") {
      // From 3 points on, some red flashes appear. At most two in a row.
      if (this.score >= 3 && this.decoys < 2 && Math.random() < 0.34) {
        this.phase = "no";
        this.t = this.rnd(0.45, 0.8);
        this.decoys++;
      } else {
        this.phase = "go";
        this.t = this.win;
        this.el = 0;
      }
    } else if (this.phase === "no") {
      this.phase = "wait";
      this.t = this.rnd(0.3, 1.2);
    } else if (this.phase === "go") {
      this.phase = "late";
      this.t = 0.3;
    } else {
      this.die("You froze. The window was " + this.win.toFixed(2) + "s.");
    }
  }

  private die(reason: string) {
    this.state = "dead";
    this.deadFor = 0;
    const isBest = this.score > this.best;
    if (isBest) this.best = this.score;
    this.setText("msg", this.msgComp,
      reason + "\n" + (isBest ? "New best this session: " : "Best this session: ") +
      this.best + "\nTap to retry");
    APJS.HapticsModule.triggerVibration(120, 1, 0.3);
  }

  private rnd(a: number, b: number): number {
    return a + Math.random() * (b - a);
  }

  private scale(): number {
    return Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
  }

  private st(o: APJS.SceneObject): APJS.ScreenTransform {
    return o.getComponent("ScreenTransform") as APJS.ScreenTransform;
  }

  // Convert game coordinates (x right, y down) to anchored pixels (centre origin, y up).
  private place(st: APJS.ScreenTransform, gx: number, gy: number) {
    const s = this.scale();
    st.anchoredPosition = new APJS.Vector2f((gx - this.W / 2) * s, (this.H / 2 - gy) * s);
  }

  private show(key: string, o: APJS.SceneObject, on: boolean) {
    const v = on ? "1" : "0";
    if (this.shown["on:" + key] === v) return;
    this.shown["on:" + key] = v;
    o.setEnabledInHierarchy(on);
  }

  private setText(key: string, comp: APJS.Text, s: string) {
    if (this.shown["tx:" + key] === s) return;
    this.shown["tx:" + key] = s;
    comp.text = s;
  }

  private render() {
    const s = this.scale();
    const playing = this.state === "play";
    // The big circle is coloured only while you may act: green to tap, red to hold off.
    const lit = playing && (this.phase === "go" || this.phase === "no");
    const r = this.R + this.pop * 10;

    this.show("disc", this.disc, lit);
    this.show("ring", this.ring, !lit);
    this.show("goLabel", this.goLabel, lit);
    this.show("waitLabel", this.waitLabel, !lit && this.state !== "dead");
    this.show("bar", this.windowBar, playing && this.phase === "go");
    this.show("last", this.lastText, this.rt > 0);
    this.show("score", this.scoreText, this.state !== "menu");

    const d = 2 * r * this.DISC_K * s;
    this.discST.sizeDelta = new APJS.Vector2f(d, d);
    const g = 2 * r * this.RING_K * s;
    this.ringST.sizeDelta = new APJS.Vector2f(g, g);
    if (lit) {
      this.discImg.color = this.phase === "go"
        ? new APJS.Color(0.239, 0.863, 0.518, 1)   // green, the game's accent colour
        : new APJS.Color(1, 0.302, 0.302, 1);      // red
    }

    // Time bar: the window left to tap, shrinking from the right.
    const frac = Math.max(0, Math.min(1, this.t / this.win));
    const w = this.BAR_MAX * frac;
    this.place(this.barST, this.BAR_LEFT + w / 2, this.BAR_Y);
    this.barST.sizeDelta = new APJS.Vector2f(Math.max(0.5, w) * s, 8 * s);

    this.setText("goLabel", this.goComp, this.phase === "go" ? "TAP" : "NO");
    this.setText("waitLabel", this.waitComp, "WAIT");
    this.setText("window", this.infoComp, "window " + this.win.toFixed(2) + "s");
    this.setText("last", this.lastComp, "last tap " + this.rt.toFixed(3) + "s");
    this.setText("score", this.scoreComp, "" + this.score);
  }
}
