/* IllegalChess.com — chess where every piece can move to every square. */
(() => {
  'use strict';

  const E = window.Engine;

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
  const sqName = (sq) => FILES[sq % 8] + (Math.floor(sq / 8) + 1);
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const pc = (c, t, cls = '') => `<i class="pc pc-${c}${t}${cls ? ' ' + cls : ''}"></i>`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

  // ---------------------------------------------------------------------------
  // Settings (persisted)
  // ---------------------------------------------------------------------------
  const SETTINGS_VERSION = 2;
  const DEFAULTS = {
    v: SETTINGS_VERSION, mode: 'bot', bot: 'chaos', level: 3, color: 'w', time: 600,
    turns: true, friendly: true, hints: true, sound: true, coach: true, set: 'fresca',
  };
  let settings = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem('illegalchess-settings') || '{}');
    if (saved.v !== SETTINGS_VERSION) {
      // New version: keep sound/hints/time, adopt the new defaults for the rest.
      settings = { ...DEFAULTS };
      if (typeof saved.sound === 'boolean') settings.sound = saved.sound;
      if (typeof saved.hints === 'boolean') settings.hints = saved.hints;
      if (typeof saved.time === 'number') settings.time = saved.time;
    } else settings = { ...DEFAULTS, ...saved };
  } catch (_) { /* ignore */ }
  if (!E.BOTS.some((b) => b.id === settings.bot)) settings.bot = DEFAULTS.bot;
  if (!PIECE_SETS.some((s) => s.id === settings.set)) settings.set = DEFAULTS.set;
  const saveSettings = () => { try { localStorage.setItem('illegalchess-settings', JSON.stringify(settings)); } catch (_) { /* ignore */ } };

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

  function createGame(status) {
    clearTimeout(botTimer);
    clearTimeout(coachTimer);
    const human = settings.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.color;
    const board = initialBoard();
    G = {
      status, // 'idle' | 'playing' | 'over'
      mode: settings.mode,
      bot: E.BOTS.find((b) => b.id === settings.bot) || E.BOTS[0],
      level: Number(settings.level),
      human,
      botColor: other(human),
      time: Number(settings.time),
      board,
      turn: 'w',
      moves: [],
      positions: [board],
      view: 0,
      clocks: { w: settings.time * 1000, b: settings.time * 1000 },
      started: false,
      over: null,
      botThinking: false,
      coachTyping: false,
    };
    selected = null;
    drag = null;
    promoPending = null;
    marks.clear();
    arrows = [];
    flipped = G.mode === 'bot' && human === 'b';
    $('#promo').hidden = true;
    $('#modal').hidden = true;
    buildSquares();
    renderAll(false);
  }

  function startGame() {
    createGame('playing');
    sound('start');
    showTab('moves');
    if (G.mode === 'bot') {
      setCoach(null, `${G.bot.name} (level ${G.level}, ${E.LEVELS[G.level].elo})`, `“${G.bot.intro}”`, '', G.bot.img);
    } else {
      setCoach(null, 'Coach', 'Pass & Play started. I will grade every move. Be brave. Be illegal.', '');
    }
    maybeBotMove();
  }

  const isLive = () => G.view === G.positions.length - 1;
  const viewBoard = () => G.positions[G.view];

  function canSelect(sq) {
    const p = G.board[sq];
    if (!p || G.status !== 'playing' || !isLive() || promoPending) return false;
    if (G.mode === 'bot') return p.color === G.human && G.turn === G.human && !G.botThinking;
    if (settings.turns) return p.color === G.turn;
    return true;
  }

  function canMove(from, to) {
    if (from === to || from < 0 || to < 0 || !canSelect(from)) return false;
    const p = G.board[from], t = G.board[to];
    if (t && t.color === p.color && !settings.friendly) return false;
    return true;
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

  function makeMove(from, to, promo) {
    const prev = G.board;
    const board = prev.slice();
    const p = board[from];
    const captured = board[to];
    const castle = castleInfo(prev, from, to, G.moves);
    const illegal = !isLegalish(prev, from, to, G.moves);
    const review = E.classify(prev, { from, to, promo });
    board[to] = promo ? { ...p, type: promo } : p;
    board[from] = null;
    if (castle && !captured) {
      board[castle.rookTo] = board[castle.rookFrom];
      board[castle.rookFrom] = null;
    }
    const kingCapture = !!captured && captured.type === 'k';
    const m = {
      from, to, color: p.color, type: p.type, captured, promo, illegal, kingCapture, review,
      friendly: !!captured && captured.color === p.color,
      castle: castle && !captured ? castle : null,
    };
    m.san = buildSan(m);

    G.board = board;
    G.moves.push(m);
    G.positions.push(board);
    G.view = G.positions.length - 1;
    G.turn = other(p.color);
    if (!G.started && G.time > 0) { G.started = true; lastTick = performance.now(); }
    selected = null;
    marks.clear();
    arrows = [];

    sound(captured ? 'capture' : 'move');
    coachTyping(true);

    if (kingCapture) {
      if (captured.color === p.color) endGame(other(p.color), 'by royal self-destruction');
      else endGame(p.color, 'by king capture');
    } else {
      renderAll(true);
      maybeBotMove();
    }
  }

  function endGame(winner, reason) {
    G.status = 'over';
    G.over = { winner, reason };
    G.botThinking = false;
    clearTimeout(botTimer);
    selected = null;
    renderAll(true);
    setTimeout(() => sound('end'), 150);
    setTimeout(showModal, 650);
  }

  function undo() {
    if (!G || G.status === 'idle' || G.moves.length === 0 || promoPending) return;
    clearTimeout(botTimer);
    G.botThinking = false;
    let n = 1;
    if (G.mode === 'bot') {
      const last = G.moves[G.moves.length - 1];
      n = last.color === G.botColor ? 2 : 1;
      n = Math.min(n, G.moves.length);
    }
    for (let i = 0; i < n; i++) { G.moves.pop(); G.positions.pop(); }
    G.board = G.positions[G.positions.length - 1];
    G.view = G.positions.length - 1;
    G.turn = G.moves.length ? other(G.moves[G.moves.length - 1].color) : 'w';
    if (G.status === 'over') { G.status = 'playing'; G.over = null; $('#modal').hidden = true; }
    selected = null;
    G.coachTyping = false;
    renderAll(true);
    maybeBotMove();
  }

  // ---------------------------------------------------------------------------
  // Bot
  // ---------------------------------------------------------------------------
  function maybeBotMove() {
    if (G.mode !== 'bot' || G.status !== 'playing' || G.turn !== G.botColor) return;
    G.botThinking = true;
    renderBars();
    clearTimeout(botTimer);
    const game = G;
    botTimer = setTimeout(() => {
      if (G !== game) return;
      G.botThinking = false;
      if (G.status !== 'playing' || G.turn !== G.botColor) { renderBars(); return; }
      if (!isLive()) G.view = G.positions.length - 1;
      const m = E.chooseMove(G.board, G.botColor, { bot: G.bot.id, level: G.level, friendly: settings.friendly });
      if (m) makeMove(m.from, m.to, m.promo);
    }, 550 + Math.random() * 750);
  }

  // ---------------------------------------------------------------------------
  // DOM refs
  // ---------------------------------------------------------------------------
  const boardEl = $('#board');
  const squaresEl = $('#squares');
  const piecesEl = $('#pieces');
  const arrowsEl = $('#arrows');
  const promoEl = $('#promo');
  let squareEls = [];
  const pieceEls = new Map();
  const badgeEl = document.createElement('div');
  badgeEl.className = 'piece badge-holder noanim';

  function displayPos(sq) {
    const f = sq % 8, r = sq >> 3;
    return flipped ? { col: 7 - f, row: r } : { col: f, row: 7 - r };
  }
  const sqTransform = (sq) => { const { col, row } = displayPos(sq); return `translate(${col * 100}%, ${row * 100}%)`; };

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
  }

  function renderPieces(anim) {
    const board = viewBoard();
    const seen = new Set();
    board.forEach((p, sq) => {
      if (!p) return;
      seen.add(p.id);
      let el = pieceEls.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'piece noanim';
        piecesEl.appendChild(el);
        pieceEls.set(p.id, el);
      }
      const key = p.color + p.type;
      if (el._key !== key) { el.innerHTML = pc(p.color, p.type); el._key = key; }
      if (!anim) el.classList.add('noanim');
      if (!el.classList.contains('dragging')) el.style.transform = sqTransform(sq);
      el._sq = sq;
    });
    for (const [id, el] of pieceEls) {
      if (!seen.has(id)) { el.remove(); pieceEls.delete(id); }
    }
    // Review badge for the move being shown
    const m = G.moves[G.view - 1];
    if (m && settings.coach && !G.coachTyping) {
      const c = E.CLASSES[m.review.cls];
      badgeEl.style.transform = sqTransform(m.to);
      const k = G.view + m.review.cls + flipped;
      if (badgeEl._key !== k) {
        badgeEl.innerHTML = `<div class="badge" style="background:${c.color}" title="${c.label}">${c.symbol}</div>`;
        badgeEl._key = k;
      }
      if (!badgeEl.parentNode) piecesEl.appendChild(badgeEl);
    } else if (badgeEl.parentNode) {
      badgeEl.remove();
      badgeEl._key = '';
    }
    void piecesEl.offsetWidth;
    for (const el of pieceEls.values()) el.classList.remove('noanim');
  }

  function updateSquares() {
    const m = G.moves[G.view - 1];
    const board = viewBoard();
    const showHints = settings.hints && selected !== null && isLive();
    const mover = selected !== null ? board[selected] : null;
    for (let sq = 0; sq < 64; sq++) {
      const el = squareEls[sq];
      const hl = (m && (m.from === sq || m.to === sq)) || selected === sq;
      el.classList.toggle('hl', !!hl);
      el.classList.toggle('marked', marks.has(sq));
      el.classList.toggle('hover', drag !== null && hoverSq === sq);
      let h = '';
      if (showHints && mover && sq !== selected) {
        const t = board[sq];
        if (!t) h = 'hint';
        else if (t.color !== mover.color) h = 'hint capture';
        else if (settings.friendly) h = 'hint capture friendly';
      }
      if (el._h.className !== (h || 'h')) el._h.className = h || 'h';
    }
    for (const el of pieceEls.values()) el.classList.toggle('grab', el._sq !== undefined && canSelect(el._sq));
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
      line.setAttribute('stroke', 'rgba(255,170,0,0.85)');
      line.setAttribute('stroke-width', '0.16');
      line.setAttribute('marker-end', 'url(#arrowhead)');
      arrowsEl.appendChild(line);
    }
  }

  function playerInfo(color) {
    if (G.mode === 'bot') {
      if (color === G.botColor) {
        return { name: G.bot.name, rating: `(${E.LEVELS[G.level].elo})`, img: G.bot.img, bg: G.bot.accent, thinking: G.botThinking };
      }
      return { name: 'You', rating: '', html: pc(color, 'p'), bg: color === 'w' ? '#5d9948' : '#3d6c96' };
    }
    return { name: COLOR_NAME[color], rating: '', html: pc(color, 'k'), bg: color === 'w' ? '#7fa650' : '#4b4847' };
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
      $('[data-captured]', bar).innerHTML = html;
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
      clock.classList.toggle('black', color === 'b');
      clock.classList.toggle('active', G.status === 'playing' && G.turn === color);
      clock.classList.toggle('low', G.time > 0 && G.clocks[color] < 20000);
      $('[data-time]', clock).textContent = fmtTime(G.clocks[color]);
    }
  }

  function renderEval() {
    const board = viewBoard();
    let pct, label;
    const wk = E.findKing(board, 'w') >= 0, bk = E.findKing(board, 'b') >= 0;
    if (!bk && wk) { pct = 100; label = '1-0'; }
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
    if (on) {
      coachTimer = setTimeout(() => {
        G.coachTyping = false;
        renderCoach();
        renderPieces(true);
        renderMoves();
      }, 420);
    }
  }

  function setCoach(cls, title, text, best, img) {
    const c = cls ? E.CLASSES[cls] : null;
    $('#coachTitle').innerHTML = (c ? `<span class="cls-icon" style="background:${c.color}">${c.symbol}</span>` : '') + title;
    $('#coachText').innerHTML = text;
    $('#coachBest').innerHTML = best || '';
    $('#coach').style.setProperty('--accent', c ? c.color : '#3c3a37');
    $('.coach-img').src = img || 'img/bots/coach.jpg';
  }

  function renderCoach() {
    $('#coach').hidden = !settings.coach;
    if (!settings.coach || G.status === 'idle') return;
    if (G.coachTyping) {
      $('#coachTitle').innerHTML = 'Coach';
      $('#coachText').innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
      $('#coachBest').innerHTML = '';
      $('#coach').style.setProperty('--accent', '#3c3a37');
      $('.coach-img').src = 'img/bots/coach.jpg';
      return;
    }
    const m = G.moves[G.view - 1];
    if (!m) {
      if (G.view === 0 && G.moves.length) setCoach(null, 'Coach', 'Starting position. Use ▶ to replay the game.', '');
      return;
    }
    const c = E.CLASSES[m.review.cls];
    const who = G.mode === 'bot' ? (m.color === G.human ? 'You' : G.bot.name) : COLOR_NAME[m.color];
    const article = /^[aeiou]/i.test(c.label) ? 'an' : 'a';
    const title = `<span class="coach-move">${sanHtml(m.color, m.san)}</span> is ${article} ${c.label.toLowerCase()} move`;
    let best = '';
    if (m.review.best) {
      const b = m.review.best;
      best = `Best: <span class="coach-move">${b.type !== 'p' ? pc(b.color, b.type, 'fig') : FILES[b.from % 8]}x${sqName(b.to)}#</span> <span class="dim">(capture the king)</span>`;
    }
    const plain = (m.san.fig ? m.san.fig.toUpperCase() : '') + m.san.text;
    setCoach(m.review.cls, title, `<b>${esc(who)}:</b> ${esc(m.review.text.replace('{SAN}', plain))}`, best);
  }

  // ---------------------------------------------------------------------------
  // Move list
  // ---------------------------------------------------------------------------
  function openingName() {
    if (!G.moves.length) return 'Starting Position';
    const m = G.moves[0];
    if (m.kingCapture) return 'The Speedrun Gambit';
    if (m.friendly) return 'The Self-Sabotage Defense';
    if (!m.illegal) return 'Boring Normal Opening (how dare you)';
    if (m.captured) return m.captured.type === 'q' ? 'Queen Snatch Attack' : 'Smash-and-Grab Variation';
    return {
      p: 'Teleporting Pawn Opening',
      n: 'Knight Without Borders',
      b: "Bishop's Color Crisis",
      r: 'Flying Rook Defense',
      q: "Queen's Express",
      k: "King's Walkabout",
    }[m.type];
  }

  function moveHtml(m, i) {
    const showTag = settings.coach && !(G.coachTyping && i === G.moves.length - 1);
    const c = E.CLASSES[m.review.cls];
    const tag = showTag && m.review.cls !== 'ok' ? `<span class="tag" style="background:${c.color}" title="${c.label}">${c.symbol}</span>` : '';
    const cur = i === G.view - 1 ? ' cur' : '';
    return `<span class="mv${cur}" data-i="${i}" title="${COLOR_NAME[m.color]} ${NAMES[m.type]} ${sqName(m.from)} → ${sqName(m.to)}${showTag ? ' · ' + c.label : ''}">${sanHtml(m.color, m.san)}${tag}</span>`;
  }

  function renderMoves() {
    const el = $('#moves');
    $('#opening').innerHTML = `Opening: <b>${openingName()}</b>`;
    if (!G.moves.length) {
      el.innerHTML = `<div class="moves-empty">${G.status === 'idle' ? 'Choose your opponent and press <b>Play</b>.' : 'No moves yet.<br/>Go on, move any piece anywhere. 😈'}</div>`;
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
    const total = G.moves.length;
    const illegal = G.moves.filter((m) => m.illegal).length;
    const caps = G.moves.filter((m) => m.captured && !m.friendly).length;
    const kills = G.moves.filter((m) => m.friendly).length;
    $('#stats').innerHTML = `<div><b>${total}</b>moves</div><div><b>${illegal}</b>illegal</div><div><b>${caps}</b>captures</div><div><b>${kills}</b>own kills</div>`;
  }

  function renderControls() {
    const playing = G.status === 'playing';
    $('#resignBtn').disabled = !playing;
    $('#drawBtn').disabled = !playing;
    $('#undoBtn').disabled = G.status === 'idle' || !G.moves.length;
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
      .map((t) => `<button data-t="${t}">${pc(color, t)}</button>`)
      .join('')}<button class="promo-x" data-t="x">✕</button></div>`;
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
    el.classList.add('noanim');
    el.style.transform = sqTransform(to);
    el.classList.remove('dragging');
    void el.offsetWidth;
    el.classList.remove('noanim');
  }

  function tryMove(from, to, dragEl) {
    const p = G.board[from];
    const far = p.color === 'w' ? 7 : 0;
    const target = G.board[to];
    if (p.type === 'p' && (to >> 3) === far && !(target && target.type === 'k')) {
      const el = dragEl || pieceEls.get(p.id);
      if (el) {
        if (dragEl) settle(el, to);
        else el.style.transform = sqTransform(to);
      }
      showPromo(from, to, p.color);
      return;
    }
    makeMove(from, to, p.type === 'p' && (to >> 3) === far ? 'q' : null);
    if (dragEl) settle(dragEl, to);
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

    // A piece is selected: tapping any reachable square moves there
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
      drag = { from: sq, el, wasSelected, moved: false, x: e.clientX, y: e.clientY };
      el.classList.add('dragging');
      positionDrag(e);
      hoverSq = sq;
      updateSquares();
    } else {
      selected = null;
      updateSquares();
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    positionDrag(e);
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
    const sq = squareFromPoint(e.clientX, e.clientY);
    if (sq !== hoverSq) {
      if (hoverSq !== null && hoverSq >= 0) squareEls[hoverSq].classList.remove('hover');
      hoverSq = sq;
      if (sq >= 0) squareEls[sq].classList.add('hover');
    }
  });

  function endDrag(e, cancelled) {
    const d = drag;
    drag = null;
    if (hoverSq !== null && hoverSq >= 0) squareEls[hoverSq].classList.remove('hover');
    hoverSq = null;
    const to = cancelled ? -1 : squareFromPoint(e.clientX, e.clientY);
    if (to >= 0 && to !== d.from && canMove(d.from, to)) {
      tryMove(d.from, to, d.el);
    } else {
      d.el.style.transform = sqTransform(d.from);
      d.el.classList.remove('dragging');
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
        cancelPromo();
        if (drag) endDrag(null, true);
        endGame(other(G.turn), 'on time');
      }
      renderClocks();
    }
    lastTick = now;
  }, 100);

  // ---------------------------------------------------------------------------
  // Modal (game over + review summary) / toast
  // ---------------------------------------------------------------------------
  function reviewSummary() {
    const counts = { w: {}, b: {} };
    const score = { w: [], b: [] };
    for (const m of G.moves) {
      counts[m.color][m.review.cls] = (counts[m.color][m.review.cls] || 0) + 1;
      score[m.color].push(E.CLASSES[m.review.cls].score);
    }
    const acc = (c) => (score[c].length ? (score[c].reduce((a, b) => a + b, 0) / score[c].length).toFixed(1) : '–');
    let html = `<div class="rt-row rt-head"><span></span><span>${esc(playerInfo('w').name)}</span><span>${esc(playerInfo('b').name)}</span></div>`;
    html += `<div class="rt-row rt-acc"><span>Accuracy</span><span>${acc('w')}</span><span>${acc('b')}</span></div>`;
    for (const k of E.ORDER) {
      const c = E.CLASSES[k];
      html += `<div class="rt-row"><span><i class="cls-icon" style="background:${c.color}">${c.symbol}</i>${c.label}</span><span style="color:${c.color}">${counts.w[k] || 0}</span><span style="color:${c.color}">${counts.b[k] || 0}</span></div>`;
    }
    return html;
  }

  function showModal() {
    if (!G.over) return;
    const { winner, reason } = G.over;
    let title, icon, quote = '';
    if (!winner) { title = 'Draw'; icon = '🤝'; }
    else if (G.mode === 'bot') {
      const youWon = winner === G.human;
      title = youWon ? 'You Won!' : `${G.bot.name} Won`;
      icon = youWon ? '🏆' : '💀';
      quote = youWon ? G.bot.lose : G.bot.win;
    } else { title = `${COLOR_NAME[winner]} Won!`; icon = '🏆'; }
    $('#modalTitle').textContent = title;
    $('#modalSub').textContent = reason;
    $('.trophy').textContent = icon;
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
    $('#reviewTable').innerHTML = reviewSummary();
    $('#modal').hidden = false;
  }

  let toastTimer;
  function toast(msg) {
    let el = $('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      boardEl.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = 1;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.opacity = 0; }, 2200);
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
  // Panel / settings UI
  // ---------------------------------------------------------------------------
  function showTab(name) {
    $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    $('#tab-new').hidden = name !== 'new';
    $('#tab-moves').hidden = name !== 'moves';
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

  $('#optBot').innerHTML = E.BOTS.map((b) => `<button class="bot" data-val="${b.id}" title="${esc(b.name)}"><img src="${b.img}" alt=""><span>${esc(b.name.split(' ').slice(-1)[0])}</span></button>`).join('');
  $('#optSet').innerHTML = PIECE_SETS.map((s) => `<button class="set" data-val="${s.id}" title="${s.name}"><span class="set-prev"><img src="pieces/${s.id}/wN.svg" alt=""><img src="pieces/${s.id}/bQ.svg" alt=""></span><small>${s.name}</small></button>`).join('');
  $('#lvlTicks').innerHTML = E.LEVELS.slice(1).map((l, i) => `<span>${i + 1}</span>`).join('');

  function applyPieceSet() {
    document.documentElement.className = 'set-' + settings.set;
    for (const c of ['w', 'b']) for (const t of ['K', 'Q', 'R', 'B', 'N', 'P']) new Image().src = `pieces/${settings.set}/${c}${t}.svg`;
  }

  function syncSettingsUI() {
    const seg = (id, key) => $$(`#${id} button`).forEach((b) => b.classList.toggle('on', String(settings[key]) === b.dataset.val));
    seg('optMode', 'mode');
    seg('optColor', 'color');
    seg('optTime', 'time');
    seg('optBot', 'bot');
    seg('optSet', 'set');
    $('#botOptions').hidden = settings.mode !== 'bot';
    const bot = E.BOTS.find((b) => b.id === settings.bot);
    $('#botHeroImg').src = bot.img;
    $('#botHero').style.setProperty('--accent', bot.accent);
    $('#botHeroName').textContent = bot.name;
    $('#botHeroTag').textContent = bot.tagline;
    $('#botHeroIntro').textContent = bot.intro;
    const L = E.LEVELS[settings.level];
    $('#optLevel').value = settings.level;
    $('#optLevel').style.setProperty('--pct', ((settings.level - 1) / 9) * 100 + '%');
    $('#lvlReadout').innerHTML = `Level ${settings.level} · <b>${L.label}</b> · ${L.elo}`;
    $('#optTurns').checked = settings.turns;
    $('#optTurns').closest('.toggle').hidden = settings.mode === 'bot';
    $('#optFriendly').checked = settings.friendly;
    $('#optCoach').checked = settings.coach;
    $('#optHints').checked = settings.hints;
    $('#optSound').checked = settings.sound;
    $('#playBtn').textContent = settings.mode === 'bot' ? `Play vs ${bot.name.split(' ').slice(-1)[0]}` : 'Play';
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
      settings[key] = numeric ? Number(b.dataset.val) : b.dataset.val;
      if (key === 'set') applyPieceSet();
      onSettingsChanged();
    });
  }
  bindSeg('optMode', 'mode');
  bindSeg('optColor', 'color');
  bindSeg('optTime', 'time', true);
  bindSeg('optBot', 'bot');
  bindSeg('optSet', 'set');
  $('#optLevel').addEventListener('input', (e) => { settings.level = Number(e.target.value); onSettingsChanged(); });

  [['optTurns', 'turns'], ['optFriendly', 'friendly'], ['optHints', 'hints'], ['optSound', 'sound'], ['optCoach', 'coach']].forEach(([id, key]) => {
    $(`#${id}`).addEventListener('change', (e) => {
      settings[key] = e.target.checked;
      saveSettings();
      if (G.status !== 'idle') { selected = null; G.coachTyping = false; renderAll(false); }
    });
  });

  $('#playBtn').addEventListener('click', startGame);
  $('#rematchBtn').addEventListener('click', startGame);
  $('#newGameBtn2').addEventListener('click', () => { $('#modal').hidden = true; showTab('new'); });
  $('#modalClose').addEventListener('click', () => { $('#modal').hidden = true; });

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
      btn.textContent = '✔?';
      btn.style.background = '#ca3431';
      btn.title = 'Click again to resign';
      resignArmed = setTimeout(disarmResign, 2500);
      return;
    }
    disarmResign();
    cancelPromo();
    const loser = G.mode === 'bot' ? G.human : G.turn;
    endGame(other(loser), 'by resignation');
  });
  function disarmResign() {
    clearTimeout(resignArmed);
    resignArmed = null;
    const btn = $('#resignBtn');
    btn.textContent = '🏳';
    btn.style.background = '';
    btn.title = 'Resign';
  }

  $('#drawBtn').addEventListener('click', () => {
    if (G.status !== 'playing') return;
    if (G.mode === 'bot') {
      const accept = G.level <= 3 && Math.random() < 0.5;
      if (accept) { endGame(null, 'by agreement'); return; }
      toast(G.level >= 8 ? `${G.bot.name}: "A draw? I could take your king any second."` : `${G.bot.name} declined the draw.`);
      return;
    }
    cancelPromo();
    endGame(null, 'by agreement');
  });

  $$('.nav-item').forEach((n) => n.addEventListener('click', () => {
    if (n.dataset.nav === 'rules') $('#rules').hidden = false;
    else showTab(G.status === 'idle' ? 'new' : 'moves');
  }));
  $('#rulesClose').addEventListener('click', () => { $('#rules').hidden = true; });
  $('#rules').addEventListener('click', (e) => { if (e.target.id === 'rules') $('#rules').hidden = true; });

  $('#moves').addEventListener('click', (e) => {
    const mv = e.target.closest('.mv');
    if (mv) setView(Number(mv.dataset.i) + 1);
  });

  function flip() {
    flipped = !flipped;
    buildSquares();
    badgeEl._key = '';
    renderAll(false);
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowLeft') { setView(G.view - 1); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { setView(G.view + 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { setView(0); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { setView(G.positions.length - 1); e.preventDefault(); }
    else if (e.key === 'f' || e.key === 'F') flip();
    else if (e.key === 'Escape') {
      if (promoPending) cancelPromo();
      else if (!$('#rules').hidden) $('#rules').hidden = true;
      else if (!$('#modal').hidden) $('#modal').hidden = true;
      else { selected = null; updateSquares(); }
    }
  });

  // ---------------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------------
  function resize() {
    let size;
    const vw = Math.min(window.innerWidth, document.documentElement.clientWidth || Infinity, (window.screen && screen.width) || Infinity);
    if (vw <= 760) {
      size = Math.min(vw - 12, Math.max(320, window.innerHeight - 150));
    } else {
      const col = $('.board-col');
      size = Math.min(window.innerHeight - 104 - 28, col.clientWidth - 36 - 30);
    }
    size = Math.max(240, Math.floor(size / 8) * 8);
    document.documentElement.style.setProperty('--board-size', size + 'px');
  }
  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  applyPieceSet();
  resize();
  syncSettingsUI();
  createGame('idle');
  console.log('IllegalChess ready ' + window.innerWidth + 'x' + window.innerHeight);

  // Exposed for debugging, tests and the Android app's back button.
  window.IllegalChess = {
    get state() { return G; },
    move: (from, to, promo) => makeMove(from, to, promo || null),
    start: startGame,
    undo,
    back() {
      if (promoPending) { cancelPromo(); return true; }
      if (!$('#rules').hidden) { $('#rules').hidden = true; return true; }
      if (!$('#modal').hidden) { $('#modal').hidden = true; return true; }
      if (selected !== null) { selected = null; updateSquares(); return true; }
      if (!isLive()) { setView(G.positions.length - 1); return true; }
      if ($('#tab-new').hidden && G.status !== 'playing') { showTab('new'); return true; }
      return false;
    },
  };
})();
