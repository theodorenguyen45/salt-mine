/* Salt Mine kit: shared shell for every game (loop, input, menus, sound, saves, ads). */
(function () {
  'use strict';

  var CFG = Object.assign(
    { ads: 'none', adsenseClient: '', supportUrl: '', hubUrl: '', siteUrl: '', links: true, leaderboardUrl: '' },
    window.SALT_CONFIG || {}
  );
  var W = 400, H = 700, STEP = 1 / 120;

  var store = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- sound ---------- */
  var ac = null, muted = store.get('salt.muted', false), adMute = false;
  function beep(freq, dur, type, vol, slideTo) {
    if (muted || adMute) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(vol || 0.07, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t); o.stop(t + dur);
    } catch (e) {}
  }

  /* ---------- ads ----------
     One adapter, four providers. Every call is wrapped so a broken or blocked
     SDK can never stop the game from being playable. */
  function loadScript(src, attrs) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      for (var k in attrs || {}) s.setAttribute(k, attrs[k]);
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function fakeAd(label) {
    return new Promise(function (res) {
      var el = document.getElementById('adwait');
      el.textContent = label; el.classList.add('show');
      setTimeout(function () { el.classList.remove('show'); res(true); }, 1500);
    });
  }
  var Ads = {
    p: CFG.ads, ready: false, lastInter: Date.now(), sinceInter: 0,
    init: function () {
      var self = this, done = function () { self.ready = true; };
      try {
        if (this.p === 'crazygames') {
          loadScript('https://sdk.crazygames.com/crazygames-sdk-v3.js')
            .then(function () { return window.CrazyGames.SDK.init(); }).then(done).catch(function () {});
        } else if (this.p === 'poki') {
          loadScript('https://game-cdn.poki.com/scripts/v2/poki-sdk.js')
            .then(function () { return window.PokiSDK.init(); })
            .then(function () { window.PokiSDK.gameLoadingFinished(); done(); }).catch(function () {});
        } else if (this.p === 'adsense' && CFG.adsenseClient) {
          window.adsbygoogle = window.adsbygoogle || [];
          window.adBreak = window.adConfig = function (o) { window.adsbygoogle.push(o); };
          loadScript('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CFG.adsenseClient,
            { 'data-ad-frequency-hint': '60s', crossorigin: 'anonymous' })
            .then(function () {
              window.adConfig({ preloadAdBreaks: 'on', sound: muted ? 'off' : 'on', onReady: done });
            }).catch(function () {});
        } else if (this.p === 'test') {
          done();
        }
      } catch (e) {}
    },
    canReward: function () { return this.ready; },
    start: function () {
      try {
        if (!this.ready) return;
        if (this.p === 'crazygames') window.CrazyGames.SDK.game.gameplayStart();
        if (this.p === 'poki') window.PokiSDK.gameplayStart();
      } catch (e) {}
    },
    stop: function () {
      try {
        if (!this.ready) return;
        if (this.p === 'crazygames') window.CrazyGames.SDK.game.gameplayStop();
        if (this.p === 'poki') window.PokiSDK.gameplayStop();
      } catch (e) {}
    },
    wantInterstitial: function () {
      return this.ready && this.sinceInter >= 3 && Date.now() - this.lastInter > 60000;
    },
    interstitial: function () {
      var self = this;
      this.sinceInter = 0; this.lastInter = Date.now();
      return adCall(45000, undefined, function (on, finish) {
        var off = function () { finish(undefined); };
        if (self.p === 'crazygames') {
          window.CrazyGames.SDK.ad.requestAd('midgame', { adStarted: on, adFinished: off, adError: off });
        } else if (self.p === 'poki') {
          window.PokiSDK.commercialBreak(on).then(off, off);
        } else if (self.p === 'adsense') {
          window.adBreak({ type: 'next', name: 'retry', beforeAd: on, adBreakDone: off });
        } else if (self.p === 'test') {
          on(); fakeAd('[test] interstitial ad').then(off);
        } else off();
      });
    },
    rewarded: function () {
      var self = this;
      return adCall(60000, false, function (on, finish) {
        if (self.p === 'crazygames') {
          window.CrazyGames.SDK.ad.requestAd('rewarded', {
            adStarted: on, adFinished: function () { finish(true); }, adError: function () { finish(false); }
          });
        } else if (self.p === 'poki') {
          window.PokiSDK.rewardedBreak(on).then(function (ok) { finish(!!ok); }, function () { finish(false); });
        } else if (self.p === 'adsense') {
          var viewed = false, offered = false;
          window.adBreak({
            type: 'reward', name: 'revive',
            beforeAd: on,
            beforeReward: function (show) { offered = true; show(); },
            adDismissed: function () {},
            adViewed: function () { viewed = true; },
            adBreakDone: function () { finish(offered && viewed); }
          });
        } else if (self.p === 'test') {
          on(); fakeAd('[test] rewarded ad').then(function () { finish(true); });
        } else finish(false);
      });
    }
  };
  /* Runs one ad request. It always settles exactly once: on the SDK's answer, after 10s if no
     ad has started, or after `ms` at the latest. Late SDK callbacks are ignored, so sound can
     never be left muted and a silent SDK can never freeze the game. */
  function adCall(ms, fallback, start) {
    return new Promise(function (res) {
      var done = false, started = false, tMax, tStart;
      var finish = function (v) {
        if (done) return;
        done = true; clearTimeout(tMax); clearTimeout(tStart); adMute = false; res(v);
      };
      var on = function () { if (done) return; started = true; clearTimeout(tStart); adMute = true; };
      tMax = setTimeout(function () { finish(fallback); }, ms);
      tStart = setTimeout(function () { if (!started) finish(fallback); }, 10000);
      try { start(on, finish); } catch (e) { finish(fallback); }
    });
  }

  var TAUNTS = [
    'Skill issue.', 'That one was on you.', 'So close. Well, no.', 'Your thumb betrayed you.',
    'The game is fair. You are not.', 'Blame the lag. We both know.', 'One more. Just one.',
    'You had it. Then you didn’t.', 'Bold strategy.', 'It only gets harder from here.',
    'Somebody out there got double that.', 'Deep breath. Same mistake. Go.'
  ];

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- online leaderboard (optional; on when leaderboardUrl is set) ---------- */
  var LB = {
    url: String(CFG.leaderboardUrl || '').replace(/\/$/, ''),
    name: store.get('salt.name', ''),
    pid: store.get('salt.pid', ''),
    on: function () { return !!this.url; },
    top: function (game) {
      return fetch(this.url + '/top?game=' + encodeURIComponent(game)).then(function (r) { return r.json(); });
    },
    submit: function (game, score) {
      return fetch(this.url + '/score', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ game: game, pid: this.pid, name: this.name || 'ANON', score: score })
      }).then(function (r) { return r.json(); });
    }
  };
  if (LB.on() && !LB.pid) {
    LB.pid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    store.set('salt.pid', LB.pid);
  }

  function run(G) {
    var body = document.body;
    body.style.background = G.bg;
    body.style.setProperty('--acc', G.accent);
    body.insertAdjacentHTML('beforeend',
      '<canvas id="c"></canvas>' +
      '<button id="mute" aria-label="Toggle sound"></button>' +
      '<div id="ui"></div><div id="adwait"></div>');
    var cv = document.getElementById('c'), ctx = cv.getContext('2d');
    var ui = document.getElementById('ui'), muteBtn = document.getElementById('mute');

    var key = 'salt.' + G.id + '.';
    var best = store.get(key + 'best', 0), deaths = store.get(key + 'deaths', 0);
    var state = 'menu', paused = false, score = 0, revived = false, deadAt = 0;
    var prevBest = best, detail = '', shake = 0, dpr = 1, sc = 1, ox = 0, oy = 0, lastTaunt = -1;

    var K = {
      W: W, H: H, beep: beep,
      get score() { return score; },
      get best() { return best; },
      point: function (n) {
        score += n || 1;
        beep(480 + Math.min(score, 45) * 13, 0.07, 'square', 0.06);
      },
      shake: function (a) { shake = Math.max(shake, a); },
      rnd: function (a, b) { return a + Math.random() * (b - a); },
      die: function (d) { die(d); }
    };

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      var w = window.innerWidth, h = window.innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      sc = Math.min(w / W, h / H);
      ox = (w - W * sc) / 2; oy = (h - H * sc) / 2;
    }
    window.addEventListener('resize', resize);
    resize();

    function links() {
      if (!CFG.links) return '';
      var out = '';
      if (CFG.hubUrl) out += '<a class="ghost" href="' + esc(CFG.hubUrl) + '">More games</a>';
      if (CFG.supportUrl) out += '<a class="ghost" target="_blank" rel="noopener" href="' + esc(CFG.supportUrl) + '">Tip the dev</a>';
      return out;
    }

    var lbSeq = 0;
    function lbBox(promise) {
      var my = ++lbSeq;
      promise.then(function (d) {
        var el = document.getElementById('lb');
        if (!el || my !== lbSeq || !d || !d.top) return;
        var h = '<div class="lbh">World top 5</div>';
        if (!d.top.length) h += '<p class="you">No scores yet. Be the first.</p>';
        else h += '<ol>' + d.top.map(function (r) {
          return '<li><span>' + esc(r.name) + '</span><b>' + Number(r.score) + '</b></li>';
        }).join('') + '</ol>';
        if (d.rank) {
          h += '<p class="you" id="you">You are #' + Number(d.rank) + ' of ' + Number(d.total) + ' as ' +
            esc(LB.name || 'ANON') + ' <button class="link" id="rename">change name</button></p>';
        }
        el.innerHTML = h;
        var rn = document.getElementById('rename');
        if (rn) rn.onclick = rename;
      }).catch(function () {});
    }
    function rename() {
      document.getElementById('you').outerHTML =
        '<form class="you" id="nf"><input id="nm" maxlength="5" autocomplete="off" autocapitalize="characters" ' +
        'placeholder="NAME" aria-label="Leaderboard name"><button class="link">save</button></form>';
      var input = document.getElementById('nm');
      input.focus();
      document.getElementById('nf').onsubmit = function (e) {
        e.preventDefault();
        var v = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
        if (!v) return;
        LB.name = v; store.set('salt.name', v);
        lbBox(LB.submit(G.id, best));
      };
    }

    function showMenu() {
      ui.innerHTML =
        '<div class="panel">' +
        '<div class="kicker">Salt Mine</div>' +
        '<h2>' + esc(G.name) + '</h2>' +
        '<p class="tag">' + esc(G.tagline) + '</p>' +
        '<p class="how">' + esc(G.how) + '</p>' +
        (best ? '<p class="sub">Best ' + best + '</p>' : '') +
        '<button class="big" id="go">Play</button>' +
        '<div class="row">' + links() + '</div>' +
        (LB.on() ? '<div id="lb"></div>' : '') +
        '</div>';
      ui.className = 'show';
      document.getElementById('go').onclick = begin;
      if (LB.on()) lbBox(LB.top(G.id));
    }

    function showDead(prevBest, allowRevive) {
      var isBest = score > prevBest, gap = prevBest - score, sub;
      if (isBest) sub = prevBest ? 'New best. Was ' + prevBest + '.' : 'New best.';
      else if (!prevBest) sub = 'Nothing on the board yet.';
      else if (gap === 0) sub = 'Tied your best. Not beaten. Tied.';
      else sub = gap + ' short of your best (' + prevBest + ')';
      var t;
      do { t = Math.floor(Math.random() * TAUNTS.length); } while (t === lastTaunt);
      lastTaunt = t;
      ui.innerHTML =
        '<div class="panel">' +
        '<div class="kicker">Death #' + deaths + '</div>' +
        '<div class="num' + (isBest ? ' best' : '') + '">' + score + '</div>' +
        '<p class="sub">' + esc(sub) + '</p>' +
        (detail ? '<p class="detail">' + esc(detail) + '</p>' : '') +
        '<p class="taunt">' + esc(isBest ? 'Fine. That was decent.' : TAUNTS[t]) + '</p>' +
        '<button class="big" id="retry">Retry</button>' +
        (allowRevive ? '<button class="alt" id="revive">Revive and keep ' + score + ' · watch an ad</button>' : '') +
        '<div class="row">' + (CFG.links ? '<button class="ghost" id="share">Share score</button>' : '') + links() + '</div>' +
        (LB.on() ? '<div id="lb"></div>' : '') +
        '</div>';
      ui.className = 'show';
      if (LB.on()) lbBox(best > 0 ? LB.submit(G.id, best) : LB.top(G.id));
      document.getElementById('retry').onclick = retry;
      var rv = document.getElementById('revive'); if (rv) rv.onclick = revive;
      var sh = document.getElementById('share'); if (sh) sh.onclick = function () { share(sh); };
    }

    function share(btn) {
      var url = CFG.siteUrl ? CFG.siteUrl.replace(/\/?$/, '/') + G.id + '/' : location.href;
      var text = 'I got ' + score + ' on ' + G.name + '.' + (detail ? ' ' + detail : '') + ' Bet you can’t beat it.';
      if (navigator.share) { navigator.share({ title: G.name, text: text, url: url }).catch(function () {}); return; }
      var done = function () { btn.textContent = 'Copied'; };
      if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + url).then(done, function () {});
    }

    function begin() {
      if (state === 'play' || state === 'ad') return;
      score = 0; revived = false; paused = false; detail = '';
      G.reset(K);
      state = 'play'; ui.className = '';
      Ads.start();
    }

    function retry() {
      if (state !== 'dead' || performance.now() - deadAt < 350) return;
      if (Ads.wantInterstitial()) {
        state = 'ad'; ui.className = '';
        Ads.interstitial().then(function () { state = 'dead'; deadAt = 0; begin(); });
      } else begin();
    }

    function revive() {
      if (state !== 'dead') return;
      state = 'ad'; ui.className = '';
      Ads.rewarded().then(function (ok) {
        if (ok) {
          revived = true; G.revive(K);
          state = 'play'; paused = true;
          Ads.start();
        } else {
          state = 'dead'; deadAt = performance.now();
          showDead(prevBest, false);
        }
      });
    }

    function die(d) {
      if (state !== 'play') return;
      state = 'dead'; deadAt = performance.now(); detail = d || '';
      deaths++; store.set(key + 'deaths', deaths);
      Ads.sinceInter++;
      prevBest = best;
      if (score > best) { best = score; store.set(key + 'best', best); }
      shake = 16;
      beep(190, 0.35, 'sawtooth', 0.09, 45);
      Ads.stop();
      showDead(prevBest, !revived && score >= 3 && Ads.canReward());
    }

    function press() {
      if (state === 'play') {
        if (paused) { paused = false; return; }
        G.tap(K);
      } else if (state === 'menu') begin();
      else if (state === 'dead') retry();
    }

    cv.addEventListener('pointerdown', function (e) { e.preventDefault(); press(); });
    ui.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button,a,input,form')) return;
      press();
    });
    window.addEventListener('keydown', function (e) {
      if (e.code !== 'Space' && e.code !== 'Enter' && e.code !== 'ArrowUp') return;
      if (e.target && /^(INPUT|BUTTON|A)$/.test(e.target.tagName)) return;
      e.preventDefault();
      if (!e.repeat) press();
    });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function paintMute() { muteBtn.textContent = muted ? 'Sound off' : 'Sound on'; }
    muteBtn.onclick = function () { muted = !muted; store.set('salt.muted', muted); paintMute(); muteBtn.blur(); };
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && state === 'play') paused = true;
    });
    paintMute();

    var last = performance.now(), acc = 0;
    function frame(now) {
      var dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (state === 'play' && !paused) {
        acc += dt;
        while (acc >= STEP && state === 'play') { G.update(STEP, K); acc -= STEP; }
      } else acc = 0;
      shake *= Math.pow(0.0005, dt);
      if (shake < 0.3) shake = 0;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = G.bg; ctx.fillRect(0, 0, cv.width, cv.height);
      var sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (ox + sx), dpr * (oy + sy));
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      G.draw(ctx, K);
      if (state === 'play') {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        ctx.font = '800 64px ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
        ctx.fillText(score, W / 2, G.scoreY || 86);
        if (paused) {
          ctx.textAlign = 'center';
          ctx.font = '700 18px system-ui, sans-serif';
          ctx.fillStyle = G.accent;
          ctx.fillText('TAP TO CONTINUE', W / 2, H - 70);
        }
      }
      if (state === 'ad') {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '700 16px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        ctx.fillText('Loading\u2026', W / 2, H - 70);
      }
      ctx.restore();
      requestAnimationFrame(frame);
    }

    window.Salt.debug = { G: G, K: K, state: function () { return state; } };
    Ads.init();
    G.reset(K);
    showMenu();
    requestAnimationFrame(frame);
  }

  window.Salt = { run: run };
})();
