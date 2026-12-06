/* FIFTY FIFTY: a lumpy blob and a line that sweeps. Cut it where the halves come out even. */
(function () {
  var TAU = Math.PI * 2, CX = 200, CY = 340, BASE = 118;

  function area(p) {
    var a = 0, n = p.length;
    for (var i = 0; i < n; i++) {
      var q = p[i], r = p[(i + 1) % n];
      a += q.x * r.y - r.x * q.y;
    }
    return Math.abs(a) / 2;
  }

  /* the part of polygon p left of (or right of) the vertical line x = c */
  function part(p, c, left) {
    var out = [], n = p.length;
    for (var i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n];
      var ia = left ? a.x <= c : a.x >= c, ib = left ? b.x <= c : b.x >= c;
      if (ia) out.push(a);
      if (ia !== ib) {
        var t = (c - a.x) / (b.x - a.x);
        out.push({ x: c, y: a.y + (b.y - a.y) * t });
      }
    }
    return out;
  }

  function trace(ctx, p, dx) {
    ctx.beginPath();
    for (var i = 0; i < p.length; i++) {
      if (i) ctx.lineTo(p[i].x + dx, p[i].y); else ctx.moveTo(p[i].x + dx, p[i].y);
    }
    ctx.closePath();
  }

  Salt.run({
    id: 'fifty-fifty',
    name: 'Fifty Fifty',
    tagline: 'Cut the blob down the middle. Not roughly. Down the middle.',
    how: 'A line sweeps back and forth. Tap to cut where the two halves are nearly equal.',
    bg: '#141108',
    accent: '#ffd166',

    spd: function (K) { return Math.min(135, 78 + K.score * 5); },
    tol: function (K) { return Math.max(4, 10 - K.score * 0.4); },
    lineX: function () {
      var u = (this.trav / this.W) % 2;
      return this.xl + this.W * (u < 1 ? u : 2 - u);
    },
    dir: function () { return (this.trav / this.W) % 2 < 1 ? 1 : -1; },
    leftPct: function (x) { return 100 * area(part(this.poly, x, true)) / this.A; },

    world: function () {
      var out = [];
      for (var i = 0; i < this.pts.length; i++) {
        var p = this.pts[i], a = p.th + this.rot;
        out.push({ x: CX + p.r * Math.cos(a), y: CY + p.r * Math.sin(a) });
      }
      this.poly = out;
    },

    fresh: function (K) {
      var n = Math.floor(K.rnd(8, 15)), lop = Math.min(0.4, K.score * 0.03), phi = K.rnd(0, TAU);
      var pts = [], rmax = 0;
      for (var i = 0; i < n; i++) {
        var th = (i + K.rnd(-0.3, 0.3)) * TAU / n;
        var r = BASE * K.rnd(0.6, 1) * (1 + lop * Math.cos(th - phi));
        pts.push({ th: th, r: r });
        rmax = Math.max(rmax, r);
      }
      this.pts = pts; this.rot = K.rnd(0, TAU);
      this.om = (K.rnd(-1, 1) < 0 ? -1 : 1) * K.rnd(0.16, 0.28);
      this.xl = CX - rmax - 6; this.xr = CX + rmax + 6; this.W = this.xr - this.xl;
      this.shapeId = (this.shapeId || 0) + 1;
      this.trav = 0; this.phase = 'sweep'; this.cut = null; this.sep = 0; this.cutT = 0; this.split = '';
      this.world();
      this.A = area(this.poly);
    },

    reset: function (K) { this.label = null; this.fresh(K); },
    revive: function (K) { this.label = null; this.fresh(K); },

    setCut: function (x, txt) {
      this.cut = { l: part(this.poly, x, true), r: part(this.poly, x, false) };
      this.split = txt; this.sep = 0;
    },

    tap: function (K) {
      if (this.phase !== 'sweep') return;
      var x = this.lineX(), pl = this.leftPct(x), dev = Math.max(pl, 100 - pl) - 50;
      var lp = Math.round(pl), rp = 100 - lp, tol = this.tol(K);
      this.setCut(x, lp + ' / ' + rp);
      if (dev > tol) {
        K.shake(10);
        K.die('Cut it ' + lp + ' / ' + rp + '. Call that half?');
      }
      var even = dev <= 1;
      K.point(even ? 2 : 1);
      if (dev > tol - 1) K.shake(3);
      this.label = { txt: even ? 'DEAD EVEN +2' : '+1', t: 0.9 };
      K.beep(even ? 1046 : 740, 0.12, 'triangle', 0.08);
      this.phase = 'cut'; this.cutT = 0.8;
    },

    update: function (dt, K) {
      if (this.label) { this.label.t -= dt; if (this.label.t <= 0) this.label = null; }
      if (this.phase === 'cut') {
        this.sep = Math.min(1, this.sep + dt * 3);
        this.cutT -= dt;
        if (this.cutT <= 0) this.fresh(K);
        return;
      }
      if (K.score >= 8) this.rot += this.om * dt;
      this.world();
      this.trav += this.spd(K) * dt;
      if (this.trav >= 2 * this.W) K.die('You just watched it go by. Twice.');
    },

    draw: function (ctx, K) {
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (this.phase === 'sweep') {
        trace(ctx, this.poly, 0);
        ctx.fillStyle = '#3a2f12'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,209,102,.45)'; ctx.lineWidth = 3; ctx.stroke();

        var x = this.lineX(), d = this.dir(), k;
        for (k = 4; k >= 1; k--) {
          ctx.strokeStyle = 'rgba(255,209,102,' + (0.08 * (5 - k)) + ')';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(x - d * k * 7, 160); ctx.lineTo(x - d * k * 7, 520); ctx.stroke();
        }
        ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x, 160); ctx.lineTo(x, 520); ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,.5)';
        ctx.font = '700 16px ui-rounded, system-ui, sans-serif';
        ctx.fillText('even within ' + Math.round(this.tol(K)) + ' points either way', 200, 600);
      } else {
        var dx = this.sep * 16;
        trace(ctx, this.cut.l, -dx); ctx.fillStyle = this.accent; ctx.fill();
        trace(ctx, this.cut.r, dx); ctx.fillStyle = '#efe6cc'; ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '900 56px ui-rounded, system-ui, sans-serif';
        ctx.fillText(this.split, 200, 600);
      }
      if (this.label) {
        ctx.fillStyle = this.accent;
        ctx.font = '800 24px ui-rounded, system-ui, sans-serif';
        ctx.fillText(this.label.txt, 200, 650);
      }
    }
  });
})();
