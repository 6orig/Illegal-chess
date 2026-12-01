/*
 * illChess board powers (Illegal chess, vs bot / Pass & Play): the cinematics.
 *   ICPowers.play(kind, ctx) -> Promise (resolves when the cutscene is done)
 * kind: 'sniper' | 'note' | 'nuke' | 'final' | 'wipe'
 * ctx: { board: <#board>, targets: [{ sq, el, type, color, name }], center: sq, square: (sq) => {x, y, s} (client px),
 *        attacker: 'w'|'b', who: 'White', lowb, soundOn: () => bool, haptic(kind), coord: 'e5' }
 * The game logic (what gets removed, cooldowns, the death counter) lives in game.js.
 */
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let layer = null, cv = null, fx = null, actx = null, C = null;

  function build() {
    if (layer) return;
    layer = document.createElement('div');
    layer.className = 'pw-layer';
    layer.hidden = true;
    layer.innerHTML = `
      <canvas class="pw-fx"></canvas>
      <div class="pw-dim"></div>
      <div class="pw-scope"></div>
      <div class="pw-cross"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38"/><circle cx="50" cy="50" r="20" class="in"/><path d="M50 2v26M50 72v26M2 50h26M72 50h26"/><path class="tick" d="M50 30v4M50 66v4M30 50h4M66 50h4"/><circle cx="50" cy="50" r="2.2" class="dot"/></svg><b class="pw-cross-t">TRACKING</b><small class="pw-cross-r"></small></div>
      <div class="pw-tracer"></div>
      <div class="pw-grid"></div>
      <div class="pw-missile"></div>
      <div class="pw-beam"></div>
      <div class="pw-note"><div class="pw-book"><div class="pw-cover"><b>DEATH NOTE</b></div><div class="pw-page"><div class="pw-rule">The human whose name is written in this note shall die.</div><div class="pw-write"></div><div class="pw-cause"></div></div></div></div>
      <svg class="pw-bolts"></svg>
      <div class="pw-jets"><svg viewBox="0 0 120 40"><path d="M5 20 L40 16 L60 2 L68 2 L58 16 L95 15 L108 6 L114 6 L108 18 L114 30 L108 30 L95 23 L58 23 L68 38 L60 38 L40 24 Z"/></svg><svg viewBox="0 0 120 40"><path d="M5 20 L40 16 L60 2 L68 2 L58 16 L95 15 L108 6 L114 6 L108 18 L114 30 L108 30 L95 23 L58 23 L68 38 L60 38 L40 24 Z"/></svg></div>
      <div class="pw-hole"></div>
      <div class="pw-twister"></div>
      <div class="pw-scan"></div>
      <div class="pw-ecg"><svg viewBox="0 0 400 60" preserveAspectRatio="none"><path d="M0 30 H80 L90 10 L100 50 L110 30 H170 L180 8 L190 52 L200 30 H400"/></svg></div>
      <div class="pw-slot"><div class="pw-reel">?</div><small></small></div>
      <div class="pw-title"><b></b><small></small></div>
      <div class="pw-flash"></div>`;
    document.body.appendChild(layer);
    cv = layer.querySelector('.pw-fx');
    fx = window.ICFX.attach(cv, { max: 520 });
    window.addEventListener('resize', () => { if (!layer.hidden) fx.resize(); });
  }
  const $ = (s) => layer.querySelector(s);

  // --- Sound ------------------------------------------------------------------
  function sfx(kind) {
    if (!C || !C.soundOn || !C.soundOn()) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime, out = actx.destination;
      const noise = (len, shape) => { const b = actx.createBuffer(1, Math.floor(actx.sampleRate * len), actx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length); const s = actx.createBufferSource(); s.buffer = b; return s; };
      const tone = (type, f0, f1, len, vol, at) => { const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + (at || 0)); o.frequency.exponentialRampToValueAtTime(f1, t + (at || 0) + len); g.gain.setValueAtTime(vol, t + (at || 0)); g.gain.exponentialRampToValueAtTime(0.0001, t + (at || 0) + len); o.connect(g); g.connect(out); o.start(t + (at || 0)); o.stop(t + (at || 0) + len + 0.02); };
      const filt = (src, type, f, vol, f2, len) => { const fl = actx.createBiquadFilter(), g = actx.createGain(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + len); g.gain.value = vol; src.connect(fl); fl.connect(g); g.connect(out); src.start(t); };
      if (kind === 'beep') tone('square', 1800, 1800, 0.05, 0.06);
      else if (kind === 'lock') { tone('square', 2200, 2200, 0.07, 0.07); tone('square', 2200, 2200, 0.07, 0.07, 0.1); }
      else if (kind === 'shot') { filt(noise(0.35, (x) => Math.pow(1 - x, 6)), 'highpass', 900, 0.9); tone('sine', 160, 40, 0.3, 0.7); filt(noise(1.2, (x) => Math.pow(1 - x, 3) * 0.3), 'lowpass', 1200, 0.4, 200, 1.2); }
      else if (kind === 'boom') { filt(noise(1.6, (x) => Math.pow(1 - x, 2)), 'lowpass', 2400, 0.9, 80, 1.5); tone('sine', 80, 25, 1.2, 0.8); }
      else if (kind === 'siren') { for (let i = 0; i < 3; i++) tone('sawtooth', 600, 1100, 0.28, 0.07, i * 0.3); }
      else if (kind === 'flash') { tone('sine', 6200, 5800, 2.4, 0.05); filt(noise(2, (x) => Math.pow(1 - x, 1.5)), 'lowpass', 600, 1, 60, 2); tone('sine', 50, 22, 2, 0.9); }
      else if (kind === 'pen') filt(noise(0.09, (x) => Math.sin(Math.PI * x)), 'bandpass', 3800, 0.25);
      else if (kind === 'dark') { tone('sine', 220, 55, 1.8, 0.2); tone('triangle', 330, 82, 1.8, 0.08); }
      else if (kind === 'whoosh') filt(noise(0.5, (x) => Math.sin(Math.PI * x)), 'bandpass', 500, 0.5, 3000, 0.5);
      else if (kind === 'heart') { tone('sine', 70, 40, 0.15, 0.6); tone('sine', 70, 40, 0.15, 0.5, 0.22); }
      else if (kind === 'flat') tone('sine', 1000, 1000, 1.4, 0.06);
      else if (kind === 'thunder') { filt(noise(2.2, (x) => Math.pow(1 - x, 1.2) * (0.6 + 0.4 * Math.sin(x * 40))), 'lowpass', 900, 1, 90, 2); }
      else if (kind === 'zap') { filt(noise(0.25, (x) => Math.pow(1 - x, 2)), 'highpass', 2500, 0.6); tone('square', 120, 60, 0.2, 0.15); }
      else if (kind === 'jet') { filt(noise(2, (x) => Math.sin(Math.PI * x)), 'bandpass', 300, 0.9, 1500, 2); }
      else if (kind === 'rumble') { filt(noise(2.4, (x) => Math.sin(Math.PI * x)), 'lowpass', 160, 1.2); tone('sine', 40, 28, 2.2, 0.5); }
      else if (kind === 'wind') { filt(noise(2.2, (x) => Math.sin(Math.PI * x) * (0.6 + 0.4 * Math.sin(x * 25))), 'bandpass', 700, 0.8, 1800, 2.2); }
      else if (kind === 'spin') { for (let i = 0; i < 8; i++) tone('square', 900 + i * 60, 900 + i * 60, 0.03, 0.04, i * 0.09); }
      else if (kind === 'beam') { tone('sawtooth', 90, 900, 1.2, 0.12); filt(noise(1.2, () => 0.4), 'bandpass', 1500, 0.3, 300, 1.2); }
    } catch (_) { /* no audio */ }
  }

  // --- Helpers -------------------------------------------------------------------
  function title(big, small, cls, ms) {
    const t = $('.pw-title');
    t.className = 'pw-title ' + (cls || '');
    t.querySelector('b').textContent = big;
    t.querySelector('small').textContent = small || '';
    void t.offsetWidth; t.classList.add('show');
    clearTimeout(t._t);
    if (ms) t._t = setTimeout(() => t.classList.remove('show'), ms);
  }
  function flash(op, hold, fade, color) {
    const f = $('.pw-flash');
    f.style.background = color || '#fff';
    return f.animate([{ opacity: op }, { opacity: op, offset: hold / (hold + fade) }, { opacity: 0 }], { duration: hold + fade, easing: 'ease-out' }).finished.catch(() => {});
  }
  function shake(power, ms) {
    if (C.lowb) return;
    const k = [];
    for (let i = 0; i <= 10; i++) { const d = power * (1 - i / 10); k.push({ transform: `translate(${rnd(-d, d)}px, ${rnd(-d, d)}px) rotate(${rnd(-d, d) * 0.06}deg)` }); }
    C.board.animate(k, { duration: ms || 600, easing: 'linear' });
  }
  const at = (sq) => C.square(sq);
  const pieceColors = (c) => (c === 'w' ? ['#fafafa', '#e0e0e0', '#bdbdbd', '#9e9e9e'] : ['#212121', '#424242', '#111111', '#616161']);
  function hidePiece(t, how) {
    if (!t.el) return;
    t.el.getAnimations().forEach((a) => a.cancel());
    if (how) t.el.animate(how.k, { duration: how.d, easing: how.e || 'ease-in', fill: 'forwards' });
    else t.el.style.opacity = '0';
  }
  function destroy(t, scale) {
    const p = at(t.sq);
    hidePiece(t, { k: [{ transform: t.el ? t.el.style.transform : '', opacity: 1, filter: 'brightness(4)' }, { transform: (t.el ? t.el.style.transform : '') + ' scale(1.3)', opacity: 0, filter: 'brightness(6)' }], d: 140 });
    fx.explosion(p.x, p.y, (scale || 1) * p.s / 34, { debris: pieceColors(t.color) });
    flash(0.45 * Math.min(1.6, scale || 1), 40, 260);
    quakeScreen(10 * (scale || 1), 450);
    fx.debris(p.x, p.y, 10, { colors: pieceColors(t.color), size: p.s / 7, max: 9 });
  }

  // --- Cinematics -----------------------------------------------------------------
  async function sniper() {
    const t = C.targets[0], p = at(t.sq);
    const cross = $('.pw-cross'), scope = $('.pw-scope');
    layer.classList.add('scoped');
    title('SNIPER MODE', 'Acquiring target…', 'sniper', 900);
    const s = Math.max(90, p.s * 1.9);
    cross.style.width = cross.style.height = s + 'px';
    const br = C.board.getBoundingClientRect();
    const pts = C.lowb ? [] : [0, 1, 2].map(() => [br.left + rnd(0.15, 0.85) * br.width, br.top + rnd(0.15, 0.85) * br.height]);
    pts.push([p.x + rnd(-p.s, p.s), p.y + rnd(-p.s, p.s)], [p.x, p.y]);
    const kf = pts.map(([x, y]) => ({ transform: `translate(${x - s / 2}px, ${y - s / 2}px)` }));
    const dur = C.lowb ? 300 : 1500;
    cross.classList.add('on');
    const beeps = setInterval(() => sfx('beep'), 260);
    cross.animate(kf, { duration: dur, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' });
    let tick = 0;
    const rIv = setInterval(() => { $('.pw-cross-r').textContent = `${(rnd(380, 980)).toFixed(0)} m · wind ${rnd(-3, 3).toFixed(1)}`; if (++tick > 40) clearInterval(rIv); }, 90);
    const sIv = setInterval(() => { const r = cross.getBoundingClientRect(); scope.style.setProperty('--sx', (r.left + r.width / 2).toFixed(1) + 'px'); scope.style.setProperty('--sy', (r.top + r.height / 2).toFixed(1) + 'px'); scope.style.setProperty('--sr', (r.width * 0.62).toFixed(1) + 'px'); }, 16);
    await wait(dur);
    clearInterval(beeps);
    cross.classList.add('locked');
    $('.pw-cross-t').textContent = 'LOCKED';
    sfx('lock');
    if (C.haptic) C.haptic('confirm');
    await wait(C.lowb ? 80 : 420);
    clearInterval(sIv); clearInterval(rIv);
    // The shot: muzzle flash, tracer from the shooter's side, impact
    sfx('shot');
    flash(0.85, 30, 160);
    const tr = $('.pw-tracer');
    const sx = C.attacker === 'w' ? br.left - 20 : br.right + 20, sy = C.attacker === 'w' ? br.bottom + 40 : br.top - 40;
    tr.style.left = sx + 'px'; tr.style.top = sy + 'px';
    tr.style.width = Math.hypot(p.x - sx, p.y - sy) + 'px';
    tr.style.transform = `rotate(${Math.atan2(p.y - sy, p.x - sx)}rad)`;
    tr.classList.remove('go'); void tr.offsetWidth; tr.classList.add('go');
    await wait(70);
    layer.classList.remove('scoped');
    cross.classList.remove('on', 'locked');
    destroy(t, 1.1);
    fx.sparks(p.x, p.y, 30, { dir: Math.atan2(p.y - sy, p.x - sx), spread: 0.5, max: 16 });
    shake(10, 450);
    if (C.haptic) C.haptic('capture');
    title('TARGET ELIMINATED', `${t.name} on ${C.coord}`, 'sniper', 1100);
    await wait(C.lowb ? 300 : 1150);
    $('.pw-cross-t').textContent = 'TRACKING';
  }

  async function note() {
    const t = C.targets[0], p = at(t.sq);
    const box = $('.pw-note');
    const w = $('.pw-write'), cause = $('.pw-cause');
    w.textContent = ''; cause.textContent = '';
    box.classList.add('on');
    sfx('dark');
    await wait(C.lowb ? 100 : 650);
    box.classList.add('open');
    await wait(C.lowb ? 100 : 450);
    const text = `${t.colorName} ${t.name}  ·  ${C.coord}`;
    for (let i = 0; i < text.length; i++) {
      w.textContent = text.slice(0, i + 1);
      if (i % 2 === 0) sfx('pen');
      await wait(C.lowb ? 8 : 55);
    }
    await wait(C.lowb ? 60 : 300);
    const causes = ['Heart attack', 'Heart attack', 'Fell off the board', 'Erased from history', 'Forgot how to move'];
    cause.textContent = 'Cause of death: ' + causes[Math.floor(Math.random() * causes.length)];
    await wait(C.lowb ? 150 : 900);
    box.classList.remove('open');
    box.classList.add('closing');
    await wait(C.lowb ? 50 : 350);
    box.classList.remove('on', 'closing');
    // The heartbeat… then the piece dissolves into shadow
    layer.classList.add('doom');
    if (t.el && !C.lowb) t.el.animate([{ filter: 'none' }, { filter: 'drop-shadow(0 0 10px #7c4dff) saturate(0)' }, { filter: 'none' }, { filter: 'drop-shadow(0 0 14px #7c4dff) saturate(0)' }], { duration: 650 });
    sfx('heart');
    await wait(C.lowb ? 50 : 700);
    sfx('dark');
    fx.shadow(p.x, p.y, p.s);
    const tf = t.el ? t.el.style.transform : '';
    hidePiece(t, { k: [{ transform: tf, opacity: 1, filter: 'grayscale(1) brightness(.5)' }, { transform: tf + ' translateY(-10%) scale(1.05)', opacity: 0.7, filter: 'grayscale(1) brightness(.15) blur(2px)', offset: 0.4 }, { transform: tf + ' translateY(-40%) scale(1.25)', opacity: 0, filter: 'grayscale(1) brightness(0) blur(10px)' }], d: C.lowb ? 200 : 1400, e: 'ease-out' });
    title('DELETED', `${t.name} fades from existence`, 'note', 1300);
    await wait(C.lowb ? 250 : 1500);
    layer.classList.remove('doom');
  }

  async function final() {
    const t = C.targets[0], p = at(t.sq);
    layer.classList.add('carnage');
    title('MAXIMUM CARNAGE', 'FINAL STRIKE', 'final', 0);
    sfx('dark');
    if (C.haptic) C.haptic('confirm');
    await wait(C.lowb ? 200 : 1100);
    const beam = $('.pw-beam');
    beam.style.left = p.x + 'px';
    beam.style.setProperty('--h', p.y + 'px');
    beam.style.width = p.s * 0.9 + 'px';
    beam.classList.add('on');
    sfx('beam');
    for (let i = 0; i < (C.lowb ? 1 : 10); i++) setTimeout(() => fx.sparks(p.x, p.y, 10, { colors: ['#ff1744', '#ff8a80', '#ffffff'], min: 4, max: 12 }), i * 90);
    await wait(C.lowb ? 150 : 950);
    sfx('boom'); sfx('flash');
    flash(1, 200, 1200, '#ffebee');
    destroy(t, 2.2);
    fx.ring(p.x, p.y, innerWidth, { w: 12, color: '#ff1744', decay: 0.02 });
    shake(26, 1200);
    beam.classList.remove('on');
    $('.pw-title').classList.remove('show');
    await wait(C.lowb ? 300 : 1300);
    title('GAME OVER', `${C.who} ends it`, 'final', 0);
    await wait(C.lowb ? 400 : 1200);
    layer.classList.remove('carnage');
  }

  async function wipe() {
    layer.classList.add('red');
    title('BOARD WIPE', 'A 1-in-100 clash. Nothing survives.', 'wipe', 0);
    sfx('siren');
    await wait(C.lowb ? 200 : 1000);
    $('.pw-title').classList.remove('show');
    const br = C.board.getBoundingClientRect();
    const order = C.targets.slice().sort((a, b) => (C.attacker === 'w' ? (a.sq >> 3) - (b.sq >> 3) : (b.sq >> 3) - (a.sq >> 3)));
    const gap = C.lowb ? 10 : Math.max(25, 900 / Math.max(1, order.length));
    sfx('boom');
    order.forEach((t, i) => setTimeout(() => {
      destroy(t, 0.8);
      if (i % 4 === 0) { sfx('boom'); shake(14, 300); }
    }, i * gap));
    await wait(order.length * gap + 150);
    sfx('flash');
    flash(1, 260, 1300);
    fx.explosion(br.left + br.width / 2, br.top + br.height / 2, br.width / 160);
    shake(24, 1200);
    await wait(C.lowb ? 300 : 1300);
    title('WIPED OUT', `${C.who} won the clash, and the game`, 'wipe', 0);
    await wait(C.lowb ? 400 : 1300);
    layer.classList.remove('red');
  }

  // ---- 2.8: screen shake for the whole page, bigger blasts --------------------------------------
  let lastQuake = 0;
  function quakeScreen(power, ms) {
    if (C.lowb || !power) return;
    const t = performance.now();
    if (t - lastQuake < 140) return; // overlapping shakes just fight each other
    lastQuake = t;
    const k = [];
    const n = Math.max(8, Math.round((ms || 800) / 45));
    for (let i = 0; i <= n; i++) { const d = power * Math.pow(1 - i / n, 1.4); k.push({ transform: `translate(${rnd(-d, d)}px, ${rnd(-d, d)}px) rotate(${rnd(-d, d) * 0.05}deg)` }); }
    const main = document.querySelector('.board-col') || C.board;
    main.animate(k, { duration: ms || 800, easing: 'linear' });
    layer.animate(k.map((f) => ({ transform: f.transform.replace(/rotate\([^)]*\)/, '') })), { duration: ms || 800, easing: 'linear' });
  }
  /** A big realistic blast with flashbang + shake, sized to the board. */
  function megaBlast(x, y, s, o) {
    o = o || {};
    fx.explosion(x, y, s, { debris: o.debris });
    if (!C.lowb) {
      for (let i = 0; i < (o.extra == null ? 3 : o.extra); i++) setTimeout(() => fx.explosion(x + rnd(-40, 40) * s * 0.3, y + rnd(-30, 30) * s * 0.3, s * rnd(0.4, 0.7)), 80 + i * 110);
      fx.glow(x, y, 60 * s, { grow: 14 * s, decay: 0.045, alpha: 1 });
    }
    if (o.flash !== false) flash(o.flash || 0.9, o.hold || 90, o.fade || 700, o.color);
    quakeScreen(o.shake || 18, o.shakeMs || 700);
    sfx('boom');
    if (C.haptic) C.haptic('capture');
  }
  const pc = (sq) => C.piece[sq] || {};
  function heartAttack(sqs) {
    // Heartbeat, then each victim clutches and topples over, grey.
    sfx('heart');
    sqs.forEach((x) => {
      const t = pc(x), p = at(x); if (!t.el) return;
      const tf = t.el.style.transform;
      t.el.animate([{ transform: tf, filter: 'none' }, { transform: tf + ' scale(1.12)', filter: 'drop-shadow(0 0 8px #ff1744)' }, { transform: tf, filter: 'none' }, { transform: tf + ' scale(1.16)', filter: 'drop-shadow(0 0 12px #ff1744)' }, { transform: tf }], { duration: 700 });
      setTimeout(() => {
        hidePiece(t, { k: [{ transform: tf, opacity: 1, filter: 'grayscale(0)' }, { transform: tf + ' rotate(-12deg)', opacity: 1, filter: 'grayscale(.6)', offset: 0.3 }, { transform: tf + ' translateY(18%) rotate(88deg)', opacity: 0.9, filter: 'grayscale(1) brightness(.6)', offset: 0.75 }, { transform: tf + ' translateY(22%) rotate(90deg)', opacity: 0, filter: 'grayscale(1) brightness(.4)' }], d: 1100, e: 'cubic-bezier(.5,0,.7,1)' });
        fx.sparks(p.x, p.y - p.s * 0.2, 6, { colors: ['#ff1744', '#ff8a80'], g: 0.1, min: 0.5, max: 2.5 });
      }, 720);
    });
    const ecg = $('.pw-ecg');
    ecg.classList.remove('go'); void ecg.offsetWidth; ecg.classList.add('go'); setTimeout(() => ecg.classList.remove('go'), 2100);
    setTimeout(() => sfx('flat'), 900);
  }

  async function nuke() {
    const c = at(C.center), F = C.fx || {};
    const grid = $('.pw-grid');
    grid.style.left = (c.x - c.s * 2.5) + 'px'; grid.style.top = (c.y - c.s * 2.5) + 'px';
    grid.style.width = grid.style.height = c.s * 5 + 'px';
    grid.dataset.coord = `TARGET ${C.coord.toUpperCase()} · KILL RADIUS 1 · HEART ATTACK ZONE 2`;
    grid.classList.add('on', 'r2');
    layer.classList.add('red');
    title('NUCLEAR OPTION', 'Launch confirmed', 'nuke', 0);
    sfx('siren');
    if (!C.lowb) for (let i = 3; i >= 1; i--) { $('.pw-title small').textContent = `Impact in ${i}…`; sfx('beep'); await wait(330); }
    const m = $('.pw-missile');
    m.style.left = c.x + 'px'; m.style.top = c.y + 'px';
    sfx('whoosh');
    if (!C.lowb) await m.animate([{ transform: `translate(${innerWidth * 0.3}px, ${-innerHeight}px) rotate(160deg)`, opacity: 1 }, { transform: 'translate(0, 0) rotate(160deg)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.6,0,1,.7)' }).finished.catch(() => {});
    $('.pw-title').classList.remove('show');
    grid.classList.remove('on', 'r2');
    // FLASHBANG: total white-out, ringing ears, the screen shakes for a long time
    sfx('flash'); sfx('flash');
    flash(1, C.lowb ? 80 : 650, C.lowb ? 400 : 2400);
    layer.classList.add('blind');
    quakeScreen(38, 1900);
    (F.vapor || []).forEach((x) => {
      const t = pc(x), p = at(x);
      const tf = t.el ? t.el.style.transform : '';
      hidePiece(t, { k: [{ transform: tf, opacity: 1, filter: 'brightness(8)' }, { transform: tf + ' scale(1.2)', opacity: 0.8, filter: 'brightness(0) blur(1px)', offset: 0.35 }, { transform: tf + ' scale(.5) translateY(-40%)', opacity: 0, filter: 'brightness(0) blur(8px)' }], d: C.lowb ? 150 : 900 });
      setTimeout(() => { fx.explosion(p.x, p.y, p.s / 40); fx.smoke(p.x, p.y, 5, { scale: p.s / 40, rise: 0.05 }); }, 60 + Math.random() * 200);
    });
    megaBlast(c.x, c.y, c.s / 11, { flash: false, shake: 0, extra: 6, debris: ['#3e2723', '#212121', '#5d4037', '#ff7043'] });
    fx.ring(c.x, c.y, innerWidth * 1.2, { w: 14, color: 'rgba(255,255,255,.95)', decay: 0.018 });
    fx.ring(c.x, c.y, innerWidth * 0.8, { w: 8, color: 'rgba(255,200,120,.8)', decay: 0.02, delay: 140 });
    if (!C.lowb) {
      for (let i = 0; i < 12; i++) setTimeout(() => { fx.fire(c.x + rnd(-6, 6), c.y - i * c.s * 0.3, 4, { scale: c.s / 30 }); }, 100 + i * 55);
      setTimeout(() => fx.smoke(c.x, c.y - c.s * 3.2, 40, { scale: c.s / 16, rise: 0.02, spread: 4, stagger: 500 }), 500);
      setTimeout(() => fx.smoke(c.x, c.y, 26, { scale: c.s / 24, rise: 0.06, spread: 1.4, stagger: 700 }), 250);
      setTimeout(() => fx.smoke(c.x, c.y + c.s, 30, { scale: c.s / 30, rise: 0.005, spread: 5, stagger: 300 }), 200);
    }
    await wait(C.lowb ? 300 : 1300);
    layer.classList.remove('blind');
    const hearts = F.hearts || [];
    if (hearts.length) {
      title('HEART ATTACK', `${hearts.length} piece${hearts.length === 1 ? '' : 's'} in the blast zone didn't make it`, 'heart', 0);
      heartAttack(hearts);
      await wait(C.lowb ? 300 : 1900);
    } else if ((F.spared || []).length) {
      title('SURVIVORS', 'Everyone in the blast zone held on (60% each)', 'nuke', 0);
      F.spared.forEach((x) => { const t = pc(x); if (t.el) t.el.animate([{ translate: '0 0' }, { translate: '2px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], { duration: 120, iterations: 6 }); });
      await wait(C.lowb ? 200 : 1100);
    }
    title('VAPORISED', `${C.removed.length} piece${C.removed.length === 1 ? '' : 's'} gone`, 'nuke', 1200);
    await wait(C.lowb ? 300 : 1300);
    layer.classList.remove('red');
  }

  function bolt(x0, y0, x1, y1, color) {
    const svg = $('.pw-bolts');
    const pts = [[x0, y0]];
    const n = 9, len = Math.hypot(x1 - x0, y1 - y0);
    for (let i = 1; i < n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t + rnd(-1, 1) * len * 0.06, y0 + (y1 - y0) * t + rnd(-1, 1) * len * 0.04]); }
    pts.push([x1, y1]);
    const d = 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L');
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.innerHTML = `<path d="${d}" class="glow" stroke="${color || '#82b1ff'}"/><path d="${d}" class="core"/>`;
    svg.appendChild(g);
    g.animate([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0.2, offset: 0.3 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: 420 }).onfinish = () => g.remove();
  }
  async function lightning() {
    const chain = C.fx.chain || [];
    layer.classList.add('storm');
    title('LIGHTNING', 'Chain strike', 'bolt', 1200);
    sfx('thunder');
    await wait(C.lowb ? 100 : 500);
    let prev = null;
    for (const x of chain) {
      const p = at(x);
      const [sx, sy] = prev ? [prev.x, prev.y] : [p.x + rnd(-60, 60), -20];
      bolt(sx, sy, p.x, p.y);
      if (!prev) bolt(sx + rnd(-30, 30), sy, p.x, p.y, '#b388ff');
      flash(0.7, 40, 220, '#e3f2fd');
      sfx('zap');
      fx.sparks(p.x, p.y, 30, { colors: ['#ffffff', '#82b1ff', '#e3f2fd'], max: 13, big: true });
      fx.smoke(p.x, p.y, 5, { scale: p.s / 40, fast: true });
      const t = pc(x);
      if (t.el) { const tf = t.el.style.transform; hidePiece(t, { k: [{ transform: tf, filter: 'brightness(5)', opacity: 1 }, { transform: tf, filter: 'brightness(0)', opacity: 1, offset: 0.4 }, { transform: tf + ' scale(.8)', filter: 'brightness(0) blur(3px)', opacity: 0 }], d: 600 }); }
      quakeScreen(10, 300);
      if (C.haptic) C.haptic('capture');
      prev = p;
      await wait(C.lowb ? 60 : 300);
    }
    await wait(C.lowb ? 200 : 700);
    title('CHAIN ×' + chain.length, `${chain.length} piece${chain.length === 1 ? '' : 's'} fried`, 'bolt', 1000);
    await wait(C.lowb ? 200 : 1000);
    layer.classList.remove('storm');
  }

  async function airstrike() {
    const F = C.fx, r0 = at(F.rank * 8), r7 = at(F.rank * 8 + 7);
    title('AIRSTRIKE', `Rank ${F.rank + 1} · carpet bombing`, 'nuke', 1300);
    sfx('siren');
    await wait(C.lowb ? 100 : 700);
    const dirL = C.attacker === 'w';
    const jets = $('.pw-jets');
    jets.style.top = (r0.y - r0.s * 1.4) + 'px';
    sfx('jet');
    if (!C.lowb) jets.animate([{ transform: `translateX(${dirL ? -300 : innerWidth + 300}px) scaleX(${dirL ? 1 : -1})`, opacity: 1 }, { transform: `translateX(${dirL ? innerWidth + 300 : -300}px) scaleX(${dirL ? 1 : -1})`, opacity: 1 }], { duration: 1500, easing: 'linear' });
    const bombs = F.bombs.slice().sort((a, b) => (dirL ? a.sq - b.sq : b.sq - a.sq));
    const x0 = dirL ? r0.x : r7.x, x1 = dirL ? r7.x : r0.x;
    for (const b of bombs) {
      const p = at(b.sq);
      const delay = C.lowb ? 0 : Math.max(0, ((p.x - (dirL ? -300 : innerWidth + 300)) / ((dirL ? innerWidth + 300 : -300) - (dirL ? -300 : innerWidth + 300))) * 1500 + 220);
      setTimeout(() => {
        if (b.hit) { const t = pc(b.sq); if (t.el) hidePiece(t, { k: [{ opacity: 1, transform: t.el.style.transform, filter: 'brightness(5)' }, { opacity: 0, transform: t.el.style.transform + ' scale(1.3)', filter: 'brightness(0)' }], d: 200 }); }
        fx.explosion(p.x, p.y, p.s / 26, { debris: b.hit ? null : ['#3e2723', '#5d4037'] });
        sfx('boom'); quakeScreen(14, 350);
        if (!b.hit && C.piece[b.sq]) { const t = pc(b.sq); if (t.el) t.el.animate([{ translate: '0 0' }, { translate: '0 -18%' }, { translate: '0 0' }], { duration: 400, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
      }, delay);
    }
    void x0; void x1;
    await wait(C.lowb ? 300 : 2100);
    flash(0.6, 60, 500);
    const hit = bombs.filter((b) => b.hit).length;
    title(hit ? 'TARGETS DOWN' : 'ALL MISSED', `${hit} hit · ${bombs.filter((b) => !b.hit && C.piece[b.sq]).length} survived`, 'nuke', 1100);
    await wait(C.lowb ? 300 : 1100);
  }

  async function meteorShower() {
    const hits = C.fx.hits || [];
    layer.classList.add('sky');
    title('METEOR SHOWER', `${hits.length} incoming`, 'meteor', 1200);
    sfx('whoosh');
    await wait(C.lowb ? 100 : 600);
    hits.forEach((x, i) => setTimeout(() => {
      const p = at(x);
      const m = document.createElement('div');
      m.className = 'pw-rock';
      m.style.left = p.x + 'px'; m.style.top = p.y + 'px';
      m.style.width = m.style.height = Math.max(22, p.s * 0.7) + 'px';
      layer.appendChild(m);
      const dur = C.lowb ? 80 : 380;
      m.animate([{ transform: `translate(${innerWidth * 0.5}px, ${-innerHeight * 0.8}px) scale(.5)` }, { transform: 'translate(-50%, -50%) scale(1)' }], { duration: dur, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' });
      setTimeout(() => {
        m.remove();
        const t = pc(x);
        if (t.el && C.removed.some((r) => r.sq === x)) hidePiece(t);
        fx.explosion(p.x, p.y, p.s / 24, { debris: ['#3e2723', '#ff6d00', '#212121'] });
        sfx('boom'); quakeScreen(16, 380); flash(0.3, 30, 200, '#ffe0b2');
        if (C.haptic) C.haptic('tick');
      }, dur);
    }, i * (C.lowb ? 40 : 260)));
    await wait(hits.length * (C.lowb ? 40 : 260) + (C.lowb ? 200 : 900));
    title('IMPACT', `${C.removed.length} piece${C.removed.length === 1 ? '' : 's'} crushed`, 'meteor', 1000);
    await wait(C.lowb ? 300 : 1000);
    layer.classList.remove('sky');
  }

  async function quake() {
    const F = C.fx;
    title('EARTHQUAKE', 'Magnitude 9.' + Math.floor(rnd(0, 9)), 'quake', 1500);
    sfx('rumble');
    quakeScreen(26, 2200);
    const br = C.board.getBoundingClientRect();
    if (!C.lowb) for (let i = 0; i < 10; i++) setTimeout(() => fx.smoke(br.left + rnd(0, br.width), br.bottom - rnd(0, br.height), 3, { scale: 1.2, rise: 0.01, spread: 3, fast: true, alpha: 0.7 }), i * 150);
    // Pieces jitter, cracks open, some fall in
    Object.values(C.piece).forEach((t) => { if (t.el && !C.lowb) t.el.animate([{ translate: '0 0' }, { translate: `${rnd(-4, 4)}px ${rnd(-4, 4)}px` }, { translate: `${rnd(-4, 4)}px ${rnd(-4, 4)}px` }, { translate: '0 0' }], { duration: 160, iterations: 10 }); });
    await wait(C.lowb ? 100 : 700);
    const svg = $('.pw-bolts');
    (F.cracks || []).forEach((x) => {
      const p = at(x);
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      let d = `M${p.x - p.s * 0.6} ${p.y + rnd(-6, 6)}`;
      for (let i = 1; i <= 6; i++) d += ` L${p.x - p.s * 0.6 + i * p.s * 0.2} ${p.y + rnd(-p.s * 0.2, p.s * 0.2)}`;
      g.innerHTML = `<path d="${d}" class="crack"/>`;
      svg.appendChild(g);
      setTimeout(() => g.remove(), 2600);
      const t = pc(x);
      if (t.el) { const tf = t.el.style.transform; hidePiece(t, { k: [{ transform: tf, opacity: 1 }, { transform: tf + ' translateY(10%) scale(.9) rotate(8deg)', opacity: 1, offset: 0.4 }, { transform: tf + ' translateY(30%) scale(.1) rotate(25deg)', opacity: 0 }], d: 800 }); }
      fx.debris(p.x, p.y, 8, { colors: ['#4e342e', '#3e2723', '#6d4c41'], max: 6 });
      sfx('boom');
    });
    await wait(C.lowb ? 300 : 1500);
    title('AFTERSHOCK', `${(F.moves || []).length} pieces shifted · ${(F.cracks || []).length} swallowed`, 'quake', 1000);
    await wait(C.lowb ? 300 : 900);
  }

  async function blackhole() {
    const F = C.fx, c = at(F.center);
    const bh = $('.pw-hole');
    bh.style.left = c.x + 'px'; bh.style.top = c.y + 'px';
    bh.style.setProperty('--s', c.s * 3.4 + 'px');
    bh.classList.add('on');
    layer.classList.add('void');
    title('BLACK HOLE', 'Event horizon reached', 'note', 1200);
    sfx('dark'); sfx('rumble');
    if (!C.lowb) { let n = 0; const iv = setInterval(() => { if (++n > 18) { clearInterval(iv); return; } for (let i = 0; i < 6; i++) { const a = rnd(0, Math.PI * 2), d = rnd(c.s * 1.5, c.s * 3.5); fx.sparks(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 1, { dir: a + Math.PI, spread: 0.1, min: 3, max: 6, g: 0, colors: ['#b388ff', '#ffffff', '#7c4dff'] }); } }, 70); }
    await wait(C.lowb ? 100 : 600);
    (F.eaten || []).forEach((x, i) => {
      const t = pc(x), p = at(x); if (!t.el) return;
      const tf = t.el.style.transform, dx = c.x - p.x, dy = c.y - p.y;
      setTimeout(() => hidePiece(t, { k: [{ transform: tf, opacity: 1 }, { transform: `${tf} translate(${dx * 0.5}px, ${dy * 0.5}px) rotate(200deg) scale(.7, 1.3)`, opacity: 1, offset: 0.6 }, { transform: `${tf} translate(${dx}px, ${dy}px) rotate(540deg) scale(0)`, opacity: 0 }], d: C.lowb ? 150 : 900, e: 'cubic-bezier(.6,0,.9,.5)' }), i * 90);
    });
    (F.pulled || []).forEach(([x]) => { const t = pc(x); if (t.el && !C.lowb) t.el.animate([{ translate: '0 0' }, { translate: '3px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 100, iterations: 8 }); });
    quakeScreen(12, 1400);
    await wait(C.lowb ? 300 : 1500);
    bh.classList.remove('on');
    bh.classList.add('pop');
    flash(0.9, 60, 600, '#ede7f6');
    fx.ring(c.x, c.y, innerWidth * 0.8, { w: 10, color: '#b388ff', decay: 0.025 });
    fx.glow(c.x, c.y, c.s, { grow: 10, decay: 0.06 });
    sfx('boom');
    quakeScreen(20, 600);
    await wait(C.lowb ? 200 : 700);
    bh.classList.remove('pop');
    layer.classList.remove('void');
    title('SPAGHETTIFIED', `${(F.eaten || []).length} eaten · ${(F.pulled || []).length} dragged closer`, 'note', 1000);
    await wait(C.lowb ? 300 : 1000);
  }

  async function tornado() {
    const F = C.fx, c = at(F.center);
    const tw = $('.pw-twister');
    tw.style.left = c.x + 'px'; tw.style.top = c.y + 'px';
    tw.style.setProperty('--s', c.s * 3.2 + 'px');
    tw.classList.add('on');
    title('TORNADO', 'Category 5', 'quake', 1200);
    sfx('wind');
    if (!C.lowb) { let n = 0; const iv = setInterval(() => { if (++n > 22) { clearInterval(iv); return; } fx.debris(c.x + rnd(-c.s, c.s), c.y + rnd(-c.s, c.s), 2, { colors: ['#8d6e63', '#a1887f', '#4e342e'], max: 7 }); fx.smoke(c.x, c.y + c.s * 0.5, 1, { scale: 1.1, rise: 0.08, spread: 2.6, fast: true, alpha: 0.6 }); }, 70); }
    (F.moves || []).forEach(([x]) => { const t = pc(x); if (t.el && !C.lowb) t.el.animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 500, iterations: 3, easing: 'linear' }); });
    if (F.flung) {
      const t = pc(F.flung.from);
      if (t.el) { const tf = t.el.style.transform; setTimeout(() => hidePiece(t, { k: [{ transform: tf, opacity: 1 }, { transform: tf + ' translateY(-200%) rotate(720deg) scale(1.4)', opacity: F.flung.to == null ? 0 : 0.2 }], d: 900, e: 'cubic-bezier(.3,.6,.4,1)' }), 500); }
    }
    quakeScreen(10, 1600);
    await wait(C.lowb ? 300 : 1700);
    tw.classList.remove('on');
    title(F.flung && F.flung.to == null ? 'THROWN OFF THE BOARD' : 'SCATTERED', F.flung ? (F.flung.to == null ? 'One piece is never coming back' : `Flung to ${C.sqName(F.flung.to)}`) : 'Everything spun around', 'quake', 1100);
    await wait(C.lowb ? 300 : 1000);
  }

  async function mind() {
    const t = C.converted[0], p = at(t.sq);
    layer.classList.add('doom');
    title('MIND CONTROL', `The ${t.name} hears a voice…`, 'note', 1500);
    sfx('dark');
    for (let i = 0; i < (C.lowb ? 1 : 6); i++) setTimeout(() => fx.ring(p.x, p.y, p.s * 1.6, { r0: p.s * 0.1, w: 3, color: i % 2 ? '#ea80fc' : '#7c4dff', decay: 0.04 }), i * 180);
    if (t.el) t.el.animate([{ filter: 'none' }, { filter: 'invert(1) drop-shadow(0 0 10px #ea80fc)' }, { filter: 'none' }, { filter: 'invert(1) drop-shadow(0 0 14px #ea80fc)' }, { filter: 'hue-rotate(180deg) drop-shadow(0 0 18px #ea80fc)' }], { duration: 1300 });
    await wait(C.lowb ? 200 : 1400);
    flash(0.5, 40, 300, '#f3e5f5');
    fx.sparks(p.x, p.y, 24, { colors: ['#ea80fc', '#ffffff', '#7c4dff'], max: 8, g: -0.05 });
    title('TRAITOR', `The ${t.name} switches sides`, 'note', 1000);
    await wait(C.lowb ? 300 : 900);
    layer.classList.remove('doom');
  }

  async function clone() {
    const src = at(C.fx.from), dst = C.added[0], d = at(dst.sq);
    title('CLONED', 'Two for the price of one', 'sniper', 1300);
    sfx('beam');
    const sc = $('.pw-scan');
    sc.style.left = (src.x - src.s / 2) + 'px'; sc.style.top = (src.y - src.s / 2) + 'px'; sc.style.width = sc.style.height = src.s + 'px';
    sc.classList.remove('go'); void sc.offsetWidth; sc.classList.add('go');
    await wait(C.lowb ? 100 : 700);
    fx.glow(d.x, d.y, d.s * 0.4, { grow: 2, decay: 0.03 });
    fx.sparks(d.x, d.y, 26, { colors: ['#69f0ae', '#b9f6ca', '#ffffff'], max: 6, g: -0.05 });
    fx.ring(d.x, d.y, d.s, { w: 4, color: '#69f0ae', decay: 0.04 });
    sfx('zap');
    await wait(C.lowb ? 200 : 700);
  }

  async function necro() {
    layer.classList.add('grave');
    title('NECROMANCY', 'Rise from the dead', 'necro', 1500);
    sfx('dark');
    for (const a of C.added) {
      const p = at(a.sq);
      fx.smoke(p.x, p.y + p.s * 0.3, 10, { dark: true, scale: p.s / 50, rise: 0.05, spread: 1.4, stagger: 400 });
      fx.sparks(p.x, p.y + p.s * 0.3, 20, { colors: ['#76ff03', '#b2ff59', '#ccff90'], g: -0.12, min: 0.5, max: 3 });
      fx.debris(p.x, p.y + p.s * 0.3, 8, { colors: ['#3e2723', '#5d4037'], max: 5 });
      sfx('rumble');
      await wait(C.lowb ? 50 : 450);
    }
    await wait(C.lowb ? 200 : 900);
    layer.classList.remove('grave');
  }

  async function kamikaze() {
    const c = at(C.fx.center), t = pc(C.fx.center);
    title('KAMIKAZE', 'Goodbye, cruel board', 'final', 1300);
    if (t.el && !C.lowb) t.el.animate([{ filter: 'none', translate: '0 0' }, { filter: 'brightness(1.6) drop-shadow(0 0 10px #ff1744)', translate: '2px 0' }, { filter: 'none', translate: '-2px 0' }], { duration: 160, iterations: 8 });
    for (let i = 0; i < (C.lowb ? 1 : 8); i++) { sfx('beep'); await wait(Math.max(40, 200 - i * 22)); }
    C.removed.forEach((r) => { const tt = pc(r.sq); if (tt.el) hidePiece(tt); });
    megaBlast(c.x, c.y, c.s / 18, { flash: 1, hold: 120, fade: 900, shake: 26, shakeMs: 900, debris: ['#3e2723', '#212121', '#ff7043'] });
    C.removed.forEach((r) => { if (r.sq !== C.fx.center) { const p = at(r.sq); setTimeout(() => fx.explosion(p.x, p.y, p.s / 40), 120); } });
    await wait(C.lowb ? 300 : 1400);
    title('KABOOM', `${C.removed.length - 1} taken along`, 'final', 1000);
    await wait(C.lowb ? 300 : 900);
  }

  async function roulette() {
    const R = C.fx.roulette;
    const box = $('.pw-slot'), reel = box.querySelector('.pw-reel');
    const names = ['SNIPER', 'DEATH NOTE', 'NUKE', 'LIGHTNING', 'AIRSTRIKE', 'METEORS', 'EARTHQUAKE', 'BLACK HOLE', 'TORNADO', 'MIND CONTROL', 'CLONE', 'NECROMANCY', 'KAMIKAZE'];
    box.classList.add('on');
    box.classList.toggle('bad', !!R.backfire);
    sfx('spin');
    const n = C.lowb ? 4 : 22;
    for (let i = 0; i < n; i++) { reel.textContent = names[Math.floor(Math.random() * names.length)]; if (i % 2 === 0) sfx('beep'); await wait(40 + i * i * 0.6); }
    reel.textContent = R.name.toUpperCase();
    sfx('lock');
    box.querySelector('small').textContent = R.backfire ? 'BACKFIRE! It hits YOUR side' : 'Jackpot!';
    if (R.backfire) { flash(0.5, 60, 400, '#ff1744'); quakeScreen(12, 400); }
    await wait(C.lowb ? 300 : 1100);
    box.classList.remove('on', 'bad');
    box.querySelector('small').textContent = '';
    const k = C.kind;
    if (R.backfire) C.attacker = C.attacker === 'w' ? 'b' : 'w';
    await PLAYS[k]();
  }

  const PLAYS = { sniper, note, nuke, final, wipe, lightning, airstrike, meteor: meteorShower, quake, blackhole, tornado, mind, clone, necro, kamikaze, roulette };
  let busy = false;
  async function play(kind, ctx) {
    build();
    if (busy) return;
    busy = true;
    C = ctx;
    layer.hidden = false;
    layer.className = 'pw-layer on ' + kind + (ctx.lowb ? ' lowb' : '');
    fx.lowb = !!ctx.lowb;
    fx.resize();
    try { await PLAYS[kind](); } catch (e) { console.error(e); }
    $('.pw-title').classList.remove('show');
    layer.className = 'pw-layer out';
    await wait(260);
    layer.hidden = true; layer.querySelectorAll('.go').forEach(e => e.classList.remove('go'));
    layer.className = 'pw-layer';
    setTimeout(() => { if (layer.hidden) fx.clear(); }, 50);
    busy = false;
  }

  window.ICPowers = { play, get busy() { return busy; } };
})();
