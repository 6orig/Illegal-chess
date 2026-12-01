/* Illegal Chess: every piece can move to every square, as long as nothing is in the way. */
(() => {
  'use strict';

  const E = window.Engine;
  const T = window.IllegalTheme;
  const N = window.Normal;
  const SF = window.SF;

  // ---------------------------------------------------------------------------
  // Constants & helpers
  // ---------------------------------------------------------------------------
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const FILES = 'abcdefgh';
  const VALUES = E.VALUE;
  const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const COLOR_NAME = { w: 'White', b: 'Black' };
  const PIECE_SETS = [
    { id: 'fresca', name: 'Fresca' },
    { id: 'cardinal', name: 'Cardinal' },
    { id: 'maestro', name: 'Maestro' },
    { id: 'staunty', name: 'Staunty' },
    { id: 'california', name: 'California' },
    { id: 'caliente', name: 'Caliente' },
    { id: 'chessnut', name: 'Chessnut' },
    { id: 'cburnett', name: 'Classic' },
    { id: 'fantasy', name: 'Fantasy' },
    { id: 'spatial', name: 'Spatial' },
    { id: 'celtic', name: 'Celtic' },
    { id: 'rhosgfx', name: 'RhosGFX' },
    { id: 'shapes', name: 'Shapes' },
    { id: 'kiwen-suwi', name: 'Kiwen-suwi' },
    { id: 'firi', name: 'Firi' },
    { id: 'totoy', name: 'Totoy' },
    { id: 'papercut', name: 'Papercut' },
    { id: 'merida', name: 'Merida' },
    { id: 'mpchess', name: 'MPChess' },
    { id: 'icpieces', name: 'IC Pieces' },
    { id: 'gioco', name: 'Gioco' },
    { id: 'tatiana', name: 'Tatiana' },
    { id: 'dubrovny', name: 'Dubrovny' },
    { id: 'anarcandy', name: 'Anarcandy' },
    { id: 'cooke', name: 'Cooke' },
    { id: 'horsey', name: 'Horsey' },
    { id: 'xkcd', name: 'xkcd' },
  ];
  const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
  const EASE_DECEL = 'cubic-bezier(0.05, 0.7, 0.1, 1)';
  const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  const sqName = (sq) => (sq >= 64 ? 'spawn' : FILES[sq % 8] + (Math.floor(sq / 8) + 1));
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const pc = (c, t, cls = '') => `<i class="pc pc-${c}${t}${cls ? ' ' + cls : ''}"></i>`;
  const icon = (id) => `<svg class="ic"><use href="#i-${id}"/></svg>`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  // Low budget mode (Settings → Performance): no motion, no particles, nothing extra on screen.
  const lowBudget = () => document.documentElement.classList.contains('lowb');
  const motionOn = () => (!T || T.motion) && !lowBudget();
  // Fewer particles on weak hardware (low-end phones, software-rendered emulators).
  // Graphics: Budget (static, no blur) / Balanced / Ultra, or Auto (Budget on weak hardware). Set by theme.js.
  let LITE = document.documentElement.classList.contains('lite');
  let FX = lowBudget() ? 0 : LITE ? 0.45 : document.documentElement.classList.contains('ultra') ? 1.15 : 1;
  const clsColor = (k) => (T && T.classColor(k)) || E.CLASSES[k].color;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------------------------------------------------------------------------
  // Settings (persisted)
  // ---------------------------------------------------------------------------
  const SETTINGS_VERSION = 3;
  const DEFAULTS = {
    v: SETTINGS_VERSION, mode: 'bot', bot: 'chaos', level: 3, color: 'w', time: 600,
    turns: true, friendly: true, knights: false, hints: true, sound: true, coach: true, set: 'fresca',
    variant: 'illegal', spawn: true, clash: true, powers: true, nukeCd: 8, b3d: false, nbot: 'stockfish', nlevel: 5, trash: true, trashLevel: 'middle', voice: true, haptics: true, name: '', pack: 'synth',
  };
  let settings = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem('illegalchess-settings') || '{}');
    if (saved.v === 2 || saved.v === SETTINGS_VERSION) settings = { ...DEFAULTS, ...saved, v: SETTINGS_VERSION };
    else {
      if (typeof saved.sound === 'boolean') settings.sound = saved.sound;
      if (typeof saved.hints === 'boolean') settings.hints = saved.hints;
      if (typeof saved.time === 'number') settings.time = saved.time;
    }
  } catch (_) { /* ignore */ }
  if (!E.BOTS.some((b) => b.id === settings.bot)) settings.bot = DEFAULTS.bot;
  if (!N.BOTS.some((b) => b.id === settings.nbot)) settings.nbot = DEFAULTS.nbot;
  if (settings.variant !== 'normal') settings.variant = 'illegal';
  if (!['bot', 'streak', 'online', 'local'].includes(settings.mode)) settings.mode = 'bot';
  if (!['off', 'normal', 'middle', 'strong'].includes(settings.trashLevel)) settings.trashLevel = settings.trash === false ? 'off' : 'middle';
  settings.trash = settings.trashLevel !== 'off';
  if (!PIECE_SETS.some((s) => s.id === settings.set)) settings.set = DEFAULTS.set;
  if (!['synth', 'nes', 'piano', 'futuristic', 'sfx'].includes(settings.pack)) settings.pack = 'synth';
  let PZ = null; // active puzzle / lesson (see the Puzzles & Learn section)
  const saveSettings = () => { try { localStorage.setItem('illegalchess-settings', JSON.stringify(settings)); } catch (_) { /* ignore */ } };
  // Online games use the host's house rules on both devices.
  const rules = () => (G && G.rulesO ? G.rulesO : { friendly: !!settings.friendly, knightJump: !!settings.knights, spawn: settings.spawn !== false && (!G || (G.mode !== 'online' && G.mode !== 'puzzle')) });
  const SPAWN_TYPES = ['p', 'n', 'b', 'r', 'q']; // move.from = 64 + index means "spawned"
  // Custom pieces from the piece editor (js/custom.js) join the spawn list after the standard ones.
  const CUS = () => window.ICCustom || null;
  const spawnTypes = () => (CUS() ? SPAWN_TYPES.concat(CUS().ids()) : SPAWN_TYPES);

  // --- Win streaks (per variant) ---
  const STREAK_KEY = 'illegalchess-streak';
  let streaks = {};
  try { streaks = JSON.parse(localStorage.getItem(STREAK_KEY) || '{}') || {}; } catch (_) { streaks = {}; }
  const streakOf = (v) => streaks[v] || (streaks[v] = { cur: 0, best: 0 });
  const saveStreaks = () => { try { localStorage.setItem(STREAK_KEY, JSON.stringify(streaks)); } catch (_) { /* ignore */ } };
  /** Opponent for streak game k (0-based): the bot rotates and gets one level stronger every win. */
  function streakOpponent(v, k) {
    const list = v === 'normal' ? N.BOTS : E.BOTS;
    const level = Math.min(10, 1 + k);
    let bot = list[(k + (v === 'normal' ? 1 : 0)) % list.length];
    if (v === 'normal' && level >= 9) bot = list[0]; // the last bosses are full Stockfish
    return { bot, level };
  }

  // Variant helpers: Illegal Chess (own engine) or Normal Chess (chess.js + Stockfish).
  const NORMAL = () => (G ? G.variant === 'normal' : settings.variant === 'normal');
  const sNormal = () => settings.variant === 'normal';
  const botList = () => (sNormal() ? N.BOTS : E.BOTS);
  const botKey = () => (sNormal() ? 'nbot' : 'bot');
  const levelKey = () => (sNormal() ? 'nlevel' : 'level');
  const curBot = () => botList().find((b) => b.id === settings[botKey()]) || botList()[0];
  const curLevel = () => Number(settings[levelKey()]);
  const levelInfo = (normal, l) => (normal ? SF.LEVELS[l] : E.LEVELS[l]);
  const shortName = (b) => b.short || b.name.split(' ').slice(-1)[0];
  const sqIdx = (n) => FILES.indexOf(n[0]) + (Number(n[1]) - 1) * 8;
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const figSan = (san) => (/^[KQRBN]/.test(san) ? { fig: san[0].toLowerCase(), text: san.slice(1) } : { fig: null, text: san });

  // ---------------------------------------------------------------------------
  // Game state
  // ---------------------------------------------------------------------------
  let G = null;
  let flipped = false;
  let selected = null;
  let drag = null;
  let hoverSq = null;
  let promoPending = null;
  let botTimer = null;
  let coachTimer = null;
  let lastTick = performance.now();
  const marks = new Set();
  let arrows = [];
  let rightStart = null;
  let newMoveIdx = -1; // move list entry to animate in
  let tagPopIdx = -1;  // coach tag to pop in
  let ON = null;              // online session (room + opponent)
  let QM = null;              // quick-match search in progress
  let applyingRemote = false; // true while applying the opponent's move
  let trashAt = 0;
  let chatAt = 0;

  function initialBoard() {
    const b = new Array(64).fill(null);
    const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    let id = 0;
    for (let f = 0; f < 8; f++) {
      b[f] = { id: id++, color: 'w', type: back[f] };
      b[8 + f] = { id: id++, color: 'w', type: 'p' };
      b[48 + f] = { id: id++, color: 'b', type: 'p' };
      b[56 + f] = { id: id++, color: 'b', type: back[f] };
    }
    return b;
  }

  /** Board array (with stable piece ids) from the placement part of a FEN. */
  function boardFromFen(fen) {
    const b = new Array(64).fill(null);
    let id = 0;
    fen.split(' ')[0].split('/').forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { f += Number(ch); continue; }
        b[(7 - i) * 8 + f] = { id: id++, color: ch === ch.toUpperCase() ? 'w' : 'b', type: ch.toLowerCase() };
        f++;
      }
    });
    return b;
  }

  function createGame(status, o = {}) {
    if (o.mode !== 'puzzle') { PZ = null; document.documentElement.classList.remove('pz', 'pz-lesson'); }
    clearTimeout(botTimer);
    clearTimeout(coachTimer);
    hideTalk();
    hidePrompt();
    const human = o.human || (settings.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.color);
    const streak = !o.mode && settings.mode === 'streak';
    const mode = o.mode || (settings.mode === 'streak' ? 'bot' : settings.mode === 'online' ? 'local' : settings.mode);
    const time = o.time != null ? Number(o.time) : Number(settings.time);
    let bot = curBot(), level = curLevel();
    if (streak) ({ bot, level } = streakOpponent(settings.variant, streakOf(settings.variant).cur));
    const board = o.fen ? boardFromFen(o.fen) : initialBoard();
    const normal = o.variant ? o.variant === 'normal' : sNormal();
    if (normal) SF.cancel();
    G = {
      status, // 'idle' | 'playing' | 'over'
      variant: normal ? 'normal' : 'illegal',
      mode,
      streak,
      streakN: streak ? streakOf(settings.variant).cur + 1 : 0,
      rulesO: o.rules || null,
      bot,
      level,
      human,
      botColor: other(human),
      time,
      board,
      startFen: o.fen || null,
      turn: o.fen ? o.fen.split(' ')[1] : 'w',
      moves: [],
      positions: [board],
      view: 0,
      clocks: { w: time * 1000, b: time * 1000 },
      lastMoveAt: performance.now(),
      slowTaunted: false,
      started: false,
      over: null,
      botThinking: false,
      coachTyping: false,
    };
    if (normal) {
      G.chess = o.fen ? new window.Chess(o.fen) : new window.Chess();
      G.evals = new Map(); // FEN -> white-POV evaluation (or a pending Promise)
      G.legal = legalMap();
    }
    selected = null;
    drag = null;
    promoPending = null;
    marks.clear();
    arrows = [];
    flipped = (G.mode === 'bot' || G.mode === 'online' || G.mode === 'puzzle') && human === 'b';
    promoEl.hidden = true;
    closeDialog($('#modal'), true);
    buildSquares();
    renderAll(false);
  }

  function startGame(o) {
    createGame('playing', o && o.mode ? o : {});
    sound('start');
    showTab('moves');
    dealIn();
    if (motionOn()) { squaresEl.classList.remove('wave'); void squaresEl.offsetWidth; squaresEl.classList.add('wave'); setTimeout(() => squaresEl.classList.remove('wave'), 1400); }
    if (G.mode === 'local') { try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { window.scrollTo(0, 0); } resize.last = 0; resize(); }
    if (G.mode === 'online') {
      setCoach(null, `Online vs ${esc(ON ? ON.oppName : 'Friend')}`, `You play <b>${G.human === 'w' ? 'White' : 'Black'}</b>. ${G.human === 'w' ? 'You move first.' : 'Your friend moves first.'} ${NORMAL() ? 'Classic rules.' : 'Illegal Chess rules.'}`, '');
    } else if (G.mode === 'bot') {
      const head = G.streak ? `<span class="streak-tag">Streak game ${G.streakN}</span> ` : '';
      setCoach(null, `${head}${esc(G.bot.name)} <span class="dim">· level ${G.level} · ${levelInfo(NORMAL(), G.level).elo}</span>`, `“${esc(G.bot.intro)}”`, '', G.bot.img);
      setTimeout(() => trash('start', true), 900);
    } else if (NORMAL()) {
      setCoach(null, 'Coach', 'Pass &amp; Play, classic rules. Stockfish grades every move.', '');
    } else {
      setCoach(null, 'Coach', 'Pass &amp; Play started. Open a line to the enemy king and take it. I will grade every move.', '');
    }
    if (NORMAL()) {
      if (!SF.available()) snackbar('Stockfish could not start on this device. A simple fallback bot will play.');
      analysePos(G.chess.fen());
    }
    maybeBotMove();
    renderChat();
    setTimeout(logLayout, 600);
  }

  const isLive = () => G.view === G.positions.length - 1;
  const viewBoard = () => G.positions[G.view];

  /** Review for move i, computed lazily (the reviewer runs a small search). */
  function rev(i) {
    const m = G.moves[i];
    if (G.variant === 'normal') return m.review; // filled in asynchronously by Stockfish
    if (!m.review && m.drop) m.review = spawnReview(i);
    if (!m.review) m.review = E.classify(G.positions[i], { from: m.from, to: m.to, promo: m.promo }, m.rules);
    return m.review;
  }

  function canSelect(sq) {
    const p = G.board[sq];
    if (!p || G.status !== 'playing' || !isLive() || promoPending) return false;
    if (G.mode === 'puzzle') return p.color === G.human && G.turn === G.human && !!PZ && !PZ.busy;
    if (G.mode === 'bot' || G.mode === 'online') return p.color === G.human && G.turn === G.human && !G.botThinking;
    if (settings.turns || G.variant === 'normal') return p.color === G.turn;
    return true;
  }

  function canMove(from, to) {
    if (from === to || from < 0 || to < 0 || !canSelect(from)) return false;
    if (G.variant === 'normal') return !!(G.legal.get(from) && G.legal.get(from).has(to));
    if (!hzMoveOk(G.board, from, to)) return false;
    return kingEats(G.board, from, to) || E.canReach(G.board, from, to, rules());
  }

  // Would this move have been legal in boring, normal chess? (ignores check)
  function isLegalish(board, from, to, moves) {
    const p = board[from], t = board[to];
    if (!p || (t && t.color === p.color)) return false;
    const fx = from % 8, fy = from >> 3, tx = to % 8, ty = to >> 3;
    const dx = tx - fx, dy = ty - fy, ax = Math.abs(dx), ay = Math.abs(dy);
    const clear = () => {
      const sx = Math.sign(dx), sy = Math.sign(dy);
      let x = fx + sx, y = fy + sy;
      while (x !== tx || y !== ty) { if (board[y * 8 + x]) return false; x += sx; y += sy; }
      return true;
    };
    switch (p.type) {
      case 'n': return ax * ay === 2;
      case 'k': return Math.max(ax, ay) === 1 || !!castleInfo(board, from, to, moves);
      case 'r': return (dx === 0 || dy === 0) && clear();
      case 'b': return ax === ay && clear();
      case 'q': return (dx === 0 || dy === 0 || ax === ay) && clear();
      case 'p': {
        const dir = p.color === 'w' ? 1 : -1, start = p.color === 'w' ? 1 : 6;
        if (dx === 0 && !t) {
          if (dy === dir) return true;
          if (dy === 2 * dir && fy === start && !board[(fy + dir) * 8 + fx]) return true;
        }
        return ax === 1 && dy === dir && !!t;
      }
    }
    return false;
  }

  // Castling still works (when it would be legal-ish), because tradition.
  function castleInfo(board, from, to, moves) {
    const p = board[from];
    if (!p || p.type !== 'k') return null;
    const home = p.color === 'w' ? 0 : 7;
    if (from !== home * 8 + 4 || (to !== home * 8 + 6 && to !== home * 8 + 2)) return null;
    const kingSide = to === home * 8 + 6;
    const rookFrom = home * 8 + (kingSide ? 7 : 0);
    const rookTo = home * 8 + (kingSide ? 5 : 3);
    const rook = board[rookFrom];
    if (!rook || rook.type !== 'r' || rook.color !== p.color) return null;
    const between = kingSide ? [5, 6] : [1, 2, 3];
    if (between.some((f) => board[home * 8 + f])) return null;
    const touched = (sq) => moves.some((m) => m.from === sq || m.to === sq);
    if (touched(from) || touched(rookFrom)) return null;
    return { rookFrom, rookTo, kingSide };
  }

  function buildSan(m) {
    if (m.drop) return { fig: m.drop === 'p' ? null : m.drop, text: (m.drop === 'p' ? 'P' : '') + '@' + sqName(m.to) + (m.check ? '+' : '') };
    if (m.castle) return { fig: null, text: m.castle.kingSide ? 'O-O' : 'O-O-O' };
    let text = '';
    if (m.type === 'p') text = (m.captured ? FILES[m.from % 8] + 'x' : '') + sqName(m.to);
    else text = (m.captured ? 'x' : '') + sqName(m.to);
    if (m.promo) text += '=' + m.promo.toUpperCase();
    if (m.kingCapture) text += '#';
    return { fig: m.type === 'p' ? null : m.type, text };
  }

  const sanHtml = (color, san) => (san.fig ? pc(color, san.fig, 'fig') : '') + esc(san.text);

  // --- Normal chess -----------------------------------------------------------
  function legalMap() {
    const map = new Map();
    for (const mv of G.chess.moves({ verbose: true })) {
      const f = sqIdx(mv.from);
      if (!map.has(f)) map.set(f, new Set());
      map.get(f).add(sqIdx(mv.to));
    }
    return map;
  }

  function makeMoveNormal(from, to, promo) {
    const fenBefore = G.chess.fen();
    const p = G.board[from];
    if (!p) return;
    const needsPromo = p.type === 'p' && (to >> 3) === (p.color === 'w' ? 7 : 0);
    let mv;
    try { mv = G.chess.move({ from: sqName(from), to: sqName(to), promotion: needsPromo ? (promo || 'q') : undefined }); } catch (_) { mv = null; }
    if (!mv) return;
    const prev = G.board;
    const board = prev.slice();
    let captured = board[to], capSq = to;
    if (mv.flags.includes('e')) { capSq = to + (p.color === 'w' ? -8 : 8); captured = board[capSq]; board[capSq] = null; }
    board[to] = mv.promotion ? { ...p, type: mv.promotion } : p;
    board[from] = null;
    let castle = null;
    if (mv.flags.includes('k') || mv.flags.includes('q')) {
      const home = from >> 3, ks = mv.flags.includes('k');
      castle = { rookFrom: home * 8 + (ks ? 7 : 0), rookTo: home * 8 + (ks ? 5 : 3), kingSide: ks };
      board[castle.rookTo] = board[castle.rookFrom];
      board[castle.rookFrom] = null;
    }
    const m = {
      from, to, capSq, color: p.color, type: p.type, captured: captured || null, promo: mv.promotion || null, illegal: false, kingCapture: false,
      friendly: false, castle, review: null, san: figSan(mv.san), sanRaw: mv.san, check: G.chess.inCheck(), mate: G.chess.isCheckmate(),
      cmove: mv, fenBefore, fenAfter: G.chess.fen(),
    };
    G.board = board;
    G.moves.push(m);
    G.positions.push(board);
    G.view = G.positions.length - 1;
    G.turn = other(p.color);
    G.legal = legalMap();
    afterPush(m);
    if (!G.started && G.time > 0) { G.started = true; lastTick = performance.now(); }
    selected = null;
    marks.clear();
    arrows = [];
    newMoveIdx = G.moves.length - 1;
    sound(m.check ? 'check' : captured ? 'capture' : castle ? 'castle' : 'move');
    if (G.mode !== 'puzzle') { coachTyping(true); reviewMove(G.moves.length - 1); }

    const c = G.chess;
    if (c.isCheckmate()) { endGame(p.color, 'by checkmate'); return; }
    if (c.isStalemate()) { endGame(null, 'by stalemate'); return; }
    if (c.isInsufficientMaterial()) { endGame(null, 'by insufficient material'); return; }
    if (c.isThreefoldRepetition()) { endGame(null, 'by repetition'); return; }
    if (c.isDrawByFiftyMoves()) { endGame(null, 'by the 50-move rule'); return; }
    renderAll(true);
    if (m.check) checkFx(other(p.color));
    maybeBotMove();
  }

  /** Stockfish evaluation of a position (white POV), cached by FEN. */
  function analysePos(fen) {
    const game = G;
    const cached = G.evals.get(fen);
    if (cached) return cached instanceof Promise ? cached : Promise.resolve(cached);
    const c = new window.Chess(fen);
    const stm = c.turn();
    let ev = null;
    if (c.isCheckmate()) ev = { cp: null, mate: 0, mateFor: other(stm), best: null };
    else if (c.isDraw() || c.isStalemate()) ev = { cp: 0, mate: null, best: null };
    if (ev) { G.evals.set(fen, ev); return Promise.resolve(ev); }
    const pr = SF.analyse(fen, { movetime: LITE ? 450 : 700 }).then((res) => {
      const top = N.toWhite(res.lines[0], stm) || { cp: 0, mate: null };
      const e = { cp: top.cp, mate: top.mate, best: res.best, second: N.toWhite(res.lines[1], stm), depth: res.depth };
      game.evals.set(fen, e);
      if (G === game) renderEval();
      return e;
    }, (err) => { game.evals.delete(fen); throw err; });
    G.evals.set(fen, pr);
    return pr;
  }

  function reviewMove(i) {
    const game = G, m = G.moves[i];
    Promise.all([analysePos(m.fenBefore), analysePos(m.fenAfter)]).then(([before, after]) => {
      if (G !== game || G.moves[i] !== m) return;
      m.review = N.classify({ before, after, move: m.cmove, fenBefore: m.fenBefore, fenAfter: m.fenAfter, mated: m.mate });
      console.log('IC-SF review ' + m.sanRaw + ' ' + m.review.cls);
      onReviewed(i);
    }).catch(() => {
      if (G !== game || G.moves[i] !== m || m.review) return;
      if (!SF.available()) { m.review = { cls: 'ok', text: 'Stockfish is unavailable, so this move could not be graded.', accuracy: 60 }; onReviewed(i); }
    });
  }

  function onReviewed(i) {
    reactToReview(i);
    if (i === G.moves.length - 1) G.coachTyping = false;
    tagPopIdx = i;
    if (G.view - 1 === i) renderCoach(true);
    renderPieces(true);
    renderMoves();
    renderEval();
    if (!$('#modal').hidden && G.over) { $('#reviewTable').hidden = !settings.coach; $('#reviewTable').innerHTML = reviewSummary(); }
  }

  /** The king that is in check wobbles and its square flashes. */
  function checkFx(color) {
    if (!motionOn()) return;
    const k = E.findKing(G.board, color);
    if (k < 0) return;
    const el = pieceEls.get(G.board[k].id);
    setTimeout(() => {
      if (el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
      const s = squareEls[k]; s.classList.remove('check-flash'); void s.offsetWidth; s.classList.add('check-flash');
      shock(k, clsColor('blunder'));
    }, 260);
  }

  /** Checkmate: the mated king topples over. */
  function mateFx(color) {
    const k = E.findKing(G.board, color);
    if (k < 0 || !motionOn()) return;
    const el = pieceEls.get(G.board[k].id);
    if (!el) return;
    const tf = el._tf;
    const dir = color === 'w' ? 1 : -1;
    el._topple = el.animate([
      { transform: tf },
      { transform: tf + ` rotate(${-10 * dir}deg)`, offset: 0.25 },
      { transform: tf + ` translate(${dir * 14}%, 12%) rotate(${dir * 90}deg) scale(.94)` },
    ], { duration: 900, delay: 380, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
    setTimeout(() => { burst(k, clsColor('blunder'), 26, 1.6); shock(k, clsColor('blunder')); shakeBoard(); }, 1150);
  }

  function makeMove(from, to, promo) {
    if (G.mode === 'puzzle' && PZ && !PZ.auto && !pzAccept(from, to, promo)) return;
    if (G.variant === 'normal') return makeMoveNormal(from, to, promo);
    if (from >= 64) return makeSpawn(spawnTypes()[from - 64], to);
    if (!clashPass && clashOk(from, to)) { startClash(from, to, promo); return; }
    const prev = G.board;
    const board = prev.slice();
    const p = board[from];
    const captured = board[to];
    const castle = castleInfo(prev, from, to, G.moves);
    const illegal = !isLegalish(prev, from, to, G.moves);
    const chomp = kingEats(prev, from, to);
    board[to] = promo ? { ...p, type: promo } : p;
    board[from] = null;
    if (castle && !captured) {
      board[castle.rookTo] = board[castle.rookFrom];
      board[castle.rookFrom] = null;
    }
    const kingCapture = !!captured && captured.type === 'k';
    const m = {
      from, to, color: p.color, type: p.type, captured, promo, illegal, kingCapture, review: null, rules: rules(),
      friendly: !!captured && captured.color === p.color,
      castle: castle && !captured ? castle : null,
    };
    if (chomp) m.chomp = true;
    m.san = buildSan(m);

    G.board = board;
    G.moves.push(m);
    G.positions.push(board);
    G.view = G.positions.length - 1;
    G.turn = other(p.color);
    afterPush(m);
    if (!G.started && G.time > 0) { G.started = true; lastTick = performance.now(); }
    selected = null;
    marks.clear();
    arrows = [];
    newMoveIdx = G.moves.length - 1;

    sound(captured ? 'capture' : 'move');
    haptic(captured ? 'capture' : 'move');
    coachTyping(true);

    if (kingCapture) {
      if (captured.color === p.color) endGame(other(p.color), 'by royal self-destruction');
      else endGame(p.color, 'by king capture');
      return;
    }
    renderAll(true);
    // Nobody can move (only possible with friendly fire off): stalemate.
    if ((G.mode !== 'local' || settings.turns) && !E.generateMoves(board, G.turn, rules()).length) {
      endGame(null, 'by stalemate');
      return;
    }
    maybeBotMove();
  }

  // ---------------------------------------------------------------------------
  // Clash mode (Illegal Chess): capturing an enemy right next to you starts a tap fight
  // (js/clash.js). Win it and the capture happens; lose it and the defender takes your piece.
  // ---------------------------------------------------------------------------
  let clashPass = false, CLASH_ODDS = 0.1, WIPE_ODDS = 0.01;
  function clashOk(from, to) {
    if (!settings.clash || !window.ICClash || G.variant === 'normal' || applyingRemote) return false;
    if ((G.mode !== 'bot' && G.mode !== 'local') || G.status !== 'playing' || G.clashing) return false;
    const p = G.board[from], t = G.board[to];
    if (!p || !t || t.color === p.color) return false;
    if (Math.max(Math.abs((from % 8) - (to % 8)), Math.abs((from >> 3) - (to >> 3))) !== 1) return false;
    return Math.random() < CLASH_ODDS; // a clash only breaks out 10% of the time
  }
  function startClash(from, to, promo) {
    const game = G, a = G.board[from], d = G.board[to];
    G.clashing = true;
    selected = null; marks.clear();
    updateSquares();
    haptic('confirm');
    ICClash.start({
      attacker: { color: a.color, type: a.type }, defender: { color: d.color, type: d.type },
      human: G.mode === 'bot' ? G.human : null, level: G.level || 5, botId: G.bot && G.bot.id, botName: G.bot && G.bot.name,
      pc, names: Object.fromEntries(Object.keys(NAMES).map((k) => [k, NAMES[k].charAt(0).toUpperCase() + NAMES[k].slice(1)])),
      value: (t) => VALUES[t] || 3, haptic, soundOn: () => settings.sound !== false, lowb: lowBudget(),
    }).then((winner) => {
      if (G !== game) return;
      G.clashing = false;
      lastTick = performance.now(); // the clock was paused during the fight
      if (G.status !== 'playing') return;
      // 1 in 100 clashes wipes the whole board: whoever won the clash wins the game.
      if (Math.random() < WIPE_ODDS) { boardWipe(winner === 'attacker' ? a.color : d.color); return; }
      if (winner === 'attacker') {
        clashPass = true;
        try { makeMove(from, to, promo); } finally { clashPass = false; }
        const m = G.moves[G.moves.length - 1];
        if (m && m.from === from && m.to === to) m.clash = 'won';
      } else clashLoss(from, to);
    });
  }
  function clashLoss(from, to) {
    const board = G.board.slice();
    const p = board[from], d = board[to];
    board[from] = null;
    const m = {
      from, to, color: p.color, type: p.type, captured: null, lost: p, promo: null, illegal: true, kingCapture: false, rules: rules(),
      friendly: false, castle: null, check: false, clash: 'lost',
      review: { cls: 'miss', text: `Lost the clash! The ${NAMES[d.type]} fought back and took the ${NAMES[p.type]}.`, best: null },
    };
    m.san = { fig: p.type === 'p' ? null : p.type, text: '⚔' + sqName(to) + '✗' };
    G.board = board;
    G.moves.push(m);
    G.positions.push(board);
    G.view = G.positions.length - 1;
    G.turn = other(p.color);
    afterPush(m);
    if (!G.started && G.time > 0) { G.started = true; lastTick = performance.now(); }
    selected = null; marks.clear(); arrows = [];
    newMoveIdx = G.moves.length - 1;
    sound('capture'); haptic('capture');
    if (p.type === 'k') { endGame(d.color, 'by winning a king clash'); return; }
    renderAll(true);
    if ((G.mode !== 'local' || settings.turns) && !E.generateMoves(board, G.turn, rules()).length) { endGame(null, 'by stalemate'); return; }
    maybeBotMove();
  }


  // ---------------------------------------------------------------------------
  // Board powers (Illegal chess vs a bot / Pass & Play), in the bar under the board. Each one uses
  // your turn and has a cooldown counted in your own turns. Kings are immune to all of them except
  // the Final Strike, which unlocks when your death counter reaches KILL_MAX eliminations.
  // Every power first builds a *plan* (all random rolls included), the cutscene shows exactly that
  // plan, then it is committed as one move. Cooldowns and kills come from the move list, so
  // takebacks just work, and the bot scores plans to pick its chaos.
  // ---------------------------------------------------------------------------
  const KILL_MAX = 10;
  const POWERS = {
    sniper: { name: 'Sniper', aim: 'enemy', cd: 4, hint: 'Tap an enemy piece to lock on. Unblockable shot.' },
    note: { name: 'Death Note', aim: 'enemy', cd: 7, hint: 'Tap an enemy piece to write its name. Counts as 2 kills.' },
    nuke: { name: 'Nuke', aim: 'any', cd: 0, hint: 'Tap a square. Radius 1 is vaporised, radius 2 gets a 40% heart attack (both sides). Kings survive.' },
    santa: { name: 'Santa', aim: 'none', cd: 7, hint: '' },
    gorilla: { name: 'Gorilla', aim: 'any', cd: 12, hint: 'Tap a square. The gorilla ground-pounds everything within 3 squares (both sides, closer = deadlier).' },
    pacman: { name: 'Pac-Man', aim: 'any', cd: 6, hint: 'Tap a square. Pac-Man spawns there and chomps 5 squares in the juiciest straight line (he wraps around edges).' },
    laser: { name: 'Orbital Laser', aim: 'enemy', cd: 6, hint: 'Tap an enemy piece. A beam from orbit vaporises it and melts the square.' },
    airstrike: { name: 'Carpet Bomb', aim: 'any', cd: 8, hint: 'Tap any square: a jet carpet-bombs its row or column (whichever hurts them more). 70% per piece, both sides.' },
    lightning: { name: 'Storm', aim: 'none', cd: 6, hint: '' },
    tsunami: { name: 'Tsunami', aim: 'none', cd: 8, hint: '' },
    quake: { name: 'Earthquake', aim: 'none', cd: 7, hint: '' },
    zombie: { name: 'Zombies', aim: 'none', cd: 9, hint: '' },
    chainsaw: { name: 'Chainsaw', aim: 'own', cd: 6, hint: 'Tap one of your pieces. It revs a chainsaw and charges 4 squares, slicing through everything.' },
    mines: { name: 'Landmines', aim: 'none', cd: 7, hint: '' },
    tornado: { name: 'Tornado', aim: 'any', cd: 8, hint: 'Tap a square. A tornado touches down there and roams the board for 3 turns, throwing pieces around.' },
    flare: { name: 'Solar Flare', aim: 'none', cd: 8, hint: '' },
    meteor: { name: 'Meteors', aim: 'none', cd: 6, hint: '' },
    blackhole: { name: 'Black Hole', aim: 'any', cd: 9, hint: 'Tap a square. Everything within 2 squares gets sucked in (both sides).' },
    mind: { name: 'Mind Control', aim: 'enemy', cd: 9, hint: 'Tap an enemy piece. It joins your side.' },
    clone: { name: 'Clone', aim: 'own', cd: 5, hint: 'Tap one of your pieces to duplicate it next to itself.' },
    necro: { name: 'Necromancy', aim: 'none', cd: 7, hint: '' },
    kamikaze: { name: 'Kamikaze', aim: 'own', cd: 5, hint: 'Tap one of your pieces. It explodes, taking everything within 1 square with it.' },
    roulette: { name: 'Roulette', aim: 'none', cd: 4, hint: '' },
    final: { name: 'Final Strike', aim: 'none', cd: 0, hint: '' },
  };
  const MAIN_POWERS = ['sniper', 'note', 'nuke'];
  const CHAOS_POWERS = ['santa', 'gorilla', 'pacman', 'laser', 'airstrike', 'lightning', 'tsunami', 'quake', 'zombie', 'chainsaw', 'mines', 'tornado', 'flare', 'meteor', 'blackhole', 'mind', 'clone', 'necro', 'kamikaze', 'roulette'];
  const pwCd = (k) => (k === 'nuke' ? Math.max(2, Math.min(20, settings.nukeCd || 8)) : POWERS[k].cd);
  const svgI = (body) => `<svg viewBox="0 0 24 24">${body}</svg>`;
  const PW_ICON = {
    sniper: svgI('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
    note: svgI('<path d="M5 3h11a3 3 0 0 1 3 3v15H8a3 3 0 0 1-3-3z"/><path d="M5 18a3 3 0 0 1 3-3h11"/><path d="M9 7h6"/>'),
    nuke: svgI('<circle cx="12" cy="12" r="2"/><path d="M12 10 9 4.8A8 8 0 0 1 15 4.8z" fill="currentColor"/><path d="m13.7 13 6 0a8 8 0 0 1-3 5.2z" fill="currentColor"/><path d="m10.3 13-6 0a8 8 0 0 0 3 5.2z" fill="currentColor"/>'),
    lightning: svgI('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
    airstrike: svgI('<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/>'),
    meteor: svgI('<circle cx="15" cy="15" r="5"/><path d="M3 3l7 7M7 2l5 5M2 7l5 5"/>'),
    quake: svgI('<path d="M2 12h3l2-5 3 10 3-14 3 12 2-3h4"/>'),
    blackhole: svgI('<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9M19 6a9 9 0 0 1-4 14M5 18A9 9 0 0 1 9 4"/>'),
    tornado: svgI('<path d="M3 4h18M5 8h14M7 12h10M9 16h6M11 20h2"/>'),
    mind: svgI('<path d="M12 4a6 6 0 0 0-6 6c0 2 1 3 2 4v3h8v-3c1-1 2-2 2-4a6 6 0 0 0-6-6z"/><path d="M9 21h6M10 9.5a2 2 0 1 1 4 0c0 1.5-2 1.5-2 3"/>'),
    clone: svgI('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
    necro: svgI('<path d="M7 21V10a5 5 0 0 1 10 0v11z"/><path d="M12 11v6M9.5 13.5h5"/><path d="M4 21h16"/>'),
    kamikaze: svgI('<circle cx="11" cy="14" r="7"/><path d="M15 8l2-2M17 6l1-3M18 7l3-1"/>'),
    roulette: svgI('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/><circle cx="16" cy="8" r="1.5" fill="currentColor"/><circle cx="8" cy="16" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>'),
    final: svgI('<path d="M12 3a7 7 0 0 0-7 7c0 2.4 1.2 4.1 3 5.2V18h8v-2.8c1.8-1.1 3-2.8 3-5.2a7 7 0 0 0-7-7z"/><circle cx="9.5" cy="10.5" r="1.4" fill="currentColor"/><circle cx="14.5" cy="10.5" r="1.4" fill="currentColor"/><path d="M10 21h4M10 18v3M14 18v3"/>'),
    santa: svgI('<path d="M5 13c0-5 3-9 8-9l6 5-4 1"/><circle cx="19.5" cy="9.5" r="1.5" fill="currentColor"/><path d="M4 13h13v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M8 16.5h5"/>'),
    gorilla: svgI('<path d="M7 9a5 5 0 0 1 10 0v2c2 1 3 3 3 5v4h-4l-1-4H9l-1 4H4v-4c0-2 1-4 3-5z"/><path d="M10 9h.01M14 9h.01" stroke-width="3"/><path d="M10 13h4"/>'),
    pacman: svgI('<path d="M21 6.5A9 9 0 1 0 21 17.5L12 12z" fill="currentColor" stroke="none"/><circle cx="11" cy="7" r="1.3" fill="#000" stroke="none"/>'),
    laser: svgI('<path d="M12 2v12"/><path d="M9 2h6"/><path d="M7 21l2-5h6l2 5"/><circle cx="12" cy="17" r="2" fill="currentColor"/><path d="M4 14l3 1M20 14l-3 1"/>'),
    tsunami: svgI('<path d="M2 18c2 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2"/><path d="M3 14c0-6 5-10 11-10-3 2-4 5-3 7 1 1 3 1 4 0"/>'),
    zombie: svgI('<path d="M6 21v-6l-3-3 3-2 2-6h8l2 6 3 2-3 3v6"/><path d="M9 9h2M13 10h2"/><path d="M10 14l1 1 1-1 1 1 1-1"/>'),
    chainsaw: svgI('<rect x="2" y="9" width="7" height="7" rx="2"/><path d="M9 10.5h11a2 2 0 0 1 0 4H9z"/><path d="M11 10.5v-1M14 10.5v-1M17 10.5v-1M11 14.5v1M14 14.5v1M17 14.5v1"/>'),
    mines: svgI('<circle cx="12" cy="14" r="6"/><path d="M12 8V4M12 4l3-2"/><path d="M6 20h12" /><circle cx="12" cy="14" r="1.5" fill="currentColor"/>'),
    flare: svgI('<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
    chaos: svgI('<path d="M12 2l2.4 6.6L21 9l-5 4.4L17.6 21 12 17l-5.6 4L8 13.4 3 9l6.6-.4z"/>'),
  };
  let powerPick = null, chaosOpen = false;
  const powersOn = () => !!G && G.variant !== 'normal' && settings.powers !== false && (G.mode === 'bot' || G.mode === 'local') && !!window.ICPowers;
  const cheb = (a, b) => Math.max(Math.abs((a % 8) - (b % 8)), Math.abs((a >> 3) - (b >> 3)));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffleArr = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const around = (sq, r) => { const out = []; for (let x = 0; x < 64; x++) if (x !== sq && cheb(x, sq) <= r) out.push(x); return out; };
  const hittable = (p) => !!p && p.type !== 'k';
  const newPieceId = (board) => { const maxId = board.reduce((a, q) => (q && q.id > a ? q.id : a), 0); spawnId = Math.max(spawnId + 1, maxId + 1); return spawnId; };
  /** Chaos can drop pawns on the first / last rank: they get promoted to queens on the spot. */
  function fixPawns(board) { for (let x = 0; x < 64; x++) { const p = board[x]; if (p && p.type === 'p' && ((x >> 3) === 0 || (x >> 3) === 7)) board[x] = { ...p, type: 'q' }; } }

  // ---- 2.9: lasting chaos ("hazards"), stored on each position as board.hz so takebacks just work ----
  //  inj[color] = { bites, lock }  injured king: 1 square every 2 turns, eats its own pieces to heal
  //  lava[{sq,t,by}]  pits nobody can step on   gifts[{sq,t,by}] ticking bombs   mines[{sq,by}] hidden
  //  burn[{sq,id,color,by}] pieces on fire      vortex{sq,t,by} roaming tornado   decal[{sq,k,t}] cosmetic
  const HZ0 = () => ({ inj: {}, lava: [], gifts: [], mines: [], burn: [], vortex: null, decal: [] });
  const hzOf = (board) => (board && board.hz) || null;
  function cloneHz(h) {
    const o = HZ0();
    if (!h) return o;
    for (const c in h.inj || {}) o.inj[c] = { ...h.inj[c] };
    ['lava', 'gifts', 'mines', 'burn', 'decal'].forEach((k) => { o[k] = (h[k] || []).map((e) => ({ ...e })); });
    o.vortex = h.vortex ? { ...h.vortex } : null;
    return o;
  }
  const hzEmpty = (h) => !h || (!Object.keys(h.inj).length && !h.lava.length && !h.gifts.length && !h.mines.length && !h.burn.length && !h.vortex && !h.decal.length);
  const onLava = (h, sq) => !!h && h.lava.some((l) => l.sq === sq);
  function injure(hz, color, n) { const cur = hz.inj[color]; hz.inj[color] = { bites: Math.min(3, (cur ? cur.bites : 0) + (n || 2)), lock: 1 }; }
  function addDecal(hz, sq, k, t) { hz.decal = hz.decal.filter((d) => d.sq !== sq); hz.decal.push({ sq, k, t: t || 6 }); if (hz.decal.length > 28) hz.decal.shift(); }
  const kingEats = (board, from, to) => { const h = hzOf(board), p = board[from], t = board[to]; return !!(h && p && p.type === 'k' && h.inj[p.color] && t && t.color === p.color && t.type !== 'k' && cheb(from, to) === 1); };
  /** Hazard rules on top of the normal ones: lava pits, and the injured king. */
  function hzMoveOk(board, from, to) {
    const h = hzOf(board); if (!h) return true;
    if (onLava(h, to)) return false;
    const p = board[from];
    if (p && p.type === 'k' && h.inj[p.color]) {
      if (cheb(from, to) !== 1) return false;
      if (kingEats(board, from, to)) return true;
      return !h.inj[p.color].lock;
    }
    return true;
  }
  function hzWhy(board, from, to) {
    const h = hzOf(board); if (!h) return '';
    const l = h.lava.find((x) => x.sq === to);
    if (l) return `That square is a lava pit. Nobody can step there for ${Math.ceil(l.t / 2)} more turn${Math.ceil(l.t / 2) === 1 ? '' : 's'}.`;
    const p = board[from];
    if (p && p.type === 'k' && h.inj[p.color]) {
      const i = h.inj[p.color];
      if (cheb(from, to) !== 1 || i.lock) return `Your king is injured 🩸 It limps 1 square every 2 turns${i.lock ? ' and has to rest this turn' : ''}. Eat one of your own pieces next to it to heal (${i.bites} bite${i.bites === 1 ? '' : 's'} left).`;
    }
    return '';
  }
  /** Runs after every move: mines, fire, gifts, lava, the roaming tornado, zombies. Mutates the new position. */
  function worldTick(m) {
    if (!G || G.variant === 'normal') return;
    const n = G.positions.length, prev = G.positions[n - 2];
    const base = m.hzNext !== undefined ? m.hzNext : hzOf(prev);
    const board = G.board;
    if (!base && !board.some((p) => p && p.z)) return;
    const hz = cloneHz(base);
    const ev = [], wr = [], wc = [];
    const kill = (x, how, by) => { const p = board[x]; if (!hittable(p)) return false; wr.push({ sq: x, p, how, by }); board[x] = null; return true; };
    const boomAt = (x, by, k) => {
      const p = board[x];
      if (p && p.type === 'k') { injure(hz, p.color, 1); ev.push({ k, sq: x, king: true }); }
      else { kill(x, k, by); ev.push({ k, sq: x }); }
      addDecal(hz, x, 'crater');
      around(x, 1).forEach((y) => { if (hittable(board[y]) && Math.random() < 0.5) kill(y, k, by); });
    };
    // 1. landmines go off under enemy feet
    if (!m.power && !m.drop && m.to < 64) {
      const i = hz.mines.findIndex((x) => x.sq === m.to && x.by !== m.color);
      if (i >= 0) { const mine = hz.mines.splice(i, 1)[0]; boomAt(m.to, mine.by, 'mine'); }
    }
    // 2. the injured king: limp, rest, or eat
    const inj = hz.inj[m.color], had = hzOf(prev) && hzOf(prev).inj[m.color];
    if (inj && had) {
      if (m.chomp) { inj.bites--; inj.lock = 0; ev.push({ k: 'chomp', sq: m.to, healed: inj.bites <= 0, left: inj.bites }); if (inj.bites <= 0) delete hz.inj[m.color]; }
      else if (m.type === 'k' && !m.power && !m.drop && m.from !== m.to) inj.lock = 1;
      else inj.lock = Math.max(0, inj.lock - 1);
    }
    // 3. burning pieces that did not move turn to ash at the end of their side's turn
    hz.burn.filter((b) => b.color === m.color).forEach((b) => { const p = board[b.sq]; if (p && p.id === b.id && kill(b.sq, 'burn', b.by)) { ev.push({ k: 'burn', sq: b.sq }); addDecal(hz, b.sq, 'ash'); } });
    hz.burn = hz.burn.filter((b) => b.color !== m.color);
    // 4. ticking gifts
    hz.gifts.forEach((g) => { g.t--; });
    hz.gifts.filter((g) => g.t <= 0).forEach((g) => boomAt(g.sq, g.by, 'gift'));
    hz.gifts = hz.gifts.filter((g) => g.t > 0);
    // 5. lava: anything that ends up in a pit falls in
    hz.lava.forEach((l) => { l.t--; if (hittable(board[l.sq]) && kill(l.sq, 'lava', l.by)) ev.push({ k: 'lava', sq: l.sq }); });
    hz.lava = hz.lava.filter((l) => l.t > 0);
    // 6. the roaming tornado
    if (hz.vortex) {
      const v = hz.vortex;
      if (v.fresh) delete v.fresh;
      else {
        const from = v.sq, to = pick(around(from, 2)); v.sq = to; v.t--;
        const e = { k: 'vortex', from, sq: to };
        const p = board[to];
        if (hittable(p)) {
          board[to] = null;
          if (Math.random() < 0.25) { wr.push({ sq: to, p, how: 'flung', by: v.by }); e.lost = true; }
          else { const empty = []; board.forEach((q, x) => { if (!q && x !== to && !onLava(hz, x)) empty.push(x); }); const y = empty.length ? pick(empty) : to; board[y] = p; e.to = y; }
        }
        ev.push(e);
        if (v.t <= 0) { hz.vortex = null; ev.push({ k: 'vortexEnd', sq: to }); }
      }
    }
    // 7. zombies of the side about to move shamble, bite, infect, rip apart
    const zc = other(m.color), zs = [];
    board.forEach((p, x) => { if (p && p.z && p.color === zc) zs.push(x); });
    shuffleArr(zs).slice(0, 8).forEach((x) => {
      const zp = board[x]; if (!zp || !zp.z || zp.color !== zc) return;
      const adj = around(x, 1);
      const prey = adj.filter((y) => board[y] && board[y].color !== zc);
      const king = prey.find((y) => board[y].type === 'k');
      if (king != null && Math.random() < 0.4) { injure(hz, board[king].color, 1); ev.push({ k: 'bite', from: x, sq: king, king: true }); return; }
      const food = prey.filter((y) => board[y].type !== 'k');
      if (food.length && Math.random() < 0.75) {
        const y = pick(food), v = board[y];
        if (Math.random() < 0.5) { board[y] = { ...v, color: zc, z: 1 }; wc.push({ sq: y, p: v, by: zc }); ev.push({ k: 'infect', from: x, sq: y }); }
        else { kill(y, 'zombie', zc); board[y] = zp; board[x] = null; ev.push({ k: 'rip', from: x, sq: y }); addDecal(hz, y, 'blood'); }
        return;
      }
      const steps = adj.filter((y) => !board[y] && !onLava(hz, y));
      if (!steps.length) return;
      const foes = []; board.forEach((p, y) => { if (p && p.color !== zc) foes.push(y); });
      const near = (y) => foes.reduce((a, f) => Math.min(a, cheb(f, y)), 9);
      const y = Math.random() < 0.7 ? steps.sort((a, b) => near(a) - near(b))[0] : pick(steps);
      board[y] = zp; board[x] = null; ev.push({ k: 'shamble', from: x, sq: y });
    });
    // 8. decals fade
    hz.decal.forEach((d) => { d.t--; }); hz.decal = hz.decal.filter((d) => d.t > 0);
    fixPawns(board);
    board.hz = hzEmpty(hz) ? null : hz;
    if (ev.length) m.world = ev;
    if (wr.length) m.wRemoved = wr;
    if (wc.length) m.wConverted = wc;
  }
  /** The bot's engine does not know about hazards: repair its move, and let an injured king heal. */
  function hzBotMove(m, color) {
    const board = G.board, h = hzOf(board);
    if (!h) return m;
    const k = E.findKing(board, color);
    if (k >= 0 && h.inj[color]) {
      const food = around(k, 1).filter((y) => kingEats(board, k, y)).sort((a, b) => (VALUES[board[a].type] || 3) - (VALUES[board[b].type] || 3));
      if (food.length && Math.random() < 0.65) return { from: k, to: food[0] };
    }
    if (m && hzMoveOk(board, m.from, m.to)) return m;
    const all = E.generateMoves(board, color, rules()).filter((x) => hzMoveOk(board, x.from, x.to) && !(board[x.to] && board[x.to].color === color));
    if (!all.length) return null;
    const val = (x) => (board[x.to] ? (VALUES[board[x.to].type] || 3) * 10 : 0) + Math.random() * 3;
    return all.sort((a, b) => val(b) - val(a))[0];
  }

  function killsOf(color, upto) {
    let k = 0;
    const n = upto == null ? G.moves.length : upto;
    for (let i = 0; i < n; i++) {
      const m = G.moves[i];
      if (m.captured && m.color === color && m.captured.color !== color) k++;
      if (m.lost && m.color !== color) k++;
      if (m.removed) { k += m.removed.filter((r) => r.p.color !== color && (m.color === color)).length; if (m.power === 'note' && m.color === color) k++; }
      if (m.converted && m.color === color) k += m.converted.filter((c) => c.from !== color).length;
      if (m.wRemoved) k += m.wRemoved.filter((r) => r.by === color && r.p.color !== color).length;
      if (m.wConverted) k += m.wConverted.filter((c) => c.by === color).length;
    }
    return k;
  }
  /** Piece types of `color` that died during the game and have not been raised yet (for Necromancy). */
  function lostTypes(color) {
    const out = [];
    for (const m of G.moves) {
      if (m.captured && m.captured.color === color) out.push(m.captured.type);
      if (m.lost && m.lost.color === color) out.push(m.lost.type);
      if (m.removed) m.removed.forEach((r) => { if (r.p.color === color) out.push(r.p.type); });
      if (m.wRemoved) m.wRemoved.forEach((r) => { if (r.p.color === color) out.push(r.p.type); });
      if (m.added && m.power === 'necro' && m.color === color) m.added.forEach((a) => { const i = out.indexOf(a.p.type); if (i >= 0) out.splice(i, 1); });
    }
    return out.filter((t) => t !== 'k');
  }
  function cdLeft(color, kind) {
    let own = 0;
    for (let i = G.moves.length - 1; i >= 0; i--) {
      const m = G.moves[i];
      if (m.color !== color) continue;
      if (m.power === kind) return Math.max(0, pwCd(kind) - own);
      own++;
    }
    return 0;
  }
  function powerReady(color, kind) {
    if (!powersOn() || G.status !== 'playing' || G.turn !== color || G.clashing || G.powering) return false;
    if (kind === 'final') return killsOf(color) >= KILL_MAX;
    return cdLeft(color, kind) === 0;
  }
  function validTarget(kind, sq, color, board) {
    const p = board[sq], a = POWERS[kind].aim;
    if (a === 'enemy') return hittable(p) && p.color !== color;
    if (a === 'own') return hittable(p) && p.color === color;
    return true;
  }

  /** Build the outcome of a power: { board, removed[{sq,p,how}], converted[], added[], fx } or null. */
  function planPower(kind, sq, color, board0) {
    const board = board0.slice();
    const O = other(color);
    const removed = [], converted = [], added = [], fx = {};
    const hz = cloneHz(hzOf(board0));
    const kill = (x, how) => { if (hittable(board[x])) { removed.push({ sq: x, p: board[x], how }); board[x] = null; return true; } return false; };
    if (POWERS[kind].aim !== 'none' && !validTarget(kind, sq, color, board)) return null;
    switch (kind) {
      case 'sniper': case 'note': kill(sq, kind); break;
      case 'final': { const k = E.findKing(board, O); if (k < 0) return null; sq = k; removed.push({ sq: k, p: board[k], how: 'final' }); board[k] = null; break; }
      case 'nuke': {
        fx.vapor = []; fx.hearts = []; fx.spared = [];
        [sq].concat(around(sq, 1)).forEach((x) => { if (kill(x, 'vapor')) fx.vapor.push(x); });
        around(sq, 2).filter((x) => cheb(x, sq) === 2 && hittable(board[x])).forEach((x) => { if (Math.random() < 0.4) { kill(x, 'heart'); fx.hearts.push(x); } else fx.spared.push(x); });
        if (!removed.length && !fx.spared.length) return null;
        break;
      }
      case 'santa': {
        // Santa drops 6 gifts. On a piece: instant gore. On a king: injured. On an empty tile: a ticking bomb.
        fx.drops = []; fx.dir = color === 'w' ? 1 : -1;
        const used = new Set();
        for (let i = 0; i < 6; i++) {
          const r = Math.random();
          const pool = [];
          for (let x = 0; x < 64; x++) { if (used.has(x)) continue; const p = board[x]; if (r < 0.45 ? (p && p.color === O) : r < 0.6 ? !!p : !p) pool.push(x); }
          if (!pool.length) continue;
          const x = pick(pool); used.add(x);
          const p = board[x];
          if (p && p.type === 'k') { injure(hz, p.color, 2); fx.drops.push({ sq: x, k: 'king', color: p.color }); addDecal(hz, x, 'blood'); }
          else if (p) { kill(x, 'gift'); fx.drops.push({ sq: x, k: 'gore' }); addDecal(hz, x, 'blood'); }
          else { hz.gifts.push({ sq: x, t: 3, by: color }); fx.drops.push({ sq: x, k: 'tick' }); fx.ev = (fx.ev || 0) + 0.6; }
        }
        if (!fx.drops.length) return null;
        fx.drops.sort((a, b) => (a.sq % 8) - (b.sq % 8));
        break;
      }
      case 'gorilla': {
        fx.center = sq; fx.rings = [[], [], [], []];
        const odds = [1, 1, 0.75, 0.5];
        [sq].concat(around(sq, 3)).forEach((x) => { const d = cheb(x, sq); if (hittable(board[x]) && Math.random() < odds[d]) { fx.rings[d].push(x); kill(x, 'pound'); } });
        addDecal(hz, sq, 'crater', 8);
        if (!removed.length) return null;
        break;
      }
      case 'pacman': {
        // Pick the straight line (with Pac-Man wrap-around) that eats the most enemy value.
        let best = null;
        for (const [dr, df] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const path = [sq]; let r = sq >> 3, f = sq % 8;
          for (let i = 0; i < 5; i++) { r = (r + dr + 8) % 8; f = (f + df + 8) % 8; path.push(r * 8 + f); }
          let v = 0; path.forEach((x) => { const p = board[x]; if (hittable(p)) v += (p.color === O ? 1 : -1.2) * (VALUES[p.type] || 3); });
          v += Math.random() * 0.5 + (path.some((x) => hittable(board[x])) ? 100 : 0);
          if (!best || v > best.v) best = { path, dr, df, v };
        }
        fx.path = best.path; fx.dir = [best.dr, best.df]; fx.eaten = [];
        best.path.forEach((x) => { if (kill(x, 'pac')) fx.eaten.push(x); });
        if (!fx.eaten.length) return null;
        break;
      }
      case 'laser': {
        kill(sq, 'laser'); fx.center = sq; fx.splash = [];
        around(sq, 1).forEach((x) => { if (hittable(board[x]) && Math.random() < 0.25) { kill(x, 'laser'); fx.splash.push(x); } });
        addDecal(hz, sq, 'melt', 10);
        break;
      }
      case 'airstrike': {
        // Carpet bombing along the row or the column through the square, whichever is better for us.
        const lines = [{ col: false, sqs: [0, 1, 2, 3, 4, 5, 6, 7].map((f) => (sq >> 3) * 8 + f) }, { col: true, sqs: [0, 1, 2, 3, 4, 5, 6, 7].map((r) => r * 8 + (sq % 8)) }];
        const worth = (l) => l.sqs.reduce((s, x) => { const p = board[x]; return s + (hittable(p) ? (p.color === O ? 1 : -1) * (VALUES[p.type] || 3) : 0); }, 0);
        const line = worth(lines[1]) > worth(lines[0]) ? lines[1] : lines[0];
        fx.col = line.col; fx.line = line.col ? sq % 8 : sq >> 3; fx.rank = sq >> 3; fx.bombs = [];
        line.sqs.forEach((x) => { if (hittable(board[x])) { const hit = Math.random() < 0.7; fx.bombs.push({ sq: x, hit }); if (hit) { kill(x, 'bomb'); addDecal(hz, x, 'crater'); } } else if (!board[x]) { fx.bombs.push({ sq: x, hit: false }); if (Math.random() < 0.5) addDecal(hz, x, 'crater', 4); } else fx.bombs.push({ sq: x, hit: false }); });
        if (!removed.length && !fx.bombs.some((b) => board0[b.sq])) return null;
        break;
      }
      case 'lightning': {
        // Lightning storm: 5 bolts. Mostly enemies, some of yours, some empty tiles.
        fx.bolts = []; const used = new Set();
        for (let i = 0; i < 5; i++) {
          const r = Math.random(), pool = [];
          for (let x = 0; x < 64; x++) { if (used.has(x)) continue; const p = board[x]; if (r < 0.65 ? hittable(p) && p.color === O : r < 0.8 ? hittable(p) : !p) pool.push(x); }
          const x = pool.length ? pick(pool) : Math.floor(Math.random() * 64); used.add(x);
          const hit = kill(x, 'skeleton'); fx.bolts.push({ sq: x, hit });
          addDecal(hz, x, hit ? 'ash' : 'scorch', 5);
        }
        sq = fx.bolts[0].sq;
        break;
      }
      case 'tsunami': {
        // A wall of water crashes sideways: everything slides 2 files, whatever goes off the edge drowns.
        let best = null;
        for (const dir of [1, -1]) {
          const b = board0.slice(), rem = [], mv = [];
          for (let r = 0; r < 8; r++) {
            const files = dir > 0 ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
            for (const f of files) {
              const x = r * 8 + f, p = b[x];
              if (!p || p.type === 'k') continue;
              let to = f, drown = false;
              for (let s = 1; s <= 2; s++) { const nf = f + dir * s; if (nf < 0 || nf > 7) { drown = true; break; } if (b[r * 8 + nf]) break; to = nf; }
              if (drown) { rem.push({ sq: x, p }); b[x] = null; continue; }
              if (to !== f) { b[r * 8 + to] = p; b[x] = null; mv.push([x, r * 8 + to]); }
            }
          }
          const v = rem.reduce((s, q) => s + (q.p.color === O ? 1 : -1) * (VALUES[q.p.type] || 3), 0) + Math.random() * 0.4;
          if (!best || v > best.v) best = { dir, b, rem, mv, v };
        }
        for (let x = 0; x < 64; x++) board[x] = best.b[x];
        best.rem.forEach((q) => removed.push({ sq: q.sq, p: q.p, how: 'drown' }));
        fx.dir = best.dir; fx.moves = best.mv; fx.drowned = best.rem.map((q) => q.sq);
        hz.mines = hz.mines.filter((m) => !board[m.sq]);
        if (!removed.length && !fx.moves.length) return null;
        sq = 27;
        break;
      }
      case 'quake': {
        // The board cracks open: 5 tiles become lava pits for 3 turns, pieces get shoved around.
        fx.lava = []; fx.cracks = []; fx.moves = [];
        const cand = []; for (let x = 0; x < 64; x++) if (!(board[x] && board[x].type === 'k') && !hz.lava.some((l) => l.sq === x)) cand.push(x);
        shuffleArr(cand);
        const occ = cand.filter((x) => hittable(board[x]) && board[x].color === O);
        const picks = new Set(occ.slice(0, 2).filter(() => Math.random() < 0.7));
        for (const x of cand) { if (picks.size >= 5) break; picks.add(x); }
        picks.forEach((x) => { fx.lava.push(x); hz.lava.push({ sq: x, t: 7, by: color }); if (kill(x, 'lava')) fx.cracks.push(x); });
        const sqs = []; board.forEach((p, x) => { if (hittable(p)) sqs.push(x); });
        shuffleArr(sqs).forEach((x) => {
          if (!hittable(board[x]) || Math.random() > 0.3) return;
          const to = around(x, 1).filter((y) => !board[y] && !picks.has(y));
          if (to.length) { const y = pick(to); board[y] = board[x]; board[x] = null; fx.moves.push([x, y]); }
        });
        fx.ev = 1;
        sq = 27;
        break;
      }
      case 'zombie': {
        // The dead rise from the squares where they died, on your side, and shamble every turn.
        const spots = []; const seen = new Set();
        for (let i = G.moves.length - 1; i >= 0 && spots.length < 4; i--) {
          const m = G.moves[i];
          const deaths = [];
          if (m.captured) deaths.push({ sq: m.to, t: m.captured.type });
          if (m.lost) deaths.push({ sq: m.from, t: m.lost.type });
          (m.removed || []).forEach((r) => deaths.push({ sq: r.sq, t: r.p.type }));
          (m.wRemoved || []).forEach((r) => deaths.push({ sq: r.sq, t: r.p.type }));
          deaths.forEach((d) => { if (spots.length < 4 && !seen.has(d.sq) && !board[d.sq] && d.t !== 'k' && !hz.lava.some((l) => l.sq === d.sq)) { seen.add(d.sq); spots.push(d); } });
        }
        if (!spots.length) return null;
        spots.forEach((d) => { const p = { id: newPieceId(board), color, type: d.t, z: 1 }; board[d.sq] = p; added.push({ sq: d.sq, p }); addDecal(hz, d.sq, 'blood', 8); });
        fx.ev = spots.length;
        sq = spots[0].sq;
        break;
      }
      case 'chainsaw': {
        let best = null;
        for (const [dr, df] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const path = []; let r = sq >> 3, f = sq % 8;
          for (let i = 0; i < 4; i++) { r += dr; f += df; if (r < 0 || r > 7 || f < 0 || f > 7) break; const x = r * 8 + f; if (board[x] && board[x].type === 'k') break; path.push(x); }
          if (!path.length) continue;
          let v = 0; path.forEach((x) => { const p = board[x]; if (p) v += (p.color === O ? 1 : -1.3) * (VALUES[p.type] || 3); });
          v += Math.random() * 0.6;
          if (!best || v > best.v) best = { path, v };
        }
        if (!best) return null;
        fx.from = sq; fx.path = best.path; fx.sliced = [];
        const me = board[sq]; board[sq] = null;
        best.path.forEach((x) => { if (kill(x, 'saw')) { fx.sliced.push(x); addDecal(hz, x, 'blood', 7); } });
        const end = best.path[best.path.length - 1];
        board[end] = me; fx.to = end;
        hz.mines = hz.mines.filter((m) => m.sq !== end);
        break;
      }
      case 'mines': {
        const ranks = color === 'w' ? [3, 4, 5, 6] : [4, 3, 2, 1];
        const pool = []; for (let x = 0; x < 64; x++) if (!board[x] && !hz.mines.some((m) => m.sq === x) && !hz.lava.some((l) => l.sq === x)) pool.push(x);
        if (!pool.length) return null;
        const pref = shuffleArr(pool.filter((x) => ranks.includes(x >> 3))), rest = shuffleArr(pool.filter((x) => !ranks.includes(x >> 3)));
        fx.mines = pref.concat(rest).slice(0, 4);
        fx.mines.forEach((x) => hz.mines.push({ sq: x, by: color }));
        fx.ev = 3;
        sq = fx.mines[0];
        break;
      }
      case 'tornado': {
        // Touches down, flings what is there and spins the ring, then roams for 3 turns.
        fx.center = sq; fx.moves = []; fx.flung = null;
        const ring = around(sq, 1).filter((x) => !(board[x] && board[x].type === 'k') && !hz.lava.some((l) => l.sq === x));
        const vals = ring.map((x) => board[x]);
        const k = 1 + Math.floor(Math.random() * 3);
        ring.forEach((x, i) => { board[x] = vals[(i - k + ring.length) % ring.length]; });
        ring.forEach((x, i) => { const from = ring[(i - k + ring.length) % ring.length]; if (vals[(i - k + ring.length) % ring.length]) fx.moves.push([from, x]); });
        if (hittable(board[sq])) {
          if (Math.random() < 0.3) { kill(sq, 'flung'); fx.flung = { from: sq, to: null }; }
          else { const empty = []; board.forEach((p, x) => { if (!p && !hz.lava.some((l) => l.sq === x)) empty.push(x); }); const to = pick(empty); board[to] = board[sq]; board[sq] = null; fx.flung = { from: sq, to }; }
        }
        hz.vortex = { sq, t: 6, by: color, fresh: 1 };
        fx.ev = 1.5;
        break;
      }
      case 'flare': {
        // The enemy half of the board catches fire: burning pieces that don't move next turn turn to ash.
        const half = color === 'w' ? [4, 5, 6, 7] : [0, 1, 2, 3];
        fx.half = half; fx.burn = [];
        const pool = []; board.forEach((p, x) => { if (hittable(p) && p.color === O && half.includes(x >> 3) && !hz.burn.some((b) => b.id === p.id)) pool.push(x); });
        shuffleArr(pool).forEach((x) => { if (fx.burn.length < 5 && Math.random() < 0.7) fx.burn.push(x); });
        if (!fx.burn.length && pool.length) fx.burn.push(pool[0]);
        if (!fx.burn.length) return null;
        fx.burn.forEach((x) => hz.burn.push({ sq: x, id: board[x].id, color: O, by: color }));
        fx.ev = fx.burn.reduce((s, x) => s + (VALUES[board[x].type] || 3), 0) * 0.75;
        break;
      }
      case 'mind': { const p = board[sq]; converted.push({ sq, p, from: p.color }); board[sq] = { ...p, color }; break; }
      case 'clone': {
        const to = around(sq, 1).filter((x) => !board[x]);
        if (!to.length) return null;
        const y = pick(to); const p = { id: newPieceId(board), color, type: board[sq].type };
        board[y] = p; added.push({ sq: y, p }); fx.from = sq;
        break;
      }
      case 'necro': {
        const types = lostTypes(color).sort((a, b) => (VALUES[b] || 3) - (VALUES[a] || 3)).slice(0, 2);
        const ranks = color === 'w' ? [0, 1] : [7, 6];
        const spots = []; for (let x = 0; x < 64; x++) if (!board[x] && ranks.includes(x >> 3)) spots.push(x);
        if (!types.length || !spots.length) return null;
        shuffleArr(spots);
        types.forEach((t, i) => { if (!spots[i]) return; let s2 = spots[i]; if (t === 'p' && ((s2 >> 3) === 0 || (s2 >> 3) === 7)) { const alt = spots.slice(types.length).find((y) => (y >> 3) !== 0 && (y >> 3) !== 7); if (!alt) return; s2 = alt; } const p = { id: newPieceId(board), color, type: t }; board[s2] = p; added.push({ sq: s2, p }); });
        if (!added.length) return null;
        sq = added[0].sq;
        break;
      }
      case 'kamikaze': { fx.center = sq; kill(sq, 'self'); around(sq, 1).forEach((x) => kill(x, 'blast')); addDecal(hz, sq, 'crater'); break; }
      case 'roulette': {
        const kinds = ['sniper', 'note', 'nuke', 'santa', 'gorilla', 'pacman', 'laser', 'airstrike', 'lightning', 'tsunami', 'quake', 'zombie', 'chainsaw', 'mines', 'tornado', 'flare', 'meteor', 'blackhole', 'mind', 'clone', 'kamikaze', 'necro'];
        for (let tries = 0; tries < 30; tries++) {
          const k = pick(kinds), backfire = Math.random() < 0.25;
          const as = backfire ? O : color;
          const targets = []; for (let x = 0; x < 64; x++) if (validTarget(k, x, as, board0)) targets.push(x);
          if (POWERS[k].aim !== 'none' && !targets.length) continue;
          const inner = planPower(k, POWERS[k].aim === 'none' ? 0 : pick(targets), as, board0);
          if (!inner) continue;
          inner.fx.roulette = { kind: k, backfire, name: POWERS[k].name };
          inner.inner = k;
          return inner;
        }
        return null;
      }
      default: return null;
    }
    fixPawns(board);
    if (kind === 'nuke') [sq].concat(around(sq, 1)).forEach((x) => addDecal(hz, x, 'crater', 8));
    hz.mines = hz.mines.filter((mn) => !board[mn.sq] || board[mn.sq].color === mn.by);
    hz.gifts = hz.gifts.filter((g) => !board[g.sq]);
    hz.burn = hz.burn.filter((b) => board[b.sq] && board[b.sq].id === b.id);
    for (const c of ['w', 'b']) if (hz.inj[c] && E.findKing(board, c) < 0) delete hz.inj[c];
    return { kind, sq, board, removed, converted, added, fx, hz: hzEmpty(hz) ? null : hz };
  }
  /** Material swing of a plan from `color`'s point of view (used for reviews and by the bot). */
  function planValue(plan, color) {
    const v = (t) => VALUES[t] || 3;
    let s = 0;
    plan.removed.forEach((r) => { s += (r.p.color === color ? -1 : 1) * v(r.p.type); });
    plan.converted.forEach((c) => { s += (c.from === color ? -2 : 2) * v(c.p.type); });
    plan.added.forEach((a) => { s += (a.p.color === color ? 1 : -1) * v(a.p.type); });
    if (plan.fx && plan.fx.ev) s += plan.fx.ev;
    if (plan.fx && plan.fx.drops) plan.fx.drops.forEach((d) => { if (d.k === 'king') s += d.color === color ? -4 : 4; });
    return s;
  }
  function powerTap(sq) {
    const kind = powerPick, color = G.turn;
    if (!powerReady(color, kind)) { powerPick = null; renderPowers(); return; }
    const p = G.board[sq];
    if (!validTarget(kind, sq, color, G.board)) {
      snackbar(p && p.type === 'k' ? 'Kings are immune. Only the Final Strike can touch them.' : POWERS[kind].aim === 'own' ? 'Pick one of your own pieces.' : 'Pick an enemy piece.');
      if (p) refuse(sq, sq, pieceEls.get(p.id));
      return;
    }
    if (!runPower(kind, sq)) snackbar(kind === 'clone' ? 'No empty square next to it to clone into.' : 'Nothing would happen there. Pick another square.');
  }
  function runPower(kind, sq, plan) {
    const color = G.turn, game = G;
    if (!powerReady(color, kind)) return false;
    plan = plan || planPower(kind, sq, color, G.board);
    if (!plan) return false;
    powerPick = null; chaosOpen = false;
    selected = null; marks.clear(); arrows = [];
    G.powering = true;
    $('#snackbar').classList.remove('show');
    renderPowers(); updateSquares(); renderArrows();
    if (!G.started && G.time > 0) { G.started = true; lastTick = performance.now(); }
    haptic('confirm');
    const show = plan.inner ? 'roulette' : kind;
    ICPowers.play(show, powerCtx(plan, color)).then(() => {
      if (G !== game) return;
      G.powering = false;
      lastTick = performance.now();
      if (G.status !== 'playing') return;
      commitPlan(kind, plan, color);
    });
    return true;
  }
  function powerCtx(plan, color) {
    const br = () => boardEl.getBoundingClientRect();
    const info = (x, p) => ({ sq: x, el: p && pieceEls.get(p.id), type: p && p.type, color: p && p.color, colorName: p && COLOR_NAME[p.color], name: p ? cap1(NAMES[p.type] || 'piece') : '' });
    const els = {}; G.board.forEach((p, x) => { if (p) els[x] = info(x, p); });
    return {
      board: boardEl, center: plan.sq, coord: sqName(plan.sq), attacker: color, lowb: lowBudget() || !motionOn(), fx: plan.fx, kind: plan.inner || plan.kind,
      who: G.mode === 'bot' ? (color === G.human ? 'You' : (G.bot && G.bot.name) || 'The bot') : COLOR_NAME[color],
      targets: plan.removed.map((r) => info(r.sq, r.p)), removed: plan.removed.map((r) => ({ ...info(r.sq, r.p), how: r.how })),
      converted: plan.converted.map((c) => info(c.sq, c.p)), added: plan.added.map((a) => ({ sq: a.sq, type: a.p.type, color: a.p.color })),
      piece: els, sqName, pc, showMines: G.mode === 'bot' && color === G.human,
      moveEl: (el, to) => { if (!el) return; const tf = sqTransform(to); el.style.transform = tf; el._tf = tf; el._pos = displayPos(to); },
      tf: sqTransform,
      square: (x) => { const r = br(), c = squareCenter(x); return { x: r.left + c.x, y: r.top + c.y, s: c.s }; },
      soundOn: () => settings.sound !== false, haptic,
    };
  }
  const cap1 = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  function commitPlan(kind, plan, color) {
    const board = plan.board, sq = plan.sq;
    const enemy = plan.removed.filter((r) => r.p.color !== color), own = plan.removed.length - enemy.length;
    const val = planValue(plan, color);
    const ik = plan.inner || kind;
    const ico = { santa: '🎅', gorilla: '🦍', pacman: 'ᗧ', laser: '⊚', tsunami: '≈', zombie: 'Ƶ', chainsaw: '⚙', mines: '⊛', flare: '☀', sniper: '⌖', note: '✎', nuke: '☢', final: '☠', wipe: '✸', lightning: 'ϟ', airstrike: '✈', meteor: '☄', quake: '≋', blackhole: '◉', tornado: '꩜', mind: '◎', clone: '⧉', necro: '✝', kamikaze: '✹', roulette: '⚄' }[kind] || '★';
    const hearts = (plan.fx.hearts || []).length;
    const txt = {
      sniper: () => `Sniped the ${NAMES[plan.removed[0].p.type]}.`,
      note: () => `Wrote the ${NAMES[plan.removed[0].p.type]} into the Death Note.`,
      nuke: () => `Nuked ${enemy.length} enemy piece${enemy.length === 1 ? '' : 's'}${own ? ` (and ${own} of your own)` : ''}${hearts ? `, ${hearts} by heart attack` : ''}.`,
      final: () => 'Maximum carnage: the Final Strike.', wipe: () => 'Board wipe!',
      meteor: () => `Meteor shower: ${enemy.length} enemy, ${own} own.`,
      blackhole: () => `The black hole ate ${plan.removed.length} piece${plan.removed.length === 1 ? '' : 's'}.`,
      mind: () => `Mind-controlled the ${NAMES[plan.converted[0].p.type]}.`,
      clone: () => `Cloned a ${NAMES[plan.added[0].p.type]}.`,
      necro: () => `Raised ${plan.added.map((a) => NAMES[a.p.type]).join(' and ')} from the dead.`,
      kamikaze: () => `Kamikaze took ${enemy.length} enemy piece${enemy.length === 1 ? '' : 's'} along.`,
      santa: () => { const d = plan.fx.drops || []; const kg = d.filter((x) => x.k === 'king').length; return `Ho ho ho! ${d.filter((x) => x.k === 'gore').length} gift${d.filter((x) => x.k === 'gore').length === 1 ? '' : 's'} exploded on impact, ${d.filter((x) => x.k === 'tick').length} ticking${kg ? `, and a king got hurt` : ''}.`; },
      gorilla: () => `Gorilla ground-pound: ${enemy.length} enemy, ${own} own pieces flattened.`,
      pacman: () => `Waka waka: Pac-Man ate ${plan.removed.length} piece${plan.removed.length === 1 ? '' : 's'}.`,
      laser: () => `Orbital laser vaporised ${plan.removed.length} piece${plan.removed.length === 1 ? '' : 's'}.`,
      tsunami: () => `Tsunami! Everything washed 2 squares ${plan.fx.dir > 0 ? 'right' : 'left'}, ${plan.removed.length} drowned.`,
      zombie: () => `${plan.added.length} zombie${plan.added.length === 1 ? '' : 's'} crawled out of the ground.`,
      chainsaw: () => `Chainsaw rampage through ${plan.removed.length} piece${plan.removed.length === 1 ? '' : 's'}.`,
      mines: () => 'Planted 4 hidden landmines.',
      flare: () => `Solar flare: ${plan.fx.burn.length} enemy piece${plan.fx.burn.length === 1 ? ' is' : 's are'} on fire. Move or burn.`,
      quake: () => `Earthquake! 5 lava pits opened${plan.removed.length ? `, ${plan.removed.length} fell in` : ''}.`,
      lightning: () => `Lightning storm: ${plan.removed.length} piece${plan.removed.length === 1 ? '' : 's'} electrocuted.`,
      airstrike: () => `Carpet bombing on ${plan.fx.col ? 'file ' + 'abcdefgh'[plan.fx.line] : 'rank ' + (plan.fx.line + 1)}: ${enemy.length} enemy, ${own} own.`,
      tornado: () => `A tornado touched down on ${sqName(plan.fx.center)} and will roam for 3 turns.`,
    };
    let text = (txt[ik] || (() => 'Chaos!'))();
    if (plan.inner) text = `Roulette: ${POWERS[ik].name}${plan.fx.roulette.backfire ? ' (BACKFIRE!)' : ''}. ` + text;
    const m = {
      from: sq, to: sq, color, type: (plan.removed[0] && plan.removed[0].p.type) || (plan.added[0] && plan.added[0].p.type) || (plan.converted[0] && plan.converted[0].p.type) || 'p',
      captured: null, removed: plan.removed, converted: plan.converted, added: plan.added, power: kind, promo: null, illegal: true, hzNext: plan.hz || null,
      kingCapture: kind === 'final' || kind === 'wipe', rules: rules(), friendly: false, castle: null, check: false,
      review: { cls: kind === 'final' || kind === 'wipe' ? 'brilliant' : val >= 6 ? 'great' : val >= 1 ? 'good' : val === 0 ? 'ok' : val > -4 ? 'miss' : 'blunder', text, best: null },
    };
    m.san = { fig: null, text: ico + (kind === 'final' || kind === 'wipe' || POWERS[kind] && POWERS[kind].aim === 'none' ? '' : sqName(sq)) + (m.kingCapture ? '#' : '') };
    G.board = board;
    G.moves.push(m);
    G.positions.push(board);
    G.view = G.positions.length - 1;
    G.turn = other(color);
    afterPush(m);
    newMoveIdx = G.moves.length - 1;
    sound('capture');
    coachTyping(true);
    if (kind === 'final') { endGame(color, 'by Final Strike'); return; }
    if (kind === 'wipe') { endGame(color, 'by Board Wipe'); return; }
    renderAll(true);
    renderPowers();
    if (E.findKing(board, G.turn) < 0) { endGame(color, 'by king capture'); return; }
    if (E.findKing(board, color) < 0) { endGame(G.turn, 'by royal self-destruction'); return; }
    if ((G.mode !== 'local' || settings.turns) && !E.generateMoves(board, G.turn, rules()).length) { endGame(null, 'by stalemate'); return; }
    maybeBotMove();
  }
  /** 1% of clashes: everything on the board is destroyed and the clash winner wins the game. */
  function boardWipe(color) {
    const game = G;
    const removed = []; G.board.forEach((p, x) => { if (p) removed.push({ sq: x, p, how: 'wipe' }); });
    const plan = { kind: 'wipe', sq: removed.length ? removed[0].sq : 0, board: Array(64).fill(null), removed, converted: [], added: [], fx: {} };
    G.powering = true;
    G.turn = color;
    (window.ICPowers ? ICPowers.play('wipe', powerCtx(plan, color)) : Promise.resolve()).then(() => {
      if (G !== game) return;
      G.powering = false;
      if (G.status !== 'playing') return;
      commitPlan('wipe', plan, color);
    });
  }
  function botPowerPlan(color) {
    if (!powersOn()) return null;
    if (powerReady(color, 'final')) { const p = planPower('final', 0, color, G.board); if (p) return { kind: 'final', sq: p.sq, plan: p }; }
    const lvl = G.level || 5;
    const eager = ({ chaos: 0.6, assassin: 0.55, queenbee: 0.4, fiona: 0.35, pawnzilla: 0.35 }[G.bot && G.bot.id] || 0.4) + lvl * 0.03;
    if (Math.random() > eager) return null;
    let best = null;
    const consider = (kind, sq) => { const p = planPower(kind, sq, color, G.board); if (!p) return; const sc = planValue(p, color) + Math.random() * 1.5; if (!best || sc > best.sc) best = { kind, sq, plan: p, sc }; };
    MAIN_POWERS.concat(CHAOS_POWERS).forEach((k) => {
      if (!powerReady(color, k)) return;
      if (POWERS[k].aim === 'none') { consider(k, 0); return; }
      for (let x = 0; x < 64; x++) if (validTarget(k, x, color, G.board)) consider(k, x);
    });
    const need = G.bot && G.bot.id === 'chaos' ? 2 : 4;
    return best && best.sc >= need ? best : null;
  }
  function pwButton(k, col, mine) {
    if (k === 'final') {
      const kills = killsOf(col), rdy = kills >= KILL_MAX;
      return `<button class="pw-btn rip${rdy ? ' ready' : ''}${mine ? '' : ' wait'}" data-p="final" style="--k:${Math.min(1, kills / KILL_MAX).toFixed(2)}" title="Death counter: ${kills}/${KILL_MAX} eliminations. At ${KILL_MAX}: Final Strike, which ends the game.">${PW_ICON.final}<span>${rdy ? 'FINAL' : kills + '/' + KILL_MAX}</span><i class="pw-meter"></i></button>`;
    }
    if (k === 'chaos') {
      const n = CHAOS_POWERS.filter((c) => cdLeft(col, c) === 0).length;
      if (mine && powerPick && CHAOS_POWERS.includes(powerPick)) return `<button class="pw-btn rip on aiming" data-p="chaos" data-k="${powerPick}" title="Cancel ${POWERS[powerPick].name}">${PW_ICON[powerPick]}<span>${POWERS[powerPick].name}</span><b class="pw-n">✕</b></button>`;
      return `<button class="pw-btn rip${chaosOpen ? ' on' : ''}" data-p="chaos" title="More chaos: ${CHAOS_POWERS.length} extra powers">${PW_ICON.chaos}<span>Chaos</span><b class="pw-n">${n}</b></button>`;
    }
    const left = cdLeft(col, k), cd = pwCd(k);
    return `<button class="pw-btn rip${left ? ' cool' : ''}${powerPick === k ? ' on' : ''}${mine ? '' : ' wait'}" data-p="${k}" style="--cd:${(left / cd).toFixed(2)}" title="${POWERS[k].name} · cooldown ${cd} turns">${PW_ICON[k]}<span data-cd="${left}">${POWERS[k].name}</span><i class="pw-cd"></i></button>`;
  }
  /** Pass & Play gets a power bar (and drawer) on each player's side; the spawn bar follows the turn. */
  function renderPowers() {
    const bar = $('#powerBar'), more = $('#powerMore'), barT = $('#powerBarTop'), moreT = $('#powerMoreTop');
    if (!bar) return;
    const show = powersOn() && G.status === 'playing' && G.mode !== 'puzzle';
    const pnp = G.mode === 'local' && G.status !== 'idle';
    const bottomColor = flipped ? 'b' : 'w';
    const sb = $('#spawnBar'), dock = pnp && G.turn !== bottomColor ? $('#dockTop') : $('#dockBottom');
    if (sb && dock && sb.parentNode !== dock) dock.insertBefore(sb, dock.firstChild);
    bar.hidden = !show;
    if (barT) barT.hidden = !(show && pnp);
    boardEl.classList.toggle('powering', !!powerPick);
    Object.keys(POWERS).forEach((k) => boardEl.classList.toggle('pw-aim-' + k, powerPick === k));
    if (!show) { powerPick = null; chaosOpen = false; [more, moreT].forEach((m) => { if (m) m.hidden = true; }); return; }
    const sides = pnp && barT ? [[bar, more, bottomColor], [barT, moreT, other(bottomColor)]] : [[bar, more, G.mode === 'bot' ? G.human : G.turn]];
    if (!(pnp && barT) && moreT) moreT.hidden = true;
    sides.forEach(([b, mo, col]) => {
      const mine = G.mode === 'bot' ? G.turn === G.human : G.turn === col;
      b.dataset.col = col;
      b.classList.toggle('idle', !mine);
      b.innerHTML = MAIN_POWERS.concat(['chaos', 'final']).map((k) => pwButton(k, col, mine)).join('');
      const open = chaosOpen && mine;
      if (mo) { mo.hidden = !open; mo.dataset.col = col; if (open) mo.innerHTML = CHAOS_POWERS.map((k) => pwButton(k, col, mine)).join(''); }
    });
  }
  function onPowerClick(e) {
    const b = e.target.closest('.pw-btn'); if (!b || !G) return;
    const k = b.dataset.p, color = G.turn;
    const side = e.currentTarget.dataset.col;
    if (G.mode === 'local' && side && side !== color) { snackbar(`It's ${COLOR_NAME[color]}'s turn. Your powers wake up on your turn.`); haptic('error'); return; }
    if (k === 'chaos') {
      if (b.classList.contains('aiming')) { powerPick = null; haptic('tick'); renderPowers(); updateSquares(); return; }
      chaosOpen = !chaosOpen; haptic('tick'); renderPowers(); return;
    }
    if (G.mode === 'bot' && G.turn !== G.human) { snackbar('Wait for your turn.'); return; }
    if (G.status !== 'playing' || G.powering || G.clashing) return;
    if (k === 'final') {
      const kills = killsOf(color);
      if (kills < KILL_MAX) { snackbar(`Death counter ${kills}/${KILL_MAX}. Every elimination counts. At ${KILL_MAX} the Final Strike ends the game.`); return; }
      runPower('final', 0); return;
    }
    const left = cdLeft(color, k);
    if (left) { snackbar(`${POWERS[k].name} is recharging: ${left} more turn${left === 1 ? '' : 's'}.`); haptic('error'); return; }
    if (POWERS[k].aim === 'none') {
      if (!runPower(k, 0)) snackbar(k === 'necro' ? 'Nobody to raise: none of your pieces have died yet.' : k === 'zombie' ? 'No graves to rise from yet: nothing has died on an empty square.' : 'Nothing would happen right now.');
      return;
    }
    powerPick = powerPick === k ? null : k;
    if (powerPick && CHAOS_POWERS.includes(k)) chaosOpen = false; // get the drawer out of the way while aiming
    spawnPick = null; selected = null;
    haptic('tick');
    renderPowers(); renderSpawn(); updateSquares();
    if (powerPick) snackbar(POWERS[k].hint + ' Uses your turn.');
  }
  ['#powerBar', '#powerMore', '#powerBarTop', '#powerMoreTop'].forEach((sel) => { if ($(sel)) $(sel).addEventListener('click', onPowerClick); });

  /** Hazard decals (lava, gifts, craters, blood, mines, the roaming tornado) + piece states. */
  function renderHz() {
    const hzEl = $('#hz'); if (!hzEl || !G) return;
    const b = viewBoard() || G.board, h = hzOf(b);
    let html = '';
    if (h && G.variant !== 'normal') {
      const at = (x) => `style="transform:${sqTransform(x)}"`;
      h.decal.forEach((d) => { html += `<i class="hz-d hz-${d.k}" ${at(d.sq)}></i>`; });
      h.lava.forEach((l) => { html += `<i class="hz-d hz-lava" ${at(l.sq)}><b>${Math.ceil(l.t / 2)}</b></i>`; });
      h.gifts.forEach((g) => { html += `<i class="hz-d hz-gift" ${at(g.sq)}><b>${g.t}</b></i>`; });
      const see = (by) => G.status === 'over' || (G.mode === 'bot' && by === G.human);
      h.mines.forEach((mn) => { if (see(mn.by)) html += `<i class="hz-d hz-mine" ${at(mn.sq)}></i>`; });
      if (h.vortex) html += `<i class="hz-d hz-vortex" ${at(h.vortex.sq)}><b>${Math.ceil(h.vortex.t / 2)}</b></i>`;
    }
    if (hzEl._html !== html) { hzEl.innerHTML = html; hzEl._html = html; }
    b.forEach((p, x) => {
      if (!p) return;
      const el = pieceEls.get(p.id); if (!el) return;
      el.classList.toggle('zombie', !!p.z);
      el.classList.toggle('inj', !!(h && p.type === 'k' && h.inj[p.color]));
      el.classList.toggle('locked', !!(h && p.type === 'k' && h.inj[p.color] && h.inj[p.color].lock));
      el.classList.toggle('burn', !!(h && h.burn.some((q) => q.id === p.id && q.sq === x)));
    });
  }
  /** Lasting chaos going off after a move: quick, non-blocking effects + a line of text. */
  function playWorld(ev) {
    const big = ev.filter((e) => e.k !== 'shamble' && e.k !== 'vortexEnd');
    if (window.ICPowers && ICPowers.world) {
      const br = () => boardEl.getBoundingClientRect();
      ICPowers.world(ev, { board: boardEl, lowb: lowBudget() || !motionOn(), soundOn: () => settings.sound !== false, haptic, square: (x) => { const r = br(), c = squareCenter(x); return { x: r.left + c.x, y: r.top + c.y, s: c.s }; } });
    }
    const say = {
      mine: (e) => e.king ? `💥 LANDMINE on ${sqName(e.sq)}! The king is hurt.` : `💥 LANDMINE on ${sqName(e.sq)}!`,
      gift: (e) => e.king ? `🎁 A gift blew up on ${sqName(e.sq)}. The king is hurt.` : `🎁 A ticking gift exploded on ${sqName(e.sq)}.`,
      burn: (e) => `🔥 The piece on ${sqName(e.sq)} burned to ash.`,
      lava: (e) => `🌋 Something fell into the lava on ${sqName(e.sq)}.`,
      vortex: (e) => e.lost ? '🌪️ The tornado threw a piece off the board!' : e.to != null ? `🌪️ The tornado threw a piece to ${sqName(e.to)}.` : '',
      chomp: (e) => e.healed ? '🍖 CHOMP. The king ate his own piece and is fully healed.' : `🍖 CHOMP. The king ate his own piece${e.left ? ` (${e.left} more to heal)` : ''}.`,
      bite: () => '🧟 A zombie bit the king! He is injured.',
      infect: (e) => `🧟 The piece on ${sqName(e.sq)} got infected.`,
      rip: (e) => `🧟 Zombies ripped apart the piece on ${sqName(e.sq)}.`,
    };
    const lines = big.map((e) => (say[e.k] ? say[e.k](e) : '')).filter(Boolean);
    if (lines.length) snackbar(lines.slice(0, 2).join(' '));
  }

  // ---------------------------------------------------------------------------
  // Spawning (Illegal Chess): instead of moving, drop a new piece on any empty square.
  // ---------------------------------------------------------------------------
  let spawnPick = null; // selected piece type in the palette
  let spawnId = 1000;
  const attacked = (board, sq, by, r) => { for (let f = 0; f < 64; f++) { const q = board[f]; if (q && q.color === by && f !== sq && E.canReach(board, f, sq, r)) return true; } return false; };
  function canSpawn(type, to, color, board) {
    board = board || G.board;
    if (G.variant === 'normal' || !rules().spawn || to < 0 || to > 63 || board[to]) return false;
    if (spawnTypes().indexOf(type) < 0) return false;
    if (type === 'p' && ((to >> 3) === 0 || (to >> 3) === 7)) return false;
    return color === G.turn;
  }
  function makeSpawn(type, to) {
    const color = G.turn;
    if (!canSpawn(type, to, color)) return;
    const board = G.board.slice();
    const maxId = board.reduce((a, q) => (q && q.id > a ? q.id : a), 0);
    spawnId = Math.max(spawnId + 1, maxId + 1);
    board[to] = { id: spawnId, color, type };
    const k = E.findKing(board, other(color));
    const m = {
      from: 64 + spawnTypes().indexOf(type), to, drop: type, color, type, captured: null, promo: null, illegal: true, kingCapture: false, review: null, rules: rules(),
      friendly: false, castle: null, check: k >= 0 && E.canReach(board, to, k, rules()),
    };
    m.san = buildSan(m);
    G.board = board;
    G.moves.push(m);
    G.positions.push(board);
    G.view = G.positions.length - 1;
    G.turn = other(color);
    afterPush(m);
    if (!G.started && G.time > 0) { G.started = true; lastTick = performance.now(); }
    selected = null; spawnPick = null; marks.clear(); arrows = [];
    newMoveIdx = G.moves.length - 1;
    sound('move'); haptic('confirm');
    coachTyping(true);
    renderAll(true);
    renderSpawn();
    if (motionOn()) { const c = getComputedStyle(document.documentElement).getPropertyValue('--md-primary').trim(); burst(to, c, 18, 1.1); shock(to, c); }
    maybeBotMove();
  }
  function spawnReview(i) {
    const m = G.moves[i], after = G.positions[i + 1];
    const O = other(m.color), r = m.rules || rules();
    const hangs = E.canTakeKing(after, O, r);
    if (hangs) return { cls: 'blunder', text: 'You spawned a piece but left your king hanging!', best: null };
    if (m.check) return { cls: attacked(after, m.to, O, r) ? 'good' : 'great', text: 'Spawned straight into an attack on the king.', best: null };
    const v = (E.VALUE && E.VALUE[m.drop]) || 1;
    return { cls: attacked(after, m.to, O, r) && v >= 3 ? 'miss' : 'ok', text: attacked(after, m.to, O, r) ? 'Spawned where it can be taken.' : 'A fresh piece joins the fight.', best: null };
  }
  /** Bot spawning: drop a piece that hits the enemy king safely, or plug a hole, when it beats moving. */
  function botSpawnPlan(color) {
    if (!rules().spawn) return null;
    const r = rules(), board = G.board, O = other(color);
    const myK = E.findKing(board, color), opK = E.findKing(board, O);
    if (myK < 0 || opK < 0) return null;
    const aggro = { chaos: 0.45, pawnzilla: 0.25, fiona: 0.3, queenbee: 0.5, assassin: 0.65 }[G.bot && G.bot.id] || 0.4;
    if (Math.random() > aggro + G.level * 0.04) return null;
    // If the enemy already threatens our king, a block might save us.
    const threat = E.canTakeKing(board, O, r);
    let best = null, bestS = 0;
    for (let to = 0; to < 64; to++) {
      if (board[to]) continue;
      for (const t of ['q', 'r', 'b', 'n']) {
        if (!canSpawn(t, to, color, board)) continue;
        const b2 = board.slice(); b2[to] = { id: -1, color, type: t };
        if (E.canTakeKing(b2, O, r)) continue; // still hanging
        let sc = threat ? 50 : 0;
        const hitsKing = E.canReach(b2, to, opK, r);
        const safe = !attacked(b2, to, O, r);
        if (hitsKing && safe) sc += 100 + (t === 'q' ? 8 : t === 'r' ? 6 : 4);
        else if (hitsKing) sc += 12;
        else if (safe) {
          // Fork-hunting: a safe new piece that attacks valuable enemy pieces.
          let hit = 0;
          for (let x = 0; x < 64; x++) { const q = b2[x]; if (q && q.color === O && q.type !== 'k' && q.type !== 'p' && E.canReach(b2, to, x, r)) hit += ({ q: 9, r: 5, b: 3, n: 3 })[q.type] || 0; }
          if (hit >= 5) sc += 30 + hit * 2 - ({ q: 9, r: 5, b: 3, n: 3 })[t];
        }
        if (!safe) sc -= 20;
        sc += Math.random() * 3;
        if (sc > bestS) { bestS = sc; best = { type: t, to }; }
      }
    }
    if (bestS >= 40) return best;
    // Personality spawns: Queen Bee breeds queens, Pawnzilla pawns, Chaos Carl anything, wherever it is safe.
    const fav = { queenbee: ['q', 0.3], pawnzilla: ['p', 0.35], chaos: [null, 0.25] }[G.bot && G.bot.id];
    if (fav && Math.random() < fav[1] && !threat) {
      const opts = [];
      for (let to = 0; to < 64; to++) {
        const t = fav[0] || ['n', 'b', 'r', 'q', 'p'][Math.floor(Math.random() * 5)];
        if (!canSpawn(t, to, color, board)) continue;
        const b2 = board.slice(); b2[to] = { id: -1, color, type: t };
        if (E.canTakeKing(b2, O, r) || attacked(b2, to, O, r)) continue;
        opts.push({ type: t, to });
      }
      if (opts.length) return opts[Math.floor(Math.random() * opts.length)];
    }
    return null;
  }
  function renderSpawn() {
    const bar = $('#spawnBar');
    if (!bar) return;
    const show = !!G && G.variant !== 'normal' && rules().spawn && G.status === 'playing' && G.mode !== 'puzzle';
    bar.hidden = !show;
    if (!show) { spawnPick = null; return; }
    const col = (G.mode === 'bot') ? G.human : G.turn;
    const mine = G.mode !== 'bot' || G.turn === G.human;
    $('#spawnBtn').setAttribute('aria-pressed', String(!!spawnPick));
    bar.classList.toggle('open', !!spawnPick || bar.classList.contains('keep'));
    bar.classList.toggle('wait', !mine);
    const cus = CUS() ? CUS().ids() : [];
    $('#spawnPal').innerHTML = SPAWN_TYPES.concat(cus).map((t) => `<button class="sp-pc${spawnPick === t ? ' on' : ''}${cus.includes(t) ? ' cus' : ''}" data-t="${t}" aria-label="Spawn ${esc(NAMES[t] || 'piece')}">${pc(col, t)}</button>`).join('') +
      (CUS() && G.mode !== 'online' ? `<button class="sp-add rip" id="spawnAdd" aria-label="Draw your own piece" title="Piece editor: draw your own piece">${icon('add')}</button>` : '');
    boardEl.classList.toggle('spawning', !!spawnPick);
  }
  $('#spawnBtn').addEventListener('click', () => { const bar = $('#spawnBar'); bar.classList.toggle('keep'); if (!bar.classList.contains('keep')) spawnPick = null; renderSpawn(); });
  // Long-press a custom piece to edit it; the + button opens the piece editor.
  let spawnHold = 0, spawnHeld = false;
  $('#spawnPal').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.sp-pc.cus'); spawnHeld = false; clearTimeout(spawnHold);
    if (!b) return;
    spawnHold = setTimeout(() => { spawnHeld = true; haptic('confirm'); const d = CUS().get(b.dataset.t); if (d) openPieceEditor(d); }, 520);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => $('#spawnPal').addEventListener(t, () => clearTimeout(spawnHold)));
  $('#spawnPal').addEventListener('click', (e) => {
    if (e.target.closest('.sp-add')) { openPieceEditor('new'); return; }
    if (spawnHeld) { spawnHeld = false; return; }
    const b = e.target.closest('.sp-pc'); if (!b) return;
    if (G.mode === 'bot' && G.turn !== G.human) { snackbar('Wait for your turn to spawn.'); return; }
    spawnPick = spawnPick === b.dataset.t ? null : b.dataset.t;
    if (spawnPick && powerPick) { powerPick = null; renderPowers(); }
    selected = null; haptic('tick'); renderSpawn(); updateSquares();
    if (spawnPick) snackbar(`Tap an empty square to spawn a ${String(NAMES[spawnPick] || 'piece').toLowerCase()}. It uses your turn.`);
  });

  function openPieceEditor(what) {
    if (!CUS()) return;
    CUS().open(what);
    setTimeout(() => window.LiquidGlass && LiquidGlass.refresh(), 60);
  }
  function customChanged() {
    if (CUS()) CUS().list.forEach((d) => { NAMES[d.id] = d.name; });
    if (spawnPick && spawnTypes().indexOf(spawnPick) < 0) spawnPick = null;
    try { renderSpawn(); } catch (_) { /* not ready yet */ }
  }

  function endGame(winner, reason) {
    if (G.mode === 'puzzle') { renderAll(true); return; } // puzzles and lessons finish on their own
    if (G.status === 'over') return;
    G.status = 'over';
    G.over = { winner, reason };
    hidePrompt();
    onGameOver(winner);
    G.botThinking = false;
    clearTimeout(botTimer);
    selected = null;
    renderAll(true);
    const mate = reason === 'by checkmate';
    if (mate) mateFx(other(winner));
    if (G.variant === 'normal') SF.cancel('play');
    const kingFx = mate || reason === 'by king capture' || reason === 'by royal self-destruction';
    setTimeout(() => sound('end'), kingFx ? 420 : 150);
    if (motionOn() && winner && (G.mode === 'local' || winner === G.human)) setTimeout(confetti, kingFx ? 700 : 300);
    setTimeout(showModal, mate ? 1900 : kingFx ? 1250 : 650);
  }

  function undo() {
    if (!G || G.status === 'idle' || G.moves.length === 0 || promoPending || G.clashing || G.powering) return;
    if (G.mode === 'online' || G.streak) { snackbar(G.streak ? 'No takebacks in a streak. Win it fair and square!' : 'No takebacks in online games.'); return; }
    if (G.mode === 'bot') trash('undo', true);
    clearTimeout(botTimer);
    G.botThinking = false;
    let n = 1;
    if (G.mode === 'bot') {
      const last = G.moves[G.moves.length - 1];
      n = last.color === G.botColor ? 2 : 1;
      n = Math.min(n, G.moves.length);
    }
    for (let i = 0; i < n; i++) { G.moves.pop(); G.positions.pop(); if (G.chess) G.chess.undo(); }
    if (G.chess) { SF.cancel('play'); G.legal = legalMap(); }
    G.board = G.positions[G.positions.length - 1];
    G.view = G.positions.length - 1;
    G.turn = G.moves.length ? other(G.moves[G.moves.length - 1].color) : 'w';
    if (G.status === 'over') { G.status = 'playing'; G.over = null; closeDialog($('#modal')); }
    selected = null;
    G.coachTyping = false;
    renderAll(true);
    maybeBotMove();
  }

  // ---------------------------------------------------------------------------
  // Bot
  // ---------------------------------------------------------------------------
  function fallbackMove() {
    const ms = G.chess.moves({ verbose: true });
    const caps = ms.filter((m) => m.captured);
    const pick = (caps.length && Math.random() < 0.7 ? caps : ms)[Math.floor(Math.random() * (caps.length && Math.random() < 0.7 ? caps.length : ms.length))] || ms[0];
    return pick ? pick.from + pick.to + (pick.promotion || '') : null;
  }

  function maybeBotMoveNormal() {
    const game = G, fen = G.chess.fen(), t0 = performance.now();
    const go = (uci) => {
      const wait = Math.max(0, 450 + Math.random() * 450 - (performance.now() - t0));
      clearTimeout(botTimer);
      botTimer = setTimeout(() => {
        if (G !== game || G.status !== 'playing' || G.chess.fen() !== fen) return;
        G.botThinking = false;
        if (!isLive()) G.view = G.positions.length - 1;
        if (uci) makeMove(sqIdx(uci.slice(0, 2)), sqIdx(uci.slice(2, 4)), uci[4] || null);
        else renderBars();
      }, wait);
    };
    SF.bestMove(fen, G.level, { multipv: G.bot.id === 'stockfish' ? 1 : 4 })
      .then((res) => { if (G === game) { const u = N.personaPick(G.bot.id, G.level, fen, res); console.log('IC-SF bestmove ' + u + ' depth ' + res.depth); go(u); } })
      .catch((e) => { if (G === game && e.message !== 'cancelled') go(fallbackMove()); });
  }

  function maybeBotMove() {
    if (G.mode !== 'bot' || G.status !== 'playing' || G.turn !== G.botColor) return;
    G.botThinking = true;
    renderBars();
    clearTimeout(botTimer);
    if (G.variant === 'normal') { maybeBotMoveNormal(); return; }
    const game = G;
    const heavy = !!E.LEVELS[G.level].budget;
    botTimer = setTimeout(() => {
      if (G !== game) return;
      if (G.status !== 'playing' || G.turn !== G.botColor) { G.botThinking = false; renderBars(); return; }
      if (!isLive()) G.view = G.positions.length - 1;
      const board0 = G.board, opts = { bot: G.bot.id, level: G.level, friendly: settings.friendly, knightJump: settings.knights };
      botThink(board0, G.botColor, opts).then((m) => {
      if (G !== game || G.board !== board0 || G.status !== 'playing' || G.turn !== G.botColor) return;
      G.botThinking = false;
      // Taking the king always wins; otherwise the bot may prefer to spawn a piece.
      const takesKing = m && G.board[m.to] && G.board[m.to].type === 'k' && G.board[m.to].color !== G.botColor;
      const pw = !takesKing ? botPowerPlan(G.botColor) : null;
      if (pw && runPower(pw.kind, pw.sq, pw.plan)) return;
      const sp = !takesKing ? botSpawnPlan(G.botColor) : null;
      if (sp) { makeSpawn(sp.type, sp.to); return; }
      m = hzBotMove(m, G.botColor);
      if (m) makeMove(m.from, m.to, m.promo);
      else renderBars();
      });
    }, (heavy ? 350 : 600) + Math.random() * 600);
  }

  // The bot's search runs in a Web Worker (js/engine-worker.js) so animations keep running
  // while it thinks; if workers are unavailable it falls back to the main thread.
  let engWorker = null, engSeq = 0, engFail = false;
  const engWait = new Map();
  function botThink(board, color, opts) {
    const sync = () => Promise.resolve(E.chooseMove(board, color, opts));
    if (engFail || typeof Worker === 'undefined') return sync();
    try {
      if (!engWorker) {
        engWorker = new Worker('js/engine-worker.js');
        engWorker.onmessage = (e) => { const w = engWait.get(e.data.id); if (!w) return; engWait.delete(e.data.id); clearTimeout(w.t); if (e.data.error) w.fallback(); else w.res(e.data.m); };
        engWorker.onerror = () => { engFail = true; engWait.forEach((w) => { clearTimeout(w.t); w.fallback(); }); engWait.clear(); try { engWorker.terminate(); } catch (_) { /* ignore */ } engWorker = null; };
      }
      const id = ++engSeq;
      return new Promise((res) => {
        const fallback = () => res(E.chooseMove(board, color, opts));
        const t = setTimeout(() => { if (engWait.delete(id)) { engFail = true; fallback(); } }, 6000);
        engWait.set(id, { res, fallback, t });
        engWorker.postMessage({ id, board, color, opts, custom: CUS() ? CUS().defs() : [] });
      });
    } catch (_) { engFail = true; return sync(); }
  }

  // ---------------------------------------------------------------------------
  // DOM refs
  // ---------------------------------------------------------------------------
  const boardEl = $('#board');
  const squaresEl = $('#squares');
  const piecesEl = $('#pieces');
  const fxEl = $('#fx');
  const arrowsEl = $('#arrows');
  const promoEl = $('#promo');
  let squareEls = [];
  const pieceEls = new Map();
  const badgeEl = document.createElement('div');
  badgeEl.className = 'piece badge-holder';

  function displayPos(sq) {
    const f = sq % 8, r = sq >> 3;
    return flipped ? { col: 7 - f, row: r } : { col: f, row: 7 - r };
  }
  const tfAt = (col, row) => `translate(${col * 100}%, ${row * 100}%)`;
  const sqTransform = (sq) => { const { col, row } = displayPos(sq); return tfAt(col, row); };

  function squareFromPoint(x, y) {
    if (document.documentElement.classList.contains('b3d')) {
      // 3D board: let the browser do the projection maths (hit-testing respects 3D transforms).
      const hits = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
      for (const h of hits) {
        const pe = h.closest && h.closest('.piece');
        if (pe && !pe._dying && pe._sq != null && !pe.classList.contains('dragging') && pe.parentNode === piecesEl) return pe._sq;
        if (h.parentNode === squaresEl) { const i = squareEls.indexOf(h); if (i >= 0) return i; }
      }
      return -1;
    }
    const r = boardEl.getBoundingClientRect();
    const col = Math.floor(((x - r.left) / r.width) * 8);
    const row = Math.floor(((y - r.top) / r.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1;
    return flipped ? row * 8 + (7 - col) : (7 - row) * 8 + col;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function buildSquares() {
    squaresEl.innerHTML = '';
    squareEls = new Array(64);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = flipped ? row * 8 + (7 - col) : (7 - row) * 8 + col;
        const el = document.createElement('div');
        const dark = ((sq % 8) + (sq >> 3)) % 2 === 0;
        el.className = 'sq' + (dark ? ' dark' : '');
        el.style.setProperty('--w', row + col);
        let html = '';
        if (col === 0) html += `<span class="coord rank">${(sq >> 3) + 1}</span>`;
        if (row === 7) html += `<span class="coord file">${FILES[sq % 8]}</span>`;
        el.innerHTML = html + '<div class="h"></div>';
        el._h = el.lastChild;
        squaresEl.appendChild(el);
        squareEls[sq] = el;
      }
    }
  }

  function renderAll(anim) {
    document.documentElement.classList.toggle('pnp', !!G && G.mode === 'local' && G.status !== 'idle');
    if (typeof resize === 'function' && boardEl) resize();
    renderPieces(anim);
    updateSquares();
    try { renderSpawn(); } catch (_) { /* not ready yet */ }
    try { renderPowers(); } catch (_) { /* not ready yet */ }
    renderArrows();
    renderBars();
    renderClocks();
    renderMoves();
    renderControls();
    renderEval();
    renderCoach();
    $('#startHint').hidden = G.status !== 'idle';
    if (G.status === 'idle') {
      const hm = { bot: 'Pick a bot and press <b>Play</b>', streak: 'Press <b>Start streak</b> to begin', online: 'Create a room or <b>join</b> a friend', local: 'Press <b>Play</b> to start' };
      const ht = hm[settings.mode] || hm.bot;
      if ($('#startHintText').innerHTML !== ht) $('#startHintText').innerHTML = ht;
    }
  }

  // --- Piece rendering with real motion ---------------------------------------
  let lastRendered = { game: null, view: -1 };

  function animateTo(el, fromTf, toTf, fromPos, toPos) {
    const dist = Math.hypot(toPos.col - fromPos.col, toPos.row - fromPos.row);
    const dur = Math.min(430, 150 + 58 * Math.sqrt(dist));
    const mid = tfAt((fromPos.col + toPos.col) / 2, (fromPos.row + toPos.row) / 2) + ` scale(${1 + Math.min(0.12, dist * 0.02)})`;
    el.classList.add('moving');
    const a = el.animate([
      { transform: fromTf },
      { transform: mid, offset: 0.5 },
      { transform: toTf + ' scale(1.07, .9)', offset: 0.86 },
      { transform: toTf },
    ], { duration: dur + 70, easing: EASE });
    a.onfinish = a.oncancel = () => el.classList.remove('moving');
    return dur;
  }

  function renderPieces(anim) {
    const board = viewBoard();
    const motion = anim && motionOn();
    const stepForward = lastRendered.game === G && G.view === lastRendered.view + 1;
    const stepBack = lastRendered.game === G && G.view === lastRendered.view - 1;
    const m = G.moves[G.view - 1];
    lastRendered = { game: G, view: G.view };
    const keepTopple = G.over && G.over.reason === 'by checkmate' && isLive();
    for (const el of pieceEls.values()) if (el._topple && !keepTopple) { el._topple.cancel(); el._topple = null; }
    const seen = new Set();
    let moverDur = 0;
    board.forEach((p, sq) => {
      if (!p) return;
      seen.add(p.id);
      let el = pieceEls.get(p.id);
      let fresh = false;
      if (!el) {
        el = document.createElement('div');
        el.className = 'piece';
        piecesEl.appendChild(el);
        pieceEls.set(p.id, el);
        fresh = true;
      }
      if (el._dying) { el.getAnimations().forEach((a) => a.cancel()); el._dying = false; el.classList.remove('dying'); el.style.opacity = ''; }
      const key = p.color + p.type;
      if (el._key !== key) {
        const promoted = el._key && el._key[0] === p.color && motion;
        el.innerHTML = pc(p.color, p.type);
        el._key = key;
        if (promoted) { el.classList.remove('promoted'); void el.offsetWidth; el.classList.add('promoted'); }
      }
      if (el.classList.contains('dragging')) {
        if (drag && drag.el === el) { el._sq = sq; return; }
        el.classList.remove('dragging'); el._tf = null; // stale drag: snap it back onto its square
      }
      const tf = sqTransform(sq);
      const pos = displayPos(sq);
      if (motion && !fresh && el._tf && el._tf !== tf && el._pos) {
        moverDur = Math.max(moverDur, animateTo(el, el._tf, tf, el._pos, pos));
      } else if (motion && fresh && G.status !== 'idle') {
        el.animate([{ transform: tf + ' scale(.4)', opacity: 0 }, { transform: tf, opacity: 1 }], { duration: 320, easing: SPRING });
      }
      el.style.transform = tf;
      el._tf = tf;
      el._pos = pos;
      el._sq = sq;
    });
    for (const [id, el] of pieceEls) {
      if (seen.has(id)) continue;
      pieceEls.delete(id);
      if (motion && stepForward && m && m.captured && m.captured.id === id) captureFx(el, m, moverDur);
      else if (motion && !stepBack) fadeOut(el);
      else el.remove();
    }
    try { renderHz(); } catch (e) { console.error(e); }
    clearTimeout(healT);
    healT = setTimeout(healPieces, 1600);
    // Review badge for the move being shown
    const r0 = m && settings.coach && !G.coachTyping ? rev(G.view - 1) : null;
    if (r0) {
      const r = r0;
      const c = E.CLASSES[r.cls];
      badgeEl.style.transform = sqTransform(m.to);
      const k = G.view + r.cls + flipped;
      if (badgeEl._key !== k) {
        badgeEl.innerHTML = `<div class="badge" style="background:${clsColor(r.cls)};animation-delay:${motion ? Math.round(moverDur * 0.8) : 0}ms" title="${c.label}">${c.symbol}</div>`;
        badgeEl._key = k;
      }
      if (!badgeEl.parentNode) piecesEl.appendChild(badgeEl);
    } else if (badgeEl.parentNode) {
      badgeEl.remove();
      badgeEl._key = '';
    }
  }

  /** Safety net: make sure every piece on the board is attached, visible and on its square. */
  let healT = 0;
  function healPieces() {
    if (!G || drag || promoPending) return;
    const board = viewBoard();
    board.forEach((p, sq) => {
      if (!p) return;
      const el = pieceEls.get(p.id);
      if (!el) { renderPieces(false); return; }
      if (!el.isConnected) piecesEl.appendChild(el);
      if (el._dying) { el._dying = false; el.classList.remove('dying'); }
      el.getAnimations().forEach((a) => { if (a.playState === 'finished' && a !== el._topple) a.cancel(); });
      if (getComputedStyle(el).opacity === '0' && !el._topple) el.style.opacity = '';
      const tf = sqTransform(sq);
      if (el.style.transform !== tf && !el.getAnimations().some((a) => a.playState === 'running')) { el.style.transform = tf; el._tf = tf; el._pos = displayPos(sq); el._sq = sq; }
    });
  }

  function fadeOut(el) {
    el._dying = true;
    el.classList.add('dying');
    const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'linear', fill: 'forwards' });
    a.onfinish = () => el.remove();
    setTimeout(() => { if (el._dying) el.remove(); }, 1200);
  }

  function squareCenter(sq) {
    const s = boardEl.clientWidth / 8;
    const { col, row } = displayPos(sq);
    return { x: (col + 0.5) * s, y: (row + 0.5) * s, s };
  }

  function captureFx(el, m, moverDur) {
    el._dying = true;
    el.classList.add('dying');
    const tf = el._tf || sqTransform(m.to);
    const delay = Math.max(0, moverDur * 0.62);
    const king = m.kingCapture;
    const at = m.capSq != null ? m.capSq : m.to;
    const color = m.friendly ? clsColor('blunder') : king ? clsColor('brilliant') : getComputedStyle(document.documentElement).getPropertyValue('--md-primary').trim();
    let a;
    if (king) {
      // The king is launched off the board, spinning.
      const dir = m.color === 'w' ? -1 : 1;
      a = el.animate([
        { transform: tf + ' scale(1)', opacity: 1 },
        { transform: tf + ' translateY(-12%) scale(1.35) rotate(-20deg)', opacity: 1, offset: 0.2 },
        { transform: tf + ` translate(${dir * 160}%, -260%) scale(.6) rotate(${dir * 540}deg)`, opacity: 0 },
      ], { duration: 950, delay, easing: EASE, fill: 'forwards' });
      setTimeout(() => { burst(m.to, color, 34, 1.9); shock(m.to, color); shakeBoard(); }, delay);
    } else {
      a = el.animate([
        { transform: tf + ' scale(1)', opacity: 1 },
        { transform: tf + ' scale(1.18) rotate(-10deg)', opacity: 1, offset: 0.25 },
        { transform: tf + ' scale(.2) rotate(28deg)', opacity: 0 },
      ], { duration: 380, delay, easing: EASE, fill: 'forwards' });
      setTimeout(() => burst(at, color, m.friendly ? 16 : 12, 1), delay);
    }
    a.onfinish = () => el.remove();
  }

  function burst(sq, color, n, power) {
    if (lowBudget()) return;
    if (!motionOn()) return;
    const { x, y, s } = squareCenter(sq);
    n = Math.max(4, Math.round(n * FX));
    for (let i = 0; i < n; i++) {
      const d = document.createElement('i');
      d.className = 'spark';
      const size = rand(0.05, 0.12) * s * (power > 1 ? 1.2 : 1);
      d.style.width = d.style.height = size + 'px';
      d.style.background = i % 3 === 0 ? 'var(--md-tertiary)' : color;
      if (i % 4 === 0) d.style.borderRadius = '2px';
      fxEl.appendChild(d);
      const ang = rand(0, Math.PI * 2);
      const dist = rand(0.45, 1.25) * s * power;
      const x0 = x - size / 2, y0 = y - size / 2;
      const an = d.animate([
        { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
        { transform: `translate(${x0 + Math.cos(ang) * dist}px, ${y0 + Math.sin(ang) * dist + s * 0.25}px) scale(0) rotate(${rand(-180, 180)}deg)`, opacity: 0.2 },
      ], { duration: rand(450, 800) * (power > 1 ? 1.3 : 1), easing: EASE_DECEL, fill: 'forwards' });
      an.onfinish = () => d.remove();
    }
  }

  function shock(sq, color) {
    if (lowBudget()) return;
    const { x, y, s } = squareCenter(sq);
    const d = document.createElement('i');
    d.className = 'shock';
    d.style.color = color;
    d.style.width = d.style.height = s + 'px';
    d.style.left = x - s / 2 + 'px';
    d.style.top = y - s / 2 + 'px';
    fxEl.appendChild(d);
    const a = d.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(3.2)', opacity: 0 }], { duration: 700, easing: EASE_DECEL, fill: 'forwards' });
    a.onfinish = () => d.remove();
  }

  function shakeBoard() {
    if (lowBudget()) return;
    if (!motionOn()) return;
    boardEl.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(-6px, 3px) rotate(-.6deg)' }, { transform: 'translate(5px,-3px) rotate(.5deg)' },
      { transform: 'translate(-3px, 2px)' }, { transform: 'translate(2px,-1px)' }, { transform: 'translate(0,0)' },
    ], { duration: 460, easing: 'ease-out' });
  }

  function dealIn() {
    if (!motionOn()) return;
    for (const el of pieceEls.values()) {
      const sq = el._sq;
      const { row, col } = displayPos(sq);
      const fromBottom = row >= 4;
      const order = fromBottom ? 7 - row : row;
      el.animate([
        { transform: el._tf + ` translateY(${fromBottom ? 60 : -60}%) scale(.3)`, opacity: 0 },
        { transform: el._tf, opacity: 1 },
      ], { duration: 520, delay: order * 70 + col * 22, easing: SPRING, fill: 'backwards' });
    }
  }

  function confetti() {
    if (lowBudget()) return;
    const colors = ['--md-primary', '--md-tertiary', '--md-secondary', '--cls-brilliant', '--cls-great', '--md-primary-container', '--md-tertiary-container']
      .map((v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
    const W = window.innerWidth, H = window.innerHeight;
    for (let i = 0, n = Math.round(90 * FX); i < n; i++) {
      const c = document.createElement('i');
      c.className = 'confetti';
      c.style.left = rand(0, W) + 'px';
      c.style.background = colors[i % colors.length];
      if (i % 3 === 0) { c.style.borderRadius = '50%'; c.style.height = '10px'; }
      document.body.appendChild(c);
      const drift = rand(-120, 120);
      const a = c.animate([
        { transform: `translate(0, 0) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${drift}px, ${H + 60}px) rotate(${rand(360, 1080)}deg)`, opacity: 0.9 },
      ], { duration: rand(2000, 3400), delay: rand(0, 600), easing: 'cubic-bezier(.25,.6,.4,1)', fill: 'backwards' });
      a.onfinish = () => c.remove();
    }
  }

  // --- Squares, hints, danger --------------------------------------------------
  function updateSquares() {
    const m = G.moves[G.view - 1];
    const board = viewBoard();
    const showHints = settings.hints && selected !== null && isLive();
    const mover = selected !== null ? board[selected] : null;
    const R = rules();
    const danger = new Set();
    const normal = G.variant === 'normal';
    if (normal) {
      if (m && m.check) { const k = E.findKing(board, other(m.color)); if (k >= 0) danger.add(k); }
    } else if (G.status !== 'idle') {
      for (const c of ['w', 'b']) {
        const k = E.findKing(board, c);
        if (k >= 0 && E.canTakeKing(board, other(c), R)) danger.add(k);
      }
    }
    for (let sq = 0; sq < 64; sq++) {
      const el = squareEls[sq];
      el.classList.toggle('hl', !!(m && (m.from === sq || m.to === sq)) && selected !== sq);
      el.classList.toggle('sel', selected === sq);
      el.classList.toggle('marked', marks.has(sq));
      el.classList.toggle('hover', drag !== null && hoverSq === sq && drag.moved);
      el.classList.toggle('danger', danger.has(sq));
      let h = '';
      if (showHints && mover && sq !== selected && (normal ? canMove(selected, sq) : (E.canReach(board, selected, sq, R) || kingEats(board, selected, sq)) && hzMoveOk(board, selected, sq))) {
        const t = board[sq];
        const ep = normal && mover.type === 'p' && !t && (sq % 8) !== (selected % 8);
        if (ep) h = 'hint capture';
        else if (!t) h = 'hint';
        else if (t.color !== mover.color) h = 'hint capture';
        else if (t.type !== 'k') h = 'hint capture friendly';
      }
      const cls = h ? 'h ' + h : 'h';
      if (el._h.className !== cls) {
        if (h) {
          const a = displayPos(selected), b = displayPos(sq);
          el._h.style.setProperty('--d', Math.round(Math.hypot(a.col - b.col, a.row - b.row) * 22) + 'ms');
        }
        el._h.className = cls;
      }
    }
    for (const el of pieceEls.values()) {
      if (el._dying) continue;
      el.classList.toggle('grab', el._sq !== undefined && canSelect(el._sq));
      el.classList.toggle('sel', el._sq === selected && !el.classList.contains('dragging'));
    }
  }

  let blockedToastAt = 0;
  /** The move from -> to was refused: explain why (blocked path / friendly fire off). */
  function refuse(from, to, el) {
    const p = G.board[from], t = G.board[to];
    if (!p) return;
    if (el && motionOn()) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
    if (G.variant === 'normal') { refuseNormal(from, to, p, t); return; }
    const hw = hzWhy(G.board, from, to);
    if (hw) { sound('nope'); snackbar(hw); return; }
    if (t && t.color === p.color && !settings.friendly) { snackbar('Friendly fire is off. Turn on “Kill your own pieces” in House rules.'); return; }
    const why = E.customReason && E.customReason(G.board, from, to);
    if (why) {
      sound('nope');
      const nm = NAMES[p.type] || 'piece';
      snackbar(why === 'pattern' ? `Your ${nm} can’t move there. Its squares are shown with dots.` : why === 'moveonly' ? `Your ${nm} can only move there, not capture.` : `Your ${nm} can only go there to capture.`);
      return;
    }
    const bl = E.blockers(G.board, from, to, rules());
    if (!bl.length) return;
    for (const sq of bl) { const s = squareEls[sq]; s.classList.remove('blocked'); void s.offsetWidth; s.classList.add('blocked'); }
    sound('nope');
    const now = Date.now();
    if (now - blockedToastAt > 2500) {
      blockedToastAt = now;
      const b = G.board[bl[0]];
      const whose = b.color === p.color ? 'your' : 'the enemy';
      snackbar(`Blocked by ${whose} ${NAMES[b.type]} on ${sqName(bl[0])}. Capture it first, no passing through pieces.`);
    }
  }

  function refuseNormal(from, to, p, t) {
    if (t && t.color === p.color) return;
    const now = Date.now();
    const toast = (msg) => { if (now - blockedToastAt > 2500) { blockedToastAt = now; snackbar(msg); } };
    const castleTry = p.type === 'k' && Math.abs((to % 8) - (from % 8)) === 2 && (to >> 3) === (from >> 3);
    if (isLegalish(G.board, from, to, G.moves) || castleTry) {
      const k = E.findKing(G.board, p.color);
      if (k >= 0) { const s = squareEls[k]; s.classList.remove('blocked'); void s.offsetWidth; s.classList.add('blocked'); }
      sound('nope');
      if (castleTry) toast('You can’t castle right now (king or rook moved, pieces in the way, or the king would pass through check).');
      else toast(G.chess.inCheck() ? 'Your king is in check. That move doesn’t get it out.' : 'Illegal: that would leave your king in check.');
    } else {
      toast(`This is normal chess: a ${NAMES[p.type]} can’t move like that. Try Illegal Chess for that 😈`);
    }
  }

  function renderArrows() {
    $$('line', arrowsEl).forEach((l) => l.remove());
    for (const [from, to] of arrows) {
      const a = displayPos(from), b = displayPos(to);
      const x1 = a.col + 0.5, y1 = a.row + 0.5, x2 = b.col + 0.5, y2 = b.row + 0.5;
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1 + ux * 0.25);
      line.setAttribute('y1', y1 + uy * 0.25);
      line.setAttribute('x2', x2 - ux * 0.62);
      line.setAttribute('y2', y2 - uy * 0.62);
      line.setAttribute('stroke-width', '0.16');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('marker-end', 'url(#arrowhead)');
      arrowsEl.appendChild(line);
    }
  }

  function playerInfo(color) {
    if (G.mode === 'puzzle' && PZ) {
      if (color === G.human) return { name: 'You', rating: PZ.kind === 'puzzle' ? `(${Math.round(pzStats.rating)})` : '', html: pc(color, 'k'), bg: 'var(--md-primary-container)' };
      return { name: PZ.kind === 'puzzle' ? 'Puzzle' : 'Lesson', rating: PZ.kind === 'puzzle' && PZ.rating ? `(${PZ.rating})` : '', html: pc(color, 'k'), bg: 'var(--md-tertiary-container)' };
    }
    if (G.mode === 'online') {
      if (color === G.human) return { name: onlineName() + ' (you)', rating: '', html: initialAv(onlineName()), bg: 'var(--md-primary-container)' };
      const nm = ON ? ON.oppName : 'Friend';
      return { name: nm, rating: ON && !ON.peerOnline ? '· offline' : '', html: initialAv(nm), bg: 'var(--md-tertiary-container)', thinking: G.status === 'playing' && G.turn === color };
    }
    if (G.mode === 'bot') {
      if (color === G.botColor) {
        return { name: G.bot.name, rating: `(${levelInfo(G.variant === 'normal', G.level).elo})${G.streak ? ' · Streak ' + G.streakN : ''}`, img: G.bot.img, bg: G.bot.accent, thinking: G.botThinking };
      }
      return { name: 'You', rating: '', html: pc(color, 'p'), bg: 'var(--md-primary-container)' };
    }
    return { name: COLOR_NAME[color], rating: '', html: pc(color, 'k'), bg: color === 'w' ? 'var(--md-primary-container)' : 'var(--md-tertiary-container)' };
  }

  function setAvatar(el, info) {
    el.style.background = info.bg;
    el.innerHTML = info.img ? `<img src="${info.img}" alt="">` : info.html;
  }

  function capturedBy(color) {
    const list = [];
    for (let i = 0; i < G.view; i++) {
      const m = G.moves[i];
      if (m.captured && m.color === color && m.captured.color !== color) list.push(m.captured.type);
      if (m.lost && m.color !== color) list.push(m.lost.type); // won a clash as the defender
      if (m.removed && m.color === color) m.removed.forEach((r) => { if (r.p.color !== color) list.push(r.p.type); });
      if (m.converted && m.color === color) m.converted.forEach((c) => { if (c.from !== color) list.push(c.p.type); });
      if (m.wRemoved) m.wRemoved.forEach((r) => { if (r.by === color && r.p.color !== color) list.push(r.p.type); });
      if (m.wConverted) m.wConverted.forEach((c) => { if (c.by === color) list.push(c.p.type); });
    }
    return list;
  }

  function material(board, color) {
    return board.reduce((s, p) => s + (p && p.color === color ? VALUES[p.type] : 0), 0);
  }

  function renderBars() {
    const bottomColor = flipped ? 'b' : 'w';
    const board = viewBoard();
    const diff = material(board, 'w') - material(board, 'b');
    [['#barBottom', bottomColor], ['#barTop', other(bottomColor)]].forEach(([sel, color]) => {
      const bar = $(sel);
      const info = playerInfo(color);
      const av = $('[data-avatar]', bar);
      if (av._key !== info.name + color) { setAvatar(av, info); av._key = info.name + color; }
      $('[data-name]', bar).textContent = info.name;
      $('[data-rating]', bar).textContent = info.rating;
      $('[data-thinking]', bar).hidden = !info.thinking;
      const caps = capturedBy(color);
      const oc = other(color);
      let html = '';
      for (const t of ['p', 'n', 'b', 'r', 'q', 'k']) {
        const n = caps.filter((x) => x === t).length;
        if (n) html += `<span class="cap-group">${pc(oc, t).repeat(n)}</span>`;
      }
      const adv = color === 'w' ? diff : -diff;
      if (adv > 0) html += `<span class="adv">+${adv}</span>`;
      const capEl = $('[data-captured]', bar);
      if (capEl._html !== html) { capEl.innerHTML = html; capEl._html = html; }
      bar.dataset.color = color;
    });
  }

  function fmtTime(ms) {
    if (ms <= 0) return '0:00';
    if (ms < 20000) {
      const t = Math.floor(ms / 100) / 10;
      return `0:${t < 10 ? '0' : ''}${t.toFixed(1)}`;
    }
    const s = Math.ceil(ms / 1000);
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec < 10 ? '0' : ''}${sec}`;
  }

  function renderClocks() {
    for (const sel of ['#barBottom', '#barTop']) {
      const bar = $(sel);
      const color = bar.dataset.color;
      const clock = $('[data-clock]', bar);
      clock.classList.toggle('none', !G.time);
      clock.classList.toggle('active', G.status === 'playing' && G.turn === color);
      bar.classList.toggle('turn', G.status === 'playing' && G.turn === color);
      clock.classList.toggle('low', G.time > 0 && G.clocks[color] < 20000);
      $('[data-time]', clock).textContent = fmtTime(G.clocks[color]);
    }
  }

  let lastEval = null;
  function renderEval() {
    const board = viewBoard();
    let pct, label;
    const wk = E.findKing(board, 'w') >= 0, bk = E.findKing(board, 'b') >= 0;
    if (G.variant === 'normal') {
      let ev = null;
      for (let v = G.view; v >= 0 && !ev; v--) {
        const fen = v === 0 ? (G.startFen || START_FEN) : G.moves[v - 1].fenAfter;
        const e = G.evals.get(fen);
        if (e && !(e instanceof Promise)) ev = e;
      }
      ev = ev || lastEval || { cp: 20, mate: null };
      lastEval = ev;
      pct = N.winW(ev);
      label = N.fmtEval(ev);
    } else if (!bk && wk) { pct = 100; label = '1-0'; }
    else if (!wk && bk) { pct = 0; label = '0-1'; }
    else {
      const diff = material(board, 'w') - material(board, 'b');
      pct = 50 + 50 * Math.tanh(diff / 12);
      label = diff === 0 ? '0.0' : (diff > 0 ? '+' : '−') + Math.abs(diff).toFixed(1);
    }
    const whiteBottom = !flipped;
    const fill = $('#evalWhite');
    fill.style.height = pct + '%';
    fill.style.top = whiteBottom ? 'auto' : '0';
    fill.style.bottom = whiteBottom ? '0' : 'auto';
    const num = $('#evalNum');
    num.textContent = label;
    const whiteAhead = pct >= 50;
    num.classList.toggle('on-white', whiteAhead);
    num.style.top = whiteAhead === whiteBottom ? 'auto' : '4px';
    num.style.bottom = whiteAhead === whiteBottom ? '4px' : 'auto';
  }

  // ---------------------------------------------------------------------------
  // Coach (live reviewer)
  // ---------------------------------------------------------------------------
  function coachTyping(on) {
    if (!settings.coach || G.mode === 'puzzle') return;
    clearTimeout(coachTimer);
    G.coachTyping = on;
    if (G.variant === 'normal') return; // cleared when Stockfish's review arrives
    if (on) {
      const game = G;
      coachTimer = setTimeout(() => {
        if (G !== game) return;
        G.coachTyping = false;
        if (G.moves.length) rev(G.moves.length - 1);
        tagPopIdx = G.moves.length - 1;
        renderCoach(true);
        renderPieces(true);
        renderMoves();
      }, 480);
    }
  }

  let coachKey = '';
  function setCoach(cls, title, text, best, img, animate) {
    const key = cls + title + text;
    const changed = key !== coachKey;
    coachKey = key;
    $('#coachTitle').innerHTML = (cls ? `<span class="cls-icon" style="background:${clsColor(cls)}">${E.CLASSES[cls].symbol}</span>` : '') + title;
    $('#coachText').innerHTML = text;
    $('#coachBest').innerHTML = best || '';
    $('#coach').style.setProperty('--accent', cls ? clsColor(cls) : 'var(--md-outline)');
    const src = img || 'img/bots/coach.svg';
    const imgEl = $('.coach-img');
    const imgChanged = imgEl.getAttribute('src') !== src;
    if (imgChanged) imgEl.src = src;
    if (changed && animate !== false && motionOn()) {
      const body = $('#coachBody');
      body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap');
      if (imgChanged) { const c = $('#coach'); c.classList.remove('swap'); void c.offsetWidth; c.classList.add('swap'); }
    }
  }

  function renderCoach(reveal) {
    if (G.mode === 'puzzle' && PZ) { $('#coach').hidden = false; pzCoach(); return; }
    $('#coach').hidden = !settings.coach;
    if (!settings.coach || G.status === 'idle') return;
    if (G.coachTyping) {
      coachKey = 'typing';
      $('#coachTitle').innerHTML = 'Coach';
      $('#coachText').innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
      $('#coachBest').innerHTML = '';
      $('#coach').style.setProperty('--accent', 'var(--md-outline)');
      const imgEl = $('.coach-img');
      if (imgEl.getAttribute('src') !== 'img/bots/coach.svg') imgEl.src = 'img/bots/coach.svg';
      return;
    }
    const i = G.view - 1;
    const m = G.moves[i];
    if (!m) {
      if (G.view === 0 && G.moves.length) setCoach(null, 'Coach', 'Starting position. Use ▶ to replay the game.', '');
      return;
    }
    const r = rev(i);
    if (!r) {
      coachKey = 'analysing';
      $('#coachTitle').innerHTML = 'Coach <span class="dim">· Stockfish is thinking</span>';
      $('#coachText').innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
      $('#coachBest').innerHTML = '';
      return;
    }
    const c = E.CLASSES[r.cls];
    const who = G.mode === 'bot' ? (m.color === G.human ? 'You' : G.bot.name) : G.mode === 'online' ? (m.color === G.human ? 'You' : (ON ? ON.oppName : 'Friend')) : COLOR_NAME[m.color];
    const article = /^[aeiou]/i.test(c.label) ? 'an' : 'a';
    const title = `<span class="coach-move">${sanHtml(m.color, m.san)}</span> is ${article} ${c.label.toLowerCase()} move`;
    let best = '';
    if (r.bestSan) {
      const fs = figSan(r.bestSan);
      best = `Best: <span class="coach-move">${fs.fig ? pc(m.color, fs.fig, 'fig') : ''}${esc(fs.text)}</span>`;
    } else if (r.best) {
      const b = r.best;
      const fig = b.type !== 'p' ? pc(b.color, b.type, 'fig') : (b.capture ? FILES[b.from % 8] : '');
      best = `Best: <span class="coach-move">${fig}${b.capture ? 'x' : ''}${sqName(b.to)}${b.kingCapture ? '#' : ''}</span>${b.kingCapture ? ' <span class="dim">(capture the king)</span>' : ''}`;
    }
    const plain = (m.san.fig ? m.san.fig.toUpperCase() : '') + m.san.text;
    setCoach(r.cls, title, `<b>${esc(who)}:</b> ${esc(r.text.replace('{SAN}', plain))}`, best, null, reveal !== undefined ? !!reveal : true);
  }

  // ---------------------------------------------------------------------------
  // Move list
  // ---------------------------------------------------------------------------
  function openingName() {
    if (!G.moves.length) return 'Starting Position';
    if (G.variant === 'normal') return N.openingName(G.moves.map((m) => m.sanRaw)) || 'Uncharted Territory';
    const m = G.moves[0];
    if (m.kingCapture) return 'The Speedrun Gambit';
    if (m.friendly) return 'The Self-Sabotage Defense';
    if (!m.illegal) return 'Boring Normal Opening (how dare you)';
    if (m.captured) return m.captured.type === 'q' ? 'Queen Snatch Attack' : 'Smash-and-Grab Variation';
    return {
      p: 'Long-Jump Pawn Opening',
      n: 'Knight Without Borders',
      b: "Bishop's Color Crisis",
      r: 'Crooked Rook Defense',
      q: "Queen's Express",
      k: "King's Walkabout",
    }[m.type] || 'Homebrew Gambit';
  }

  function moveHtml(m, i) {
    const showTag = settings.coach && !(G.coachTyping && i === G.moves.length - 1);
    let tag = '', label = '';
    const r = showTag ? rev(i) : null;
    if (r) {
      const c = E.CLASSES[r.cls];
      label = ' · ' + c.label;
      if (r.cls !== 'ok') tag = `<span class="tag" style="background:${clsColor(r.cls)}${i === tagPopIdx ? ';animation:badgeIn 500ms var(--ease-spring) both' : ''}" title="${c.label}">${c.symbol}</span>`;
    }
    const cls = (i === G.view - 1 ? ' cur' : '') + (i === newMoveIdx ? ' new' : '');
    return `<span class="mv${cls}" data-i="${i}" title="${COLOR_NAME[m.color]} ${NAMES[m.type]} ${sqName(m.from)} → ${sqName(m.to)}${label}">${sanHtml(m.color, m.san)}${tag}</span>`;
  }

  function renderMoves() {
    const el = $('#moves');
    $('#opening').innerHTML = `Opening: <b>${openingName()}</b>`;
    if (!G.moves.length) {
      el.innerHTML = `<div class="moves-empty">${G.status === 'idle' ? 'Choose your opponent and press <b>Play</b>.' : (G.variant === 'normal' ? 'No moves yet.<br/>Classic rules. Stockfish is watching. 🐟' : 'No moves yet.<br/>Any piece, any square, as long as the path is clear. 😈')}</div>`;
    } else {
      let html = '';
      for (let i = 0; i < G.moves.length; i += 2) {
        html += `<div class="move-row"><span class="move-num">${i / 2 + 1}.</span>${moveHtml(G.moves[i], i)}${G.moves[i + 1] ? moveHtml(G.moves[i + 1], i + 1) : '<span></span>'}</div>`;
      }
      if (G.over) {
        const score = G.over.winner === 'w' ? '1-0' : G.over.winner === 'b' ? '0-1' : '½-½';
        const who = G.over.winner ? `${COLOR_NAME[G.over.winner]} won` : 'Draw';
        html += `<div class="result-row">${score}<small>${who} ${G.over.reason}</small></div>`;
      }
      el.innerHTML = html;
      if (isLive()) el.scrollTop = el.scrollHeight;
      else { const c = $('.mv.cur', el); if (c) c.scrollIntoView({ block: 'nearest' }); }
    }
    newMoveIdx = -1;
    tagPopIdx = -1;
    const total = G.moves.length;
    const illegal = G.moves.filter((m) => m.illegal).length;
    const caps = G.moves.filter((m) => m.captured && !m.friendly).length;
    const kills = G.moves.filter((m) => m.friendly).length;
    if (G.variant === 'normal') {
      const checks = G.moves.filter((m) => m.check).length;
      const castles = G.moves.filter((m) => m.castle).length;
      $('#stats').innerHTML = `<div><b>${total}</b>moves</div><div><b>${caps}</b>captures</div><div><b>${checks}</b>checks</div><div><b>${castles}</b>castles</div>`;
    } else {
      $('#stats').innerHTML = `<div><b>${total}</b>moves</div><div><b>${illegal}</b>illegal</div><div><b>${caps}</b>captures</div><div><b>${kills}</b>own kills</div>`;
    }
  }

  function renderControls() {
    const playing = G.status === 'playing';
    $('#resignBtn').disabled = !playing;
    $('#drawBtn').disabled = !playing;
    $('#undoBtn').disabled = G.status === 'idle' || !G.moves.length || G.mode === 'online' || G.streak;
    $('#firstBtn').disabled = $('#prevBtn').disabled = G.view === 0;
    $('#nextBtn').disabled = $('#lastBtn').disabled = isLive();
  }

  function setView(v) {
    v = Math.max(0, Math.min(G.positions.length - 1, v));
    if (v === G.view) return;
    G.view = v;
    G.coachTyping = false;
    selected = null;
    renderAll(true);
    if (isLive()) return;
    sound(G.moves[v - 1] && G.moves[v - 1].captured ? 'capture' : 'move');
  }

  // ---------------------------------------------------------------------------
  // Promotion
  // ---------------------------------------------------------------------------
  function showPromo(from, to, color) {
    promoPending = { from, to };
    selected = null;
    updateSquares();
    const { col, row } = displayPos(to);
    const up = row !== 0;
    const types = ['q', 'n', 'r', 'b'];
    promoEl.innerHTML = `<div class="promo-col ${up ? 'up' : ''}" style="left:${col * 12.5}%;${up ? 'bottom:0' : 'top:0'}">${types
      .map((t) => `<button data-t="${t}" class="rip">${pc(color, t)}</button>`)
      .join('')}<button class="promo-x rip" data-t="x">${icon('close')}</button></div>`;
    promoEl.hidden = false;
  }

  function cancelPromo() {
    if (!promoPending) return;
    promoPending = null;
    promoEl.hidden = true;
    selected = null;
    renderPieces(true);
    updateSquares();
  }

  promoEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const btn = e.target.closest('button');
    if (!btn) { cancelPromo(); return; }
    const t = btn.dataset.t;
    if (t === 'x') { cancelPromo(); return; }
    const { from, to } = promoPending;
    promoPending = null;
    promoEl.hidden = true;
    makeMove(from, to, t);
  });

  // ---------------------------------------------------------------------------
  // Input: moving pieces
  // ---------------------------------------------------------------------------
  function settle(el, to) {
    const tf = sqTransform(to);
    el.getAnimations().forEach((a) => a.cancel());
    el.style.transform = tf;
    el._tf = tf;
    el._pos = displayPos(to);
    el.classList.remove('dragging');
  }

  function tryMove(from, to, dragEl) {
    const p = G.board[from];
    const far = p.color === 'w' ? 7 : 0;
    const target = G.board[to];
    if (p.type === 'p' && (to >> 3) === far && !(target && target.type === 'k')) {
      const el = dragEl || pieceEls.get(p.id);
      if (el) {
        if (dragEl) settle(el, to);
        else {
          const tf = sqTransform(to);
          if (motionOn() && el._pos) animateTo(el, el._tf, tf, el._pos, displayPos(to));
          el.style.transform = tf; el._tf = tf; el._pos = displayPos(to);
        }
      }
      showPromo(from, to, p.color);
      return;
    }
    if (dragEl) settle(dragEl, to);
    makeMove(from, to, p.type === 'p' && (to >> 3) === far ? 'q' : null);
  }

  function positionDrag(e) {
    if (document.documentElement.classList.contains('b3d')) {
      // In 3D the dragged piece hops from square to square under your finger, lifted up.
      const sq = squareFromPoint(e.clientX, e.clientY);
      const t = sqTransform(sq >= 0 ? sq : drag.from);
      drag.el.style.transform = t + ' translateZ(18px)';
      return;
    }
    const r = boardEl.getBoundingClientRect();
    const s = r.width / 8;
    drag.el.style.transform = `translate(${e.clientX - r.left - s / 2}px, ${e.clientY - r.top - s / 2}px)`;
  }

  let hintTimer;
  function flashStartHint() {
    const h = $('#startHint');
    h.classList.remove('flash');
    void h.offsetWidth;
    h.classList.add('flash');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => h.classList.remove('flash'), 700);
    showTab('new');
  }

  boardEl.addEventListener('contextmenu', (e) => e.preventDefault());

  boardEl.addEventListener('pointerdown', (e) => {
    if (promoPending || !$('#modal').hidden) return;
    const sq = squareFromPoint(e.clientX, e.clientY);
    if (sq < 0) return;
    if (e.button === 2) { rightStart = sq; return; }
    if (e.button !== 0) return;
    e.preventDefault();
    // A second finger while a piece is being dragged: finish the first drag cleanly instead of
    // leaving that piece stuck mid-air (this was the "pieces disappear" bug).
    if (drag) { if (e.isPrimary === false) return; endDrag(null, true); }

    const hadAnnotations = marks.size || arrows.length;
    marks.clear();
    arrows = [];
    if (hadAnnotations) renderArrows();

    if (G.status === 'idle') { flashStartHint(); return; }
    if (!isLive()) { setView(G.positions.length - 1); return; }
    if (G.status !== 'playing') { updateSquares(); return; }
    if (powerPick) { powerTap(sq); return; }
    if (spawnPick) {
      if (canSpawn(spawnPick, sq, G.turn) && (G.mode !== 'bot' || G.turn === G.human)) { makeSpawn(spawnPick, sq); return; }
      if (G.board[sq]) { refuse(sq, sq, pieceEls.get(G.board[sq].id)); snackbar('Spawn on an empty square.'); } else if (spawnPick === 'p') snackbar('Pawns cannot spawn on the first or last rank.');
      return;
    }

    // A piece is selected: tapping a reachable square moves there
    // (including your own pieces when friendly fire is on).
    if (selected !== null && sq !== selected && canMove(selected, sq)) {
      tryMove(selected, sq, null);
      updateSquares();
      return;
    }

    const p = G.board[sq];
    if (p && canSelect(sq)) {
      const wasSelected = selected === sq;
      selected = sq;
      const el = pieceEls.get(p.id);
      el.getAnimations().forEach((a) => a.cancel());
      drag = { from: sq, el, wasSelected, moved: false, x: e.clientX, y: e.clientY };
      el.classList.add('dragging');
      el.classList.remove('sel');
      positionDrag(e);
      hoverSq = sq;
      updateSquares();
    } else {
      if (selected !== null && sq !== selected) refuse(selected, sq, pieceEls.get(G.board[selected].id));
      selected = null;
      updateSquares();
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    positionDrag(e);
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
    const sq = squareFromPoint(e.clientX, e.clientY);
    if (sq !== hoverSq) {
      if (hoverSq !== null && hoverSq >= 0) squareEls[hoverSq].classList.remove('hover');
      hoverSq = sq;
      if (sq >= 0 && drag.moved) squareEls[sq].classList.add('hover');
    }
  });

  function endDrag(e, cancelled) {
    const d = drag;
    drag = null;
    if (hoverSq !== null && hoverSq >= 0) squareEls[hoverSq].classList.remove('hover');
    hoverSq = null;
    const to = cancelled || !e ? -1 : squareFromPoint(e.clientX, e.clientY);
    if (to >= 0 && to !== d.from && canMove(d.from, to)) {
      tryMove(d.from, to, d.el);
    } else {
      // Glide back home.
      const home = sqTransform(d.from);
      const cur = d.el.style.transform;
      d.el.classList.remove('dragging');
      d.el.style.transform = home;
      d.el._tf = home;
      if (motionOn() && d.moved) d.el.animate([{ transform: cur }, { transform: home }], { duration: 260, easing: EASE });
      if (to >= 0 && to !== d.from && d.moved) { refuse(d.from, to, d.el); selected = null; }
      if (to === d.from && d.wasSelected && !d.moved) selected = null;
    }
    updateSquares();
  }

  window.addEventListener('pointerup', (e) => {
    if (e.button === 2 && rightStart !== null) {
      const sq = squareFromPoint(e.clientX, e.clientY);
      const from = rightStart;
      rightStart = null;
      if (sq < 0) return;
      if (sq === from) {
        if (marks.has(sq)) marks.delete(sq); else marks.add(sq);
        updateSquares();
      } else {
        const idx = arrows.findIndex(([a, b]) => a === from && b === sq);
        if (idx >= 0) arrows.splice(idx, 1); else arrows.push([from, sq]);
        renderArrows();
      }
      return;
    }
    if (drag && e.button === 0) endDrag(e, false);
  });
  window.addEventListener('pointercancel', (e) => { if (drag) endDrag(e, true); });
  window.addEventListener('blur', () => { if (drag) endDrag(null, true); });

  // ---------------------------------------------------------------------------
  // Clocks
  // ---------------------------------------------------------------------------
  setInterval(() => {
    const now = performance.now();
    if (G && G.status === 'playing' && G.started && G.time > 0 && !G.clashing && !G.powering) {
      G.clocks[G.turn] -= now - lastTick;
      if (G.clocks[G.turn] <= 0) {
        G.clocks[G.turn] = 0;
        if (G.mode === 'online' && G.turn !== G.human) {
          // The opponent's own device decides when their flag falls; claim the win if it goes silent.
          G.flagWait = G.flagWait || now;
          if (now - G.flagWait > 10000) endGame(G.human, 'on time');
        } else {
          cancelPromo();
          if (drag) endDrag(null, true);
          if (G.mode === 'online' && ON) ON.room.send('flag', {});
          endGame(other(G.turn), 'on time');
        }
      }
      renderClocks();
    }
    if (G && G.status === 'playing' && G.mode === 'bot' && G.turn === G.human && !G.slowTaunted && now - G.lastMoveAt > 25000) {
      G.slowTaunted = true;
      trash('slow');
    }
    lastTick = now;
  }, 100);

  // ---------------------------------------------------------------------------
  // Dialogs, snackbar
  // ---------------------------------------------------------------------------
  function openDialog(el) {
    clearTimeout(el._closeT);
    el.classList.remove('closing');
    el.hidden = false;
  }
  function closeDialog(el, instant) {
    if (!el || el.hidden) return;
    if (instant || revealing || !motionOn()) { el.hidden = true; el.classList.remove('closing'); return; }
    el.classList.add('closing');
    clearTimeout(el._closeT);
    el._closeT = setTimeout(() => { el.hidden = true; el.classList.remove('closing'); }, 210);
  }
  $$('.scrim').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s) { closeDialog(s); setTimeout(() => typeof updateNav === 'function' && updateNav(), 230); } }));

  function reviewSummary() {
    const counts = { w: {}, b: {} };
    const score = { w: [], b: [] };
    G.moves.forEach((m, i) => {
      const r = rev(i);
      if (!r) return;
      counts[m.color][r.cls] = (counts[m.color][r.cls] || 0) + 1;
      score[m.color].push(r.accuracy != null ? r.accuracy : E.CLASSES[r.cls].score);
    });
    const accN = (c) => (score[c].length ? score[c].reduce((a, b) => a + b, 0) / score[c].length : -1);
    const aw = accN('w'), ab = accN('b');
    const fmt = (v) => (v < 0 ? '–' : v.toFixed(1));
    let html = `<div class="rt-row rt-head" style="--i:0"><span></span><span>${esc(playerInfo('w').name)}</span><span>${esc(playerInfo('b').name)}</span></div>`;
    html += `<div class="rt-row rt-acc" style="--i:1"><span>Accuracy</span><span><span class="acc${aw >= ab && aw >= 0 ? ' best' : ''}">${fmt(aw)}</span></span><span><span class="acc${ab > aw ? ' best' : ''}">${fmt(ab)}</span></span></div>`;
    E.ORDER.forEach((k, i) => {
      const c = E.CLASSES[k], col = clsColor(k);
      html += `<div class="rt-row" style="--i:${i + 2}"><span><i class="cls-icon" style="background:${col}">${c.symbol}</i>${c.label}</span><span style="color:${col}">${counts.w[k] || 0}</span><span style="color:${col}">${counts.b[k] || 0}</span></div>`;
    });
    return html;
  }

  function showModal() {
    if (!G.over) return;
    const { winner, reason } = G.over;
    let title, ic = 'trophy', kind = '', quote = '';
    if (!winner) { title = 'Draw'; ic = 'handshake'; kind = 'draw'; }
    else if (G.mode === 'bot') {
      const youWon = winner === G.human;
      title = youWon ? 'You won!' : `${G.bot.name} won`;
      ic = youWon ? 'trophy' : 'skull';
      kind = youWon ? '' : 'lose';
      quote = G.endQuote || (youWon ? G.bot.lose : G.bot.win);
    } else if (G.mode === 'online') {
      const youWon = winner === G.human;
      title = youWon ? 'You won!' : `${ON ? ON.oppName : 'Your friend'} won`;
      ic = youWon ? 'trophy' : 'skull';
      kind = youWon ? '' : 'lose';
    } else title = `${COLOR_NAME[winner]} won!`;
    $('#modalTitle').textContent = title;
    $('#modalSub').textContent = reason;
    const iconEl = $('#modalIcon');
    iconEl.className = 'result-icon ' + kind;
    iconEl.innerHTML = icon(ic);
    const wi = playerInfo('w'), bi = playerInfo('b');
    setAvatar($('#modalAvW'), wi);
    setAvatar($('#modalAvB'), bi);
    $('#modalNameW').textContent = wi.name;
    $('#modalNameB').textContent = bi.name;
    $('#modalAvW').parentNode.classList.toggle('winner', winner === 'w');
    $('#modalAvB').parentNode.classList.toggle('winner', winner === 'b');
    $('#modalQuote').hidden = !quote;
    $('#modalQuote').innerHTML = quote ? `<img src="${G.bot.img}" alt=""><span>“${esc(quote)}”</span>` : '';
    $('#reviewTable').hidden = !settings.coach || !G.moves.length;
    $('#reviewTable').innerHTML = settings.coach && G.moves.length ? reviewSummary() : '';
    // Streak / online extras
    const sb = $('#modalStreak');
    sb.hidden = !G.streak;
    if (G.streak) {
      const st = streakOf(G.variant);
      sb.className = 'modal-streak ' + (G.streakResult || '');
      sb.innerHTML = G.streakResult === 'win'
        ? `${icon('streak')}<span><b>Streak: ${st.cur}</b>${st.cur >= st.best ? ' · New best!' : ' · Best ' + st.best}</span>`
        : G.streakResult === 'draw' ? `${icon('streak')}<span><b>Draw. The streak survives</b> (${st.cur}). Try this bot again.</span>`
        : `${icon('streak')}<span><b>Streak over at ${G.streakN - 1}</b> · Best ${st.best}</span>`;
    }
    $('#rematchLabel').textContent = G.streak ? (G.streakResult === 'win' ? 'Next opponent' : G.streakResult === 'draw' ? 'Try again' : 'New streak') : G.mode === 'online' ? (ON && ON.peerWants ? 'Accept rematch' : 'Rematch') : 'Rematch';
    $('#rematchBtn').disabled = G.mode === 'online' && (!ON || ON.left);
    openDialog($('#modal'));
  }

  let snackTimer;
  function snackbar(msg) {
    const el = $('#snackbar');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(snackTimer);
    snackTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  // ---------------------------------------------------------------------------
  // Sound (synthesized, no assets)
  // ---------------------------------------------------------------------------
  let actx = null;
  const packCache = {};
  function packSound(type) {
    const over = G && G.over;
    const endFile = !over || !over.winner ? 'Draw' : (G.mode === 'local' || over.winner === G.human) ? 'Victory' : 'Defeat';
    const map = { move: 'Move', capture: 'Capture', check: 'Check', castle: 'Move', start: 'GenericNotify', end: endFile, solve: 'Victory', boom: 'Explosion', low: 'LowTime', streak: 'Berserk' };
    const f = map[type];
    if (!f) return false;
    const src = `sounds/${settings.pack}/${f}.mp3`;
    try {
      const a = packCache[src] || (packCache[src] = new Audio(src));
      const b = a.cloneNode();
      b.volume = 0.85;
      const pr = b.play();
      if (pr && pr.catch) pr.catch(() => {});
    } catch (_) { return false; }
    return true;
  }
  function sound(type) {
    if (!settings.sound) return;
    if (settings.pack && settings.pack !== 'synth' && packSound(type)) return;
    if (type === 'solve' || type === 'streak') type = 'start';
    if (type === 'boom') type = 'capture';
    if (type === 'low') return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
    } catch (_) { return; }
    const t = actx.currentTime;
    if (type === 'talk') { // two quick "blip-blip" chat tones
      [[660, 0], [990, 0.07]].forEach(([freq, d]) => {
        const o = actx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t + d);
        const g = actx.createGain();
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.16, t + d + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.09);
        o.connect(g).connect(actx.destination);
        o.start(t + d);
        o.stop(t + d + 0.1);
      });
      return;
    }
    if (type === 'nope') {
      const o = actx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(180, t);
      o.frequency.exponentialRampToValueAtTime(110, t + 0.12);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(actx.destination);
      o.start(t);
      o.stop(t + 0.18);
      return;
    }
    if (type === 'check') {
      [880, 1174.66].forEach((freq, i) => {
        const o = actx.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq;
        const g = actx.createGain();
        const st = t + i * 0.07;
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.22, st + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
        o.connect(g).connect(actx.destination);
        o.start(st);
        o.stop(st + 0.25);
      });
      type = 'move';
    }
    if (type === 'castle') { setTimeout(() => sound('move'), 110); type = 'move'; }
    if (type === 'whoosh') {
      const len = 0.35;
      const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * len), actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) { const x = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * x) * 0.5; }
      const src = actx.createBufferSource();
      src.buffer = buf;
      const f = actx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(400, t);
      f.frequency.exponentialRampToValueAtTime(2400, t + len);
      f.Q.value = 2;
      const g = actx.createGain();
      g.gain.value = 0.6;
      src.connect(f).connect(g).connect(actx.destination);
      src.start(t);
      return;
    }
    if (type === 'move' || type === 'capture') {
      const cap = type === 'capture';
      const len = cap ? 0.12 : 0.06;
      const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * len), actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, cap ? 3 : 6);
      const src = actx.createBufferSource();
      src.buffer = buf;
      const f = actx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = cap ? 1900 : 1000;
      f.Q.value = 1.1;
      const g = actx.createGain();
      g.gain.value = cap ? 1.5 : 1.1;
      src.connect(f).connect(g).connect(actx.destination);
      src.start(t);
      const o = actx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(cap ? 300 : 210, t);
      o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
      const og = actx.createGain();
      og.gain.setValueAtTime(0.55, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      o.connect(og).connect(actx.destination);
      o.start(t);
      o.stop(t + 0.13);
    } else {
      const notes = type === 'start' ? [523.25, 783.99] : [783.99, 659.25, 523.25];
      notes.forEach((freq, i) => {
        const o = actx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = freq;
        const g = actx.createGain();
        const st = t + i * 0.12;
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.25, st + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.35);
        o.connect(g).connect(actx.destination);
        o.start(st);
        o.stop(st + 0.4);
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Hooks after every move: online sync + trash talk
  // ---------------------------------------------------------------------------
  function afterPush(m) {
    const i = G.moves.length - 1;
    try { worldTick(m); } catch (e) { console.error(e); }
    if (m.world || m.chomp) { const game = G, ev = (m.world || []).slice(); if (m.chomp && !ev.some((e) => e.k === 'chomp')) ev.push({ k: 'chomp', sq: m.to }); setTimeout(() => { if (G === game && G.moves[i] === m) playWorld(ev); }, 260); }
    if (m.friendly && (G.mode === 'local' || m.color === G.human)) setTimeout(() => unlock('traitor'), 900);
    G.lastMoveAt = performance.now();
    G.slowTaunted = false;
    G.flagWait = 0;
    if (G.mode === 'online' && ON && m.color === G.human && !applyingRemote) {
      ON.room.send('move', { n: i, from: m.from, to: m.to, promo: m.promo || null, clock: Math.round(G.clocks[m.color]) });
    }
    if (G.mode !== 'bot' || !settings.trash) return;
    if (m.color === G.botColor) {
      if (m.captured && m.captured.color === G.human && m.captured.type === 'q') trash('botTakesQueen', true);
      else if (m.check && Math.random() < 0.6) trash('botCheck');
      else if (m.captured && m.captured.color === G.human && Math.random() < 0.45) trash('botCaptures');
    } else {
      if (m.friendly) trash('friendlyFire', true);
      else if (m.captured && Math.random() < 0.3) trash('youCapture');
      // Illegal Chess grades moves synchronously: react once the move has animated.
      if (G.variant !== 'normal') { const game = G; setTimeout(() => { if (G === game && G.moves[i] === m) reactToReview(i); }, 450); }
    }
  }

  function reactToReview(i) {
    if (!G || G.mode !== 'bot' || !settings.trash || G.status === 'idle') return;
    const m = G.moves[i];
    if (!m || m._reacted) return;
    const r = rev(i);
    if (!r) return;
    m._reacted = true;
    if (m.color === G.human) {
      if (r.cls === 'brilliant') unlock('brilliant');
      if (m.friendly) return; // already roasted for friendly fire
      if (r.cls === 'blunder' && Math.random() < 0.9) trash('youBlunder', true);
      else if (r.cls === 'miss' && Math.random() < 0.55) trash('youMiss');
      else if ((r.cls === 'brilliant' || r.cls === 'great') && Math.random() < 0.7) trash('youGreat', true);
    } else if (G.variant === 'normal' && i === G.moves.length - 1) {
      const ev = G.evals.get(m.fenAfter);
      if (ev && !(ev instanceof Promise)) {
        const w = N.winFor(ev, G.botColor);
        if (w > 88 && Math.random() < 0.3) trash('winning');
        else if (w < 12 && Math.random() < 0.35) trash('losing');
      }
    } else if (i === G.moves.length - 1) {
      const adv = material(G.board, G.botColor) - material(G.board, G.human);
      if (adv >= 9 && Math.random() < 0.25) trash('winning');
      else if (adv <= -9 && Math.random() < 0.3) trash('losing');
    }
  }

  function onGameOver(winner) {
    G.endQuote = null;
    try { saveHistory(winner); } catch (e) { console.error(e); }
    try { trackGameOver(winner); } catch (e) { console.error(e); }
    haptic('heavy');
    if (G.streak) {
      const st = streakOf(G.variant);
      if (winner === G.human) { st.cur += 1; st.best = Math.max(st.best, st.cur); G.streakResult = 'win'; }
      else if (!winner) G.streakResult = 'draw';
      else { G.streakResult = 'lose'; st.cur = 0; }
      saveStreaks();
    }
    if (G.mode === 'bot' && settings.trash) {
      const ev = !winner ? 'draw' : winner === G.human ? 'botLoses' : 'botWins';
      G.endQuote = Trash.line(G.bot.id, ev, settings.trashLevel);
      setTimeout(() => showTalk(G.endQuote, G.botColor, false, G.bot.id), 350);
    }
  }

  // --- Speech bubbles ---
  function trash(ev, force) {
    if (!settings.trash || !G || G.mode !== 'bot' || G.status !== 'playing') return;
    const now = Date.now();
    const lvl = settings.trashLevel;
    const gap = lvl === 'strong' ? 4000 : lvl === 'normal' ? 11000 : 7000;
    if (!force && now - trashAt < gap) return;
    if (force && now - trashAt < 600) return;
    if (!force && lvl === 'normal' && Math.random() < 0.4) return;
    const text = Trash.line(G.bot.id, ev, lvl);
    if (!text) return;
    trashAt = now;
    showTalk(text, G.botColor, false, G.bot.id);
  }
  function barFor(color) { return $('#barBottom').dataset.color === color ? $('#barBottom') : $('#barTop'); }
  function showTalk(text, color, mine, voice) {
    const bar = barFor(color);
    if (settings.voice && voice) Trash.say(text, voice);
    const el = $('[data-talk]', bar);
    el.textContent = text;
    el.classList.toggle('mine', !!mine);
    el.hidden = false;
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    sound('talk');
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, 260); }, Math.min(6000, 2600 + text.length * 45));
  }
  function hideTalk() { try { Trash.hush(); } catch (_) { /* ignore */ } $$('[data-talk]').forEach((el) => { clearTimeout(el._t); el.hidden = true; el.classList.remove('out'); }); }

  // --- Prompt (draw offers, rematches) ---
  let promptCb = null;
  function showPrompt(text, yes, no, onYes, onNo) {
    $('#promptText').textContent = text;
    $('#promptYes').textContent = yes;
    $('#promptNo').textContent = no;
    promptCb = { onYes, onNo };
    const el = $('#prompt');
    el.hidden = false;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    sound('talk');
  }
  function hidePrompt() { const el = $('#prompt'); if (el) { el.hidden = true; el.classList.remove('show'); } promptCb = null; }
  $('#promptYes').addEventListener('click', () => { const cb = promptCb; hidePrompt(); if (cb && cb.onYes) cb.onYes(); });
  $('#promptNo').addEventListener('click', () => { const cb = promptCb; hidePrompt(); if (cb && cb.onNo) cb.onNo(); });

  // ---------------------------------------------------------------------------
  // Streak mode
  // ---------------------------------------------------------------------------
  function renderStreakCard() {
    const v = settings.variant, st = streakOf(v);
    const nx = streakOpponent(v, st.cur);
    $('#streakCur').textContent = st.cur;
    $('#streakBest').textContent = st.best;
    $('#streakTitle').textContent = st.cur ? `${st.cur} win${st.cur === 1 ? '' : 's'} in a row` : 'Win streak';
    $('#streakNextImg').src = nx.bot.img;
    $('#streakNextImg').style.background = nx.bot.accent;
    $('#streakNextName').textContent = nx.bot.name;
    const L = levelInfo(v === 'normal', nx.level);
    $('#streakNextLvl').textContent = `Level ${nx.level} · ${L.label} · ${L.elo}`;
    let lad = '';
    for (let k = 0; k < 10; k++) lad += `<i class="${k < st.cur ? 'done' : k === st.cur ? 'next' : ''}${k < st.best && k >= st.cur ? ' best' : ''}" title="Game ${k + 1}"></i>`;
    $('#streakLadder').innerHTML = lad;
    $('#streakReset').hidden = !st.cur && !st.best;
  }
  $('#streakReset').addEventListener('click', () => {
    const st = streakOf(settings.variant);
    if (st.cur) st.cur = 0; else st.best = 0;
    saveStreaks();
    syncSettingsUI();
    if (G.status === 'idle') createGame('idle');
  });

  // ---------------------------------------------------------------------------
  // Online multiplayer
  // ---------------------------------------------------------------------------
  if (!settings.name) { settings.name = 'Player ' + Math.floor(1000 + Math.random() * 9000); saveSettings(); }
  const onlineName = () => (settings.name || '').trim().slice(0, 16) || 'Player';
  const initialAv = (name) => `<span class="initial">${esc((name || '?').trim().charAt(0).toUpperCase() || '?')}</span>`;

  function bindRoom(room) {
    ON = { room, role: room.role, oppName: '', peerOnline: true, wantRematch: false, peerWants: false, drawOffered: false, peerDraw: false, left: false, error: '' };
    room.pingInfo = () => (G && G.mode === 'online' ? G.moves.length : 0);
    room.on('links', (n) => { console.log('IC-NET links ' + n + ' room ' + room.code); renderNet(); });
    room.on('status', (st) => { if (ON && ON.room === room) { ON.status = st; renderNet(); } });
    room.on('error', (msg) => { if (!ON || ON.room !== room) return; if (ON.quick) { ON = null; renderNet(); return; } room.leave(); ON = null; netError(msg); syncSettingsUI(); });
    room.on('start', (info) => { if (ON && ON.room === room) startOnline(info); });
    room.on('peer', (online) => {
      if (!ON || ON.room !== room) return;
      ON.peerOnline = online;
      if (G.mode === 'online') { renderBars(); if (G.status === 'playing') snackbar(online ? `${ON.oppName} is back.` : `${ON.oppName} lost connection. Waiting…`); }
    });
    room.on('msg', (t, m) => { if (ON && ON.room === room) onNetMsg(t, m); });
    renderNet();
  }

  function netHost() {
    netLeave();
    netError('');
    const color = settings.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.color;
    bindRoom(Net.host({ variant: settings.variant, time: Number(settings.time), hostColor: color, rules: { friendly: !!settings.friendly, knightJump: !!settings.knights } }, { name: onlineName() }));
    syncSettingsUI();
    // One step less: the code is copied right away, ready to paste to your friend.
    const code = ON && ON.room.code;
    if (code) copyText(code).then(() => snackbar(`Room code ${code} copied. Send it to your friend!`)).catch(() => {});
    haptic('confirm');
  }
  function netJoin() {
    const code = Net.cleanCode($('#joinCode').value);
    if (code.length !== 6) { netError('Room codes have 6 letters and numbers.'); $('#joinCode').focus(); return; }
    netLeave();
    netError('');
    bindRoom(Net.join(code, { name: onlineName() }));
    syncSettingsUI();
  }
  function netLeave() {
    if (QM) { QM.cancel(); QM = null; }
    if (ON) { ON.room.leave(); ON = null; }
    renderChat();
    if ($('#onlineOptions')) { renderNet(); }
  }
  function netError(msg) { const el = $('#netError'); el.textContent = msg; el.hidden = !msg; }

  function renderNet() {
    const card = $('#roomCard');
    $('#olStart').hidden = !!ON || !!QM;
    card.hidden = !ON && !QM;
    card.classList.toggle('searching', !!QM && (!ON || !ON.room.started));
    if (!ON && QM) {
      $('#roomLabel').textContent = 'Quick match';
      $('#roomCode').innerHTML = '<span class="qm-radar"><i></i><i></i><i></i></span>';
      $('#roomActions').hidden = true;
      if (QM.links) netSince = 0; else if (!netSince) netSince = Date.now();
    $('#roomStatusText').textContent = QM.links ? 'Searching for a player' : netSince && Date.now() - netSince > 12000 ? 'Still connecting. Try switching Wi-Fi / mobile data' : 'Connecting to game servers';
      $('#roomStatus').classList.remove('live');
      $('#roomLinks').innerHTML = `${icon('tower')}<span>${QM.links ? 'Online · ' + (settings.variant === 'normal' ? 'Normal chess' : 'Illegal chess') + ' pool' : 'Connecting…'}</span>`;
      $('#roomLinks').classList.toggle('bad', !QM.links);
      $('#leaveLabel').textContent = 'Cancel';
      return;
    }
    if (!ON) return;
    const r = ON.room, links = r.linkCount(), total = r.links.length;
    const inGame = G && G.mode === 'online' && r.started;
    $('#roomCode').textContent = r.code;
    $('#roomLabel').textContent = ON.quick ? 'Quick match' : r.role === 'host' ? 'Your room code' : 'Joining room';
    $('#roomActions').hidden = r.role !== 'host' || r.started;
    let text;
    if (!links) text = 'Connecting to game servers';
    else if (inGame) text = `Playing ${ON.oppName}`;
    else if (ON.quick) text = 'Player found! Connecting';
    else if (r.role === 'host') text = 'Waiting for your friend to join';
    else text = ON.status === 'found' ? 'Room found. Joining' : 'Looking for the room';
    $('#roomStatusText').textContent = text;
    $('#roomStatus').classList.toggle('live', !!inGame);
    if (links) netSince = 0; else if (!netSince) netSince = Date.now();
    const slow = !links && netSince && Date.now() - netSince > 12000;
    $('#roomLinks').innerHTML = `${icon('tower')}<span>${links ? `Connected to ${links} of ${total} relay servers` : slow ? `Can't reach any relay yet. Check that ${navigator.onLine === false ? 'you are online' : 'your network allows secure connections'}, or switch between Wi-Fi and mobile data. Still trying…` : 'Connecting…'}</span>`;
    $('#roomLinks').classList.toggle('bad', !links);
    $('#leaveLabel').textContent = inGame ? 'Leave game' : 'Cancel';
  }

  function startOnline(info) {
    ON.oppName = info.oppName || 'Friend';
    ON.wantRematch = ON.peerWants = ON.drawOffered = ON.peerDraw = false;
    ON.peerOnline = true;
    if (info.variant === 'normal' || info.variant === 'illegal') settings.variant = info.variant;
    saveSettings();
    syncSettingsUI();
    if (homeOpen()) hideHome();
    closeDialog($('#modal'), true);
    startGame({ mode: 'online', human: info.color, time: info.time, rules: info.rules });
    renderNet();
    snackbar(info.game > 1 ? `Rematch! You are ${info.color === 'w' ? 'White' : 'Black'} now.` : `${ON.oppName} joined. You are ${info.color === 'w' ? 'White' : 'Black'}.`);
    sound('start');
  }

  let lastSyncAsk = 0;
  function askSync() { if (Date.now() - lastSyncAsk > 4000 && ON) { lastSyncAsk = Date.now(); ON.room.send('sync?', {}); } }

  function applyRemote(from, to, promo) {
    if (from >= 64) { if (from - 64 >= SPAWN_TYPES.length || !canSpawn(SPAWN_TYPES[from - 64], to, other(G.human))) return false; const n0 = G.moves.length; applyingRemote = true; try { makeSpawn(SPAWN_TYPES[from - 64], to); } finally { applyingRemote = false; } return G.moves.length === n0 + 1; }
    const pc0 = G.board[from];
    if (!pc0 || pc0.color !== other(G.human) || G.turn !== pc0.color) return false;
    if (G.variant !== 'normal' && !E.canReach(G.board, from, to, G.rulesO || rules())) return false;
    if (G.variant === 'normal' && !(G.legal.get(from) && G.legal.get(from).has(to))) return false;
    if (!isLive()) G.view = G.positions.length - 1;
    if (drag) endDrag(null, true);
    cancelPromo();
    selected = null;
    const n = G.moves.length;
    applyingRemote = true;
    try { makeMove(from, to, promo || null); } finally { applyingRemote = false; }
    return G.moves.length === n + 1;
  }

  function onNetMsg(t, m) {
    const opp = G ? other(G.human) : 'b';
    const live = G && G.mode === 'online';
    switch (t) {
      case 'move':
        if (!live) return;
        if (m.n < G.moves.length) return;
        if (m.n > G.moves.length || G.status !== 'playing' || G.turn !== opp) { askSync(); return; }
        if (!applyRemote(m.from, m.to, m.promo)) { askSync(); return; }
        if (typeof m.clock === 'number' && G.time) { G.clocks[opp] = m.clock; renderClocks(); }
        ON.peerDraw = false;
        return;
      case 'ping':
        if (live && m.n > G.moves.length) askSync();
        return;
      case 'sync?':
        if (live) ON.room.send('sync', { moves: G.moves.map((x) => [x.from, x.to, x.promo || null]), clocks: G.clocks, over: G.over });
        return;
      case 'sync':
        if (!live || !Array.isArray(m.moves)) return;
        for (let k = G.moves.length; k < m.moves.length && G.status === 'playing'; k++) {
          const [f, to, pr] = m.moves[k];
          if (!applyRemote(f, to, pr)) break;
        }
        if (m.clocks && G.time) { G.clocks[opp] = m.clocks[opp]; renderClocks(); }
        if (m.over && G.status === 'playing') endGame(m.over.winner, m.over.reason);
        return;
      case 'resign':
        if (live && G.status === 'playing') { snackbar(`${ON.oppName} resigned.`); endGame(G.human, 'by resignation'); }
        return;
      case 'flag':
        if (live && G.status === 'playing') { G.clocks[opp] = 0; endGame(G.human, 'on time'); }
        return;
      case 'draw':
        if (!live || G.status !== 'playing') return;
        if (ON.drawOffered) { ON.room.send('draw-yes', {}); endGame(null, 'by agreement'); return; }
        ON.peerDraw = true;
        showPrompt(`${ON.oppName} offers a draw.`, 'Accept', 'Decline',
          () => { if (G.status === 'playing') { ON.room.send('draw-yes', {}); endGame(null, 'by agreement'); } },
          () => { ON.peerDraw = false; ON.room.send('draw-no', {}); });
        return;
      case 'draw-yes':
        if (live && G.status === 'playing' && ON.drawOffered) endGame(null, 'by agreement');
        return;
      case 'draw-no':
        ON.drawOffered = false;
        snackbar(`${ON.oppName} declined the draw.`);
        return;
      case 'chat':
        if (typeof m.text === 'string' && G) { showTalk(m.text.slice(0, 80), opp, false, 'opp'); haptic('tick'); }
        return;
      case 'rematch':
        ON.peerWants = true;
        if (ON.wantRematch) { if (ON.role === 'host') ON.room.rematch(); return; }
        if (!$('#modal').hidden) $('#rematchLabel').textContent = 'Accept rematch';
        showPrompt(`${ON.oppName} wants a rematch!`, 'Play again', 'No thanks', () => requestRematch(), () => {});
        return;
      case 'bye':
        ON.left = true;
        snackbar(`${ON.oppName} left the game.`);
        if (live && G.status === 'playing') endGame(G.human, 'by abandonment');
        else if (!$('#modal').hidden) $('#rematchBtn').disabled = true;
        return;
    }
  }

  function requestRematch() {
    if (!ON || ON.left) return;
    ON.wantRematch = true;
    ON.room.send('rematch', {});
    if (ON.role === 'host' && ON.peerWants) { ON.room.rematch(); return; }
    $('#rematchLabel').textContent = 'Waiting…';
    snackbar(`Rematch request sent to ${ON.oppName}.`);
  }

  // Quick chat (online): friendly lines, plus taunts when trash talk is on.
  function renderChat() {
    const el = $('#quickChat');
    const on = G && G.mode === 'online' && !!ON;
    el.hidden = !on;
    if (!on) return;
    const pool = settings.trash ? [...Trash.TAUNTS].sort(() => Math.random() - 0.5).slice(0, 4) : [];
    const lines = [...Trash.NICE.slice(0, settings.trash ? 3 : 6), ...pool];
    el.innerHTML = `<span class="qc-ico">${icon('chat')}</span>` + lines.map((l) => `<button class="chip qc rip${pool.includes(l) ? ' taunt' : ''}">${esc(l)}</button>`).join('');
  }
  $('#quickChat').addEventListener('click', (e) => {
    const b = e.target.closest('.qc');
    if (!b || !ON) return;
    const now = Date.now();
    if (now - chatAt < 1200) return;
    chatAt = now;
    ON.room.send('chat', { text: b.textContent });
    showTalk(b.textContent, G.human, true, 'me');
    if (b.classList.contains('taunt')) renderChat();
  });

  $('#optName').value = settings.name || '';
  $('#optName').addEventListener('input', (e) => { settings.name = e.target.value.slice(0, 16); saveSettings(); });
  $('#hostBtn').addEventListener('click', netHost);
  $('#joinBtn').addEventListener('click', netJoin);
  $('#joinCode').addEventListener('input', (e) => {
    const v = Net.cleanCode(e.target.value);
    if (v !== e.target.value) e.target.value = v;
    if (v.length === 6) { e.target.blur(); netJoin(); } // join as soon as the whole code is typed or pasted
  });
  $('#joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') netJoin(); });
  // Quick match: find a random opponent in the lobby for this variant.
  function netQuick() {
    netLeave();
    netError('');
    const color = Math.random() < 0.5 ? 'w' : 'b';
    QM = Net.quick({ variant: settings.variant, time: Number(settings.time) || 300, hostColor: color, rules: { friendly: !!settings.friendly, knightJump: !!settings.knights } }, { name: onlineName() });
    QM.on('links', () => renderNet());
    QM.on('room', (room) => { if (!QM) return; bindRoom(room); ON.quick = true; room.on('start', () => { QM = null; }); renderNet(); });
    QM.on('retry', () => { if (ON && ON.quick && !ON.room.started) ON = null; renderNet(); });
    syncSettingsUI();
    renderNet();
    haptic('confirm');
  }
  $('#quickBtn').addEventListener('click', netQuick);
  $('#leaveRoom').addEventListener('click', () => {
    if (QM) { QM.cancel(); QM = null; }
    const inGame = G && G.mode === 'online' && G.status === 'playing';
    if (inGame) { ON.room.send('resign', {}); endGame(other(G.human), 'by resignation'); }
    netLeave();
    syncSettingsUI();
  });
  function copyText(text) {
    try { if (window.AndroidBridge && AndroidBridge.copy) { AndroidBridge.copy(text); return Promise.resolve(); } } catch (_) { /* ignore */ }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (_) { /* ignore */ }
    ta.remove();
    return Promise.resolve();
  }
  const inviteText = () => `Play ${settings.variant === 'normal' ? 'chess' : 'Illegal Chess'} with me! Open Illegal Chess → Online → Join, and enter code ${ON.room.code}`;
  $('#copyCode').addEventListener('click', () => { if (ON) copyText(ON.room.code).then(() => snackbar('Code copied.'), () => snackbar('Code: ' + ON.room.code)); });
  $('#shareCode').addEventListener('click', () => {
    if (!ON) return;
    const text = inviteText();
    try { if (window.AndroidBridge && AndroidBridge.share) { AndroidBridge.share(text); return; } } catch (_) { /* ignore */ }
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else copyText(text).then(() => snackbar('Invite copied. Paste it to your friend.'));
  });
  window.addEventListener('beforeunload', () => { if (ON) ON.room.leave(); });

  // ---------------------------------------------------------------------------
  // Haptics (Android) and trophies
  // ---------------------------------------------------------------------------
  function haptic(kind) {
    if (kind !== 'tick' && document.documentElement.dataset.design === 'nothing') glyph(kind);
    if (settings.haptics === false) return;
    try { if (window.AndroidBridge && AndroidBridge.haptic) AndroidBridge.haptic(kind); else if (navigator.vibrate && kind !== 'tick') navigator.vibrate(kind === 'heavy' ? 30 : 12); } catch (_) { /* ignore */ }
  }
  /** Nothing design: the Glyph light strips around the board flash on moves, captures and wins. */
  function glyph(kind) {
    const el = $('.board-wrap'); if (!el) return;
    el.dataset.glyph = kind;
    el.classList.remove('glyph-on'); void el.offsetWidth; el.classList.add('glyph-on');
    clearTimeout(glyph.t); glyph.t = setTimeout(() => el.classList.remove('glyph-on'), kind === 'heavy' ? 1400 : 700);
  }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('button, .list-item, .swatch, summary');
    if (b && !b.disabled) haptic('tick');
  }, { passive: true });

  const STATS_KEY = 'illchess-stats';
  let stats = {};
  try { stats = JSON.parse(localStorage.getItem(STATS_KEY) || '{}') || {}; } catch (_) { stats = {}; }
  stats.t = stats.t || {};
  const saveStats = () => { try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch (_) { /* ignore */ } };
  const TROPHIES = [
    { id: 'first', ic: 'trophy', name: 'First blood', desc: 'Win your first game' },
    { id: 'scholar', ic: 'rules', name: 'Graduate', desc: 'Finish every tutorial lesson' },
    { id: 'puzzle10', ic: 'brain', name: 'Puzzler', desc: 'Solve 10 puzzles' },
    { id: 'puzzle1500', ic: 'star', name: 'Tactician', desc: 'Reach a 1500 puzzle rating' },
    { id: 'five', ic: 'medal', name: 'Bot slayer', desc: 'Win 5 games' },
    { id: 'twenty', ic: 'crown', name: 'Royalty', desc: 'Win 20 games' },
    { id: 'streak3', ic: 'streak', name: 'On fire', desc: 'Reach a 3-win streak' },
    { id: 'streak10', ic: 'streak', name: 'Unstoppable', desc: 'Reach a 10-win streak' },
    { id: 'fish', ic: 'ai', name: 'Fish fryer', desc: 'Beat Stockfish at level 6 or higher' },
    { id: 'traitor', ic: 'skull', name: 'Traitor', desc: 'Capture one of your own pieces' },
    { id: 'peasant', ic: 'chess', name: 'Peasant revolt', desc: 'Capture the king with a pawn' },
    { id: 'speed', ic: 'bolt', name: 'Speedrun', desc: 'Win in 12 moves or fewer' },
    { id: 'brilliant', ic: 'sparkle', name: 'Galaxy brain', desc: 'Play a brilliant move' },
    { id: 'online', ic: 'globe', name: 'Hello world', desc: 'Finish an online game' },
    { id: 'onlinewin', ic: 'groups', name: 'Global threat', desc: 'Win an online game' },
    { id: 'roasted', ic: 'mood', name: 'Thick skin', desc: 'Finish a game on Strong trash talk' },
  ];
  function unlock(id) {
    if (stats.t[id]) return;
    stats.t[id] = Date.now();
    saveStats();
    const t = TROPHIES.find((x) => x.id === id);
    if (!t) return;
    const el = $('#toast');
    el.innerHTML = `<span class="toast-ic">${icon(t.ic)}</span><span><small>Trophy unlocked</small><b>${esc(t.name)}</b></span>`;
    el.hidden = false;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    haptic('heavy');
    sound('check');
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.classList.remove('show'); setTimeout(() => { el.hidden = true; }, 400); }, 3200);
  }
  function trackGameOver(winner) {
    const mine = G.mode === 'local' ? null : G.human;
    stats.played = (stats.played || 0) + 1;
    if (G.mode === 'online') { stats.online = (stats.online || 0) + 1; unlock('online'); }
    if (mine && winner === mine) {
      stats.won = (stats.won || 0) + 1;
      unlock('first');
      if (stats.won >= 5) unlock('five');
      if (stats.won >= 20) unlock('twenty');
      if (G.mode === 'online') unlock('onlinewin');
      if (G.mode === 'bot' && G.bot.id === 'stockfish' && G.level >= 6) unlock('fish');
      if (G.moves.filter((m) => m.color === mine).length <= 12) unlock('speed');
      const last = G.moves[G.moves.length - 1];
      if (last && last.color === mine && last.piece && last.piece.type === 'p' && last.captured && last.captured.type === 'k') unlock('peasant');
    } else if (mine && winner) stats.lost = (stats.lost || 0) + 1;
    else if (!winner) stats.drawn = (stats.drawn || 0) + 1;
    if (G.mode === 'bot' && settings.trashLevel === 'strong') unlock('roasted');
    const best = Math.max(streakOf('illegal').best, streakOf('normal').best);
    if (best >= 3) unlock('streak3');
    if (best >= 10) unlock('streak10');
    saveStats();
  }
  function renderCredits() {
    try { if (window.AndroidBridge && AndroidBridge.getVersion) $('#appVersion').textContent = AndroidBridge.getVersion(); } catch (_) { /* ignore */ }
    const best = Math.max(streakOf('illegal').best, streakOf('normal').best);
    const cell = (n, l) => `<div class="cs"><b>${n}</b><small>${l}</small></div>`;
    $('#crStats').innerHTML = cell(stats.played || 0, 'Games') + cell(stats.won || 0, 'Wins') + cell(best, 'Best streak') + cell(stats.online || 0, 'Online');
    const got = TROPHIES.filter((t) => stats.t[t.id]).length;
    $('#trophyCount').textContent = `· ${got}/${TROPHIES.length}`;
    $('#trophyList').innerHTML = TROPHIES.map((t, i) => `<div class="trophy${stats.t[t.id] ? ' got' : ''}" style="--i:${i}"><span class="tr-ic">${icon(t.ic)}</span><span><b>${esc(t.name)}</b><small>${esc(t.desc)}</small></span></div>`).join('');
  }

  // ---------------------------------------------------------------------------
  // Panel / settings UI
  // ---------------------------------------------------------------------------
  function moveIndicator() {
    const tab = $('.tab.active');
    const ind = $('#tabIndicator');
    if (!tab || !tab.offsetWidth) return;
    const range = document.createRange();
    range.selectNodeContents(tab);
    const cr = range.getBoundingClientRect();
    const pr = tab.parentNode.getBoundingClientRect();
    const w = Math.max(24, cr.width);
    ind.style.width = w + 'px';
    ind.style.transform = `translateX(${cr.left - pr.left}px)`;
  }

  function showTab(name) {
    const was = $('.tab.active') && $('.tab.active').dataset.tab;
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    $('#tab-new').hidden = name !== 'new';
    $('#tab-moves').hidden = name !== 'moves';
    $('.panel').dataset.tab = name;
    setTimeout(updateNav, 0);
    resize();
    if (name === 'new') setTimeout(logLayout, 450);
    $$('.rail-item').forEach((n) => n.classList.toggle('active', n.dataset.nav === 'play'));
    moveIndicator();
    if (was !== name && motionOn()) {
      const body = $('#tab-' + name);
      body.classList.remove('enter'); void body.offsetWidth; body.classList.add('enter');
    }
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

  let botPickerFor = null;
  function buildBotPicker() {
    if (botPickerFor === settings.variant) return;
    botPickerFor = settings.variant;
    $('#optBot').innerHTML = botList().map((b) => `<button class="bot rip" data-val="${b.id}" title="${esc(b.name)}"><span class="bot-av"><img src="${b.img}" alt=""><span class="bot-check">${icon('check')}</span></span><span>${esc(shortName(b))}</span></button>`).join('');
    lastHeroBot = null;
  }
  $('#optSet').innerHTML = PIECE_SETS.map((s) => `<button class="set rip" data-val="${s.id}" title="${s.name}"><span class="set-prev"><img src="pieces/${s.id}/wN.svg" alt=""><img src="pieces/${s.id}/bQ.svg" alt=""></span><small>${s.name}</small></button>`).join('');
  $('#lvlTicks').innerHTML = E.LEVELS.slice(1).map((l, i) => `<span style="left:${(i / 9) * 100}%"></span>`).join('');

  function applyPieceSet() {
    const root = document.documentElement;
    [...root.classList].filter((c) => c.startsWith('set-')).forEach((c) => root.classList.remove(c));
    root.classList.add('set-' + settings.set);
    for (const c of ['w', 'b']) for (const t of ['K', 'Q', 'R', 'B', 'N', 'P']) new Image().src = `pieces/${settings.set}/${c}${t}.svg`;
  }

  var lastHeroBot = null;
  function syncSettingsUI() {
    buildBotPicker();
    const normal = sNormal();
    const seg = (id, key) => $$(`#${id} button`).forEach((b) => b.classList.toggle('on', String(settings[key]) === b.dataset.val));
    $$('#optMode button').forEach((b) => b.classList.toggle('on', settings.mode === b.dataset.val));
    seg('optColor', 'color');
    seg('optTime', 'time');
    seg('optBot', botKey());
    seg('optSet', 'set');
    const mode = settings.mode;
    $('#botOptions').hidden = mode !== 'bot';
    $('#streakOptions').hidden = mode !== 'streak';
    $('#onlineOptions').hidden = mode !== 'online';
    $('#colorOptions').hidden = mode === 'local' || (mode === 'online' && (!!ON || !!QM));
    $('#timeOptions').hidden = mode === 'online' && (!!ON || !!QM);
    $('#playDock').hidden = mode === 'online';
    $('#trashRow').hidden = mode === 'local';
    $$('#optTrashLvl button').forEach((b) => b.classList.toggle('on', b.dataset.val === settings.trashLevel));
    $('#optVoice').checked = !!settings.voice;
    $('.tb-voice').hidden = settings.trashLevel === 'off';
    $('#trashSub').textContent = mode === 'online' ? 'Unlock taunts in the quick chat. Roast your friend.' : 'Your opponent roasts you while you play.';
    if (mode === 'streak') renderStreakCard();
    if (mode === 'online') renderNet();
    document.documentElement.dataset.variant = settings.variant;
    $('#variantName').textContent = normal ? 'Normal Chess' : 'Illegal Chess';
    $('#variantSub').textContent = normal ? 'Classic rules · Stockfish 19' : 'Any piece, any square';
    const bot = curBot();
    if (lastHeroBot !== bot.id) {
      $('#botHeroImg').src = bot.img;
      $('#botHeroName').textContent = bot.name;
      $('#botHeroTag').textContent = bot.tagline;
      $('#botHeroIntro').textContent = bot.intro;
      if (lastHeroBot && motionOn()) { const h = $('#botHero'); h.classList.remove('swap'); void h.offsetWidth; h.classList.add('swap'); }
      lastHeroBot = bot.id;
    }
    const lvl = curLevel();
    const L = levelInfo(normal, lvl);
    const p = (lvl - 1) / 9;
    $('#optLevel').value = lvl;
    $('#levelSlider').style.setProperty('--p', p);
    $$('#lvlTicks span').forEach((s, i) => s.classList.toggle('on', i < lvl - 1));
    $('#lvlValue').textContent = lvl;
    $('#lvlReadout').innerHTML = `Level ${lvl} · <b>${L.label}</b> · ${L.elo}`;
    $('#optTurns').checked = settings.turns;
    $('#optTurns').closest('.list-item').hidden = settings.mode !== 'local' || normal;
    $('#optFriendly').checked = settings.friendly;
    $('#optFriendly').closest('.list-item').hidden = normal;
    $('#optKnights').checked = settings.knights;
    $('#optKnights').closest('.list-item').hidden = normal;
    $('#optSpawn').checked = settings.spawn !== false;
    $('#optSpawn').closest('.list-item').hidden = normal;
    if ($('#optClash')) { $('#optClash').checked = settings.clash !== false; $('#optClash').closest('.list-item').hidden = normal; }
    if ($('#optPowers')) { $('#optPowers').checked = settings.powers !== false; $('#optPowers').closest('.list-item').hidden = normal; $('#nukeRow').hidden = normal || settings.powers === false; $('#optNukeCd').value = settings.nukeCd || 8; $('#nukeCdOut').textContent = (settings.nukeCd || 8) + ' turns'; }
    if ($('#optPieceEd')) $('#optPieceEd').hidden = normal;
    $('#optCoach').checked = settings.coach;
    $('#optHints').checked = settings.hints;
    $('#optSound').checked = settings.sound;
    const sk = streakOf(settings.variant);
    $('#playLabel').textContent = settings.mode === 'bot' ? `Play vs ${shortName(bot)}` : settings.mode === 'streak' ? (sk.cur ? `Continue streak (${sk.cur})` : 'Start streak') : 'Play';
  }

  function onSettingsChanged() {
    saveSettings();
    syncSettingsUI();
    if (G.status === 'idle') createGame('idle');
  }

  function bindSeg(id, key, numeric) {
    $(`#${id}`).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      settings[key === 'bot' ? botKey() : key] = numeric ? Number(b.dataset.val) : b.dataset.val;
      if (key === 'set') applyPieceSet();
      onSettingsChanged();
    });
  }
  $('#optMode').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || settings.mode === b.dataset.val) return;
    settings.mode = b.dataset.val;
    onSettingsChanged();
    setTimeout(logLayout, 450);
  });
  $('#optTrashLvl').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    settings.trashLevel = b.dataset.val; settings.trash = settings.trashLevel !== 'off';
    saveSettings(); syncSettingsUI(); renderChat();
    if (!settings.trash) hideTalk();
    else if (G && G.mode === 'bot' && G.status === 'playing') { trashAt = 0; trash('start', true); }
  });
  $('#optVoice').addEventListener('change', (e) => { settings.voice = e.target.checked; saveSettings(); if (!settings.voice) Trash.hush(); else Trash.say('Voices on', G && G.bot ? G.bot.id : 'coach'); });
  bindSeg('optColor', 'color');
  bindSeg('optTime', 'time', true);
  bindSeg('optBot', 'bot');
  bindSeg('optSet', 'set');
  const slider = $('#levelSlider');
  $('#optLevel').addEventListener('input', (e) => { settings[levelKey()] = Number(e.target.value); saveSettings(); syncSettingsUI(); });
  $('#optLevel').addEventListener('change', () => { if (G.status === 'idle') createGame('idle'); });
  $('#optLevel').addEventListener('pointerdown', () => slider.classList.add('dragging'));
  window.addEventListener('pointerup', () => slider.classList.remove('dragging'));
  window.addEventListener('pointercancel', () => slider.classList.remove('dragging'));

  if ($('#optNukeCd')) $('#optNukeCd').addEventListener('input', (e) => { settings.nukeCd = Number(e.target.value); $('#nukeCdOut').textContent = settings.nukeCd + ' turns'; saveSettings(); try { renderPowers(); } catch (_) { /* no game */ } });
  [['optTurns', 'turns'], ['optFriendly', 'friendly'], ['optKnights', 'knights'], ['optSpawn', 'spawn'], ['optClash', 'clash'], ['optPowers', 'powers'], ['optHints', 'hints'], ['optSound', 'sound'], ['optCoach', 'coach']].forEach(([id, key]) => {
    $(`#${id}`).addEventListener('change', (e) => {
      settings[key] = e.target.checked;
      saveSettings();
      if (key === 'powers' && $('#nukeRow')) $('#nukeRow').hidden = !e.target.checked;
      if (G.status !== 'idle') { selected = null; G.coachTyping = false; renderAll(false); }
    });
  });

  $('#playBtn').addEventListener('click', () => startGame());
  $('#rematchBtn').addEventListener('click', () => {
    if (G.mode === 'online') { requestRematch(); return; }
    closeDialog($('#modal'), true);
    if (G.streak) syncSettingsUI();
    startGame();
  });
  $('#newGameBtn2').addEventListener('click', () => { closeDialog($('#modal')); if (G.mode === 'online') netLeave(); showTab('new'); syncSettingsUI(); });
  $('#modalClose').addEventListener('click', () => closeDialog($('#modal')));

  $('#undoBtn').addEventListener('click', undo);
  $('#flipBtn').addEventListener('click', flip);
  // 3D mode: tilts the board into real perspective with standing, shaded pieces.
  function set3d(on, quiet) {
    const root = document.documentElement;
    settings.b3d = !!on;
    root.classList.toggle('b3d', !!on);
    $('#b3dBtn').setAttribute('aria-pressed', String(!!on));
    $('#b3dBtn').classList.toggle('on', !!on);
    if (!quiet) { saveSettings(); haptic('confirm'); snackbar(on ? '3D board on. Tap the cube again for 2D.' : '3D board off.'); }
    if (motionOn() && !quiet) { boardEl.classList.remove('b3d-swing'); void boardEl.offsetWidth; boardEl.classList.add('b3d-swing'); setTimeout(() => boardEl.classList.remove('b3d-swing'), 900); }
  }
  $('#b3dBtn').addEventListener('click', () => set3d(!settings.b3d));
  set3d(!!settings.b3d, true);
  window.addEventListener('keydown', (e) => { if ((e.key === 'd' || e.key === 'D') && !/INPUT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) set3d(!settings.b3d); });
  $('#firstBtn').addEventListener('click', () => setView(0));
  $('#prevBtn').addEventListener('click', () => setView(G.view - 1));
  $('#nextBtn').addEventListener('click', () => setView(G.view + 1));
  $('#lastBtn').addEventListener('click', () => setView(G.positions.length - 1));

  let resignArmed = null;
  $('#resignBtn').addEventListener('click', () => {
    if (G.status !== 'playing') return;
    const btn = $('#resignBtn');
    if (!resignArmed) {
      btn.classList.add('armed');
      btn.title = 'Tap again to resign';
      snackbar('Tap the flag again to resign.');
      resignArmed = setTimeout(disarmResign, 2500);
      return;
    }
    disarmResign();
    cancelPromo();
    const loser = G.mode === 'bot' || G.mode === 'online' ? G.human : G.turn;
    if (G.mode === 'online' && ON) ON.room.send('resign', {});
    endGame(other(loser), 'by resignation');
  });
  function disarmResign() {
    clearTimeout(resignArmed);
    resignArmed = null;
    const btn = $('#resignBtn');
    btn.classList.remove('armed');
    btn.title = 'Resign';
  }

  $('#drawBtn').addEventListener('click', () => {
    if (G.status !== 'playing') return;
    if (G.mode === 'online') {
      if (!ON) return;
      if (ON.peerDraw) { ON.room.send('draw-yes', {}); endGame(null, 'by agreement'); return; }
      ON.drawOffered = true;
      ON.room.send('draw', {});
      snackbar(`Draw offer sent to ${ON.oppName}.`);
      return;
    }
    if (G.mode === 'bot' && G.variant === 'normal') {
      const ev = lastEval || { cp: 0 };
      const botWin = N.winFor(ev, G.botColor);
      if (botWin < 42 || (G.moves.length > 60 && botWin < 55)) { cancelPromo(); endGame(null, 'by agreement'); return; }
      snackbar(`${G.bot.name} declines: “I like my position (${N.fmtEval(ev)}).”`);
      return;
    }
    if (G.mode === 'bot') {
      const accept = G.level <= 3 && Math.random() < 0.5;
      if (accept) { endGame(null, 'by agreement'); return; }
      snackbar(G.level >= 8 ? `${G.bot.name}: “A draw? Your king is one open line from doom.”` : `${G.bot.name} declined the draw.`);
      return;
    }
    cancelPromo();
    endGame(null, 'by agreement');
  });

  $$('[data-nav]').forEach((n) => n.addEventListener('click', (e) => {
    const r = n.getBoundingClientRect();
    const x = e && e.clientX ? e.clientX : r.left + r.width / 2, y = e && e.clientY ? e.clientY : r.top + r.height / 2;
    if (n.closest('#navbar')) reveal(n.dataset.nav, x, y); else go(n.dataset.nav);
  }));
  /**
   * Circular reveal: every floating-bar tap grows a circle from the finger until it fills the
   * screen, showing the chosen section inside it (View Transitions API, with a colour-wipe fallback).
   */
  let revealing = false, revealBusy = false;
  function reveal(nav, x, y) {
    const root = document.documentElement;
    if (!motionOn() || revealBusy) { go(nav); return; }
    const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
    const run = () => { revealing = true; try { go(nav); } finally { revealing = false; } };
    haptic('tick');
    revealBusy = true;
    const done = () => { revealBusy = false; root.classList.remove('vt'); };
    const ring = document.createElement('div');
    ring.className = 'nav-ring';
    ring.style.cssText = `left:${x}px;top:${y}px;width:${R * 2}px;height:${R * 2}px;margin:${-R}px 0 0 ${-R}px`;
    if (document.startViewTransition && !root.classList.contains('lite') && !root.classList.contains('saver')) {
      root.classList.add('vt');
      let t;
      try { t = document.startViewTransition(run); } catch (_) { done(); run(); return; }
      t.ready.then(() => {
        const ease = 'cubic-bezier(.32,0,.08,1)';
        root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${R * 0.18}px at ${x}px ${y}px)`, `circle(${R}px at ${x}px ${y}px)`], offset: [0, 0.18, 1] }, { duration: 620, easing: ease, pseudoElement: '::view-transition-new(root)' });
        root.animate({ transform: ['scale(1)', 'scale(.93)'], filter: ['brightness(1)', 'brightness(.62)'] }, { duration: 620, easing: ease, pseudoElement: '::view-transition-old(root)' });
        document.body.appendChild(ring);
        ring.animate([{ transform: 'scale(0)', opacity: 1 }, { transform: 'scale(1)', opacity: 0.9, offset: 0.9 }, { transform: 'scale(1.02)', opacity: 0 }], { duration: 620, easing: ease }).onfinish = () => ring.remove();
      }).catch(() => {});
      t.finished.then(done, done);
      setTimeout(done, 1500);
    } else {
      // Fallback: a colour circle pops out of the finger, the section swaps underneath, then it fades.
      ring.classList.add('fill');
      document.body.appendChild(ring);
      const a = ring.animate([{ transform: 'scale(0)', opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.32,0,.08,1)', fill: 'forwards' });
      a.onfinish = () => { run(); ring.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).onfinish = () => { ring.remove(); done(); }; };
      setTimeout(() => { if (ring.isConnected) { ring.remove(); } done(); }, 1500);
    }
  }

  function go(nav) {
    // Leaving a full-screen page (Settings / About) from the floating bar closes it first.
    if (nav !== 'theme') closeDialog($('#themeDlg'));
    if (nav !== 'credits') closeDialog($('#creditsDlg'));
    for (const k of ['puzzles', 'learn', 'history']) if (nav !== k) closeDialog($('#' + k + 'Dlg'));
    if (nav !== 'games' && window.ICGames) ICGames.close();
    if (nav === 'games') { if (window.ICGames) ICGames.open(); updateNav(); return; }
    if (nav === 'puzzles' || nav === 'learn' || nav === 'history') { openPage(nav); updateNav(); return; }
    if (nav !== 'rules' && nav !== 'credits' && nav !== 'theme') closeDialog($('#rules'));
    if (nav === 'home') showHome();
    else if (nav === 'rules') { closeDialog($('#creditsDlg'), true); openDialog($('#rules')); }
    else if (nav === 'theme') { syncThemeUI(); openDialog($('#themeDlg')); }
    else if (nav === 'credits') { renderCredits(); openDialog($('#creditsDlg')); }
    else if (nav === 'online') goOnline();
    else {
      if (homeOpen()) chooseVariant(settings.variant);
      else showTab(G.status === 'idle' || G.status === 'over' ? 'new' : 'moves');
    }
    updateNav();
  }
  let netSince = 0; // when we started waiting for a relay connection
  setInterval(() => { if ((ON || QM) && !document.hidden) { try { renderNet(); } catch (_) { /* ignore */ } } }, 3000);
  function goOnline() {
    if (homeOpen()) chooseVariant(settings.variant);
    if (G.status === 'playing' && G.mode !== 'online') { showTab('moves'); snackbar('Finish or resign this game first, then go online.'); return; }
    if (settings.mode !== 'online') { settings.mode = 'online'; saveSettings(); syncSettingsUI(); if (G.status !== 'playing') createGame('idle'); }
    showTab('new');
    setTimeout(() => { const el = $('#onlineOptions'); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: motionOn() ? 'smooth' : 'auto', block: 'center' }); }, 120);
  }
  /** Floating bar: highlight the current section and slide the glass pill under it. */
  function updateNav() {
    let cur = 'play';
    if (!$('#themeDlg').hidden && !$('#themeDlg').classList.contains('closing')) cur = 'theme';
    else if (!$('#creditsDlg').hidden && !$('#creditsDlg').classList.contains('closing')) cur = 'credits';
    else if (homeOpen()) cur = 'home';
    else if (settings.mode === 'online' && (G.mode === 'online' || !$('#tab-new').hidden)) cur = 'online';
    $$('.nav-btn, .rail-item').forEach((b) => b.classList.toggle('active', b.dataset.nav === cur));
    const bar = $('.navbar'), btn = bar && $(`.nav-btn[data-nav="${cur}"]`, bar), pill = bar && $('.nav-pill', bar);
    if (btn && pill && bar.offsetWidth) {
      const br = bar.getBoundingClientRect(), r = btn.getBoundingClientRect();
      // The circle can never leave the bar: clamp its width and position to the bar's inner box.
      // Size / width are user-tunable (Settings > Glass > Bar circle); the circle still never leaves the bar.
      const ts = (window.IllegalTheme && IllegalTheme.state) || {};
      const sz = (ts.lensSize || 112) / 100, wd = (ts.lensWidth || 118) / 100;
      const pad = 3, w = Math.max(0, Math.min(r.width * wd, br.width - pad * 2));
      const x = Math.max(pad, Math.min(br.width - w - pad, r.left - br.left + (r.width - w) / 2));
      const H = bar.clientHeight, mat = document.documentElement.dataset.design === 'material';
      const h = Math.max(16, Math.min(H - 4, (mat ? 32 : H - 12) * sz));
      pill.style.height = h.toFixed(1) + 'px';
      pill.style.top = (mat && !bar.classList.contains('shrink') ? Math.max(2, 26 - h / 2) : (H - h) / 2).toFixed(1) + 'px';
      pill.style.bottom = 'auto';
      pill.style.width = w.toFixed(1) + 'px';
      pill.style.transform = `translateX(${x.toFixed(1)}px)`;
      pill.classList.add('on');
    }
  }
  window.addEventListener('resize', () => setTimeout(updateNav, 60));
  // Keep the circle glued inside the bar while the bar itself animates (shrinking on scroll, minimal mode…).
  if (typeof ResizeObserver !== 'undefined') { let rq = 0; new ResizeObserver(() => { clearTimeout(rq); rq = setTimeout(() => { if (!$('#navbar').classList.contains('dragging')) updateNav(); }, 140); }).observe($('#navbar')); }
  // Full-screen pages cover the home screen: mark it so its ambient animations can pause.
  (function pageWatch() {
    const sync = () => document.documentElement.classList.toggle('page-open', !!document.querySelector('.scrim.page:not([hidden])'));
    new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    sync();
  })();
  // Liquid glass: the specular highlight follows your finger / pointer.
  document.addEventListener('pointermove', (e) => {
    const g = e.target.closest && e.target.closest('.lg');
    if (!g || LITE) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty('--lx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    g.style.setProperty('--ly', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  }, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    const g = e.target.closest && e.target.closest('.lg');
    if (!g) return;
    const r = g.getBoundingClientRect();
    g.style.setProperty('--lx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    g.style.setProperty('--ly', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  }, { passive: true });
  // Scrolling down shrinks the floating bar (like iOS); scrolling up brings it back.
  (function navShrink() {
    let lastY = 0;
    const onScroll = (y) => {
      const bar = $('#navbar'); if (!bar) return;
      const down = y > lastY + 6, up = y < lastY - 6;
      if (down && y > 80 && !bar.classList.contains('shrink')) { bar.classList.add('shrink'); setTimeout(updateNav, 420); }
      else if ((up || y < 40) && bar.classList.contains('shrink')) { bar.classList.remove('shrink'); setTimeout(updateNav, 420); }
      if (down || up) lastY = y;
    };
    window.addEventListener('scroll', () => onScroll(window.scrollY), { passive: true });
  })();
  $('#rulesClose').addEventListener('click', () => closeDialog($('#rules')));
  $('#themeClose').addEventListener('click', () => { closeDialog($('#themeDlg')); setTimeout(updateNav, 220); });
  $('#creditsClose').addEventListener('click', () => { closeDialog($('#creditsDlg')); setTimeout(updateNav, 220); });
  $('#homeOnline').addEventListener('click', (e) => { if (!e.target.closest('button')) go('online'); });
  $('#homeFriend').addEventListener('click', () => go('online'));
  $('#homeQuick').addEventListener('click', () => { go('online'); if (G.mode !== 'bot' || G.status !== 'playing') setTimeout(netQuick, 150); });

  // Full-screen pages: the big title collapses into the top bar as you scroll (iOS / One UI style).
  $$('.scrim.page .dialog').forEach((d) => d.addEventListener('scroll', () => {
    const bar = $('.page-bar', d); if (bar) bar.classList.toggle('scrolled', d.scrollTop > 36);
  }, { passive: true }));

  // The floating bar's glass circle: hold it and slide left / right. It works like a lens over the
  // buttons it passes, and lets go on the nearest one. A plain tap still works as a normal button.
  (function pillDrag() {
    const bar = $('#navbar'), pill = $('.nav-pill', bar);
    const btns = () => $$('.nav-btn', bar);
    let d = null;
    const xNow = () => { const m = /translateX\(([-\d.]+)px\)/.exec(pill.style.transform || ''); return m ? Number(m[1]) : 0; };
    const place = (clientX) => {
      const pad = 4 + d.w * 0.05; // room for the slight grow while lifted
      const x = Math.max(pad, Math.min(d.br.width - d.w - pad, clientX - d.br.left - d.w / 2));
      pill.style.transform = `translateX(${x.toFixed(1)}px)`;
      const cx = d.br.left + x + d.w / 2;
      let hit = null;
      btns().forEach((b) => { const r = b.getBoundingClientRect(); const on = cx >= r.left && cx <= r.right; b.classList.toggle('under', on); if (on) hit = b; });
      if (hit && hit !== d.hit) { d.hit = hit; haptic('tick'); }
    };
    const lift = () => { if (!d || d.lifted) return; d.lifted = true; bar.classList.add('dragging'); haptic('confirm'); };
    bar.addEventListener('pointerdown', (e) => {
      const br = bar.getBoundingClientRect();
      const pr = pill.getBoundingClientRect();
      d = { id: e.pointerId, x0: e.clientX, br, w: pill.offsetWidth || 64, moved: false, lifted: false, onPill: e.clientX >= pr.left - 6 && e.clientX <= pr.right + 6, hit: null };
      d.holdT = setTimeout(() => { if (d && !d.moved) { lift(); place(e.clientX); } }, d.onPill ? 160 : 320);
    });
    window.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.moved && Math.abs(e.clientX - d.x0) < 8) return;
      if (!d.moved) { d.moved = true; lift(); try { bar.setPointerCapture(d.id); } catch (_) { /* ignore */ } }
      place(e.clientX);
    }, { passive: true });
    const end = (e) => {
      if (!d || (e && e.pointerId !== d.id)) return;
      clearTimeout(d.holdT);
      const was = d.lifted;
      bar.classList.remove('dragging');
      btns().forEach((b) => b.classList.remove('under'));
      if (was) {
        // Snap to the button under the circle and open it.
        const cx = d.br.left + xNow() + d.w / 2;
        let best = null, bd = 1e9;
        btns().forEach((b) => { const r = b.getBoundingClientRect(); const dist = Math.abs(r.left + r.width / 2 - cx); if (dist < bd) { bd = dist; best = b; } });
        const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 400);
        if (best) { const pr = pill.getBoundingClientRect(); reveal(best.dataset.nav, pr.left + pr.width / 2, pr.top + pr.height / 2); } else updateNav();
      }
      d = null;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  })();

  $('#moves').addEventListener('click', (e) => {
    const mv = e.target.closest('.mv');
    if (mv) setView(Number(mv.dataset.i) + 1);
  });

  function flip() {
    flipped = !flipped;
    buildSquares();
    badgeEl._key = '';
    renderAll(true); // pieces glide to their mirrored squares
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input[type=text], textarea')) return;
    if (e.key === 'ArrowLeft') { setView(G.view - 1); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { setView(G.view + 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { setView(0); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { setView(G.positions.length - 1); e.preventDefault(); }
    else if (e.key === 'f' || e.key === 'F') flip();
    else if (e.key === 'Escape') { if (!api.back()) { selected = null; updateSquares(); } }
  });

  // ---------------------------------------------------------------------------
  // Theme dialog (Material You)
  // ---------------------------------------------------------------------------
  function effectiveSeed() {
    const s = T.state.seed;
    return s === 'dynamic' && !T.hasDynamic() ? 'green' : s;
  }
  function syncThemeUI() {
    const seeds = T.SEEDS.filter((s) => s.id !== 'dynamic' || T.hasDynamic());
    const cur = effectiveSeed();
    $('#optSeed').innerHTML = seeds.map((s) => {
      const hex = s.id === 'dynamic' ? T.systemSeed() : s.hex;
      const [a, b, c] = T.swatch(hex);
      return `<button class="swatch${s.id === cur ? ' on' : ''}" data-val="${s.id}" title="${s.name}" aria-label="${s.name}"><span class="sw-in"><i style="background:${a}"></i><i style="background:${b}"></i><i style="background:${c}"></i></span>${s.id === 'dynamic' ? `<span class="sw-ico">${icon('wallpaper')}</span>` : ''}<span class="sw-check"><span>${icon('check')}</span></span></button>`;
    }).join('');
    const seed = T.SEEDS.find((s) => s.id === cur);
    $('#seedName').textContent = seed ? '· ' + seed.name : '';
    $$('#optThemeMode button').forEach((b) => b.classList.toggle('on', b.dataset.val === T.state.mode));
    $('#optDesign').innerHTML = T.DESIGNS.map((d) => `<button class="design rip d-${d.id}" data-val="${d.id}"><span class="dz-prev"><i></i><i></i><i></i></span><b>${d.name}</b><small>${d.by}</small></button>`).join('');
    $('#optBoard').innerHTML = T.BOARDS.map((b) => `<button class="board-opt rip" data-val="${b.id}" title="${b.name}"><span class="bo-sq b-${b.id}${b.img ? ' tex' : ''}"${b.img ? ` style="background-image:url(${b.img})"` : b.l ? ` style="--l:${b.l};--d:${b.d}"` : ''}><i></i><i></i><i></i><i></i></span><small>${b.name}</small></button>`).join('');
    const hasIcon = !!(window.AndroidBridge && AndroidBridge.setIcon);
    $('#iconBox').hidden = !hasIcon;
    if (hasIcon) $('#optIcon').innerHTML = ICONS.map((c) => `<button class="icon-opt rip" data-val="${c.id}" title="${c.name}" style="--a:${c.bg};--b:${c.fg}"><span class="io-tile"><svg viewBox="0 0 48 48"><use href="#logoMarkSym"/></svg></span><small>${c.name}</small></button>`).join('');
    markThemeUI();
  }
  const ICONS = [
    { id: 'green', name: 'Green', bg: '#cbeea5', fg: '#4a672d' }, { id: 'blue', name: 'Blue', bg: '#d6e3ff', fg: '#2d5aa6' },
    { id: 'violet', name: 'Violet', bg: '#eaddff', fg: '#6a4bb8' }, { id: 'pink', name: 'Pink', bg: '#ffd9e4', fg: '#a8336a' },
    { id: 'orange', name: 'Orange', bg: '#ffdcc2', fg: '#b45a12' }, { id: 'black', name: 'Midnight', bg: '#1d1f24', fg: '#e6e8ee' },
  ];
  function markThemeUI() {
    const st = T.state;
    $$('#optThemeMode button').forEach((b) => b.classList.toggle('on', b.dataset.val === st.mode));
    $$('#optBoard button').forEach((b) => b.classList.toggle('on', b.dataset.val === st.board));
    $$('#optDesign button').forEach((b) => b.classList.toggle('on', b.dataset.val === (st.design || 'material')));
    $$('#optIcon button').forEach((b) => b.classList.toggle('on', b.dataset.val === (st.icon || 'green')));
    const look = st.glass === false ? 'off' : st.look || 'auto';
    $('#todNote').hidden = st.mode !== 'time';
    $$('#optLook button').forEach((b) => b.classList.toggle('on', b.dataset.val === look));
    $$('#optPerf button').forEach((b) => b.classList.toggle('on', b.dataset.val === (st.perf || 'auto')));
    $$('#optBar button').forEach((b) => b.classList.toggle('on', b.dataset.val === (st.bar || 'full')));
    $('#perfWarn').hidden = st.perf !== 'ultra';
    $('#perfNote').textContent = st.perf === 'auto' ? `Auto picked ${T.weakDevice() ? 'Budget' : 'Balanced'} for this device.` : st.perf === 'low' ? 'Low budget: the lightest possible app. No animations, shadows, blur or effects at all. For very old or slow phones.' : st.perf === 'budget' ? 'For budget phones: flat, no blur or moving effects. Smooth on any phone.' : st.perf === 'balanced' ? 'Glass and animations, tuned to stay smooth.' : '';
    $('#optMotion').checked = st.motion !== false;
    $('#optHaptics').checked = settings.haptics !== false;
  }
  $('#optDesign').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { T.set('design', b.dataset.val); haptic('confirm'); } });
  $('#optIcon').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    T.set('icon', b.dataset.val);
    try { AndroidBridge.setIcon(b.dataset.val); snackbar('New icon is set. It shows up on your home screen after you leave the app.'); } catch (_) { /* ignore */ }
  });
  $('#optLook').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.val === 'off') T.set('glass', false); else { T.state.look = b.dataset.val; T.set('glass', true); }
  });
  // Bar circle: size, width and refraction strength, live while dragging the sliders.
  [['lensSize', 112], ['lensWidth', 118], ['lensRefr', 100]].forEach(([k, def]) => {
    const inp = $('#' + k); if (!inp) return;
    const out = inp.parentNode.querySelector('output');
    const show = () => { out.textContent = inp.value + '%'; };
    inp.value = T.state[k] != null ? T.state[k] : def; show();
    inp.addEventListener('input', () => { show(); T.setQuiet(k, Number(inp.value)); updateNav(); });
    inp.addEventListener('change', () => T.setQuiet(k, Number(inp.value), true));
  });
  $('#lensReset') && $('#lensReset').addEventListener('click', () => {
    [['lensSize', 112], ['lensWidth', 118], ['lensRefr', 100]].forEach(([k, v]) => { const i = $('#' + k); i.value = v; i.dispatchEvent(new Event('input')); T.setQuiet(k, v, true); });
  });
  $('#optBar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { T.set('bar', b.dataset.val); setTimeout(updateNav, 380); } });
  $('#optPerf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) T.set('perf', b.dataset.val); });
  $('#optHaptics').addEventListener('change', (e) => { settings.haptics = e.target.checked; saveSettings(); haptic('confirm'); });
  $('#optSeed').addEventListener('click', (e) => { const b = e.target.closest('.swatch'); if (b) T.set('seed', b.dataset.val); });
  $('#optThemeMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) T.set('mode', b.dataset.val); });
  $('#optBoard').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) T.set('board', b.dataset.val); });
  $('#optMotion').addEventListener('change', (e) => T.set('motion', e.target.checked));
  T.onChange(() => {
    LITE = document.documentElement.classList.contains('lite');
    FX = lowBudget() ? 0 : LITE ? 0.45 : document.documentElement.classList.contains('ultra') ? 1.15 : 1;
    if (!$('#themeDlg').hidden) {
      markThemeUI();
      // Keep the swatch morph animation: only toggle classes when the set of swatches is unchanged.
      const cur = effectiveSeed();
      $$('#optSeed .swatch').forEach((b) => b.classList.toggle('on', b.dataset.val === cur));
      const seed = T.SEEDS.find((s) => s.id === cur);
      $('#seedName').textContent = seed ? '· ' + seed.name : '';
      $$('#optThemeMode button').forEach((b) => b.classList.toggle('on', b.dataset.val === T.state.mode));
      $$('#optBoard button').forEach((b) => b.classList.toggle('on', b.dataset.val === T.state.board));
    }
    if (G) { badgeEl._key = ''; coachKey = ''; renderAll(false); }
  });

  // ---------------------------------------------------------------------------
  // Material touches: ripples, shapes, top bar
  // ---------------------------------------------------------------------------
  document.addEventListener('pointerdown', (e) => {
    const host = e.target.closest && e.target.closest('.rip');
    if (!host || host.disabled || !motionOn()) return;
    // Ripples are a Material thing: other designs use their own press feedback (CSS).
    const dz = document.documentElement.dataset.design || 'material';
    if (dz !== 'material') return;
    const r = host.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2.2;
    const s = document.createElement('span');
    s.className = 'ripple';
    s.style.width = s.style.height = size + 'px';
    s.style.left = e.clientX - r.left - size / 2 + 'px';
    s.style.top = e.clientY - r.top - size / 2 + 'px';
    host.appendChild(s);
    const done = () => { s.classList.add('out'); setTimeout(() => s.remove(), 600); window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done); };
    window.addEventListener('pointerup', done);
    window.addEventListener('pointercancel', done);
  }, true);

  // M3 shapes as polygons with equal point counts, so clip-path can morph between them.
  (function shapes() {
    const N = 90;
    const poly = (fn) => 'polygon(' + Array.from({ length: N }, (_, i) => {
      const t = (i / N) * Math.PI * 2;
      const r = fn(t);
      return `${(50 + r * Math.sin(t)).toFixed(2)}% ${(50 - r * Math.cos(t)).toFixed(2)}%`;
    }).join(',') + ')';
    document.documentElement.style.setProperty('--shape-circle', poly(() => 50));
    document.documentElement.style.setProperty('--shape-cookie', poly((t) => 50 * (0.92 + 0.08 * Math.cos(9 * t))));
  })();

  window.addEventListener('scroll', () => { $('.topbar').classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

  // ---------------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------------
  function resize() {
    let size;
    const vw = Math.min(window.innerWidth, document.documentElement.clientWidth || Infinity);
    if (vw < 900) {
      size = Math.min(vw - 16, Math.max(300, window.innerHeight - 2 * 54 - 12));
      // On the setup screen keep the mode picker, Play button and floating bar on screen too.
      if (G && G.status === 'idle' && !$('#tab-new').hidden) size = Math.min(size, Math.max(232, window.innerHeight - 438));
    } else {
      const col = $('.board-col');
      size = Math.min(window.innerHeight - 2 * 60 - 40, col.clientWidth - 32 - 30);
    }
    // Pass & Play: each player has a dock (bar + powers) on their side and the board sits dead centre.
    if (document.documentElement.classList.contains('pnp')) {
      const vis = (sel) => { const e = $(sel); return e && !e.hidden && e.offsetHeight ? e.offsetHeight + 6 : 0; };
      const reserve = Math.max(48, $('#barBottom').offsetHeight) + 8 + vis('#powerBar') + vis('#spawnBar');
      const pad = vw < 900 ? 12 : 16; // the floating bar tucks away in Pass & Play until you scroll down
      document.documentElement.style.setProperty('--pnp-pad', pad + 'px');
      size = vw < 900 ? Math.min(vw - 12, window.innerHeight - 2 * pad - 2 * reserve) : Math.min(window.innerHeight - 2 * pad - 2 * reserve, $('.board-col').clientWidth - 62);
    }
    size = Math.max(224, Math.floor(size / 8) * 8);
    if (resize.last === size) return;
    resize.last = size;
    document.documentElement.style.setProperty('--board-size', size + 'px');
    moveIndicator();
  }
  window.addEventListener('scroll', () => { document.documentElement.classList.toggle('pnp-nav', window.scrollY > 40); }, { passive: true });
  window.addEventListener('resize', () => { resize(); clearTimeout(resize._t); resize._t = setTimeout(logLayout, 400); });

  /** Logs the on-screen geometry (used by the Android emulator test to find the board and Play button). */
  function logLayout() {
    const b = boardEl.getBoundingClientRect();
    const p = $('#playBtn').getBoundingClientRect();
    const center = (sel) => { const r = $(sel).getBoundingClientRect(); return r.width ? [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)] : null; };
    const home = homeOpen() ? { illegal: center('#homeIllegal'), normal: center('#homeNormal') } : null;
    const vis = (sel) => { const el = $(sel); return el && el.offsetParent !== null && !homeOpen() ? center(sel) : null; };
    console.log('IC-LAYOUT ' + JSON.stringify({
      home,
      modes: !homeOpen() && !$('#tab-new').hidden ? { streak: vis('#optMode [data-val=streak]'), online: vis('#optMode [data-val=online]'), bot: vis('#optMode [data-val=bot]') } : null,
      host: vis('#hostBtn'), newtab: vis('.tab[data-tab=new]'), vh: window.innerHeight,
      dpr: window.devicePixelRatio, board: [b.left, b.top, b.width].map(Math.round),
      play: p.width && !homeOpen() ? [Math.round(p.left + p.width / 2), Math.round(p.top + p.height / 2)] : null, scrollY: Math.round(window.scrollY),
    }));
  }

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  // ---------------------------------------------------------------------------
  // Home screen: choose Illegal Chess or Normal Chess
  // ---------------------------------------------------------------------------
  const homeEl = $('#home');
  const homeOpen = () => !homeEl.hidden && !homeEl.classList.contains('leaving');

  function syncHome() {
    for (const v of ['illegal', 'normal']) {
      const card = $(v === 'normal' ? '#homeNormal' : '#homeIllegal');
      const live = G && G.variant === v && G.status === 'playing' && G.mode !== 'puzzle';
      card.classList.toggle('resume', !!live);
      $('.hc-go-label', card).textContent = live ? 'Resume game' : 'Play';
    }
  }

  function showHome() {
    if (homeOpen()) return;
    for (const id of ['#themeDlg', '#rules', '#modal', '#creditsDlg', '#puzzlesDlg', '#learnDlg', '#historyDlg']) closeDialog($(id), true);
    syncHome();
    setTimeout(updateNav, 30);
    homeEl.hidden = false;
    homeEl.classList.remove('leaving');
    document.documentElement.classList.add('at-home');
    if (motionOn()) { homeEl.classList.remove('enter'); void homeEl.offsetWidth; homeEl.classList.add('enter'); }
    setTimeout(logLayout, 700);
  }

  function hideHome() {
    document.documentElement.classList.remove('at-home');
    if (!motionOn()) { homeEl.hidden = true; return; }
    homeEl.classList.add('leaving');
    setTimeout(() => { homeEl.hidden = true; homeEl.classList.remove('leaving'); resize(); }, LITE ? 280 : 520);
  }

  function chooseVariant(v) {
    const resume = G && G.variant === v && G.status === 'playing' && G.mode !== 'puzzle';
    sound('whoosh');
    if (!resume && ON && !(G.mode === 'online' && G.variant === v && G.status === 'over')) {
      if (G.mode === 'online' && G.status === 'playing') ON.room.send('resign', {});
      netLeave();
    }
    if (!resume) {
      settings.variant = v;
      saveSettings();
      syncSettingsUI();
      createGame('idle');
      showTab('new');
      if (v === 'normal') SF.warm();
    }
    hideHome();
    resize();
    setTimeout(logLayout, 800);
    if (!resume && motionOn()) setTimeout(dealIn, 120);
  }

  ['#homeIllegal', '#homeNormal'].forEach((sel) => {
    const card = $(sel);
    card.addEventListener('click', () => chooseVariant(card.dataset.variant));
    // Liquid-glass tilt + specular highlight that follows the finger / mouse.
    card.addEventListener('pointermove', (e) => {
      if (!motionOn()) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      card.style.setProperty('--rx', ((0.5 - y) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((x - 0.5) * 12).toFixed(2) + 'deg');
    });
    card.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
  });
  $$('[data-home]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (b.dataset.home === 'rules') openDialog($('#rules'));
    else go(b.dataset.home);
  }));

  // Floating pieces in the home background.
  (function floaters() {
    const host = $('#homeFloat');
    const types = ['K', 'Q', 'R', 'B', 'N', 'P', 'N', 'Q', 'B', 'R', 'P', 'K'];
    host.innerHTML = types.map((t, i) => {
      const c = i % 2 ? 'b' : 'w';
      const size = 38 + ((i * 37) % 50);
      const left = (i * 83) % 100, top = (i * 47 + 11) % 100;
      return `<i class="floater pc pc-${c}${t.toLowerCase()}" style="--s:${size}px;left:${left}%;top:${top}%;--d:${16 + (i % 5) * 4}s;--dl:${-i * 1.7}s;--r:${(i % 2 ? -1 : 1) * (12 + i * 3)}deg"></i>`;
    }).join('');
  })();

  // ===========================================================================
  // Puzzles, Learn (tutorial) and History  (v2.2)
  // ===========================================================================
  const PZ_KEY = 'illegalchess-puzzles', LEARN_KEY = 'illegalchess-learn', HIST_KEY = 'illegalchess-history';
  const loadJ = (k, d) => { try { return { ...d, ...(JSON.parse(localStorage.getItem(k) || 'null') || {}) }; } catch (_) { return { ...d }; } };
  const saveJ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* full */ } };
  const pzStats = loadJ(PZ_KEY, { rating: 1000, games: 0, solved: 0, failed: 0, streak: 0, best: 0, rushBest: 0, done: [], theme: 'all', diff: 0, daily: '' });
  const learn = loadJ(LEARN_KEY, { done: [] });
  let history = [];
  try { history = JSON.parse(localStorage.getItem(HIST_KEY) || '[]') || []; } catch (_) { history = []; }
  let PUZZLES = null, pzLoading = null;
  const LESSONS = window.ICLessons || [];
  const THEMES = [
    ['all', 'All'], ['mateIn1', 'Mate in 1'], ['mateIn2', 'Mate in 2'], ['mateIn3', 'Mate in 3+'], ['fork', 'Fork'], ['pin', 'Pin'],
    ['skewer', 'Skewer'], ['sacrifice', 'Sacrifice'], ['discoveredAttack', 'Discovered attack'], ['hangingPiece', 'Hanging piece'],
    ['deflection', 'Deflection'], ['backRankMate', 'Back rank'], ['advancedPawn', 'Pawn push'], ['endgame', 'Endgame'],
    ['middlegame', 'Middlegame'], ['opening', 'Opening'], ['defensiveMove', 'Defence'], ['quietMove', 'Quiet move'],
  ];
  const THEME_NAME = Object.fromEntries(THEMES);
  const niceTheme = (t) => THEME_NAME[t] || t.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

  function loadPuzzles() {
    if (PUZZLES) return Promise.resolve(PUZZLES);
    if (!pzLoading) pzLoading = fetch('data/puzzles.json').then((r) => r.json()).then((d) => (PUZZLES = d)).catch((e) => { pzLoading = null; throw e; });
    return pzLoading;
  }

  // --- Scripted positions (shared by puzzles and lessons) ---------------------
  function startScripted(o) {
    for (const id of ['#puzzlesDlg', '#learnDlg', '#historyDlg', '#themeDlg', '#creditsDlg', '#modal']) closeDialog($(id), true);
    if (homeOpen()) hideHome();
    if (ON) { try { netLeave(); } catch (_) { /* ignore */ } }
    const turn = o.fen.split(' ')[1];
    const human = o.autoFirst ? other(turn) : turn;
    createGame('playing', { mode: 'puzzle', fen: o.fen, variant: o.variant || 'normal', human, time: 0 });
    PZ = { ...o, i: 0, failed: false, hints: 0, busy: false, auto: false, state: 'play', tries: o.tries || 0, used: 0, msg: '' };
    document.documentElement.classList.add('pz');
    document.documentElement.classList.toggle('pz-lesson', o.kind === 'lesson');
    document.documentElement.dataset.variant = G.variant;
    $('#variantName').textContent = o.kind === 'lesson' ? 'Learn' : 'Puzzles';
    $('#variantSub').textContent = o.kind === 'lesson' ? (o.variant === 'illegal' ? 'Illegal Chess lesson' : 'Chess lesson') : 'Tap to go home';
    showTab('moves');
    renderAll(false);
    if (motionOn()) dealIn();
    pzRender();
    if (o.autoFirst) { PZ.busy = true; setTimeout(pzOpp, 900); }
    updateNav();
  }

  function pzOpp() {
    if (!PZ || G.mode !== 'puzzle' || PZ.i >= (PZ.sol || []).length) return;
    const u = PZ.sol[PZ.i];
    PZ.auto = true;
    if (!isLive()) G.view = G.positions.length - 1;
    makeMove(sqIdx(u.slice(0, 2)), sqIdx(u.slice(2, 4)), u[4] || null);
    PZ.auto = false;
    PZ.i++;
    PZ.busy = false;
    if (PZ.i >= PZ.sol.length) pzSolved(); else { renderCoach(); pzRender(); }
  }

  const uciOf = (from, to, promo) => sqName(from) + sqName(to) + (promo || '');

  /** Called before a human move is made. Returns false to refuse it (the piece snaps back). */
  function pzAccept(from, to, promo) {
    if (PZ.state === 'solved' || PZ.state === 'done' || G.turn !== G.human) return false;
    const u = uciOf(from, to, promo);
    const goal = PZ.goal;
    if (G.variant === 'normal') {
      let ok = false;
      if (PZ.sol && PZ.i < PZ.sol.length) {
        const exp = PZ.sol[PZ.i];
        ok = u === exp || (PZ.anyPromo && u.slice(0, 4) === exp.slice(0, 4));
        // Any checkmate is a correct last move, even if it is not the stored one.
        if (!ok && PZ.i === PZ.sol.length - 1) {
          try { const c = new window.Chess(G.chess.fen()); c.move({ from: sqName(from), to: sqName(to), promotion: promo || 'q' }); ok = c.isCheckmate(); } catch (_) { ok = false; }
        }
      } else if (goal === 'check' || goal === 'mate') {
        try { const c = new window.Chess(G.chess.fen()); c.move({ from: sqName(from), to: sqName(to), promotion: promo || 'q' }); ok = goal === 'mate' ? c.isCheckmate() : c.inCheck(); } catch (_) { ok = false; }
      }
      if (!ok) { pzWrong(from, goal === 'mate' && G.chess ? 'That is not checkmate. The king can still escape or something can block.' : goal === 'check' ? 'That move does not attack the king.' : ''); return false; }
      if (PZ.sol && PZ.i < PZ.sol.length) PZ.i++;
      PZ.busy = true;
      setTimeout(() => {
        if (!PZ) return;
        if (!PZ.sol || PZ.i >= PZ.sol.length) { pzSolved(); return; }
        PZ.state = 'good'; renderCoach(); pzRender();
        setTimeout(pzOpp, 520);
      }, 0);
      return true;
    }
    // Illegal Chess lessons: any reachable move is allowed; the goal is checked afterwards.
    if (PZ.sol && PZ.i < PZ.sol.length) {
      if (u !== PZ.sol[PZ.i]) { pzWrong(from); return false; }
      PZ.i++;
    }
    PZ.used++;
    PZ.busy = true;
    setTimeout(() => {
      if (!PZ) return;
      const m = G.moves[G.moves.length - 1];
      const won = m && m.kingCapture && m.captured.color !== m.color;
      const lost = m && m.kingCapture && m.captured.color === m.color;
      if (won || (goal === 'promote' && m && m.promo)) { pzSolved(); return; }
      if (lost) { pzFail('You captured your own king. That loses instantly!'); return; }
      if (PZ.sol && PZ.i < PZ.sol.length) { setTimeout(pzOpp, 520); return; }
      if (PZ.used >= (PZ.tries || 1)) { pzFail(goal === 'promote' ? 'Not promoted yet. Reach the far rank with the pawn.' : 'The king is still standing. Look for an empty straight line.'); return; }
      // Black passes in lessons so you can finish the idea.
      G.turn = G.human; PZ.busy = false; PZ.state = 'good'; PZ.msg = 'Good. Now finish it!';
      renderAll(true); pzRender();
    }, 0);
    return true;
  }

  function pzWrong(from, why) {
    const first = !PZ.failed;
    PZ.failed = true;
    PZ.state = 'wrong';
    PZ.msg = why || (PZ.kind === 'puzzle' ? 'Not the best move. Try again!' : 'Not quite. Read the hint and try again.');
    sound('nope'); haptic('error');
    const p = G.board[from];
    const el = p && pieceEls.get(p.id);
    if (el && motionOn()) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
    selected = null;
    setTimeout(() => { renderPieces(true); updateSquares(); }, 0);
    if (PZ.kind === 'puzzle' && first) pzRate(false);
    if (PZ.rush) { PZ.rush.strikes++; if (PZ.rush.strikes >= 3) { rushEnd(); return; } }
    renderCoach(); pzRender();
  }

  function pzFail(msg) {
    PZ.state = 'wrong'; PZ.msg = msg; PZ.failed = true;
    sound('nope');
    renderCoach(); pzRender();
    PZ.busy = true;
    const cur = PZ;
    setTimeout(() => { if (PZ === cur) pzRetry(); }, 1600);
  }

  function pzSolved() {
    PZ.state = 'solved';
    PZ.busy = true;
    G.status = 'over';
    selected = null;
    if (PZ.kind === 'puzzle') {
      if (!PZ.failed && !PZ.shown) pzRate(true);
      if (PZ.rush) { PZ.rush.score++; sound('solve'); }
    } else if (PZ.kind === 'lesson') {
      if (!learn.done.includes(PZ.lid)) { learn.done.push(PZ.lid); saveJ(LEARN_KEY, learn); }
      if (learn.done.length === LESSONS.length) setTimeout(() => unlock('scholar'), 900);
    }
    sound('solve'); haptic('heavy');
    const last = G.moves[G.moves.length - 1];
    if (last && motionOn()) { burst(last.to, clsColor('great'), 22, 1.3); shock(last.to, clsColor('great')); }
    if (motionOn() && !PZ.rush) setTimeout(confetti, 250);
    renderAll(true); pzRender();
    if (PZ.rush) { const cur = PZ; setTimeout(() => { if (PZ === cur) rushNext(); }, 700); }
  }

  function pzRate(win) {
    const k = pzStats.games < 20 ? 60 : 28;
    const exp = 1 / (1 + Math.pow(10, ((PZ.rating || 1200) - pzStats.rating) / 400));
    const delta = Math.round(k * ((win ? 1 : 0) - exp));
    if (PZ.rush) return;
    pzStats.rating = Math.max(400, pzStats.rating + delta);
    pzStats.games++;
    if (win) { pzStats.solved++; pzStats.streak++; pzStats.best = Math.max(pzStats.best, pzStats.streak); if (pzStats.solved >= 10) setTimeout(() => unlock('puzzle10'), 900); if (pzStats.rating >= 1500) setTimeout(() => unlock('puzzle1500'), 1200); }
    else { pzStats.failed++; pzStats.streak = 0; }
    if (!pzStats.done.includes(PZ.id)) { pzStats.done.push(PZ.id); if (pzStats.done.length > 4000) pzStats.done.splice(0, 1000); }
    PZ.delta = delta;
    saveJ(PZ_KEY, pzStats);
  }

  function pzCoach() {
    const side = G.human === 'w' ? 'White' : 'Black';
    let title, text, cls = null, best = '';
    if (PZ.kind === 'lesson') {
      title = `<span class="pz-chip">${esc(PZ.ch)}</span> ${esc(PZ.title)}`;
      text = esc(PZ.text);
      if (PZ.state === 'solved') { cls = 'great'; title = 'Lesson complete!'; text = esc(PZ.ok || 'Well done.'); }
      else if (PZ.state === 'wrong') { cls = 'miss'; text = `${esc(PZ.msg)}<br><span class="dim">${esc(PZ.text)}</span>`; }
      else if (PZ.state === 'good') { cls = 'good'; text = esc(PZ.msg || 'Correct! Keep going.'); }
    } else {
      const themes = (PZ.themes || '').split(' ').filter((t) => THEME_NAME[t] && t !== 'all').slice(0, 3).map(niceTheme);
      title = PZ.rush ? `Puzzle Rush <span class="dim">· ${PZ.rush.score} solved</span>` : PZ.daily ? 'Daily puzzle' : `Puzzle <span class="dim">· ${PZ.rating}</span>`;
      text = PZ.busy && PZ.state === 'play' ? 'Watch the opponent’s move…' : `Find the best move for <b>${side}</b>.`;
      if (PZ.state === 'good') { cls = 'good'; text = 'Best move! Keep going.'; }
      else if (PZ.state === 'wrong') { cls = 'miss'; text = esc(PZ.msg); }
      else if (PZ.state === 'solved') {
        cls = 'great'; title = PZ.failed || PZ.shown ? 'Solved (with help)' : 'Solved!';
        text = PZ.delta != null && !PZ.rush ? `Rating ${Math.round(pzStats.rating)} <b class="${PZ.delta >= 0 ? 'pz-up' : 'pz-down'}">${PZ.delta >= 0 ? '+' : ''}${PZ.delta}</b>` : 'Nice.';
      }
      if (themes.length && !PZ.rush) best = themes.map((t) => `<span class="pz-chip">${esc(t)}</span>`).join(' ');
    }
    setCoach(cls, title, text, best, 'img/bots/coach.svg');
  }

  function pzRender() {
    const bar = $('#pzBar');
    if (!bar) return;
    bar.hidden = !PZ;
    if (!PZ) return;
    const done = PZ.state === 'solved';
    $('#pzHint').hidden = done || !!PZ.rush;
    $('#pzShow').hidden = done || !!PZ.rush || PZ.kind === 'lesson' && !PZ.sol;
    $('#pzRetry').hidden = !!PZ.rush;
    $('#pzNext').hidden = !!PZ.rush && !done;
    const nl = PZ.kind === 'lesson' ? LESSONS.findIndex((l) => l.id === PZ.lid) + 1 : -1;
    $('#pzNextLabel').textContent = PZ.kind === 'lesson' ? (nl < LESSONS.length ? 'Next lesson' : 'Finish') : done ? 'Next puzzle' : 'Skip';
    let meta = '';
    if (PZ.kind === 'lesson') meta = `Lesson ${nl} of ${LESSONS.length}`;
    else if (PZ.rush) meta = `<b id="rushClock">${fmtRush()}</b> · ${'✕'.repeat(PZ.rush.strikes)}${'○'.repeat(3 - PZ.rush.strikes)}`;
    else meta = `Your rating <b>${Math.round(pzStats.rating)}</b> · streak ${pzStats.streak}`;
    $('#pzMeta').innerHTML = meta;
    $('#pzBadge').textContent = PZ.kind === 'lesson' ? 'Learn' : PZ.rush ? 'Rush' : 'Puzzle';
  }

  function pzHint() {
    if (!PZ || PZ.state === 'solved') return;
    PZ.hints++;
    if (PZ.kind === 'puzzle' && !PZ.failed) { pzRate(false); PZ.failed = true; }
    let from = -1;
    if (PZ.sol && PZ.i < PZ.sol.length) from = sqIdx(PZ.sol[PZ.i].slice(0, 2));
    else if (G.variant === 'normal' && PZ.goal) {
      for (const mv of G.chess.moves({ verbose: true })) {
        const c = new window.Chess(G.chess.fen()); c.move(mv);
        if (PZ.goal === 'mate' ? c.isCheckmate() : c.inCheck()) { from = sqIdx(mv.from); break; }
      }
    } else if (PZ.goal === 'king' || PZ.goal === 'promote') {
      const k = E.findKing(G.board, other(G.human));
      for (let sq = 0; sq < 64 && from < 0; sq++) {
        const p = G.board[sq];
        if (!p || p.color !== G.human) continue;
        if (PZ.goal === 'king' ? canMove(sq, k) : p.type === 'p') from = sq;
      }
    }
    if (from < 0) { snackbar('Think about which piece can reach the target.'); return; }
    selected = from;
    updateSquares();
    const s = squareEls[from];
    if (s && motionOn()) { s.classList.remove('check-flash'); void s.offsetWidth; s.classList.add('check-flash'); }
    snackbar(PZ.kind === 'lesson' ? 'Move the highlighted piece.' : 'Hint: this piece. (Hints count as a miss.)');
  }

  function pzShow() {
    if (!PZ || !PZ.sol || PZ.state === 'solved') return;
    if (PZ.kind === 'puzzle' && !PZ.failed) { pzRate(false); PZ.failed = true; }
    PZ.shown = true;
    PZ.busy = true;
    const cur = PZ;
    const step = () => {
      if (PZ !== cur) return;
      if (PZ.i >= PZ.sol.length) { pzSolved(); return; }
      const u = PZ.sol[PZ.i];
      PZ.auto = true;
      if (!isLive()) G.view = G.positions.length - 1;
      makeMove(sqIdx(u.slice(0, 2)), sqIdx(u.slice(2, 4)), u[4] || null);
      PZ.auto = false;
      PZ.i++;
      setTimeout(step, 700);
    };
    step();
  }

  function pzRetry() {
    if (!PZ) return;
    const o = { ...PZ };
    ['i', 'failed', 'hints', 'busy', 'auto', 'state', 'used', 'msg', 'delta', 'shown'].forEach((k) => delete o[k]);
    const keepFail = PZ.failed;
    startScripted(o);
    if (PZ.kind === 'puzzle') PZ.failed = keepFail; // a retry does not earn rating back
  }

  function pzNext() {
    if (!PZ) return;
    if (PZ.kind === 'lesson') {
      const i = LESSONS.findIndex((l) => l.id === PZ.lid) + 1;
      if (i < LESSONS.length) startLesson(i); else { openPage('learn'); snackbar('Tutorial complete. You are ready!'); }
      return;
    }
    if (PZ.state !== 'solved' && !PZ.failed && !PZ.rush) pzRate(false);
    startPuzzle();
  }

  function pickPuzzle(target, theme) {
    const done = new Set(pzStats.done);
    const ok = (p) => !done.has(p[0]) && (theme === 'all' || (theme === 'mateIn3' ? /mateIn[345]/.test(p[4]) : p[4].split(' ').includes(theme)));
    for (const w of [100, 200, 400, 800, 3000]) {
      const pool = PUZZLES.filter((p) => Math.abs(p[3] - target) <= w && ok(p));
      if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
    }
    return PUZZLES[Math.floor(Math.random() * PUZZLES.length)];
  }

  function startPuzzle(fixed, extra) {
    loadPuzzles().then(() => {
      const target = pzStats.rating + (pzStats.diff || 0);
      const p = fixed || pickPuzzle(target, pzStats.theme || 'all');
      startScripted({ kind: 'puzzle', id: p[0], fen: p[1], sol: p[2].split(' '), rating: p[3], themes: p[4], autoFirst: true, variant: 'normal', ...(extra || {}) });
    }).catch(() => snackbar('Could not load the puzzle pack.'));
  }

  function startDaily() {
    loadPuzzles().then(() => {
      const d = new Date();
      const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const pool = PUZZLES.filter((p) => p[3] >= 1200 && p[3] <= 1900);
      startPuzzle(pool[h % pool.length], { daily: true });
    });
  }

  // --- Puzzle Rush: 3 minutes, 3 strikes, puzzles get harder ---
  let rushTimer = null;
  const fmtRush = () => { if (!PZ || !PZ.rush) return ''; const s = Math.max(0, Math.ceil((PZ.rush.end - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function startRush() {
    loadPuzzles().then(() => {
      const rush = { end: Date.now() + 180000, score: 0, strikes: 0, level: 600 };
      rushNext(rush);
      clearInterval(rushTimer);
      rushTimer = setInterval(() => {
        if (!PZ || !PZ.rush) { clearInterval(rushTimer); return; }
        const c = $('#rushClock'); if (c) c.textContent = fmtRush();
        if (Date.now() >= PZ.rush.end) rushEnd();
      }, 250);
    });
  }
  function rushNext(r) {
    const rush = r || PZ.rush;
    if (!r) rush.level += 90;
    const pool = PUZZLES.filter((p) => Math.abs(p[3] - rush.level) < 120 && p[2].split(' ').length <= 6);
    const p = pool[Math.floor(Math.random() * pool.length)] || PUZZLES[0];
    startScripted({ kind: 'puzzle', id: p[0], fen: p[1], sol: p[2].split(' '), rating: p[3], themes: p[4], autoFirst: true, variant: 'normal', rush });
  }
  function rushEnd() {
    clearInterval(rushTimer);
    if (!PZ || !PZ.rush) return;
    const score = PZ.rush.score;
    const best = score > pzStats.rushBest;
    if (best) { pzStats.rushBest = score; saveJ(PZ_KEY, pzStats); }
    PZ.rush = null;
    PZ.state = 'solved'; PZ.busy = true; G.status = 'over';
    setCoach('great', `Rush over: ${score} solved`, best ? 'New personal best!' : `Best: ${pzStats.rushBest}`, '', 'img/bots/coach.svg');
    sound(best ? 'streak' : 'end');
    if (best && motionOn()) confetti();
    pzRender();
    $('#pzNextLabel').textContent = 'Puzzles';
    $('#pzNext').hidden = false;
    PZ.kind = 'rush-over';
  }

  function startLesson(i) {
    const l = LESSONS[i];
    if (!l) return;
    startScripted({ kind: 'lesson', lid: l.id, ch: l.ch, title: l.title, text: l.text, ok: l.ok, fen: l.fen, sol: l.sol || null, goal: l.goal || null, tries: l.tries || 0, anyPromo: !!l.anyPromo, autoFirst: !!l.autoFirst, variant: l.variant || 'normal' });
  }

  $('#pzHint').addEventListener('click', pzHint);
  $('#pzShow').addEventListener('click', pzShow);
  $('#pzRetry').addEventListener('click', pzRetry);
  $('#pzNext').addEventListener('click', () => { if (PZ && PZ.kind === 'rush-over') { openPage('puzzles'); return; } pzNext(); });

  // --- History ---------------------------------------------------------------
  const encBoard = (b) => b.map((p) => (p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '.')).join('');
  function saveHistory(winner) {
    if (!G || G.mode === 'puzzle' || G.moves.length < 2) return;
    const res = !winner ? 'draw' : G.mode === 'local' ? winner : winner === G.human ? 'win' : 'loss';
    const opp = G.mode === 'bot' ? G.bot.name : G.mode === 'online' ? (ON ? ON.oppName : 'Friend') : 'Pass & Play';
    const e = {
      t: Date.now(), v: G.variant, mode: G.mode, opp, human: G.human, res, reason: (G.over && G.over.reason) || '',
      level: G.mode === 'bot' ? G.level : null,
      sans: G.moves.map((m) => m.sanRaw || ((m.san.fig ? m.san.fig.toUpperCase() : '') + m.san.text)),
      cls: G.moves.map((m) => (m.review && m.review.cls) || ''),
      pos: G.positions.slice(0, 400).map(encBoard),
      pgn: G.chess ? G.chess.pgn() : null,
    };
    history.unshift(e);
    if (history.length > 40) history.length = 40;
    saveJ(HIST_KEY, history);
  }

  let HV = null; // history viewer { g, i, timer }
  function renderHistory() {
    const list = $('#histList');
    const w = history.filter((g) => g.res === 'win').length, l = history.filter((g) => g.res === 'loss').length, d = history.filter((g) => g.res === 'draw').length;
    $('#histStats').innerHTML = [['Games', history.length], ['Won', w], ['Lost', l], ['Drawn', d], ['Win rate', history.length ? Math.round((w / Math.max(1, w + l + d)) * 100) + '%' : '–']]
      .map(([k, v]) => `<div class="st"><b>${v}</b><small>${k}</small></div>`).join('');
    if (!history.length) { list.innerHTML = '<div class="empty-note">No games yet. Finished games show up here so you can replay them move by move.</div>'; return; }
    list.innerHTML = history.map((g, i) => {
      const lbl = g.res === 'win' ? 'Won' : g.res === 'loss' ? 'Lost' : g.res === 'draw' ? 'Draw' : (g.res === 'w' ? 'White won' : 'Black won');
      const dt = new Date(g.t);
      return `<button class="hist-item rip" data-i="${i}"><span class="hi-res r-${g.res}">${lbl}</span><span class="hi-text"><b>${esc(g.opp)}${g.level ? ` <span class="dim">· lvl ${g.level}</span>` : ''}</b><small>${g.v === 'normal' ? 'Normal' : 'Illegal'} · ${g.sans.length} moves · ${esc(g.reason)} · ${dt.toLocaleDateString()} ${dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></span><svg class="ic"><use href="#i-next"/></svg></button>`;
    }).join('');
  }
  function openViewer(i) {
    const g = history[i];
    if (!g) return;
    HV = { g, i: g.pos.length - 1, idx: i, timer: null };
    $('#histViewer').hidden = false;
    $('#histListWrap').hidden = true;
    $('#hvTitle').textContent = `${g.opp} · ${g.v === 'normal' ? 'Normal' : 'Illegal'} chess`;
    $('#hvPgn').hidden = !g.pgn;
    const flip = g.mode !== 'local' && g.human === 'b';
    $('#hvBoard').classList.toggle('flip', flip);
    $('#hvMoves').innerHTML = g.sans.map((s, k) => `${k % 2 === 0 ? `<span class="hv-n">${k / 2 + 1}.</span>` : ''}<button class="hv-m" data-k="${k + 1}">${esc(s)}</button>`).join(' ');
    hvShow();
  }
  function hvShow() {
    const g = HV.g, b = g.pos[HV.i] || '';
    const flip = $('#hvBoard').classList.contains('flip');
    let html = '';
    for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) {
      const rr = flip ? 7 - r : r, ff = flip ? 7 - f : f;
      const sq = rr * 8 + ff, ch = b[sq];
      const dark = (rr + ff) % 2 === 0;
      const prev = HV.i > 0 ? g.pos[HV.i - 1][sq] : ch;
      const hl = HV.i > 0 && prev !== ch;
      html += `<div class="hv-sq${dark ? ' dark' : ''}${hl ? ' hl' : ''}">${ch && ch !== '.' ? pc(ch === ch.toUpperCase() ? 'w' : 'b', ch.toLowerCase()) : ''}</div>`;
    }
    $('#hvBoard').innerHTML = html;
    $('#hvPos').textContent = HV.i === 0 ? 'Start' : `Move ${HV.i} / ${g.pos.length - 1}`;
    $('#hvRange').max = g.pos.length - 1;
    $('#hvRange').value = HV.i;
    $$('#hvMoves .hv-m').forEach((m) => m.classList.toggle('on', Number(m.dataset.k) === HV.i));
    const on = $('#hvMoves .hv-m.on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function hvGo(i) { if (!HV) return; HV.i = Math.max(0, Math.min(HV.g.pos.length - 1, i)); hvShow(); }
  function hvPlay() {
    if (!HV) return;
    if (HV.timer) { clearInterval(HV.timer); HV.timer = null; $('#hvPlay use').setAttribute('href', '#i-play'); return; }
    if (HV.i >= HV.g.pos.length - 1) HV.i = 0;
    $('#hvPlay use').setAttribute('href', '#i-flag');
    HV.timer = setInterval(() => { if (!HV || HV.i >= HV.g.pos.length - 1) { hvPlay(); return; } hvGo(HV.i + 1); sound('move'); }, 750);
  }
  function closeViewer() { if (HV && HV.timer) clearInterval(HV.timer); HV = null; $('#histViewer').hidden = true; $('#histListWrap').hidden = false; renderHistory(); }
  $('#histList').addEventListener('click', (e) => { const b = e.target.closest('.hist-item'); if (b) openViewer(Number(b.dataset.i)); });
  $('#hvBack').addEventListener('click', closeViewer);
  $('#hvFirst').addEventListener('click', () => hvGo(0));
  $('#hvPrev').addEventListener('click', () => hvGo(HV.i - 1));
  $('#hvNext').addEventListener('click', () => hvGo(HV.i + 1));
  $('#hvLast').addEventListener('click', () => hvGo(1e9));
  $('#hvPlay').addEventListener('click', hvPlay);
  $('#hvRange').addEventListener('input', (e) => hvGo(Number(e.target.value)));
  $('#hvMoves').addEventListener('click', (e) => { const m = e.target.closest('.hv-m'); if (m) hvGo(Number(m.dataset.k)); });
  $('#hvPgn').addEventListener('click', () => {
    const t = HV && HV.g.pgn;
    if (!t) return;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => snackbar('PGN copied. Paste it into lichess or any chess app.'), () => snackbar('Could not copy.'));
  });
  $('#hvCopy').addEventListener('click', () => {
    if (!HV) return;
    const t = HV.g.sans.map((s, k) => (k % 2 === 0 ? `${k / 2 + 1}. ` : '') + s).join(' ');
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => snackbar('Moves copied.'), () => snackbar('Could not copy.'));
  });
  $('#hvDelete').addEventListener('click', () => { if (!HV) return; history.splice(HV.idx, 1); saveJ(HIST_KEY, history); closeViewer(); snackbar('Game deleted.'); });
  $('#histClear').addEventListener('click', () => { if (!history.length) return; if (!$('#histClear').classList.contains('armed')) { $('#histClear').classList.add('armed'); $('#histClearLabel').textContent = 'Tap again to clear'; setTimeout(() => { $('#histClear').classList.remove('armed'); $('#histClearLabel').textContent = 'Clear history'; }, 2500); return; } history = []; saveJ(HIST_KEY, history); renderHistory(); });

  // --- Pages -------------------------------------------------------------------
  function renderPuzzlesPage() {
    $('#pzRating').textContent = Math.round(pzStats.rating);
    const acc = pzStats.games ? Math.round((pzStats.solved / pzStats.games) * 100) + '%' : '–';
    $('#pzStatGrid').innerHTML = [['Solved', pzStats.solved], ['Streak', pzStats.streak], ['Best streak', pzStats.best], ['Accuracy', acc], ['Rush best', pzStats.rushBest]]
      .map(([k, v]) => `<div class="st"><b>${v}</b><small>${k}</small></div>`).join('');
    $('#pzThemes').innerHTML = THEMES.map(([id, n]) => `<button class="chip rip${(pzStats.theme || 'all') === id ? ' on' : ''}" data-val="${id}">${n}</button>`).join('');
    $$('#pzDiff button').forEach((b) => b.classList.toggle('on', Number(b.dataset.val) === (pzStats.diff || 0)));
    $('#pzCount').textContent = PUZZLES ? PUZZLES.length.toLocaleString() : '10,000+';
  }
  function renderLearnPage() {
    const done = new Set(learn.done);
    $('#learnProg').style.setProperty('--p', (done.size / LESSONS.length * 100).toFixed(1) + '%');
    $('#learnProgText').textContent = `${done.size} of ${LESSONS.length} lessons done`;
    let html = '', ch = '';
    LESSONS.forEach((l, i) => {
      if (l.ch !== ch) { if (ch) html += '</div>'; ch = l.ch; html += `<div class="set-title learn-ch">${esc(ch)}</div><div class="learn-grid">`; }
      const c = l.variant === 'illegal' ? 'b' : 'w';
      html += `<button class="lesson rip${done.has(l.id) ? ' done' : ''}${l.variant === 'illegal' ? ' ill' : ''}" data-i="${i}"><span class="ls-ic">${pc(c, l.icon.toLowerCase())}</span><span class="ls-t"><b>${esc(l.title)}</b><small>${done.has(l.id) ? 'Done' : 'Lesson ' + (i + 1)}</small></span>${done.has(l.id) ? `<span class="ls-ok">${icon('check')}</span>` : ''}</button>`;
    });
    $('#learnList').innerHTML = html + '</div>';
  }
  function openPage(k) {
    if (k === 'puzzles') { renderPuzzlesPage(); loadPuzzles().then(renderPuzzlesPage, () => {}); }
    if (k === 'learn') renderLearnPage();
    if (k === 'history') closeViewer();
    openDialog($('#' + k + 'Dlg'));
    setTimeout(() => window.LiquidGlass && LiquidGlass.refresh(), 60);
  }
  $('#pzThemes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; pzStats.theme = b.dataset.val; saveJ(PZ_KEY, pzStats); renderPuzzlesPage(); });
  $('#pzDiff').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; pzStats.diff = Number(b.dataset.val); saveJ(PZ_KEY, pzStats); renderPuzzlesPage(); });
  $('#pzStart').addEventListener('click', () => startPuzzle());
  $('#pzDaily').addEventListener('click', startDaily);
  $('#pzRush').addEventListener('click', startRush);
  $('#learnList').addEventListener('click', (e) => { const b = e.target.closest('.lesson'); if (b) startLesson(Number(b.dataset.i)); });
  $('#learnGo').addEventListener('click', () => { const done = new Set(learn.done); const i = LESSONS.findIndex((l) => !done.has(l.id)); startLesson(i < 0 ? 0 : i); });
  for (const k of ['puzzles', 'learn', 'history']) $(`#${k}Close`).addEventListener('click', () => { closeDialog($(`#${k}Dlg`)); setTimeout(updateNav, 220); });

  // --- Sound packs ---------------------------------------------------------------
  function syncPackUI() { $$('#optPack button').forEach((b) => b.classList.toggle('on', b.dataset.val === settings.pack)); }
  $('#optPack').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    settings.pack = b.dataset.val;
    saveSettings();
    syncPackUI();
    const was = settings.sound; settings.sound = true;
    sound('move'); setTimeout(() => sound('capture'), 260); setTimeout(() => sound('check'), 560);
    settings.sound = was;
  });
  syncPackUI();

  if (CUS()) CUS().init({ openDialog, closeDialog, snackbar, haptic, onChange: customChanged, onClose: () => { setTimeout(() => typeof updateNav === 'function' && updateNav(), 230); if (G && G.status === 'playing') renderAll(true); } });
  customChanged();
  { const pe = $('#optPieceEd'); if (pe) pe.addEventListener('click', () => openPieceEditor()); }

  applyPieceSet();
  resize();
  syncSettingsUI();
  createGame('idle');
  showHome();
  requestAnimationFrame(moveIndicator);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveIndicator);
  setTimeout(logLayout, 800);
  console.log('IllegalChess ready ' + window.innerWidth + 'x' + window.innerHeight + ' lite=' + LITE + ' cores=' + navigator.hardwareConcurrency + ' mem=' + navigator.deviceMemory + ' t=' + Math.round(performance.now()));
  // Startup diagnostics for the Android UI test: report long main-thread tasks during the first 30 s.
  if (window.AndroidBridge) {
    try {
      const po = new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.duration > 200) console.log('IC-LONGTASK ' + Math.round(e.startTime) + ' ' + Math.round(e.duration) + 'ms'); }));
      po.observe({ entryTypes: ['longtask'] });
      setTimeout(() => po.disconnect(), 30000);
    } catch (_) { /* unsupported */ }
    let f = 0; const t0 = performance.now();
    const tick = () => { f++; if (performance.now() - t0 < 12000) requestAnimationFrame(tick); else console.log('IC-FRAMES ' + f + ' in 12s'); };
    requestAnimationFrame(tick);
  }
  // Tell the Android wrapper to drop its native splash once the first frame is on screen.
  setTimeout(updateNav, 60);
  requestAnimationFrame(() => requestAnimationFrame(() => { try { window.AndroidBridge && AndroidBridge.ready && AndroidBridge.ready(); } catch (e) {} }));

  // Exposed for debugging, tests and the Android app's back button.
  const api = {
    get state() { return G; },
    power: (kind, sq) => runPower(kind, sq),
    _plan: (kind, sq, color) => planPower(kind, sq, color || G.turn, G.board),
    _odds: (c, w) => { if (c != null) CLASH_ODDS = c; if (w != null) WIPE_ODDS = w; },
    move: (from, to, promo) => makeMove(from, to, promo || null),
    _can: (from, to) => canMove(from, to),
    _botPower: (c) => { const t = performance.now(); const r = botPowerPlan(c || G.turn); return r && { kind: r.kind, sq: r.sq, sc: r.sc, ms: Math.round(performance.now() - t) }; },
    _undo: () => undo(),
    start: startGame,
    home: () => showHome(),
    choose: (v) => chooseVariant(v),
    undo,
    logLayout,
    puzzle: (i) => startPuzzle(i),
    lesson: (i) => startLesson(i),
    get pz() { return PZ; },
    spawn: (type, to) => makeSpawn(type, to),
    spawnPlan: (c) => botSpawnPlan(c || G.turn),
    back() {
      if (promoPending) { cancelPromo(); return true; }
      if (window.ICGames && ICGames.back()) return true;
      for (const id of ['#themeDlg', '#creditsDlg', '#puzzlesDlg', '#learnDlg', '#historyDlg', '#rules', '#modal']) if (!$(id).hidden && !$(id).classList.contains('closing')) { closeDialog($(id)); return true; }
      if (selected !== null) { selected = null; updateSquares(); return true; }
      if (!isLive()) { setView(G.positions.length - 1); return true; }
      if (homeOpen()) return false;
      if ($('#tab-new').hidden && G.status !== 'playing') { showTab('new'); return true; }
      showHome();
      return true;
    },
  };
  window.IllegalChess = api;
  // Re-log tap targets after scrolling (the Android UI test reads them from logcat).
  let scrollLogT;
  window.addEventListener('scroll', () => { clearTimeout(scrollLogT); scrollLogT = setTimeout(logLayout, 500); }, { passive: true });
})();
