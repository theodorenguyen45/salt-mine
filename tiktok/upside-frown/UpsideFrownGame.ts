// UPSIDE FROWN for TikTok Effect House (5.9.0 or later).
// One tap flips gravity. Spikes sit on the floor and the ceiling, red bars float in the middle.
//
// Attach this to an empty SceneObject (call it GameController) and drag the scene objects
// listed below into its fields in the Inspector. See BUILD.md next to this file.

@component()
export class UpsideFrownGame extends APJS.BasicScriptComponent {
  @serializeProperty() player!: APJS.SceneObject;          // Screen Image using player.png
  @serializeProperty() ceilingBand!: APJS.SceneObject;     // Screen Image using white.png
  @serializeProperty() floorBand!: APJS.SceneObject;       // Screen Image using white.png
  @serializeProperty() ceilingLine!: APJS.SceneObject;     // Screen Image using white.png
  @serializeProperty() floorLine!: APJS.SceneObject;       // Screen Image using white.png
  @serializeProperty() spikeList: APJS.SceneObject[] = [];    // 6 Screen Images using spike.png
  @serializeProperty() bars: APJS.SceneObject[] = [];      // 4 Screen Images using bar.png
  @serializeProperty() scoreText!: APJS.SceneObject;       // 2D Text, top of screen
  @serializeProperty() messageText!: APJS.SceneObject;     // 2D Text, middle of screen

  // Layout size in pixels. One official tutorial script uses 720 x 1280; change here if
  // the game looks off-centre or too small on your project.
  @serializeProperty() layoutWidth: number = 720;
  @serializeProperty() layoutHeight: number = 1280;

  // The game runs in its own 400 x 700 coordinate space (x right, y down) and is scaled to fit.
  private readonly W = 400;
  private readonly H = 700;
  private readonly FLOOR = 540;
  private readonly CEIL = 160;
  private readonly PX = 90;        // player x (left edge)
  private readonly S = 26;         // player size
  private readonly RETRY_LOCK = 0.4;

  // One reusable Screen Image. Obstacles take a free slot when they spawn and give it back
  // when they leave the screen, so the pool never needs to grow.
  private spikeSlots: Slot[] = [];
  private barSlots: Slot[] = [];
  private playerImg!: APJS.Image;
  private playerFlipped = false;
  private obs: Obstacle[] = [];

  private ready = false;
  private playerST!: APJS.ScreenTransform;
  private scoreComp!: APJS.Text;
  private messageComp!: APJS.Text;

  private state: "menu" | "play" | "dead" = "menu";
  private score = 0;
  private best = 0;
  private y = 0;          // player top edge
  private side = 1;       // 1 = standing on the floor, -1 = hanging from the ceiling
  private vy = 0;
  private v = 250;        // scroll speed
  private dist = 420;     // distance to the next obstacle
  private deadFor = 0;

  onUpdate(deltaTime: number) {
    if (!this.ready) {
      if (!this.init()) return;
    }
    // Clamp long frames so the player cannot skip past an obstacle.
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
    if (!this.player || !this.scoreText || !this.messageText) return false;
    // Wait for the band and line fields too, or setupBlock would throw on the first frame.
    if (!this.ceilingBand || !this.floorBand || !this.ceilingLine || !this.floorLine) return false;
    this.playerST = this.player.getComponent("ScreenTransform") as APJS.ScreenTransform;
    this.playerImg = this.player.getComponent("Image") as APJS.Image;
    this.scoreComp = this.scoreText.getComponent("Text") as APJS.Text;
    this.messageComp = this.messageText.getComponent("Text") as APJS.Text;
    this.spikeSlots = this.toSlots(this.spikeList);
    this.barSlots = this.toSlots(this.bars);

    // Background bands and edge lines are fixed, so place them once. The bands run past the
    // edges of the 400 x 700 area so no gap shows on wider or taller screens.
    const band = new APJS.Color(0.063, 0.157, 0.227, 0.85);   // #10283a, slightly see-through
    const line = new APJS.Color(1, 1, 1, 0.14);
    this.setupBlock(this.ceilingBand, 200, (this.CEIL - 300) / 2, 1000, this.CEIL + 300, band);
    this.setupBlock(this.floorBand, 200, this.FLOOR + 200, 1000, 400, band);
    this.setupBlock(this.ceilingLine, 200, this.CEIL - 1.5, 1000, 3, line);
    this.setupBlock(this.floorLine, 200, this.FLOOR + 1.5, 1000, 3, line);

    const sc = this.scoreText.getComponent("ScreenTransform") as APJS.ScreenTransform;
    this.place(sc, 200, 86);
    this.size(sc, 360, 100);
    const msg = this.messageText.getComponent("ScreenTransform") as APJS.ScreenTransform;
    this.place(msg, 200, 330);
    this.size(msg, 360, 300);

    this.size(this.playerST, this.S, this.S);
    // Start the player on the floor so the menu does not show it at the top of the screen.
    this.y = this.FLOOR - this.S;
    this.ready = true;
    APJS.EventManager.getGlobalEmitter().on(APJS.EventType.Touch, this.onTouch, this);
    this.state = "menu";
    this.messageComp.text = "UPSIDE FROWN\nTap to switch between floor and ceiling.\nDo not get caught halfway.";
    this.scoreComp.text = "";
    return true;
  }

