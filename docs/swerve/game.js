/* SWERVE: the dot never stops drifting. Tap to turn it around and thread each wall's gap. */
(function () {
  var R = 9, Y = 520, WT = 16, D = 230, EDGE = 4, TRAIL = 26;

  function drift(K) { return Math.min(300, 130 + K.score * 6); }
  function scroll(K) { return Math.min(380, 200 + K.score * 6); }
  function gapW(K) { return Math.max(80, 150 - K.score * 2.5); }

  Salt.run({
    id: 'swerve',
    name: 'Swerve',
    tagline: 'You never stop drifting. Turn in time or hit the wall.',
    how: 'Tap to flip your drift direction. Pass through the gap in each wall.',
    bg: '#0e0a1a',
    accent: '#c77dff',

    reset: function () {
      this.x = 200; this.dir = 1; this.walls = []; this.since = D; this.lastC = 200;
      this.trail = []; this.flip = 0; this.pop = 0;
    },
    revive: function () {
      this.x = 200; this.walls = []; this.since = D; this.lastC = 200; this.trail = []; this.flip = 1;
    },
    tap: function (K) {
      this.dir = -this.dir; this.flip = 1;
      K.beep(660, 0.04, 'sine', 0.05);
    },
    spawn: function (K, over) {
      var gw = gapW(K), half = gw / 2, lo = EDGE + half, hi = 400 - EDGE - half;
      var reach = 0.8 * drift(K) * (D - 2 * R - WT) / scroll(K);
      var a = Math.max(lo, this.lastC - reach), b = Math.min(hi, this.lastC + reach);
      var c = K.rnd(a, b);
      this.lastC = c;
      this.walls.push({ y: -WT - over, gl: c - half, gr: c + half, done: false });
    },
    update: function (dt, K) {
      var v = drift(K), s = scroll(K) * dt;
      this.x += this.dir * v * dt;
      this.flip = Math.max(0, this.flip - dt * 5);
      this.pop = Math.max(0, this.pop - dt * 4);

      this.trail.push(this.x);
      if (this.trail.length > TRAIL) this.trail.shift();

      var i, w;
      for (i = 0; i < this.walls.length; i++) this.walls[i].y += s;
      this.since += s;
      if (this.since >= D) { this.since -= D; this.spawn(K, this.since); }

      if (this.x - R < 0) K.die('Hugged the left edge.');
      else if (this.x + R > 400) K.die('Hugged the right edge.');

      for (i = 0; i < this.walls.length; i++) {
        w = this.walls[i];
        if (w.y < Y + R && w.y + WT > Y - R) {
          var left = w.gl - (this.x - R), right = (this.x + R) - w.gr;
          if (left > 0) K.die('Clipped the wall by ' + Math.max(1, Math.ceil(left)) + 'px.');
          if (right > 0) K.die('Clipped the wall by ' + Math.max(1, Math.ceil(right)) + 'px.');
        }
        if (!w.done && w.y >= Y + R) { w.done = true; K.point(1); this.pop = 1; }
      }
      while (this.walls.length && this.walls[0].y > 740) this.walls.shift();
    },
    draw: function (ctx, K) {
      var i, w, t, a;
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.fillStyle = 'rgba(199,125,255,.07)';
      ctx.fillRect(0, 0, 4, 700); ctx.fillRect(396, 0, 4, 700);

      for (i = 0; i < this.walls.length; i++) {
        w = this.walls[i];
        a = Math.min(1, Math.max(0.12, (w.y + WT) / 200));
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(255,255,255,.13)';
        ctx.fillRect(0, w.y, w.gl, WT);
        ctx.fillRect(w.gr, w.y, 400 - w.gr, WT);
        ctx.fillStyle = this.accent;
        ctx.fillRect(w.gl - 3, w.y, 3, WT);
        ctx.fillRect(w.gr, w.y, 3, WT);
      }
      ctx.globalAlpha = 1;

      for (i = 0; i < this.trail.length; i++) {
        t = (i + 1) / this.trail.length;
        ctx.fillStyle = 'rgba(199,125,255,' + (t * 0.45).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(this.trail[i], Y, R * (0.25 + 0.75 * t), 0, Math.PI * 2); ctx.fill();
      }

      ctx.save();
      ctx.shadowColor = this.accent; ctx.shadowBlur = 18 + this.flip * 14;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(this.x, Y, R + this.pop * 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  });
})();
