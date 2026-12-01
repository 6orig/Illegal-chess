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
  let master = null;
  function sfx(kind, S) {
    S = S || C;
    if (!S || !S.soundOn || !S.soundOn()) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      if (!master) {
        // LOUD, but through a compressor so stacked explosions don't clip into mush
        const comp = actx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.25;
        master = actx.createGain(); master.gain.value = 2.2;
        master.connect(comp); comp.connect(actx.destination);
      }
      const t = actx.currentTime, out = master;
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
      else if (kind === 'jingle') { for (let i = 0; i < 18; i++) tone('triangle', 2500 + Math.random() * 900, 2400 + Math.random() * 900, 0.13, 0.07, i * 0.09); [0, 0.38, 0.76].forEach((at) => { tone('sawtooth', 150, 115, 0.28, 0.22, 0.25 + at); tone('sine', 300, 230, 0.28, 0.12, 0.25 + at); }); }
      else if (kind === 'tick') tone('square', 3200, 3200, 0.025, 0.09);
      else if (kind === 'splat') { filt(noise(0.45, (x) => Math.pow(1 - x, 3)), 'lowpass', 900, 1.3, 180, 0.45); tone('sine', 190, 55, 0.22, 0.55); }
      else if (kind === 'roar') { filt(noise(1.7, (x) => Math.sin(Math.PI * x)), 'bandpass', 320, 1.8, 140, 1.7); tone('sawtooth', 115, 65, 1.5, 0.3); tone('sawtooth', 87, 50, 1.5, 0.2); }
      else if (kind === 'pound') { tone('sine', 62, 28, 0.55, 1.1); filt(noise(0.5, (x) => Math.pow(1 - x, 4)), 'lowpass', 420, 1.3); }
      else if (kind === 'waka') { tone('triangle', 380, 760, 0.1, 0.28); tone('triangle', 760, 380, 0.1, 0.28, 0.11); }
      else if (kind === 'eat') { for (let i = 0; i < 6; i++) tone('square', 400 + i * 180, 400 + i * 180, 0.035, 0.12, i * 0.035); }
      else if (kind === 'arcade') { [494, 988, 740, 622, 988, 740, 622, 523, 1046, 784, 659].forEach((f, i) => tone('square', f, f, 0.1, 0.09, i * 0.11)); }
      else if (kind === 'pacdie') { for (let i = 0; i < 10; i++) tone('square', 900 - i * 70, 700 - i * 60, 0.07, 0.1, i * 0.07); }
      else if (kind === 'laser') { tone('sawtooth', 2200, 70, 1.2, 0.4); tone('square', 1100, 60, 1.2, 0.15); filt(noise(1.3, (x) => Math.pow(1 - x, 1.5)), 'highpass', 2600, 0.6); }
      else if (kind === 'charge') tone('sine', 180, 2600, 1.05, 0.18);
      else if (kind === 'saw') {
        const o = actx.createOscillator(), g = actx.createGain(), lfo = actx.createOscillator(), lg = actx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(140, t + 0.9); o.frequency.setValueAtTime(130, t + 2.4);
        lfo.type = 'square'; lfo.frequency.value = 34; lg.gain.value = 0.18; lfo.connect(lg); lg.connect(g.gain);
        g.gain.setValueAtTime(0.28, t); g.gain.setValueAtTime(0.28, t + 2.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
        o.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(t + 3.05); lfo.stop(t + 3.05);
      }
      else if (kind === 'wave') { filt(noise(2.6, (x) => Math.sin(Math.PI * x)), 'lowpass', 1400, 1.6, 260, 2.6); filt(noise(2.6, (x) => Math.pow(x, 2) * (1 - x) * 3), 'highpass', 2500, 0.5); }
      else if (kind === 'splash') filt(noise(0.6, (x) => Math.pow(1 - x, 2)), 'bandpass', 1200, 0.9, 400, 0.6);
      else if (kind === 'groan') { tone('sawtooth', 128, 84, 1.3, 0.2); tone('sawtooth', 134, 80, 1.3, 0.14); filt(noise(1.3, (x) => Math.sin(Math.PI * x) * 0.5), 'bandpass', 500, 0.5); }
      else if (kind === 'fire') filt(noise(1.5, (x) => Math.sin(Math.PI * x) * (0.5 + 0.5 * Math.random())), 'bandpass', 700, 1.1);
      else if (kind === 'flare') { tone('sine', 85, 38, 2.6, 0.7); filt(noise(2.6, (x) => Math.sin(Math.PI * x)), 'lowpass', 2200, 1.2, 180, 2.6); }
      else if (kind === 'rain') filt(noise(3, (x) => Math.min(1, x * 5) * (1 - x)), 'highpass', 3800, 0.45);
      else if (kind === 'chomp') { filt(noise(0.14, (x) => Math.pow(1 - x, 2)), 'lowpass', 1600, 1.4); tone('square', 130, 60, 0.09, 0.35); }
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
    title(F.flung && F.flung.to == null ? 'THROWN OFF THE BOARD' : 'IT ROAMS', (F.flung ? (F.flung.to == null ? 'One piece is never coming back. ' : `Flung to ${C.sqName(F.flung.to)}. `) : '') + 'The tornado wanders the board for 3 turns.', 'quake', 1400);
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
    const names = ['SNIPER', 'DEATH NOTE', 'NUKE', 'SANTA', 'GORILLA', 'PAC-MAN', 'ORBITAL LASER', 'CARPET BOMB', 'STORM', 'TSUNAMI', 'EARTHQUAKE', 'ZOMBIES', 'CHAINSAW', 'LANDMINES', 'TORNADO', 'SOLAR FLARE', 'METEORS', 'BLACK HOLE', 'MIND CONTROL', 'CLONE', 'NECROMANCY', 'KAMIKAZE'];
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

  // ==== 2.9: MAXIMUM CHAOS cinematics ==========================================================
  const tmp = [];
  function mk(cls, html, css) { const d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; if (css) Object.assign(d.style, css); layer.appendChild(d); tmp.push(d); return d; }
  const px = (v) => v + 'px';
  function ghost(sq, color, type, cls) { const p = at(sq); return mk('pw-ghost ' + (cls || ''), `<i class="pc pc-${color}${type}"></i>`, { left: px(p.x - p.s / 2), top: px(p.y - p.s / 2), width: px(p.s), height: px(p.s) }); }
  const BLOOD = ['#b71c1c', '#d50000', '#ff1744', '#7f0000', '#4a0000'];
  /** Blood splatter + gore chunks. */
  function gore(x, y, s, n, dir) {
    fx.sparks(x, y, n || 46, { colors: BLOOD, flat: true, min: 1.5, max: Math.max(5, s / 7), g: 0.32, big: true, dir, spread: dir == null ? undefined : 1.1 });
    fx.debris(x, y, Math.round((n || 46) / 4), { colors: ['#7f0000', '#b71c1c', '#4a0000', '#e57373'], max: Math.max(4, s / 9) });
    if (!C.lowb) fx.sparks(x, y - s * 0.1, 10, { colors: ['#8b0000', '#b71c1c'], flat: true, min: 0.5, max: 2, g: 0.12 });
    flash(0.16, 20, 200, '#b71c1c');
  }
  function popTag(text, p, cls) {
    const t = mk('pw-tag ' + (cls || ''), text, { left: px(p.x), top: px(p.y - p.s * 0.4) });
    t.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-80%) scale(1.15)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-140%) scale(1)', opacity: 0 }], { duration: 900, easing: 'ease-out', fill: 'forwards' });
  }
  const tfOf = (t) => (t && t.el ? t.el.style.transform : '');

  const SLEIGH = '<svg viewBox="0 0 260 90"><defs><g id="pwRd"><ellipse cx="200" cy="48" rx="22" ry="9" fill="#8d5524"/><path d="M184 52l-6 16M192 54l-2 16M210 54l4 16M216 52l8 14" stroke="#6d3f1a" stroke-width="3"/><path d="M216 44l10-10" stroke="#8d5524" stroke-width="7"/><ellipse cx="230" cy="32" rx="8" ry="5.5" fill="#8d5524"/><path d="M226 27l-4-9M222 18l-5 1M222 18l1-6M232 27l2-9M234 18l5-2" stroke="#4e342e" stroke-width="2" fill="none"/></g></defs>'
    + '<use href="#pwRd" x="-52" y="3"/><use href="#pwRd"/><circle cx="238.5" cy="32" r="3" fill="#ff1744" class="pw-nose"/>'
    + '<path d="M118 40 Q150 30 176 40 M118 42 Q170 32 226 36" stroke="#ffd54f" stroke-width="1.6" fill="none"/>'
    + '<circle cx="50" cy="30" r="13" fill="#6d4c41"/><rect x="40" y="16" width="9" height="9" fill="#e53935"/><rect x="52" y="13" width="10" height="10" fill="#43a047"/>'
    + '<path d="M60 40c0-14 8-22 18-22s18 8 18 22z" fill="#d32f2f"/><circle cx="80" cy="14" r="7" fill="#ffccbc"/><path d="M72 15c2 11 14 11 16 0-4 3-12 3-16 0z" fill="#fff"/><path d="M72 9c2-8 12-11 19-4l7 6h-7z" fill="#d32f2f"/><circle cx="99" cy="11" r="2.6" fill="#fff"/><rect x="71" y="7" width="19" height="3.6" rx="1.8" fill="#fff"/>'
    + '<path d="M40 40h80c6 0 10 6 8 14l-4 12H52c-10 0-16-8-16-16z" fill="#c62828"/><path d="M42 44h82" stroke="#ffd54f" stroke-width="2.4"/><path d="M28 76h98c8 0 12-4 14-9M60 66v10M110 66v10" stroke="#ffd54f" stroke-width="3" fill="none"/></svg>';
  const GORILLA = '<svg viewBox="0 0 100 100"><g fill="#212b30"><ellipse cx="50" cy="62" rx="30" ry="26"/><circle cx="50" cy="30" r="17"/><path d="M22 48Q4 70 12 95h14q-3-20 6-33z"/><path d="M78 48q18 22 10 47H74q3-20-6-33z"/><path d="M34 84l-4 14h14l2-12zM66 84l4 14H56l-2-12z"/></g><ellipse cx="50" cy="35" rx="12" ry="10" fill="#4f646f"/><ellipse cx="50" cy="65" rx="17" ry="15" fill="#33434b"/><circle cx="44.5" cy="29" r="2.4" fill="#ff1744"/><circle cx="55.5" cy="29" r="2.4" fill="#ff1744"/><path d="M39 24l8 3M61 24l-8 3" stroke="#000" stroke-width="3"/><path d="M42 39q8 7 16 0z" fill="#fff"/><path d="M42 39q8 4 16 0" stroke="#000" stroke-width="1.2" fill="none"/></svg>';
  const JET = '<svg viewBox="0 0 120 40"><g transform="translate(120 0) scale(-1 1)"><path d="M5 20 L40 16 L60 2 L68 2 L58 16 L95 15 L108 6 L114 6 L108 18 L114 30 L108 30 L95 23 L58 23 L68 38 L60 38 L40 24 Z" fill="#37474f"/><path d="M14 19l14-1v4l-14-1z" fill="#80deea"/></g><ellipse cx="2" cy="20" rx="7" ry="3" fill="#ffab40" class="pw-burner"/></svg>';
  const SKULL = '<svg viewBox="0 0 40 52"><path d="M20 3C10 3 5 10 5 18c0 5 2 8 5 10v5h20v-5c3-2 5-5 5-10 0-8-5-15-15-15z" fill="#eceff1"/><circle cx="14" cy="18" r="4" fill="#102027"/><circle cx="26" cy="18" r="4" fill="#102027"/><path d="M20 22l-2 4h4z" fill="#102027"/><path d="M14 33v-3M18 33v-3M22 33v-3M26 33v-3" stroke="#102027" stroke-width="1.4"/><path d="M12 38h16M11 42h18M12 46h16M20 36v14" stroke="#eceff1" stroke-width="2.4" stroke-linecap="round"/></svg>';
  const SAW = '<svg viewBox="0 0 64 20"><rect x="0" y="3" width="18" height="14" rx="3" fill="#ff6f00"/><rect x="4" y="0" width="10" height="4" rx="2" fill="#424242"/><path d="M18 6h40a4 4 0 0 1 0 8H18z" fill="#b0bec5"/><path class="pw-teeth" d="M18 5l3-2 3 2 3-2 3 2 3-2 3 2 3-2 3 2 3-2 3 2 3-2 3 2 3-2 2 2M18 15l3 2 3-2 3 2 3-2 3 2 3-2 3 2 3-2 3 2 3-2 3 2 3-2 3 2 2-2" stroke="#263238" stroke-width="1.5" fill="none"/></svg>';
  const WAVE = '<svg viewBox="0 0 100 130" preserveAspectRatio="none"><defs><linearGradient id="pwWv" x1="0" x2="1"><stop offset="0" stop-color="#01579b" stop-opacity=".05"/><stop offset=".55" stop-color="#0277bd" stop-opacity=".88"/><stop offset="1" stop-color="#4fc3f7"/></linearGradient></defs><path d="M0 130V34C30 28 55 6 80 8c15 2 20 14 12 22-6 6-14 0-10-6-12 2-10 36 18 46v60z" fill="url(#pwWv)"/><path d="M80 8c15 2 20 14 12 22-6 6-14 0-10-6" fill="none" stroke="#fff" stroke-width="3.4" opacity=".95"/><path d="M60 40c10 4 20 20 40 30" fill="none" stroke="#e1f5fe" stroke-width="1.5" opacity=".6"/></svg>';

  async function santa() {
    const F = C.fx, br = C.board.getBoundingClientRect();
    layer.classList.add('night');
    title('HO HO HO!', 'Santa brought presents. They tick.', 'santa', 1600);
    sfx('jingle');
    const ltr = F.dir > 0, W = Math.min(300, br.width * 0.7), y = Math.max(8, br.top - W * 0.12);
    const sl = mk('pw-sleigh', SLEIGH, { width: px(W), top: px(y) });
    const x0 = ltr ? -W - 30 : innerWidth + 30, x1 = ltr ? innerWidth + 30 : -W - 30, dur = C.lowb ? 900 : 2700;
    const sx = ltr ? 1 : -1;
    sl.animate([{ transform: `translate(${x0}px, 30px) scaleX(${sx}) rotate(${-4 * sx}deg)` }, { transform: `translate(${(x0 + x1) / 2}px, -6px) scaleX(${sx})` }, { transform: `translate(${x1}px, 24px) scaleX(${sx}) rotate(${4 * sx}deg)` }], { duration: dur, easing: 'linear', fill: 'forwards' });
    const t0 = performance.now();
    const trail = setInterval(() => { const k = (performance.now() - t0) / dur; if (k > 1) { clearInterval(trail); return; } const x = x0 + (x1 - x0) * k + (ltr ? W * 0.15 : W * 0.85); fx.sparks(x, y + W * 0.24, 4, { colors: ['#fff59d', '#ffffff', '#ffd54f', '#80deea'], min: 0.3, max: 1.4, g: 0.04 }); }, C.lowb ? 200 : 50);
    let gores = 0, king = null;
    const drops = F.drops || [];
    drops.forEach((d) => {
      const p = at(d.sq);
      const k = Math.min(1, Math.max(0, (p.x - (x0 + (ltr ? W * 0.3 : W * 0.7))) / (x1 - x0)));
      setTimeout(() => {
        const g = mk('pw-gift', '<b></b>', { left: px(p.x), top: px(p.y), width: px(p.s * 0.6), height: px(p.s * 0.6) });
        g.style.setProperty('--g', ['#e53935', '#43a047', '#1e88e5', '#8e24aa', '#fdd835'][Math.floor(Math.random() * 5)]);
        sfx('whoosh');
        const fall = C.lowb ? 120 : 620;
        g.animate([{ transform: `translate(-50%, -50%) translateY(${y + W * 0.25 - p.y}px) rotate(-200deg) scale(.7)` }, { transform: 'translate(-50%, -50%) translateY(0) rotate(0) scale(1)' }], { duration: fall, easing: 'cubic-bezier(.5,0,1,.6)', fill: 'forwards' });
        setTimeout(() => {
          const t = pc(d.sq);
          if (d.k === 'tick') {
            g.classList.add('ticking');
            g.animate([{ transform: 'translate(-50%,-50%) scale(1.25,.7)' }, { transform: 'translate(-50%,-50%) scale(.9,1.12)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 300 });
            sfx('tick'); setTimeout(() => sfx('tick'), 300);
            fx.sparks(p.x, p.y, 8, { colors: ['#fff59d', '#ffffff'], max: 3 });
            return;
          }
          g.remove();
          if (d.k === 'gore') {
            gores++;
            hidePiece(t, { k: [{ transform: tfOf(t), opacity: 1, filter: 'brightness(1)' }, { transform: tfOf(t) + ' scale(1.4)', opacity: 0, filter: 'brightness(3) sepia(1) saturate(8) hue-rotate(-40deg)' }], d: 160 });
            fx.explosion(p.x, p.y, p.s / 30, { debris: ['#e53935', '#43a047', '#fdd835'] });
            gore(p.x, p.y, p.s, 70);
            sfx('boom'); sfx('splat'); quakeScreen(20, 480);
          } else {
            king = d;
            if (t.el) t.el.animate([{ filter: 'none' }, { filter: 'drop-shadow(0 0 12px #ff1744) sepia(1) saturate(5) hue-rotate(-30deg)' }, { filter: 'none' }], { duration: 300, iterations: 3 });
            fx.explosion(p.x, p.y, p.s / 50);
            gore(p.x, p.y, p.s, 40);
            sfx('splat'); quakeScreen(16, 420);
            popTag('INJURED', p, 'blood');
          }
          if (C.haptic) C.haptic('capture');
        }, fall);
      }, (C.lowb ? 0.5 : 1) * k * dur);
    });
    await wait(dur + (C.lowb ? 300 : 900));
    clearInterval(trail);
    const ticks = drops.filter((d) => d.k === 'tick').length;
    if (king) { title('THE KING IS BLEEDING', 'He limps 1 square every 2 turns. Only eating his own pieces heals him.', 'heart', 0); await wait(C.lowb ? 400 : 1900); }
    title(`${gores} SPLATTERED`, ticks ? `${ticks} gift${ticks === 1 ? '' : 's'} still ticking… they blow up in 2 turns` : 'Merry chaos', 'santa', 1200);
    await wait(C.lowb ? 300 : 1200);
    layer.classList.remove('night');
  }

  async function gorilla() {
    const F = C.fx, c = at(F.center), S = c.s * 3.4;
    layer.classList.add('jungle');
    title('GORILLA RAMPAGE', 'Something huge is falling', 'gorilla', 1300);
    sfx('roar');
    const sh = mk('pw-shadow', '', { left: px(c.x), top: px(c.y), width: px(S * 1.1), height: px(S * 0.5) });
    const fall = C.lowb ? 250 : 1250;
    sh.animate([{ transform: 'translate(-50%,-50%) scale(.1)', opacity: 0.1 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0.7 }], { duration: fall, fill: 'forwards', easing: 'ease-in' });
    const g = mk('pw-gorilla', GORILLA, { width: px(S), height: px(S), left: px(c.x - S / 2), top: px(c.y - S * 0.86) });
    setTimeout(() => sfx('whoosh'), fall - 400);
    await g.animate([{ transform: `translateY(${-innerHeight}px) scale(.55) rotate(-8deg)` }, { transform: 'translateY(0) scale(1) rotate(0)' }], { duration: fall, easing: 'cubic-bezier(.6,0,1,.6)', fill: 'forwards' }).finished.catch(() => {});
    sfx('pound'); sfx('boom'); sfx('flash');
    g.animate([{ transform: 'scale(1.18,.78)' }, { transform: 'scale(.95,1.06)' }, { transform: 'scale(1)' }], { duration: 380 });
    flash(0.95, 90, 700); quakeScreen(46, 1800);
    fx.explosion(c.x, c.y, c.s / 22, { debris: ['#4e342e', '#3e2723', '#795548'] });
    fx.debris(c.x, c.y, 40, { colors: ['#4e342e', '#6d4c41', '#3e2723', '#8d6e63'], max: 12 });
    fx.smoke(c.x, c.y + c.s * 0.4, 30, { scale: c.s / 26, rise: 0.004, spread: 6, alpha: 0.85 });
    (F.rings || []).forEach((ring, r) => setTimeout(() => {
      fx.ring(c.x, c.y, c.s * (r + 1.2), { w: 12 - r * 2.5, color: r % 2 ? 'rgba(255,224,178,.9)' : 'rgba(255,255,255,.95)', decay: 0.04 });
      if (r) sfx('boom');
      ring.forEach((x) => {
        const t = pc(x), p = at(x), dx = (p.x - c.x) * 0.6, dy = (p.y - c.y) * 0.6;
        hidePiece(t, { k: [{ transform: tfOf(t), opacity: 1 }, { transform: `${tfOf(t)} translate(${dx}px, ${dy - p.s * 2}px) rotate(${rnd(-540, 540)}deg) scale(1.2)`, opacity: 1, offset: 0.55 }, { transform: `${tfOf(t)} translate(${dx * 1.6}px, ${dy * 1.6 + p.s}px) rotate(${rnd(-900, 900)}deg) scale(.5)`, opacity: 0 }], d: C.lowb ? 200 : 1000, e: 'cubic-bezier(.2,.7,.5,1)' });
        fx.debris(p.x, p.y, 8, { colors: pieceColors(t.color), max: 7 });
        if (!C.lowb) fx.smoke(p.x, p.y, 3, { scale: p.s / 50, fast: true, alpha: 0.7 });
      });
    }, r * (C.lowb ? 40 : 170)));
    await wait(C.lowb ? 300 : 1300);
    // chest pounding
    for (let i = 0; i < (C.lowb ? 1 : 4); i++) { sfx('pound'); g.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06,.96)' }, { transform: 'scale(1)' }], { duration: 180 }); quakeScreen(12, 200); await wait(200); }
    sfx('roar');
    g.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${-innerHeight}px)`, opacity: 1 }], { duration: C.lowb ? 150 : 700, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
    sh.animate([{ opacity: 0.7 }, { opacity: 0 }], { duration: 600, fill: 'forwards' });
    title('FLATTENED', `${C.removed.length} piece${C.removed.length === 1 ? '' : 's'} pounded into the dirt`, 'gorilla', 1200);
    await wait(C.lowb ? 300 : 1200);
    layer.classList.remove('jungle');
  }

  async function pacman() {
    const F = C.fx, path = F.path || [];
    layer.classList.add('arcade');
    title('PAC-MAN', 'READY!', 'arcade', 1200);
    sfx('arcade');
    const pellets = {};
    path.forEach((x, i) => { if (!i) return; const p = at(x); pellets[x] = mk('pw-pellet', '', { left: px(p.x), top: px(p.y) }); });
    (F.eaten || []).forEach((x) => { const t = pc(x); if (t.el) t.el.animate([{ filter: 'none' }, { filter: 'grayscale(1) sepia(1) hue-rotate(190deg) saturate(6) brightness(.9) drop-shadow(0 0 6px #2962ff)' }], { duration: 300, fill: 'forwards' }); });
    await wait(C.lowb ? 150 : 1100);
    const s0 = at(path[0]).s;
    const pm = mk('pw-pac', '<i></i>', { width: px(s0 * 0.9), height: px(s0 * 0.9) });
    let ang = 0, score = 200, total = 0;
    const put = (p, a) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) rotate(${a}rad)`;
    for (let i = 0; i < path.length; i++) {
      const p = at(path[i]), q = i ? at(path[i - 1]) : null;
      const wrap = q && Math.hypot(p.x - q.x, p.y - q.y) > p.s * 1.5;
      if (q && !wrap) ang = Math.atan2(p.y - q.y, p.x - q.x);
      else if (!q && path[1] != null) { const n = at(path[1]); if (Math.hypot(n.x - p.x, n.y - p.y) < p.s * 1.5) ang = Math.atan2(n.y - p.y, n.x - p.x); }
      if (!q || wrap) {
        if (wrap) await pm.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 80, fill: 'forwards' }).finished.catch(() => {});
        pm.animate([{ transform: put(p, ang) + ' scale(.2)', opacity: 0 }, { transform: put(p, ang), opacity: 1 }], { duration: C.lowb ? 60 : 200, fill: 'forwards' });
        await wait(C.lowb ? 60 : 200);
      } else await pm.animate([{ transform: put(q, ang) }, { transform: put(p, ang) }], { duration: C.lowb ? 50 : 240, easing: 'linear', fill: 'forwards' }).finished.catch(() => {});
      if (pellets[path[i]]) pellets[path[i]].remove();
      sfx('waka');
      if ((F.eaten || []).includes(path[i])) {
        const t = pc(path[i]);
        hidePiece(t, { k: [{ opacity: 1, transform: tfOf(t) }, { opacity: 0, transform: tfOf(t) + ' scale(.1)' }], d: 140 });
        popTag(String(score), p, 'arcade'); total += score; score *= 2;
        fx.sparks(p.x, p.y, 20, { colors: ['#ffeb3b', '#2979ff', '#ffffff', '#ff4081'], max: 6 });
        sfx('eat'); quakeScreen(9, 200); flash(0.2, 20, 140, '#ffeb3b');
        if (C.haptic) C.haptic('tick');
      }
    }
    sfx('pacdie');
    pm.animate([{ transform: put(at(path[path.length - 1]), ang), opacity: 1 }, { transform: put(at(path[path.length - 1]), ang + 6) + ' scale(0)', opacity: 0 }], { duration: C.lowb ? 100 : 700, fill: 'forwards' });
    await wait(C.lowb ? 150 : 700);
    title(`${C.removed.length} EATEN`, `SCORE ${total}`, 'arcade', 1100);
    await wait(C.lowb ? 300 : 1100);
    layer.classList.remove('arcade');
  }

  async function laser() {
    const F = C.fx, c = at(F.center), t = pc(F.center);
    layer.classList.add('orbit');
    title('ORBITAL LASER', `Satellite locked on ${C.coord.toUpperCase()}`, 'laser', 1400);
    sfx('lock');
    const ret = mk('pw-ret', '<i></i><i></i><b>LOCK</b>', { left: px(c.x), top: px(c.y), width: px(c.s * 2.1), height: px(c.s * 2.1) });
    ret.animate([{ transform: 'translate(-50%,-50%) scale(3) rotate(0)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1) rotate(270deg)', opacity: 1 }], { duration: C.lowb ? 150 : 1000, fill: 'forwards', easing: 'cubic-bezier(.2,.8,.3,1)' });
    sfx('charge');
    if (!C.lowb) for (let i = 0; i < 16; i++) setTimeout(() => { for (let j = 0; j < 5; j++) { const a = rnd(0, 6.28), d = rnd(c.s * 1.8, c.s * 4); fx.sparks(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 1, { dir: a + Math.PI, spread: 0.05, min: 4, max: 7, g: 0, colors: ['#80deea', '#ffffff', '#18ffff'] }); } }, i * 60);
    await wait(C.lowb ? 150 : 1100);
    ret.remove();
    const beam = mk('pw-orb', '', { left: px(c.x), top: '0px', height: px(c.y), width: px(c.s * 1.1) });
    beam.animate([{ transform: 'translateX(-50%) scaleX(.04)', opacity: 1 }, { transform: 'translateX(-50%) scaleX(1.35)', opacity: 1, offset: 0.15 }, { transform: 'translateX(-50%) scaleX(1)', opacity: 1, offset: 0.8 }, { transform: 'translateX(-50%) scaleX(0)', opacity: 0 }], { duration: C.lowb ? 300 : 1400, fill: 'forwards' });
    sfx('laser'); sfx('boom');
    flash(1, 80, 700, '#e0f7fa');
    hidePiece(t, { k: [{ filter: 'brightness(1)', opacity: 1, transform: tfOf(t) }, { filter: 'brightness(6) drop-shadow(0 0 16px #18ffff)', opacity: 1, offset: 0.25, transform: tfOf(t) }, { filter: 'brightness(0) blur(1px)', opacity: 1, offset: 0.6, transform: tfOf(t) + ' scale(.92)' }, { filter: 'brightness(0) blur(6px)', opacity: 0, transform: tfOf(t) + ' scale(.6) translateY(25%)' }], d: C.lowb ? 200 : 1300 });
    megaBlast(c.x, c.y, c.s / 15, { flash: false, shake: 36, shakeMs: 1400, debris: ['#424242', '#212121', '#80deea'] });
    const cr = mk('pw-crater', '', { left: px(c.x), top: px(c.y), width: px(c.s * 1.15), height: px(c.s * 1.15) });
    cr.animate([{ transform: 'translate(-50%,-50%) scale(0)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 500, fill: 'forwards' });
    if (!C.lowb) { setTimeout(() => fx.debris(c.x, c.y, 26, { colors: ['#616161', '#9e9e9e', '#424242', '#bdbdbd'], max: 4 }), 600); setTimeout(() => fx.smoke(c.x, c.y, 16, { dark: true, scale: c.s / 34, rise: 0.06, spread: 1, stagger: 600 }), 500); }
    (F.splash || []).forEach((x) => setTimeout(() => destroy(pc(x), 0.7), 220));
    await wait(C.lowb ? 300 : 1500);
    title('VAPORISED', `${C.removed.length} piece${C.removed.length === 1 ? '' : 's'} turned to ash · the square is melted`, 'laser', 1100);
    await wait(C.lowb ? 300 : 1100);
    layer.classList.remove('orbit');
  }

  async function airstrike() {
    const F = C.fx;
    const sqs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (F.col ? i * 8 + F.line : F.line * 8 + i));
    title('CARPET BOMBING', F.col ? `File ${'abcdefgh'[F.line].toUpperCase()} · bombs away` : `Rank ${F.line + 1} · bombs away`, 'nuke', 1300);
    sfx('siren');
    await wait(C.lowb ? 100 : 700);
    let p0 = at(sqs[0]), p1 = at(sqs[7]);
    if (Math.random() < 0.5) [p0, p1] = [p1, p0];
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x), ext = p0.s * 2.6 + Math.max(0, (innerWidth - p0.s * 8) / 2) + 30; // enter just off-screen so the jet is visible for nearly the whole run
    const sx = p0.x - Math.cos(ang) * ext, sy = p0.y - Math.sin(ang) * ext, ex = p1.x + Math.cos(ang) * ext, ey = p1.y + Math.sin(ang) * ext;
    const W = p0.s * 2.6, dur = C.lowb ? 500 : 2100;
    const jet = mk('pw-jet', JET, { width: px(W), height: px(W / 3) });
    const shadow = mk('pw-jet shadow', JET, { width: px(W), height: px(W / 3) });
    sfx('jet');
    const path = (ox, oy) => [{ transform: `translate(${sx + ox}px, ${sy + oy}px) translate(-50%,-50%) rotate(${ang}rad)` }, { transform: `translate(${ex + ox}px, ${ey + oy}px) translate(-50%,-50%) rotate(${ang}rad)` }];
    jet.animate(path(0, -p0.s * 0.9), { duration: dur, easing: 'linear', fill: 'forwards' });
    shadow.animate(path(p0.s * 0.4, p0.s * 0.6), { duration: dur, easing: 'linear', fill: 'forwards' });
    const total = Math.hypot(ex - sx, ey - sy);
    F.bombs.forEach((bm) => {
      const p = at(bm.sq);
      const td = Math.max(0, (Math.hypot(p.x - sx, p.y - sy) / total) * dur - 260);
      setTimeout(() => {
        const b = mk('pw-bomb', '', { left: px(p.x), top: px(p.y - p.s * 0.9), width: px(p.s * 0.3), height: px(p.s * 0.48) });
        b.animate([{ transform: 'translate(-50%,-50%) scale(1.5)', opacity: 1 }, { transform: `translate(-50%,-50%) translateY(${p.s * 0.9}px) scale(.55)`, opacity: 1 }], { duration: C.lowb ? 60 : 260, easing: 'ease-in', fill: 'forwards' });
        setTimeout(() => {
          b.remove();
          if (bm.hit) { const t = pc(bm.sq); hidePiece(t, { k: [{ opacity: 1, transform: tfOf(t), filter: 'brightness(5)' }, { opacity: 0, transform: tfOf(t) + ' scale(1.4)', filter: 'brightness(0)' }], d: 200 }); }
          fx.explosion(p.x, p.y, p.s / (bm.hit ? 22 : 30), { debris: bm.hit ? null : ['#3e2723', '#5d4037'] });
          if (!C.lowb) {
            setTimeout(() => fx.explosion(p.x + rnd(-p.s, p.s) * 0.5, p.y + rnd(-p.s, p.s) * 0.5, p.s / 55), 130);
            fx.fire(p.x, p.y, 8, { scale: p.s / 40 });
            setTimeout(() => fx.smoke(p.x, p.y, 8, { dark: true, scale: p.s / 30, rise: 0.04, spread: 1.4, stagger: 500 }), 200);
          }
          sfx('boom'); quakeScreen(18, 380); flash(0.22, 20, 160, '#ffe0b2');
          if (!bm.hit && C.piece[bm.sq]) { const t = pc(bm.sq); if (t.el) t.el.animate([{ translate: '0 0' }, { translate: '0 -20%' }, { translate: '0 0' }], { duration: 400, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
          if (C.haptic) C.haptic('tick');
        }, C.lowb ? 60 : 260);
      }, td);
    });
    await wait(dur + (C.lowb ? 200 : 700));
    flash(0.6, 60, 500);
    const hit = F.bombs.filter((b) => b.hit).length;
    title(hit ? 'TARGETS DOWN' : 'ALL MISSED', `${hit} hit · ${F.bombs.filter((b) => !b.hit && C.piece[b.sq]).length} survived the fire`, 'nuke', 1100);
    await wait(C.lowb ? 300 : 1100);
  }

  function skeleton(t) {
    if (!t.el) return;
    const p = at(t.sq), tf = tfOf(t);
    const xr = 'grayscale(1) invert(1) brightness(1.9) drop-shadow(0 0 8px #82b1ff)';
    hidePiece(t, { k: [{ transform: tf, filter: 'none', opacity: 1 }, { filter: xr, offset: 0.08 }, { filter: 'none', offset: 0.16 }, { filter: xr, offset: 0.24 }, { filter: 'none', offset: 0.32, opacity: 1 }, { filter: xr, offset: 0.4, opacity: 0, transform: tf }, { transform: tf, opacity: 0 }], d: C.lowb ? 200 : 1100 });
    const sk = mk('pw-skel', SKULL, { left: px(p.x), top: px(p.y), width: px(p.s * 0.62), height: px(p.s * 0.8) });
    sk.animate([{ opacity: 0, transform: 'translate(-50%,-50%)' }, { opacity: 0, offset: 0.25 }, { opacity: 1, offset: 0.3, transform: 'translate(-50%,-50%)' }, { opacity: 1, offset: 0.62, transform: 'translate(-50%,-50%)' }, { opacity: 0, transform: 'translate(-50%,-10%) scaleY(.2) scaleX(1.3)', filter: 'blur(2px)' }], { duration: C.lowb ? 300 : 1900, fill: 'forwards' });
    setTimeout(() => { fx.debris(p.x, p.y, 16, { colors: ['#eceff1', '#cfd8dc', '#b0bec5'], max: 5 }); fx.smoke(p.x, p.y + p.s * 0.2, 4, { scale: p.s / 60, fast: true, alpha: 0.6 }); }, C.lowb ? 100 : 1250);
  }
  async function lightning() {
    const F = C.fx;
    layer.classList.add('storm');
    const cl = mk('pw-clouds');
    cl.animate([{ opacity: 0, transform: 'translateY(-30px)' }, { opacity: 1, transform: 'none' }], { duration: 700, fill: 'forwards' });
    title('LIGHTNING STORM', `${(F.bolts || []).length} strikes incoming`, 'bolt', 1300);
    sfx('rain'); sfx('thunder');
    let rain = null;
    if (!C.lowb) rain = setInterval(() => { for (let i = 0; i < 6; i++) fx.sparks(rnd(0, innerWidth), rnd(-20, innerHeight * 0.5), 1, { dir: 1.75, spread: 0.02, min: 9, max: 12, g: 0.3, colors: ['rgba(179,229,252,.7)'] }); }, 40);
    await wait(C.lowb ? 100 : 900);
    for (const [i, b] of (F.bolts || []).entries()) {
      const p = at(b.sq);
      bolt(p.x + rnd(-90, 90), -20, p.x, p.y); bolt(p.x + rnd(-60, 60), -20, p.x, p.y, '#e1f5fe');
      flash(1, 40, 320, '#ffffff');
      sfx('zap'); if (i % 2 === 0) sfx('thunder');
      fx.sparks(p.x, p.y, 36, { colors: ['#ffffff', '#82b1ff', '#e3f2fd'], max: 14, big: true });
      fx.ring(p.x, p.y, p.s * 1.4, { w: 4, color: '#82b1ff', decay: 0.05 });
      fx.smoke(p.x, p.y, 5, { scale: p.s / 40, fast: true });
      quakeScreen(20, 420);
      if (b.hit) skeleton(pc(b.sq));
      if (C.haptic) C.haptic('capture');
      await wait(C.lowb ? 80 : 560);
    }
    await wait(C.lowb ? 200 : 1000);
    clearInterval(rain);
    title('ELECTROCUTED', `${C.removed.length} piece${C.removed.length === 1 ? '' : 's'} fried to the bone`, 'bolt', 1100);
    await wait(C.lowb ? 300 : 1000);
    layer.classList.remove('storm');
  }

  async function tsunami() {
    const F = C.fx, br = C.board.getBoundingClientRect();
    const sdir = Math.sign(at(1).x - at(0).x) * F.dir;
    layer.classList.add('sea');
    title('TSUNAMI', `A wall of water from the ${sdir > 0 ? 'left' : 'right'}`, 'sea', 1300);
    sfx('wave'); sfx('rumble');
    await wait(C.lowb ? 100 : 600);
    const W = br.width * 0.6, H = br.height * 1.35;
    const wv = mk('pw-wave', WAVE, { top: px(br.top - br.height * 0.2), width: px(W), height: px(H) });
    const xa = sdir > 0 ? br.left - W : br.right, xb = sdir > 0 ? br.right + 20 : br.left - W - 20, dur = C.lowb ? 500 : 1900;
    wv.animate([{ transform: `translateX(${xa}px) scaleX(${sdir})` }, { transform: `translateX(${xb}px) scaleX(${sdir})` }], { duration: dur, easing: 'cubic-bezier(.4,.1,.6,1)', fill: 'forwards' });
    quakeScreen(22, dur);
    const t0 = performance.now();
    const front = () => { const k = Math.min(1, (performance.now() - t0) / dur); return xa + (xb - xa) * k + (sdir > 0 ? W : 0); };
    const spray = setInterval(() => { const fxp = front(); for (let i = 0; i < 4; i++) fx.sparks(fxp, rnd(br.top, br.bottom), 3, { colors: ['#e1f5fe', '#81d4fa', '#ffffff'], dir: sdir > 0 ? -0.6 : Math.PI + 0.6, spread: 1, min: 2, max: 8, g: 0.28 }); }, C.lowb ? 200 : 45);
    const when = (x) => Math.max(0, Math.min(1, (sdir > 0 ? x - (br.left) : br.right - x) / br.width)) * dur * 0.85;
    (F.moves || []).forEach(([a, b]) => {
      const t = pc(a), pa = at(a); if (!t.el) return;
      setTimeout(() => { t.el.animate([{ transform: C.tf(a), rotate: '0deg' }, { transform: C.tf(b), rotate: `${sdir * 18}deg`, offset: 0.6 }, { transform: C.tf(b), rotate: '0deg' }], { duration: C.lowb ? 100 : 520, easing: 'cubic-bezier(.2,.8,.3,1)' }); C.moveEl(t.el, b); }, when(pa.x));
    });
    (F.drowned || []).forEach((x) => {
      const t = pc(x), p = at(x);
      setTimeout(() => {
        hidePiece(t, { k: [{ transform: tfOf(t), opacity: 1 }, { transform: `${tfOf(t)} translate(${sdir * 70}%, -10%) rotate(${sdir * 50}deg)`, opacity: 0.9, offset: 0.45 }, { transform: `${tfOf(t)} translate(${sdir * 160}%, 40%) rotate(${sdir * 140}deg) scale(.5)`, opacity: 0 }], d: C.lowb ? 150 : 1000 });
        fx.sparks(p.x, p.y, 14, { colors: ['#e1f5fe', '#b3e5fc'], g: -0.08, min: 0.5, max: 2.5 });
        sfx('splash');
      }, when(p.x));
    });
    await wait(dur + 200);
    clearInterval(spray);
    flash(0.45, 40, 500, '#b3e5fc');
    await wait(C.lowb ? 100 : 500);
    title('WASHED AWAY', `${(F.drowned || []).length} drowned · ${(F.moves || []).length} swept 2 squares`, 'sea', 1200);
    await wait(C.lowb ? 300 : 1200);
    layer.classList.remove('sea');
  }

  async function quake() {
    const F = C.fx, br = C.board.getBoundingClientRect();
    title('EARTHQUAKE', 'Magnitude 9.' + Math.floor(rnd(0, 9)), 'quake', 1500);
    sfx('rumble'); sfx('rumble');
    quakeScreen(36, 2800);
    if (!C.lowb) for (let i = 0; i < 12; i++) setTimeout(() => fx.smoke(br.left + rnd(0, br.width), br.bottom - rnd(0, br.height), 3, { scale: 1.3, rise: 0.01, spread: 3, fast: true, alpha: 0.75 }), i * 150);
    Object.values(C.piece).forEach((t) => { if (t.el && !C.lowb) t.el.animate([{ translate: '0 0' }, { translate: `${rnd(-5, 5)}px ${rnd(-5, 5)}px` }, { translate: `${rnd(-5, 5)}px ${rnd(-5, 5)}px` }, { translate: '0 0' }], { duration: 140, iterations: 14 }); });
    await wait(C.lowb ? 100 : 700);
    const svg = $('.pw-bolts');
    for (let i = 0; i < (C.lowb ? 1 : 4); i++) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const vert = Math.random() < 0.5;
      let x = vert ? rnd(br.left, br.right) : br.left, y = vert ? br.top : rnd(br.top, br.bottom), d = `M${x} ${y}`;
      for (let k = 0; k < 12; k++) { if (vert) { y += br.height / 12; x += rnd(-18, 18); } else { x += br.width / 12; y += rnd(-18, 18); } d += ` L${x.toFixed(1)} ${y.toFixed(1)}`; }
      g.innerHTML = `<path d="${d}" class="crack"/>`;
      svg.appendChild(g); setTimeout(() => g.remove(), 3200);
      sfx('boom');
      await wait(C.lowb ? 0 : 160);
    }
    (F.lava || []).forEach((x, i) => setTimeout(() => {
      const p = at(x);
      const pit = mk('pw-lavapit', '', { left: px(p.x - p.s / 2), top: px(p.y - p.s / 2), width: px(p.s), height: px(p.s) });
      pit.animate([{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 420, fill: 'forwards' });
      fx.fire(p.x, p.y, 12, { scale: p.s / 40 });
      fx.sparks(p.x, p.y, 22, { colors: ['#ff6d00', '#ffab00', '#ffd180'], g: 0.22, max: 7 });
      sfx('boom'); flash(0.25, 20, 200, '#ff6d00');
      if ((F.cracks || []).includes(x)) { const t = pc(x); hidePiece(t, { k: [{ transform: tfOf(t), opacity: 1, filter: 'none' }, { transform: tfOf(t) + ' translateY(8%) rotate(10deg)', opacity: 1, filter: 'sepia(1) saturate(5) hue-rotate(-25deg) brightness(1.3)', offset: 0.4 }, { transform: tfOf(t) + ' translateY(35%) scale(.3) rotate(30deg)', opacity: 0, filter: 'brightness(3) sepia(1) saturate(8)' }], d: 1000 }); setTimeout(() => fx.fire(p.x, p.y, 10, { scale: p.s / 32 }), 400); }
    }, i * (C.lowb ? 40 : 240)));
    await wait((F.lava || []).length * (C.lowb ? 40 : 240) + (C.lowb ? 300 : 1300));
    title('LAVA PITS', `${(F.lava || []).length} squares molten for 3 turns · ${(F.cracks || []).length} fell in · ${(F.moves || []).length} shoved`, 'quake', 1300);
    await wait(C.lowb ? 300 : 1200);
  }

  async function zombie() {
    layer.classList.add('grave');
    title('ZOMBIE OUTBREAK', 'The dead are rising', 'necro', 1500);
    sfx('groan'); sfx('rumble');
    quakeScreen(14, 1600);
    await wait(C.lowb ? 100 : 600);
    for (const a of C.added) {
      const p = at(a.sq);
      fx.debris(p.x, p.y + p.s * 0.3, 16, { colors: ['#3e2723', '#5d4037', '#4e342e'], max: 7 });
      fx.smoke(p.x, p.y + p.s * 0.3, 8, { dark: true, scale: p.s / 50, rise: 0.04, spread: 1.6, stagger: 300 });
      const g = ghost(a.sq, a.color, a.type, 'zrise');
      g.animate([{ clipPath: 'inset(100% 0 0 0)', transform: 'translateY(45%) rotate(-8deg)' }, { clipPath: 'inset(0 0 0 0)', transform: 'translateY(-6%) rotate(6deg)', offset: 0.7 }, { clipPath: 'inset(0 0 0 0)', transform: 'none' }], { duration: C.lowb ? 150 : 1000, fill: 'forwards', easing: 'cubic-bezier(.3,1.3,.5,1)' });
      gore(p.x, p.y, p.s, 22);
      sfx('groan');
      await wait(C.lowb ? 50 : 450);
    }
    if (!C.lowb) for (let i = 0; i < 8; i++) setTimeout(() => { const a = C.added[i % C.added.length], p = at(a.sq); fx.sparks(p.x, p.y, 4, { colors: ['#76ff03', '#b2ff59'], g: -0.08, min: 0.4, max: 1.6 }); }, i * 120);
    await wait(C.lowb ? 300 : 1100);
    title('THEY HUNGER', 'Zombies move on their own every turn. They infect or rip apart whatever they touch.', 'necro', 1700);
    await wait(C.lowb ? 300 : 1700);
    layer.classList.remove('grave');
  }

  function sliceApart(t, ang) {
    if (!t.el) return;
    const p = at(t.sq);
    hidePiece(t);
    const deg = ang * 180 / Math.PI;
    const n = { x: -Math.sin(ang), y: Math.cos(ang) };
    [['inset(0 0 50% 0)', -1], ['inset(50% 0 0 0)', 1]].forEach(([clip, sgn]) => {
      const g = ghost(t.sq, t.color, t.type, 'half');
      g.style.clipPath = clip;
      g.style.rotate = deg + 'deg';
      g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${n.x * sgn * p.s * 0.5}px, ${n.y * sgn * p.s * 0.5 - (sgn < 0 ? p.s * 0.4 : 0)}px) rotate(${sgn * 35}deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${n.x * sgn * p.s * 0.8}px, ${n.y * sgn * p.s * 0.8 + p.s * 0.5}px) rotate(${sgn * 80}deg)`, opacity: 0 }], { duration: C.lowb ? 200 : 1000, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
    });
  }
  async function chainsaw() {
    const F = C.fx, t = pc(F.from), p0 = at(F.from);
    layer.classList.add('red');
    title('CHAINSAW', 'BRRRRRRRRRRRRRR', 'final', 1300);
    sfx('saw');
    const steps = [F.from].concat(F.path || []);
    const pe = at(steps[steps.length - 1]);
    const ang = Math.atan2(at(steps[1]).y - p0.y, at(steps[1]).x - p0.x);
    const saw = mk('pw-saw', SAW, { width: px(p0.s * 1.1), height: px(p0.s * 0.34) });
    const sawAt = (p) => `translate(${p.x + Math.cos(ang) * p.s * 0.45}px, ${p.y + Math.sin(ang) * p.s * 0.45}px) translate(-50%,-50%) rotate(${ang}rad)`;
    saw.style.transform = sawAt(p0);
    if (t.el && !C.lowb) t.el.animate([{ translate: '0 0' }, { translate: '2px -1px' }, { translate: '-2px 1px' }, { translate: '0 0' }], { duration: 70, iterations: 13 });
    if (!C.lowb) for (let i = 0; i < 8; i++) setTimeout(() => fx.sparks(p0.x + Math.cos(ang) * p0.s * 0.7, p0.y + Math.sin(ang) * p0.s * 0.7, 6, { colors: ['#ffd54f', '#ffffff'], dir: ang, spread: 0.8, max: 6 }), i * 110);
    await wait(C.lowb ? 100 : 950);
    const step = C.lowb ? 60 : 200;
    for (let i = 1; i < steps.length; i++) {
      const a = at(steps[i - 1]), b = at(steps[i]);
      if (t.el) t.el.animate([{ transform: C.tf(steps[i - 1]) }, { transform: C.tf(steps[i]) }], { duration: step, easing: 'linear', fill: 'forwards' });
      saw.animate([{ transform: sawAt(a) }, { transform: sawAt(b) }], { duration: step, easing: 'linear', fill: 'forwards' });
      await wait(step * 0.6);
      if ((F.sliced || []).includes(steps[i])) {
        sliceApart(pc(steps[i]), ang + Math.PI / 2);
        gore(b.x, b.y, b.s, 90, ang);
        gore(b.x, b.y, b.s, 30, ang + Math.PI);
        sfx('splat'); quakeScreen(16, 280);
        if (C.haptic) C.haptic('capture');
      }
      await wait(step * 0.4);
    }
    if (t.el) { t.el.getAnimations().forEach((x) => x.cancel()); C.moveEl(t.el, F.to); }
    saw.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' });
    void pe;
    await wait(C.lowb ? 200 : 600);
    title('MASSACRE', `${(F.sliced || []).length} piece${(F.sliced || []).length === 1 ? '' : 's'} sliced in half`, 'final', 1100);
    await wait(C.lowb ? 300 : 1100);
    layer.classList.remove('red');
  }

  async function mines() {
    const F = C.fx, br = C.board.getBoundingClientRect();
    layer.classList.add('radar');
    title('LANDMINES', C.showMines ? '4 mines armed. Only you can see them.' : '4 hidden mines armed. Watch your step.', 'sniper', 1700);
    const R = Math.hypot(br.width, br.height) * 0.75;
    const sw = mk('pw-radar', '', { left: px(br.left + br.width / 2), top: px(br.top + br.height / 2), width: px(R * 2), height: px(R * 2) });
    sw.animate([{ transform: 'translate(-50%,-50%) rotate(0)' }, { transform: 'translate(-50%,-50%) rotate(720deg)' }], { duration: C.lowb ? 400 : 2400, easing: 'linear', fill: 'forwards' });
    for (let i = 0; i < (C.lowb ? 2 : 8); i++) setTimeout(() => sfx('beep'), i * 300);
    for (const x of F.mines || []) {
      await wait(C.lowb ? 50 : 360);
      sfx('lock');
      if (C.showMines) { const p = at(x); const b = mk('pw-blip', '', { left: px(p.x), top: px(p.y), width: px(p.s * 0.5), height: px(p.s * 0.5) }); b.animate([{ transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: 300, fill: 'forwards' }); fx.debris(p.x, p.y, 6, { colors: ['#5d4037', '#3e2723'], max: 3 }); }
    }
    await wait(C.lowb ? 200 : 1100);
    title('ARMED', C.showMines ? 'Stepping on one = massive explosion' : 'Nobody knows where they are…', 'sniper', 1100);
    await wait(C.lowb ? 300 : 1000);
    layer.classList.remove('radar');
  }

  async function flare() {
    const F = C.fx;
    layer.classList.add('solar');
    title('SOLAR FLARE', 'The sun is angry', 'flare', 1400);
    sfx('flare');
    const sun = mk('pw-sun');
    sun.animate([{ transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: C.lowb ? 200 : 1000, fill: 'forwards', easing: 'cubic-bezier(.2,.8,.3,1)' });
    await wait(C.lowb ? 150 : 900);
    flash(1, C.lowb ? 60 : 260, C.lowb ? 300 : 1400, '#fff3e0'); sfx('flash');
    quakeScreen(24, 1700);
    const sqs = []; (F.half || []).forEach((r) => { for (let f = 0; f < 8; f++) sqs.push(r * 8 + f); });
    const pts = sqs.map(at), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), s = pts[0].s;
    const box = { left: Math.min(...xs) - s / 2, top: Math.min(...ys) - s / 2, w: Math.max(...xs) - Math.min(...xs) + s, h: Math.max(...ys) - Math.min(...ys) + s };
    const fs = mk('pw-firestorm', '', { left: px(box.left), top: px(box.top), width: px(box.w), height: px(box.h) });
    fs.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0.25 }], { duration: C.lowb ? 600 : 2600, fill: 'forwards' });
    sfx('fire');
    if (!C.lowb) for (let i = 0; i < 26; i++) setTimeout(() => fx.fire(box.left + rnd(0, box.w), box.top + rnd(0, box.h), 3, { scale: s / 36 }), i * 80);
    (F.burn || []).forEach((x, i) => setTimeout(() => {
      const t = pc(x), p = at(x);
      if (t.el) t.el.animate([{ filter: 'none' }, { filter: 'sepia(1) saturate(4) hue-rotate(-20deg) brightness(1.3) drop-shadow(0 0 10px #ff6d00)' }, { filter: 'none' }], { duration: 400, iterations: 3 });
      fx.fire(p.x, p.y, 14, { scale: p.s / 32 });
      popTag('ON FIRE', p, 'fire');
      sfx('fire');
    }, (C.lowb ? 100 : 700) + i * (C.lowb ? 40 : 220)));
    await wait((C.lowb ? 400 : 1500) + (F.burn || []).length * (C.lowb ? 40 : 220));
    title('BURNING', `${(F.burn || []).length} piece${(F.burn || []).length === 1 ? '' : 's'} on fire. Move them next turn or they turn to ash.`, 'flare', 1700);
    await wait(C.lowb ? 300 : 1600);
    layer.classList.remove('solar');
  }

  // ---- Lasting chaos going off between turns (non-blocking, never steals input) ----------------
  let wl = null, wfx = null, wTag = 0;
  function world(ev, ctx) {
    if (!window.ICFX) return;
    if (!wl) {
      wl = document.createElement('div'); wl.className = 'pw-world';
      wl.innerHTML = '<canvas></canvas><div class="pw-wflash"></div>';
      document.body.appendChild(wl);
      wfx = window.ICFX.attach(wl.querySelector('canvas'), { max: 320 });
      window.addEventListener('resize', () => wfx.resize());
    }
    wfx.lowb = !!ctx.lowb; wfx.resize();
    const S = ctx, P = (sq) => ctx.square(sq), snd = (k) => sfx(k, S);
    const wflash = (op, ms, color) => { const f = wl.querySelector('.pw-wflash'); f.style.background = color || '#fff'; f.animate([{ opacity: op }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); };
    const wshake = (pw, ms) => { if (ctx.lowb) return; const k = []; for (let i = 0; i <= 10; i++) { const d = pw * (1 - i / 10); k.push({ transform: `translate(${rnd(-d, d)}px, ${rnd(-d, d)}px)` }); } (document.querySelector('.board-col') || ctx.board).animate(k, { duration: ms, easing: 'linear' }); };
    const tag = (text, p, cls) => { const t = document.createElement('b'); t.className = 'pw-tag ' + (cls || ''); t.textContent = text; t.style.left = px(p.x); t.style.top = px(p.y - p.s * 0.4); wl.appendChild(t); t.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-80%) scale(1.2)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-150%) scale(1)', opacity: 0 }], { duration: 1100, easing: 'ease-out', fill: 'forwards' }).onfinish = () => t.remove(); };
    const blood = (p, n) => { wfx.sparks(p.x, p.y, n || 40, { colors: BLOOD, flat: true, min: 1.5, max: Math.max(5, p.s / 7), g: 0.32, big: true }); wfx.debris(p.x, p.y, Math.round((n || 40) / 4), { colors: ['#7f0000', '#b71c1c', '#4a0000'], max: Math.max(4, p.s / 9) }); };
    ev.forEach((e, i) => setTimeout(() => {
      const p = P(e.sq);
      switch (e.k) {
        case 'mine': case 'gift':
          wfx.explosion(p.x, p.y, p.s / 18, { debris: e.k === 'gift' ? ['#e53935', '#43a047', '#fdd835'] : ['#3e2723', '#5d4037', '#212121'] });
          setTimeout(() => wfx.explosion(p.x + rnd(-1, 1) * p.s * 0.5, p.y + rnd(-1, 1) * p.s * 0.5, p.s / 40), 120);
          if (!e.king) blood(p, 30);
          wflash(0.9, 700, e.k === 'gift' ? '#fff8e1' : '#ffffff'); wshake(30, 900);
          snd('boom'); snd('boom'); if (ctx.haptic) ctx.haptic('capture');
          tag(e.k === 'mine' ? 'LANDMINE!' : 'SURPRISE!', p, 'boom');
          break;
        case 'burn': wfx.fire(p.x, p.y, 18, { scale: p.s / 30 }); wfx.smoke(p.x, p.y, 8, { dark: true, scale: p.s / 40, rise: 0.05, stagger: 400 }); wfx.debris(p.x, p.y, 12, { colors: ['#616161', '#9e9e9e', '#212121'], max: 4 }); snd('fire'); wflash(0.3, 400, '#ff6d00'); wshake(10, 400); tag('ASH', p, 'fire'); break;
        case 'lava': wfx.fire(p.x, p.y, 14, { scale: p.s / 34 }); wfx.sparks(p.x, p.y, 20, { colors: ['#ff6d00', '#ffab00'], g: 0.2, max: 6 }); snd('splash'); tag('MELTED', p, 'fire'); break;
        case 'vortex': {
          const a = P(e.from);
          for (let k = 0; k <= 6; k++) setTimeout(() => { const x = a.x + (p.x - a.x) * k / 6, y = a.y + (p.y - a.y) * k / 6; wfx.smoke(x, y, 2, { scale: p.s / 50, rise: 0.06, spread: 2.4, fast: true, alpha: 0.7 }); wfx.debris(x, y, 2, { colors: ['#8d6e63', '#a1887f'], max: 5 }); }, k * 60);
          snd('wind');
          if (e.to != null || e.lost) { wshake(12, 500); tag(e.lost ? 'YEET!' : 'WHOOSH', p, 'wind'); }
          break;
        }
        case 'vortexEnd': wfx.smoke(p.x, p.y, 10, { scale: p.s / 40, spread: 3, fast: true, alpha: 0.6 }); break;
        case 'chomp': blood(p, 34); snd('chomp'); setTimeout(() => snd('chomp'), 220); wshake(10, 360); tag(e.healed ? 'HEALED!' : 'CHOMP!', p, e.healed ? 'heal' : 'blood'); if (e.healed) wfx.sparks(p.x, p.y, 24, { colors: ['#69f0ae', '#b9f6ca', '#ffffff'], g: -0.08, max: 4 }); break;
        case 'bite': blood(p, 30); snd('groan'); snd('splat'); wshake(12, 400); tag('BITTEN!', p, 'blood'); break;
        case 'infect': wfx.sparks(p.x, p.y, 26, { colors: ['#76ff03', '#b2ff59', '#33691e'], g: 0.15, max: 5 }); blood(p, 14); snd('groan'); tag('INFECTED', p, 'zombie'); break;
        case 'rip': blood(p, 60); snd('splat'); wshake(14, 400); wflash(0.25, 300, '#d50000'); tag('RIPPED', p, 'blood'); break;
        case 'shamble': if (!ctx.lowb) wfx.smoke(p.x, p.y + p.s * 0.3, 2, { scale: p.s / 70, fast: true, alpha: 0.5 }); break;
        default: break;
      }
    }, i * (ctx.lowb ? 30 : 160)));
    clearTimeout(wTag); wTag = setTimeout(() => { if (wfx) wfx.clear(); }, 6000);
  }

  const PLAYS = { sniper, note, nuke, final, wipe, lightning, airstrike, meteor: meteorShower, quake, blackhole, tornado, mind, clone, necro, kamikaze, roulette, santa, gorilla, pacman, laser, tsunami, zombie, chainsaw, mines, flare };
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
    tmp.splice(0).forEach((e) => e.remove());
    layer.className = 'pw-layer out';
    await wait(260);
    layer.hidden = true; layer.querySelectorAll('.go').forEach(e => e.classList.remove('go'));
    layer.className = 'pw-layer';
    setTimeout(() => { if (layer.hidden) fx.clear(); }, 50);
    busy = false;
  }

  window.ICPowers = { play, world, get busy() { return busy; } };
})();
