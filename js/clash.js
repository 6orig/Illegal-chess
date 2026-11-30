/*
 * Clash mode (Illegal Chess): when a piece captures an enemy standing right next to it,
 * the two pieces fight. Tap as fast as you can. Whoever empties the other's health bar
 * takes the other piece.
 *
 * Ultimate state: when your health drops to 35% or less, two moves unlock (each has a cooldown):
 *   NOVA:    charge for a moment, then a huge hit with a big explosion (60 damage, finishes them
 *            if they are at 60 or less).
 *   PHANTOM: a 3-second counter stance. If they attack you during it (tap or Nova), time slows,
 *            the screen goes black and you warp behind them for a one-hit knockout.
 *            Do not attack into an enemy Phantom!
 *
 * ICClash.start(opts) → Promise<'attacker' | 'defender'>
 *   opts.attacker / opts.defender: { color, type }
 *   opts.human: 'w' | 'b' (vs bot) or null (pass & play, split screen)
 *   opts.level 1–10, opts.pc(color, type) → piece HTML, opts.names, opts.sound(kind), opts.haptic(kind), opts.soundOn, opts.lowb
 */
(function () {
  'use strict';
  const HP = 100, TAP = 3.4, CRIT = 0.12, LIMIT = 15000, ULT_AT = 35;
  const NOVA_CD = 8000, PHANTOM_CD = 10000, NOVA_CHARGE = 650, NOVA_DMG = 60, STANCE = 3000;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 6 };
  const NAME = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
  const now = () => performance.now();
  const rnd = (a, b) => a + Math.random() * (b - a);

  let root = null, cv = null, cx = null, parts = [], raf = 0, S = null, actx = null;

  // ---------------------------------------------------------------------------
  // Sound: short synthesised hits (independent of the sound pack, so taps feel instant)
  // ---------------------------------------------------------------------------
  function sfx(kind) {
    if (!S || !S.o.soundOn || !S.o.soundOn()) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime;
      const g = actx.createGain();
      g.connect(actx.destination);
      if (kind === 'hit' || kind === 'crit') {
        const len = kind === 'crit' ? 0.16 : 0.08;
        const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * len), actx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
        const src = actx.createBufferSource(); src.buffer = buf;
        const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'crit' ? 2600 : 1500;
        src.connect(f); f.connect(g);
        g.gain.setValueAtTime(kind === 'crit' ? 0.5 : 0.28, t);
        src.start(t);
        const o = actx.createOscillator(); const og = actx.createGain();
        o.frequency.setValueAtTime(kind === 'crit' ? 180 : 140, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
        og.gain.setValueAtTime(0.35, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        o.connect(og); og.connect(actx.destination); o.start(t); o.stop(t + 0.15);
      } else if (kind === 'boom') {
        const len = 1.1;
        const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * len), actx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
        const src = actx.createBufferSource(); src.buffer = buf;
        const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(120, t + 1);
        src.connect(f); f.connect(g); g.gain.setValueAtTime(0.8, t); src.start(t);
        const o = actx.createOscillator(); const og = actx.createGain();
        o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.8);
        og.gain.setValueAtTime(0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        o.connect(og); og.connect(actx.destination); o.start(t); o.stop(t + 0.9);
      } else if (kind === 'charge' || kind === 'warp' || kind === 'ult') {
        const o = actx.createOscillator(); o.type = kind === 'warp' ? 'sine' : 'sawtooth';
        const [a, b, len] = kind === 'charge' ? [120, 900, 0.65] : kind === 'warp' ? [1400, 200, 0.5] : [440, 880, 0.35];
        o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len);
        const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
        o.connect(f); f.connect(g);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.start(t); o.stop(t + len + 0.02);
      } else if (kind === 'slash') {
        const len = 0.3;
        const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * len), actx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
        const src = actx.createBufferSource(); src.buffer = buf;
        const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(6000, t); f.frequency.exponentialRampToValueAtTime(1200, t + len);
        src.connect(f); f.connect(g); g.gain.setValueAtTime(0.5, t); src.start(t);
      }
    } catch (_) { /* audio unavailable */ }
  }

  // ---------------------------------------------------------------------------
  // Particles (one canvas, only while a clash is on screen)
  // ---------------------------------------------------------------------------
  function sizeCanvas() {
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function burst(x, y, n, opts) {
    if (S && S.o.lowb) return;
    opts = opts || {};
    const cols = opts.colors || ['#fff7c2', '#ffd54f', '#ff9800', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = opts.dir != null ? opts.dir + rnd(-0.9, 0.9) : rnd(0, Math.PI * 2);
      const sp = rnd(opts.min || 2, opts.max || 9);
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: rnd(0.02, 0.05) * (opts.slow ? 0.5 : 1), size: rnd(1.5, opts.big ? 6 : 3.5), c: cols[i % cols.length], g: opts.g == null ? 0.12 : opts.g, k: 'spark' });
    }
    loop();
  }
  function ring(x, y, color, max, width) {
    if (S && S.o.lowb) return;
    parts.push({ x, y, r: 6, max: max || 160, life: 1, decay: 0.035, c: color || '#fff', w: width || 6, k: 'ring' });
    loop();
  }
  function converge(x, y, color) {
    if (S && S.o.lowb) return;
    for (let i = 0; i < 4; i++) {
      const a = rnd(0, Math.PI * 2), d = rnd(70, 150);
      parts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, tx: x, ty: y, life: 1, decay: 0.045, size: rnd(2, 4), c: color, k: 'in' });
    }
    loop();
  }
  function loop() {
    if (raf || !cx) return;
    const step = () => {
      raf = 0;
      cx.clearRect(0, 0, innerWidth, innerHeight);
      cx.globalCompositeOperation = 'lighter';
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= p.decay;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        if (p.k === 'spark') {
          p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.96; p.vy *= 0.96;
          cx.strokeStyle = p.c; cx.globalAlpha = Math.min(1, p.life * 1.4); cx.lineWidth = p.size; cx.lineCap = 'round';
          cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); cx.stroke();
        } else if (p.k === 'ring') {
          p.r += (p.max - p.r) * 0.14;
          cx.strokeStyle = p.c; cx.globalAlpha = p.life; cx.lineWidth = p.w * p.life;
          cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.stroke();
        } else if (p.k === 'in') {
          p.x += (p.tx - p.x) * 0.16; p.y += (p.ty - p.y) * 0.16;
          cx.fillStyle = p.c; cx.globalAlpha = p.life;
          cx.beginPath(); cx.arc(p.x, p.y, p.size, 0, Math.PI * 2); cx.fill();
        }
      }
      cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
      if (parts.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------------
  function build() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'clash';
    root.id = 'clash';
    root.hidden = true;
    root.innerHTML = `
      <canvas class="cl-fx"></canvas>
      <div class="cl-bg"></div>
      <div class="cl-letter cl-letter-t"></div><div class="cl-letter cl-letter-b"></div>
      <div class="cl-hud cl-hud-top" data-p="1">
        <div class="cl-name"><span class="cl-nm"></span><span class="cl-mult"></span></div>
        <div class="cl-hp"><i class="cl-hp-ghost"></i><i class="cl-hp-fill"></i><b class="cl-hp-num">100</b></div>
        <div class="cl-ults"></div>
        <div class="cl-tapzone-label">TAP!</div>
      </div>
      <div class="cl-arena">
        <div class="cl-fighter" data-p="0"><div class="cl-body"></div><div class="cl-stance"></div></div>
        <div class="cl-fighter" data-p="1"><div class="cl-body"></div><div class="cl-stance"></div></div>
        <div class="cl-slash"></div>
        <div class="cl-banner"><b></b><small></small></div>
        <div class="cl-timer"></div>
      </div>
      <div class="cl-hud cl-hud-bot" data-p="0">
        <div class="cl-tapzone-label">TAP! TAP! TAP!</div>
        <div class="cl-ults"></div>
        <div class="cl-hp"><i class="cl-hp-ghost"></i><i class="cl-hp-fill"></i><b class="cl-hp-num">100</b></div>
        <div class="cl-name"><span class="cl-nm"></span><span class="cl-mult"></span></div>
      </div>
      <div class="cl-warn"></div>
      <div class="cl-combo"></div>
      <div class="cl-flash"></div>`;
    document.body.appendChild(root);
    cv = root.querySelector('.cl-fx');
    cx = cv.getContext('2d');
    window.addEventListener('resize', sizeCanvas);
    root.addEventListener('pointerdown', onTap, { passive: false });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const $ = (s, r) => (r || root).querySelector(s);
  const hud = (p) => $(`.cl-hud[data-p="${p}"]`);
  const fighter = (p) => $(`.cl-fighter[data-p="${p}"]`);
  function center(p) { const r = fighter(p).querySelector('.cl-body').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; }
  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function shake(power) {
    if (S.o.lowb) return;
    root.animate([
      { transform: 'translate(0,0)' }, { transform: `translate(${-power}px,${power * 0.6}px)` }, { transform: `translate(${power}px,${-power * 0.4}px)` },
      { transform: `translate(${-power * 0.5}px,${-power * 0.5}px)` }, { transform: 'translate(0,0)' },
    ], { duration: 260 + power * 8, easing: 'ease-out' });
  }
  function flash(op, ms, color) {
    const f = $('.cl-flash');
    f.style.background = color || '#fff';
    f.animate([{ opacity: op }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  }
  function banner(big, small, cls, ms) {
    const b = $('.cl-banner');
    b.className = 'cl-banner ' + (cls || '');
    b.querySelector('b').textContent = big;
    b.querySelector('small').textContent = small || '';
    restart(b, 'show');
    clearTimeout(b._t);
    if (ms) b._t = setTimeout(() => b.classList.remove('show'), ms);
  }
  function floatText(p, text, cls) {
    if (S.o.lowb && cls !== 'big') return;
    const [x, y, w] = center(p);
    const el = document.createElement('div');
    el.className = 'cl-dmg ' + (cls || '');
    el.textContent = text;
    el.style.left = (x + rnd(-w * 0.3, w * 0.3)) + 'px';
    el.style.top = (y - w * 0.3) + 'px';
    root.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  // ---------------------------------------------------------------------------
  // Fight state
  // ---------------------------------------------------------------------------
  const other = (p) => 1 - p;
  function isBot(p) { return S.bot === p; }

  function onTap(e) {
    if (!S) return;
    if (e.target.closest('.cl-ult')) {
      e.preventDefault();
      const b = e.target.closest('.cl-ult');
      const p = Number(b.closest('.cl-hud').dataset.p);
      if (!isBot(p)) useUlt(p, b.dataset.u);
      return;
    }
    e.preventDefault();
    let p;
    if (S.bot == null) p = e.clientY > innerHeight / 2 ? 0 : 1; // pass & play: bottom half vs top half
    else p = other(S.bot);
    hit(p, e.clientX, e.clientY);
  }

  function hit(p, tx, ty) {
    if (S.phase !== 'fight') return;
    const q = other(p);
    if (S.busy[p]) return; // charging Nova or in Phantom stance
    if (S.stance[q] > now()) { counter(q, p); return; } // attacked into a Phantom stance
    const crit = Math.random() < CRIT;
    const dmg = TAP * S.mult[p] * (crit ? 2 : 1);
    S.taps[p]++;
    S.combo[p] = now() - S.lastTap[p] < 260 ? S.combo[p] + 1 : 1;
    S.lastTap[p] = now();
    damage(q, dmg);
    // Effects: lunge, impact, knockback
    const f = fighter(p).querySelector('.cl-body');
    if (!S.o.lowb) {
      const dir = p === 0 ? 1 : -1;
      f.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dir * 34}px) scale(1.08)` }, { transform: 'translateX(0)' }], { duration: 150, easing: 'cubic-bezier(.2,.9,.3,1)' });
    }
    restart(fighter(q), 'hurt');
    const [x0, y0, w0] = center(q);
    const ix = x0 + (p === 0 ? -w0 * 0.3 : w0 * 0.3), iy = y0 + rnd(-w0 * 0.2, w0 * 0.2);
    burst(ix, iy, crit ? 22 : 9, { dir: p === 0 ? Math.PI : 0, big: crit, max: crit ? 13 : 8 });
    if (crit) { ring(ix, iy, '#ffe082', 90, 5); shake(7); floatText(q, 'CRIT ' + Math.round(dmg), 'crit'); sfx('crit'); }
    else { floatText(q, Math.round(dmg)); sfx('hit'); }
    if (S.combo[p] >= 5 && S.combo[p] % 5 === 0) combo(p);
    if (S.o.haptic && S.taps[p] % 3 === 0 && !isBot(p)) S.o.haptic('tick');
  }
  function combo(p) {
    const c = $('.cl-combo');
    c.textContent = S.combo[p] + ' HIT COMBO';
    c.dataset.p = p;
    restart(c, 'show');
  }
  function damage(p, dmg) {
    S.hp[p] = Math.max(0, S.hp[p] - dmg);
    renderHp(p);
    if (S.hp[p] <= ULT_AT && !S.ult[p] && S.hp[p] > 0) unlockUlt(p);
    if (S.hp[p] <= 0) finish(other(p), 'ko');
  }
  function renderHp(p) {
    const h = hud(p);
    const pct = Math.max(0, S.hp[p]) / HP * 100;
    h.querySelector('.cl-hp-fill').style.width = pct + '%';
    h.querySelector('.cl-hp-ghost').style.width = pct + '%';
    h.querySelector('.cl-hp-num').textContent = Math.ceil(S.hp[p]);
    h.classList.toggle('low', S.hp[p] <= ULT_AT);
    root.classList.toggle('danger-' + p, S.hp[p] <= ULT_AT);
  }

  // --- Ultimate ---------------------------------------------------------------
  function unlockUlt(p) {
    S.ult[p] = true;
    const h = hud(p);
    h.querySelector('.cl-ults').innerHTML =
      `<button class="cl-ult nova" data-u="nova"><span class="cl-ult-ic">✸</span><b>NOVA</b><small>Huge hit</small><i class="cl-cd"></i></button>` +
      `<button class="cl-ult phantom" data-u="phantom"><span class="cl-ult-ic">◐</span><b>PHANTOM</b><small>3s counter</small><i class="cl-cd"></i></button>`;
    h.classList.add('ult-on');
    fighter(p).classList.add('ultimate');
    sfx('ult');
    banner('ULTIMATE', isBot(p) ? 'Your opponent is desperate…' : 'Low health! Your ultimate moves are ready', 'ult', 1300);
    if (S.o.haptic && !isBot(p)) S.o.haptic('confirm');
  }
  function ready(p, u) { return S.ult[p] && S.cd[p][u] <= now() && !S.busy[p] && S.phase === 'fight'; }
  function useUlt(p, u) {
    if (!ready(p, u)) return;
    if (u === 'nova') nova(p); else phantom(p);
  }
  function nova(p) {
    const q = other(p);
    S.cd[p].nova = now() + NOVA_CD;
    S.busy[p] = 'nova';
    const f = fighter(p);
    f.classList.add('charging');
    sfx('charge');
    if (isBot(p)) banner('NOVA', 'Incoming huge hit!', 'nova warn', NOVA_CHARGE + 200);
    const [x, y] = center(p);
    let n = 0;
    const iv = setInterval(() => { if (!S || ++n > 10) { clearInterval(iv); return; } converge(x, y, n % 2 ? '#ffca28' : '#ff7043'); }, 60);
    S.timers.push(setTimeout(() => {
      clearInterval(iv);
      if (!S || S.phase !== 'fight') return;
      f.classList.remove('charging');
      S.busy[p] = null;
      if (S.stance[q] > now()) { counter(q, p); return; } // Nova into a Phantom: countered
      const body = f.querySelector('.cl-body');
      const dir = p === 0 ? 1 : -1;
      if (!S.o.lowb) body.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dir * 38}vw) scale(1.25)` }, { transform: 'translateX(0)' }], { duration: 420, easing: 'cubic-bezier(.5,0,.2,1)' });
      S.timers.push(setTimeout(() => {
        if (!S) return;
        const [qx, qy] = center(q);
        flash(1, 520, '#fff8e1');
        sfx('boom');
        burst(qx, qy, 90, { big: true, max: 16, min: 4, colors: ['#fff', '#ffe082', '#ffb300', '#ff5722', '#ff1744'], slow: true });
        ring(qx, qy, '#fff', innerWidth * 0.7, 10);
        setTimeout(() => ring(qx, qy, '#ffb300', innerWidth * 0.5, 8), 90);
        setTimeout(() => ring(qx, qy, '#ff5722', innerWidth * 0.35, 6), 180);
        shake(22);
        restart(fighter(q), 'blasted');
        banner('NOVA!', '', 'nova', 900);
        floatText(q, '-' + NOVA_DMG, 'big');
        if (S.o.haptic) S.o.haptic('capture');
        damage(q, NOVA_DMG);
      }, 180));
    }, NOVA_CHARGE));
  }
  function phantom(p) {
    S.cd[p].phantom = now() + PHANTOM_CD;
    S.busy[p] = 'phantom';
    S.stance[p] = now() + STANCE;
    const f = fighter(p);
    f.classList.add('phantom');
    f.querySelector('.cl-stance').style.setProperty('--dur', STANCE + 'ms');
    restart(f.querySelector('.cl-stance'), 'run');
    sfx('warp');
    if (isBot(p)) { banner('PHANTOM', 'Counter stance! DON’T attack for 3 seconds', 'phantom warn', STANCE); $('.cl-warn').classList.add('show'); }
    else banner('PHANTOM', 'Wait for them to attack…', 'phantom', 1200);
    // The bot reads your stance (or not) the moment you enter it.
    if (S.bot === other(p)) S.botRead = Math.random() < 0.2 + S.o.level * 0.06;
    S.timers.push(setTimeout(() => {
      if (!S || S.busy[p] !== 'phantom') return;
      S.busy[p] = null; S.stance[p] = 0;
      f.classList.remove('phantom');
      $('.cl-warn').classList.remove('show');
      if (S.phase === 'fight') banner('', '', '', 1);
    }, STANCE));
  }
  /** p was in Phantom stance and q attacked: slow motion, black screen, warp behind, one hit K.O. */
  function counter(p, q) {
    if (S.phase !== 'fight') return;
    S.phase = 'cinematic';
    S.stance[p] = 0;
    $('.cl-warn').classList.remove('show');
    const fp = fighter(p), fq = fighter(q);
    fp.classList.remove('phantom', 'charging'); fq.classList.remove('charging');
    root.classList.add('slowmo');
    banner('', '', '', 1);
    sfx('warp');
    const lowb = S.o.lowb;
    const dir = q === 0 ? 1 : -1;
    // 1. The attacker drifts forward in slow motion
    if (!lowb) fq.querySelector('.cl-body').animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dir * 16}vw)` }], { duration: 1300, easing: 'linear', fill: 'forwards' });
    // 2. The phantom vanishes…
    S.timers.push(setTimeout(() => {
      if (!S) return;
      const [x, y] = center(p);
      burst(x, y, 30, { colors: ['#b3e5fc', '#e1f5fe', '#7c4dff', '#ffffff'], max: 6, slow: true, g: 0 });
      fp.classList.add('warp-out');
    }, lowb ? 50 : 380));
    // 3. …and reappears behind the attacker
    S.timers.push(setTimeout(() => {
      if (!S) return;
      fp.classList.remove('warp-out');
      fp.classList.add('behind');
      const [x, y] = center(p);
      burst(x, y, 24, { colors: ['#b3e5fc', '#7c4dff', '#ffffff'], max: 7, slow: true, g: 0 });
      ring(x, y, '#b388ff', 120, 4);
    }, lowb ? 150 : 820));
    // 4. One slash
    S.timers.push(setTimeout(() => {
      if (!S) return;
      sfx('slash');
      const s = $('.cl-slash');
      const [x, y, w] = center(q);
      s.style.left = (x - w) + 'px'; s.style.top = y + 'px'; s.style.width = (w * 2) + 'px';
      restart(s, 'go');
      flash(0.9, 260, '#ffffff');
    }, lowb ? 250 : 1180));
    // 5. Freeze… then the attacker splits apart
    S.timers.push(setTimeout(() => {
      if (!S) return;
      root.classList.remove('slowmo');
      const qb = fq.querySelector('.cl-body');
      qb.getAnimations().forEach((a) => a.cancel());
      if (!lowb) qb.innerHTML = `<div class="cl-half a">${qb.innerHTML}</div><div class="cl-half b">${qb.innerHTML}</div>`;
      else qb.style.opacity = '0';
      fq.classList.add('split');
      const [x, y] = center(q);
      burst(x, y, 70, { big: true, max: 14, colors: ['#ffffff', '#b388ff', '#40c4ff', '#ff4081'] });
      ring(x, y, '#fff', innerWidth * 0.6, 8);
      sfx('boom');
      shake(18);
      banner('ONE HIT K.O.', 'Phantom counter', 'ko', 0);
      if (S.o.haptic) S.o.haptic('capture');
      S.hp[q] = 0; renderHp(q);
      S.timers.push(setTimeout(() => finish(p, 'counter', true), 900));
    }, lowb ? 400 : 1700));
  }

  // --- Bot -------------------------------------------------------------------
  function botLoop() {
    if (!S || S.bot == null) return;
    const p = S.bot, q = other(p);
    const rate = (3.6 + S.o.level * 0.5) * (S.o.botId === 'chaos' ? rnd(0.7, 1.3) : 1);
    S.timers.push(setTimeout(() => {
      if (!S) return;
      if (S.phase === 'fight') {
        // Respect the human's Phantom only if it read it.
        const humanStance = S.stance[q] > now();
        if (!S.paused && !(humanStance && S.botRead)) {
          if (S.ult[p] && !S.busy[p] && Math.random() < 0.06) {
            if (ready(p, 'nova') && (S.hp[q] <= NOVA_DMG + 10 || Math.random() < 0.5)) useUlt(p, 'nova');
            else if (ready(p, 'phantom')) useUlt(p, 'phantom');
          }
          if (!S.busy[p]) hit(p);
        }
      }
      botLoop();
    }, (1000 / rate) * rnd(0.65, 1.35)));
  }

  // --- Flow ------------------------------------------------------------------
  function finish(winner, how, already) {
    if (!S || S.phase === 'done') return;
    S.phase = 'done';
    const loser = other(winner);
    root.classList.remove('slowmo');
    $('.cl-warn').classList.remove('show');
    if (!already && how !== 'time') {
      const [x, y] = center(loser);
      burst(x, y, 60, { big: true, max: 13 });
      ring(x, y, '#fff', 200, 6);
      sfx('boom');
      shake(12);
      fighter(loser).classList.add('ko');
    }
    if (how === 'time') fighter(loser).classList.add('ko');
    const youWon = S.bot == null ? null : winner !== S.bot;
    const title = S.bot == null ? (S.colorOf[winner] === 'w' ? 'WHITE WINS' : 'BLACK WINS') : youWon ? 'VICTORY' : 'DEFEAT';
    const sub = (how === 'time' ? 'Time! More health wins. ' : '') + `${S.label[winner]} takes the ${S.label[loser].toLowerCase()}`;
    setTimeout(() => { if (S) banner(title, sub, youWon === false ? 'lose' : 'win', 0); }, already ? 0 : 350);
    const res = S.roleOf[winner];
    const resolve = S.resolve;
    setTimeout(() => {
      root.classList.add('out');
      setTimeout(() => {
        cleanup();
        resolve(res);
      }, S && S.o.lowb ? 10 : 320);
    }, already ? 1300 : 1700);
  }
  function cleanup() {
    if (S) S.timers.forEach(clearTimeout);
    clearInterval(S && S.tickIv);
    S = null;
    parts = [];
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (cx) cx.clearRect(0, 0, innerWidth, innerHeight);
    root.hidden = true;
    root.className = 'clash';
    document.documentElement.classList.remove('clashing');
  }

  function start(o) {
    build();
    if (S) cleanup();
    return new Promise((resolve) => {
      // Player 0 = bottom: the human (vs bot) or White (pass & play). Player 1 = top.
      const bottomColor = o.human || 'w';
      const atkBottom = o.attacker.color === bottomColor;
      const pieces = atkBottom ? [o.attacker, o.defender] : [o.defender, o.attacker];
      S = {
        o, resolve, phase: 'intro',
        bot: o.human ? 1 : null,
        hp: [HP, HP], mult: pieces.map((pc) => 0.85 + 0.05 * (VAL[pc.type] != null ? VAL[pc.type] : (o.value && o.value(pc.type)) || 3)),
        taps: [0, 0], combo: [0, 0], lastTap: [0, 0],
        ult: [false, false], cd: [{ nova: 0, phantom: 0 }, { nova: 0, phantom: 0 }], busy: [null, null], stance: [0, 0],
        timers: [], botRead: false,
        roleOf: atkBottom ? ['attacker', 'defender'] : ['defender', 'attacker'],
        colorOf: pieces.map((pc) => pc.color),
        label: pieces.map((pc) => (o.names && o.names[pc.type]) || NAME[pc.type] || 'Piece'),
      };
      root.hidden = false;
      root.className = 'clash' + (S.bot == null ? ' duo' : '') + (o.lowb ? ' lowb' : '');
      document.documentElement.classList.add('clashing');
      sizeCanvas();
      for (let p = 0; p < 2; p++) {
        const f = fighter(p);
        f.className = 'cl-fighter';
        f.querySelector('.cl-body').style.opacity = '';
        f.querySelector('.cl-body').innerHTML = o.pc(pieces[p].color, pieces[p].type);
        const h = hud(p);
        h.className = 'cl-hud ' + (p ? 'cl-hud-top' : 'cl-hud-bot');
        h.querySelector('.cl-ults').innerHTML = '';
        const who = S.bot == null ? (pieces[p].color === 'w' ? 'White' : 'Black') : p === S.bot ? (o.botName || 'Bot') : 'You';
        const role = S.roleOf[p] === 'attacker' ? 'attacks' : 'defends';
        h.querySelector('.cl-nm').textContent = `${who} · ${S.label[p]} ${role}`;
        h.querySelector('.cl-mult').textContent = '×' + S.mult[p].toFixed(2);
        renderHp(p);
      }
      $('.cl-timer').textContent = '15';
      banner('CLASH!', `${S.label[atkBottom ? 0 : 1]} vs ${S.label[atkBottom ? 1 : 0]}`, 'intro', 0);
      sfx('charge');
      S.timers.push(setTimeout(() => { if (!S) return; banner('FIGHT!', S.bot == null ? 'Both players: tap your half of the screen!' : 'Tap anywhere, as fast as you can!', 'fight', 900); sfx('crit'); }, o.lowb ? 300 : 1100));
      S.timers.push(setTimeout(() => {
        if (!S) return;
        S.phase = 'fight';
        S.t0 = now();
        botLoop();
        S.tickIv = setInterval(() => {
          if (!S) return;
          if (S.phase === 'fight') {
            const left = Math.max(0, LIMIT - (now() - S.t0));
            $('.cl-timer').textContent = Math.ceil(left / 1000);
            if (left <= 0) {
              // Time: more health wins; a tie goes to the defender.
              const w = S.hp[0] === S.hp[1] ? S.roleOf.indexOf('defender') : S.hp[0] > S.hp[1] ? 0 : 1;
              finish(w, 'time');
              return;
            }
          } else if (S.phase === 'cinematic') S.t0 += 100; // the clock stops during slow motion
          // Ultimate cooldown rings
          for (let p = 0; p < 2; p++) {
            if (!S.ult[p]) continue;
            hud(p).querySelectorAll('.cl-ult').forEach((b) => {
              const u = b.dataset.u, total = u === 'nova' ? NOVA_CD : PHANTOM_CD;
              const left = Math.max(0, S.cd[p][u] - now());
              b.style.setProperty('--cd', (left / total * 100).toFixed(1) + '%');
              b.classList.toggle('cooling', left > 0 || !!S.busy[p]);
              b.classList.toggle('ready', ready(p, u));
            });
          }
        }, 100);
      }, o.lowb ? 500 : 1500));
    });
  }

  window.ICClash = {
    start,
    get active() { return !!S; },
    // For tests: simulate taps / ultimates.
    _tap: (p) => S && hit(p == null ? (S.bot == null ? 0 : other(S.bot)) : p),
    _ult: (u, p) => S && useUlt(p == null ? (S.bot == null ? 0 : other(S.bot)) : p, u),
    _state: () => S && { phase: S.phase, hp: S.hp.slice(), ult: S.ult.slice(), busy: S.busy.slice(), stance: S.stance.slice() },
    _pause: (on) => { if (S) S.paused = on !== false; },
    _time: (ms) => { if (S) S.t0 = now() - (LIMIT - (ms || LIMIT)); },
    _hp: (p, v) => { if (S) { S.hp[p] = v; renderHp(p); if (v <= ULT_AT && !S.ult[p]) unlockUlt(p); } },
  };
})();
