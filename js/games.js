/*
 * illChess Games: Checkers, Connect 4, Tic-tac-toe, Dots & Boxes, Snakes & Ladders and Ludo.
 * Every game can be played against an AI (three levels) or pass-and-play on one phone.
 * Self-contained: renders into #gamesDlg and only uses the app's CSS variables for colours.
 */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rnd = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const KEY = 'illegalchess-games';
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (_) { store = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (_) { /* ignore */ } };
  const opt = (k, d) => (store[k] != null ? store[k] : d);
  const setOpt = (k, v) => { store[k] = v; save(); };
  const motion = () => !document.documentElement.classList.contains('reduce-motion') && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function buzz(ms) { try { if (window.AndroidBridge && AndroidBridge.haptic) AndroidBridge.haptic('tick'); else if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (_) { /* ignore */ } }

  // --- tiny synth for game sounds ---
  let AC = null;
  function blip(f, d, type, vol) {
    try {
      const s = JSON.parse(localStorage.getItem('illegalchess-settings') || '{}');
      if (s.sound === false) return;
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(vol || 0.12, AC.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + (d || 0.12));
      o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + (d || 0.12));
    } catch (_) { /* ignore */ }
  }
  const SFX = {
    move: () => blip(520, 0.08, 'triangle'),
    drop: () => { blip(300, 0.1, 'sine', 0.18); setTimeout(() => blip(180, 0.12, 'sine', 0.12), 60); },
    capture: () => { blip(220, 0.12, 'square', 0.08); setTimeout(() => blip(140, 0.14, 'square', 0.06), 70); },
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.18, 'triangle', 0.14), i * 110)),
    lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => blip(f, 0.22, 'sine', 0.12), i * 150)),
    dice: () => { for (let i = 0; i < 5; i++) setTimeout(() => blip(800 + rnd(600), 0.03, 'square', 0.04), i * 60); },
    box: () => blip(880, 0.1, 'triangle', 0.12),
  };

  // ---------------------------------------------------------------------------
  // Shell: hub + game screen
  // ---------------------------------------------------------------------------
  const ICONS = {
    checkers: '<svg viewBox="0 0 48 48"><rect x="4" y="4" width="40" height="40" rx="8" fill="var(--g-board2)"/><path d="M4 4h20v20H4zM24 24h20v20H24z" fill="var(--g-board1)"/><circle cx="14" cy="34" r="7" fill="#d23c3c" stroke="#8c1c1c" stroke-width="2"/><circle cx="34" cy="14" r="7" fill="#262626" stroke="#000" stroke-width="2"/><path d="M30 13l2-3 2 3 2-3 2 3v3h-8z" fill="#f5c84b"/></svg>',
    connect4: '<svg viewBox="0 0 48 48"><rect x="4" y="8" width="40" height="34" rx="7" fill="#2b5fd9"/><g fill="#fff"><circle cx="14" cy="18" r="4.5"/><circle cx="24" cy="18" r="4.5"/><circle cx="34" cy="18" r="4.5"/></g><circle cx="14" cy="31" r="4.5" fill="#f2c230"/><circle cx="24" cy="31" r="4.5" fill="#e03b3b"/><circle cx="34" cy="31" r="4.5" fill="#f2c230"/><circle cx="24" cy="18" r="4.5" fill="#e03b3b"/></svg>',
    ttt: '<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round"><path d="M18 6v36M30 6v36M6 18h36M6 30h36" stroke="var(--md-outline)" stroke-width="3"/><path d="M8 8l7 7M15 8l-7 7" stroke="#e5484d" stroke-width="3.5"/><circle cx="24" cy="24" r="4" stroke="#3b82f6" stroke-width="3.5"/><path d="M32 32l7 7M39 32l-7 7" stroke="#e5484d" stroke-width="3.5"/></svg>',
    dots: '<svg viewBox="0 0 48 48"><rect x="10" y="10" width="14" height="14" fill="#3b82f6" opacity=".35"/><path d="M10 10h14v14H10zM24 10h14M38 10v14M10 24v14" stroke="var(--md-on-surface)" stroke-width="3" fill="none" stroke-linecap="round"/><g fill="var(--md-on-surface)"><circle cx="10" cy="10" r="3"/><circle cx="24" cy="10" r="3"/><circle cx="38" cy="10" r="3"/><circle cx="10" cy="24" r="3"/><circle cx="24" cy="24" r="3"/><circle cx="38" cy="24" r="3"/><circle cx="10" cy="38" r="3"/><circle cx="24" cy="38" r="3"/><circle cx="38" cy="38" r="3"/></g></svg>',
    snakes: '<svg viewBox="0 0 48 48"><rect x="4" y="4" width="40" height="40" rx="8" fill="#ffe7a3"/><path d="M14 40V10M24 40V10M14 16h10M14 24h10M14 32h10" stroke="#9a6a2f" stroke-width="3" stroke-linecap="round"/><path d="M36 10c-8 4 6 10-2 16s4 10-4 14" stroke="#2fa84f" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="36" cy="10" r="3.5" fill="#2fa84f"/></svg>',
    ludo: '<svg viewBox="0 0 48 48"><rect x="4" y="4" width="18" height="18" rx="4" fill="#e5484d"/><rect x="26" y="4" width="18" height="18" rx="4" fill="#30a46c"/><rect x="26" y="26" width="18" height="18" rx="4" fill="#f5c400"/><rect x="4" y="26" width="18" height="18" rx="4" fill="#3b82f6"/><path d="M24 14l10 10-10 10-10-10z" fill="#fff"/><circle cx="13" cy="13" r="4" fill="#fff"/><circle cx="35" cy="35" r="4" fill="#fff"/></svg>',
  };
  const GAMES = [
    { id: 'checkers', name: 'Checkers', sub: 'Jump, capture, crown kings', ai: true },
    { id: 'connect4', name: 'Connect 4', sub: 'Four in a row wins', ai: true },
    { id: 'ttt', name: 'Tic-tac-toe', sub: 'The classic 3×3', ai: true },
    { id: 'dots', name: 'Dots & Boxes', sub: 'Close boxes, steal chains', ai: true },
    { id: 'snakes', name: 'Snakes & Ladders', sub: 'Climb up, slide down', ai: true, party: true },
    { id: 'ludo', name: 'Ludo', sub: 'Race all four tokens home', ai: true, party: true },
  ];
  const LEVELS = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];

  let dlg = null, cur = null, token = 0;
  function build() {
    if (dlg) return dlg;
    dlg = h(`<div class="scrim page" id="gamesDlg" hidden>
      <div class="dialog games-dialog" role="dialog" aria-modal="true">
        <div class="page-bar"><button class="icon-btn page-back rip" id="gamesClose" aria-label="Back"><svg class="ic"><use href="#i-back"/></svg></button><div class="page-bar-title" id="gamesBarTitle">Games</div></div>
        <div class="gm-hub" id="gmHub">
          <div class="page-hero"><div class="page-title">Games</div></div>
          <p class="gm-lead">Six more board games, each with its own AI. Play the computer or pass the phone to a friend.</p>
          <div class="gm-grid" id="gmGrid"></div>
        </div>
        <div class="gm-play" id="gmPlay" hidden>
          <div class="gm-head">
            <div class="gm-title" id="gmTitle"></div>
            <div class="gm-opts" id="gmOpts"></div>
          </div>
          <div class="gm-status" id="gmStatus"></div>
          <div class="gm-stage" id="gmStage"></div>
          <div class="gm-actions"><button class="btn tonal rip" id="gmHubBtn"><svg class="ic"><use href="#i-back"/></svg>All games</button><button class="btn filled rip" id="gmNew"><svg class="ic"><use href="#i-play"/></svg>New game</button></div>
        </div>
      </div>
    </div>`);
    document.body.appendChild(dlg);
    $('#gmGrid', dlg).innerHTML = GAMES.map((g) => {
      const w = (store['w_' + g.id] || 0), p = (store['p_' + g.id] || 0);
      return `<button class="game-tile glass-card rip" data-g="${g.id}"><span class="gt-ic">${ICONS[g.id]}</span><b>${g.name}</b><small>${g.sub}</small><em class="gt-rec">${p ? `${w} won · ${p} played` : 'New'}</em></button>`;
    }).join('');
    $('#gmGrid', dlg).addEventListener('click', (e) => { const b = e.target.closest('.game-tile'); if (b) startGame(b.dataset.g); });
    $('#gamesClose', dlg).addEventListener('click', () => { if (cur) showHub(); else close(); });
    $('#gmHubBtn', dlg).addEventListener('click', showHub);
    $('#gmNew', dlg).addEventListener('click', () => cur && startGame(cur.id));
    return dlg;
  }
  function refreshTiles() {
    if (!dlg) return;
    dlg.querySelectorAll('.game-tile').forEach((b) => {
      const id = b.dataset.g, w = store['w_' + id] || 0, p = store['p_' + id] || 0;
      $('.gt-rec', b).textContent = p ? `${w} won · ${p} played` : 'New';
    });
  }
  function record(id, won) { store['p_' + id] = (store['p_' + id] || 0) + 1; if (won) store['w_' + id] = (store['w_' + id] || 0) + 1; save(); refreshTiles(); }
  function open(id) {
    build();
    dlg.hidden = false; dlg.classList.remove('closing');
    if (id) startGame(id); else showHub();
  }
  function close() {
    if (!dlg || dlg.hidden) return;
    token++;
    dlg.classList.add('closing');
    setTimeout(() => { dlg.hidden = true; dlg.classList.remove('closing'); }, 200);
  }
  function showHub() {
    token++;
    cur = null;
    $('#gmHub', dlg).hidden = false; $('#gmPlay', dlg).hidden = true;
    $('#gamesBarTitle', dlg).textContent = 'Games';
    dlg.querySelector('.dialog').scrollTop = 0;
    refreshTiles();
  }
  function status(html, cls) { const s = $('#gmStatus', dlg); s.innerHTML = html; s.className = 'gm-status' + (cls ? ' ' + cls : ''); }
  function seg(key, items, val, onChange) {
    const el = h(`<div class="seg gm-seg">${items.map(([v, l]) => `<button class="${String(v) === String(val) ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`);
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; setOpt(key, isNaN(b.dataset.v) ? b.dataset.v : Number(b.dataset.v)); onChange(); });
    return el;
  }
  function startGame(id) {
    build();
    token++;
    const g = GAMES.find((x) => x.id === id);
    cur = { id, t: token };
    $('#gmHub', dlg).hidden = true; $('#gmPlay', dlg).hidden = false;
    $('#gmTitle', dlg).innerHTML = `<span class="gt-ic sm">${ICONS[id]}</span>${g.name}`;
    $('#gamesBarTitle', dlg).textContent = g.name;
    const opts = $('#gmOpts', dlg); opts.innerHTML = '';
    const restart = () => startGame(id);
    if (g.party) {
      opts.appendChild(seg(id + '_n', [[2, '2P'], [3, '3P'], [4, '4P']], opt(id + '_n', id === 'ludo' ? 4 : 2), restart));
      opts.appendChild(seg(id + '_mode', [['ai', 'You + bots'], ['pp', 'Pass & play']], opt(id + '_mode', 'ai'), restart));
    } else {
      opts.appendChild(seg(id + '_mode', [['ai', 'vs AI'], ['pp', '2 players']], opt(id + '_mode', 'ai'), restart));
    }
    if (opt(id + '_mode', 'ai') === 'ai' && id !== 'snakes') opts.appendChild(seg(id + '_lvl', LEVELS, opt(id + '_lvl', 'medium'), restart));
    const stage = $('#gmStage', dlg); stage.innerHTML = ''; stage.className = 'gm-stage gm-' + id;
    dlg.querySelector('.dialog').scrollTop = 0;
    ({ checkers: Checkers, connect4: Connect4, ttt: TicTacToe, dots: Dots, snakes: Snakes, ludo: Ludo })[id](stage, cur.t);
  }
  const alive = (t) => t === token && dlg && !dlg.hidden;
  const vsAI = (id) => opt(id + '_mode', 'ai') === 'ai';
  const level = (id) => opt(id + '_lvl', 'medium');
  function finish(id, html, humanWon, cls) {
    status(html, cls || (humanWon === true ? 'win' : humanWon === false ? 'lose' : ''));
    if (humanWon === true) { SFX.win(); confettiBurst(); } else if (humanWon === false) SFX.lose(); else SFX.win();
    if (vsAI(id)) record(id, humanWon === true);
  }
  function confettiBurst() {
    if (!motion()) return;
    const host = $('#gmStage', dlg);
    const box = h('<div class="gm-confetti"></div>');
    const cols = ['#e5484d', '#30a46c', '#f5c400', '#3b82f6', '#a855f7'];
    for (let i = 0; i < 36; i++) {
      const p = document.createElement('i');
      p.style.background = cols[i % cols.length];
      p.style.left = 50 + (Math.random() - 0.5) * 20 + '%';
      p.style.setProperty('--dx', (Math.random() - 0.5) * 420 + 'px');
      p.style.setProperty('--dy', -(160 + Math.random() * 260) + 'px');
      p.style.setProperty('--r', rnd(720) + 'deg');
      p.style.animationDelay = rnd(120) + 'ms';
      box.appendChild(p);
    }
    host.appendChild(box);
    setTimeout(() => box.remove(), 1800);
  }

  // ---------------------------------------------------------------------------
  // Tic-tac-toe (perfect minimax on Hard)
  // ---------------------------------------------------------------------------
  function TicTacToe(stage, t) {
    const id = 'ttt', ai = vsAI(id), lv = level(id);
    const b = Array(9).fill(null);
    let turn = 'X', over = false;
    const human = 'X';
    const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    const winner = (s) => { for (const l of LINES) if (s[l[0]] && s[l[0]] === s[l[1]] && s[l[0]] === s[l[2]]) return { p: s[l[0]], l }; return s.every(Boolean) ? { p: null } : null; };
    function minimax(s, p, depth) {
      const w = winner(s);
      if (w) return { score: w.p === 'O' ? 10 - depth : w.p === 'X' ? depth - 10 : 0 };
      let best = { score: p === 'O' ? -99 : 99, i: -1 };
      for (let i = 0; i < 9; i++) if (!s[i]) {
        s[i] = p; const r = minimax(s, p === 'O' ? 'X' : 'O', depth + 1); s[i] = null;
        if (p === 'O' ? r.score > best.score : r.score < best.score) best = { score: r.score, i };
      }
      return best;
    }
    const grid = h(`<div class="ttt-grid">${b.map((_, i) => `<button class="ttt-cell" data-i="${i}" aria-label="Cell ${i + 1}"></button>`).join('')}<svg class="ttt-line" viewBox="0 0 3 3"><line id="tttLine" x1="0" y1="0" x2="0" y2="0"/></svg></div>`);
    stage.appendChild(grid);
    const cells = [...grid.querySelectorAll('.ttt-cell')];
    const mark = (p) => (p === 'X' ? '<svg viewBox="0 0 40 40" class="mk x"><path d="M9 9l22 22M31 9L9 31"/></svg>' : '<svg viewBox="0 0 40 40" class="mk o"><circle cx="20" cy="20" r="12"/></svg>');
    function play(i) {
      if (over || b[i]) return;
      b[i] = turn; cells[i].innerHTML = mark(turn); cells[i].classList.add('on'); SFX.move(); buzz();
      const w = winner(b);
      if (w) {
        over = true;
        if (w.l) {
          const c = (k) => [k % 3 + 0.5, Math.floor(k / 3) + 0.5];
          const [x1, y1] = c(w.l[0]), [x2, y2] = c(w.l[2]); const ln = $('#tttLine', grid);
          ln.setAttribute('x1', x1); ln.setAttribute('y1', y1); ln.setAttribute('x2', x2); ln.setAttribute('y2', y2); grid.classList.add('done');
          w.l.forEach((k) => cells[k].classList.add('win'));
        }
        if (!w.p) finish(id, "It's a draw. Nobody wins at perfect tic-tac-toe!", null);
        else if (ai) finish(id, w.p === human ? 'You win! 🎉' : 'The AI wins this one.', w.p === human);
        else finish(id, `${w.p} wins!`, null, 'win');
        return;
      }
      turn = turn === 'X' ? 'O' : 'X';
      status(ai ? (turn === human ? 'Your move (X)' : 'AI is thinking…') : `${turn} to move`);
      if (ai && turn !== human) setTimeout(() => { if (!alive(t)) return; aiMove(); }, 380);
    }
    function aiMove() {
      const free = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
      const smart = lv === 'hard' ? 1 : lv === 'medium' ? 0.7 : 0.25;
      play(Math.random() < smart ? minimax(b.slice(), 'O', 0).i : free[rnd(free.length)]);
    }
    grid.addEventListener('click', (e) => { const c = e.target.closest('.ttt-cell'); if (!c || (ai && turn !== human)) return; play(Number(c.dataset.i)); });
    status(ai ? 'Your move (X). You go first.' : 'X to move');
  }

  // ---------------------------------------------------------------------------
  // Connect 4 (negamax + alpha-beta)
  // ---------------------------------------------------------------------------
  function Connect4(stage, t) {
    const id = 'connect4', ai = vsAI(id), lv = level(id);
    const W = 7, H = 6;
    const b = Array(W * H).fill(0); // row 0 = bottom; 1 = red (you), 2 = yellow
    let turn = 1, over = false, busy = false;
    const at = (c, r) => b[r * W + c];
    const top = (s, c) => { for (let r = 0; r < H; r++) if (!s[r * W + c]) return r; return -1; };
    function winLine(s, p) {
      const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        if (s[r * W + c] !== p) continue;
        for (const [dc, dr] of dirs) {
          const cells = [[c, r]];
          for (let k = 1; k < 4; k++) { const cc = c + dc * k, rr = r + dr * k; if (cc < 0 || cc >= W || rr < 0 || rr >= H || s[rr * W + cc] !== p) break; cells.push([cc, rr]); }
          if (cells.length === 4) return cells;
        }
      }
      return null;
    }
    function scoreWin(w, p) {
      const o = 3 - p; let mine = 0, theirs = 0, empty = 0;
      for (const v of w) { if (v === p) mine++; else if (v === o) theirs++; else empty++; }
      if (mine === 4) return 1000;
      if (mine === 3 && empty === 1) return 6;
      if (mine === 2 && empty === 2) return 2;
      if (theirs === 3 && empty === 1) return -5;
      return 0;
    }
    function evaluate(s, p) {
      let sc = 0;
      for (let r = 0; r < H; r++) if (s[r * W + 3] === p) sc += 3; else if (s[r * W + 3] === 3 - p) sc -= 3;
      for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        if (c + 3 < W) sc += scoreWin([s[r * W + c], s[r * W + c + 1], s[r * W + c + 2], s[r * W + c + 3]], p);
        if (r + 3 < H) sc += scoreWin([s[r * W + c], s[(r + 1) * W + c], s[(r + 2) * W + c], s[(r + 3) * W + c]], p);
        if (c + 3 < W && r + 3 < H) sc += scoreWin([s[r * W + c], s[(r + 1) * W + c + 1], s[(r + 2) * W + c + 2], s[(r + 3) * W + c + 3]], p);
        if (c + 3 < W && r - 3 >= 0) sc += scoreWin([s[r * W + c], s[(r - 1) * W + c + 1], s[(r - 2) * W + c + 2], s[(r - 3) * W + c + 3]], p);
      }
      return sc;
    }
    const ORDER = [3, 2, 4, 1, 5, 0, 6];
    function negamax(s, depth, a, bt, p) {
      const o = 3 - p;
      if (winLine(s, o)) return -100000 - depth;
      if (s.every(Boolean)) return 0;
      if (depth === 0) return evaluate(s, p);
      let best = -Infinity;
      for (const c of ORDER) {
        const r = top(s, c); if (r < 0) continue;
        s[r * W + c] = p;
        const v = -negamax(s, depth - 1, -bt, -a, o);
        s[r * W + c] = 0;
        if (v > best) best = v;
        if (v > a) a = v;
        if (a >= bt) break;
      }
      return best;
    }
    function bestCol() {
      const depth = lv === 'hard' ? 7 : lv === 'medium' ? 4 : 1;
      const s = b.slice();
      let best = -Infinity, bc = 3;
      const cand = [];
      for (const c of ORDER) {
        const r = top(s, c); if (r < 0) continue;
        s[r * W + c] = 2;
        const v = -negamax(s, depth - 1, -Infinity, Infinity, 1) + (lv === 'easy' ? Math.random() * 40 : Math.random() * 0.5);
        s[r * W + c] = 0;
        cand.push(c);
        if (v > best) { best = v; bc = c; }
      }
      if (lv === 'easy' && Math.random() < 0.3) return cand[rnd(cand.length)];
      return bc;
    }
    const el = h(`<div class="c4-wrap"><div class="c4-arrows">${Array.from({ length: W }, (_, c) => `<i data-c="${c}"></i>`).join('')}</div><div class="c4-board">${Array.from({ length: W * H }, (_, i) => { const c = i % W, r = H - 1 - Math.floor(i / W); return `<div class="c4-cell" data-c="${c}" data-r="${r}"><span></span></div>`; }).join('')}</div></div>`);
    stage.appendChild(el);
    const cellEl = (c, r) => el.querySelector(`.c4-cell[data-c="${c}"][data-r="${r}"] span`);
    async function drop(c) {
      if (over || busy) return;
      const r = top(b, c); if (r < 0) return;
      busy = true;
      b[r * W + c] = turn;
      const s = cellEl(c, r);
      s.className = 'p' + turn;
      s.style.setProperty('--fall', (H - r) * 100 + '%');
      if (motion()) { s.classList.add('fall'); await sleep(Math.min(520, 160 + (H - r) * 55)); }
      SFX.drop(); buzz(12);
      busy = false;
      const wl = winLine(b, turn);
      if (wl) {
        over = true; wl.forEach(([cc, rr]) => cellEl(cc, rr).classList.add('win'));
        if (ai) finish(id, turn === 1 ? 'Four in a row! You win! 🎉' : 'The AI connected four.', turn === 1);
        else finish(id, `${turn === 1 ? 'Red' : 'Yellow'} wins!`, null, 'win');
        return;
      }
      if (b.every(Boolean)) { over = true; finish(id, 'Board full: a draw.', null); return; }
      turn = 3 - turn;
      el.dataset.turn = turn;
      status(ai ? (turn === 1 ? 'Your turn (red). Tap a column.' : 'AI is thinking…') : `${turn === 1 ? 'Red' : 'Yellow'} to move`);
      if (ai && turn === 2) setTimeout(() => { if (alive(t)) drop(bestCol()); }, 260);
    }
    el.addEventListener('click', (e) => { const x = e.target.closest('[data-c]'); if (!x || (ai && turn === 2)) return; drop(Number(x.dataset.c)); });
    el.dataset.turn = 1;
    status(ai ? 'Your turn (red). Tap a column.' : 'Red to move');
  }

  // ---------------------------------------------------------------------------
  // Checkers (English draughts: forced captures, multi-jumps, kings)
  // ---------------------------------------------------------------------------
  function Checkers(stage, t) {
    const id = 'checkers', ai = vsAI(id), lv = level(id);
    // 1 = red man (you, moving up), 2 = red king, -1 = black man, -2 = black king
    const b = Array(64).fill(0);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) { if (r < 3) b[r * 8 + c] = -1; else if (r > 4) b[r * 8 + c] = 1; }
    let turn = 1, over = false, sel = -1, busy = false, lastPath = null;
    const side = (v) => Math.sign(v);
    function jumpsFrom(s, from, path, captured, out) {
      const v = s[from], r = Math.floor(from / 8), c = from % 8;
      const dirs = Math.abs(v) === 2 ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : v > 0 ? [[-1, 1], [-1, -1]] : [[1, 1], [1, -1]];
      let found = false;
      for (const [dr, dc] of dirs) {
        const mr = r + dr, mc = c + dc, tr = r + 2 * dr, tc = c + 2 * dc;
        if (tr < 0 || tr > 7 || tc < 0 || tc > 7) continue;
        const mid = mr * 8 + mc, to = tr * 8 + tc;
        if (side(s[mid]) !== -side(v) || s[to] !== 0 || captured.includes(mid)) continue;
        found = true;
        const s2 = s.slice(); s2[to] = v; s2[from] = 0; s2[mid] = 0;
        const crowned = Math.abs(v) === 1 && ((v > 0 && tr === 0) || (v < 0 && tr === 7));
        if (crowned) { s2[to] = v * 2; out.push({ path: [...path, to], caps: [...captured, mid], crown: true }); continue; } // crowning ends the turn
        jumpsFrom(s2, to, [...path, to], [...captured, mid], out);
      }
      if (!found && path.length > 1) out.push({ path, caps: captured });
    }
    function moves(s, p) {
      const caps = [], steps = [];
      for (let i = 0; i < 64; i++) {
        if (side(s[i]) !== p) continue;
        jumpsFrom(s, i, [i], [], caps);
        const r = Math.floor(i / 8), c = i % 8, v = s[i];
        const dirs = Math.abs(v) === 2 ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : v > 0 ? [[-1, 1], [-1, -1]] : [[1, 1], [1, -1]];
        for (const [dr, dc] of dirs) { const tr = r + dr, tc = c + dc; if (tr >= 0 && tr < 8 && tc >= 0 && tc < 8 && !s[tr * 8 + tc]) steps.push({ path: [i, tr * 8 + tc], caps: [] }); }
      }
      return caps.length ? caps : steps;
    }
    function apply(s, m) {
      const s2 = s.slice(), from = m.path[0], to = m.path[m.path.length - 1];
      let v = s2[from]; s2[from] = 0;
      for (const c of m.caps) s2[c] = 0;
      const tr = Math.floor(to / 8);
      if (Math.abs(v) === 1 && ((v > 0 && tr === 0) || (v < 0 && tr === 7))) v *= 2;
      s2[to] = v;
      return s2;
    }
    function evalB(s) { // from black's (AI) point of view
      let sc = 0;
      for (let i = 0; i < 64; i++) {
        const v = s[i]; if (!v) continue;
        const r = Math.floor(i / 8), c = i % 8;
        let w = Math.abs(v) === 2 ? 175 : 100;
        if (Math.abs(v) === 1) w += (v < 0 ? r : 7 - r) * 4; // advancement
        if (c >= 2 && c <= 5 && r >= 2 && r <= 5) w += 6;
        if ((v === -1 && r === 0) || (v === 1 && r === 7)) w += 8; // back rank guard
        sc += v < 0 ? w : -w;
      }
      return sc;
    }
    function search(s, depth, a, bt, p) {
      const ms = moves(s, p);
      if (!ms.length) return p === -1 ? -10000 - depth : 10000 + depth;
      if (depth === 0) return evalB(s);
      if (p === -1) { let best = -Infinity; for (const m of ms) { best = Math.max(best, search(apply(s, m), depth - 1, a, bt, 1)); a = Math.max(a, best); if (a >= bt) break; } return best; }
      let best = Infinity; for (const m of ms) { best = Math.min(best, search(apply(s, m), depth - 1, a, bt, -1)); bt = Math.min(bt, best); if (a >= bt) break; } return best;
    }
    function aiPick() {
      const ms = shuffle(moves(b, -1));
      if (lv === 'easy' && Math.random() < 0.5) return ms[0];
      const depth = lv === 'hard' ? 7 : lv === 'medium' ? 4 : 2;
      let best = -Infinity, bm = ms[0];
      for (const m of ms) { const v = search(apply(b, m), depth - 1, -Infinity, Infinity, 1); if (v > best) { best = v; bm = m; } }
      return bm;
    }
    const el = h(`<div class="ck-board">${Array.from({ length: 64 }, (_, i) => `<div class="ck-sq${(Math.floor(i / 8) + (i % 8)) % 2 ? ' dk' : ''}" data-i="${i}"></div>`).join('')}<div class="ck-pieces"></div></div>`);
    stage.appendChild(el);
    const pl = $('.ck-pieces', el);
    const pieces = new Map(); // square -> element
    function draw() {
      pl.innerHTML = ''; pieces.clear();
      for (let i = 0; i < 64; i++) if (b[i]) {
        const p = h(`<div class="ck-pc ${b[i] > 0 ? 'red' : 'blk'}${Math.abs(b[i]) === 2 ? ' king' : ''}"><i></i></div>`);
        p.style.transform = `translate(${(i % 8) * 100}%, ${Math.floor(i / 8) * 100}%)`;
        pl.appendChild(p); pieces.set(i, p);
      }
      hl();
    }
    function hl() {
      el.querySelectorAll('.ck-sq').forEach((q) => q.classList.remove('sel', 'tgt', 'can', 'last'));
      if (lastPath) lastPath.forEach((i) => el.children[i].classList.add('last'));
      if (over || (ai && turn === -1)) return;
      const ms = moves(b, turn);
      new Set(ms.map((m) => m.path[0])).forEach((i) => el.children[i].classList.add('can'));
      if (sel >= 0) { el.children[sel].classList.add('sel'); ms.filter((m) => m.path[0] === sel).forEach((m) => el.children[m.path[m.path.length - 1]].classList.add('tgt')); }
    }
    async function doMove(m) {
      busy = true;
      const p = pieces.get(m.path[0]);
      for (let k = 1; k < m.path.length; k++) {
        const to = m.path[k];
        if (p) p.style.transform = `translate(${(to % 8) * 100}%, ${Math.floor(to / 8) * 100}%)`;
        if (m.caps[k - 1] != null) { const cp = pieces.get(m.caps[k - 1]); if (cp) cp.classList.add('gone'); SFX.capture(); } else SFX.move();
        buzz();
        if (motion()) await sleep(230);
      }
      b.splice(0, 64, ...apply(b, m));
      lastPath = m.path;
      sel = -1; busy = false;
      turn = -turn;
      draw();
      const ms = moves(b, turn);
      if (!ms.length) {
        over = true; hl();
        const winner = -turn;
        if (ai) finish(id, winner === 1 ? 'You win! The AI has no moves left. 👑' : 'The AI wins. No moves left for you.', winner === 1);
        else finish(id, `${winner === 1 ? 'Red' : 'Black'} wins!`, null, 'win');
        return;
      }
      const forced = ms[0].caps.length ? ' Capture is forced!' : '';
      status((ai ? (turn === 1 ? 'Your move (red).' : 'AI is thinking…') : `${turn === 1 ? 'Red' : 'Black'} to move.`) + (turn === 1 || !ai ? forced : ''));
      if (ai && turn === -1) setTimeout(() => { if (alive(t)) doMove(aiPick()); }, 320);
    }
    el.addEventListener('click', (e) => {
      if (over || busy || (ai && turn === -1)) return;
      const q = e.target.closest('.ck-sq') || (e.target.closest('.ck-pc') && null);
      let i;
      if (q) i = Number(q.dataset.i);
      else { const r = el.getBoundingClientRect(); i = Math.floor(((e.clientY - r.top) / r.height) * 8) * 8 + Math.floor(((e.clientX - r.left) / r.width) * 8); }
      const ms = moves(b, turn);
      if (sel >= 0) { const m = ms.find((x) => x.path[0] === sel && x.path[x.path.length - 1] === i); if (m) { doMove(m); return; } }
      if (side(b[i]) === turn && ms.some((m) => m.path[0] === i)) { sel = i; buzz(); hl(); }
      else if (side(b[i]) === turn) { status('That piece cannot move. ' + (ms[0].caps.length ? 'You must capture!' : '')); sel = -1; hl(); }
    });
    draw();
    status(ai ? 'Your move (red). Tap a piece, then where it goes.' : 'Red to move');
  }

  // ---------------------------------------------------------------------------
  // Dots & Boxes (4×4 boxes; the AI avoids giving away boxes and counts chains)
  // ---------------------------------------------------------------------------
  function Dots(stage, t) {
    const id = 'dots', ai = vsAI(id), lv = level(id);
    const N = 4; // boxes per side
    const lines = new Map(); // key -> player
    const boxes = Array(N * N).fill(0);
    const score = [0, 0, 0];
    let turn = 1, over = false;
    const hk = (r, c) => `h${r},${c}`, vk = (r, c) => `v${r},${c}`;
    const all = [];
    for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) all.push(hk(r, c));
    for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) all.push(vk(r, c));
    const sides = (L, r, c) => [hk(r, c), hk(r + 1, c), vk(r, c), vk(r, c + 1)].filter((k) => L.has(k)).length;
    const boxesOf = (k) => {
      const [r, c] = k.slice(1).split(',').map(Number), out = [];
      if (k[0] === 'h') { if (r > 0) out.push([r - 1, c]); if (r < N) out.push([r, c]); } else { if (c > 0) out.push([r, c - 1]); if (c < N) out.push([r, c]); }
      return out;
    };
    function completes(L, k) { return boxesOf(k).filter(([r, c]) => sides(L, r, c) === 3).length; }
    function givesAway(L, k) { return boxesOf(k).some(([r, c]) => sides(L, r, c) === 2); }
    function chainGift(L, k) {
      // Simulate the opponent greedily taking every box after we play k.
      const L2 = new Set(L); L2.add(k);
      let n = 0, again = true;
      while (again) {
        again = false;
        for (const x of all) if (!L2.has(x) && completes(L2, x)) { n += completes(L2, x); L2.add(x); again = true; }
      }
      return n;
    }
    function aiLine() {
      const free = all.filter((k) => !lines.has(k));
      const L = new Set(lines.keys());
      const take = free.filter((k) => completes(L, k));
      if (take.length && (lv !== 'easy' || Math.random() < 0.7)) return take[rnd(take.length)];
      const safe = free.filter((k) => !givesAway(L, k));
      if (safe.length && lv !== 'easy') return safe[rnd(safe.length)];
      if (lv === 'hard' || (lv === 'medium' && Math.random() < 0.6)) {
        let best = null, bn = 99;
        for (const k of shuffle(free.slice())) { const g = chainGift(L, k); if (g < bn) { bn = g; best = k; } }
        return best;
      }
      return free[rnd(free.length)];
    }
    const S = 100 / N;
    const svgLines = all.map((k) => {
      const [r, c] = k.slice(1).split(',').map(Number);
      const [x1, y1, x2, y2] = k[0] === 'h' ? [c * S, r * S, (c + 1) * S, r * S] : [c * S, r * S, c * S, (r + 1) * S];
      return `<g class="db-l" data-k="${k}"><line class="hit" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line class="ln" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/></g>`;
    }).join('');
    const svgBoxes = boxes.map((_, i) => `<rect class="db-b" id="db${i}" x="${(i % N) * S + 1.5}" y="${Math.floor(i / N) * S + 1.5}" width="${S - 3}" height="${S - 3}" rx="2"/>`).join('');
    const dots = []; for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) dots.push(`<circle class="db-d" cx="${c * S}" cy="${r * S}" r="1.9"/>`);
    const el = h(`<div class="db-wrap"><div class="db-score"><span class="p1">You <b id="dbS1">0</b></span><span class="p2"><b id="dbS2">0</b> ${ai ? 'AI' : 'Player 2'}</span></div><svg class="db" viewBox="-5 -5 110 110">${svgBoxes}${svgLines}${dots.join('')}</svg></div>`);
    if (!ai) el.querySelector('.p1').innerHTML = 'Player 1 <b id="dbS1">0</b>';
    stage.appendChild(el);
    async function play(k) {
      if (over || lines.has(k)) return;
      const L = new Set(lines.keys());
      const made = boxesOf(k).filter(([r, c]) => sides(L, r, c) === 3);
      lines.set(k, turn);
      const g = el.querySelector(`[data-k="${k}"]`); g.classList.add('on', 'p' + turn);
      SFX.move(); buzz();
      for (const [r, c] of made) { boxes[r * N + c] = turn; score[turn]++; const bx = $('#db' + (r * N + c), el); bx.classList.add('p' + turn, 'on'); SFX.box(); }
      $('#dbS1', el).textContent = score[1]; $('#dbS2', el).textContent = score[2];
      if (lines.size === all.length) {
        over = true;
        const w = score[1] > score[2] ? 1 : score[2] > score[1] ? 2 : 0;
        if (ai) finish(id, w === 1 ? `You win ${score[1]}–${score[2]}! 🎉` : w === 2 ? `AI wins ${score[2]}–${score[1]}.` : 'A draw!', w === 1 ? true : w === 2 ? false : null);
        else finish(id, w ? `Player ${w} wins ${Math.max(score[1], score[2])}–${Math.min(score[1], score[2])}!` : 'A draw!', null, 'win');
        return;
      }
      if (!made.length) turn = 3 - turn;
      el.dataset.turn = turn;
      status(ai ? (turn === 1 ? (made.length ? 'Box! Go again.' : 'Your turn: tap a gap between two dots.') : 'AI is thinking…') : `Player ${turn}${made.length ? ' scores and goes again' : ' to move'}`);
      if (ai && turn === 2) { await sleep(made.length ? 420 : 520); if (alive(t)) play(aiLine()); }
    }
    el.addEventListener('click', (e) => { const g = e.target.closest('.db-l'); if (!g || (ai && turn === 2)) return; play(g.dataset.k); });
    el.dataset.turn = 1;
    status(ai ? 'Your turn: tap a gap between two dots. Close a box to score and go again.' : 'Player 1 to move');
  }

  // ---------------------------------------------------------------------------
  // Dice widget (Snakes & Ladders, Ludo)
  // ---------------------------------------------------------------------------
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const dieFace = (n) => `<div class="die-face">${Array.from({ length: 9 }, (_, i) => `<i${PIPS[n].includes(i) ? ' class="on"' : ''}></i>`).join('')}</div>`;
  async function rollDie(el) {
    SFX.dice();
    const n = 1 + rnd(6);
    if (motion()) {
      el.classList.add('rolling');
      for (let k = 0; k < 7; k++) { el.innerHTML = dieFace(1 + rnd(6)); await sleep(55); }
      el.classList.remove('rolling');
    }
    el.innerHTML = dieFace(n);
    buzz(14);
    return n;
  }

  // ---------------------------------------------------------------------------
  // Snakes & Ladders
  // ---------------------------------------------------------------------------
  const PCOL = ['#e5484d', '#3b82f6', '#30a46c', '#f5c400'];
  const PNAME = ['Red', 'Blue', 'Green', 'Yellow'];
  function Snakes(stage, t) {
    const id = 'snakes', ai = vsAI(id), n = opt(id + '_n', 2);
    const LAD = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
    const SNK = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
    const pos = Array(n).fill(0);
    let turn = 0, over = false, busy = false;
    const xy = (sq) => { const i = sq - 1, r = Math.floor(i / 10), c = r % 2 ? 9 - (i % 10) : i % 10; return [c * 10 + 5, (9 - r) * 10 + 5]; };
    let cells = '';
    for (let row = 9; row >= 0; row--) for (let k = 0; k < 10; k++) {
      const c = k, sq = row * 10 + (row % 2 ? 10 - c : c + 1);
      cells += `<div class="sl-c${(row + c) % 2 ? ' alt' : ''}"><span>${sq}</span></div>`;
    }
    let art = '';
    for (const [a, z] of Object.entries(LAD)) {
      const [x1, y1] = xy(+a), [x2, y2] = xy(z), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L * 2.2, ny = dx / L * 2.2;
      let rungs = ''; const steps = Math.max(2, Math.round(L / 5));
      for (let i = 1; i < steps; i++) { const f = i / steps, px = x1 + dx * f, py = y1 + dy * f; rungs += `<line x1="${px - nx}" y1="${py - ny}" x2="${px + nx}" y2="${py + ny}"/>`; }
      art += `<g class="sl-lad"><line x1="${x1 - nx}" y1="${y1 - ny}" x2="${x2 - nx}" y2="${y2 - ny}"/><line x1="${x1 + nx}" y1="${y1 + ny}" x2="${x2 + nx}" y2="${y2 + ny}"/>${rungs}</g>`;
    }
    const SC = ['#2fa84f', '#d9480f', '#7c3aed', '#0e7490', '#c2185b'];
    Object.entries(SNK).forEach(([a, z], i) => {
      const [x1, y1] = xy(+a), [x2, y2] = xy(z), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, w = Math.min(7, L / 5);
      const p = `M${x1},${y1} C${x1 + dx * 0.3 + nx * w},${y1 + dy * 0.3 + ny * w} ${x1 + dx * 0.7 - nx * w},${y1 + dy * 0.7 - ny * w} ${x2},${y2}`;
      art += `<g class="sl-snk"><path d="${p}" stroke="${SC[i % SC.length]}"/><path d="${p}" class="sl-belly"/><circle cx="${x1}" cy="${y1}" r="2.6" fill="${SC[i % SC.length]}"/><circle cx="${x1 - 0.9}" cy="${y1 - 0.8}" r=".6" fill="#fff"/><circle cx="${x1 + 0.9}" cy="${y1 - 0.8}" r=".6" fill="#fff"/></g>`;
    });
    const el = h(`<div class="sl-wrap"><div class="sl-board">${cells}<svg class="sl-art" viewBox="0 0 100 100">${art}</svg><div class="sl-tokens">${pos.map((_, i) => `<i class="sl-tk" style="--c:${PCOL[i]}"></i>`).join('')}</div></div>
      <div class="dice-row"><div class="sl-players">${pos.map((_, i) => `<span class="pl" style="--c:${PCOL[i]}"><i></i>${ai ? (i ? 'Bot ' + i : 'You') : PNAME[i]}</span>`).join('')}</div><button class="die" id="slDie" aria-label="Roll the dice">${dieFace(1 + rnd(6))}</button></div></div>`);
    stage.appendChild(el);
    const tks = [...el.querySelectorAll('.sl-tk')];
    function place(i) {
      const [x, y] = pos[i] ? xy(pos[i]) : [-4, 95];
      const off = [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]][i];
      tks[i].style.left = x + off[0] + '%'; tks[i].style.top = y + off[1] + '%';
    }
    pos.forEach((_, i) => place(i));
    function mark() { el.querySelectorAll('.sl-players .pl').forEach((p, i) => p.classList.toggle('on', i === turn)); }
    async function turnGo() {
      if (over || busy) return;
      busy = true;
      const d = await rollDie($('#slDie', el));
      const i = turn;
      if (pos[i] + d > 100) status(`${who(i)} rolled ${d}: needs exactly ${100 - pos[i]} to finish.`);
      else {
        for (let k = 0; k < d; k++) { pos[i]++; place(i); SFX.move(); if (motion()) await sleep(150); }
        if (LAD[pos[i]]) { await sleep(180); pos[i] = LAD[pos[i]]; tks[i].classList.add('jump'); place(i); blip(660, 0.25, 'triangle'); status(`${who(i)} climbs a ladder to ${pos[i]}! 🪜`); await sleep(motion() ? 520 : 0); tks[i].classList.remove('jump'); }
        else if (SNK[pos[i]]) { await sleep(180); pos[i] = SNK[pos[i]]; tks[i].classList.add('slide'); place(i); blip(200, 0.35, 'sawtooth', 0.06); status(`${who(i)} hits a snake and slides to ${pos[i]}! 🐍`); await sleep(motion() ? 620 : 0); tks[i].classList.remove('slide'); }
        else status(`${who(i)} rolled ${d}.`);
        if (pos[i] === 100) { over = true; busy = false; mark(); if (ai) finish(id, i === 0 ? 'You reached 100 first! 🎉' : `${who(i)} wins the race.`, i === 0); else finish(id, `${PNAME[i]} wins!`, null, 'win'); return; }
      }
      if (d !== 6) turn = (turn + 1) % n; else status($('#gmStatus', dlg).textContent + ' Rolled a 6: roll again!');
      busy = false;
      mark();
      if (ai && turn !== 0) { await sleep(650); if (alive(t)) turnGo(); }
    }
    const who = (i) => (ai ? (i ? 'Bot ' + i : 'You') : PNAME[i]);
    $('#slDie', el).addEventListener('click', () => { if (ai && turn !== 0) return; turnGo(); });
    mark();
    status(ai ? 'Tap the dice to roll. Exactly 100 wins; a 6 rolls again.' : `${PNAME[0]} rolls first. Tap the dice.`);
  }

  // ---------------------------------------------------------------------------
  // Ludo (4 colours, 4 tokens, safe stars, captures, exact finish, 6 = extra roll)
  // ---------------------------------------------------------------------------
  function Ludo(stage, t) {
    const id = 'ludo', ai = vsAI(id), lv = level(id), n = opt(id + '_n', 4);
    const COLS = ['#e5484d', '#30a46c', '#f5c400', '#3b82f6'], NAMES = ['Red', 'Green', 'Yellow', 'Blue'];
    const seats = n === 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    const TRACK = [];
    const push = (r, c) => TRACK.push([r, c]);
    for (let c = 1; c <= 5; c++) push(6, c);
    for (let r = 5; r >= 0; r--) push(r, 6);
    push(0, 7); push(0, 8);
    for (let r = 1; r <= 5; r++) push(r, 8);
    for (let c = 9; c <= 14; c++) push(6, c);
    push(7, 14); push(8, 14);
    for (let c = 13; c >= 9; c--) push(8, c);
    for (let r = 9; r <= 14; r++) push(r, 8);
    push(14, 7); push(14, 6);
    for (let r = 13; r >= 9; r--) push(r, 6);
    for (let c = 5; c >= 0; c--) push(8, c);
    push(7, 0); push(6, 0);
    const START = [0, 13, 26, 39];
    const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
    const HOMECOL = [[[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]];
    const BASE = [[[1.5, 1.5], [1.5, 3.5], [3.5, 1.5], [3.5, 3.5]], [[1.5, 10.5], [1.5, 12.5], [3.5, 10.5], [3.5, 12.5]], [[10.5, 10.5], [10.5, 12.5], [12.5, 10.5], [12.5, 12.5]], [[10.5, 1.5], [10.5, 3.5], [12.5, 1.5], [12.5, 3.5]]];
    // progress: -1 base, 0..50 track, 51..55 home column, 56 home
    const prog = [0, 1, 2, 3].map(() => [-1, -1, -1, -1]);
    let si = 0, over = false, busy = false, rolled = 0, sixes = 0;
    const abs = (p, k) => (START[p] + k) % 52;
    const cellOf = (p, k, j) => {
      if (k < 0) return BASE[p][j];
      if (k <= 50) { const [r, c] = TRACK[abs(p, k)]; return [r + 0.5, c + 0.5]; }
      if (k <= 55) { const [r, c] = HOMECOL[p][k - 51]; return [r + 0.5, c + 0.5]; }
      return [[7, 6.2], [6.2, 7], [7, 7.8], [7.8, 7]][p].map((v) => v + 0.5);
    };
    let grid = '';
    const colAt = (r, c) => {
      for (let p = 0; p < 4; p++) if (HOMECOL[p].some(([a, b]) => a === r && b === c)) return p;
      const ti = TRACK.findIndex(([a, b]) => a === r && b === c);
      if (ti >= 0) { const p = START.indexOf(ti); return p >= 0 ? p : -2; }
      return -1;
    };
    for (let r = 0; r < 15; r++) for (let c = 0; c < 15; c++) {
      const ti = TRACK.findIndex(([a, b]) => a === r && b === c);
      const p = colAt(r, c);
      if (ti >= 0 || p >= 0) grid += `<div class="ld-c${p >= 0 ? ' col' : ''}${SAFE.has(ti) ? ' safe' : ''}" style="grid-area:${r + 1}/${c + 1};${p >= 0 ? `--c:${COLS[p]}` : ''}">${SAFE.has(ti) && START.indexOf(ti) < 0 ? '★' : ''}</div>`;
    }
    const bases = [[0, 0], [0, 9], [9, 9], [9, 0]].map(([r, c], p) => `<div class="ld-base${seats.includes(p) ? '' : ' off'}" style="grid-area:${r + 1}/${c + 1}/span 6/span 6;--c:${COLS[p]}"><div class="ld-yard">${[0, 1, 2, 3].map(() => '<i></i>').join('')}</div></div>`).join('');
    const el = h(`<div class="ld-wrap"><div class="ld-board">${bases}${grid}<div class="ld-home" style="grid-area:7/7/span 3/span 3"><i style="--c:${COLS[0]}"></i><i style="--c:${COLS[1]}"></i><i style="--c:${COLS[2]}"></i><i style="--c:${COLS[3]}"></i></div><div class="ld-tokens"></div></div>
      <div class="dice-row"><div class="sl-players">${seats.map((p, i) => `<span class="pl" style="--c:${COLS[p]}"><i></i>${ai ? (i ? 'Bot ' + i : 'You') : NAMES[p]}</span>`).join('')}</div><button class="die" id="ldDie" aria-label="Roll the dice">${dieFace(6)}</button></div></div>`);
    stage.appendChild(el);
    const tl = $('.ld-tokens', el);
    const tk = seats.map((p) => [0, 1, 2, 3].map((j) => { const e = h(`<button class="ld-tk" style="--c:${COLS[p]}" aria-label="${NAMES[p]} token ${j + 1}"></button>`); e.dataset.p = p; e.dataset.j = j; tl.appendChild(e); return e; }));
    function place() {
      const counts = new Map();
      seats.forEach((p, i) => prog[p].forEach((k, j) => {
        let [r, c] = cellOf(p, k, j);
        const key = k >= 0 && k <= 55 ? r + ',' + c : null;
        if (key) { const m = counts.get(key) || 0; counts.set(key, m + 1); if (m) { r += (m % 2 ? 0.18 : -0.18); c += (m > 1 ? 0.18 : -0.18); } }
        tk[i][j].style.left = (c / 15) * 100 + '%'; tk[i][j].style.top = (r / 15) * 100 + '%';
        tk[i][j].classList.toggle('done', k === 56);
      }));
    }
    const who = (i) => (ai ? (i ? 'Bot ' + i : 'You') : NAMES[seats[i]]);
    function legal(p, d) {
      const out = [];
      prog[p].forEach((k, j) => {
        if (k === 56) return;
        if (k < 0) { if (d === 6) out.push(j); return; }
        if (k + d <= 56) out.push(j);
      });
      return out;
    }
    function captureAt(p, k) {
      if (k < 0 || k > 50) return [];
      const a = abs(p, k);
      if (SAFE.has(a)) return [];
      const hits = [];
      for (const q of seats) if (q !== p) prog[q].forEach((kk, jj) => { if (kk >= 0 && kk <= 50 && abs(q, kk) === a) hits.push([q, jj]); });
      return hits;
    }
    function danger(p, k) { // how many enemy tokens could hit square k next turn
      if (k < 0 || k > 50) return 0;
      const a = abs(p, k); if (SAFE.has(a)) return 0;
      let n0 = 0;
      for (const q of seats) if (q !== p) prog[q].forEach((kk) => { if (kk >= 0 && kk <= 50) { const dist = (a - abs(q, kk) + 52) % 52; if (dist >= 1 && dist <= 6) n0++; } });
      return n0;
    }
    function aiChoose(p, d, opts) {
      if (lv === 'easy' && Math.random() < 0.5) return opts[rnd(opts.length)];
      let best = opts[0], bs = -1e9;
      for (const j of opts) {
        const k = prog[p][j], nk = k < 0 ? 0 : k + d;
        let s = 0;
        if (nk === 56) s += 60;
        if (k < 0) s += 45;
        s += captureAt(p, nk).length * 80;
        if (nk > 50 && k <= 50) s += 30; // safe in the home column
        if (nk <= 50 && SAFE.has(abs(p, nk))) s += 18;
        if (lv === 'hard') { s -= danger(p, nk) * 22; s += danger(p, k) * 18; }
        s += nk * 0.4 + Math.random() * 2;
        if (s > bs) { bs = s; best = j; }
      }
      return best;
    }
    async function move(p, j, d) {
      const i = seats.indexOf(p);
      const from = prog[p][j];
      if (from < 0) { prog[p][j] = 0; place(); SFX.move(); await sleep(motion() ? 240 : 0); }
      else for (let s = 0; s < d; s++) { prog[p][j]++; place(); SFX.move(); if (motion()) await sleep(130); }
      const hits = captureAt(p, prog[p][j]);
      for (const [q, jj] of hits) { prog[q][jj] = -1; SFX.capture(); buzz(30); }
      place();
      if (hits.length) status(`${who(i)} captured ${hits.length > 1 ? hits.length + ' tokens' : 'a token'}! Bonus roll.`);
      if (prog[p].every((k) => k === 56)) {
        over = true;
        if (ai) finish(id, i === 0 ? 'All four tokens home. You win! 🎉' : `${who(i)} got all tokens home first.`, i === 0);
        else finish(id, `${NAMES[p]} wins!`, null, 'win');
        return 'over';
      }
      return hits.length || prog[p][j] === 56 ? 'bonus' : '';
    }
    function mark(opts) {
      el.querySelectorAll('.sl-players .pl').forEach((x, i) => x.classList.toggle('on', i === si));
      tk.forEach((row, i) => row.forEach((e, j) => e.classList.toggle('can', !!opts && i === si && opts.includes(j))));
    }
    async function next(bonus) {
      if (over) return;
      if (!bonus) { si = (si + 1) % seats.length; sixes = 0; }
      rolled = 0; busy = false;
      mark(null);
      if (ai && si !== 0) { await sleep(500); if (alive(t)) roll(); }
      else status(`${who(si)}: tap the dice to roll.`);
    }
    async function roll() {
      if (over || busy || rolled) return;
      busy = true;
      const p = seats[si];
      const d = await rollDie($('#ldDie', el));
      $('#ldDie', el).style.setProperty('--c', COLS[p]);
      rolled = d;
      if (d === 6) sixes++;
      if (sixes === 3) { status(`${who(si)} rolled three 6s in a row: turn lost!`); await sleep(700); next(false); return; }
      const opts = legal(p, d);
      if (!opts.length) { status(`${who(si)} rolled ${d}: no move.`); await sleep(motion() ? 650 : 100); next(d === 6); return; }
      if (ai && si !== 0) {
        await sleep(350);
        const r = await move(p, aiChoose(p, d, opts), d);
        if (r === 'over') return;
        next(d === 6 || r === 'bonus');
        return;
      }
      if (opts.length === 1 && prog[p][opts[0]] >= 0) { status(`${who(si)} rolled ${d}.`); const r = await move(p, opts[0], d); if (r === 'over') return; next(d === 6 || r === 'bonus'); return; }
      status(`${who(si)} rolled ${d}: tap a glowing token to move it.`);
      busy = false;
      mark(opts);
    }
    tl.addEventListener('click', async (e) => {
      const b = e.target.closest('.ld-tk'); if (!b || !rolled || busy || over) return;
      const p = Number(b.dataset.p), j = Number(b.dataset.j);
      if (p !== seats[si] || (ai && si !== 0)) return;
      if (!legal(p, rolled).includes(j)) return;
      busy = true; mark(null);
      const d = rolled;
      const r = await move(p, j, d);
      if (r === 'over') return;
      next(d === 6 || r === 'bonus');
    });
    $('#ldDie', el).addEventListener('click', () => { if (ai && si !== 0) return; roll(); });
    $('#ldDie', el).style.setProperty('--c', COLS[seats[0]]);
    place(); mark(null);
    status(ai ? 'Tap the dice. Roll a 6 to bring a token out; land on rivals to send them home.' : `${NAMES[seats[0]]} starts. Tap the dice.`);
  }

  window.ICGames = { open, close, isOpen: () => !!dlg && !dlg.hidden, back() { if (!dlg || dlg.hidden) return false; if (cur) showHub(); else close(); return true; }, list: GAMES };
})();
