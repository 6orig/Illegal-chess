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
    fx.explosion(p.x, p.y, (scale || 1) * p.s / 46, { debris: pieceColors(t.color) });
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

  async function nuke() {
    const c = at(C.center);
    const grid = $('.pw-grid');
    grid.style.left = (c.x - c.s * 1.5) + 'px'; grid.style.top = (c.y - c.s * 1.5) + 'px';
    grid.style.width = grid.style.height = c.s * 3 + 'px';
    grid.dataset.coord = `TARGET ${C.coord.toUpperCase()} · RADIUS 1`;
    grid.classList.add('on');
    layer.classList.add('red');
    title('NUCLEAR OPTION', 'Launch confirmed', 'nuke', 0);
    sfx('siren');
    if (!C.lowb) for (let i = 3; i >= 1; i--) { $('.pw-title small').textContent = `Impact in ${i}…`; sfx('beep'); await wait(330); }
    // Incoming
    const m = $('.pw-missile');
    m.style.left = c.x + 'px'; m.style.top = c.y + 'px';
    sfx('whoosh');
    if (!C.lowb) await m.animate([{ transform: `translate(${innerWidth * 0.3}px, ${-innerHeight}px) rotate(160deg)`, opacity: 1 }, { transform: 'translate(0, 0) rotate(160deg)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.6,0,1,.7)' }).finished.catch(() => {});
    $('.pw-title').classList.remove('show');
    grid.classList.remove('on');
    // Flashbang
    sfx('flash');
    if (C.haptic) C.haptic('capture');
    flash(1, C.lowb ? 60 : 320, C.lowb ? 300 : 1500);
    layer.classList.add('blind');
    shake(22, 1100);
    C.targets.forEach((t) => {
      const p = at(t.sq);
      const tf = t.el ? t.el.style.transform : '';
      hidePiece(t, { k: [{ transform: tf, opacity: 1, filter: 'brightness(8)' }, { transform: tf + ' scale(1.15)', opacity: 0.8, filter: 'brightness(0) blur(1px)', offset: 0.35 }, { transform: tf + ' scale(.6) translateY(-30%)', opacity: 0, filter: 'brightness(0) blur(6px)' }], d: C.lowb ? 150 : 900 });
      setTimeout(() => { fx.smoke(p.x, p.y, 4, { scale: p.s / 50, rise: 0.05 }); fx.sparks(p.x, p.y, 8, { colors: ['#ffccbc', '#ff8a65', '#ffffff'] }); }, 120);
    });
    fx.explosion(c.x, c.y, c.s / 22, { debris: ['#3e2723', '#212121', '#5d4037', '#ff7043'] });
    fx.ring(c.x, c.y, innerWidth * 0.9, { w: 10, color: 'rgba(255,255,255,.9)', decay: 0.022 });
    // Mushroom cloud: a rising fire column, then a cap of smoke
    if (!C.lowb) {
      for (let i = 0; i < 8; i++) setTimeout(() => { fx.fire(c.x, c.y - i * c.s * 0.28, 3, { scale: c.s / 40 }); }, 100 + i * 60);
      setTimeout(() => fx.smoke(c.x, c.y - c.s * 2.2, 26, { scale: c.s / 22, rise: 0.02, spread: 3.2, stagger: 400 }), 450);
      setTimeout(() => fx.smoke(c.x, c.y, 18, { scale: c.s / 30, rise: 0.06, spread: 1, stagger: 600 }), 250);
    }
    sfx('boom');
    await wait(C.lowb ? 300 : 900);
    layer.classList.remove('blind');
    title('VAPORISED', `${C.targets.length} piece${C.targets.length === 1 ? '' : 's'} gone`, 'nuke', 1200);
    await wait(C.lowb ? 300 : 1400);
    layer.classList.remove('red');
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

  const PLAYS = { sniper, note, nuke, final, wipe };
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
    layer.hidden = true;
    layer.className = 'pw-layer';
    setTimeout(() => { if (layer.hidden) fx.clear(); }, 50);
    busy = false;
  }

  window.ICPowers = { play, get busy() { return busy; } };
})();
