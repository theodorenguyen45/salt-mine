// WOBBLE for TikTok Effect House (5.9.0 or later).
// A pole balances on its tip over your camera view. Every tap flips which way you push,
// and wind gusts shove it sideways. Let it fall past the dotted lines and the run ends.
//
// Attach this to an empty SceneObject (call it GameController) and drag the scene objects
// listed below into its fields in the Inspector. See BUILD.md next to this file.

@component()
export class WobbleGame extends APJS.BasicScriptComponent {
  @serializeProperty() poleDots: APJS.SceneObject[] = [];  // 8 Screen Images using dot.png, base first
  @serializeProperty() limitDots: APJS.SceneObject[] = []; // 6 Screen Images using limit.png
  @serializeProperty() head!: APJS.SceneObject;            // Screen Image using head.png (the weight)
  @serializeProperty() arrowLeft!: APJS.SceneObject;       // Screen Image using arrow_left.png
  @serializeProperty() arrowRight!: APJS.SceneObject;      // Screen Image using arrow_right.png
  @serializeProperty() scoreText!: APJS.SceneObject;       // 2D Text, top of screen
  @serializeProperty() messageText!: APJS.SceneObject;     // 2D Text, middle of screen

  // Layout size in pixels. One official tutorial script uses 720 x 1280; change here if
  // the game looks off-centre or too small on your project.
  @serializeProperty() layoutWidth: number = 720;
  @serializeProperty() layoutHeight: number = 1280;

  // The game runs in its own 400 x 700 coordinate space (x right, y down) and is scaled to fit.
  private readonly W = 400;
  private readonly H = 700;
  private readonly BX = 200;        // pole base
  private readonly BY = 600;
  private readonly L = 215;         // pole length
  private readonly LIM = 1.05;      // radians either side before the pole falls
  private readonly ARROW_Y = 646;

  private ready = false;
  private poleSTs: APJS.ScreenTransform[] = [];
  private poleImgs: APJS.Image[] = [];
  private headST!: APJS.ScreenTransform;
  private arrowLeftST!: APJS.ScreenTransform;
  private arrowRightST!: APJS.ScreenTransform;
  private scoreComp!: APJS.Text;
  private messageComp!: APJS.Text;
  private lastMessage = "";
  private lastScore: string | null = null; // null, not "", so the first setScore("") actually clears the Inspector default
  private lastDir = 0;
  private redPole = false;

  private state: "menu" | "play" | "dead" = "menu";
  private score = 0;
  private best = 0;
  private time = 0;         // seconds survived this run
  private th = 0.04;        // pole angle, radians (0 is upright, + leans right)
  private om = 0;           // pole angular speed
  private dir = -1;         // which way you are pushing: -1 left, +1 right
  private gs = 0;           // wind state: 0 waiting, 1 warning, 2 gust
  private gt = 0;           // time left in the current wind state
  private gdir = 1;         // wind direction
  private next = 4;         // seconds until the next wind warning
  private deadFor = 0;

  onUpdate(deltaTime: number) {
    if (!this.ready) {
      if (!this.init()) return;
    }
    // Clamp long frames so the physics cannot jump. Fixed 1/120 s steps keep it steady.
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
    if (!this.poleDots.length || !this.limitDots.length || !this.head || !this.arrowLeft ||
        !this.arrowRight || !this.scoreText || !this.messageText) return false;

    const s = this.scale();
    this.poleSTs = [];
    this.poleImgs = [];
    for (let i = 0; i < this.poleDots.length; i++) {
      const st = this.poleDots[i].getComponent("ScreenTransform") as APJS.ScreenTransform;
      st.sizeDelta = new APJS.Vector2f(10 * s, 10 * s);
      this.poleSTs.push(st);
      this.poleImgs.push(this.poleDots[i].getComponent("Image") as APJS.Image);
    }

    // The dotted limit lines never move, so place them once. Three per side.
    const distances = [100, 170, 240];
    for (let i = 0; i < this.limitDots.length; i++) {
      const side = i < 3 ? -1 : 1;
      const d = distances[i % 3];
      const st = this.limitDots[i].getComponent("ScreenTransform") as APJS.ScreenTransform;
      st.sizeDelta = new APJS.Vector2f(9 * s, 9 * s);
      this.place(st, this.BX + Math.sin(this.LIM * side) * d, this.BY - Math.cos(this.LIM * side) * d);
    }

    this.headST = this.head.getComponent("ScreenTransform") as APJS.ScreenTransform;
    this.headST.sizeDelta = new APJS.Vector2f(36 * s, 36 * s);
    this.arrowLeftST = this.arrowLeft.getComponent("ScreenTransform") as APJS.ScreenTransform;
    this.arrowRightST = this.arrowRight.getComponent("ScreenTransform") as APJS.ScreenTransform;
    this.arrowLeftST.sizeDelta = new APJS.Vector2f(40 * s, 30 * s);
    this.arrowRightST.sizeDelta = new APJS.Vector2f(40 * s, 30 * s);
    this.scoreComp = this.scoreText.getComponent("Text") as APJS.Text;
    this.messageComp = this.messageText.getComponent("Text") as APJS.Text;

    APJS.EventManager.getGlobalEmitter().on(APJS.EventType.Touch, this.onTouch, this);
    this.state = "menu";
    this.resetRun();
    this.setScore("");
    this.setMessage("WOBBLE\nYou are always pushing left or right.\nTap to switch. Watch for wind.\nTap to start");
    this.ready = true;
    return true;
  }

