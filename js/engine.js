/*
 * Illegal Chess engine: the AI opponent and the real-time move reviewer.
 *
 * In Illegal Chess every piece can move to every square, so the enemy king is
 * always one move away. The search below is a 1-ply evaluator with personality
 * and strength models layered on top: stronger bots "see" the king capture more
 * often and choose better moves when they don't.
 */
(function () {
  'use strict';

  const FILES = 'abcdefgh';
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const sqName = (sq) => FILES[sq % 8] + (Math.floor(sq / 8) + 1);
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // ---------------------------------------------------------------------------
  // Strength levels
  // ---------------------------------------------------------------------------
  const LEVELS = [
    null,
    { elo: 150, label: 'Beginner', seeKing: 0.0, noise: 9, captureBlind: 0.7, randomRate: 0.85 },
    { elo: 300, label: 'Beginner', seeKing: 0.02, noise: 8, captureBlind: 0.55, randomRate: 0.7 },
    { elo: 500, label: 'Novice', seeKing: 0.05, noise: 6.5, captureBlind: 0.4, randomRate: 0.55 },
    { elo: 700, label: 'Novice', seeKing: 0.1, noise: 5, captureBlind: 0.3, randomRate: 0.45 },
    { elo: 900, label: 'Intermediate', seeKing: 0.18, noise: 4, captureBlind: 0.2, randomRate: 0.35 },
    { elo: 1200, label: 'Intermediate', seeKing: 0.3, noise: 3, captureBlind: 0.12, randomRate: 0.25 },
    { elo: 1500, label: 'Advanced', seeKing: 0.45, noise: 2, captureBlind: 0.06, randomRate: 0.15 },
    { elo: 1800, label: 'Advanced', seeKing: 0.65, noise: 1.2, captureBlind: 0.02, randomRate: 0.08 },
    { elo: 2200, label: 'Master', seeKing: 0.85, noise: 0.6, captureBlind: 0, randomRate: 0.03 },
    { elo: 3000, label: 'Maximum', seeKing: 1.0, noise: 0.2, captureBlind: 0, randomRate: 0 },
  ];

  // ---------------------------------------------------------------------------
  // Bots (personalities)
  // ---------------------------------------------------------------------------
  const BOTS = [
    {
      id: 'chaos', name: 'Chaos Carl', img: 'img/bots/chaos.jpg', accent: '#7b3fc4',
      tagline: 'Pure, beautiful randomness',
      intro: "Rules? Strategy? I don't even know where my pieces are going!",
      win: 'I have no idea what just happened, but I won!', lose: 'Wait, the game is over? Again!',
    },
    {
      id: 'pawnzilla', name: 'Pawnzilla', img: 'img/bots/pawnzilla.jpg', accent: '#e8761b',
      tagline: 'Loves pawns. LOVES them.',
      intro: 'RAWR! My pawns teleport straight to your back rank!',
      win: 'RAWR! Pawn power!', lose: 'Pawnzilla sad. Pawnzilla go home.',
    },
    {
      id: 'fiona', name: 'Friendly Fire Fiona', img: 'img/bots/fiona.jpg', accent: '#c0282d',
      tagline: 'Eats her own pieces',
      intro: 'Your pieces look tasty... but honestly, mine look tastier.',
      win: 'Delicious victory. Crunchy.', lose: 'I should have eaten your king instead of my bishop.',
    },
    {
      id: 'queenbee', name: 'Queen Bee', img: 'img/bots/queenbee.jpg', accent: '#e6ad12',
      tagline: 'The queen does everything',
      intro: 'Bzzz. My queen goes wherever she pleases, darling.',
      win: 'Bow to the queen. Bzzz.', lose: 'Ugh. My crown is ruined.',
    },
    {
      id: 'assassin', name: 'The Assassin', img: 'img/bots/assassin.jpg', accent: '#283a68',
      tagline: 'Hunts kings. Sees them early.',
      intro: 'I only need one move. Make yours count.',
      win: 'Target eliminated.', lose: 'Impossible... you struck first.',
    },
  ];

  // ---------------------------------------------------------------------------
  // Move generation & helpers
  // ---------------------------------------------------------------------------
  function generateMoves(board, color, friendly) {
    const moves = [];
    for (let from = 0; from < 64; from++) {
      const p = board[from];
      if (!p || p.color !== color) continue;
      for (let to = 0; to < 64; to++) {
        if (to === from) continue;
        const t = board[to];
        if (t && t.color === color && !friendly) continue;
        moves.push({ from, to });
      }
    }
    return moves;
  }

  const findKing = (board, color) => board.findIndex((p) => p && p.type === 'k' && p.color === color);
  const isPromotion = (p, to) => p.type === 'p' && (to >> 3) === (p.color === 'w' ? 7 : 0);
  const centrality = (sq) => {
    const f = sq % 8, r = sq >> 3;
    return 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)); // 0 (edge) .. 3 (center)
  };

  function material(board, color) {
    let s = 0;
    for (const p of board) if (p && p.color === color) s += VALUE[p.type];
    return s;
  }

  // ---------------------------------------------------------------------------
  // AI: choose a move
  // ---------------------------------------------------------------------------
  function chooseMove(board, color, opts) {
    const bot = opts.bot || 'chaos';
    const levelNum = Math.max(1, Math.min(10, opts.level || 5));
    const L = LEVELS[levelNum];
    const friendly = !!opts.friendly;
    const moves = generateMoves(board, color, friendly);
    if (!moves.length) return null;
    const enemyKing = findKing(board, other(color));

    // 1. King capture — if the bot notices it.
    let seeKing = L.seeKing;
    if (bot === 'assassin') seeKing = LEVELS[Math.min(10, levelNum + 2)].seeKing;
    if (bot === 'chaos') seeKing *= 0.6;
    if (enemyKing >= 0 && Math.random() < seeKing) {
      const kills = moves.filter((m) => m.to === enemyKing);
      // Humiliate: use the cheapest piece available.
      const cheapest = Math.min(...kills.map((m) => VALUE[board[m.from].type] + (board[m.from].type === 'k' ? 50 : 0)));
      const pick = rand(kills.filter((m) => VALUE[board[m.from].type] + (board[m.from].type === 'k' ? 50 : 0) === cheapest));
      return { ...pick, promo: isPromotion(board[pick.from], pick.to) ? 'q' : null };
    }

    // 2. Personality urges and plain random moves (weaker bots do this a lot).
    const candidates = moves.filter((m) => m.to !== enemyKing && !(board[m.to] && board[m.to].color === color && board[m.to].type === 'k'));
    if (!candidates.length) return null;
    const finish = (m) => ({ ...m, promo: isPromotion(board[m.from], m.to) ? (bot === 'chaos' ? rand(['q', 'r', 'b', 'n']) : 'q') : null });
    if (bot === 'fiona' && friendly && Math.random() < 0.35) {
      const snacks = candidates.filter((m) => board[m.to] && board[m.to].color === color);
      if (snacks.length) {
        const pawnSnacks = snacks.filter((m) => board[m.to].type === 'p');
        return finish(rand(pawnSnacks.length && Math.random() < 0.7 ? pawnSnacks : snacks));
      }
    }
    if (bot === 'pawnzilla' && Math.random() < 0.3) {
      const pawnMoves = candidates.filter((m) => board[m.from].type === 'p' && !(board[m.to] && board[m.to].color === color));
      if (pawnMoves.length) return finish(rand(pawnMoves));
    }
    if (bot === 'queenbee' && Math.random() < 0.3) {
      const qMoves = candidates.filter((m) => board[m.from].type === 'q' && !(board[m.to] && board[m.to].color === color));
      if (qMoves.length) return finish(rand(qMoves));
    }
    const randomRate = bot === 'chaos' ? Math.max(0.6, L.randomRate) : L.randomRate;
    if (Math.random() < randomRate) {
      const pool = candidates.filter((m) => !(board[m.to] && board[m.to].color === color)) ;
      return finish(rand(pool.length ? pool : candidates));
    }

    // 3. Otherwise score every move (the king capture is "not seen").
    const blindToCaptures = Math.random() < L.captureBlind;
    let best = null, bestScore = -Infinity;
    for (const m of moves) {
      if (m.to === enemyKing) continue;
      const p = board[m.from], t = board[m.to];
      let s = 0;
      if (t && t.color !== color) s += blindToCaptures ? 0 : VALUE[t.type] * 1.2;
      if (t && t.color === color) {
        if (t.type === 'k') continue; // never capture your own king
        s -= bot === 'fiona' ? VALUE[t.type] * 0.15 - 2.2 : VALUE[t.type] * 1.3 + 1;
      }
      if (isPromotion(p, m.to)) s += 7;
      s += centrality(m.to) * 0.12 - centrality(m.from) * 0.05;
      if (p.type === 'k') s -= 0.6; // keep the king home-ish
      // Personalities
      switch (bot) {
        case 'pawnzilla':
          if (p.type === 'p') s += 2.2 + (isPromotion(p, m.to) ? 4 : 0);
          break;
        case 'queenbee':
          if (p.type === 'q') s += 1.8 + (t && t.color !== color ? VALUE[t.type] * 0.4 : 0);
          break;
        case 'assassin':
          if (enemyKing >= 0) {
            const d = Math.max(Math.abs((m.to % 8) - (enemyKing % 8)), Math.abs((m.to >> 3) - (enemyKing >> 3)));
            if (d === 1) s += 0.8;
          }
          break;
        case 'chaos':
          s *= 0.4;
          break;
      }
      const noise = L.noise * (bot === 'chaos' ? 2.5 : 1);
      s += (Math.random() - 0.5) * noise * 2;
      if (s > bestScore) { bestScore = s; best = m; }
    }
    if (!best) best = rand(moves);
    let promo = null;
    if (isPromotion(board[best.from], best.to)) promo = bot === 'chaos' ? rand(['q', 'r', 'b', 'n']) : bot === 'pawnzilla' && Math.random() < 0.3 ? 'n' : 'q';
    return { ...best, promo };
  }

  // ---------------------------------------------------------------------------
  // Reviewer: classify a move
  // ---------------------------------------------------------------------------
  const CLASSES = {
    brilliant: { label: 'Brilliant', symbol: '!!', color: '#1baca6', score: 100 },
    great: { label: 'Great', symbol: '!', color: '#5c8bb0', score: 90 },
    good: { label: 'Good', symbol: '✓', color: '#81b64c', score: 75 },
    ok: { label: 'OK', symbol: 'ok', color: '#97af8b', score: 60 },
    miss: { label: 'Miss', symbol: '✕', color: '#ee6b55', score: 20 },
    blunder: { label: 'Blunder', symbol: '??', color: '#ca3431', score: 0 },
  };
  const ORDER = ['brilliant', 'great', 'good', 'ok', 'miss', 'blunder'];

  const LINES = {
    brilliant: [
      '{SAN} captures the king. Game over, and the coach is crying happy tears.',
      'Regicide! {SAN} is the best move on the board. Always was.',
      'You found it! The king was there for the taking and you took it.',
    ],
    great: [
      'Great! You snatched the {captured}. (Psst... the king was up for grabs too.)',
      'Huge grab! The {captured} is gone. Next time, think even bigger: the king.',
    ],
    good: [
      'Good move. The {captured} has left the building.',
      'Solid. Free {captured}! Although... the king was free too.',
      'Nice promotion! Your pawn moved up in the world.',
    ],
    ok: [
      'OK. A pawn is a pawn. But the king was right there!',
      'Fine. You took a pawn. The king is slightly disappointed in you.',
    ],
    miss: [
      'Miss! Any piece could have captured the king. Any. Piece.',
      'Missed win. The enemy king was one move away (as always).',
      'You moved your {piece} to {to}. The king thanks you for sparing it.',
      'Miss. Pro tip: drag literally anything onto the enemy king.',
    ],
    blunder: [
      'Blunder! You captured your own {captured}. Bold. Wrong, but bold.',
      'Friendly fire! Your own {captured} never saw it coming.',
      'Blunder?? That {captured} was on YOUR team!',
    ],
    selfKing: [
      'You... captured your own king. That is a new one. Game over.',
    ],
  };

  function classify(boardBefore, move) {
    const mover = boardBefore[move.from];
    const t = boardBefore[move.to];
    const enemyKing = findKing(boardBefore, other(mover.color));
    let cls, key;
    if (t && t.color !== mover.color && t.type === 'k') cls = key = 'brilliant';
    else if (t && t.color === mover.color) { cls = 'blunder'; key = t.type === 'k' ? 'selfKing' : 'blunder'; }
    else if (t && t.type === 'q') cls = key = 'great';
    else if (t && VALUE[t.type] >= 3) cls = key = 'good';
    else if (move.promo || isPromotion(mover, move.to)) { cls = 'good'; key = 'promo'; }
    else if (t) cls = key = 'ok';
    else if (enemyKing >= 0) cls = key = 'miss';
    else cls = key = 'ok';

    let lines = LINES[key];
    if (key === 'good') lines = lines.slice(0, 2);
    if (key === 'promo') lines = [LINES.good[2]];
    const text = rand(lines)
      .replace('{captured}', t ? NAMES[t.type] : '')
      .replace('{piece}', NAMES[mover.type])
      .replace('{to}', sqName(move.to));

    // Best move: capture the king with the cheapest piece.
    let best = null;
    if (enemyKing >= 0 && cls !== 'brilliant') {
      let bestFrom = -1, bestVal = Infinity;
      boardBefore.forEach((p, sq) => {
        if (p && p.color === mover.color) {
          const v = VALUE[p.type] + (p.type === 'k' ? 50 : 0);
          if (v < bestVal) { bestVal = v; bestFrom = sq; }
        }
      });
      if (bestFrom >= 0) best = { from: bestFrom, to: enemyKing, type: boardBefore[bestFrom].type, color: mover.color };
    }
    return { cls, text, best };
  }

  window.Engine = { LEVELS, BOTS, CLASSES, ORDER, VALUE, generateMoves, chooseMove, classify, material, findKing };
})();