  private toSlots(nodes: APJS.SceneObject[]): Slot[] {
    const slots: Slot[] = [];
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].setEnabledInHierarchy(false);   // hidden until an obstacle uses it
      slots.push({
        node: nodes[i],
        st: nodes[i].getComponent("ScreenTransform") as APJS.ScreenTransform,
        busy: false,
      });
    }
    return slots;
  }

  private setupBlock(node: APJS.SceneObject, gx: number, gy: number, gw: number, gh: number, color: APJS.Color) {
    const st = node.getComponent("ScreenTransform") as APJS.ScreenTransform;
    (node.getComponent("Image") as APJS.Image).color = color;
    this.place(st, gx, gy);
    this.size(st, gw, gh);
  }

  private onTouch(event: any) {
    const touch = event.args[0] as APJS.TouchData;
    if (touch.phase !== APJS.TouchPhase.Began) return;
    if (this.state === "menu") {
      this.start();
    } else if (this.state === "dead") {
      if (this.deadFor > this.RETRY_LOCK) this.start();
    } else {
      this.flip();
    }
  }

  private start() {
    this.clearObs();
    this.y = this.FLOOR - this.S;
    this.side = 1;
    this.vy = 0;
    this.v = 250;
    this.dist = 420;
    this.score = 0;
    this.state = "play";
    this.messageComp.text = "";
    this.scoreComp.text = "0";
  }

  private flip() {
    this.side = -this.side;
    this.vy = this.side * 1500;
    APJS.HapticsModule.triggerVibration(10, 0.3, 0.5);
  }

  private step(dt: number) {
    if (this.state === "dead") { this.deadFor += dt; return; }
    if (this.state !== "play") return;

    this.v = Math.min(640, this.v + 5 * dt);
    this.y += this.vy * dt;
    if (this.y >= this.FLOOR - this.S) { this.y = this.FLOOR - this.S; this.vy = 0; }
    if (this.y <= this.CEIL) { this.y = this.CEIL; this.vy = 0; }

    this.dist -= this.v * dt;
    if (this.dist <= 0) {
      this.spawn();
      // Gaps shrink as the score climbs, but never below 0.42 seconds of travel.
      const minT = Math.max(0.42, 0.78 - this.score * 0.009);
      this.dist = this.v * this.rnd(minT, minT + 0.45);
    }

    for (let i = this.obs.length - 1; i >= 0; i--) {
      const o = this.obs[i];
      o.x -= this.v * dt;
      if (!o.passed && o.x + o.w < this.PX) {
        o.passed = true;
        this.score += 1;
        this.scoreComp.text = "" + this.score;
      }
      if (o.x < -60) { this.removeObs(i); continue; }

      // Overlap test uses the same boxes as the web game, so the near-miss pixel count matches.
      const b = this.box(o);
      const ovx = Math.min(this.PX + this.S, b[0] + b[2]) - Math.max(this.PX, b[0]);
      const ovy = Math.min(this.y + this.S, b[1] + b[3]) - Math.max(this.y, b[1]);
      if (ovx > 0 && ovy > 0) {
        const px = Math.max(1, Math.ceil(Math.min(ovx, ovy)));
        this.die(o.type === "m"
          ? "Caught halfway. Clipped the bar by " + px + "px."
          : "Clipped a spike by " + px + "px.");
        return;
      }
    }
  }

  private spawn() {
    const r = Math.random();
    if (this.score >= 5 && r < 0.26) {
      const h = this.rnd(70, 120);
      this.addObs("m", 430, 26, h, this.rnd(this.CEIL + 90, this.FLOOR - 90 - h));
    } else {
      const type: "f" | "c" = (Math.random() < 0.65) === (this.side > 0) ? "f" : "c";
      const tall = Math.min(150, 70 + this.score * 2);
      this.addObs(type, 430, 36, this.rnd(44, tall), 0);
    }
  }

  // Takes a free pool slot. If every slot is in use the obstacle is skipped, which only
  // happens when the pool is too small for the speed reached.
  private addObs(type: "f" | "c" | "m", x: number, w: number, h: number, y: number) {
    const pool = type === "m" ? this.barSlots : this.spikeSlots;
    let slot: Slot | null = null;
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].busy) { slot = pool[i]; break; }
    }
    if (!slot) return;
    slot.busy = true;
    slot.node.setEnabledInHierarchy(true);
    this.size(slot.st, w, h);
    // Ceiling spikes reuse the floor spike picture, turned upside down.
    (slot.node.getComponent("Image") as APJS.Image).flipY = type === "c";
    this.obs.push({ type: type, x: x, y: y, w: w, h: h, passed: false, slot: slot });
  }

  private removeObs(i: number) {
    const o = this.obs[i];
    o.slot.busy = false;
    o.slot.node.setEnabledInHierarchy(false);
    this.obs.splice(i, 1);
  }

  private clearObs() {
    for (let i = this.obs.length - 1; i >= 0; i--) this.removeObs(i);
  }

  // Collision box in game coordinates, same numbers as the web game.
  private box(o: Obstacle): number[] {
    if (o.type === "f") return [o.x + 8, this.FLOOR - o.h + 10, o.w - 16, o.h - 10];
    if (o.type === "c") return [o.x + 8, this.CEIL, o.w - 16, o.h - 10];
    return [o.x, o.y, o.w, o.h];
  }

  private die(detail: string) {
    this.state = "dead";
    this.deadFor = 0;
    const isBest = this.score > this.best;
    if (isBest) this.best = this.score;
    this.messageComp.text = detail + "\n" +
      (isBest ? "New best this session: " : "Best this session: ") + this.best +
      "\nTap to retry";
    APJS.HapticsModule.triggerVibration(120, 1, 0.3);
  }

  private rnd(a: number, b: number): number {
    return a + Math.random() * (b - a);
  }

  private scale(): number {
    return Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
  }

  // Convert game coordinates (x right, y down, centre of the object) to anchored pixels
  // (centre origin, y up).
  private place(st: APJS.ScreenTransform, gx: number, gy: number) {
    const s = this.scale();
    st.anchoredPosition = new APJS.Vector2f((gx - this.W / 2) * s, (this.H / 2 - gy) * s);
  }

  private size(st: APJS.ScreenTransform, gw: number, gh: number) {
    const s = this.scale();
    st.sizeDelta = new APJS.Vector2f(gw * s, gh * s);
  }

  private render() {
    this.place(this.playerST, this.PX + this.S / 2, this.y + this.S / 2);
    // A negative scale makes the picture vanish in Effect House, so mirror the image instead.
    const flipped = this.side < 0;
    if (flipped !== this.playerFlipped) { this.playerImg.flipY = flipped; this.playerFlipped = flipped; }

    for (let i = 0; i < this.obs.length; i++) {
      const o = this.obs[i];
      if (o.type === "f") this.place(o.slot.st, o.x + o.w / 2, this.FLOOR - o.h / 2);
      else if (o.type === "c") this.place(o.slot.st, o.x + o.w / 2, this.CEIL + o.h / 2);
      else this.place(o.slot.st, o.x + o.w / 2, o.y + o.h / 2);
    }
  }
}

interface Slot {
  node: APJS.SceneObject;
  st: APJS.ScreenTransform;
  busy: boolean;
}

interface Obstacle {
  type: "f" | "c" | "m";   // f = floor spike, c = ceiling spike, m = bar
  x: number;
  y: number;               // only used by bars
  w: number;
  h: number;
  passed: boolean;
  slot: Slot;
}
