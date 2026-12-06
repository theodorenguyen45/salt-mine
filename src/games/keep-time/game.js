/* KEEP TIME: four clicks, then silence. The beat keeps going in your head. Tap on it. */
(function () {
  var TAU = Math.PI * 2, PX = 200, PY = 180, PL = 260, AMP = 0.5;

  Salt.run({
    id: 'keep-time',
    name: 'Keep Time',
    tagline: 'Four clicks, then silence. The beat is still going. Keep it.',
    how: 'Tap on every beat once the clicks stop. Early, late or missing, and you are out.',
    bg: '#07140f',
    accent: '#06d6a0',

    pick: function (K, last) {
      var b;
      do { b = K.rnd(70, 150); } while (Math.abs(b - last) < 15);
      return b;
    },

    /* a round: c clicks from time s, then 8 scored beats on the same grid */
    setRound: function (K, s) {
      this.c = this.round < 2 ? 4 : 3;
      this.P = 60 / this.bpm;
      this.tol = Math.max(0.07, 0.13 - 0.0075 * this.round);
      this.s = s; this.next = 0; this.nb = 0;
    },

    reset: function (K) {
      this.t = 0; this.round = 0; this.bpm = this.pick(K, 0);
      this.flash = 0; this.fb = null;
      this.setRound(K, 0.8);
    },
    revive: function (K) {
      this.s = this.t + 1.5 * this.P; this.next = 0; this.nb = 0;
      this.flash = 0; this.fb = null;
    },

    newRound: function (K) {
      var oldP = this.P, last = this.s + (this.c + 7) * oldP;
      this.round++;
      this.bpm = this.pick(K, this.bpm);
      this.setRound(K, last + 2 * oldP);
    },

    tap: function (K) {
      var r = (this.t - this.s) / this.P;
      if (r < this.c - 0.5) return;                 /* count-in: ignored */
      var k = Math.min(this.c + 7, Math.round(r));  /* nearest scored beat */
      var e = this.t - (this.s + k * this.P), ms = Math.round(e * 1000), j = k - this.c;
      if (Math.abs(e) > this.tol) {
        K.shake(8);
        K.die(ms < 0 ? 'Rushed it by ' + (-ms) + ' ms.' : 'Dragged by ' + ms + ' ms.');
      }
      if (j < this.next) K.die('Two taps for one beat. One is enough.');
      if (j > this.next) K.die('Skipped a beat. The beat noticed.');
      this.next++;
      K.point(1);
      K.beep(330, 0.04, 'triangle', 0.05);
      this.fb = { txt: (ms >= 0 ? '+' : '') + ms + ' ms', t: 0.8 };
      if (this.next === 8) this.newRound(K);
    },

    update: function (dt, K) {
      this.t += dt;
      this.flash = Math.max(0, this.flash - dt * 5);
      if (this.fb) { this.fb.t -= dt; if (this.fb.t <= 0) this.fb = null; }
      while (this.nb < this.c && this.t >= this.s + this.nb * this.P) {
        K.beep(this.nb === 0 ? 990 : 660, 0.07, 'square', 0.07);
        this.flash = 1; this.nb++;
      }
      if (this.t > this.s + (this.c + this.next) * this.P + this.tol) {
        K.die('Skipped a beat. The beat noticed.');
      }
    },

    draw: function (ctx, K) {
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      if (this.flash > 0) {
        ctx.fillStyle = 'rgba(6,214,160,' + (0.1 * this.flash) + ')';
        ctx.fillRect(0, 0, 400, 700);
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

      /* pendulum: one swing per beat, visible for the clicks, then fades over two beats */
      var since = this.t - this.s, a = 1;
      if (this.t < this.s) a = 0;
      else {
        var after = this.t - (this.s + this.c * this.P);
        a = after <= 0 ? 1 : Math.max(0, 1 - after / (2 * this.P));
      }
      if (a > 0) {
        var ang = AMP * Math.cos(Math.PI * since / this.P);
        var bx = PX + PL * Math.sin(ang), by = PY + PL * Math.cos(ang);
        ctx.globalAlpha = a;
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(PX, PY); ctx.lineTo(bx, by); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.4)';
        ctx.beginPath(); ctx.arc(PX, PY, 6, 0, TAU); ctx.fill();
        ctx.fillStyle = this.accent;
        ctx.beginPath(); ctx.arc(bx, by, 22 + 6 * this.flash, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }

      /* scored beats in this round */
      for (var i = 0; i < 8; i++) {
        ctx.beginPath(); ctx.arc(200 + (i - 3.5) * 32, 520, 9, 0, TAU);
        if (i < this.next) { ctx.fillStyle = this.accent; ctx.fill(); }
        else { ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 2; ctx.stroke(); }
      }

      if (this.fb) {
        ctx.fillStyle = this.accent;
        ctx.font = '800 34px ui-rounded, system-ui, sans-serif';
        ctx.fillText(this.fb.txt, 200, 460 - (0.8 - this.fb.t) * 50);
      }

      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.font = '700 16px ui-rounded, system-ui, sans-serif';
      ctx.fillText('round ' + (this.round + 1) + '   ' + Math.round(this.bpm) + ' bpm', 200, 580);
      ctx.fillText('window ' + Math.round(this.tol * 1000) + ' ms', 200, 606);
    }
  });
})();
