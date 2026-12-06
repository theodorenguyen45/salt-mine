/* EDGE CASE: a block slides at a cliff. One tap brakes it. Stop inside the red zone, not short, not over. */
(function () {
  var S = 34, TOP = 440, START = 24, FALL_G = 1800, ICE = 170, GRIT = 520, TOPSPD = 320;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  Salt.run({
    id: 'edge-case',
    name: 'Edge Case',
    tagline: 'Brake the block inside the red zone. Not short. Not over.',
    how: 'The block slides toward a cliff. Tap once to brake. It stops after a distance you have to judge.',
    bg: '#12080a',
    accent: '#e63946',

    reset: function (K) { this.newRound(K); },
    revive: function (K) { this.newRound(K); },
    newRound: function (K) {
      var s = K.score, i;
      this.xE = s < 6 ? 350 : Math.round(rnd(300, 372));
      this.Z = Math.max(26, 90 - s * 4);
      this.fric = s >= 3 && Math.random() < 0.5 ? 'GRIT' : 'ICE';
      this.a = this.fric === 'ICE' ? ICE : GRIT;
      this.marks = [];
      for (i = 0; i < 16; i++) this.marks.push([rnd(0, 380), rnd(TOP + 8, 690), rnd(10, 34)]);
      // Pick a braking distance that fits between the start and the zone, with the launch speed capped.
      var dMax = Math.min(this.xE - this.Z - START - S - 8, TOPSPD * TOPSPD / (2 * this.a));
      var D = rnd(30, dMax);
      this.v0 = Math.sqrt(2 * this.a * D);
      this.x = START; this.y = TOP - S; this.v = this.v0; this.phase = 'roll'; this.t = 0;
      this.vy = 0; this.vx = 0; this.ang = 0; this.trail = []; this.label = ''; this.msg = ''; this.ok = false;
    },
    tap: function (K) {
      if (this.phase !== 'roll') return;
      this.phase = 'brake'; this.flash = 1;
      K.beep(300, 0.12, 'triangle', 0.06, 150);
    },
    update: function (dt, K) {
      var R, gap, over;
      this.flash = Math.max(0, (this.flash || 0) - dt * 4);
      if (this.phase === 'roll' || this.phase === 'brake') {
        if (this.phase === 'brake') this.v = Math.max(0, this.v - this.a * dt);
        this.x += this.v * dt;
        this.trail.push(this.x); if (this.trail.length > 12) this.trail.shift();
        R = this.x + S;
        if (R > this.xE) {
          // Crossed the edge while moving: tip over and fall.
          if (this.phase === 'brake') {
            over = Math.max(1, Math.round(R + this.v * this.v / (2 * this.a) - this.xE));
            this.msg = 'Went over by ' + over + 'px. Bold.';
          } else this.msg = 'Never braked. Just left.';
          this.phase = 'fall'; this.t = 0; this.vy = 0; this.vx = this.v * 0.6;
          K.shake(8);
        } else if (this.phase === 'brake' && this.v <= 0) {
          gap = this.xE - R;
          this.ok = gap >= 0 && gap <= this.Z;
          if (this.ok && gap <= 6) { K.point(2); this.label = 'ON THE EDGE'; K.shake(6); }
          else if (this.ok) { K.point(1); this.label = Math.round(gap) + 'px from the edge'; }
          else {
            this.label = Math.round(this.xE - this.Z - R) + 'px short';
            this.msg = 'Stopped ' + Math.max(1, Math.round(this.xE - this.Z - R)) + 'px short. Coward.';
          }
          this.phase = 'stop'; this.t = 0;
          K.beep(this.ok ? 660 : 160, 0.15, 'square', 0.05);
        }
      } else if (this.phase === 'fall') {
        this.t += dt; this.vy += FALL_G * dt; this.y += this.vy * dt;
        this.x += this.vx * dt; this.ang += dt * 6;
        if (this.t > 0.7) K.die(this.msg);
      } else if (this.phase === 'stop') {
        this.t += dt;
        if (this.t > 0.5) {
          if (this.ok) this.newRound(K); else K.die(this.msg);
        }
      }
    },
    draw: function (ctx, K) {
      var i, m, p, bx, by;
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      // the pit beyond the cliff
      ctx.fillStyle = '#060304'; ctx.fillRect(this.xE, TOP, 400 - this.xE, 260);
      // platform slab
      ctx.fillStyle = '#1b2a33'; ctx.fillRect(0, TOP, this.xE, 260);
      ctx.fillStyle = 'rgba(191,233,247,.6)'; ctx.fillRect(0, TOP, this.xE, 3);
      for (i = 0; i < this.marks.length; i++) {
        m = this.marks[i];
        if (this.fric === 'ICE') {
          ctx.strokeStyle = 'rgba(220,245,255,.2)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(m[0] + m[2], m[1] - 6); ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255,200,120,.25)';
          ctx.fillRect(m[0], m[1], 4, 4); ctx.fillRect(m[0] + 9, m[1] + 5, 3, 3);
        }
      }
      // the zone, ending exactly at the cliff
      ctx.fillStyle = 'rgba(230,57,70,.18)'; ctx.fillRect(this.xE - this.Z, TOP, this.Z, 40);
      ctx.fillStyle = this.accent; ctx.fillRect(this.xE - this.Z, TOP - 6, this.Z, 6);
      ctx.fillRect(this.xE - 2, TOP, 2, 260);
      // label for the friction
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.font = '700 14px ui-rounded, system-ui, sans-serif';
      ctx.fillText(this.fric === 'ICE' ? 'ICE: brakes long' : 'GRIT: brakes short', 20, 200);
      // skid trail
      for (i = 0; i < this.trail.length; i++) {
        ctx.fillStyle = 'rgba(241,250,238,' + (0.02 + 0.22 * i / this.trail.length) + ')';
        ctx.fillRect(this.trail[i], TOP - S, S, S);
      }
      // block
      bx = this.x; by = this.phase === 'fall' ? this.y : TOP - S;
      ctx.fillStyle = '#f1faee';
      if (this.phase === 'fall') {
        ctx.save(); ctx.translate(bx + S / 2, by + S / 2); ctx.rotate(this.ang);
        ctx.fillRect(-S / 2, -S / 2, S, S); ctx.restore();
      } else {
        ctx.fillRect(bx, by, S, S);
        ctx.fillStyle = 'rgba(18,8,10,.15)'; ctx.fillRect(bx + S - 6, by, 6, S);
      }
      if (this.flash > 0) {
        ctx.fillStyle = 'rgba(230,57,70,' + this.flash * 0.25 + ')';
        ctx.fillRect(0, 0, 400, 700);
      }
      if (this.phase === 'stop' && this.label) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = this.ok ? this.accent : '#ffffff';
        ctx.font = '800 24px ui-rounded, system-ui, sans-serif';
        ctx.fillText(this.label, 200, 330);
      }
    }
  });
})();
