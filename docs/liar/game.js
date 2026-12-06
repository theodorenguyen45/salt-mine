/* LIAR: the word names one colour, the ink shows another. Tap only when they agree. */
(function () {
  var NAMES = ['RED', 'BLUE', 'GREEN', 'YELLOW'];
  var LOW = ['red', 'blue', 'green', 'yellow'];
  var INK = ['#ff4d4d', '#4d7cff', '#3ddc84', '#ffd23f'];
  var TINTS = ['rgba(255,140,66,.22)', 'rgba(46,196,182,.22)', 'rgba(157,78,221,.28)'];
  var TAU = Math.PI * 2;

  function limit(K) { return Math.max(0.55, 1.3 - K.score * 0.035); }

  /* 0 circle, 1 square, 2 triangle, 3 diamond: one shape per ink colour */
  function shape(ctx, kind, cx, cy, r) {
    ctx.beginPath();
    if (kind === 0) ctx.arc(cx, cy, r, 0, TAU);
    else if (kind === 1) ctx.rect(cx - r, cy - r, r * 2, r * 2);
    else if (kind === 2) { ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r * 0.8); ctx.lineTo(cx - r, cy + r * 0.8); }
    else { ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); }
    ctx.closePath(); ctx.fill();
  }

  function newCard(G, K) {
    var w = Math.floor(Math.random() * 4), ink = w, liar = false;
    if (G.liarRun < 3 && Math.random() >= 0.45) {
      liar = true; ink = (w + 1 + Math.floor(Math.random() * 3)) % 4; G.liarRun++;
    } else {
      G.liarRun = 0;
    }
    var tint = (K.score >= 10 && Math.random() < 0.35) ? TINTS[Math.floor(Math.random() * 3)] : null;
    G.card = { word: w, ink: ink, liar: liar, tint: tint };
    G.left = G.lim = limit(K);
    G.phase = 'card';
  }

  Salt.run({
    id: 'liar',
    name: 'Liar',
    tagline: 'The word says one colour. The ink says another. Pick your side.',
    how: 'Tap only when the word matches its ink. Leave the liars alone, because one tap on a liar ends it.',
    bg: '#120812',
    accent: '#f72585',

    reset: function (K) {
      this.liarRun = 0; this.flash = 0; this.tickT = 0; this.gapT = 0;
      newCard(this, K);
    },
    revive: function () {
      this.liarRun = 0; this.phase = 'gap'; this.gapT = 1;
    },
    tap: function (K) {
      if (this.phase !== 'card') return;
      var c = this.card;
      if (c.liar) {
        K.die('It said ' + NAMES[c.word] + ' in ' + LOW[c.ink] + ' ink. That is a lie.');
      } else {
        K.point(1); this.flash = 1; this.phase = 'gap'; this.gapT = 0.22;
      }
    },
    update: function (dt, K) {
      this.flash = Math.max(0, this.flash - dt * 3);
      this.tickT = Math.max(0, this.tickT - dt * 1.5);
      if (this.phase === 'gap') {
        this.gapT -= dt;
        if (this.gapT <= 0) newCard(this, K);
        return;
      }
      this.left -= dt;
      if (this.left > 0) return;
      var c = this.card;
      if (c.liar) {
        this.tickT = 1; K.beep(880, 0.07, 'triangle', 0.05);
        this.phase = 'gap'; this.gapT = 0.22;
      } else {
        K.die(NAMES[c.word] + ' in ' + LOW[c.ink] + '. That one was true and you let it go.');
      }
    },
    draw: function (ctx) {
      ctx.fillStyle = this.bg; ctx.fillRect(0, 0, 400, 700);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.font = '700 16px ui-rounded, system-ui, sans-serif';
      ctx.fillText('Tap only when the word matches its ink', 200, 140);

      if (this.phase === 'card') {
        var c = this.card, x = 40, y = 190, w = 320, h = 260;
        var p = Math.max(0, this.left / this.lim);
        ctx.fillStyle = c.tint || '#241325';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 3;
        ctx.strokeRect(x, y, w, h);

        ctx.font = '900 60px ui-rounded, system-ui, sans-serif';
        var word = NAMES[c.word], tw = ctx.measureText(word).width, x0 = 200 - (tw + 56) / 2;
        ctx.fillStyle = INK[c.ink];
        shape(ctx, c.ink, x0 + 14, 300, 13);
        ctx.textAlign = 'left';
        ctx.fillText(word, x0 + 44, 302);
        ctx.textAlign = 'center';

        ctx.fillStyle = 'rgba(255,255,255,.12)';
        ctx.fillRect(x + 20, y + h - 36, w - 40, 12);
        ctx.fillStyle = p < 0.3 ? this.accent : '#fff';
        ctx.fillRect(x + 20, y + h - 36, (w - 40) * p, 12);
      } else {
        if (this.tickT > 0) {
          ctx.strokeStyle = 'rgba(255,255,255,' + this.tickT + ')';
          ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(170, 300); ctx.lineTo(194, 324); ctx.lineTo(234, 280); ctx.stroke();
        }
        if (this.flash > 0) {
          ctx.strokeStyle = 'rgba(247,37,133,' + (this.flash * 0.9) + ')'; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.arc(200, 320, 60 + (1 - this.flash) * 140, 0, TAU); ctx.stroke();
        }
      }

      ctx.font = '800 14px ui-rounded, system-ui, sans-serif';
      for (var i = 0; i < 4; i++) {
        var lx = 50 + i * 100;
        ctx.fillStyle = INK[i]; shape(ctx, i, lx, 588, 11);
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        ctx.fillText(NAMES[i], lx, 612);
      }
    }
  });
})();
