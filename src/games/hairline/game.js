/* HAIRLINE: stop the needle inside a gap that keeps shrinking. */
(function () {
  var TAU = Math.PI * 2, CX = 200, CY = 360, R = 132;

  Salt.run({
    id: 'hairline',
    name: 'Hairline',
    tagline: 'Stop the needle inside the gap. The gap keeps shrinking.',
    how: 'Tap when the needle is over the bright arc. Dead centre scores double.',
    bg: '#0d0b14',
    accent: '#ff4d6d',
    scoreY: CY,

    reset: function (K) {
      this.a = -Math.PI / 2; this.dir = 1; this.w = 2.3; this.hw = 0.34;
      this.drift = 0; this.flash = 0; this.perfect = 0; this.ring = 0;
      this.place(K);
    },
    place: function (K) {
      this.t = this.a + this.dir * K.rnd(1.3, 4.4);
      this.entered = false;
    },
    revive: function (K) { this.place(K); },
    diff: function () {
      var d = (this.a - this.t) % TAU;
      if (d > Math.PI) d -= TAU;
      if (d < -Math.PI) d += TAU;
      return d;
    },
    tap: function (K) {
      var d = Math.abs(this.diff());
      if (d > this.hw) {
        K.die('Missed by ' + Math.max(0.1, (d - this.hw) * 180 / Math.PI).toFixed(1) + '°');
        return;
      }
      var perfect = d < this.hw * 0.3;
      K.point(perfect ? 2 : 1);
      if (perfect) { this.perfect = 0.7; K.beep(1320, 0.12, 'triangle', 0.08); }
      this.ring = 1;
      this.dir = -this.dir;
      this.w = Math.min(6.4, this.w + 0.085);
      this.hw = Math.max(0.085, this.hw * 0.972);
      this.drift = K.score >= 10 ? K.rnd(0.25, 0.6) * (Math.random() < 0.5 ? -1 : 1) : 0;
      this.place(K);
    },
    update: function (dt, K) {
      this.a += this.dir * this.w * dt;
      this.t += this.drift * dt;
      this.perfect = Math.max(0, this.perfect - dt);
      this.ring = Math.max(0, this.ring - dt * 3);
      var inside = Math.abs(this.diff()) <= this.hw;
      if (inside) this.entered = true;
      else if (this.entered) K.die('Too slow. It was right there.');
    },
    draw: function (ctx) {
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.lineCap = 'round';

      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 22;
      ctx.beginPath(); ctx.arc(CX, CY, R, 0, TAU); ctx.stroke();

      ctx.strokeStyle = this.accent; ctx.lineWidth = 22; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(CX, CY, R, this.t - this.hw, this.t + this.hw); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 22;
      ctx.beginPath(); ctx.arc(CX, CY, R, this.t - this.hw * 0.3, this.t + this.hw * 0.3); ctx.stroke();

      if (this.ring > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (this.ring * 0.5) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(CX, CY, R + 24 + (1 - this.ring) * 30, 0, TAU); ctx.stroke();
      }

      var c = Math.cos(this.a), s = Math.sin(this.a);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(CX + c * (R - 24), CY + s * (R - 24));
      ctx.lineTo(CX + c * (R + 24), CY + s * (R + 24)); ctx.stroke();

      if (this.perfect > 0) {
        ctx.globalAlpha = Math.min(1, this.perfect * 2);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
        ctx.font = '800 20px system-ui, sans-serif';
        ctx.fillText('DEAD CENTRE +2', CX, CY - R - 52 - (0.7 - this.perfect) * 20);
        ctx.globalAlpha = 1;
      }
    }
  });
})();
