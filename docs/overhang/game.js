/* OVERHANG: a stack of glowing slabs. Whatever hangs over the edge gets sliced off. */
(function () {
  var SH = 26, MAXW = 180, HOVER = 110, GR = 3600, VIEW = 120, PERF = 4, MINW = 6, TAU = Math.PI * 2;

  /* world height h to screen y; the camera view is the height shown at y = 480 */
  function sy(view, h) { return 480 - (h - view); }
  function hue(i) { return (150 + i * 2.5) % 360; }
  function col(i, a) { return 'hsla(' + hue(i) + ', 90%, 66%, ' + a + ')'; }

  Salt.run({
    id: 'overhang',
    name: 'Overhang',
    tagline: 'Stack glowing slabs. Every overhang gets sliced off.',
    how: 'Tap to drop the sliding slab. Whatever hangs over the tower is cut away, so each slab is only as wide as the overlap.',
    bg: '#08130d',
    accent: '#80ed99',

    ws: function (K) { return Math.min(2.4, 1.4 + K.score * 0.035); },
    target: function () { return this.slabs.length * SH - VIEW; },

    reset: function (K) {
      this.slabs = [{ c: 200, w: MAXW }];
      this.view = this.target();
      this.debris = []; this.fall = null; this.streak = 0; this.flash = 0;
      this.spawn(K);
    },
    spawn: function () {
      var n = this.slabs.length, top = this.slabs[n - 1];
      this.mw = top.w;
      this.ph = n % 2 ? Math.PI / 2 : -Math.PI / 2;
      this.mc = 200 + ((400 - this.mw) / 2) * Math.sin(this.ph);
      this.idle = 0; this.fall = null;
    },
    revive: function (K) {
      var top = this.slabs[this.slabs.length - 1];
      if (top.w < 100) top.w = 100;
      this.debris = []; this.streak = 0;
      this.spawn(K);
    },
    tap: function (K) { if (!this.fall) this.drop(K, ''); },
    drop: function (K, pre) {
      var n = this.slabs.length, top = this.slabs[n - 1];
      var tc = top.c, tw = top.w, dc = this.mc, dw = this.mw;
      var dl = dc - dw / 2, dr = dc + dw / 2;
      var L = Math.max(tc - tw / 2, dl), R = Math.min(tc + tw / 2, dr), ov = R - L;
      if (ov <= 0) { K.die(pre + 'Missed the tower by ' + Math.max(1, Math.round(-ov)) + 'px.'); return; }

      var perfect = Math.abs(dc - tc) <= PERF, nl, nr;
      if (perfect) {
        var pw = Math.min(dw, tw);
        nl = tc - pw / 2; nr = tc + pw / 2;
      } else {
        if (ov < MINW) { K.die(pre + 'Left a ' + Math.max(1, Math.floor(ov)) + 'px sliver. That is not a floor.'); return; }
        nl = L; nr = R;
      }

      /* the part of the dropped slab that is not kept falls away */
      var y0 = n * SH;
      if (dl < nl) this.debris.push({ l: dl, r: Math.min(nl, dr), y: y0, vy: 0, life: 1.2 });
      if (dr > nr) this.debris.push({ l: Math.max(nr, dl), r: dr, y: y0, vy: 0, life: 1.2 });

      if (perfect) {
        this.streak++; this.flash = 1;
        K.beep(1040, 0.09, 'triangle', 0.06);
      } else {
        this.streak = 0;
        if (ov < 16) K.shake(3);
      }
      var nw = nr - nl, nc = (nl + nr) / 2;
      if (perfect && this.streak >= 3) {
        this.streak = 0;
        nw = Math.min(MAXW, nw + 12);
        nl = nc - nw / 2; nr = nc + nw / 2;
      }
      K.point(1);
      this.fall = { l: nl, r: nr, y: y0 + HOVER, vy: 0, ty: y0 };
    },
    update: function (dt, K) {
      this.flash = Math.max(0, this.flash - dt * 3);
      this.view += (this.target() - this.view) * Math.min(1, dt * 4);
      for (var i = this.debris.length - 1; i >= 0; i--) {
        var d = this.debris[i];
        d.vy += GR * dt; d.y -= d.vy * dt; d.life -= dt;
        if (d.life <= 0) this.debris.splice(i, 1);
      }

      if (this.fall) {
        var f = this.fall;
        f.vy += GR * dt; f.y -= f.vy * dt;
        if (f.y <= f.ty) {
          this.slabs.push({ c: (f.l + f.r) / 2, w: f.r - f.l });
          this.spawn(K);
        }
        return;
      }

      this.ph += this.ws(K) * dt;
      this.mc = 200 + ((400 - this.mw) / 2) * Math.sin(this.ph);
      this.idle += dt;
      if (this.idle >= 4) this.drop(K, 'Too slow. ');
    },
    draw: function (ctx) {
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.fillStyle = 'rgba(128,237,153,.05)'; ctx.fillRect(199, 0, 2, 700);
      ctx.lineWidth = 2;
      var view = this.view, n = this.slabs.length, i;

      for (i = 0; i < n; i++) {
        var s = this.slabs[i], top = sy(view, (i + 1) * SH), bot = sy(view, i * SH);
        if (bot < -20 || top > 720) continue;
        var x = s.c - s.w / 2;
        ctx.shadowBlur = 14; ctx.shadowColor = col(i, 0.9);
        ctx.fillStyle = col(i, 0.12); ctx.fillRect(x, top + 2, s.w, SH - 4);
        ctx.strokeStyle = col(i, 0.95); ctx.strokeRect(x + 1, top + 3, s.w - 2, SH - 6);
      }
      if (this.flash > 0) {
        var t = this.slabs[n - 1];
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,' + (this.flash * 0.35) + ')';
        ctx.fillRect(t.c - t.w / 2, sy(view, n * SH) + 2, t.w, SH - 4);
      }

      var m = n;  /* the falling slab, or the sliding one above the tower */
      if (this.fall) {
        var f = this.fall;
        ctx.shadowBlur = 14; ctx.shadowColor = col(m, 0.9);
        ctx.fillStyle = col(m, 0.12); ctx.fillRect(f.l, sy(view, f.y + SH) + 2, f.r - f.l, SH - 4);
        ctx.strokeStyle = col(m, 0.95); ctx.strokeRect(f.l + 1, sy(view, f.y + SH) + 3, f.r - f.l - 2, SH - 6);
      } else {
        var mb = n * SH + HOVER;
        ctx.shadowBlur = 18; ctx.shadowColor = '#fff';
        ctx.fillStyle = col(m, 0.22); ctx.fillRect(this.mc - this.mw / 2, sy(view, mb + SH) + 2, this.mw, SH - 4);
        ctx.strokeStyle = '#fff'; ctx.strokeRect(this.mc - this.mw / 2 + 1, sy(view, mb + SH) + 3, this.mw - 2, SH - 6);
      }

      ctx.shadowBlur = 0;
      for (i = 0; i < this.debris.length; i++) {
        var d = this.debris[i];
        ctx.globalAlpha = Math.max(0, Math.min(1, d.life * 2));
        ctx.strokeStyle = col(Math.round(d.y / SH), 0.9);
        ctx.strokeRect(d.l + 1, sy(view, d.y + SH) + 3, d.r - d.l - 2, SH - 6);
      }
      ctx.globalAlpha = 1;

      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.font = '700 16px ui-rounded, system-ui, sans-serif';
      ctx.fillText('slab ' + Math.round(this.slabs[n - 1].w) + 'px', 200, 130);
      for (i = 0; i < 3; i++) {
        ctx.fillStyle = i < this.streak ? this.accent : 'rgba(255,255,255,.18)';
        ctx.beginPath(); ctx.arc(184 + i * 16, 152, 4, 0, TAU); ctx.fill();
      }
    }
  });
})();
