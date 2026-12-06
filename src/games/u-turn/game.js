/* U-TURN: a dot laps a ring. Tap to reverse. Grab the pips, read the shards before they bite. */
(function () {
  var TAU = Math.PI * 2, CX = 200, CY = 380, R = 120, PR = 0.08, HW = 0.17;
  var TEL = 0.6, LIVE = 2.4, FADE = 0.35;

  function ang(x) { x = x % TAU; return x < 0 ? x + TAU : x; }
  function adist(a, b) { var d = ang(a - b); return Math.min(d, TAU - d); }
  function spd(K) { return Math.min(2.9, 1.8 + K.score * 0.04); }
  function pipTime(K) { return Math.max(3.4, 4.4 - K.score * 0.05); }
  function clear(c, w, haz) {
    for (var i = 0; i < haz.length; i++) if (adist(c, haz[i].c) < w) return false;
    return true;
  }
  /* can the dot run from angle a to angle p in direction dir without touching a shard? */
  function routeFree(a, p, dir, haz) {
    var L = dir > 0 ? ang(p - a) : ang(a - p);
    for (var i = 0; i < haz.length; i++) {
      var u = dir > 0 ? ang(haz[i].c - a) : ang(a - haz[i].c);
      if (u <= L + HW || u >= TAU - HW) return false;
    }
    return true;
  }
  /* the shorter way round to p (at most half a lap) must stay clear of shards */
  function shortFree(a, p, haz) { return routeFree(a, p, ang(p - a) <= Math.PI ? 1 : -1, haz); }
  function px(a) { return CX + R * Math.cos(a); }
  function py(a) { return CY + R * Math.sin(a); }

  Salt.run({
    id: 'u-turn',
    name: 'U-Turn',
    tagline: 'Tap to reverse. Grab the pips. Read the shards before they bite.',
    how: 'Tap to flip direction. Each pip has a ring that drains. Red shards flash, then go live.',
    bg: '#07121a',
    accent: '#4cc9f0',

    spawnPip: function (K) {
      /* try every candidate angle, relaxing the rules only when nothing satisfies them all */
      var rules = [
        function (c) { return adist(c, this.a) >= Math.PI / 2 && clear(c, HW + PR + 0.3, this.haz) && shortFree(this.a, c, this.haz); },
        function (c) { return clear(c, HW + PR + 0.3, this.haz) && shortFree(this.a, c, this.haz); },
        function (c) { return clear(c, HW + PR + 0.3, this.haz); }
      ], ok = [], r, i, c;
      for (r = 0; r < rules.length && !ok.length; r++) {
        for (i = 0; i < 315; i++) {
          c = i * 0.02;
          if (rules[r].call(this, c)) ok.push(c);
        }
      }
      if (!ok.length) ok.push(Math.random() * TAU);
      this.pip = ok[Math.floor(Math.random() * ok.length)];
      this.PT = pipTime(K); this.pt = this.PT;
    },
    spawnHaz: function (K) {
      var minD = Math.max(0.9, spd(K) * 0.6) + HW, c, i;
      for (i = 0; i < 40; i++) {
        c = Math.random() * TAU;
        if (adist(c, this.a) < minD || adist(c, this.pip) < HW + PR + 0.3) continue;
        if (!clear(c, 2 * HW + 0.8, this.haz)) continue;
        this.haz.push({ c: c, age: 0 });
        if (shortFree(this.a, this.pip, this.haz)) return;
        this.haz.pop();
      }
    },
    burst: function (x, y, n) {
      for (var i = 0, a, v; i < n; i++) {
        a = Math.random() * TAU; v = 60 + Math.random() * 140;
        this.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.45 });
      }
    },

    reset: function (K) {
      this.a = -Math.PI / 2; this.d = 1; this.haz = []; this.cool = 1; this.clock = 0;
      this.parts = []; this.trail = []; this.gone = null;
      this.spawnPip(K);
    },
    revive: function (K) {
      this.haz = []; this.cool = 2; this.gone = null;
      this.PT = pipTime(K); this.pt = this.PT;
    },
    tap: function (K) {
      this.d = -this.d;
      K.beep(this.d > 0 ? 520 : 380, 0.06, 'triangle', 0.05);
      this.burst(px(this.a), py(this.a), 4);
    },
    update: function (dt, K) {
      var i, h, prev, gap, q;
      this.clock += dt;
      this.a = ang(this.a + this.d * spd(K) * dt);
      this.trail.push(this.a); if (this.trail.length > 12) this.trail.shift();
      for (i = this.parts.length - 1; i >= 0; i--) {
        q = this.parts[i];
        q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.9; q.vy *= 0.9; q.l -= dt;
        if (q.l <= 0) this.parts.splice(i, 1);
      }

      if (adist(this.a, this.pip) < PR + 0.1) {
        K.point(1); K.shake(1);
        this.burst(px(this.pip), py(this.pip), 14);
        this.spawnPip(K);
      }
      this.pt -= dt;
      if (this.pt <= 0) {
        this.gone = 'pip';
        K.die('Too slow. The pip gave up on you.');
        return;
      }

      for (i = this.haz.length - 1; i >= 0; i--) {
        h = this.haz[i];
        prev = h.age; h.age += dt;
        if (h.age >= TEL + LIVE + FADE) { this.haz.splice(i, 1); continue; }
        if (prev < TEL && h.age >= TEL) {
          K.beep(230, 0.12, 'square', 0.04);
          if (adist(this.a, h.c) < HW + PR + 0.3) K.shake(4);
        }
        if (h.age >= TEL && h.age < TEL + LIVE) {
          gap = adist(this.a, h.c) - HW - PR;
          if (gap < 0) {
            this.gone = 'shard';
            K.die(prev < TEL ? 'Stood under a shard the moment it went live.'
              : 'Drove straight into a shard you watched appear.');
            return;
          }
        }
      }

      this.cool -= dt;
      if (this.cool <= 0) {
        if (this.haz.length < Math.min(4, 1 + Math.floor(K.score / 6))) this.spawnHaz(K);
        this.cool = 0.9 + Math.random() * 0.5;
      }
    },
    draw: function (ctx) {
      var i, h, a1, a2, x, y, f, q;
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(CX, CY, R, 0, TAU); ctx.stroke();

      ctx.lineCap = 'butt'; ctx.lineWidth = 12;
      for (i = 0; i < this.haz.length; i++) {
        h = this.haz[i];
        a1 = h.c - HW; a2 = h.c + HW;
        if (h.age < TEL) {
          ctx.strokeStyle = 'rgba(255,77,109,' + (0.12 + 0.45 * h.age / TEL).toFixed(2) + ')';
          ctx.setLineDash([6, 6]);
        } else if (h.age < TEL + LIVE) {
          ctx.strokeStyle = '#ff4d6d'; ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = 'rgba(255,77,109,' + (1 - (h.age - TEL - LIVE) / FADE).toFixed(2) + ')';
          ctx.setLineDash([]);
        }
        ctx.beginPath(); ctx.arc(CX, CY, R, a1, a2); ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.fillStyle = this.accent;
      for (i = 0; i < this.trail.length; i++) {
        ctx.globalAlpha = (i + 1) / this.trail.length * 0.4;
        ctx.beginPath(); ctx.arc(px(this.trail[i]), py(this.trail[i]), 7, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;

      x = px(this.pip); y = py(this.pip);
      ctx.fillStyle = this.accent;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
      f = Math.max(0, this.pt / this.PT);
      ctx.strokeStyle = f < 0.3 ? '#ff4d6d' : 'rgba(255,255,255,.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 17, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();

      x = px(this.a); y = py(this.a);
      if (this.gone === 'shard') {
        ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x, y, 22, 0, TAU); ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.font = '700 14px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(this.d > 0 ? 'clockwise' : 'anticlockwise', CX, CY);

      for (i = 0; i < this.parts.length; i++) {
        q = this.parts[i];
        ctx.globalAlpha = Math.max(0, q.l * 2);
        ctx.fillStyle = this.accent;
        ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  });
})();
