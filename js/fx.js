/*
 * illChess FX: a small, fast particle engine for realistic explosions, used by Clash mode and the
 * board powers (Sniper, Death Note, Nuke, Final Strike, Board Wipe).
 *
 *   const fx = ICFX.attach(canvas)        // canvas covers the area you want to draw on
 *   fx.explosion(x, y, scale)             // fireball + rolling smoke + debris + sparks + shockwave
 *   fx.sparks(x, y, n, opts) / fx.smoke(...) / fx.debris(...) / fx.ring(...) / fx.shadow(...)
 *
 * Speed: sprites (fire, smoke, glow) are pre-rendered once and stamped with drawImage, there is a hard
 * particle cap, the loop only runs while something is alive, and `lowb` mode draws a fraction.
 */
(function () {
  'use strict';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  let SPR = null;

  function sprite(size, stops) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }
  function sprites() {
    if (SPR) return SPR;
    SPR = {
      fire: sprite(64, [[0, 'rgba(255,255,240,1)'], [0.18, 'rgba(255,236,150,.95)'], [0.4, 'rgba(255,150,40,.75)'], [0.7, 'rgba(220,60,10,.35)'], [1, 'rgba(120,20,0,0)']]),
      smoke: sprite(64, [[0, 'rgba(70,64,60,.55)'], [0.45, 'rgba(55,50,48,.38)'], [0.8, 'rgba(40,36,34,.12)'], [1, 'rgba(30,28,26,0)']]),
      dark: sprite(64, [[0, 'rgba(20,6,30,.85)'], [0.5, 'rgba(40,10,60,.45)'], [1, 'rgba(10,0,20,0)']]),
      glow: sprite(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']]),
    };
    return SPR;
  }

  function attach(canvas, opts) {
    opts = opts || {};
    const cx = canvas.getContext('2d');
    const S = sprites();
    const MAX = opts.max || 420;
    let parts = [], raf = 0, W = 0, H = 0, lowb = !!opts.lowb, floor = null;

    function size() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(lowb ? 1 : 2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();
    const room = (n) => Math.max(0, Math.min(lowb ? Math.ceil(n / 4) : n, MAX - parts.length));
    const add = (p) => { parts.push(p); };

    function loop() {
      if (raf) return;
      let last = performance.now();
      const step = (t) => {
        raf = 0;
        const dt = Math.max(0, Math.min(2.5, (t - last) / 16.67)); last = Math.max(last, t); // frame-rate independent
        cx.clearRect(0, 0, W, H);
        // Pass 1: smoke / shadow (normal blending, drawn under the fire)
        cx.globalCompositeOperation = 'source-over';
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          if (p.delay > 0) { p.delay -= dt * 16.67; continue; }
          p.life -= p.decay * dt;
          if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
          if (p.k === 'smoke' || p.k === 'dark') {
            p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(0.97, dt); p.vy = p.vy * Math.pow(0.97, dt) - p.rise * dt;
            p.r += p.grow * dt;
            cx.globalAlpha = Math.min(1, p.life * 1.6) * p.a;
            if (p.r > 0) cx.drawImage(p.k === 'dark' ? S.dark : S.smoke, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
          } else if (p.k === 'drop') { // blood & water: opaque droplets, never additive (no pink blowout)
            p.vy += p.g * dt; p.vx *= Math.pow(0.97, dt); p.vy *= Math.pow(0.97, dt);
            p.x += p.vx * dt; p.y += p.vy * dt;
            if (floor != null && p.y > floor && p.vy > 0) { p.y = floor; p.vy = 0; p.vx *= 0.3; }
            cx.globalAlpha = Math.min(1, p.life * 2);
            cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.s, 0, TAU); cx.fill();
          } else if (p.k === 'debris') {
            p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
            if (floor != null && p.y > floor && p.vy > 0) { p.y = floor; p.vy *= -0.35; p.vx *= 0.6; p.vr *= 0.5; }
            cx.globalAlpha = Math.min(1, p.life * 2);
            cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot);
            cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s * 0.35, p.s, p.s * 0.7);
            cx.restore();
          }
        }
        // Pass 2: fire, glow, sparks, rings (additive light)
        cx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (p.delay > 0) continue;
          if (p.k === 'fire') {
            p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(0.92, dt); p.vy = p.vy * Math.pow(0.92, dt) - p.rise * dt;
            p.r += p.grow * dt;
            cx.globalAlpha = Math.min(1, p.life * 1.3);
            cx.drawImage(S.fire, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
          } else if (p.k === 'glow') {
            p.r += p.grow * dt;
            cx.globalAlpha = p.life * p.a;
            cx.drawImage(S.glow, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
          } else if (p.k === 'spark') {
            p.vy += p.g * dt; p.vx *= Math.pow(0.97, dt); p.vy *= Math.pow(0.97, dt);
            p.x += p.vx * dt; p.y += p.vy * dt;
            cx.globalAlpha = Math.min(1, p.life * 1.5);
            cx.strokeStyle = p.c; cx.lineWidth = p.s; cx.lineCap = 'round';
            cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * p.len, p.y - p.vy * p.len); cx.stroke();
          } else if (p.k === 'ring') {
            p.r += (p.max - p.r) * 0.12 * dt;
            cx.globalAlpha = p.life * 0.9;
            cx.strokeStyle = p.c; cx.lineWidth = Math.max(0.5, p.w * p.life);
            cx.beginPath(); cx.arc(p.x, p.y, Math.max(0, p.r), 0, TAU); cx.stroke();
          }
        }
        cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
        if (parts.length) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }

    const api = {
      resize: size,
      set lowb(v) { lowb = !!v; },
      set floor(v) { floor = v; },
      get count() { return parts.length; },
      clear() { parts = []; if (raf) cancelAnimationFrame(raf); raf = 0; cx.clearRect(0, 0, W, H); },
      sparks(x, y, n, o) {
        o = o || {};
        const cols = o.colors || ['#fff8e1', '#ffe082', '#ffb300', '#ff6f00'];
        for (let i = 0, m = room(n); i < m; i++) {
          const a = o.dir != null ? o.dir + rnd(-(o.spread || 0.9), o.spread || 0.9) : rnd(0, TAU), sp = rnd(o.min || 2, o.max || 10);
          add({ k: o.flat ? 'drop' : 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: o.g == null ? 0.18 : o.g, life: 1, decay: rnd(0.018, 0.045), s: rnd(1, o.big ? 3.4 : 2.2), len: rnd(1.6, 3), c: cols[i % cols.length], delay: o.delay || 0 });
        }
        loop();
      },
      smoke(x, y, n, o) {
        o = o || {};
        for (let i = 0, m = room(n); i < m; i++) {
          const a = rnd(0, TAU), sp = rnd(0.2, o.spread || 2.2);
          add({ k: o.dark ? 'dark' : 'smoke', x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, rise: o.rise == null ? 0.03 : o.rise, r: rnd(6, 14) * (o.scale || 1), grow: rnd(0.35, 0.9) * (o.scale || 1), life: 1, decay: rnd(0.006, 0.012) * (o.fast ? 2 : 1), a: o.alpha || 1, delay: (o.delay || 0) + rnd(0, o.stagger || 0) });
        }
        loop();
      },
      fire(x, y, n, o) {
        o = o || {};
        const s = o.scale || 1;
        for (let i = 0, m = room(n); i < m; i++) {
          const a = rnd(0, TAU), sp = rnd(0.5, 4.5) * s;
          add({ k: 'fire', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rise: 0.05, r: rnd(8, 18) * s, grow: rnd(0.4, 1.2) * s, life: 1, decay: rnd(0.025, 0.05), delay: rnd(0, 60) });
        }
        loop();
      },
      debris(x, y, n, o) {
        o = o || {};
        const cols = o.colors || ['#3e2723', '#5d4037', '#212121', '#795548'];
        for (let i = 0, m = room(n); i < m; i++) {
          const a = o.dir != null ? o.dir + rnd(-0.8, 0.8) : rnd(-Math.PI * 0.95, -Math.PI * 0.05), sp = rnd(3, o.max || 11);
          add({ k: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.32, rot: rnd(0, TAU), vr: rnd(-0.4, 0.4), s: rnd(2.5, o.size || 7), c: cols[i % cols.length], life: 1, decay: rnd(0.008, 0.016) });
        }
        loop();
      },
      ring(x, y, max, o) {
        o = o || {};
        add({ k: 'ring', x, y, r: o.r0 || 4, max, w: o.w || 6, c: o.color || '#ffffff', life: 1, decay: o.decay || 0.03, delay: o.delay || 0 });
        loop();
      },
      glow(x, y, r, o) {
        o = o || {};
        add({ k: 'glow', x, y, r, grow: o.grow == null ? 2 : o.grow, a: o.alpha || 1, life: 1, decay: o.decay || 0.06, delay: o.delay || 0 });
        loop();
      },
      /** A full explosion: flash, fireball, sparks, debris, shockwave, then rolling smoke. */
      explosion(x, y, scale, o) {
        o = o || {};
        const s = (scale || 1) * 1.45; // 2.8: everything is bigger
        const n = (v) => Math.round(Math.min(v * Math.sqrt(s), v * 3));
        api.glow(x, y, 40 * s, { grow: 12 * s, decay: 0.06 });
        api.fire(x, y, n(24), { scale: s });
        api.fire(x + 10 * s, y - 6 * s, n(8), { scale: s * 0.7 });
        api.sparks(x, y, n(46), { max: 16 * Math.sqrt(s), big: true, colors: o.sparkColors });
        api.debris(x, y, n(16), { colors: o.debris, max: 11 * Math.sqrt(s) });
        api.ring(x, y, 110 * s, { w: 6 * Math.sqrt(s), color: 'rgba(255,240,200,.95)', decay: 0.035 });
        api.ring(x, y, 190 * s, { w: 3, color: 'rgba(255,255,255,.55)', decay: 0.03, delay: 60 });
        api.smoke(x, y - 4 * s, n(20), { scale: s, delay: 120, stagger: 260, spread: 2.8 });
      },
      /** A piece dissolving into dark mist (Death Note). */
      shadow(x, y, size) {
        api.smoke(x, y, 22, { dark: true, scale: size / 40, rise: 0.06, spread: 0.9, stagger: 500 });
        api.sparks(x, y, 18, { colors: ['#b388ff', '#7c4dff', '#311b92'], g: -0.04, min: 0.4, max: 2.2 });
      },
    };
    return api;
  }

  window.ICFX = { attach };
})();
