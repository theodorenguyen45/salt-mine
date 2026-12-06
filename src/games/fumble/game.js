/* FUMBLE: a ball swings on a rope. Let it go so it lands in a bucket that will not sit still. */
(function () {
  var TAU = Math.PI * 2, PVX = 200, PVY = 130, L = 170, A = 1.0, GR = 1500, RIM = 590, BR = 11;

  Salt.run({
    id: 'fumble',
    name: 'Fumble',
    tagline: 'Drop the swinging ball into the bucket. The bucket has other plans.',
    how: 'Tap to let go. The ball keeps its swing, so aim ahead. Do not dawdle.',
    bg: '#0b1410',
    accent: '#7bdff2',

    ws: function (K) { return Math.min(4.4, 2.2 + K.score * 0.07); },
    bw: function (K) { return Math.max(46, 92 - K.score * 1.6); },
    bspd: function (K) { return Math.min(2.6, 1.1 + K.score * 0.05); },
    fuseMax: function (K) { return Math.max(2.2, 4.5 - K.score * 0.08); },
    bucketX: function () { return 200 + this.amp * Math.sin(this.bt); },

    reset: function (K) {
      this.ph = 0; this.bt = 0; this.amp = 0; this.held = true;
      this.bx = PVX; this.by = PVY + L; this.vx = 0; this.vy = 0;
      this.fuse = this.fuseMax(K); this.splash = 0;
    },
    revive: function (K) { this.held = true; this.fuse = this.fuseMax(K); },
    release: function (K) {
      var th = A * Math.sin(this.ph), thd = A * Math.cos(this.ph) * this.ws(K);
      this.bx = PVX + L * Math.sin(th); this.by = PVY + L * Math.cos(th);
      this.vx = L * thd * Math.cos(th); this.vy = -L * thd * Math.sin(th);
      this.held = false;
      K.beep(520, 0.1, 'triangle', 0.06, 260);
    },
    tap: function (K) { if (this.held) this.release(K); },
    update: function (dt, K) {
      this.ph += this.ws(K) * dt;
      this.bt += this.bspd(K) * dt;
      this.amp += (Math.min(130, K.score * 16) - this.amp) * Math.min(1, 2 * dt);
      this.splash = Math.max(0, this.splash - dt * 3);

      if (this.held) {
        this.fuse -= dt;
        if (this.fuse <= 0) this.release(K);
        return;
      }
      this.vy += GR * dt;
      this.bx += this.vx * dt; this.by += this.vy * dt;
      if (this.bx < BR) { this.bx = BR; this.vx = -this.vx * 0.8; }
      if (this.bx > 400 - BR) { this.bx = 400 - BR; this.vx = -this.vx * 0.8; }
      if (this.by >= RIM && this.vy > 0) {
        var d = Math.abs(this.bx - this.bucketX()), ok = this.bw(K) / 2 - 4;
        if (d <= ok) {
          K.point(1);
          this.held = true; this.fuse = this.fuseMax(K); this.splash = 1;
        } else {
          K.die('Missed the bucket by ' + Math.max(1, Math.round(d - ok)) + 'px.');
        }
      }
    },
    draw: function (ctx, K) {
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(0, 642, 400, 3);

      var th = A * Math.sin(this.ph);
      var ex = PVX + L * Math.sin(th), ey = PVY + L * Math.cos(th);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(PVX, PVY); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath(); ctx.arc(PVX, PVY, 5, 0, TAU); ctx.fill();

      var bx = this.held ? ex : this.bx, by = this.held ? ey : this.by;
      if (this.held) {
        var f = Math.max(0, this.fuse / this.fuseMax(K));
        ctx.strokeStyle = f < 0.3 ? '#ff4d6d' : 'rgba(255,255,255,.5)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(bx, by, BR + 8, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(bx, by, BR, 0, TAU); ctx.fill();

      var w = this.bw(K), cx = this.bucketX();
      ctx.strokeStyle = this.accent; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, RIM); ctx.lineTo(cx - w / 2 + 8, RIM + 48);
      ctx.lineTo(cx + w / 2 - 8, RIM + 48); ctx.lineTo(cx + w / 2, RIM);
      ctx.stroke();
      if (this.splash > 0) {
        ctx.fillStyle = 'rgba(123,223,242,' + this.splash * 0.5 + ')';
        ctx.fillRect(cx - w / 2 + 6, RIM + 6, w - 12, 38);
      }
    }
  });
})();
