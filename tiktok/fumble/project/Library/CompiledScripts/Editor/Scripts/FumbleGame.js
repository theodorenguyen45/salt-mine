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
// FUMBLE for TikTok Effect House (5.9.0 or later).
// A ball swings on a rope. Tap to let go so it lands in a bucket that moves and shrinks.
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
exports.FumbleGame = void 0;
let FumbleGame = class FumbleGame extends APJS.BasicScriptComponent {
    constructor() {
        super(...arguments);
        this.ropeDots = []; // 6 Screen Images using dot.png
        // Layout size in pixels. One official tutorial script uses 720 x 1280; change here if
        // the game looks off-centre or too small on your project.
        this.layoutWidth = 720;
        this.layoutHeight = 1280;
        // The game runs in its own 400 x 700 coordinate space (x right, y down) and is scaled to fit.
        this.W = 400;
        this.H = 700;
        this.PIVOT_X = 200;
        this.PIVOT_Y = 150;
        this.ROPE = 170;
        this.SWING = 1.0; // radians either side
        this.GRAVITY = 1500;
        this.RIM_Y = 560;
        this.BALL_R = 11;
        this.BUCKET_H = 48;
        this.ready = false;
        this.dotSTs = [];
        this.state = "menu";
        this.score = 0;
        this.best = 0;
        this.phase = 0; // swing phase
        this.bucketT = 0; // bucket travel phase
        this.amp = 0; // bucket travel distance
        this.held = true;
        this.fuse = 0;
        this.bx = 0;
        this.by = 0;
        this.vx = 0;
        this.vy = 0;
        this.deadFor = 0;
    }
    onUpdate(deltaTime) {
        if (!this.ready) {
            if (!this.init())
                return;
        }
        // Clamp long frames so the ball cannot skip past the bucket.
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
        if (!this.ball || !this.bucket || !this.scoreText || !this.messageText)
            return false;
        this.ballST = this.ball.getComponent("ScreenTransform");
        this.bucketST = this.bucket.getComponent("ScreenTransform");
        this.scoreComp = this.scoreText.getComponent("Text");
        this.messageComp = this.messageText.getComponent("Text");
        this.dotSTs = [];
        for (let i = 0; i < this.ropeDots.length; i++) {
            this.dotSTs.push(this.ropeDots[i].getComponent("ScreenTransform"));
        }
        APJS.EventManager.getGlobalEmitter().on(APJS.EventType.Touch, this.onTouch, this);
        this.resetRun();
        this.state = "menu";
        this.messageComp.text = "FUMBLE\nTap to drop the ball\nin the bucket";
        this.scoreComp.text = "";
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
            if (this.deadFor > 0.4)
                this.start();
        }
        else if (this.held) {
            this.release();
        }
    }
    start() {
        this.resetRun();
        this.state = "play";
        this.messageComp.text = "";
        this.scoreComp.text = "0";
    }
    resetRun() {
        this.score = 0;
        this.phase = 0;
        this.bucketT = 0;
        this.amp = 0;
        this.held = true;
        this.fuse = this.fuseMax();
    }
    // Difficulty: everything tightens as the score climbs.
    swingSpeed() { return Math.min(4.4, 2.2 + this.score * 0.07); }
    bucketWidth() { return Math.max(46, 92 - this.score * 1.6); }
    bucketSpeed() { return Math.min(2.6, 1.1 + this.score * 0.05); }
    fuseMax() { return Math.max(2.2, 4.5 - this.score * 0.08); }
    bucketX() { return 200 + this.amp * Math.sin(this.bucketT); }
    release() {
        const th = this.SWING * Math.sin(this.phase);
        const thd = this.SWING * Math.cos(this.phase) * this.swingSpeed();
        this.bx = this.PIVOT_X + this.ROPE * Math.sin(th);
        this.by = this.PIVOT_Y + this.ROPE * Math.cos(th);
        this.vx = this.ROPE * thd * Math.cos(th);
        this.vy = -this.ROPE * thd * Math.sin(th);
        this.held = false;
    }
    step(dt) {
        if (this.state === "dead") {
            this.deadFor += dt;
            return;
        }
        this.phase += this.swingSpeed() * dt;
        if (this.state !== "play")
            return;
        this.bucketT += this.bucketSpeed() * dt;
        const targetAmp = Math.min(130, this.score * 16);
        this.amp += (targetAmp - this.amp) * Math.min(1, 2 * dt);
        if (this.held) {
            // Wait too long and the ball drops by itself.
            this.fuse -= dt;
            if (this.fuse <= 0)
                this.release();
            return;
        }
        this.vy += this.GRAVITY * dt;
        this.bx += this.vx * dt;
        this.by += this.vy * dt;
        if (this.bx < this.BALL_R) {
            this.bx = this.BALL_R;
            this.vx = -this.vx * 0.8;
        }
        if (this.bx > this.W - this.BALL_R) {
            this.bx = this.W - this.BALL_R;
            this.vx = -this.vx * 0.8;
        }
        if (this.by >= this.RIM_Y && this.vy > 0) {
            const miss = Math.abs(this.bx - this.bucketX()) - this.bucketWidth() / 2;
            if (miss <= 0) {
                this.score += 1;
                this.scoreComp.text = "" + this.score;
                this.held = true;
                this.fuse = this.fuseMax();
                APJS.HapticsModule.triggerVibration(20, 0.5, 0.5);
            }
            else {
                this.die(Math.max(1, Math.round(miss)));
            }
        }
    }
    die(missPx) {
        this.state = "dead";
        this.deadFor = 0;
        const isBest = this.score > this.best;
        if (isBest)
            this.best = this.score;
        this.messageComp.text =
            "Missed by " + missPx + "px\n" +
                (isBest ? "New best: " + this.best : "Best: " + this.best) +
                "\nTap to retry";
        APJS.HapticsModule.triggerVibration(120, 1, 0.3);
    }
    // Convert game coordinates (x right, y down) to anchored pixels (centre origin, y up).
    place(st, gx, gy) {
        const s = Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
        st.anchoredPosition = new APJS.Vector2f((gx - this.W / 2) * s, (this.H / 2 - gy) * s);
    }
    render() {
        const s = Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
        const th = this.SWING * Math.sin(this.phase);
        const endX = this.PIVOT_X + this.ROPE * Math.sin(th);
        const endY = this.PIVOT_Y + this.ROPE * Math.cos(th);
        // The rope is a row of dots from the pivot to the rope end.
        const n = this.dotSTs.length;
        for (let i = 0; i < n; i++) {
            const f = n > 1 ? i / (n - 1) : 0;
            this.place(this.dotSTs[i], this.PIVOT_X + (endX - this.PIVOT_X) * f * 0.9, this.PIVOT_Y + (endY - this.PIVOT_Y) * f * 0.9);
        }
        const onRope = this.held || this.state === "menu";
        this.place(this.ballST, onRope ? endX : this.bx, onRope ? endY : this.by);
        this.ballST.sizeDelta = new APJS.Vector2f(this.BALL_R * 2 * s, this.BALL_R * 2 * s);
        this.place(this.bucketST, this.bucketX(), this.RIM_Y + this.BUCKET_H / 2);
        this.bucketST.sizeDelta = new APJS.Vector2f(this.bucketWidth() * s, this.BUCKET_H * s);
    }
};
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], FumbleGame.prototype, "ball", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], FumbleGame.prototype, "bucket", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], FumbleGame.prototype, "ropeDots", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], FumbleGame.prototype, "scoreText", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], FumbleGame.prototype, "messageText", void 0);
__decorate([
    serializeProperty()
], FumbleGame.prototype, "layoutWidth", void 0);
__decorate([
    serializeProperty()
], FumbleGame.prototype, "layoutHeight", void 0);
FumbleGame = __decorate([
    component()
], FumbleGame);
exports.FumbleGame = FumbleGame;
