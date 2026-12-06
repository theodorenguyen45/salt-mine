/* LET GO: orbit a planet, release at the right moment, get caught by the next one. */
(function () {
  var TAU = Math.PI * 2, stars = [];
  for (var i = 0; i < 70; i++) stars.push([Math.random() * 400, Math.random() * 700, Math.random() * 1.6 + 0.4]);

  Salt.run({
    id: 'let-go',
    name: 'Let Go',
    tagline: 'Let go at the right moment. Miss the next planet and drift forever.',
    how: 'Tap to release. Land in the next ring before the red catches up.',
    bg: '#0a0a1f',
    accent: '#5ef2c1',

    reset: function () {
      this.pl = [{ x: 200, y: 0, r: 58 }];
      this.grow(8);
      this.cur = 0; this.from = 0; this.ang = Math.PI; this.dir = 1; this.fly = false;
      this.orbitR = 58; this.px = 142; this.py = 0; this.vx = 0; this.vy = 0;
      this.cam = -470; this.voidY = 330; this.miss = 1e9; this.trail = []; this.pulse = 0;
    },
    grow: function (upTo) {
      while (this.pl.length <= upTo) {
        var i = this.pl.length, prev = this.pl[i - 1], x;
        do { x = 70 + Math.random() * 260; } while (Math.abs(x - prev.x) < 60);
        this.pl.push({ x: x, y: prev.y - Math.min(240, 185 + i * 3), r: Math.max(46, 58 - i * 0.5) });
      }
    },
    speed: function (K) { return Math.min(460, 390 + K.score * 3); },
    revive: function () {
      var p = this.pl[this.from];
      this.cur = this.from; this.fly = false; this.orbitR = p.r;
      this.voidY = p.y + 330; this.trail = [];
      this.px = p.x + Math.cos(this.ang) * p.r; this.py = p.y + Math.sin(this.ang) * p.r;
    },
    tap: function (K) {
      if (this.fly) return;
      var v = this.speed(K);
      this.vx = -Math.sin(this.ang) * v * this.dir;
      this.vy = Math.cos(this.ang) * v * this.dir;
      this.fly = true; this.from = this.cur; this.miss = 1e9;
      K.beep(260, 0.09, 'triangle', 0.07, 520);
    },
    update: function (dt, K) {
      var p = this.pl[this.fly ? this.from : this.cur];
      this.pulse += dt;

      if (!this.fly) {
        this.orbitR += (p.r - this.orbitR) * Math.min(1, 8 * dt);
        this.ang += this.dir * this.speed(K) / this.orbitR * dt;
        this.px = p.x + Math.cos(this.ang) * this.orbitR;
        this.py = p.y + Math.sin(this.ang) * this.orbitR;
      } else {
        this.px += this.vx * dt; this.py += this.vy * dt;
        var lo = Math.max(0, this.from - 1), hi = Math.min(this.pl.length - 1, this.from + 3);
        for (var j = lo; j <= hi; j++) {
          if (j === this.from) continue;
          var q = this.pl[j], dx = this.px - q.x, dy = this.py - q.y, d = Math.sqrt(dx * dx + dy * dy);
          if (j === this.from + 1) this.miss = Math.min(this.miss, d - q.r);
          if (d <= q.r) {
            this.cur = j; this.fly = false;
            this.orbitR = Math.max(18, d); this.ang = Math.atan2(dy, dx);
            this.dir = dx * this.vy - dy * this.vx >= 0 ? 1 : -1;
            if (j > this.from) K.point(j - this.from);
            else K.beep(200, 0.08, 'triangle', 0.06);
            this.from = j;
            this.grow(j + 8);
            break;
          }
        }
        if (this.fly && this.py > this.voidY) { K.die('The red got you mid-flight.'); return; }
        if (this.fly && (this.px < -30 || this.px > 430 || this.py < this.cam - 80 || this.py > this.voidY)) {
          K.die(this.miss < 160
            ? 'Missed the ring by ' + Math.max(1, Math.round(this.miss)) + 'px.'
            : 'Not even close. Gone forever.');
          return;
        }
      }

      this.trail.push(this.px, this.py);
      if (this.trail.length > 44) this.trail.splice(0, 2);

      this.voidY -= Math.min(95, 24 + K.score * 2.2) * dt;
      this.voidY = Math.min(this.voidY, p.y + 330);
      if (!this.fly && this.voidY <= p.y) { K.die('The red got you. You hesitated.'); return; }

      this.cam += (this.pl[this.cur].y - 470 - this.cam) * Math.min(1, 5 * dt);
    },
    draw: function (ctx) {
      var cam = this.cam, i;
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);

      ctx.fillStyle = 'rgba(255,255,255,.5)';
      for (i = 0; i < stars.length; i++) {
        var s = stars[i], sy = ((s[1] - cam * 0.15 * s[2]) % 700 + 700) % 700;
        ctx.fillRect(s[0], sy, s[2], s[2]);
      }

      for (i = 0; i < this.pl.length; i++) {
        var q = this.pl[i], y = q.y - cam;
        if (y < -120 || y > 820) continue;
        var isNext = i === this.from + 1, isCur = i === this.cur && !this.fly;
        ctx.setLineDash([5, 7]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = isNext ? this.accent : 'rgba(255,255,255,' + (isCur ? 0.35 : 0.16) + ')';
        ctx.beginPath(); ctx.arc(q.x, y, q.r, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = isNext ? this.accent : (i <= this.from ? '#56567a' : '#8a8ab8');
        ctx.beginPath(); ctx.arc(q.x, y, isNext ? 11 + Math.sin(this.pulse * 6) * 1.5 : 10, 0, TAU); ctx.fill();
      }

      for (i = 0; i < this.trail.length; i += 2) {
        ctx.fillStyle = 'rgba(255,255,255,' + (i / this.trail.length * 0.35) + ')';
        ctx.beginPath(); ctx.arc(this.trail[i], this.trail[i + 1] - cam, 2.5, 0, TAU); ctx.fill();
      }

      if (!this.fly) {
        var tx = -Math.sin(this.ang) * this.dir, ty = Math.cos(this.ang) * this.dir;
        ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(this.px + tx * 10, this.py - cam + ty * 10);
        ctx.lineTo(this.px + tx * 30, this.py - cam + ty * 30); ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(this.px, this.py - cam, 7, 0, TAU); ctx.fill();

      var vy = this.voidY - cam;
      if (vy < 700) {
        var g = ctx.createLinearGradient(0, vy - 50, 0, vy + 40);
        g.addColorStop(0, 'rgba(255,60,90,0)'); g.addColorStop(1, 'rgba(255,60,90,.9)');
        ctx.fillStyle = g; ctx.fillRect(0, vy - 50, 400, 90);
        ctx.fillStyle = 'rgba(255,60,90,.9)'; ctx.fillRect(0, vy + 40, 400, 700);
      }
    }
  });
})();
