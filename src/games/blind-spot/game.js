/* BLIND SPOT: a dot runs behind a curtain. Tap when you think it is under the target line. */
(function () {
  var TY = 360, CT = 300, CB = 420, CR = 360, RAD = 8, PERFECT = 3;

  Salt.run({
    id: 'blind-spot',
    name: 'Blind Spot',
    tagline: 'It goes behind the curtain. You tap where it is, not where it was.',
    how: 'Tap while the dot is hidden, when you think it sits on the target line.',
    bg: '#12100a',
    accent: '#ffb703',

    newRound: function (K) {
      var sc = K.score;
      this.dir = (sc >= 6 && K.rnd(0, 1) < 0.35) ? -1 : 1;
      this.sp = K.rnd(Math.min(240, 120 + sc * 3), Math.min(300, 180 + sc * 3.5));
      this.cL = Math.max(24, 200 - sc * 5);
      this.cR = CR;
      this.T = K.rnd(this.cL + 16, this.cR - 16);
      this.tol = Math.max(12, 30 - sc * 0.9);
      this.x = this.dir > 0 ? 0 : 400;
      this.phase = 'run'; this.rt = 0; this.ra = 0; this.rx = 0; this.note = '';
    },
    reset: function (K) { this.newRound(K); },
    revive: function (K) { this.newRound(K); },
    inCurtain: function (x) { return x >= this.cL && x <= this.cR; },
    tap: function (K) {
      if (this.phase !== 'run') return;
      if (!this.inCurtain(this.x)) {
        K.die('You tapped while it was still in plain sight.');
        return;
      }
      var err = Math.abs(this.x - this.T);
      this.rx = this.x; this.ra = 1; this.rt = 0.6;
      var shown = Math.max(1, Math.round(err));
      if (err <= PERFECT) {
        K.point(2); this.note = 'PERFECT'; K.shake(2);
      } else if (err <= this.tol) {
        K.point(1); this.note = 'Off by ' + shown + 'px'; K.shake(2);
      } else {
        this.rx = this.x; this.ra = 1;
        K.die('Off by ' + shown + 'px. ' + (err > this.tol * 2 ? 'It was not even close.' : 'So close it stings.'));
        return;
      }
      this.phase = 'rev';
    },
    update: function (dt, K) {
      if (this.phase === 'rev') {
        this.rt -= dt;
        if (this.rt <= 0) this.newRound(K);
        return;
      }
      this.x += this.dir * this.sp * dt;
      var out = this.dir > 0 ? this.x > this.cR : this.x < this.cL;
      if (out) K.die('You never tapped. It left.');
    },
    draw: function (ctx, K) {
      var a = this.phase === 'rev' ? Math.max(0, this.rt / 0.6) : this.ra;
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.fillStyle = 'rgba(255,255,255,.14)';
      ctx.fillRect(0, TY - 2, 400, 4);
      ctx.fillStyle = 'rgba(255,255,255,.06)';
      ctx.fillRect(0, TY - 60, 400, 1);

      ctx.fillStyle = '#2a2516';
      ctx.fillRect(this.cL, CT, this.cR - this.cL, CB - CT);
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      for (var f = this.cL + 12; f < this.cR; f += 24) ctx.fillRect(f, CT, 3, CB - CT);
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      ctx.fillRect(this.cL, CT, this.cR - this.cL, 2);

      ctx.strokeStyle = this.accent; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(this.T, CT - 28); ctx.lineTo(this.T, CB + 28); ctx.stroke();

      if (this.phase === 'run' && !this.inCurtain(this.x)) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(this.x, TY, RAD, 0, Math.PI * 2); ctx.fill();
      }

      if (a > 0) {
        ctx.fillStyle = 'rgba(255,183,3,' + (0.25 * a).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(this.rx, TY, RAD + 12 * (1 - a) + 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(this.rx, TY, RAD, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,183,3,' + a.toFixed(3) + ')'; ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(this.rx, TY - RAD - 4); ctx.lineTo(this.T, TY - RAD - 4); ctx.stroke();
        ctx.setLineDash([]);
        if (this.phase === 'rev' && this.note) {
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = this.accent; ctx.globalAlpha = a;
          ctx.font = '900 22px ui-rounded, system-ui, sans-serif';
          ctx.fillText(this.note, 200, 250);
          ctx.globalAlpha = 1;
        }
      }
    }
  });
})();
