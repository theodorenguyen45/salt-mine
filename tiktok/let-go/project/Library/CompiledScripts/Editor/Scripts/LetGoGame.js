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
// LET GO for TikTok Effect House (5.9.0 or later).
// Swing around a planet, let go at the right moment and land in the next dashed ring.
// A red zone rises from below; if it catches you, the run ends.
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
exports.LetGoGame = void 0;
let LetGoGame = class LetGoGame extends APJS.BasicScriptComponent {
    constructor() {
        super(...arguments);
        this.planetRings = []; // 6 Screen Images using ring.png
        this.planetDots = []; // 6 Screen Images using dot.png
        this.aimDots = []; // 2 Screen Images using dot.png
        // Layout size in pixels. One official tutorial script uses 720 x 1280; change here if
        // the game looks off-centre or too small on your project.
        this.layoutWidth = 720;
        this.layoutHeight = 1280;
        // The game runs in its own 400 x 700 coordinate space (x right, y down) and is scaled to fit.
        this.W = 400;
        this.H = 700;
        this.PLAYER_R = 7;
        this.ACCENT = [0.369, 0.949, 0.757]; // #5ef2c1, the next ring
        this.WHITE = [1, 1, 1];
        this.PAST = [0.337, 0.337, 0.478]; // #56567a, planets already used
        this.AHEAD = [0.541, 0.541, 0.722]; // #8a8ab8, planets still to come
        this.RED = [1, 0.235, 0.353]; // #ff3c5a, the red zone
        this.ready = false;
        this.poolSize = 0;
        this.ringSTs = [];
        this.ringImgs = [];
        this.dotSTs = [];
        this.dotImgs = [];
        this.aimSTs = [];
        this.aimImgs = [];
        this.state = "menu";
        this.score = 0;
        this.best = 0;
        this.pl = [];
        this.cur = 0; // planet we are attached to (or last attached to)
        this.from = 0; // planet we jumped from; the ring we want is from + 1
        this.ang = Math.PI; // angle of the ball around its planet
        this.dir = 1; // +1 or -1: which way it is orbiting
        this.fly = false; // true while the ball is in the air
        this.orbitR = 58;
        this.px = 142; // ball position in game pixels
        this.py = 0;
        this.vx = 0;
        this.vy = 0;
        this.cam = -470; // camera height; the planet we are on sits at 470 on screen
        this.voidY = 330; // height of the red zone
        this.miss = 1e9; // closest the ball got to the next ring during a jump
        this.pulse = 0;
        this.deadFor = 0;
    }
    onUpdate(deltaTime) {
        if (!this.ready) {
            if (!this.init())
                return;
        }
        // Clamp long frames so the ball cannot skip past a ring.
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
        if (!this.player || !this.redZone || !this.scoreText || !this.messageText)
            return false;
        if (this.planetRings.length === 0 || this.planetDots.length === 0)
            return false;
        // The planet pool is as big as the smaller of the two lists; extra objects are hidden.
        this.poolSize = Math.min(this.planetRings.length, this.planetDots.length);
        for (let k = 0; k < this.poolSize; k++) {
            this.ringSTs.push(this.planetRings[k].getComponent("ScreenTransform"));
            this.ringImgs.push(this.planetRings[k].getComponent("Image"));
            this.dotSTs.push(this.planetDots[k].getComponent("ScreenTransform"));
            this.dotImgs.push(this.planetDots[k].getComponent("Image"));
        }
        for (let k = 0; k < this.aimDots.length; k++) {
            this.aimSTs.push(this.aimDots[k].getComponent("ScreenTransform"));
            this.aimImgs.push(this.aimDots[k].getComponent("Image"));
        }
        this.playerST = this.player.getComponent("ScreenTransform");
        this.playerImg = this.player.getComponent("Image");
        this.redST = this.redZone.getComponent("ScreenTransform");
        this.redImg = this.redZone.getComponent("Image");
        this.scoreComp = this.scoreText.getComponent("Text");
        this.messageComp = this.messageText.getComponent("Text");
        APJS.EventManager.getGlobalEmitter().on(APJS.EventType.Touch, this.onTouch, this);
        this.resetRun();
        this.state = "menu";
        this.messageComp.text = "LET GO\nTap to release. Land in the next ring.\nTap to start";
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
            // Short lock-out so a frantic tap does not restart the run by accident.
            if (this.deadFor > 0.4)
                this.start();
        }
        else if (this.state === "play") {
            this.tap();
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
        this.pl = [{ x: 200, y: 0, r: 58 }];
        this.grow(8);
        this.cur = 0;
        this.from = 0;
        this.ang = Math.PI;
        this.dir = 1;
        this.fly = false;
        this.orbitR = 58;
        this.px = 142;
        this.py = 0;
        this.vx = 0;
        this.vy = 0;
        this.cam = -470;
        this.voidY = 330;
        this.miss = 1e9;
        this.pulse = 0;
        this.deadFor = 0;
    }
    // Planets are made on demand, so the run never runs out of rings.
    grow(upTo) {
        while (this.pl.length <= upTo) {
            const i = this.pl.length;
            const prev = this.pl[i - 1];
            let x;
            do {
                x = 70 + Math.random() * 260;
            } while (Math.abs(x - prev.x) < 60);
            this.pl.push({ x: x, y: prev.y - Math.min(240, 185 + i * 3), r: Math.max(46, 58 - i * 0.5) });
        }
    }
    // Difficulty: the orbit speed and the rising red both climb with the score.
    speed() { return Math.min(460, 390 + this.score * 3); }
    redSpeed() { return Math.min(95, 24 + this.score * 2.2); }
    tap() {
        if (this.fly)
            return;
        const v = this.speed();
        this.vx = -Math.sin(this.ang) * v * this.dir;
        this.vy = Math.cos(this.ang) * v * this.dir;
        this.fly = true;
        this.from = this.cur;
        this.miss = 1e9;
        APJS.HapticsModule.triggerVibration(10, 0.3, 0.5);
    }
    step(dt) {
        if (this.state === "dead") {
            this.deadFor += dt;
            return;
        }
        if (this.state !== "play")
            return;
        this.pulse += dt;
        const p = this.pl[this.fly ? this.from : this.cur];
        if (!this.fly) {
            // Ease the orbit radius to the planet's size, then go around.
            this.orbitR += (p.r - this.orbitR) * Math.min(1, 8 * dt);
            this.ang += this.dir * this.speed() / this.orbitR * dt;
            this.px = p.x + Math.cos(this.ang) * this.orbitR;
            this.py = p.y + Math.sin(this.ang) * this.orbitR;
        }
        else {
            this.px += this.vx * dt;
            this.py += this.vy * dt;
            // Only check the rings near the one we jumped from.
            const lo = Math.max(0, this.from - 1);
            const hi = Math.min(this.pl.length - 1, this.from + 3);
            for (let j = lo; j <= hi; j++) {
                if (j === this.from)
                    continue;
                const q = this.pl[j];
                const dx = this.px - q.x;
                const dy = this.py - q.y;
                const d = Math.sqrt(dx * dx + dy * dy);
                if (j === this.from + 1)
                    this.miss = Math.min(this.miss, d - q.r);
                if (d <= q.r) {
                    // Caught: start orbiting this planet in the direction we were travelling.
                    this.cur = j;
                    this.fly = false;
                    this.orbitR = Math.max(18, d);
                    this.ang = Math.atan2(dy, dx);
                    this.dir = dx * this.vy - dy * this.vx >= 0 ? 1 : -1;
                    if (j > this.from) {
                        this.score += j - this.from;
                        this.scoreComp.text = "" + this.score;
                        APJS.HapticsModule.triggerVibration(20, 0.5, 0.5);
                    }
                    this.from = j;
                    this.grow(j + 8);
                    break;
                }
            }
            if (this.fly && this.py > this.voidY) {
                this.die("The red got you mid-flight.");
                return;
            }
            if (this.fly && (this.px < -30 || this.px > 430 || this.py < this.cam - 80 || this.py > this.voidY)) {
                this.die(this.miss < 160
                    ? "Missed the ring by " + Math.max(1, Math.round(this.miss)) + "px."
                    : "Not even close. Gone forever.");
                return;
            }
        }
        // The red zone rises, but never more than 330 below the planet you are on.
        this.voidY -= this.redSpeed() * dt;
        this.voidY = Math.min(this.voidY, p.y + 330);
        if (!this.fly && this.voidY <= p.y) {
            this.die("The red got you. You hesitated.");
            return;
        }
        // The camera follows the planet you are on.
        this.cam += (this.pl[this.cur].y - 470 - this.cam) * Math.min(1, 5 * dt);
    }
    die(detail) {
        this.state = "dead";
        this.deadFor = 0;
        const isBest = this.score > this.best;
        if (isBest)
            this.best = this.score;
        this.messageComp.text = detail + "\n" +
            (isBest ? "New best: " + this.best : "Best this session: " + this.best) +
            "\nTap to retry";
        APJS.HapticsModule.triggerVibration(120, 1, 0.3);
    }
    // Colour helper: Image.color takes 0-1 floats, so the palette is kept as those.
    rgb(c) {
        return new APJS.Color(c[0], c[1], c[2], 1);
    }
    // Convert game coordinates (x right, y down) to anchored pixels (centre origin, y up).
    place(st, gx, gy) {
        const s = Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
        st.anchoredPosition = new APJS.Vector2f((gx - this.W / 2) * s, (this.H / 2 - gy) * s);
    }
    render() {
        var _a;
        const s = Math.min(this.layoutWidth / this.W, this.layoutHeight / this.H);
        const cam = this.cam;
        // Only planets on screen (or just off it) get a pool object; the rest are hidden.
        const visible = [];
        const lo = Math.max(0, this.cur - 3);
        const hi = Math.min(this.pl.length - 1, this.cur + 8);
        for (let i = lo; i <= hi && visible.length < this.poolSize; i++) {
            const y = this.pl[i].y - cam;
            if (y < -120 || y > 820)
                continue;
            visible.push(i);
        }
        for (let k = 0; k < this.poolSize; k++) {
            const ringObj = this.planetRings[k];
            const dotObj = this.planetDots[k];
            if (k >= visible.length) {
                ringObj.setEnabledInHierarchy(false);
                dotObj.setEnabledInHierarchy(false);
                continue;
            }
            ringObj.setEnabledInHierarchy(true);
            dotObj.setEnabledInHierarchy(true);
            const i = visible[k];
            const q = this.pl[i];
            const isNext = i === this.from + 1;
            const isCur = i === this.cur && !this.fly;
            const ringSize = 2 * q.r * s;
            this.place(this.ringSTs[k], q.x, q.y - cam);
            this.ringSTs[k].sizeDelta = new APJS.Vector2f(ringSize, ringSize);
            this.ringImgs[k].color = this.rgb(isNext ? this.ACCENT : this.WHITE);
            this.ringImgs[k].opacity = isNext ? 1 : (isCur ? 0.35 : 0.16);
            // The next planet's centre dot pulses, like the web game.
            const dotR = isNext ? 11 + Math.sin(this.pulse * 6) * 1.5 : 10;
            this.place(this.dotSTs[k], q.x, q.y - cam);
            this.dotSTs[k].sizeDelta = new APJS.Vector2f(2 * dotR * s, 2 * dotR * s);
            this.dotImgs[k].color = this.rgb(isNext ? this.ACCENT : (i <= this.from ? this.PAST : this.AHEAD));
            this.dotImgs[k].opacity = 1;
        }
        // Aim dots point along the way the ball would fly if released now. Hidden in the air.
        const tx = -Math.sin(this.ang) * this.dir;
        const ty = Math.cos(this.ang) * this.dir;
        const aimDist = [12, 22];
        for (let k = 0; k < this.aimSTs.length; k++) {
            if (this.fly) {
                this.aimDots[k].setEnabledInHierarchy(false);
                continue;
            }
            this.aimDots[k].setEnabledInHierarchy(true);
            const d = (_a = aimDist[k]) !== null && _a !== void 0 ? _a : aimDist[aimDist.length - 1];
            this.place(this.aimSTs[k], this.px + tx * d, this.py + ty * d);
            this.aimSTs[k].sizeDelta = new APJS.Vector2f(5 * s, 5 * s);
            this.aimImgs[k].color = this.rgb(this.WHITE);
            this.aimImgs[k].opacity = 0.45;
        }
        this.place(this.playerST, this.px, this.py);
        this.playerST.sizeDelta = new APJS.Vector2f(this.PLAYER_R * 2 * s, this.PLAYER_R * 2 * s);
        this.playerImg.color = this.rgb(this.WHITE);
        this.playerImg.opacity = 1;
        // One wide rectangle from the red line down to the bottom of the screen.
        const top = this.voidY - cam - 50;
        if (top >= this.H) {
            this.redZone.setEnabledInHierarchy(false);
        }
        else {
            this.redZone.setEnabledInHierarchy(true);
            const h = this.H - top;
            this.place(this.redST, this.W / 2, top + h / 2);
            this.redST.sizeDelta = new APJS.Vector2f(this.W * s, h * s);
            this.redImg.color = this.rgb(this.RED);
            this.redImg.opacity = 0.9;
        }
    }
};
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], LetGoGame.prototype, "planetRings", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], LetGoGame.prototype, "planetDots", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], LetGoGame.prototype, "aimDots", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], LetGoGame.prototype, "player", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], LetGoGame.prototype, "redZone", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], LetGoGame.prototype, "scoreText", void 0);
__decorate([
    serializeSceneObjectFlag,
    serializeProperty()
], LetGoGame.prototype, "messageText", void 0);
__decorate([
    serializeProperty()
], LetGoGame.prototype, "layoutWidth", void 0);
__decorate([
    serializeProperty()
], LetGoGame.prototype, "layoutHeight", void 0);
LetGoGame = __decorate([
    component()
], LetGoGame);
exports.LetGoGame = LetGoGame;
