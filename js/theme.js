/*
 * Material You theming for Illegal Chess.
 * Generates a full Material 3 colour scheme (via material-color-utilities) from a
 * seed colour: the phone's wallpaper colour on Android 12+, or one the user picks.
 */
(function () {
  'use strict';

  const SEEDS = [
    { id: 'dynamic', name: 'Wallpaper' },
    { id: 'green', name: 'Chess green', hex: '#6b9a3a' },
    { id: 'teal', name: 'Teal', hex: '#1f8a83' },
    { id: 'blue', name: 'Blue', hex: '#4169e1' },
    { id: 'violet', name: 'Violet', hex: '#7b5cd6' },
    { id: 'pink', name: 'Pink', hex: '#c2417a' },
    { id: 'red', name: 'Red', hex: '#c0392b' },
    { id: 'orange', name: 'Orange', hex: '#e07b24' },
    { id: 'gold', name: 'Gold', hex: '#b8962e' },
  ];
  const KEY = 'illegalchess-theme';
  const bridge = window.AndroidBridge || null;
  const DEFAULTS = { mode: 'system', seed: 'dynamic', board: 'you', motion: true, glass: true, look: 'auto', design: 'material', perf: 'auto', icon: 'green', bar: 'full', lensSize: 112, lensWidth: 118, lensRefr: 100 };
  // Board palettes (light square, dark square). 'you' follows the app colour; 'glass' is translucent.
  const BOARDS = [
    { id: 'you', name: 'Match app' },
    { id: 'classic', name: 'Tournament', l: '#ebecd0', d: '#739552' },
    { id: 'wood', name: 'Walnut', l: '#f0d9b5', d: '#b58863' },
    { id: 'ice', name: 'Ice', l: '#dee3e6', d: '#8ca2ad' },
    { id: 'purple', name: 'Amethyst', l: '#e8e0f5', d: '#8e6fc1' },
    { id: 'coral', name: 'Coral', l: '#fbe3d6', d: '#e07a5f' },
    { id: 'night', name: 'Midnight', l: '#4b5363', d: '#232833' },
    { id: 'mono', name: 'Mono', l: '#e9e9e9', d: '#8a8a8a' },
    { id: 'glass', name: 'Glass' },
    { id: 'tx-maple', name: 'Maple', l: '#f2d7a6', d: '#a8653a', img: 'boards/maple.jpg' },
    { id: 'tx-marble', name: 'Marble', l: '#ececec', d: '#5f8576', img: 'boards/marble.jpg' },
    { id: 'tx-slate', name: 'Slate', l: '#a9adb1', d: '#5d6064', img: 'boards/slate.jpg' },
    { id: 'tx-leather', name: 'Leather', l: '#d8b48c', d: '#7a4520', img: 'boards/leather.jpg' },
    { id: 'tx-felt', name: 'Felt', l: '#e3d8c2', d: '#3f7d4c', img: 'boards/felt.jpg' },
    { id: 'tx-metal', name: 'Steel', l: '#d4d6d8', d: '#5b6578', img: 'boards/metal.jpg' },
  ];
  const DESIGNS = [
    { id: 'material', name: 'Material You', by: 'Google' },
    { id: 'apple', name: 'Liquid Glass', by: 'Apple' },
    { id: 'oneui', name: 'One UI', by: 'Samsung' },
    { id: 'fluent', name: 'Fluent', by: 'Microsoft' },
    { id: 'nothing', name: 'Glyph', by: 'Nothing' },
  ];
  // Each design brings its own material: Apple = liquid glass, Fluent = acrylic, the others are solid.
  const DESIGN_LOOK = { apple: 'liquid', fluent: 'frosted', material: 'off', oneui: 'off', nothing: 'off' };
  // Surfaces per design (light, dark). Material You uses the generated scheme as is.
  const N = (o) => o;
  const SURFACES = {
    apple: [N({ surface: '#f2f2f7', lowest: '#ffffff', low: '#ffffff', mid: '#f7f7fa', high: '#ececf1', highest: '#e3e3e8', on: '#000000', onv: '#6c6c70', outline: '#c6c6c8', outlinev: '#d8d8dc' }),
            N({ surface: '#000000', lowest: '#000000', low: '#1c1c1e', mid: '#1c1c1e', high: '#2c2c2e', highest: '#3a3a3c', on: '#ffffff', onv: '#98989f', outline: '#48484a', outlinev: '#38383a' })],
    oneui: [N({ surface: '#f6f6f6', lowest: '#ffffff', low: '#fcfcfc', mid: '#ffffff', high: '#efeff1', highest: '#e6e6e9', on: '#010101', onv: '#6b6b6f', outline: '#c9c9cc', outlinev: '#e2e2e5' }),
            N({ surface: '#010101', lowest: '#000000', low: '#171717', mid: '#1e1e1e', high: '#262626', highest: '#303030', on: '#fafafa', onv: '#9c9c9f', outline: '#4a4a4c', outlinev: '#2c2c2e' })],
    fluent: [N({ surface: '#f3f3f3', lowest: '#ffffff', low: '#fbfbfb', mid: '#f9f9f9', high: '#efefef', highest: '#e5e5e5', on: '#1a1a1a', onv: '#5f5f5f', outline: '#c4c4c4', outlinev: '#e0e0e0' }),
             N({ surface: '#202020', lowest: '#1c1c1c', low: '#2b2b2b', mid: '#2d2d2d', high: '#323232', highest: '#3a3a3a', on: '#ffffff', onv: '#c5c5c5', outline: '#5c5c5c', outlinev: '#3d3d3d' })],
    nothing: [N({ surface: '#f2f2f2', lowest: '#ffffff', low: '#ffffff', mid: '#e9e9e9', high: '#e1e1e1', highest: '#d6d6d6', on: '#000000', onv: '#5c5c5c', outline: '#8c8c8c', outlinev: '#cfcfcf' }),
              N({ surface: '#000000', lowest: '#000000', low: '#0f0f0f', mid: '#151515', high: '#1d1d1d', highest: '#272727', on: '#ffffff', onv: '#a3a3a3', outline: '#5a5a5a', outlinev: '#2b2b2b' })],
  };
  /** Time of day on this phone (its own time zone): night, morning, day or evening. */
  function timeOfDay(d) {
    const h = (d || new Date()).getHours();
    if (h >= 20 || h < 6) return 'night';
    if (h < 10) return 'morning';
    if (h < 17) return 'day';
    return 'evening';
  }
  const weakDevice = () => (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 2;
  let state = { ...DEFAULTS };
  try { state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) { /* ignore */ }
  if (state.v !== 3) { state.look = 'auto'; if (state.glass === false) state.glass = true; state.v = 3; } // 2.1: the material now follows the design

  const root0 = () => document.documentElement;
  const listeners = [];

  // Frame-rate governor: if the phone keeps dropping frames, switch the heaviest effects off
  // (real glass refraction, moving backgrounds; on Auto also everything Lite turns off). Remembered.
  (function governor() {
    const root = document.documentElement;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('illegalchess-perfgov') || '{}'); } catch (_) { saved = {}; }
    const applySaver = () => {
      try { saved = JSON.parse(localStorage.getItem('illegalchess-perfgov') || '{}'); } catch (_) { saved = {}; }
      root.classList.toggle('saver', !!saved.saver && state.perf !== 'ultra');
      if (saved.lite && state.perf === 'auto') root.classList.add('lite');
    };
    window.__icApplySaver = applySaver;
    let frames = 0, slow = 0, last = 0, bad = 0, winStart = 0, interacting = 0;
    window.addEventListener('pointerdown', () => { interacting = performance.now(); }, { passive: true, capture: true });
    window.addEventListener('scroll', () => { interacting = performance.now(); }, { passive: true, capture: true });
    function tick(t) {
      if (document.hidden) { last = 0; requestAnimationFrame(tick); return; }
      if (last) { const dt = t - last; frames++; if (dt > 34) slow++; }
      last = t;
      if (!winStart) winStart = t;
      if (t - winStart > 3000) {
        const busy = t - interacting < 3500; // judge only while the app is in use
        if (busy && frames > 20) {
          if (slow / frames > 0.22) bad++; else bad = Math.max(0, bad - 1);
          if (bad >= 2) {
            if (!saved.saver) saved.saver = true;
            else if (state.perf === 'auto' && !saved.lite) saved.lite = true;
            bad = 0;
            try { localStorage.setItem('illegalchess-perfgov', JSON.stringify(saved)); } catch (_) { /* ignore */ }
            const keep = { ...saved }; applySaver(); saved = keep;
            if (window.LiquidGlass) window.LiquidGlass.refresh();
          }
        }
        frames = 0; slow = 0; winStart = t;
      }
      requestAnimationFrame(tick);
    }
    if (!/HeadlessChrome/.test(navigator.userAgent)) requestAnimationFrame(tick);
  })();
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const rmq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function systemSeed() {
    try { const s = bridge && bridge.getSeed ? String(bridge.getSeed() || '') : ''; return /^#[0-9a-f]{6}$/i.test(s) ? s : ''; } catch (_) { return ''; }
  }
  const hasDynamic = () => !!systemSeed();

  function seedHex() {
    if (state.seed === 'dynamic') return systemSeed() || SEEDS[1].hex;
    const s = SEEDS.find((x) => x.id === state.seed);
    return s ? s.hex : SEEDS[1].hex;
  }

  function isDark() {
    if (state.mode === 'dark') return true;
    if (state.mode === 'light') return false;
    if (state.mode === 'time') return timeOfDay() === 'night';
    try { if (bridge && bridge.isNightMode) return !!bridge.isNightMode(); } catch (_) { /* ignore */ }
    return !!(mq && mq.matches);
  }

  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));
  const mix = (h1, h2, t) => '#' + hexToRgb(h1).map((v, i) => Math.round(v + (hexToRgb(h2)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  const rgba = (h, a) => `rgba(${hexToRgb(h).join(',')},${a})`;

  const CLASS_BASE = {
    brilliant: '#1baca6', great: '#5c8bb0', good: '#81b64c', ok: '#97af8b', miss: '#ee6b55', blunder: '#ca3431',
  };
  let classColors = { ...CLASS_BASE };

  function apply() {
    if (!window.M3) return;
    const dark = isDark();
    const seed = seedHex();
    const s = window.M3.scheme(seed, dark);
    const P = s.palettes;
    const root = document.documentElement;
    const design = state.design || 'material';
    const S = SURFACES[design] && SURFACES[design][dark ? 1 : 0];
    if (S) {
      Object.assign(s, {
        '--md-surface': S.surface, '--md-background': S.surface, '--md-surface-dim': S.surface, '--md-surface-bright': S.lowest,
        '--md-surface-container-lowest': S.lowest, '--md-surface-container-low': S.low, '--md-surface-container': S.mid,
        '--md-surface-container-high': S.high, '--md-surface-container-highest': S.highest, '--md-surface-variant': S.high,
        '--md-on-surface': S.on, '--md-on-background': S.on, '--md-on-surface-variant': S.onv, '--md-outline': S.outline, '--md-outline-variant': S.outlinev,
        '--md-inverse-surface': S.on, '--md-inverse-on-surface': S.surface,
      });
    }
    // Apple, Samsung and Microsoft use their own system accent colours, not Material's tonal palette.
    const ACCENTS = {
      // iOS system colours (light, dark)
      apple: [['#34c759', '#30d158'], ['#30b0c7', '#40c8e0'], ['#007aff', '#0a84ff'], ['#5856d6', '#5e5ce6'], ['#af52de', '#bf5af2'], ['#ff2d55', '#ff375f'], ['#ff3b30', '#ff453a'], ['#ff9500', '#ff9f0a'], ['#ffcc00', '#ffd60a']],
      // One UI accent colours
      oneui: [['#2e9f4f', '#4fc26f'], ['#13a5a0', '#3cc8c2'], ['#3e91ff', '#5aa2ff'], ['#7860f0', '#9682ff'], ['#e3438d', '#f26aa8'], ['#f04b4b', '#ff6b6b'], ['#f58b1f', '#ffa040'], ['#d6a710', '#f0c23a'], ['#3e91ff', '#5aa2ff']],
      // Windows accent colours
      fluent: [['#107c10', '#6ccb5f'], ['#038387', '#00b7c3'], ['#0067c0', '#4cc2ff'], ['#744da9', '#b4a0ff'], ['#bf0077', '#ff8ac9'], ['#c42b1c', '#ff99a4'], ['#ca5010', '#fcb07a'], ['#986f0b', '#ffd16a'], ['#0067c0', '#4cc2ff']],
    };
    if (ACCENTS[design]) {
      const hues = [110, 178, 220, 255, 290, 335, 5, 30, 48];
      const [r, g, b] = hexToRgb(seed).map((v) => v / 255);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dl = mx - mn;
      let h = 0;
      if (dl) h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
      h = (h * 60 + 360) % 360;
      let bi = 2, bd = 999;
      hues.forEach((hh, i) => { const d = Math.min(Math.abs(hh - h), 360 - Math.abs(hh - h)); if (d < bd) { bd = d; bi = i; } });
      const acc = ACCENTS[design][bi][dark ? 1 : 0];
      const onAcc = design === 'apple' && bi === 8 && !dark ? '#000000' : (dark && design === 'fluent' ? '#000000' : '#ffffff');
      const cont = rgba(acc, dark ? 0.24 : 0.14), onCont = dark ? mix(acc, '#ffffff', 0.35) : mix(acc, '#000000', 0.25);
      Object.assign(s, {
        '--md-primary': acc, '--md-on-primary': onAcc, '--md-primary-container': cont, '--md-on-primary-container': onCont,
        '--md-secondary': acc, '--md-on-secondary': onAcc, '--md-secondary-container': cont, '--md-on-secondary-container': onCont,
        '--md-tertiary': acc, '--md-on-tertiary': onAcc, '--md-tertiary-container': cont, '--md-on-tertiary-container': onCont,
        '--md-inverse-primary': acc, '--md-surface-tint': 'transparent',
        '--md-error': design === 'apple' ? (dark ? '#ff453a' : '#ff3b30') : design === 'fluent' ? (dark ? '#ff99a4' : '#c42b1c') : '#f04b4b',
      });
      root.style.setProperty('--accent', acc);
    } else root.style.setProperty('--accent', s['--md-primary'] || '');
    if (design === 'nothing') {
      // Nothing OS: black, white and one red. No colour anywhere else.
      const fg = dark ? '#ffffff' : '#000000', bg = dark ? '#000000' : '#ffffff';
      Object.assign(s, {
        '--md-primary': fg, '--md-on-primary': bg, '--md-primary-container': dark ? '#262626' : '#e4e4e4', '--md-on-primary-container': fg,
        '--md-secondary': dark ? '#d9d9d9' : '#262626', '--md-on-secondary': bg, '--md-secondary-container': dark ? '#262626' : '#e4e4e4', '--md-on-secondary-container': fg,
        '--md-tertiary': '#d71921', '--md-on-tertiary': '#ffffff', '--md-tertiary-container': dark ? '#3b0b0d' : '#ffdad7', '--md-on-tertiary-container': dark ? '#ffb4ae' : '#410003',
        '--md-error': '#d71921', '--md-on-error': '#ffffff', '--md-inverse-primary': bg, '--md-surface-tint': fg,
      });
    }
    // Time of day: warm the light theme in the morning, gold in the evening, navy at night.
    const tod = state.mode === 'time' ? timeOfDay() : '';
    const TINT = { morning: ['#ffd23f', 0.1], day: ['#fff6d5', 0.05], evening: ['#ff8a3d', 0.11], night: ['#22336b', 0.16] }[tod];
    if (TINT && design !== 'nothing') {
      for (const k of ['--md-surface', '--md-background', '--md-surface-dim', '--md-surface-bright', '--md-surface-container-lowest', '--md-surface-container-low',
        '--md-surface-container', '--md-surface-container-high', '--md-surface-container-highest', '--md-surface-variant']) {
        if (/^#[0-9a-f]{6}$/i.test(s[k])) s[k] = mix(s[k], TINT[0], TINT[1]);
      }
    }
    for (const k in s) if (k.startsWith('--md-')) root.style.setProperty(k, s[k]);

    // Board
    let light, darkSq, hl, sel, coord;
    const B = BOARDS.find((b) => b.id === state.board);
    if (design === 'nothing' && state.board === 'you') {
      light = '#d9d9d9'; darkSq = '#8a8a8a';
      hl = 'rgba(215,25,33,0.38)'; sel = 'rgba(215,25,33,0.5)';
    } else if (B && B.l) {
      light = B.l; darkSq = B.d;
      hl = 'rgba(255,255,51,0.5)'; sel = 'rgba(255,255,51,0.62)';
    } else if (state.board === 'glass') {
      light = dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.55)';
      darkSq = rgba(P.primary(dark ? 60 : 50), dark ? 0.5 : 0.55);
      hl = rgba(P.tertiary(dark ? 78 : 82), 0.6);
      sel = rgba(P.tertiary(dark ? 74 : 76), 0.75);
    } else {
      light = P.secondary(dark ? 84 : 92);
      darkSq = P.primary(dark ? 52 : 60);
      hl = rgba(P.tertiary(dark ? 78 : 82), 0.72);
      sel = rgba(P.tertiary(dark ? 74 : 76), 0.85);
    }
    coord = [darkSq, light];
    root.classList.toggle('tex-board', !!(B && B.img));
    if (B && B.img) root.style.setProperty('--board-img', `url("${new URL(B.img, document.baseURI).href}")`); else root.style.removeProperty('--board-img');
    root.style.setProperty('--sq-light', light);
    root.style.setProperty('--sq-dark', darkSq);
    root.style.setProperty('--coord-on-light', coord[0]);
    root.style.setProperty('--coord-on-dark', coord[1]);
    root.style.setProperty('--sq-hl', hl);
    root.style.setProperty('--sq-sel', sel);
    root.style.setProperty('--hint', rgba(P.neutral(10), 0.2));
    root.style.setProperty('--arrow', rgba(P.tertiary(dark ? 70 : 50), 0.9));
    root.style.setProperty('--eval-light', P.neutral(96));
    root.style.setProperty('--eval-dark', P.neutral(22));
    root.style.setProperty('--swatch-board-light', light);
    root.style.setProperty('--swatch-board-dark', darkSq);

    // Review colours, harmonised with the seed so they sit nicely in the scheme
    for (const k in CLASS_BASE) {
      classColors[k] = window.M3.harmonize(CLASS_BASE[k], seed);
      root.style.setProperty('--cls-' + k, classColors[k]);
    }

    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
    root.classList.toggle('reduce-motion', !state.motion || !!(rmq && rmq.matches));
    const look = state.glass === false ? 'off' : !state.look || state.look === 'auto' ? DESIGN_LOOK[design] || 'off' : state.look;
    root.classList.toggle('glass', look !== 'off');
    root.classList.toggle('liquid', look === 'liquid');
    root.dataset.look = look;
    root.dataset.tod = state.mode === 'time' ? timeOfDay() : '';
    root.classList.toggle('glass-board', state.board === 'glass');
    const lowb = state.perf === 'low';
    const lite = lowb || state.perf === 'budget' || (state.perf === 'auto' && weakDevice());
    root.classList.toggle('lite', lite);
    root.classList.toggle('lowb', lowb);
    root.classList.toggle('ultra', state.perf === 'ultra');
    if (window.__icApplySaver) window.__icApplySaver();
    if (lowb) root.classList.add('saver');
    root.dataset.design = state.design || 'material';
    root.classList.toggle('bar-mini', state.bar === 'mini');
    root.dataset.lensRefr = state.lensRefr;
    root.style.colorScheme = dark ? 'dark' : 'light';

    const surface = s['--md-surface'];
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', surface);
    try { if (bridge && bridge.setSystemBars) bridge.setSystemBars(surface, !dark); } catch (_) { /* ignore */ }

    listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  }

  function set(key, value) {
    if (key === 'perf') { try { localStorage.removeItem('illegalchess-perfgov'); } catch (_) { /* ignore */ } root0().classList.remove('saver'); }
    state[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) { /* ignore */ }
    apply();
  }

  /** Cheap setter for live sliders: no full re-theme. `save` persists it. */
  let qT = 0;
  function setQuiet(key, value, save) {
    state[key] = value;
    if (key === 'lensRefr') root0().dataset.lensRefr = value;
    clearTimeout(qT);
    const write = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) { /* ignore */ } };
    if (save) write(); else qT = setTimeout(write, 400);
  }

  /** Three tones for a colour swatch (primary / secondary / tertiary). */
  function swatch(hex) {
    const s = window.M3.scheme(hex, isDark());
    return [s.palettes.primary(isDark() ? 80 : 40), s.palettes.secondary(isDark() ? 70 : 70), s.palettes.tertiary(isDark() ? 70 : 60)];
  }

  // "Time of day" mode follows the clock: check again every minute.
  let lastTod = timeOfDay();
  setInterval(() => { const t = timeOfDay(); if (t !== lastTod) { lastTod = t; if (state.mode === 'time') apply(); } }, 60000);

  if (mq) {
    const onChange = () => { if (state.mode === 'system') apply(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }

  window.IllegalTheme = {
    SEEDS, BOARDS, DESIGNS, DESIGN_LOOK, timeOfDay, weakDevice, get lite() { return document.documentElement.classList.contains('lite'); }, get state() { return state; }, set, setQuiet, apply, isDark, seedHex, hasDynamic, systemSeed, swatch,
    classColor: (k) => classColors[k],
    onChange: (fn) => listeners.push(fn),
    refresh: apply, // called by the Android app when wallpaper colours / night mode change
    get motion() { return !document.documentElement.classList.contains('reduce-motion'); },
  };
  apply();
})();
