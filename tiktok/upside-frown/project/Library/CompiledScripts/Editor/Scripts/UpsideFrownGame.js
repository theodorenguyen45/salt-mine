const APJS = globalThis.orion['@orion/orion-sdk/EditorFramework'].APJS;

const {BasicScriptNode} = require('../BasicScriptNode');
const {
  customNode,
  component,
  input,
  output,
  serializeSceneObjectFlag,
  serializeProperty,
  label, readOnly, slider, spinBox, dropDown,
  textArea, header, showIf, tooltip, separator,
  space, groupBegin, groupEnd, disablePin,
} = require('../OrionDecorators');

"use strict";
// UPSIDE FROWN for TikTok Effect House (5.9.0 or later).
// One tap flips gravity. Spikes sit on the floor and the ceiling, red bars float in the middle.
//
// Attach this to an empty SceneObject (call it GameController) and drag the scene objects
// listed below into its fields in the Inspector. See BUILD.md next to this file.
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpsideFrownGame = void 0;
let UpsideFrownGame = class UpsideFrownGame extends APJS.BasicScriptComponent {
    constructor() {
        super(...arguments);
        this.spikeList = []; // 6 Screen Images using spike.png
        this.bars = []; // 4 Screen Images using bar.png
        // Layout size in pixels. One official tutorial script uses 720 x 1280; change here if
        // the game looks off-centre or too small on your project.
        this.layoutWidth = 720;
        this.layoutHeight = 1280;
        // The game runs in its own 400 x 700 coordinate space (x right, y down) and is scaled to fit.
        this.W = 400;
        this.H = 700;
        this.FLOOR = 540;
        this.CEIL = 160;
        this.PX = 90; // player x (left edge)
        this.S = 26; // player size
        this.RETRY_LOCK = 0.4;
        // One reusable Screen Image. Obstacles take a free slot when they spawn and give it back
        // when they leave the screen, so the pool never needs to grow.
        this.spikeSlots = [];
        this.barSlots = [];
        this.playerFlipped = false;
        this.obs = [];
        this.ready = false;
        this.state = "menu";
        this.score = 0;
        this.best = 0;
        this.y = 0; // player top edge
        this.side = 1; // 1 = standing on the floor, -1 = hanging from the ceiling
        this.vy = 0;
        this.v = 250; // scroll speed
        this.dist = 420; // distance to the next obstacle
        this.deadFor = 0;
    }
    onUpdate(deltaTime) {
        if (!this.ready) {
            if (!this.init())
                return;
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
    init() {
        if (!this.player || !this.scoreText || !this.messageText)
            return false;
        // Wait for the band and line fields too, or setupBlock would throw on the first frame.
        if (!this.ceilingBand || !this.floorBand || !this.ceilingLine || !this.floorLine)
            return false;
        this.playerST = this.player.getComponent("ScreenTransform");
        this.playerImg = this.player.getComponent("Image");
        this.scoreComp = this.scoreText.getComponent("Text");
        this.messageComp = this.messageText.getComponent("Text");
        this.spikeSlots = this.toSlots(this.spikeList);
        this.barSlots = this.toSlots(this.bars);
        // Background bands and edge lines are fixed, so place them once. The bands run past the
        // edges of the 400 x 700 area so no gap shows on wider or taller screens.
        const band = new APJS.Color(0.063, 0.157, 0.227, 0.85); // #10283a, slightly see-through
        const line = new APJS.Color(1, 1, 1, 0.14);
        this.setupBlock(this.ceilingBand, 200, (this.CEIL - 300) / 2, 1000, this.CEIL + 300, band);
        this.setupBlock(this.floorBand, 200, this.FLOOR + 200, 1000, 400, band);
        this.setupBlock(this.ceilingLine, 200, this.CEIL - 1.5, 1000, 3, line);
        this.setupBlock(this.floorLine, 200, this.FLOOR + 1.5, 1000, 3, line);
        const sc = this.scoreText.getComponent("ScreenTransform");
        this.place(sc, 200, 86);
        this.size(sc, 360, 100);
        const msg = this.messageText.getComponent("ScreenTransform");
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
    toSlots(nodes) {
        const slots = [];
        for (let i = 0; i < nodes.length; i++) {
            nodes[i].setEnabledInHierarchy(false); // hidden until an obstacle uses it
            slots.push({
                node: nodes[i],
                st: nodes[i].getComponent("ScreenTransform"),
                busy: false,
            });
        }
        return slots;
    }
    setupBlock(node, gx, gy, gw, gh, color) {
        const st = node.getComponent("ScreenTransform");
        node.getComponent("Image").color = color;
        this.place(st, gx, gy);
        this.size(st, gw, gh);
    }
    onTouch(event) {
        const touch = event.args[0];
        if (touch.phase !== APJS.TouchPhase.Began)
            return;
        if (this.state === "menu") {
            this.start();
        }
        else if (this.state === "dead") {
            if (this.deadFor > this.RETRY_LOCK)
                this.start();
        }
        else {
            this.flip();
        }
    }
    start() {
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
    flip() {
        this.side = -this.side;
        this.vy = this.side * 1500;
        APJS.HapticsModule.triggerVibration(10, 0.3, 0.5);
    }
    step(dt) {
        if (this.state === "dead") {
            this.deadFor += dt;
            return;
        }
        if (this.state !== "play")
            return;
        this.v = Math.min(640, this.v + 5 * dt);
        this.y += this.vy * dt;
        if (this.y >= this.FLOOR - this.S) {
            this.y = this.FLOOR - this.S;
            this.vy = 0;
        }
        if (this.y <= this.CEIL) {
            this.y = this.CEIL;
            this.vy = 0;
        }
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
            if (o.x < -60) {
                this.removeObs(i);
                continue;
            }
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
    spawn() {
        const r = Math.random();
        if (this.score >= 5 && r < 0.26) {
            const h = this.rnd(70, 120);
            this.addObs("m", 430, 26, h, this.rnd(this.CEIL + 90, this.FLOOR - 90 - h));
        }
        else {
            const type = (Math.random() < 0.65) === (this.side > 0) ? "f" : "c";
            const tall = Math.min(150, 70 + this.score * 2);
            this.addObs(type, 430, 36, this.rnd(44, tall), 0);
        }
    }
    // Takes a free pool slot. If every slot is in use the obstacle is skipped, which only
    // happens when the pool is too small for the speed reached.
    addObs(type, x, w, h, y) {
        const pool = type === "m" ? this.barSlots : this.spikeSlots;
        let slot = null;
        for (let i = 0; i < pool.length; i++) {
            if (!pool[i].busy) {
                slot = pool[i];
                break;
            }
        }
        if (!slot)
            return;
        slot.busy = true;
        slot.node.setEnabledInHierarchy(true);
        this.size(slot.st, w, h);
        // Ceiling spikes reuse the floor spike picture, turned upside down.
        slot.node.getComponent("Image").flipY = type === "c";
        this.obs.push({ type: type, x: x, y: y, w: w, h: h, passed: false, slot: slot });
    }
    removeObs(i) {
        const o = this.obs[i];
        o.slot.busy = false;
        o.slot.node.setEnabledInHierarchy(false);
        this.obs.splice(i, 1);
    }
    clearObs() {
        for (let i = this.obs.length - 1; i >= 0; i--)
            this.removeObs(i);
    }
    // Collision box in game coordinates, same numbers as the web game.
    box(o) {
        if (o.type === "f")
            return [o.x + 8, this.FLOOR - o.h + 10, o.w - 16, o.h - 10];
        if (o.type === "c")
            return [o.x + 8, this.CEIL, o.w - 16, o.h - 10];
        return [o.x, o.y, o.w, o.h];
    }
    die(detail) {
        this.state = "dead";
        this.deadFor = 0;
        const isBest = this.score > this.best;
        if (isBest)
            this.best = this.score;
        this.messageComp.text = detail + "\n" +
            (isBest ? "New best this session: " : "Best this session: ") + this.best +
            "\nTap to retry";
        APJS.HapticsModule.triggerVibration(120, 1, 0.3);
    }
    rnd(a, b) {
        return a + Math.random() * (b - a);
    }
    scale() {
        return Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
    }
    // Convert game coordinates (x right, y down, centre of the object) to anchored pixels
    // (centre origin, y up).
    place(st, gx, gy) {
        const s = this.scale();
        st.anchoredPosition = new APJS.Vector2f((gx - this.W / 2) * s, (this.H / 2 - gy) * s);
    }
    size(st, gw, gh) {
        const s = this.scale();
        st.sizeDelta = new APJS.Vector2f(gw * s, gh * s);
    }
    render() {
        this.place(this.playerST, this.PX + this.S / 2, this.y + this.S / 2);
        // A negative scale makes the picture vanish in Effect House, so mirror the image instead.
        const flipped = this.side < 0;
        if (flipped !== this.playerFlipped) {
            this.playerImg.flipY = flipped;
            this.playerFlipped = flipped;
        }
        for (let i = 0; i < this.obs.length; i++) {
            const o = this.obs[i];
            if (o.type === "f")
                this.place(o.slot.st, o.x + o.w / 2, this.FLOOR - o.h / 2);
            else if (o.type === "c")
                this.place(o.slot.st, o.x + o.w / 2, this.CEIL + o.h / 2);
            else
                this.place(o.slot.st, o.x + o.w / 2, o.y + o.h / 2);
        }
    }
};
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "player", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "ceilingBand", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "floorBand", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "ceilingLine", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "floorLine", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "spikeList", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "bars", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "scoreText", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], UpsideFrownGame.prototype, "messageText", void 0);
__decorate([
    serializeProperty()
], UpsideFrownGame.prototype, "layoutWidth", void 0);
__decorate([
    serializeProperty()
], UpsideFrownGame.prototype, "layoutHeight", void 0);
UpsideFrownGame = __decorate([
    component()
], UpsideFrownGame);
exports.UpsideFrownGame = UpsideFrownGame;
