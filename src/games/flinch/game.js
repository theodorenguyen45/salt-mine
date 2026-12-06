/* FLINCH: tap on green, never on red, inside a window that keeps closing. */
(function () {
  var TAU = Math.PI * 2, CX = 200, CY = 370, R = 112;

  Salt.run({
    id: 'flinch',
    name: 'Flinch',
    tagline: 'Tap on green. Never on red. The window keeps closing.',
    how: 'Wait for green, then tap fast. Tap early or on red and it is over.',
    bg: '#0f0f12',
    accent: '#3ddc84',

    reset: function (K) {
      this.win = 0.6; this.phase = 'wait'; this.t = K.rnd(1, 2);
      this.el = 0; this.rt = 0; this.decoys = 0; this.pop = 0;
    },
    revive: function () { this.phase = 'wait'; this.t = 1.2; this.decoys = 0; },
    tap: function (K) {
      if (this.phase === 'wait') {
        K.die('Jumped the gun by ' + Math.max(0.01, this.t).toFixed(2) + 's.');
      } else if (this.phase === 'no') {
        K.die('That was red. Red means no.');
      } else if (this.phase === 'late') {
        K.die('Too slow by ' + Math.max(0.01, this.el - this.win).toFixed(2) + 's.');
      } else {
        this.rt = this.el; this.pop = 1;
        K.point(1);
        this.win = Math.max(0.27, this.win * 0.96);
        this.phase = 'wait'; this.t = K.rnd(0.6, 2.2); this.decoys = 0;
      }
    },
    update: function (dt, K) {
      this.t -= dt;
      this.pop = Math.max(0, this.pop - dt * 4);
      if (this.phase === 'go' || this.phase === 'late') this.el += dt;
      if (this.t > 0) return;
      if (this.phase === 'wait') {
        if (K.score >= 3 && this.decoys < 2 && Math.random() < 0.34) {
          this.phase = 'no'; this.t = K.rnd(0.45, 0.8); this.decoys++;
          K.beep(150, 0.08, 'square', 0.05);
        } else {
          this.phase = 'go'; this.t = this.win; this.el = 0;
          K.beep(880, 0.05, 'square', 0.05);
        }
      } else if (this.phase === 'no') {
        this.phase = 'wait'; this.t = K.rnd(0.3, 1.2);
      } else if (this.phase === 'go') {
        this.phase = 'late'; this.t = 0.3;
      } else {
        K.die('You froze. The window was ' + this.win.toFixed(2) + 's.');
      }
    },
    draw: function (ctx) {
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var go = this.phase === 'go', no = this.phase === 'no';
      var r = R + this.pop * 10;

      if (go || no) {
        ctx.fillStyle = go ? this.accent : '#ff4d4d';
        ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#0f0f12';
        ctx.font = '900 54px ui-rounded, system-ui, sans-serif';
        ctx.fillText(go ? 'TAP' : 'NO', CX, CY + 3);
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.3)';
        ctx.font = '800 24px ui-rounded, system-ui, sans-serif';
        ctx.fillText('WAIT', CX, CY + 2);
      }
      if (go) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(CX, CY, R + 20, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, this.t / this.win));
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.font = '700 16px ui-rounded, system-ui, sans-serif';
      ctx.fillText('window ' + this.win.toFixed(2) + 's', CX, 560);
      if (this.rt) {
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.fillText('last tap ' + this.rt.toFixed(3) + 's', CX, 586);
      }
    }
  });
})();
