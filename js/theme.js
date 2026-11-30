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
  const DEFAULTS = { mode: 'system', seed: 'dynamic', board: 'you', motion: true, glass: true, look: 'liquid', design: 'material', perf: 'auto', icon: 'green', bar: 'full' };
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
  ];
  const DESIGNS = [
    { id: 'material', name: 'Material You', by: 'Google' },
    { id: 'apple', name: 'Liquid Glass', by: 'Apple' },
    { id: 'oneui', name: 'One UI', by: 'Samsung' },
    { id: 'fluent', name: 'Fluent', by: 'Microsoft' },
    { id: 'nothing', name: 'Glyph', by: 'Nothing' },
  ];
  const weakDevice = () => (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 2;
  let state = { ...DEFAULTS };
  try { state = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (_) { /* ignore */ }

  const listeners = [];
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
    try { if (bridge && bridge.isNightMode) return !!bridge.isNightMode(); } catch (_) { /* ignore */ }
    return !!(mq && mq.matches);
  }

  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16));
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
    for (const k in s) if (k.startsWith('--md-')) root.style.setProperty(k, s[k]);

    // Board
    let light, darkSq, hl, sel, coord;
    const B = BOARDS.find((b) => b.id === state.board);
    if (B && B.l) {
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
    root.classList.toggle('glass', state.glass !== false);
    root.classList.toggle('liquid', state.glass !== false && state.look === 'liquid');
    root.classList.toggle('glass-board', state.board === 'glass');
    const lite = state.perf === 'budget' || (state.perf === 'auto' && weakDevice());
    root.classList.toggle('lite', lite);
    root.classList.toggle('ultra', state.perf === 'ultra');
    root.dataset.design = state.design || 'material';
    root.classList.toggle('bar-mini', state.bar === 'mini');
    root.style.colorScheme = dark ? 'dark' : 'light';

    const surface = s['--md-surface'];
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', surface);
    try { if (bridge && bridge.setSystemBars) bridge.setSystemBars(surface, !dark); } catch (_) { /* ignore */ }

    listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  }

  function set(key, value) {
    state[key] = value;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) { /* ignore */ }
    apply();
  }

  /** Three tones for a colour swatch (primary / secondary / tertiary). */
  function swatch(hex) {
    const s = window.M3.scheme(hex, isDark());
    return [s.palettes.primary(isDark() ? 80 : 40), s.palettes.secondary(isDark() ? 70 : 70), s.palettes.tertiary(isDark() ? 70 : 60)];
  }

  if (mq) {
    const onChange = () => { if (state.mode === 'system') apply(); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
  }

  window.IllegalTheme = {
    SEEDS, BOARDS, DESIGNS, weakDevice, get lite() { return document.documentElement.classList.contains('lite'); }, get state() { return state; }, set, apply, isDark, seedHex, hasDynamic, systemSeed, swatch,
    classColor: (k) => classColors[k],
    onChange: (fn) => listeners.push(fn),
    refresh: apply, // called by the Android app when wallpaper colours / night mode change
    get motion() { return !document.documentElement.classList.contains('reduce-motion'); },
  };
  apply();
})();