  private onTouch(event: any) {
    const touch = event.args[0] as APJS.TouchData;
    if (touch.phase !== APJS.TouchPhase.Began) return;
    if (this.state === "menu") {
      this.start();
    } else if (this.state === "dead") {
      // Short lockout so a nervous double tap does not skip the near-miss message.
      if (this.deadFor > 0.4) this.start();
    } else {
      this.dir = -this.dir;
    }
  }

  private start() {
    this.resetRun();
    this.state = "play";
    this.setMessage("");
    this.setScore("0");
  }

  private resetRun() {
    this.time = 0;
    this.score = 0;
    this.th = 0.04;
    this.om = 0;
    this.dir = -1;
    this.gs = 0;
    this.gt = 0;
    this.gdir = 1;
    this.next = this.rnd(3.5, 5);
  }

  private step(dt: number) {
    if (this.state === "dead") { this.deadFor += dt; return; }
    if (this.state !== "play") return;

    this.time += dt;
    // Difficulty: gravity and push grow with time, so the pole gets harder to hold.
    const g = Math.min(8, 1 + this.time * 0.09);
    const push = g * 1.6;
    let wind = 0;

    // Wind: a short warning, then a gust. Gaps shrink as the run goes on.
    if (this.gs === 0) {
      this.next -= dt;
      if (this.next <= 0) {
        this.gs = 1;
        this.gt = 0.6;
        this.gdir = Math.random() < 0.5 ? -1 : 1;
      }
    } else {
      this.gt -= dt;
      if (this.gs === 1 && this.gt <= 0) {
        this.gs = 2;
        this.gt = 0.9;
      } else if (this.gs === 2 && this.gt <= 0) {
        this.gs = 0;
        this.next = this.rnd(Math.max(1.2, 3 - this.time * 0.03), Math.max(2.2, 5 - this.time * 0.04));
      }
    }
    if (this.gs === 2) wind = this.gdir * Math.min(4.5, g * 0.55);

    this.om += (g * Math.sin(this.th) + push * this.dir + wind - 0.5 * this.om) * dt;
    this.th += this.om * dt;

    if (Math.abs(this.th) >= this.LIM) {
      this.die();
      return;
    }
    // One point per whole second survived, same as the web game.
    if (Math.floor(this.time) > this.score) {
      this.score += 1;
      this.setScore("" + this.score);
    }
  }

  // The near-miss line says which way it fell and whether you were pushing that way.
  private die() {
    this.state = "dead";
    this.deadFor = 0;
    const side = this.th > 0 ? "right" : "left";
    const pushing = this.dir > 0 ? "right" : "left";
    const why = side === pushing
      ? "Fell " + side + " while pushing " + side + "."
      : "Fell " + side + ". Pushed back too late.";
    const isBest = this.score > this.best;
    if (isBest) this.best = this.score;
    this.setMessage(
      why + "\n" +
      (isBest ? "New best: " + this.best : "Best: " + this.best) +
      "\nTap to retry"
    );
    APJS.HapticsModule.triggerVibration(120, 1, 0.3);
  }

  private windLabel(): string {
    const flashOn = this.gs === 2 || (this.gs === 1 && Math.floor(this.gt * 10) % 2 === 0);
    if (!flashOn) return "";
    return this.gdir > 0 ? "WIND >>>" : "<<< WIND";
  }

  // Convert game coordinates (x right, y down) to anchored pixels (centre origin, y up).
  private place(st: APJS.ScreenTransform, gx: number, gy: number) {
    const s = this.scale();
    st.anchoredPosition = new APJS.Vector2f((gx - this.W / 2) * s, (this.H / 2 - gy) * s);
  }

  private scale(): number {
    return Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
  }

  private rnd(a: number, b: number): number {
    return a + Math.random() * (b - a);
  }

  // Text components are only rewritten when the words change, to keep each frame cheap.
  private setMessage(text: string) {
    if (text === this.lastMessage) return;
    this.lastMessage = text;
    this.messageComp.text = text;
  }

  private setScore(text: string) {
    if (text === this.lastScore) return;
    this.lastScore = text;
    this.scoreComp.text = text;
  }

  private render() {
    const s = this.scale();
    const th = this.th;
    const tipX = this.BX + this.L * Math.sin(th);
    const tipY = this.BY - this.L * Math.cos(th);

    // The pole is a row of dots from the base to the tip.
    const n = this.poleSTs.length;
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) : 0;
      this.place(this.poleSTs[i], this.BX + (tipX - this.BX) * f, this.BY + (tipY - this.BY) * f);
    }
    this.place(this.headST, tipX, tipY);

    // Turn the pole red when it is close to falling, like the web game.
    const danger = Math.abs(th) / this.LIM > 0.7;
    if (danger !== this.redPole) {
      this.redPole = danger;
      const c = danger ? new APJS.Color(1, 0.302, 0.427, 1) : new APJS.Color(1, 1, 1, 1);
      for (let i = 0; i < this.poleImgs.length; i++) this.poleImgs[i].color = c;
    }

    // Show the arrow for the way you are pushing. Only touch the objects when it changes.
    if (this.dir !== this.lastDir) {
      this.lastDir = this.dir;
      this.arrowLeft.setEnabledInHierarchy(this.dir < 0);
      this.arrowRight.setEnabledInHierarchy(this.dir > 0);
    }
    this.place(this.arrowLeftST, this.BX - 46, this.ARROW_Y);
    this.place(this.arrowRightST, this.BX + 46, this.ARROW_Y);

    // Wind warning uses the middle message text while you play.
    if (this.state === "play") this.setMessage(this.windLabel());
  }
}
