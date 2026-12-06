/* UPSIDE FROWN: one tap flips gravity. Spikes on both sides, bars in the middle. */
(function () {
  var FLOOR = 540, CEIL = 160, PX = 90, S = 26;

  function box(o) {
    if (o.type === 'f') return [o.x + 8, FLOOR - o.h + 10, o.w - 16, o.h - 10];
    if (o.type === 'c') return [o.x + 8, CEIL, o.w - 16, o.h - 10];
    return [o.x, o.y, o.w, o.h];
  }

  Salt.run({
    id: 'upside-frown',
    name: 'Upside Frown',
    tagline: 'One tap flips gravity. Everything else is trying to kill you.',
    how: 'Tap to switch between floor and ceiling. Do not get caught halfway.',
    bg: '#10283a',
    accent: '#ffd23f',

    reset: function () {
      this.y = FLOOR - S; this.side = 1; this.vy = 0;
      this.v = 250; this.obs = []; this.dist = 420; this.scroll = 0; this.spin = 0;
    },
    revive: function () {
      this.obs = []; this.dist = this.v * 1.1; this.vy = 0;
      this.y = this.side > 0 ? FLOOR - S : CEIL;
    },
    tap: function (K) {
      this.side = -this.side; this.vy = this.side * 1500;
      K.beep(this.side > 0 ? 300 : 420, 0.06, 'triangle', 0.07);
    },
    spawn: function (K) {
      var r = Math.random(), type;
      if (K.score >= 5 && r < 0.26) type = 'm';
      else type = (Math.random() < 0.65) === (this.side > 0) ? 'f' : 'c';
      var tall = Math.min(150, 70 + K.score * 2);
      if (type === 'm') {
        var h = K.rnd(70, 120);
        this.obs.push({ type: 'm', x: 430, w: 26, h: h, y: K.rnd(CEIL + 90, FLOOR - 90 - h) });
      } else {
        this.obs.push({ type: type, x: 430, w: 36, h: K.rnd(44, tall) });
      }
    },
    update: function (dt, K) {
      this.v = Math.min(640, this.v + 5 * dt);
      this.scroll += this.v * dt;
      this.y += this.vy * dt;
      if (this.y >= FLOOR - S) { this.y = FLOOR - S; this.vy = 0; }
      if (this.y <= CEIL) { this.y = CEIL; this.vy = 0; }

      this.dist -= this.v * dt;
      if (this.dist <= 0) {
        this.spawn(K);
        var minT = Math.max(0.42, 0.78 - K.score * 0.009);
        this.dist = this.v * K.rnd(minT, minT + 0.45);
      }

      for (var i = this.obs.length - 1; i >= 0; i--) {
        var o = this.obs[i];
        o.x -= this.v * dt;
        if (!o.passed && o.x + o.w < PX) { o.passed = true; K.point(1); }
        if (o.x < -60) { this.obs.splice(i, 1); continue; }
        var b = box(o);
        var ovx = Math.min(PX + S, b[0] + b[2]) - Math.max(PX, b[0]);
        var ovy = Math.min(this.y + S, b[1] + b[3]) - Math.max(this.y, b[1]);
        if (ovx > 0 && ovy > 0) {
          var px = Math.max(1, Math.ceil(Math.min(ovx, ovy)));
          K.die(o.type === 'm' ? 'Caught halfway. Clipped the bar by ' + px + 'px.' : 'Clipped a spike by ' + px + 'px.');
          return;
        }
      }
    },
    draw: function (ctx) {
      ctx.fillStyle = '#07121a'; ctx.fillRect(0, 0, 400, 700);

      ctx.fillStyle = 'rgba(255,255,255,.05)';
      var off = this.scroll * 0.35 % 80;
      for (var x = -off; x < 400; x += 80) ctx.fillRect(x, CEIL, 2, FLOOR - CEIL);

      ctx.fillStyle = '#10283a';
      ctx.fillRect(0, 0, 400, CEIL); ctx.fillRect(0, FLOOR, 400, 700 - FLOOR);
      ctx.fillStyle = 'rgba(255,255,255,.14)';
      ctx.fillRect(0, CEIL - 3, 400, 3); ctx.fillRect(0, FLOOR, 400, 3);

      for (var i = 0; i < this.obs.length; i++) {
        var o = this.obs[i];
        if (o.type === 'm') {
          ctx.fillStyle = '#ff5d73';
          ctx.fillRect(o.x, o.y, o.w, o.h);
          ctx.fillStyle = 'rgba(0,0,0,.25)';
          ctx.fillRect(o.x + 5, o.y + 5, o.w - 10, o.h - 10);
        } else {
          ctx.fillStyle = '#e8f1f5';
          ctx.beginPath();
          if (o.type === 'f') {
            ctx.moveTo(o.x, FLOOR); ctx.lineTo(o.x + o.w / 2, FLOOR - o.h); ctx.lineTo(o.x + o.w, FLOOR);
          } else {
            ctx.moveTo(o.x, CEIL); ctx.lineTo(o.x + o.w / 2, CEIL + o.h); ctx.lineTo(o.x + o.w, CEIL);
          }
          ctx.fill();
        }
      }

      ctx.save();
      ctx.translate(PX + S / 2, this.y + S / 2);
      if (this.side < 0) ctx.scale(1, -1);
      ctx.fillStyle = this.accent;
      ctx.fillRect(-S / 2, -S / 2, S, S);
      ctx.fillStyle = '#07121a';
      ctx.fillRect(-7, -6, 4, 5); ctx.fillRect(3, -6, 4, 5);
      ctx.strokeStyle = '#07121a'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 10, 6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.restore();
    }
  });
})();
