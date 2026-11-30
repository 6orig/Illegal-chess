/*
 * Liquid Glass v3 - physically based refraction for the web.
 *
 * How Apple's Liquid Glass bends light (approximated here):
 *   1. The glass is a slab whose edge (the "bezel") curves down like a squircle.
 *   2. Light coming from behind is bent by Snell's law (n1 sin θ1 = n2 sin θ2, glass IOR ≈ 1.5)
 *      wherever the surface is sloped, so the background near the rim appears pulled inwards
 *      and squeezed, while the flat centre shows it undistorted.
 *   3. Different wavelengths bend by slightly different amounts (dispersion), so red, green and
 *      blue land in slightly different places: chromatic aberration along the rim.
 *   4. A specular highlight runs around the rim, brightest where it faces the light.
 *
 * For every glass element we bake a displacement map at its exact size:
 *   rounded-rect signed distance field -> distance into the bezel -> 1D refraction profile
 *   (ray traced through the squircle surface with Snell's law) -> 2D vector field (R = dx, G = dy).
 * It is applied with an SVG filter as `backdrop-filter: url(#…)`: three feDisplacementMap passes
 * with slightly different strengths (R < G < B) are split into their colour channels and added back
 * together, then a baked specular rim is screened on top. Chromium / Android WebView only;
 * other engines keep the frosted CSS fallback.
 */
