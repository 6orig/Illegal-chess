/*
 * Piece editor (Illegal Chess): draw your own pieces, start from a preset design, then
 * choose where the piece can move on an empty board. Saved pieces show up in the spawn bar.
 *
 * Drawing uses two layers:
 *   - ink:  outlines and colours, painted as-is;
 *   - body: the piece's "team colour" area, which becomes ivory for white and charcoal for black.
 * For black pieces, dark details inside the body are lightened so they stay visible
 * (the outer outline stays dark), like a real chess set.
 *
 * Movement is a 15×15 grid centred on the piece (it can reach any square on an 8×8 board):
 *   0 = no, 1 = move + capture, 2 = move only, 3 = capture only.
 * "Jumps over pieces" lets it leap; otherwise its straight path must be clear.
 */
(function () {
  'use strict';
  const KEY = 'illegalchess-custom';
  const MAX = 16;
  const N = 15, MID = 7;
  const S = 256; // drawing resolution
  const OUT = 160; // saved piece image size
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  const ctx2 = (c) => c.getContext('2d', { willReadFrequently: true });

  let hooks = {};
  let list = load();

  function load() {
    try {
      const a = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(a) ? a.filter((d) => d && d.id && Array.isArray(d.grid) && d.grid.length === N * N && d.img && d.img.w && d.img.b) : [];
    } catch (_) { return []; }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (_) {
      say('Storage is full. Delete a piece to make room.');
      return false;
    }
  }
  const say = (t) => hooks.snackbar && hooks.snackbar(t);
  const tick = (k) => hooks.haptic && hooks.haptic(k || 'tick');
  const worth = (grid, jump) => { let n = 0; for (const v of grid) if (v) n++; return { n, v: Math.max(1, Math.min(12, Math.round(n * (jump ? 0.34 : 0.16)))) || 1 }; };

  function injectCss() {
    let st = document.getElementById('customPcs');
    if (!st) { st = document.createElement('style'); st.id = 'customPcs'; document.head.appendChild(st); }
    st.textContent = list.map((d) => `.pc.pc-w${d.id}{background-image:url(${d.img.w})!important}.pc.pc-b${d.id}{background-image:url(${d.img.b})!important}`).join('\n');
  }
  function sync() {
    if (window.Engine && Engine.setCustom) Engine.setCustom(list);
    injectCss();
    if (hooks.onChange) hooks.onChange();
  }

  // ---------------------------------------------------------------------------
  // Movement presets (offsets dx, dy with +dy = forward)
  // ---------------------------------------------------------------------------
  const leaper = (a, b) => { const o = []; for (const [x, y] of [[a, b], [b, a]]) for (const sx of [1, -1]) for (const sy of [1, -1]) o.push([x * sx, y * sy]); return o; };
  const rider = (dirs) => { const o = []; for (const [x, y] of dirs) for (let k = 1; k <= 7; k++) o.push([x * k, y * k]); return o; };
  const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const MOVES = [
    { id: 'king', name: 'King', o: () => leaper(1, 0).concat(leaper(1, 1)) },
    { id: 'knight', name: 'Knight', o: () => leaper(1, 2), jump: true },
    { id: 'bishop', name: 'Bishop', o: () => rider(DIAG) },
    { id: 'rook', name: 'Rook', o: () => rider(ORTHO) },
    { id: 'queen', name: 'Queen', o: () => rider(ORTHO.concat(DIAG)) },
    { id: 'pawn', name: 'Pawn', o: () => [], f: (g) => { set(g, 0, 1, 2); set(g, 1, 1, 3); set(g, -1, 1, 3); } },
    { id: 'camel', name: 'Camel', o: () => leaper(1, 3), jump: true },
    { id: 'zebra', name: 'Zebra', o: () => leaper(2, 3), jump: true },
    { id: 'alfil', name: 'Alfil', o: () => leaper(2, 2), jump: true },
    { id: 'dabbaba', name: 'Dabbaba', o: () => leaper(2, 0), jump: true },
    { id: 'amazon', name: 'Amazon', o: () => rider(ORTHO.concat(DIAG)).concat(leaper(1, 2)) },
    { id: 'ring', name: 'Ring of 2', o: () => { const o = []; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) if (Math.max(Math.abs(x), Math.abs(y)) === 2) o.push([x, y]); return o; }, jump: true },
  ];
  function set(g, dx, dy, v) { if (Math.abs(dx) > MID || Math.abs(dy) > MID || (!dx && !dy)) return; g[(MID - dy) * N + dx + MID] = v; }

  // ---------------------------------------------------------------------------
  // Design presets (100×100 space): body = filled with the team colour, line = outlined in ink,
  // dots / fill = solid ink details.
  // ---------------------------------------------------------------------------
  const star = (cx, cy, R, r, n) => { let d = ''; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1); } return d + 'Z'; };
  const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
  const DESIGNS = [
    { id: 'pawn', name: 'Classic', body: [circ(50, 28, 13), 'M37 44H63L59 51H41Z', 'M41 51C40 63 34 71 29 78H71C66 71 60 63 59 51Z', 'M21 78H79Q81 78 81 80V89H19V80Q19 78 21 78Z'] },
    { id: 'crown', name: 'Crown', body: ['M19 76L13 32L33 50L50 18L67 50L87 32L81 76Z', 'M17 76H83V90H17Z'], fill: [circ(13, 30, 5), circ(50, 16, 5), circ(87, 30, 5)], line: ['M24 83H76'] },
    { id: 'shield', name: 'Shield', body: ['M50 10C64 18 76 18 86 15C87 50 76 75 50 90C24 75 13 50 14 15C24 18 36 18 50 10Z'], line: ['M50 24V78', 'M27 40H73'] },
    { id: 'ghost', name: 'Ghost', body: ['M23 88V44C23 24 35 12 50 12C65 12 77 24 77 44V88L68 80L59 88L50 80L41 88L32 80Z'], fill: ['M36 44a5 7 0 1 0 10 0a5 7 0 1 0 -10 0Z', 'M54 44a5 7 0 1 0 10 0a5 7 0 1 0 -10 0Z', 'M44 60a6 5 0 1 0 12 0a6 5 0 1 0 -12 0Z'] },
    { id: 'wizard', name: 'Wizard', body: ['M50 6L73 60H27Z', 'M14 64C14 58 86 58 86 64C86 70 14 70 14 64Z', 'M30 68H70L77 90H23Z'], fill: [star(46, 34, 7, 3, 5), star(58, 48, 4, 1.7, 5)] },
    { id: 'star', name: 'Star', body: [star(50, 52, 42, 18, 5)], fill: [circ(42, 52, 3.5), circ(58, 52, 3.5)] },
    { id: 'flame', name: 'Flame', body: ['M50 6C62 26 81 37 77 62C75 80 63 91 50 91C37 91 25 80 23 62C21 45 33 37 37 24C41 38 46 43 50 45C53 31 51 19 50 6Z'], line: ['M50 86C42 86 37 79 38 70C39 62 45 59 47 52C51 60 62 64 61 73C60 81 56 86 50 86'] },
    { id: 'gem', name: 'Gem', body: ['M30 18H70L88 40L50 90L12 40Z'], line: ['M12 40H88', 'M30 18L38 40L50 90L62 40L70 18', 'M38 40L50 18L62 40'] },
    { id: 'mushroom', name: 'Shroom', body: ['M10 54C10 28 29 12 50 12C71 12 90 28 90 54Z', 'M36 54H64L68 88H32Z'], fill: [circ(32, 34, 7), circ(58, 26, 6), circ(72, 44, 5), circ(46, 46, 4)] },
    { id: 'cat', name: 'Cat', body: ['M22 88V40L18 12L38 27C46 25 54 25 62 27L82 12L78 40V88Z'], fill: ['M38 48a5 6 0 1 0 10 0a5 6 0 1 0 -10 0Z', 'M52 48a5 6 0 1 0 10 0a5 6 0 1 0 -10 0Z', 'M46 60H54L50 65Z'], line: ['M30 62L14 58', 'M30 67L14 70', 'M70 62L86 58', 'M70 67L86 70'] },
    { id: 'skull', name: 'Skull', body: ['M50 10C30 10 17 24 17 44C17 56 23 64 31 68V86H69V68C77 64 83 56 83 44C83 24 70 10 50 10Z'], fill: ['M30 44a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z', 'M54 44a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z', 'M50 56L45 65H55Z'], line: ['M42 86V76', 'M50 86V76', 'M58 86V76'] },
    { id: 'bomb', name: 'Bomb', body: [circ(46, 58, 32), 'M58 22L70 30L64 38L52 30Z'], line: ['M67 26C72 16 80 14 86 10'], fill: [star(87, 9, 7, 2.6, 6)] },
    { id: 'tower', name: 'Tower', body: ['M24 14H36V24H44V14H56V24H64V14H76V36L68 42V76H32V42L24 36Z', 'M20 76H80V90H20Z'], line: ['M32 42H68'], fill: ['M44 56a6 6 0 0 1 12 0V68H44Z'] },
    { id: 'heart', name: 'Heart', body: ['M50 88C20 66 8 50 8 33C8 20 18 11 30 11C39 11 46 16 50 24C54 16 61 11 70 11C82 11 92 20 92 33C92 50 80 66 50 88Z'] },
  ];

  // ---------------------------------------------------------------------------
  // Editor state
  // ---------------------------------------------------------------------------
  let ed = null;
  let built = false;
  const COLORS = ['#1b1b1f', '#ffffff', '#e53935', '#fb8c00', '#fdd835', '#43a047', '#00897b', '#1e88e5', '#5e35b1', '#d81b60', '#6d4c41', '#9e9e9e'];

  function blank(id) {
    const ink = mk(S), body = mk(S);
    return {
      id: id || null, name: '', grid: new Array(N * N).fill(0), jump: false,
      ink, body, ix: ctx2(ink), bx: ctx2(body), undo: [], redo: [],
      tool: 'pen', color: COLORS[0], size: 10, mirror: true, prev: 'w', paint: 1, sym: 'mirror', tab: 'draw', pos: 27, blockers: [],
    };
  }

  function el() { return $('#pieceEdDlg'); }

  function build() {
    if (built) return;
    built = true;
    const host = document.createElement('div');
    host.className = 'scrim page';
    host.id = 'pieceEdDlg';
    host.hidden = true;
    host.innerHTML = `
    <div class="dialog pe-dialog" role="dialog" aria-modal="true" aria-label="Piece editor">
      <div class="page-bar"><button class="icon-btn page-back rip" id="peClose" aria-label="Back"><svg class="ic"><use href="#i-back"/></svg></button><div class="page-bar-title">Piece editor</div></div>
      <div class="page-hero"><div class="page-title">Piece editor</div><p class="pe-sub">Draw a piece, pick where it moves, then spawn it in Illegal Chess.</p></div>
      <div class="pe-tabs seg" id="peTabs"><button class="rip" data-tab="mine">My pieces</button><button class="rip" data-tab="draw">1 · Draw</button><button class="rip" data-tab="moves">2 · Moves</button></div>

      <section class="pe-pane" data-pane="mine">
        <div class="pe-mine" id="peMine"></div>
      </section>

      <section class="pe-pane" data-pane="draw">
        <div class="pe-stage">
          <div class="pe-canvas-wrap" id="peWrap"><canvas id="peCanvas" width="${S}" height="${S}"></canvas><div class="pe-guide"></div></div>
          <div class="pe-side">
            <div class="pe-tools" id="peTools">
              <button class="pe-tool rip on" data-tool="pen" title="Pen: outlines and colour"><svg viewBox="0 0 24 24"><path d="M3 21l3.8-1 11-11-2.8-2.8-11 11zM16.6 4.6l2.8 2.8 1.4-1.4a1 1 0 000-1.4L19.4 3.2a1 1 0 00-1.4 0z"/></svg><span>Pen</span></button>
              <button class="pe-tool rip" data-tool="body" title="Body brush: the team colour"><svg viewBox="0 0 24 24"><path d="M7 14c-1.7 0-3 1.3-3 3 0 1.3-1.2 2-2 2 .9 1.2 2.5 2 4 2 2.2 0 4-1.8 4-4 0-1.7-1.3-3-3-3zm13.7-9.6l-1.3-1.3a1 1 0 00-1.4 0L9 12.1 11.9 15l9-9a1 1 0 000-1.4z"/></svg><span>Body</span></button>
              <button class="pe-tool rip" data-tool="fill" title="Fill an outlined area with the team colour"><svg viewBox="0 0 24 24"><path d="M16.6 8.9L7.7 0 6.3 1.4l2.4 2.4-5.2 5.1a1.5 1.5 0 000 2.1l5.5 5.5a1.5 1.5 0 002.1 0l5.5-5.5a1.5 1.5 0 000-2.1zM5.2 10L10 5.2 14.8 10zM19 11.5S17 13.7 17 15a2 2 0 004 0c0-1.3-2-3.5-2-3.5zM2 20h20v4H2z"/></svg><span>Fill</span></button>
              <button class="pe-tool rip" data-tool="erase" title="Eraser"><svg viewBox="0 0 24 24"><path d="M16.2 3.6l5 5a2 2 0 010 2.8L12.6 20H20v2H7.4l-4.6-4.6a2 2 0 010-2.8L13.4 3.6a2 2 0 012.8 0zM4.2 16l3.9 4h3.6l2-2-5.5-5.5z"/></svg><span>Erase</span></button>
            </div>
            <label class="pe-size"><span>Size</span><input type="range" id="peSize" min="2" max="40" value="10" /></label>
            <div class="pe-colors" id="peColors"></div>
            <div class="pe-acts">
              <button class="icon-btn rip" id="peUndo" title="Undo" aria-label="Undo"><svg class="ic"><use href="#i-undo"/></svg></button>
              <button class="icon-btn rip pe-redo" id="peRedo" title="Redo" aria-label="Redo"><svg class="ic"><use href="#i-undo"/></svg></button>
              <button class="pe-chip rip on" id="peMirror" title="Draw both halves at once">Mirror</button>
              <button class="pe-chip rip" id="pePrev" title="Preview the black version">Black</button>
              <button class="pe-chip rip" id="peClear">Clear</button>
            </div>
          </div>
        </div>
        <div class="set-title">Start from a design</div>
        <div class="pe-presets" id="pePresets"></div>
        <div class="pe-foot"><button class="btn filled rip" id="peToMoves">Next: choose moves</button></div>
      </section>

      <section class="pe-pane" data-pane="moves">
        <p class="pe-help">Tap or drag on the empty board to mark where your piece can go. Up is forward for its owner.</p>
        <div class="pe-paint" id="pePaint">
          <button class="pe-chip rip on" data-v="1"><i class="mk mk1"></i>Move + capture</button>
          <button class="pe-chip rip" data-v="2"><i class="mk mk2"></i>Move only</button>
          <button class="pe-chip rip" data-v="3"><i class="mk mk3"></i>Capture only</button>
          <button class="pe-chip rip" data-v="0"><i class="mk mk0"></i>Erase</button>
        </div>
        <div class="pe-grid-wrap"><div class="pe-grid" id="peGrid"></div></div>
        <div class="pe-row"><span class="pe-lbl">Symmetry</span><div class="seg pe-sym" id="peSym"><button class="rip" data-v="none">Off</button><button class="rip" data-v="mirror">Mirror</button><button class="rip" data-v="4">4-way</button><button class="rip" data-v="8">8-way</button></div></div>
        <div class="set-title">Add a pattern</div>
        <div class="pe-patterns" id="pePatterns"></div>
        <label class="list-item pe-jump"><svg class="ic lead"><use href="#i-knight"/></svg><span class="li-text"><b>Jumps over pieces</b><small>On: it leaps over anything in the way. Off: pieces in its path block it.</small></span><input type="checkbox" class="switch" id="peJump" /></label>
        <div class="set-title">Try it</div>
        <div class="pe-try">
          <div class="pe-mini" id="peMini"></div>
          <div class="pe-try-side"><p>Tap a square to move your piece. Dots show where it can go from there.</p><button class="pe-chip rip" id="peShuffle">Shuffle pieces</button><div class="pe-stats" id="peStats"></div></div>
        </div>
        <div class="pe-save">
          <input class="pe-name" id="peName" maxlength="18" placeholder="Name your piece" />
          <button class="btn filled rip" id="peSave"><svg class="ic"><use href="#i-check"/></svg>Save piece</button>
        </div>
      </section>
    </div>`;
    document.body.appendChild(host);

    host.addEventListener('click', (e) => { if (e.target === host) close(); });
    const dlg = host.querySelector('.dialog');
    dlg.addEventListener('scroll', () => { $('.page-bar', dlg).classList.toggle('scrolled', dlg.scrollTop > 36); }, { passive: true });
    $('#peClose').addEventListener('click', close);
    $('#peTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab); });
    $('#peTools').addEventListener('click', (e) => { const b = e.target.closest('.pe-tool'); if (!b) return; ed.tool = b.dataset.tool; tick(); syncDrawUI(); });
    $('#peSize').addEventListener('input', (e) => { ed.size = Number(e.target.value); });
    $('#peColors').innerHTML = COLORS.map((c) => `<button class="pe-sw rip" data-c="${c}" style="--c:${c}" aria-label="Colour ${c}"></button>`).join('') + '<label class="pe-sw pe-sw-any" title="Any colour"><input type="color" id="peAny" value="#ff7043" /></label>';
    $('#peColors').addEventListener('click', (e) => { const b = e.target.closest('.pe-sw[data-c]'); if (!b) return; ed.color = b.dataset.c; if (ed.tool !== 'pen') ed.tool = 'pen'; tick(); syncDrawUI(); });
    $('#peAny').addEventListener('input', (e) => { ed.color = e.target.value; ed.tool = 'pen'; syncDrawUI(); });
    $('#peUndo').addEventListener('click', () => history(-1));
    $('#peRedo').addEventListener('click', () => history(1));
    $('#peMirror').addEventListener('click', () => { ed.mirror = !ed.mirror; syncDrawUI(); });
    $('#pePrev').addEventListener('click', () => { ed.prev = ed.prev === 'w' ? 'b' : 'w'; syncDrawUI(); paint(); });
    $('#peClear').addEventListener('click', () => { snap(); ed.ix.clearRect(0, 0, S, S); ed.bx.clearRect(0, 0, S, S); paint(); });
    $('#peToMoves').addEventListener('click', () => tab('moves'));
    bindCanvas();
    $('#pePresets').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) usePreset(DESIGNS.find((d) => d.id === b.dataset.d)); });

    $('#pePaint').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; ed.paint = Number(b.dataset.v); syncMovesUI(); });
    $('#peSym').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; ed.sym = b.dataset.v; syncMovesUI(); });
    $('#pePatterns').innerHTML = MOVES.map((m) => `<button class="pe-chip rip" data-m="${m.id}">${m.name}</button>`).join('') + '<button class="pe-chip rip pe-clear" data-m="clear">Clear all</button>';
    $('#pePatterns').addEventListener('click', (e) => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      if (b.dataset.m === 'clear') ed.grid.fill(0);
      else {
        const m = MOVES.find((x) => x.id === b.dataset.m);
        if (m.f) m.f(ed.grid);
        m.o().forEach(([x, y]) => set(ed.grid, x, y, ed.paint || 1));
        if (m.jump) ed.jump = true;
      }
      tick(); renderGrid(); renderMini(); syncMovesUI();
    });
    $('#peJump').addEventListener('change', (e) => { ed.jump = e.target.checked; renderMini(); syncMovesUI(); });
    bindGrid();
    $('#peMini').addEventListener('click', (e) => { const c = e.target.closest('[data-sq]'); if (!c) return; const sq = Number(c.dataset.sq); if (ed.blockers.includes(sq)) return; ed.pos = sq; tick(); renderMini(); });
    $('#peShuffle').addEventListener('click', () => { shuffle(); renderMini(); });
    $('#peSave').addEventListener('click', saveCurrent);
    $('#peMine').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const d = list.find((x) => x.id === b.dataset.id);
      if (b.dataset.act === 'new') { startNew(); return; }
      if (!d) return;
      if (b.dataset.act === 'edit') editPiece(d);
      else if (b.dataset.act === 'del') {
        if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Sure?'; setTimeout(() => { if (b.isConnected) { b.dataset.sure = ''; b.textContent = 'Delete'; } }, 2500); return; }
        list = list.filter((x) => x !== d); persist(); sync(); renderMine(); say(`${d.name} deleted.`);
      }
    });
    // Presets are drawn once; the thumbnails are rendered lazily.
    renderPresets();
  }

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------
  function snap() {
    ed.undo.push([ed.ix.getImageData(0, 0, S, S), ed.bx.getImageData(0, 0, S, S)]);
    if (ed.undo.length > 14) ed.undo.shift();
    ed.redo = [];
    syncDrawUI();
  }
  function history(dir) {
    const from = dir < 0 ? ed.undo : ed.redo, to = dir < 0 ? ed.redo : ed.undo;
    if (!from.length) return;
    to.push([ed.ix.getImageData(0, 0, S, S), ed.bx.getImageData(0, 0, S, S)]);
    const [a, b] = from.pop();
    ed.ix.putImageData(a, 0, 0); ed.bx.putImageData(b, 0, 0);
    tick(); paint(); syncDrawUI();
  }

  function bindCanvas() {
    const cv = $('#peCanvas');
    let last = null, raf = 0;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * S, ((e.clientY - r.top) / r.height) * S]; };
    const seg = (a, b) => {
      const draw = (x0, y0, x1, y1) => {
        for (const ctx of ed.tool === 'erase' ? [ed.ix, ed.bx] : [ed.tool === 'body' ? ed.bx : ed.ix]) {
          ctx.save();
          ctx.globalCompositeOperation = ed.tool === 'erase' ? 'destination-out' : 'source-over';
          ctx.strokeStyle = ed.tool === 'pen' ? ed.color : '#000';
          ctx.lineWidth = ed.tool === 'pen' ? ed.size : ed.size * 1.6;
          ctx.lineCap = ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 + 0.01, y1); ctx.stroke();
          ctx.restore();
        }
      };
      draw(a[0], a[1], b[0], b[1]);
      if (ed.mirror) draw(S - a[0], a[1], S - b[0], b[1]);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const p = pt(e);
      if (ed.tool === 'fill') { snap(); flood(p); return; }
      cv.setPointerCapture(e.pointerId);
      snap();
      last = p; seg(p, p); queue();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!last) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs) { const p = pt(ev); seg(last, p); last = p; }
      queue();
    });
    const end = () => { if (last) { last = null; paint(); } };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }

  /** Fill the outlined area under the finger with the team colour (bounded by ink). */
  function flood([fx, fy]) {
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    if (x0 < 0 || y0 < 0 || x0 >= S || y0 >= S) return;
    const ink = ed.ix.getImageData(0, 0, S, S).data;
    const bd = ed.bx.getImageData(0, 0, S, S);
    const B = bd.data;
    const wall = (i) => ink[i * 4 + 3] > 90;
    const start = y0 * S + x0;
    if (wall(start)) { say('Tap inside an outline to fill it.'); ed.undo.pop(); return; }
    const seen = new Uint8Array(S * S);
    const stack = [start];
    const region = [];
    let edge = false;
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      region.push(i);
      const x = i % S, y = (i / S) | 0;
      if (x === 0 || y === 0 || x === S - 1 || y === S - 1) edge = true;
      if (x > 0 && !seen[i - 1] && !wall(i - 1)) { seen[i - 1] = 1; stack.push(i - 1); }
      if (x < S - 1 && !seen[i + 1] && !wall(i + 1)) { seen[i + 1] = 1; stack.push(i + 1); }
      if (y > 0 && !seen[i - S] && !wall(i - S)) { seen[i - S] = 1; stack.push(i - S); }
      if (y < S - 1 && !seen[i + S] && !wall(i + S)) { seen[i + S] = 1; stack.push(i + S); }
    }
    if (edge) { say('That area is open. Close the outline first, or use the Body brush.'); ed.undo.pop(); syncDrawUI(); return; }
    // Grow the fill 2px under the ink so there is no gap at anti-aliased edges.
    const grow = new Uint8Array(seen);
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? new Uint8Array(grow) : seen;
      for (let i = 0; i < S * S; i++) if (src[i]) { grow[i] = 1; if (i % S) grow[i - 1] = 1; if (i % S < S - 1) grow[i + 1] = 1; if (i >= S) grow[i - S] = 1; if (i < S * S - S) grow[i + S] = 1; }
    }
    for (let i = 0; i < S * S; i++) if (grow[i]) { B[i * 4] = B[i * 4 + 1] = B[i * 4 + 2] = 0; B[i * 4 + 3] = 255; }
    ed.bx.putImageData(bd, 0, 0);
    tick('confirm'); paint();
  }

  function usePreset(d) {
    if (!d) return;
    snap();
    ed.ix.clearRect(0, 0, S, S); ed.bx.clearRect(0, 0, S, S);
    drawDesign(d, ed.ix, ed.bx, S);
    if (!ed.name) ed.name = d.name;
    tick('confirm'); paint();
  }
  function drawDesign(d, ix, bx, size) {
    const k = (size * 0.86) / 100, off = size * 0.07;
    const tf = (c) => { c.setTransform(k, 0, 0, k, off, off); };
    tf(bx); tf(ix);
    bx.fillStyle = '#000';
    d.body.forEach((p) => bx.fill(new Path2D(p)));
    ix.lineJoin = ix.lineCap = 'round';
    ix.strokeStyle = '#1b1b1f'; ix.fillStyle = '#1b1b1f';
    ix.lineWidth = 3.4;
    d.body.forEach((p) => ix.stroke(new Path2D(p)));
    ix.lineWidth = 2.6;
    (d.line || []).forEach((p) => ix.stroke(new Path2D(p)));
    (d.fill || []).forEach((p) => ix.fill(new Path2D(p)));
    bx.setTransform(1, 0, 0, 1, 0, 0); ix.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** The finished piece for one side, `size` px square. */
  function compose(color, size, ink, body) {
    ink = ink || ed.ink; body = body || ed.body;
    const c = mk(S), x = ctx2(c);
    x.drawImage(body, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color === 'w' ? '#f7f3ea' : '#34302b';
    x.fillRect(0, 0, S, S);
    x.globalCompositeOperation = 'source-atop';
    const g = x.createLinearGradient(0, 0, S * 0.3, S);
    g.addColorStop(0, color === 'w' ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.14)');
    g.addColorStop(1, color === 'w' ? 'rgba(80,60,30,.16)' : 'rgba(0,0,0,.22)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.globalCompositeOperation = 'source-over';
    x.drawImage(color === 'b' ? lightDetails(ink, body) : ink, 0, 0);
    if (size === S) return c;
    const o = mk(size), ox = o.getContext('2d');
    ox.imageSmoothingQuality = 'high';
    ox.drawImage(c, 0, 0, size, size);
    return o;
  }
  /** Black side: dark ink inside the body turns light, the outer outline stays dark. */
  function lightDetails(ink, body) {
    const id = ctx2(ink).getImageData(0, 0, S, S), I = id.data;
    const T = ctx2(body).getImageData(0, 0, S, S).data;
    const out = new Uint8Array(S * S);
    const empty = (i) => I[i * 4 + 3] < 24 && T[i * 4 + 3] < 24;
    const st = [];
    for (let i = 0; i < S; i++) for (const j of [i, (S - 1) * S + i, i * S, i * S + S - 1]) if (!out[j] && empty(j)) { out[j] = 1; st.push(j); }
    while (st.length) {
      const i = st.pop(), x = i % S;
      const nb = [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S];
      for (const j of nb) if (j >= 0 && j < S * S && !out[j] && empty(j)) { out[j] = 1; st.push(j); }
    }
    let near = out;
    for (let pass = 0; pass < 10; pass++) {
      const n = new Uint8Array(near);
      for (let i = 0; i < S * S; i++) if (near[i]) { const x = i % S; if (x) n[i - 1] = 1; if (x < S - 1) n[i + 1] = 1; if (i >= S) n[i - S] = 1; if (i < S * S - S) n[i + S] = 1; }
      near = n;
    }
    for (let i = 0; i < S * S; i++) {
      const a = I[i * 4 + 3];
      if (!a || near[i]) continue;
      const r = I[i * 4], g = I[i * 4 + 1], b = I[i * 4 + 2];
      if (r * 0.3 + g * 0.59 + b * 0.11 < 80) { I[i * 4] = 226; I[i * 4 + 1] = 220; I[i * 4 + 2] = 208; }
    }
    const c = mk(S); c.getContext('2d').putImageData(id, 0, 0);
    return c;
  }

  function paint() {
    const cv = $('#peCanvas');
    if (!cv) return;
    const x = cv.getContext('2d');
    x.clearRect(0, 0, S, S);
    x.drawImage(compose(ed.prev, S), 0, 0);
    ed.thumb = null;
  }

  function renderPresets() {
    const host = $('#pePresets');
    host.innerHTML = DESIGNS.map((d) => `<button class="pe-preset rip" data-d="${d.id}"><canvas width="72" height="72"></canvas><span>${d.name}</span></button>`).join('');
    const go = (i) => {
      if (i >= DESIGNS.length) return;
      const ink = mk(S), body = mk(S);
      drawDesign(DESIGNS[i], ctx2(ink), ctx2(body), S);
      const cv = host.children[i].querySelector('canvas');
      cv.getContext('2d').drawImage(compose('w', S, ink, body), 0, 0, 72, 72);
      (window.requestIdleCallback || setTimeout)(() => go(i + 1));
    };
    go(0);
  }

  function syncDrawUI() {
    if (!ed) return;
    $$('#peTools .pe-tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === ed.tool));
    $$('#peColors .pe-sw[data-c]').forEach((b) => b.classList.toggle('on', ed.tool === 'pen' && b.dataset.c === ed.color));
    $('#peMirror').classList.toggle('on', ed.mirror);
    $('#pePrev').classList.toggle('on', ed.prev === 'b');
    $('#peUndo').disabled = !ed.undo.length;
    $('#peRedo').disabled = !ed.redo.length;
    $('#peSize').value = ed.size;
    $('#peWrap').dataset.tool = ed.tool;
  }

  // ---------------------------------------------------------------------------
  // Movement grid
  // ---------------------------------------------------------------------------
  function bindGrid() {
    const g = $('#peGrid');
    let painting = false, value = 1;
    const cellAt = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY); return t && t.closest && t.closest('#peGrid [data-i]'); };
    const apply = (c) => {
      if (!c) return;
      const i = Number(c.dataset.i);
      const dx = (i % N) - MID, dy = MID - Math.floor(i / N);
      if (!dx && !dy) return;
      const pts = [[dx, dy]];
      if (ed.sym === 'mirror' || ed.sym === '4' || ed.sym === '8') pts.push([-dx, dy]);
      if (ed.sym === '4' || ed.sym === '8') pts.push([dx, -dy], [-dx, -dy]);
      if (ed.sym === '8') pts.push([dy, dx], [-dy, dx], [dy, -dx], [-dy, -dx]);
      let changed = false;
      for (const [x, y] of pts) { const j = (MID - y) * N + x + MID; if (ed.grid[j] !== value) { ed.grid[j] = value; changed = true; } }
      if (changed) { renderGrid(); renderMini(); syncMovesUI(); }
    };
    g.addEventListener('pointerdown', (e) => {
      const c = cellAt(e); if (!c) return;
      e.preventDefault();
      g.setPointerCapture(e.pointerId);
      const cur = ed.grid[Number(c.dataset.i)];
      value = cur && cur === ed.paint ? 0 : ed.paint; // tapping a marked square with the same mark clears it
      painting = true; tick(); apply(c);
    });
    g.addEventListener('pointermove', (e) => { if (painting) apply(cellAt(e)); });
    const stop = () => { painting = false; };
    g.addEventListener('pointerup', stop);
    g.addEventListener('pointercancel', stop);
  }
  function renderGrid() {
    const g = $('#peGrid');
    if (!g.children.length) {
      let h = '';
      for (let i = 0; i < N * N; i++) { const x = i % N, y = Math.floor(i / N); h += `<i data-i="${i}" class="${(x + y) % 2 ? 'dk' : 'lt'}${i === MID * N + MID ? ' me' : ''}"></i>`; }
      g.innerHTML = h;
    }
    const me = g.children[MID * N + MID];
    const img = thumb();
    if (me._img !== img) { me._img = img; me.style.backgroundImage = `url(${img})`; }
    for (let i = 0; i < N * N; i++) { const c = g.children[i]; const v = ed.grid[i]; if ((c._v | 0) !== v) { c._v = v; c.dataset.v = v; } }
  }
  function thumb() { if (!ed.thumb) ed.thumb = compose('w', 96).toDataURL(); return ed.thumb; }
  function shuffle() {
    const b = [];
    while (b.length < 7) { const sq = Math.floor(Math.random() * 64); if (sq !== ed.pos && !b.includes(sq)) b.push(sq); }
    ed.blockers = b;
  }
  function reach(from, to) {
    const dx = (to % 8) - (from % 8), dy = (to >> 3) - (from >> 3);
    if (Math.abs(dx) > MID || Math.abs(dy) > MID || (!dx && !dy)) return 0;
    const v = ed.grid[(MID - dy) * N + dx + MID];
    if (!v) return 0;
    const occ = ed.blockers.includes(to);
    if ((occ && v === 2) || (!occ && v === 3)) return 0;
    if (!ed.jump && window.Engine) for (const sq of Engine.PATHS[from * 64 + to]) if (ed.blockers.includes(sq)) return 0;
    return occ ? 2 : 1;
  }
  function renderMini() {
    const m = $('#peMini');
    if (!m) return;
    const img = thumb();
    let h = '';
    for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) {
      const sq = r * 8 + f, k = reach(ed.pos, sq);
      const blk = ed.blockers.includes(sq);
      h += `<i data-sq="${sq}" class="${(r + f) % 2 ? 'lt' : 'dk'}${k === 1 ? ' go' : k === 2 ? ' hit' : ''}">${sq === ed.pos ? `<b style="background-image:url(${img})"></b>` : blk ? `<em class="pc pc-${sq % 3 ? 'b' : 'w'}${'pnbr'[sq % 4]}"></em>` : ''}</i>`;
    }
    m.innerHTML = h;
  }
  function syncMovesUI() {
    $$('#pePaint [data-v]').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === ed.paint));
    $$('#peSym [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === ed.sym));
    $('#peJump').checked = ed.jump;
    const w = worth(ed.grid, ed.jump);
    $('#peStats').innerHTML = `<b>${w.n}</b> squares · worth about <b>${w.v}</b> pawn${w.v === 1 ? '' : 's'}`;
  }

  // ---------------------------------------------------------------------------
  // Pages
  // ---------------------------------------------------------------------------
  function tab(t) {
    if (t !== 'mine' && !ed) ed = blank();
    if (ed) ed.tab = t;
    el().dataset.tab = t;
    $$('#peTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    $$('.pe-pane', el()).forEach((p) => { p.hidden = p.dataset.pane !== t; });
    if (t === 'mine') renderMine();
    if (t === 'draw') { syncDrawUI(); paint(); }
    if (t === 'moves') { $('#peName').value = ed.name; if (!ed.blockers.length) shuffle(); renderGrid(); renderMini(); syncMovesUI(); }
    const d = el().querySelector('.dialog'); if (d) d.scrollTop = 0;
  }
  function renderMine() {
    const cards = list.map((d) => {
      const w = worth(d.grid, d.jump);
      return `<div class="pe-card"><div class="pe-card-art"><i class="pc pc-w${d.id}"></i><i class="pc pc-b${d.id}"></i></div><b>${esc(d.name)}</b><small>${w.n} squares · ≈${w.v}${d.jump ? ' · jumps' : ''}</small><div class="pe-card-acts"><button class="btn tonal rip" data-act="edit" data-id="${d.id}">Edit</button><button class="btn text rip" data-act="del" data-id="${d.id}">Delete</button></div></div>`;
    }).join('');
    $('#peMine').innerHTML = `<button class="pe-card pe-new rip" data-act="new"><svg class="ic"><use href="#i-add"/></svg><b>New piece</b><small>${list.length}/${MAX} saved</small></button>` + cards +
      (list.length ? '' : '<p class="pe-empty">No pieces yet. Draw one, pick its moves and it appears in the spawn bar of Illegal Chess.</p>');
  }
  function startNew() {
    if (list.length >= MAX) { say(`You can keep ${MAX} pieces. Delete one first.`); return; }
    ed = blank();
    usePresetQuiet(DESIGNS[0]);
    ed.name = '';
    tab('draw');
  }
  function usePresetQuiet(d) { drawDesign(d, ed.ix, ed.bx, S); }
  function loadImg(src) { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
  async function editPiece(d) {
    ed = blank(d.id);
    ed.name = d.name; ed.grid = d.grid.slice(); ed.jump = !!d.jump;
    const [a, b] = await Promise.all([loadImg(d.src && d.src.ink), loadImg(d.src && d.src.body)]);
    if (a) ed.ix.drawImage(a, 0, 0); if (b) ed.bx.drawImage(b, 0, 0);
    if (!a && !b) { const w = await loadImg(d.img.w); if (w) ed.ix.drawImage(w, 0, 0, S, S); }
    tab('draw');
  }
  function hasArt() {
    const a = ed.ix.getImageData(0, 0, S, S).data, b = ed.bx.getImageData(0, 0, S, S).data;
    for (let i = 3; i < a.length; i += 16) if (a[i] > 20 || b[i] > 20) return true;
    return false;
  }
  function saveCurrent() {
    ed.name = ($('#peName').value || '').trim().slice(0, 18);
    if (!hasArt()) { say('Draw your piece first.'); tab('draw'); return; }
    if (!ed.grid.some(Boolean)) { say('Pick at least one square it can move to.'); return; }
    if (!ed.name) { $('#peName').focus(); say('Give your piece a name.'); return; }
    let id = ed.id;
    if (!id) {
      if (list.length >= MAX) { say(`You can keep ${MAX} pieces. Delete one first.`); return; }
      let n = 1; while (list.some((d) => d.id === 'x' + n)) n++;
      id = 'x' + n;
    }
    const d = {
      id, name: ed.name, grid: ed.grid.slice(), jump: ed.jump,
      img: { w: compose('w', OUT).toDataURL(), b: compose('b', OUT).toDataURL() },
      src: { ink: ed.ink.toDataURL(), body: ed.body.toDataURL() },
    };
    const i = list.findIndex((x) => x.id === id);
    const old = list.slice();
    if (i >= 0) list[i] = d; else list.push(d);
    if (!persist()) { list = old; return; }
    ed.id = id;
    sync();
    tick('confirm');
    say(`${d.name} saved. Find it in the spawn bar.`);
    tab('mine');
    if (hooks.onSaved) hooks.onSaved(d);
  }

  function open(where) {
    build();
    hooks.openDialog ? hooks.openDialog(el()) : (el().hidden = false);
    if (where === 'new' && list.length < MAX) startNew();
    else if (where && typeof where === 'object') editPiece(where);
    else tab(list.length ? 'mine' : (startNew(), 'draw'));
  }
  function close() {
    if (hooks.closeDialog) hooks.closeDialog(el()); else el().hidden = true;
    if (hooks.onClose) hooks.onClose();
  }

  sync();
  window.ICCustom = {
    init(h) { hooks = Object.assign(hooks, h || {}); sync(); },
    open, close,
    get list() { return list; },
    ids: () => list.map((d) => d.id),
    get: (id) => list.find((d) => d.id === id),
    defs: () => list.map((d) => ({ id: d.id, name: d.name, grid: d.grid, jump: d.jump })),
    _test: { MOVES, DESIGNS, compose: (c) => compose(c, OUT).toDataURL(), state: () => ed },
  };
})();
