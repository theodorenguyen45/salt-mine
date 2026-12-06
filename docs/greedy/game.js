/* GREEDY: pump a balloon, then bank it before it pops. Where it pops is hidden inside a haze band. */
(function () {
  var TAU = Math.PI * 2, CX = 200, CY = 380, BANK = 0.9, GX = 352, GT = 150, GB = 620, GMAX = 26;

  function yOf(p) { return GB - Math.min(p, GMAX) * (GB - GT) / GMAX; }

  /* lo: lowest possible pop capacity. hi: highest. mn: minimum bankable pumps (below lo early on, inside the band later). */
  function band(s) {
    var lo = Math.max(5, Math.round(9 - s * 0.2));
    var hi = lo + Math.min(14, Math.round(4 + s * 0.5));
    var mn = Math.max(3, Math.min(lo - 1, 3 + Math.floor(s * 0.1)));
    /* Past 25 the minimum climbs into the danger band, so no balloon is ever a sure thing. */
    if (s >= 25) mn = lo + Math.min(3, Math.floor((s - 25) / 20));
    return { lo: lo, hi: hi, mn: mn };
  }

  Salt.run({
    id: 'greedy',
    name: 'Greedy',
    tagline: 'Pump the balloon. Bank it before it pops. Greed has a price.',
    how: 'Tap to pump. Stop tapping and the balloon banks when the ring runs out. The pop point hides in the haze.',
    bg: '#140a10',
    accent: '#ff5d8f',

    radius: function () { return 24 + this.p * 4.8 + this.pop * 6; },

    newBalloon: function (K) {
      var b = band(K.score);
      this.lo = b.lo; this.hi = b.hi; this.mn = b.mn;
      this.cap = b.lo + Math.floor(Math.random() * (b.hi - b.lo + 1));
      this.p = 0; this.bankT = 2.5; this.pop = 0;
    },
    burst: function (n, col) {
      var r = this.radius(), i, a, v;
      for (i = 0; i < n; i++) {
        a = Math.random() * TAU; v = 60 + Math.random() * 120;
        this.parts.push({ x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.5, c: col });
      }
    },

    reset: function (K) {
      this.t = 0; this.parts = []; this.gone = null;
      this.newBalloon(K);
    },
    revive: function (K) {
      this.gone = null; this.parts = [];
      this.newBalloon(K); this.bankT = 1.6;
    },
    tap: function (K) {
      if (this.gone) return;
      var n = this.p + 1;
      if (n > this.cap) {
        this.gone = 'pop';
        K.die('Pump ' + n + ' popped it. It would have held ' + this.cap + '.');
        return;
      }
      this.p = n; this.bankT = BANK; this.pop = 1;
      if (n > this.lo) K.shake(2);
      K.beep(260 + n * 22, 0.05, 'triangle', 0.05);
      this.burst(6, this.accent);
    },
    update: function (dt, K) {
      var i, q;
      this.t += dt;
      this.pop = Math.max(0, this.pop - dt * 8);
      for (i = this.parts.length - 1; i >= 0; i--) {
        q = this.parts[i];
        q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.9; q.vy *= 0.9; q.l -= dt;
        if (q.l <= 0) this.parts.splice(i, 1);
      }
      this.bankT -= dt;
      if (this.bankT > 0) return;
      if (this.p < this.mn) {
        this.gone = 'sad';
        K.die('Banked a sad little ' + this.p + '-pump balloon. Minimum was ' + this.mn + '.');
        return;
      }
      K.point(this.p);
      K.beep(660, 0.12, 'sine', 0.06, 990);
      this.burst(18, '#fff');
      this.newBalloon(K);
    },
    draw: function (ctx) {
      var i, r = this.radius(), y, f, q, sh = 0.5 + 0.5 * Math.sin(this.t * 5);
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);

      /* gauge: haze band for the hidden pop point, min line, and pumps so far */
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2;
      ctx.strokeRect(GX, GT, 16, GB - GT);
      var yt = yOf(this.hi), yb = yOf(this.lo);
      ctx.fillStyle = 'rgba(255,93,143,' + (0.16 + 0.06 * sh).toFixed(3) + ')';
      ctx.fillRect(GX - 6, yt, 28, yb - yt);
      ctx.fillStyle = 'rgba(255,93,143,.14)';
      for (i = yt; i < yb; i += 6) ctx.fillRect(GX - 6, i, 28, 2);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillRect(GX, yOf(this.p), 16, GB - yOf(this.p));
      y = yOf(this.mn);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(GX - 10, y); ctx.lineTo(GX + 26, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = '700 12px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText('min ' + this.mn, GX - 14, y);

      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (this.gone === 'pop') {
        ctx.fillStyle = this.accent;
        for (i = 0; i < 10; i++) {
          f = i * TAU / 10 + 0.3;
          ctx.beginPath(); ctx.arc(CX + Math.cos(f) * (r + 30), CY + Math.sin(f) * (r + 30), 6, 0, TAU); ctx.fill();
        }
      } else {
        ctx.fillStyle = this.accent;
        ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.22)';
        ctx.beginPath(); ctx.arc(CX - r * 0.35, CY - r * 0.35, r * 0.18, 0, TAU); ctx.fill();
        ctx.fillStyle = this.accent;
        ctx.beginPath(); ctx.moveTo(CX, CY + r); ctx.lineTo(CX - 6, CY + r + 10); ctx.lineTo(CX + 6, CY + r + 10); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(CX, CY + r + 10);
        ctx.quadraticCurveTo(CX + 20, CY + r + 50, CX - 8, CY + r + 90); ctx.stroke();
        ctx.fillStyle = '#140a10'; ctx.font = '900 40px ui-rounded, system-ui, sans-serif';
        ctx.fillText(this.p, CX, CY + 2);
        f = Math.min(1, Math.max(0, this.bankT / BANK));
        ctx.strokeStyle = this.p < this.mn ? '#ff4d6d' : 'rgba(255,255,255,.85)';
        ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(CX, CY, r + 16, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
      }

      for (i = 0; i < this.parts.length; i++) {
        q = this.parts[i];
        ctx.globalAlpha = Math.max(0, q.l * 2);
        ctx.fillStyle = q.c;
        ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!this.gone) {
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.font = '700 14px ui-rounded, system-ui, sans-serif';
        ctx.fillText(this.p === 0 ? 'tap to pump' : 'stop to bank', CX, 660);
      }
    }
  });
})();
