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
  ];
  const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
  const EASE_DECEL = 'cubic-bezier(0.05, 0.7, 0.1, 1)';
  const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  const sqName = (sq) => FILES[sq % 8] + (Math.floor(sq / 8) + 1);
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const pc = (c, t, cls = '') => `<i class="pc pc-${c}${t}${cls ? ' ' + cls : ''}"></i>`;
  const icon = (id) => `<svg class="ic"><use href="#i-${id}"/></svg>`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const motionOn = () => !T || T.motion;
  // Fewer particles on weak hardware (low-end phones, software-rendered emulators).
  // Graphics: Budget (static, no blur) / Balanced / Ultra, or Auto (Budget on weak hardware). Set by theme.js.
  let LITE = document.documentElement.classList.contains('lite');
  let FX = LITE ? 0.45 : document.documentElement.classList.contains('ultra') ? 1.15 : 1;
  const clsColor = (k) => (T && T.classColor(k)) || E.CLASSES[k].color;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------------------------------------------------------------------------
  // Settings (persisted)
  // ---------------------------------------------------------------------------
  const SETTINGS_VERSION = 3;
  const DEFAULTS = {
    v: SETTINGS_VERSION, mode: 'bot', bot: 'chaos', level: 3, color: 'w', time: 600,
    turns: true, friendly: true, knights: false, hints: true, sound: true, coach: true, set: 'fresca',
    variant: 'illegal', nbot: 'stockfish', nlevel: 5, trash: true, trashLevel: 'middle', voice: true, haptics: true, name: '',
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
  const saveSettings = () => { try { localStorage.setItem('illegalchess-settings', JSON.stringify(settings)); } catch (_) { /* ignore */ } };
  // Online games use the host's house rules on both devices.
  const rules = () => (G && G.rulesO ? G.rulesO : { friendly: !!settings.friendly, knightJump: !!settings.knights });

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

  function createGame(status, o = {}) {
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
    const board = initialBoard();
    const normal = sNormal();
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
      turn: 'w',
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
      G.chess = new window.Chess();
      G.evals = new Map(); // FEN -> white-POV evaluation (or a pending Promise)
      G.legal = legalMap();
    }
    selected = null;
    drag = null;
    promoPending = null;
    marks.clear();
    arrows = [];
    flipped = (G.mode === 'bot' || G.mode === 'online') && human === 'b';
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
    if (!m.review) m.review = E.classify(G.positions[i], { from: m.from, to: m.to, promo: m.promo }, m.rules);
    return m.review;
  }

  function canSelect(sq) {
    const p = G.board[sq];
    if (!p || G.status !== 'playing' || !isLive() || promoPending) return false;
    if (G.mode === 'bot' || G.mode === 'online') return p.color === G.human && G.turn === G.human && !G.botThinking;
    if (settings.turns || G.variant === 'normal') return p.color === G.turn;
    return true;
  }

  function canMove(from, to) {
    if (from === to || from < 0 || to < 0 || !canSelect(from)) return false;
    if (G.variant === 'normal') return !!(G.legal.get(from) && G.legal.get(from).has(to));
    return E.canReach(G.board, from, to, rules());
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
    coachTyping(true);
    reviewMove(G.moves.length - 1);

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
    if (G.variant === 'normal') return makeMoveNormal(from, to, promo);
    const prev = G.board;
    const board = prev.slice();
    const p = board[from];
    const captured = board[to];
    const castle = castleInfo(prev, from, to, G.moves);
    const illegal = !isLegalish(prev, from, to, G.moves);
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

  function endGame(winner, reason) {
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
    if (!G || G.status === 'idle' || G.moves.length === 0 || promoPending) return;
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
      const m = E.chooseMove(G.board, G.botColor, { bot: G.bot.id, level: G.level, friendly: settings.friendly, knightJump: settings.knights });
      G.botThinking = false;
      if (m) makeMove(m.from, m.to, m.promo);
      else renderBars();
    }, (heavy ? 350 : 600) + Math.random() * 600);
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
    if (typeof resize === 'function' && boardEl) resize();
    renderPieces(anim);
    updateSquares();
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
      if (el.classList.contains('dragging')) { el._sq = sq; return; }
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

  function fadeOut(el) {
    el._dying = true;
    el.classList.add('dying');
    const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'linear', fill: 'forwards' });
    a.onfinish = () => el.remove();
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
      if (showHints && mover && sq !== selected && (normal ? canMove(selected, sq) : E.canReach(board, selected, sq, R))) {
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
    if (t && t.color === p.color && !settings.friendly) { snackbar('Friendly fire is off. Turn on “Kill your own pieces” in House rules.'); return; }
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
        const fen = v === 0 ? START_FEN : G.moves[v - 1].fenAfter;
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
    if (!settings.coach) return;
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
    }[m.type];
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

    const hadAnnotations = marks.size || arrows.length;
    marks.clear();
    arrows = [];
    if (hadAnnotations) renderArrows();

    if (G.status === 'idle') { flashStartHint(); return; }
    if (!isLive()) { setView(G.positions.length - 1); return; }
    if (G.status !== 'playing') { updateSquares(); return; }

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
    if (G && G.status === 'playing' && G.started && G.time > 0) {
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
    if (instant || !motionOn()) { el.hidden = true; el.classList.remove('closing'); return; }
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
  function sound(type) {
    if (!settings.sound) return;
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
      $('#roomStatusText').textContent = QM.links ? 'Searching for a player' : 'Connecting to game servers';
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
    $('#roomLinks').innerHTML = `${icon('tower')}<span>${links ? `Connected to ${links} of ${total} relay servers` : 'Connecting…'}</span>`;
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

  [['optTurns', 'turns'], ['optFriendly', 'friendly'], ['optKnights', 'knights'], ['optHints', 'hints'], ['optSound', 'sound'], ['optCoach', 'coach']].forEach(([id, key]) => {
    $(`#${id}`).addEventListener('change', (e) => {
      settings[key] = e.target.checked;
      saveSettings();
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

  $$('[data-nav]').forEach((n) => n.addEventListener('click', () => go(n.dataset.nav)));
  function go(nav) {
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
      pill.style.width = r.width + 'px';
      pill.style.transform = `translateX(${(r.left - br.left).toFixed(1)}px)`;
      pill.classList.add('on');
    }
  }
  window.addEventListener('resize', () => setTimeout(updateNav, 60));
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
      const x = Math.max(4, Math.min(d.br.width - d.w - 4, clientX - d.br.left - d.w / 2));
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
        if (best) go(best.dataset.nav); else updateNav();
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
    $('#optBoard').innerHTML = T.BOARDS.map((b) => `<button class="board-opt rip" data-val="${b.id}" title="${b.name}"><span class="bo-sq b-${b.id}"${b.l ? ` style="--l:${b.l};--d:${b.d}"` : ''}><i></i><i></i><i></i><i></i></span><small>${b.name}</small></button>`).join('');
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
    $('#perfNote').textContent = st.perf === 'auto' ? `Auto picked ${T.weakDevice() ? 'Budget' : 'Balanced'} for this device.` : st.perf === 'budget' ? 'For budget phones: flat, no blur or moving effects. Smooth on any phone.' : st.perf === 'balanced' ? 'Glass and animations, tuned to stay smooth.' : '';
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
  $('#optBar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { T.set('bar', b.dataset.val); setTimeout(updateNav, 380); } });
  $('#optPerf').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) T.set('perf', b.dataset.val); });
  $('#optHaptics').addEventListener('change', (e) => { settings.haptics = e.target.checked; saveSettings(); haptic('confirm'); });
  $('#optSeed').addEventListener('click', (e) => { const b = e.target.closest('.swatch'); if (b) T.set('seed', b.dataset.val); });
  $('#optThemeMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) T.set('mode', b.dataset.val); });
  $('#optBoard').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) T.set('board', b.dataset.val); });
  $('#optMotion').addEventListener('change', (e) => T.set('motion', e.target.checked));
  T.onChange(() => {
    LITE = document.documentElement.classList.contains('lite');
    FX = LITE ? 0.45 : document.documentElement.classList.contains('ultra') ? 1.15 : 1;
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
    size = Math.max(224, Math.floor(size / 8) * 8);
    if (resize.last === size) return;
    resize.last = size;
    document.documentElement.style.setProperty('--board-size', size + 'px');
    moveIndicator();
  }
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
      const live = G && G.variant === v && G.status === 'playing';
      card.classList.toggle('resume', !!live);
      $('.hc-go-label', card).textContent = live ? 'Resume game' : 'Play';
    }
  }

  function showHome() {
    if (homeOpen()) return;
    for (const id of ['#themeDlg', '#rules', '#modal', '#creditsDlg']) closeDialog($(id), true);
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
    const resume = G && G.variant === v && G.status === 'playing';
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
    move: (from, to, promo) => makeMove(from, to, promo || null),
    start: startGame,
    home: () => showHome(),
    choose: (v) => chooseVariant(v),
    undo,
    logLayout,
    back() {
      if (promoPending) { cancelPromo(); return true; }
      for (const id of ['#themeDlg', '#creditsDlg', '#rules', '#modal']) if (!$(id).hidden && !$(id).classList.contains('closing')) { closeDialog($(id)); return true; }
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
