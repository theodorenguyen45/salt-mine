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
// HAIRLINE for TikTok Effect House (5.9.0 or later).
// A needle sweeps round a ring. Tap while it is over the bright arc. The arc gets narrower
// as you score, and dead centre scores double.
//
// Effect House cannot draw arcs or rotate objects, so the arc is a row of small dots that
// we recolour and move every frame. The ring itself is one static picture.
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
exports.HairlineGame = void 0;
let HairlineGame = class HairlineGame extends APJS.BasicScriptComponent {
    constructor() {
        super(...arguments);
        this.arcDots = []; // 10 Screen Images using dot.png
        this.needleDots = []; // 3 Screen Images using dot.png
        // Layout size in pixels. One official tutorial script uses 720 x 1280; change here if
        // the game looks off-centre or too small on your project.
        this.layoutWidth = 720;
        this.layoutHeight = 1280;
        // Same game space and numbers as the web version. x right, y down, 400 x 700, scaled to fit.
        this.W = 400;
        this.H = 700;
        this.CX = 200;
        this.CY = 360;
        this.R = 132; // ring radius
        this.ARC_DOT = 24; // arc dot size (the ring is 22 thick)
        this.NEEDLE_DOT = 16;
        this.MESSAGE_Y = 580; // menu and dead messages sit below the ring
        this.RETRY_WAIT = 0.4; // seconds before a dead run can be restarted
        this.ACCENT = new APJS.Color(1, 0.302, 0.427, 1); // #ff4d6d
        this.WHITE = new APJS.Color(1, 1, 1, 1);
        this.ready = false;
        this.arcSTs = [];
        this.arcImages = [];
        this.arcWhite = []; // last colour set per dot, so we only touch changed dots
        this.needleSTs = [];
        this.lastLabel = "";
        this.state = "menu";
        this.message = "";
        this.score = 0;
        this.best = 0;
        this.a = -Math.PI / 2; // needle angle, straight up to start
        this.dir = 1; // needle direction
        this.w = 2.3; // needle speed, radians per second
        this.hw = 0.34; // half-width of the target arc, radians
        this.t = 0; // target arc centre, radians
        this.drift = 0; // target drift, only after score 10
        this.entered = false; // has the needle been inside the target this round?
        this.perfectFor = 0; // seconds left on the "CENTRE +2" flash
        this.deadFor = 0;
    }
    onUpdate(deltaTime) {
        if (!this.ready) {
            if (!this.init())
                return;
        }
        // Clamp long frames so the needle cannot skip past the target.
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
        if (!this.ring || !this.label || this.arcDots.length === 0 || this.needleDots.length === 0)
            return false;
        const s = this.scale();
        this.ringST = this.ring.getComponent("ScreenTransform");
        this.ringST.sizeDelta = new APJS.Vector2f(300 * s, 300 * s);
        this.place(this.ringST, this.CX, this.CY);
        for (let i = 0; i < this.arcDots.length; i++) {
            const st = this.arcDots[i].getComponent("ScreenTransform");
            st.sizeDelta = new APJS.Vector2f(this.ARC_DOT * s, this.ARC_DOT * s);
            this.arcSTs.push(st);
            this.arcImages.push(this.arcDots[i].getComponent("Image"));
        }
        for (let i = 0; i < this.needleDots.length; i++) {
            const st = this.needleDots[i].getComponent("ScreenTransform");
            st.sizeDelta = new APJS.Vector2f(this.NEEDLE_DOT * s, this.NEEDLE_DOT * s);
            this.needleSTs.push(st);
            this.needleDots[i].getComponent("Image").color = this.WHITE;
        }
        this.labelST = this.label.getComponent("ScreenTransform");
        this.labelST.sizeDelta = new APJS.Vector2f(this.W * 0.9 * s, 200 * s);
        this.labelComp = this.label.getComponent("Text");
        APJS.EventManager.getGlobalEmitter().on(APJS.EventType.Touch, this.onTouch, this);
        this.resetRun();
        this.toMenu();
        this.ready = true;
        return true;
    }
    onTouch(event) {
        const touch = event.args[0];
        if (touch.phase !== APJS.TouchPhase.Began)
            return;
        if (this.state === "menu") {
            this.start();
        }
        else if (this.state === "dead") {
            if (this.deadFor > this.RETRY_WAIT)
                this.start();
        }
        else {
            this.tap();
        }
    }
    toMenu() {
        this.state = "menu";
        this.message = "HAIRLINE\nTap when the needle is over the arc\nTap to start";
    }
    start() {
        this.resetRun();
        this.state = "play";
    }
    resetRun() {
        this.score = 0;
        this.a = -Math.PI / 2;
        this.dir = 1;
        this.w = 2.3;
        this.hw = 0.34;
        this.drift = 0;
        this.perfectFor = 0;
        this.newTarget();
    }
    // Pick a new target a little way ahead of the needle, as the web version does.
    newTarget() {
        this.t = this.a + this.dir * this.rnd(1.3, 4.4);
        this.entered = false;
    }
    rnd(lo, hi) {
        return lo + Math.random() * (hi - lo);
    }
    // Signed angle from the needle to the target centre, wrapped to -PI..PI.
    diff() {
        let d = (this.a - this.t) % (Math.PI * 2);
        if (d > Math.PI)
            d -= Math.PI * 2;
        if (d < -Math.PI)
            d += Math.PI * 2;
        return d;
    }
    tap() {
        // Real angles, not the dots, decide the hit. The dots are only a picture.
        const d = Math.abs(this.diff());
        if (d > this.hw) {
            this.die("Missed by " + Math.max(0.1, (d - this.hw) * 180 / Math.PI).toFixed(1) + "°");
            return;
        }
        const perfect = d < this.hw * 0.3;
        this.score += perfect ? 2 : 1;
        if (perfect)
            this.perfectFor = 0.7;
        APJS.HapticsModule.triggerVibration(20, 0.5, 0.5);
        // Each hit flips direction and makes the next target a little harder.
        this.dir = -this.dir;
        this.w = Math.min(6.4, this.w + 0.085);
        this.hw = Math.max(0.085, this.hw * 0.972);
        this.drift = this.score >= 10 ? this.rnd(0.25, 0.6) * (Math.random() < 0.5 ? -1 : 1) : 0;
        this.newTarget();
    }
    step(dt) {
        if (this.state === "dead") {
            this.deadFor += dt;
            return;
        }
        if (this.state !== "play")
            return;
        this.a += this.dir * this.w * dt;
        this.t += this.drift * dt;
        this.perfectFor = Math.max(0, this.perfectFor - dt);
        // If the needle was inside the arc and has slid out, the player was just too slow.
        const inside = Math.abs(this.diff()) <= this.hw;
        if (inside) {
            this.entered = true;
        }
        else if (this.entered) {
            this.die("Too slow. It was right there.");
        }
    }
    die(reason) {
        this.state = "dead";
        this.deadFor = 0;
        const isBest = this.score > this.best;
        if (isBest)
            this.best = this.score;
        this.message = reason + "\n" + (isBest ? "New best: " : "Best: ") + this.best + "\nTap to retry";
        APJS.HapticsModule.triggerVibration(120, 1, 0.3);
    }
    // Scale from game pixels to layout pixels. Same rule as the other games.
    scale() {
        return Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
    }
    // Convert game coordinates (x right, y down) to anchored pixels (centre origin, y up).
    place(st, gx, gy) {
        const s = this.scale();
        st.anchoredPosition = new APJS.Vector2f((gx - this.W / 2) * s, (this.H / 2 - gy) * s);
    }
    setLabel(text) {
        if (text === this.lastLabel)
            return;
        this.lastLabel = text;
        this.labelComp.text = text;
    }
    render() {
        const N = this.arcSTs.length;
        for (let i = 0; i < N; i++) {
            const f = N > 1 ? i / (N - 1) : 0.5;
            const ang = this.t - this.hw + 2 * this.hw * f;
            this.place(this.arcSTs[i], this.CX + this.R * Math.cos(ang), this.CY + this.R * Math.sin(ang));
            // The middle third of the arc is white, as on the web version.
            const white = Math.abs(ang - this.t) <= this.hw * 0.3;
            if (this.arcWhite[i] !== white) {
                this.arcWhite[i] = white;
                this.arcImages[i].color = white ? this.WHITE : this.ACCENT;
            }
        }
        // The needle is a short radial line of dots, from just inside to just outside the ring.
        const c = Math.cos(this.a), sn = Math.sin(this.a);
        const M = this.needleSTs.length;
        for (let i = 0; i < M; i++) {
            const f = M > 1 ? i / (M - 1) : 0.5;
            const rr = this.R - 24 + 48 * f;
            this.place(this.needleSTs[i], this.CX + c * rr, this.CY + sn * rr);
        }
        // One text object does everything: score in the middle of the ring while playing,
        // and the menu or death message below the ring.
        if (this.state === "play") {
            this.place(this.labelST, this.CX, this.CY);
            this.setLabel(this.perfectFor > 0 ? "CENTRE +2" : "" + this.score);
        }
        else {
            this.place(this.labelST, this.CX, this.MESSAGE_Y);
            this.setLabel(this.message);
        }
    }
};
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], HairlineGame.prototype, "ring", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], HairlineGame.prototype, "arcDots", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], HairlineGame.prototype, "needleDots", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], HairlineGame.prototype, "label", void 0);
__decorate([
    serializeProperty()
], HairlineGame.prototype, "layoutWidth", void 0);
__decorate([
    serializeProperty()
], HairlineGame.prototype, "layoutHeight", void 0);
HairlineGame = __decorate([
    component()
], HairlineGame);
exports.HairlineGame = HairlineGame;
