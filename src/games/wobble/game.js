/* WOBBLE: keep a pole upright with one button that flips which way you push. */
(function () {
  var BX = 200, BY = 600, L = 215, LIM = 1.05;

  Salt.run({
    id: 'wobble',
    name: 'Wobble',
    tagline: 'Keep the pole up. Every tap flips which way you push.',
    how: 'You are always pushing left or right. Tap to switch. Watch for wind.',
    bg: '#14101f',
    accent: '#ff9f43',

    reset: function (K) {
      this.th = 0.04; this.om = 0; this.dir = -1; this.time = 0;
      this.gs = 0; this.gt = 0; this.gdir = 1; this.next = K.rnd(3.5, 5); this.streak = 0;
    },
    revive: function (K) {
      this.th = 0; this.om = 0; this.gs = 0; this.next = K.rnd(2.5, 4);
    },
    tap: function (K) {
      this.dir = -this.dir;
      K.beep(this.dir > 0 ? 440 : 330, 0.04, 'triangle', 0.06);
    },
    update: function (dt, K) {
      this.time += dt; this.streak += dt;
      var g = Math.min(8, 1 + this.time * 0.09), push = g * 1.6, wind = 0;

      if (this.gs === 0) {
        this.next -= dt;
        if (this.next <= 0) { this.gs = 1; this.gt = 0.6; this.gdir = Math.random() < 0.5 ? -1 : 1; }
      } else {
        this.gt -= dt;
        if (this.gs === 1 && this.gt <= 0) { this.gs = 2; this.gt = 0.9; K.beep(120, 0.5, 'sawtooth', 0.03, 70); }
        else if (this.gs === 2 && this.gt <= 0) {
          this.gs = 0;
          this.next = K.rnd(Math.max(1.2, 3 - this.time * 0.03), Math.max(2.2, 5 - this.time * 0.04));
        }
      }
      if (this.gs === 2) wind = this.gdir * Math.min(4.5, g * 0.55);

      this.om += (g * Math.sin(this.th) + push * this.dir + wind - 0.5 * this.om) * dt;
      this.th += this.om * dt;

      if (Math.abs(this.th) >= LIM) {
        var side = this.th > 0 ? 'right' : 'left', pushing = this.dir > 0 ? 'right' : 'left';
        K.die(side === pushing ? 'Fell ' + side + ' while pushing ' + side + '.' : 'Fell ' + side + '. Pushed back too late.');
        return;
      }
      if (Math.floor(this.time) > K.score) K.point(1);
    },
    draw: function (ctx) {
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      var i;

      if (this.gs === 2) {
        ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        for (i = 0; i < 9; i++) {
          var x = ((i * 97 + this.streak * 520 * this.gdir) % 460 + 460) % 460 - 30, y = 190 + i * 42;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 38 * this.gdir, y); ctx.stroke();
        }
      } else if (this.gs === 1 && Math.floor(this.gt * 10) % 2 === 0) {
        ctx.fillStyle = this.accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 30px ui-rounded, system-ui, sans-serif';
        ctx.fillText(this.gdir > 0 ? '»»' : '««', this.gdir > 0 ? 40 : 360, 330);
        ctx.font = '700 12px ui-rounded, system-ui, sans-serif';
        ctx.fillText('WIND', this.gdir > 0 ? 40 : 360, 356);
      }

      ctx.strokeStyle = 'rgba(255,77,109,.5)'; ctx.lineWidth = 2; ctx.setLineDash([4, 8]);
      for (i = -1; i <= 1; i += 2) {
        ctx.beginPath(); ctx.moveTo(BX, BY);
        ctx.lineTo(BX + Math.sin(LIM * i) * (L + 30), BY - Math.cos(LIM * i) * (L + 30)); ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, BY + 14, 400, 3);

      var tx = BX + Math.sin(this.th) * L, ty = BY - Math.cos(this.th) * L;
      var danger = Math.abs(this.th) / LIM;
      ctx.strokeStyle = danger > 0.7 ? '#ff4d6d' : '#fff'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(BX, BY); ctx.lineTo(tx, ty); ctx.stroke();

      ctx.save();
      ctx.translate(tx, ty); ctx.rotate(this.th);
      ctx.fillStyle = '#fff'; ctx.fillRect(-13, -38, 26, 34);
      ctx.fillStyle = '#b9b9c9'; ctx.fillRect(-13, -46, 26, 10);
      ctx.fillStyle = '#14101f';
      ctx.fillRect(-6, -43, 3, 3); ctx.fillRect(-1, -43, 3, 3); ctx.fillRect(4, -43, 3, 3);
      ctx.restore();

      ctx.fillStyle = '#2a2340';
      ctx.beginPath(); ctx.arc(BX, BY, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = this.accent;
      ctx.beginPath();
      ctx.moveTo(BX + this.dir * 62, BY + 46);
      ctx.lineTo(BX + this.dir * 30, BY + 30); ctx.lineTo(BX + this.dir * 30, BY + 62);
      ctx.fill();
      ctx.fillRect(BX - (this.dir > 0 ? 10 : -10) - (this.dir > 0 ? 0 : 40), BY + 40, 40, 12);
    }
  });
})();
