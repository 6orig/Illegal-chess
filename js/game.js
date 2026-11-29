/* IllegalChess.com — chess where every piece can move to every square. */
(() => {
  'use strict';

  document.body.insertAdjacentHTML('afterbegin', window.PIECE_SPRITE);

  // ---------------------------------------------------------------------------
  // Constants & helpers
  // ---------------------------------------------------------------------------
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const FILES = 'abcdefgh';
  const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const BOT_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 1000 };
  const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const COLOR_NAME = { w: 'White', b: 'Black' };
  const sqName = (sq) => FILES[sq % 8] + (Math.floor(sq / 8) + 1);
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const pieceSvg = (c, t) => `<svg viewBox="0 0 40 40"><use href="#pc-${c}${t}"/></svg>`;
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const BOTS = [
    { id: 'chaos', name: 'Chaos Bot', emoji: '🌀', rating: 250, bg: '#7b5ea7', desc: 'Pure randomness', greed: 0 },
    { id: 'sneaky', name: 'Sneaky Bot', emoji: '🦊', rating: 1200, bg: '#c86f2b', desc: 'Sometimes notices', greed: 0.3 },
    { id: 'ruthless', name: 'Ruthless Bot', emoji: '😈', rating: 3200, bg: '#b33a3a', desc: 'Never misses', greed: 1 },
  ];

  // ---------------------------------------------------------------------------
  // Settings (persisted)
  // ---------------------------------------------------------------------------
  const DEFAULTS = { mode: 'local', bot: 'sneaky', color: 'w', time: 600, turns: true, friendly: false, hints: true, sound: true };
  let settings = { ...DEFAULTS };
  try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('illegalchess-settings') || '{}') }; } catch (_) { /* ignore */ }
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
    const human = settings.color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : settings.color;
    const board = initialBoard();
    G = {
      status, // 'idle' | 'playing' | 'over'
      mode: settings.mode,
      bot: BOTS.find((b) => b.id === settings.bot) || BOTS[1],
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
      nextId: 64,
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
    maybeBotMove();
  }

  const isLive = () => G.view === G.positions.length - 1;
  const viewBoard = () => G.positions[G.view];
  const turnsEnforced = () => G.mode === 'bot' || settings.turns;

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

  function sanPlain(m) {
    const s = m.san;
    return (s.fig ? s.fig.toUpperCase() : '') + s.text;
  }

  function makeMove(from, to, promo) {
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
    const m = { from, to, color: p.color, type: p.type, captured, promo, illegal, kingCapture, castle: castle && !captured ? castle : null };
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
    setTimeout(showModal, 450);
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
      if (!isLive()) { G.view = G.positions.length - 1; }
      const m = pickBotMove();
      if (m) makeMove(m.from, m.to, m.promo);
    }, 450 + Math.random() * 700);
  }

  function pickBotMove() {
    const c = G.botColor, b = G.board;
    const mine = [], enemies = [], empties = [];
    b.forEach((p, sq) => {
      if (!p) empties.push(sq);
      else if (p.color === c) mine.push(sq);
      else enemies.push(sq);
    });
    if (!mine.length) return null;
    let from, to;
    if (enemies.length && Math.random() < G.bot.greed) {
      const best = Math.max(...enemies.map((sq) => BOT_VALUES[b[sq].type]));
      to = rand(enemies.filter((sq) => BOT_VALUES[b[sq].type] === best));
      // Humiliate: capture with the least valuable piece available.
      const low = Math.min(...mine.map((sq) => BOT_VALUES[b[sq].type]));
      from = rand(mine.filter((sq) => BOT_VALUES[b[sq].type] === low));
    } else {
      from = rand(mine);
      to = rand([...enemies, ...empties]);
    }
    let promo = null;
    if (b[from].type === 'p' && (to >> 3) === (c === 'w' ? 7 : 0)) promo = G.bot.id === 'chaos' ? rand(['q', 'r', 'b', 'n']) : 'q';
    return { from, to, promo };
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
  badgeEl.className = 'piece noanim';
  badgeEl.style.zIndex = 11;
  badgeEl.style.pointerEvents = 'none';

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
      if (el._key !== key) { el.innerHTML = pieceSvg(p.color, p.type); el._key = key; }
      if (!anim) el.classList.add('noanim');
      if (!el.classList.contains('dragging')) el.style.transform = sqTransform(sq);
      el._sq = sq;
    });
    for (const [id, el] of pieceEls) {
      if (!seen.has(id)) { el.remove(); pieceEls.delete(id); }
    }
    // Badge for the last move shown
    const m = G.moves[G.view - 1];
    if (m && (m.kingCapture || m.illegal)) {
      badgeEl.style.transform = sqTransform(m.to);
      const cls = m.kingCapture ? 'brilliant' : 'illegal';
      const txt = m.kingCapture ? '!!' : '!?';
      if (badgeEl._key !== G.view + cls) {
        badgeEl.innerHTML = `<div class="badge ${cls}" title="${m.kingCapture ? 'Brilliant!' : 'Illegal move'}">${txt}</div>`;
        badgeEl._key = G.view + cls;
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
    boardEl.querySelectorAll('.piece').forEach((el) => el.classList.remove('grab'));
    if (G.status !== 'over' && isLive()) {
      for (const [, el] of pieceEls) {
        if (el._sq !== undefined && (G.status === 'idle' ? G.board[el._sq] && G.board[el._sq].color === 'w' : canSelect(el._sq))) el.classList.add('grab');
      }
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
      line.setAttribute('stroke', 'rgba(255,170,0,0.85)');
      line.setAttribute('stroke-width', '0.16');
      line.setAttribute('marker-end', 'url(#arrowhead)');
      arrowsEl.appendChild(line);
    }
  }

  function playerInfo(color) {
    if (G.mode === 'bot') {
      if (color === G.botColor) {
        return { name: G.bot.name, rating: `(${G.bot.rating})`, avatar: G.bot.emoji, bg: G.bot.bg, thinking: G.botThinking };
      }
      return { name: 'You', rating: '(???)', avatarSvg: pieceSvg(color, 'p'), bg: color === 'w' ? '#5d9948' : '#3d6c96' };
    }
    return { name: COLOR_NAME[color], rating: '(∞)', avatarSvg: pieceSvg(color, 'k'), bg: color === 'w' ? '#7fa650' : '#4b4847' };
  }

  function setAvatar(el, info) {
    el.style.background = info.bg;
    el.innerHTML = info.avatarSvg || info.avatar;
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
      setAvatar($('[data-avatar]', bar), info);
      $('[data-name]', bar).textContent = info.name;
      $('[data-rating]', bar).textContent = info.rating;
      $('[data-thinking]', bar).hidden = !info.thinking;
      const caps = capturedBy(color);
      const order = ['p', 'n', 'b', 'r', 'q', 'k'];
      const oc = other(color);
      let html = '';
      for (const t of order) {
        const n = caps.filter((x) => x === t).length;
        if (n) html += `<span class="cap-group">${pieceSvg(oc, t).repeat(n)}</span>`;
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

  function openingName() {
    if (!G.moves.length) return 'Starting Position';
    const m = G.moves[0];
    if (m.kingCapture) return 'The Speedrun Gambit';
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
    const fig = m.san.fig ? pieceSvg(m.color, m.san.fig) : '';
    const tag = m.kingCapture ? '<span class="tag brilliant">!!</span>' : m.illegal ? '<span class="tag illegal">!?</span>' : '';
    const cur = i === G.view - 1 ? ' cur' : '';
    return `<span class="mv${cur}" data-i="${i}" title="${COLOR_NAME[m.color]} ${NAMES[m.type]} ${sqName(m.from)} → ${sqName(m.to)}${m.illegal ? ' (illegal!)' : ''}">${fig}${m.san.text}${tag}</span>`;
  }

  function renderMoves() {
    const el = $('#moves');
    $('#opening').innerHTML = `Opening: <b>${openingName()}</b>`;
    if (!G.moves.length) {
      el.innerHTML = `<div class="moves-empty">${G.status === 'idle' ? 'Press <b>Play</b> or just grab a piece to start.' : 'No moves yet.<br/>Go on — move any piece anywhere. 😈'}</div>`;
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
    const caps = G.moves.filter((m) => m.captured).length;
    $('#stats').innerHTML = `<div><b>${total}</b>moves</div><div><b>${illegal}</b>illegal</div><div><b>${total - illegal}</b>legal</div><div><b>${caps}</b>captures</div>`;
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
      .map((t) => `<button data-t="${t}">${pieceSvg(color, t)}</button>`)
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
  function tryMove(from, to, dragEl) {
    const p = G.board[from];
    const far = p.color === 'w' ? 7 : 0;
    if (p.type === 'p' && (to >> 3) === far) {
      const el = dragEl || pieceEls.get(p.id);
      if (el) {
        if (dragEl) el.classList.add('noanim');
        el.style.transform = sqTransform(to);
        el.classList.remove('dragging');
        void el.offsetWidth;
        el.classList.remove('noanim');
      }
      showPromo(from, to, p.color);
      return;
    }
    makeMove(from, to, null);
    if (dragEl) {
      // Snap the dropped piece onto its square (renderPieces skips pieces being dragged).
      dragEl.classList.add('noanim');
      dragEl.style.transform = sqTransform(to);
      dragEl.classList.remove('dragging');
      void dragEl.offsetWidth;
      dragEl.classList.remove('noanim');
    }
  }

  function positionDrag(e) {
    const r = boardEl.getBoundingClientRect();
    const s = r.width / 8;
    drag.el.style.transform = `translate(${e.clientX - r.left - s / 2}px, ${e.clientY - r.top - s / 2}px)`;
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

    if (!isLive()) { setView(G.positions.length - 1); return; }

    if (G.status === 'idle') {
      const p = G.board[sq];
      const humanWhite = G.mode === 'local' || settings.color === 'w';
      if (p && p.color === 'w' && humanWhite) startGame();
      else { updateSquares(); return; }
    }
    if (G.status !== 'playing') { updateSquares(); return; }

    const p = G.board[sq];
    const selectable = p && canSelect(sq);
    const ownOfSelected = selectable && selected !== null && G.board[selected] && p.color === G.board[selected].color;

    if (selected !== null && sq !== selected && !ownOfSelected) {
      if (canMove(selected, sq)) { tryMove(selected, sq, null); updateSquares(); return; }
    }

    if (selectable) {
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
  // Modal / toast
  // ---------------------------------------------------------------------------
  function showModal() {
    if (!G.over) return;
    const { winner, reason } = G.over;
    let title, icon;
    if (!winner) { title = 'Draw'; icon = '🤝'; }
    else if (G.mode === 'bot') {
      const youWon = winner === G.human;
      title = youWon ? 'You Won!' : `${G.bot.name} Won`;
      icon = youWon ? '🏆' : '💀';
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
    const total = G.moves.length;
    const illegal = G.moves.filter((m) => m.illegal).length;
    const pct = total ? Math.round((illegal / total) * 100) : 0;
    $('#modalStats').innerHTML = `${total} move${total === 1 ? '' : 's'} · ${illegal} illegal (${pct}%)<br/>Rule-breaking accuracy: <b>${pct}%</b>`;
    $('#modal').hidden = false;
  }

  let toastTimer;
  function toast(msg) {
    let el = $('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      Object.assign(el.style, {
        position: 'absolute', left: '50%', top: '42%', transform: 'translateX(-50%)', zIndex: 40,
        background: 'rgba(20,20,18,0.92)', color: '#fff', padding: '10px 16px', borderRadius: '8px',
        fontWeight: 700, fontSize: '15px', boxShadow: '0 4px 16px rgba(0,0,0,0.5)', pointerEvents: 'none',
        textAlign: 'center', maxWidth: '80%', transition: 'opacity .2s',
      });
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

  $('#optBot').innerHTML = BOTS.map((b) => `<button class="bot" data-val="${b.id}"><div class="avatar" style="background:${b.bg}">${b.emoji}</div><b>${b.name}</b><small>${b.rating} · ${b.desc}</small></button>`).join('');

  function syncSettingsUI() {
    const seg = (id, key) => $$(`#${id} button`).forEach((b) => b.classList.toggle('on', String(settings[key]) === b.dataset.val));
    seg('optMode', 'mode');
    seg('optColor', 'color');
    seg('optTime', 'time');
    seg('optBot', 'bot');
    $('#botOptions').hidden = settings.mode !== 'bot';
    $('#optTurns').checked = settings.mode === 'bot' ? true : settings.turns;
    $('#optTurns').disabled = settings.mode === 'bot';
    $('#optFriendly').checked = settings.friendly;
    $('#optHints').checked = settings.hints;
    $('#optSound').checked = settings.sound;
  }

  function bindSeg(id, key, numeric) {
    $(`#${id}`).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      settings[key] = numeric ? Number(b.dataset.val) : b.dataset.val;
      saveSettings();
      syncSettingsUI();
      if (G.status === 'idle') createGame('idle');
    });
  }
  bindSeg('optMode', 'mode');
  bindSeg('optColor', 'color');
  bindSeg('optTime', 'time', true);
  bindSeg('optBot', 'bot');

  [['optTurns', 'turns'], ['optFriendly', 'friendly'], ['optHints', 'hints'], ['optSound', 'sound']].forEach(([id, key]) => {
    $(`#${id}`).addEventListener('change', (e) => {
      settings[key] = e.target.checked;
      saveSettings();
      if (G.status === 'playing') { selected = null; updateSquares(); }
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
      const accept = G.bot.id === 'chaos' && Math.random() < 0.5;
      if (accept) { endGame(null, 'by agreement'); return; }
      toast(G.bot.id === 'ruthless' ? `${G.bot.name}: "Draw? I can take your king any second."` : `${G.bot.name} declined the draw.`);
      return;
    }
    cancelPromo();
    endGame(null, 'by agreement');
  });

  $$('.nav-item').forEach((n) => n.addEventListener('click', () => {
    if (n.dataset.nav === 'rules') $('#rules').hidden = false;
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
      size = Math.min(window.innerHeight - 104 - 28, col.clientWidth - 36);
    }
    size = Math.max(240, Math.floor(size / 8) * 8);
    document.documentElement.style.setProperty('--board-size', size + 'px');
  }
  window.addEventListener('resize', resize);

  // ---------------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------------
  resize();
  syncSettingsUI();
  createGame('idle');
  console.log('IllegalChess ready ' + window.innerWidth + 'x' + window.innerHeight);

  // Expose for debugging / tests
  window.IllegalChess = {
    get state() { return G; },
    move: (from, to, promo) => { if (G.status === 'idle') startGame(); makeMove(from, to, promo || null); },
    start: startGame,
    undo,
    // Used by the Android app's back button. Returns true if something was closed.
    back() {
      if (promoPending) { cancelPromo(); return true; }
      if (!$('#rules').hidden) { $('#rules').hidden = true; return true; }
      if (!$('#modal').hidden) { $('#modal').hidden = true; return true; }
      if (selected !== null) { selected = null; updateSquares(); return true; }
      if (!isLive()) { setView(G.positions.length - 1); return true; }
      return false;
    },
  };
})();
