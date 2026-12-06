/* TRIP: a square runs along a floor. Hop the blocks. Do not hop into the bars. From score 12, tap again in the air to slam. */
(function () {
  var FLOOR = 500, CS = 28, CX0 = 96, CX1 = 124, BAR_B = 438, GR = 2400, JV = 900, SLAM = 1500;
  var CLEAR = FLOOR - CS - BAR_B, TAU = Math.PI * 2;

  function spd(K) { return Math.min(330, 230 + K.score * 5); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  Salt.run({
    id: 'trip',
    name: 'Trip',
    tagline: 'Hop the blocks. Leave the bars alone, or else.',
    how: 'Tap to jump blocks. Never jump into a bar. From score 12, tap again in the air to slam down.',
    bg: '#140c05',
    accent: '#ff7b00',
    P: { GR: GR, JV: JV, SLAM: SLAM, CLEAR: CLEAR, FLOOR: FLOOR, CX0: CX0, CX1: CX1 },
    spd: spd,

    reset: function (K) {
      this.d = 0; this.rise = 0; this.vu = 0; this.air = false; this.slammed = false;
      this.sx = 1; this.sy = 1; this.dust = []; this.obs = []; this.nextX = 470;
      this.fill(K);
    },
    revive: function (K) {
      // Clear everything near the runner, then leave a clear stretch ahead.
      this.rise = 0; this.vu = 0; this.air = false; this.slammed = false;
      this.obs = this.obs.filter(function (o) { return o.x - this.d > 300; }, this);
      this.nextX = Math.max(this.nextX, this.d + 470);
      this.fill(K);
    },
    tap: function (K) {
      if (!this.air) {
        this.air = true; this.vu = JV; this.sx = 0.75; this.sy = 1.3;
        K.beep(330, 0.09, 'triangle', 0.07, 520);
      } else if (K.score >= 12 && !this.slammed) {
        this.slammed = true; this.vu = -SLAM;
        K.beep(200, 0.12, 'sawtooth', 0.05, 90);
      }
    },
    land: function (K) {
      this.air = false; this.rise = 0; this.vu = 0; this.slammed = false; this.sx = 1.35; this.sy = 0.7;
      for (var i = 0; i < 6; i++) {
        this.dust.push({ x: 110 + rnd(-12, 12), y: FLOOR, vx: rnd(-90, 90), vy: -rnd(30, 120), life: 0.45 });
      }
      K.beep(120, 0.05, 'square', 0.05);
    },
    fill: function (K) { while (this.nextX - this.d < 600) this.spawn(K); },
    spawn: function (K) {
      var s = K.score, v = spd(K), x = this.nextX, o, gap = 0.55 * v + 40 + rnd(0, 110);
      var kind = s >= 5 && Math.random() < 0.3 ? 'bar' : 'block';
      if (s >= 12 && Math.random() < 0.3) {
        o = { x: x, w: Math.round(rnd(28, 40)), h: Math.round(rnd(26, 44)), k: 'block' };
        this.obs.push(o);
        var b = { x: x + o.w + rnd(40, 70), w: Math.round(rnd(60, 90)), k: 'bar' };
        this.obs.push(b);
        this.nextX = b.x + b.w + gap;
      } else if (kind === 'bar') {
        o = { x: x, w: Math.round(rnd(60, 96)), k: 'bar' };
        this.obs.push(o); this.nextX = x + o.w + gap;
      } else {
        o = { x: x, w: Math.round(rnd(26, 40)), h: Math.round(rnd(26, 44)), k: 'block' };
        this.obs.push(o); this.nextX = x + o.w + gap;
      }
    },
    update: function (dt, K) {
      var i, o, sx, d;
      this.d += spd(K) * dt;
      this.sx += (1 - this.sx) * Math.min(1, 10 * dt);
      this.sy += (1 - this.sy) * Math.min(1, 10 * dt);
      if (this.air) {
        this.vu -= GR * dt; this.rise += this.vu * dt;
        if (this.rise <= 0) this.land(K);
      }
      for (i = this.dust.length - 1; i >= 0; i--) {
        d = this.dust[i]; d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 300 * dt;
        if (d.life <= 0) this.dust.splice(i, 1);
      }
      this.fill(K);
      for (i = 0; i < this.obs.length; i++) {
        o = this.obs[i]; sx = o.x - this.d;
        if (sx < CX1 && sx + o.w > CX0) {
          if (o.k === 'block') {
            if (this.rise < o.h) {
              if (this.slammed) return K.die('Slammed down onto the corner of a block ' + o.h + 'px tall.');
              return K.die('Tripped on a block ' + o.h + 'px tall. Short by ' + Math.ceil(o.h - this.rise) + 'px.');
            }
            if (this.rise - o.h < 3 && !o.near) { o.near = true; K.shake(4); }
          } else if (this.rise > CLEAR) {
            return K.die('Jumped face first into a bar. Overshot by ' + Math.ceil(this.rise - CLEAR) + 'px.');
          }
        }
        if (!o.done && sx + o.w < CX0) { o.done = true; K.point(1); }
      }
      var self = this;
      this.obs = this.obs.filter(function (o) { return o.x - self.d > -60; });
    },
    draw: function (ctx, K) {
      var i, o, sx, cw, ch, bottom;
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.fillStyle = 'rgba(255,123,0,.06)';
      for (i = 0; i < 6; i++) {
        var hx = (((i * 113 - this.d * 0.25) % 452) + 452) % 452 - 26;
        ctx.fillRect(hx, FLOOR - 100 - (i % 2) * 26, 70, 200);
      }
      ctx.fillStyle = '#2b1706'; ctx.fillRect(0, FLOOR, 400, 200);
      ctx.fillStyle = this.accent; ctx.fillRect(0, FLOOR, 400, 3);
      ctx.fillStyle = 'rgba(255,123,0,.25)';
      for (i = 0; i < 9; i++) {
        var tx = (((i * 60 - this.d) % 540) + 540) % 540 - 20;
        ctx.fillRect(tx, FLOOR + 22, 26, 3);
      }
      for (i = 0; i < this.obs.length; i++) {
        o = this.obs[i]; sx = o.x - this.d;
        if (sx > 400 || sx + o.w < -10) continue;
        if (o.k === 'block') {
          ctx.fillStyle = this.accent; ctx.fillRect(sx, FLOOR - o.h, o.w, o.h);
          ctx.fillStyle = '#ffb347'; ctx.fillRect(sx, FLOOR - o.h, o.w, 5);
        } else {
          ctx.strokeStyle = 'rgba(255,220,170,.35)'; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx + 4, 0); ctx.lineTo(sx + 4, BAR_B - 22);
          ctx.moveTo(sx + o.w - 4, 0); ctx.lineTo(sx + o.w - 4, BAR_B - 22);
          ctx.stroke();
          ctx.fillStyle = '#ffd6a0'; ctx.fillRect(sx, BAR_B - 22, o.w, 22);
          ctx.fillStyle = '#7a3e00';
          for (var k = 0; k < o.w; k += 16) ctx.fillRect(sx + k, BAR_B - 22, 6, 22);
        }
      }
      ctx.fillStyle = 'rgba(255,220,170,.5)';
      for (i = 0; i < this.dust.length; i++) {
        var p = this.dust[i];
        ctx.globalAlpha = Math.max(0, p.life / 0.45);
        ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      cw = CS * this.sx; ch = CS * this.sy; bottom = FLOOR - this.rise;
      ctx.fillStyle = '#fff1dc'; ctx.fillRect(110 - cw / 2, bottom - ch, cw, ch);
      ctx.fillStyle = this.bg; ctx.fillRect(110 + cw * 0.12, bottom - ch * 0.7, 5, 6);
    }
  });
})();