(function () {
  'use strict';
  const root = document.documentElement;
  const NS = 'http://www.w3.org/2000/svg';
  const IOR = 1.5;
  const SAMPLES = 128;
  const TARGETS = [
    // selector, options
    ['#navbar', { bezel: 18, shift: 13, ca: 0.07, thick: 1, blur: 2.4 }],
    ['.nav-pill', { bezel: 0.34, shift: 8, ca: 0.12, thick: 1.2, lens: true }],
    ['.home-online', { bezel: 22, shift: 12, ca: 0.06, thick: 1, blur: 1.6 }],
    ['.variant-chip', { bezel: 14, shift: 9, ca: 0.06, thick: 1, blur: 1.6 }],
    // Only a few big surfaces get the real refraction filter: every SVG backdrop filter is re-run on
    // the GPU whenever anything behind it moves, so many of them make phones lag. Everything else uses
    // the cheap CSS glass skin (tint + rim light + reflection).
    ['.home-card', { bezel: 20, shift: 11, ca: 0.05, thick: 1, blur: 2 }],
  ];
  const MAX_AREA = 90000; // keep big surfaces on the cheap frosted path

  let svg = null, n = 0;
  const live = new Map(); // element -> { id, w, h, r, filter }
  let enabled = false;

  // Surface height of a convex squircle bezel, x: 0 at the outer edge -> 1 where the flat top starts.
  const height = (x) => Math.pow(1 - Math.pow(1 - x, 4), 0.25);

  // 1D refraction profile: how far a vertical ray is bent sideways after passing the curved surface.
  const PROFILES = new Map();
  function profile(thick) {
    const key = thick.toFixed(2);
    if (PROFILES.has(key)) return PROFILES.get(key);
    const out = new Float32Array(SAMPLES + 1);
    let max = 0;
    for (let i = 0; i <= SAMPLES; i++) {
      const x = Math.min(0.999, Math.max(0.001, i / SAMPLES));
      const dx = 0.001;
      const slope = (height(Math.min(1, x + dx)) - height(Math.max(0, x - dx))) / (2 * dx) * thick;
      const theta = Math.atan(slope); // angle between the surface normal and the ray
      const phi = Math.asin(Math.sin(theta) / IOR); // Snell's law
      const d = Math.tan(theta - phi) * (0.25 + height(x)); // lateral shift through the slab
      out[i] = d;
      if (Math.abs(d) > max) max = Math.abs(d);
    }
    for (let i = 0; i <= SAMPLES; i++) out[i] /= max || 1;
    PROFILES.set(key, out);
    return out;
  }

  function radiusOf(el, w, h) {
    const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    return Math.min(r, w / 2, h / 2);
  }

  /** Bake the vector field + specular rim for a w×h rounded rect. */
  const BAKED = new Map();
  function bake(w, h, r, o) {
    // The maps are smooth, so they are baked at half size (4× less work) and stretched by feImage.
    const key = [Math.round(w), Math.round(h), Math.round(r), o.bezel, o.thick, !!o.lens, o.mag || 0].join(':');
    if (BAKED.has(key)) return BAKED.get(key);
    const out = bakeRaw(w / 2, h / 2, r / 2, { ...o, bezel: o.bezel < 1 ? o.bezel : o.bezel / 2 });
    out.W = Math.max(2, Math.round(w)); out.H = Math.max(2, Math.round(h));
    if (BAKED.size > 40) BAKED.clear();
    BAKED.set(key, out);
    return out;
  }
  function bakeRaw(w, h, r, o) {
    const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
    const bezel = o.bezel < 1 ? Math.min(W, H) * o.bezel : Math.min(o.bezel, Math.min(W, H) / 2);
    const prof = profile(o.thick);
    const map = document.createElement('canvas');
    map.width = W; map.height = H;
    const spec = document.createElement('canvas');
    spec.width = W; spec.height = H;
    const mctx = map.getContext('2d', { willReadFrequently: true }), sctx = spec.getContext('2d', { willReadFrequently: true });
    const md = mctx.createImageData(W, H), sd = sctx.createImageData(W, H);
    const M = md.data, S = sd.data;
    const cx = W / 2, cy = H / 2, hx = W / 2 - r, hy = H / 2 - r;
    const lx = Math.cos(-Math.PI / 3), ly = Math.sin(-Math.PI / 3); // light from the upper left, 60°
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const px = x + 0.5 - cx, py = y + 0.5 - cy;
        const ax = Math.abs(px), ay = Math.abs(py);
        const qx = ax - hx, qy = ay - hy;
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        const sdist = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r; // < 0 inside
        const d = -sdist;
        const i = (y * W + x) * 4;
        let nx = 0, ny = 0;
        if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; nx = qx / l; ny = qy / l; }
        else if (qx > qy) nx = 1; else ny = 1;
        nx *= Math.sign(px) || 1; ny *= Math.sign(py) || 1;
        let vx = 0, vy = 0;
        if (d > 0 && d < bezel) {
          const t = d / bezel;
          const mag = prof[Math.round(t * SAMPLES)];
          vx = -nx * mag; vy = -ny * mag; // sample from further inside: light bends towards the centre
        }
        if (o.lens && d > 0) {
          // magnifying pre-pass: the lens samples a slightly smaller area around its centre (≈1.1×)
          const mg = o.mag != null ? o.mag : 0.4;
          vx = Math.max(-1, Math.min(1, vx - (px / cx) * mg));
          vy = Math.max(-1, Math.min(1, vy - (py / cy) * mg));
        }
        M[i] = Math.round(128 + vx * 127);
        M[i + 1] = Math.round(128 + vy * 127);
        M[i + 2] = 128;
        M[i + 3] = 255;
        // Specular rim: a thin bright line along the edge, strongest where it faces the light
        // (and a weaker one on the opposite side, like light bouncing inside the glass).
        if (d > 0 && d < 3) {
          const facing = nx * lx + ny * ly;
          const k = Math.pow(Math.abs(facing), 1.6) * (facing > 0 ? 1 : 0.45);
          const edge = d < 1.2 ? 1 : 1 - (d - 1.2) / 1.8;
          const a = Math.max(0, Math.min(1, k * edge));
          S[i] = S[i + 1] = S[i + 2] = 255;
          S[i + 3] = Math.round(a * 235);
        } else if (d > 0 && d < bezel * 0.9) {
          // soft inner glow where the bezel curves
          const t = d / (bezel * 0.9);
          const facing = nx * lx + ny * ly;
          const a = (1 - t) * (1 - t) * Math.max(0, facing) * 0.18;
          S[i] = S[i + 1] = S[i + 2] = 255;
          S[i + 3] = Math.round(a * 255);
        }
      }
    }
    mctx.putImageData(md, 0, 0);
    sctx.putImageData(sd, 0, 0);
    return { map: map.toDataURL(), spec: spec.toDataURL(), W, H };
  }

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function ensureSvg() {
    if (svg) return svg;
    svg = el('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute;width:0;height:0;pointer-events:none' });
    document.body.appendChild(svg);
    return svg;
  }

  /** Build the filter graph: blur -> 3 dispersed refraction passes -> recombine -> saturate -> specular. */
  function buildFilter(id, baked, o) {
    const f = el('filter', { id, x: 0, y: 0, width: baked.W, height: baked.H, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
    const S = o.shift * 2; // feDisplacementMap moves by scale * (C - 0.5), so 2× the wanted pixels
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: o.blur != null ? o.blur : o.lens ? 0.3 : 0.6, result: 'src' }, f);
    el('feImage', { href: baked.map, x: 0, y: 0, width: baked.W, height: baked.H, preserveAspectRatio: 'none', result: 'map' }, f);
    const ch = [['r', 1 - o.ca, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'], ['g', 1, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'], ['b', 1 + o.ca, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']];
    for (const [c, k, m] of ch) {
      el('feDisplacementMap', { in: 'src', in2: 'map', scale: (S * k).toFixed(2), xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' + c }, f);
      el('feColorMatrix', { in: 'd' + c, type: 'matrix', values: m, result: c }, f);
    }
    el('feBlend', { in: 'r', in2: 'g', mode: 'screen', result: 'rg' }, f);
    el('feBlend', { in: 'rg', in2: 'b', mode: 'screen', result: 'rgb' }, f);
    el('feColorMatrix', { in: 'rgb', type: 'saturate', values: o.lens ? 1.35 : 1.25, result: 'sat' }, f);
    el('feImage', { href: baked.spec, x: 0, y: 0, width: baked.W, height: baked.H, preserveAspectRatio: 'none', result: 'spec' }, f);
    el('feBlend', { in: 'spec', in2: 'sat', mode: 'screen' }, f);
    return f;
  }

  function apply(target, o) {
    const r = target.getBoundingClientRect();
    const w = target.offsetWidth || r.width, h = target.offsetHeight || r.height;
    if (w < 8 || h < 8 || w * h > MAX_AREA) { clear(target); return; }
    const rad = radiusOf(target, w, h);
    const cur = live.get(target);
    if (cur && Math.abs(cur.w - w) < 1 && Math.abs(cur.h - h) < 1 && Math.abs(cur.r - rad) < 1 && cur.o.shift === o.shift) return;
    const id = cur ? cur.id : 'lq' + (n++);
    const baked = bake(w, h, rad, o);
    const f = buildFilter(id, baked, o);
    if (cur && cur.filter) cur.filter.replaceWith(f); else ensureSvg().appendChild(f);
    live.set(target, { id, w, h, r: rad, filter: f, o });
    target.classList.add('lq');
    target.style.setProperty('--lq', `url(#${id})`);
  }

  function clear(target) {
    const cur = live.get(target);
    if (cur && cur.filter) cur.filter.remove();
    live.delete(target);
    target.classList.remove('lq');
    target.style.removeProperty('--lq');
  }

  const supported = (() => {
    // backdrop-filter: url() only renders in Chromium (Android WebView, Chrome, Edge).
    const ua = navigator.userAgent;
    return /Chrome\/|Chromium|wv\)/.test(ua) && !/Edg\/1[0-7]\d\./.test(ua) && CSS.supports && (CSS.supports('backdrop-filter', 'url(#a)') || CSS.supports('-webkit-backdrop-filter', 'url(#a)'));
  })();

  let ro = null, pend = false;
  function scan() {
    pend = false;
    const want = supported && root.classList.contains('liquid') && !root.classList.contains('lite') && !root.classList.contains('saver');
    if (!want) { if (enabled) { [...live.keys()].forEach(clear); enabled = false; } root.classList.remove('lq-on'); return; }
    enabled = true;
    root.classList.add('lq-on');
    // The bar circle's refraction strength is user-tunable (0–250%).
    const k = Math.max(0, Number(root.dataset.lensRefr || 100) / 100);
    for (const [sel, o0] of TARGETS) document.querySelectorAll(sel).forEach((t) => {
      const o = o0.lens ? { ...o0, shift: +(o0.shift * k).toFixed(2), ca: +(o0.ca * Math.min(k, 1.8)).toFixed(3), mag: +(0.4 * Math.min(k, 2)).toFixed(2) } : o0;
      if (!t.offsetParent && getComputedStyle(t).position !== 'fixed') return;
      apply(t, o);
      if (ro && !t._lqObs) { ro.observe(t); t._lqObs = true; }
    });
  }
  let schedT = 0;
  const schedule = () => { if (pend) return; clearTimeout(schedT); schedT = setTimeout(() => { if (!pend) { pend = true; requestAnimationFrame(scan); } }, 220); };

  function init() {
    if (typeof ResizeObserver !== 'undefined') ro = new ResizeObserver(schedule);
    new MutationObserver(schedule).observe(root, { attributes: true, attributeFilter: ['class', 'data-design', 'data-lens-refr'] });
    window.addEventListener('resize', schedule);
    document.addEventListener('visibilitychange', schedule);
    // Elements that appear later (home screen, game panel) are picked up on taps.
    document.addEventListener('click', () => setTimeout(schedule, 450), true);
    schedule();
    setTimeout(schedule, 800);
  }

  // Reflections: the specular sheen on Apple glass follows scrolling and the phone's tilt.
  (function reflections() {
    // Tilt only (no scroll hook) and at most ~8 updates a second: changing a variable on <html>
    // restyles the whole page, so it must stay rare.
    let tilt = 0, shown = 0, t0 = 0;
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null || root.dataset.design !== 'apple' || root.classList.contains('lite') || root.classList.contains('saver')) return;
      tilt = Math.max(-0.5, Math.min(0.5, e.gamma / 70));
      const now = performance.now();
      if (now - t0 < 120 || Math.abs(tilt - shown) < 0.04) return;
      t0 = now; shown = tilt;
      root.style.setProperty('--refl', tilt.toFixed(2));
    }, { passive: true });
  })();

  window.LiquidGlass = { refresh: schedule, supported, bake, profile };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
