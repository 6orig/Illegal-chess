/*
 * Illegal Chess engine: movement rules, the AI opponent and the real-time move reviewer.
 *
 * Movement: any piece may move to any square, BUT it travels in a straight line
 * from its square to the target and cannot pass through other pieces. Every
 * square the line crosses must be empty; to get past a piece you have to capture
 * it first. Optionally (off by default) knights keep their classic L-shaped jump.
 *
 * AI: negamax + alpha-beta with iterative deepening in a time budget (depth 0–4) with personality
 * and "human error" models layered on top.
 */
(function () {
  'use strict';

  const FILES = 'abcdefgh';
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const sqName = (sq) => FILES[sq % 8] + (Math.floor(sq / 8) + 1);
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const WIN = 100000;

  // ---------------------------------------------------------------------------
  // Paths: squares crossed by the straight line between two square centres.
  // Exact for files, ranks and diagonals; for every other angle we take all
  // squares the segment passes through (touching a corner doesn't count, just
  // like a bishop slipping between two pieces).
  // ---------------------------------------------------------------------------
  const PATHS = new Array(4096);
  function computePath(from, to) {
    const x0 = (from % 8) + 0.5, y0 = (from >> 3) + 0.5;
    const x1 = (to % 8) + 0.5, y1 = (to >> 3) + 0.5;
    const dx = x1 - x0, dy = y1 - y0;
    const ts = [0, 1];
    if (dx) for (let k = Math.min(x0, x1) + 0.5; k < Math.max(x0, x1); k++) ts.push((k - x0) / dx);
    if (dy) for (let k = Math.min(y0, y1) + 0.5; k < Math.max(y0, y1); k++) ts.push((k - y0) / dy);
    ts.sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < ts.length - 1; i++) {
      if (ts[i + 1] - ts[i] < 1e-9) continue;
      const t = (ts[i] + ts[i + 1]) / 2;
      const sq = Math.floor(y0 + dy * t) * 8 + Math.floor(x0 + dx * t);
      if (sq !== from && sq !== to && out[out.length - 1] !== sq) out.push(sq);
    }
    return out;
  }
  for (let f = 0; f < 64; f++) for (let t = 0; t < 64; t++) PATHS[f * 64 + t] = f === t ? [] : computePath(f, t);

  const isKnightJump = (from, to) => {
    const ax = Math.abs((from % 8) - (to % 8)), ay = Math.abs((from >> 3) - (to >> 3));
    return ax * ay === 2;
  };

  const DEFAULT_RULES = { friendly: true, knightJump: false };

  // ---------------------------------------------------------------------------
  // Custom pieces (made in the piece editor). Each one has a 15×15 move grid centred
  // on the piece: 0 = no, 1 = move + capture, 2 = move only, 3 = capture only.
  // "Up" is forward for its owner, so black's grid is mirrored. `jump` = it leaps
  // over pieces; otherwise the straight path must be clear, like every Illegal piece.
  // ---------------------------------------------------------------------------
  const CUSTOM = Object.create(null);
  function setCustom(defs) {
    for (const k in CUSTOM) { delete CUSTOM[k]; delete VALUE[k]; delete NAMES[k]; }
    (defs || []).forEach((d) => {
      if (!d || !d.id || !d.grid) return;
      const g = Uint8Array.from(d.grid);
      let n = 0; for (let i = 0; i < g.length; i++) if (g[i]) n++;
      CUSTOM[d.id] = { g, jump: !!d.jump };
      VALUE[d.id] = Math.max(1, Math.min(12, Math.round(n * (d.jump ? 0.34 : 0.16)))) || 1;
      NAMES[d.id] = d.name || 'custom piece';
    });
  }
  const isCustom = (t) => !!CUSTOM[t];
  /** 0 = not in the pattern, 1 move+capture, 2 move only, 3 capture only. */
  function customCell(p, from, to) {
    const c = CUSTOM[p.type];
    const dx = (to % 8) - (from % 8);
    let dy = (to >> 3) - (from >> 3);
    if (p.color === 'b') dy = -dy;
    return c.g[(7 - dy) * 15 + dx + 7];
  }
  function customOk(board, from, to) {
    const p = board[from], c = CUSTOM[p.type];
    const v = customCell(p, from, to);
    if (!v) return false;
    const occ = !!board[to];
    if (occ && v === 2) return false;
    if (!occ && v === 3) return false;
    if (c.jump) return true;
    const path = PATHS[from * 64 + to];
    for (let i = 0; i < path.length; i++) if (board[path[i]]) return false;
    return true;
  }
  /** Why a custom piece can't make this move ('pattern' | 'moveonly' | 'captureonly'), or null. */
  function customReason(board, from, to) {
    const p = board[from];
    if (!p || !CUSTOM[p.type]) return null;
    const v = customCell(p, from, to);
    if (!v) return 'pattern';
    if (board[to] && v === 2) return 'moveonly';
    if (!board[to] && v === 3) return 'captureonly';
    return null;
  }

  /** Squares that block the move from -> to (empty array = path is clear). */
  function blockers(board, from, to, rules) {
    const p = board[from];
    if (p && CUSTOM[p.type]) return CUSTOM[p.type].jump || customReason(board, from, to) ? [] : PATHS[from * 64 + to].filter((sq) => board[sq]);
    if (p && p.type === 'n' && (rules || DEFAULT_RULES).knightJump && isKnightJump(from, to)) return [];
    return PATHS[from * 64 + to].filter((sq) => board[sq]);
  }

  function pathClear(board, from, to, rules) {
    const p = board[from];
    if (p && CUSTOM[p.type]) return customOk(board, from, to);
    if (p && p.type === 'n' && rules.knightJump && isKnightJump(from, to)) return true;
    const path = PATHS[from * 64 + to];
    for (let i = 0; i < path.length; i++) if (board[path[i]]) return false;
    return true;
  }

  /** Can the piece on `from` move to `to` under the rules (ignores whose turn it is)? */
  function canReach(board, from, to, rules) {
    rules = rules || DEFAULT_RULES;
    if (from === to) return false;
    const p = board[from], t = board[to];
    if (!p) return false;
    if (t && t.color === p.color && !rules.friendly) return false;
    return pathClear(board, from, to, rules);
  }

  function generateMoves(board, color, rules) {
    rules = rules || DEFAULT_RULES;
    const moves = [];
    for (let from = 0; from < 64; from++) {
      const p = board[from];
      if (!p || p.color !== color) continue;
      for (let to = 0; to < 64; to++) {
        if (to === from) continue;
        const t = board[to];
        if (t && t.color === color && (!rules.friendly || t.type === 'k')) continue; // never list "eat your own king"
        if (pathClear(board, from, to, rules)) moves.push({ from, to });
      }
    }
    return moves;
  }

  const findKing = (board, color) => {
    for (let i = 0; i < 64; i++) { const p = board[i]; if (p && p.type === 'k' && p.color === color) return i; }
    return -1;
  };

  /** All moves by `color` that capture the enemy king right now. */
  function kingAttacks(board, color, rules) {
    rules = rules || DEFAULT_RULES;
    const k = findKing(board, other(color));
    if (k < 0) return [];
    const out = [];
    for (let from = 0; from < 64; from++) {
      const p = board[from];
      if (p && p.color === color && pathClear(board, from, k, rules)) out.push({ from, to: k });
    }
    return out;
  }
  function canTakeKing(board, color, rules) {
    const k = findKing(board, other(color));
    if (k < 0) return false;
    for (let from = 0; from < 64; from++) {
      const p = board[from];
      if (p && p.color === color && pathClear(board, from, k, rules)) return true;
    }
    return false;
  }

  const isPromotion = (p, to) => p.type === 'p' && (to >> 3) === (p.color === 'w' ? 7 : 0);
  function applyMove(board, m) {
    const b = board.slice();
    const p = b[m.from];
    b[m.to] = m.promo || isPromotion(p, m.to) ? { ...p, type: m.promo || 'q' } : p;
    b[m.from] = null;
    return b;
  }

  const centrality = (sq) => {
    const f = sq % 8, r = sq >> 3;
    return 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5)); // 0 (edge) .. 3 (center)
  };

  function material(board, color) {
    let s = 0;
    for (const p of board) if (p && p.color === color) s += VALUE[p.type];
    return s;
  }

  /** Static evaluation from `color`'s point of view (centipawn-ish). */
  function evaluate(board, color, rules) {
    let s = 0;
    const kw = findKing(board, color), kb = findKing(board, other(color));
    for (let i = 0; i < 64; i++) {
      const p = board[i];
      if (!p) continue;
      const v = VALUE[p.type] * 100 + centrality(i) * 3;
      s += p.color === color ? v : -v;
    }
    // King shelter: friendly neighbours around each king are worth a little.
    const shelter = (k, c) => {
      if (k < 0) return 0;
      let n = 0;
      const kx = k % 8, ky = k >> 3;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = kx + dx, y = ky + dy;
        if ((dx || dy) && x >= 0 && x < 8 && y >= 0 && y < 8) { const q = board[y * 8 + x]; if (q && q.color === c) n++; }
      }
      return n * 12;
    };
    s += shelter(kw, color) - shelter(kb, other(color));
    return s;
  }

  // ---------------------------------------------------------------------------
  // Search
  // ---------------------------------------------------------------------------
  function orderMoves(board, moves) {
    for (const m of moves) {
      const t = board[m.to], p = board[m.from];
      m._o = t ? (t.color !== p.color ? 10 * VALUE[t.type] + 5 - VALUE[p.type] * 0.1 : -5) : 0;
    }
    return moves.sort((a, b) => b._o - a._o);
  }

  let nodes = 0;
  let deadline = Infinity;
  const ABORT = { aborted: true };
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  function negamax(board, color, depth, alpha, beta, rules, ply) {
    if ((++nodes & 1023) === 0 && now() > deadline) throw ABORT;
    if (canTakeKing(board, color, rules)) return WIN - ply;
    if (depth <= 0) return evaluate(board, color, rules);
    const moves = orderMoves(board, generateMoves(board, color, rules));
    if (!moves.length) return 0;
    let best = -Infinity;
    for (const m of moves) {
      const s = -negamax(applyMove(board, m), other(color), depth - 1, -beta, -alpha, rules, ply + 1);
      if (s > best) best = s;
      if (s > alpha) alpha = s;
      if (alpha >= beta) break;
    }
    return best;
  }

  /*
   * Score every root move with a search of `depth` plies after it, using
   * iterative deepening inside a time budget. Moves more than `margin`
   * centipawns worse than the best are only bounded (alpha-beta cut), which is
   * fine: they will never be picked.
   */
  function scoreRoot(board, color, depth, rules, moves, budgetMs, margin) {
    moves = orderMoves(board, moves || generateMoves(board, color, rules));
    margin = margin == null ? 150 : margin;
    let result = moves.map((m) => {
      const t = board[m.to];
      return { m, s: t && t.type === 'k' && t.color !== color ? WIN : evaluate(applyMove(board, m), color, rules) };
    });
    const start = now();
    deadline = start + (budgetMs || 300);
    for (let d = 1; d <= depth; d++) {
      nodes = 0;
      const order = result.slice().sort((a, b) => b.s - a.s);
      const next = [];
      let bestS = -Infinity;
      try {
        for (const { m } of order) {
          const t = board[m.to];
          let s;
          if (t && t.type === 'k' && t.color !== color) s = WIN;
          else {
            const alpha = bestS === -Infinity ? -Infinity : bestS - margin;
            s = -negamax(applyMove(board, m), other(color), d, -Infinity, -alpha, rules, 1);
          }
          if (s > bestS) bestS = s;
          next.push({ m, s });
        }
      } catch (e) {
        if (e !== ABORT) throw e;
        break; // keep the last fully completed depth
      }
      result = next;
      if (bestS >= WIN - 10) break; // found a forced king capture
    }
    deadline = Infinity;
    return result;
  }

  // ---------------------------------------------------------------------------
  // Strength levels
  // ---------------------------------------------------------------------------
  // seeKing   chance to notice an immediate king capture
  // randomRate chance to just play a random (non-suicidal-looking) move
  // depth     search depth after the candidate move (0 = greedy, 1 = protects its king, 2+ = sets traps)
  // focus     chance to actually use that depth (otherwise it plays greedily)
  // noise     random score jitter, in pawns
  const LEVELS = [
    null,
    { elo: 150, label: 'Beginner', seeKing: 0.3, randomRate: 0.6, depth: 0, focus: 0, noise: 4 },
    { elo: 300, label: 'Beginner', seeKing: 0.45, randomRate: 0.45, depth: 1, focus: 0.1, noise: 3 },
    { elo: 500, label: 'Novice', seeKing: 0.6, randomRate: 0.33, depth: 1, focus: 0.25, noise: 2.5 },
    { elo: 700, label: 'Novice', seeKing: 0.7, randomRate: 0.24, depth: 1, focus: 0.4, noise: 2 },
    { elo: 900, label: 'Intermediate', seeKing: 0.8, randomRate: 0.15, depth: 1, focus: 0.6, noise: 1.5 },
    { elo: 1200, label: 'Intermediate', seeKing: 0.88, randomRate: 0.1, depth: 1, focus: 0.8, noise: 1 },
    { elo: 1500, label: 'Advanced', seeKing: 0.94, randomRate: 0.05, depth: 2, focus: 0.8, noise: 0.7, budget: 250 },
    { elo: 1800, label: 'Advanced', seeKing: 0.98, randomRate: 0.02, depth: 2, focus: 0.92, noise: 0.4, budget: 350 },
    { elo: 2200, label: 'Master', seeKing: 1, randomRate: 0, depth: 3, focus: 1, noise: 0.2, budget: 500 },
    { elo: 3000, label: 'Maximum', seeKing: 1, randomRate: 0, depth: 4, focus: 1, noise: 0.05, budget: 900 },
  ];

  // ---------------------------------------------------------------------------
  // Bots (personalities)
  // ---------------------------------------------------------------------------
  const BOTS = [
    {
      id: 'chaos', name: 'Chaos Carl', img: 'img/bots/chaos.svg', accent: '#7b3fc4',
      tagline: 'Pure, beautiful randomness',
      intro: "Rules? Strategy? I don't even know where my pieces are going!",
      win: 'I have no idea what just happened, but I won!', lose: 'Wait, the game is over? Again!',
    },
    {
      id: 'pawnzilla', name: 'Pawnzilla', img: 'img/bots/pawnzilla.svg', accent: '#e8761b',
      tagline: 'Loves pawns. LOVES them.',
      intro: 'RAWR! My pawns stomp straight to your back rank!',
      win: 'RAWR! Pawn power!', lose: 'Pawnzilla sad. Pawnzilla go home.',
    },
    {
      id: 'fiona', name: 'Friendly Fire Fiona', img: 'img/bots/fiona.svg', accent: '#c0282d',
      tagline: 'Eats her own pieces',
      intro: 'Your pieces look tasty... but honestly, mine look tastier.',
      win: 'Delicious victory. Crunchy.', lose: 'I should have eaten your king instead of my bishop.',
    },
    {
      id: 'queenbee', name: 'Queen Bee', img: 'img/bots/queenbee.svg', accent: '#e6ad12',
      tagline: 'The queen does everything',
      intro: 'Bzzz. My queen goes wherever she pleases, darling.',
      win: 'Bow to the queen. Bzzz.', lose: 'Ugh. My crown is ruined.',
    },
    {
      id: 'assassin', name: 'The Assassin', img: 'img/bots/assassin.svg', accent: '#283a68',
      tagline: 'Opens lines. Hunts kings.',
      intro: 'One open line is all I need. Guard your king.',
      win: 'Target eliminated.', lose: 'Impossible... you struck first.',
    },
  ];

  // ---------------------------------------------------------------------------
  // AI: choose a move
  // ---------------------------------------------------------------------------
  function chooseMove(board, color, opts) {
    const bot = opts.bot || 'chaos';
    const levelNum = Math.max(1, Math.min(10, opts.level || 5));
    const L = LEVELS[levelNum];
    const rules = { friendly: !!opts.friendly, knightJump: !!opts.knightJump };
    const moves = generateMoves(board, color, rules);
    if (!moves.length) return null;
    const finish = (m) => ({ from: m.from, to: m.to, promo: isPromotion(board[m.from], m.to) ? (bot === 'chaos' ? rand(['q', 'r', 'b', 'n']) : bot === 'pawnzilla' && Math.random() < 0.3 ? 'n' : 'q') : null });

    // 1. King capture — if the bot notices it.
    let seeKing = L.seeKing;
    if (bot === 'assassin') seeKing = Math.min(1, seeKing + 0.2);
    if (bot === 'chaos') seeKing *= 0.75;
    const kills = kingAttacks(board, color, rules);
    if (kills.length && Math.random() < seeKing) {
      const cost = (m) => VALUE[board[m.from].type] + (board[m.from].type === 'k' ? 50 : 0);
      const cheapest = Math.min(...kills.map(cost));
      return finish(rand(kills.filter((m) => cost(m) === cheapest)));
    }

    // 2. Personality urges and plain random moves (weaker bots do this a lot).
    const own = (m) => board[m.to] && board[m.to].color === color;
    const noKing = moves.filter((m) => !(board[m.to] && board[m.to].type === 'k'));
    const pool0 = noKing.length ? noKing : moves;
    if (bot === 'fiona' && rules.friendly && Math.random() < 0.3) {
      const snacks = pool0.filter(own);
      if (snacks.length) {
        const pawnSnacks = snacks.filter((m) => board[m.to].type === 'p');
        return finish(rand(pawnSnacks.length && Math.random() < 0.7 ? pawnSnacks : snacks));
      }
    }
    const randomRate = bot === 'chaos' ? Math.max(0.5, L.randomRate) : L.randomRate;
    if (Math.random() < randomRate) {
      const pool = pool0.filter((m) => !own(m));
      return finish(rand(pool.length ? pool : pool0));
    }

    // 3. Search.
    let depth = Math.random() < L.focus ? L.depth : 0;
    if (bot === 'assassin' && depth < 1 && levelNum >= 3) depth = 1;
    const margin = Math.max(60, L.noise * 200 + (bot === 'chaos' ? 300 : 120));
    const scored = scoreRoot(board, color, depth, rules, pool0, L.budget || 150, margin);
    const enemyKing = findKing(board, other(color));
    let best = null, bestScore = -Infinity;
    for (const { m, s: raw } of scored) {
      const p = board[m.from], t = board[m.to];
      let s = raw / 100; // pawns
      if (Math.abs(raw) > WIN / 2) s = raw > 0 ? 500 + raw / 1000 : -500 + raw / 1000;
      switch (bot) {
        case 'pawnzilla':
          if (p.type === 'p') s += 1.6 + (isPromotion(p, m.to) ? 3 : 0);
          break;
        case 'queenbee':
          if (p.type === 'q') s += 1.4;
          break;
        case 'fiona':
          if (t && t.color === color) s += 1.8;
          break;
        case 'assassin':
          if (enemyKing >= 0) {
            const d = Math.max(Math.abs((m.to % 8) - (enemyKing % 8)), Math.abs((m.to >> 3) - (enemyKing >> 3)));
            s += (7 - d) * 0.08;
          }
          break;
        case 'chaos':
          if (Math.abs(s) < 400) s *= 0.4;
          break;
      }
      if (p.type === 'k' && Math.abs(s) < 400) s -= 0.3; // keep the king home-ish
      const noise = L.noise * (bot === 'chaos' ? 2 : 1);
      s += (Math.random() - 0.5) * noise * 2;
      if (s > bestScore) { bestScore = s; best = m; }
    }
    return finish(best || rand(pool0));
  }

  /** The engine's honest best move (used by the coach). */
  function bestMove(board, color, rules, depth) {
    const kills = kingAttacks(board, color, rules);
    if (kills.length) {
      const cost = (m) => VALUE[board[m.from].type] + (board[m.from].type === 'k' ? 50 : 0);
      return kills.sort((a, b) => cost(a) - cost(b))[0];
    }
    const moves = generateMoves(board, color, rules).filter((m) => !(board[m.to] && board[m.to].type === 'k'));
    if (!moves.length) return null;
    const scored = scoreRoot(board, color, depth == null ? 1 : depth, rules, moves, 120, 0);
    scored.sort((a, b) => b.s - a.s);
    return { ...scored[0].m, score: scored[0].s };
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
      'Regicide! {SAN} is the best move on the board.',
      'You found it! The path was open and you took the king.',
    ],
    forcedSac: [
      'Brilliant sacrifice! You gave up your {captured} and now nothing can save the king.',
      'Brilliant! That opens an unstoppable line to the king.',
    ],
    forced: [
      'Great move! The king is attacked and there is no way to block or escape.',
      'Great! Every defence fails. The king falls next move.',
    ],
    great: [
      'Great! You snatched the {captured}.',
      'Huge grab! The {captured} is gone.',
    ],
    good: [
      'Good move. The {captured} has left the building.',
      'Solid. Free {captured}!',
    ],
    promo: ['Nice promotion! Your pawn moved up in the world.'],
    threat: [
      'Good. You opened a line to the king. They must block it or run!',
      'Good. Your {piece} now eyes the king. Pressure!',
    ],
    openLine: [
      'Good. You sacrificed your own {captured} to open a line to the king. Spicy.',
    ],
    ok: [
      'OK. A pawn is a pawn.',
      'Fine. A pawn for your trouble.',
    ],
    quiet: [
      'OK. A quiet move. Your king is safe for now.',
      'OK. Nothing fancy, nothing hanging.',
      'OK. Repositioning the {piece}.',
    ],
    miss: [
      'Miss! The line to the king was wide open.',
      'Missed win! You could have captured the king.',
      'Miss. The king was right there, with nothing in the way.',
    ],
    missMate: [
      'Miss. You had a move that left the king with no defence.',
    ],
    hang: [
      'Blunder! Now your king can be captured. Block the line next time.',
      'Blunder?? That opens a line straight to your own king.',
      'Blunder! You left your king wide open.',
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

  /** Does `color` (to move next after `board`) have no way to stop the king capture? */
  function isForcedWin(boardAfter, attacker, rules) {
    if (!canTakeKing(boardAfter, attacker, rules)) return false;
    const def = other(attacker);
    const replies = generateMoves(boardAfter, def, rules);
    for (const r of replies) {
      const t = boardAfter[r.to];
      if (t && t.type === 'k' && t.color === attacker) return false; // they win first
      if (!canTakeKing(applyMove(boardAfter, r), attacker, rules)) return false;
    }
    return true;
  }

  function classify(boardBefore, move, rules) {
    rules = rules || DEFAULT_RULES;
    const mover = boardBefore[move.from];
    const t = boardBefore[move.to];
    const S = mover.color, O = other(S);
    const after = applyMove(boardBefore, move);
    const couldTakeKing = kingAttacks(boardBefore, S, rules);
    let cls, key;

    if (t && t.color !== S && t.type === 'k') { cls = 'brilliant'; key = 'brilliant'; }
    else if (t && t.color === S && t.type === 'k') { cls = 'blunder'; key = 'selfKing'; }
    else {
      const hangs = canTakeKing(after, O, rules);
      const friendly = !!t && t.color === S;
      if (couldTakeKing.length) { cls = hangs ? 'blunder' : 'miss'; key = 'miss'; }
      else if (hangs) { cls = 'blunder'; key = 'hang'; }
      else {
        const forced = isForcedWin(after, S, rules);
        const threat = forced || canTakeKing(after, S, rules);
        if (forced) { cls = friendly ? 'brilliant' : 'great'; key = friendly ? 'forcedSac' : 'forced'; }
        else if (friendly) { cls = threat ? 'good' : 'blunder'; key = threat ? 'openLine' : 'blunder'; }
        else if (t && t.type === 'q') { cls = 'great'; key = 'great'; }
        else if (t && VALUE[t.type] >= 3) { cls = 'good'; key = 'good'; }
        else if (move.promo || isPromotion(mover, move.to)) { cls = 'good'; key = 'promo'; }
        else if (threat) { cls = 'good'; key = 'threat'; }
        else if (t) { cls = 'ok'; key = 'ok'; }
        else { cls = 'ok'; key = 'quiet'; }
      }
    }

    const text = rand(LINES[key])
      .replace('{captured}', t ? NAMES[t.type] : '')
      .replace('{piece}', NAMES[mover.type])
      .replace('{to}', sqName(move.to));

    // Best move suggestion for the weaker classes.
    let best = null;
    if (cls === 'miss' || cls === 'blunder') {
      const b = bestMove(boardBefore, S, rules, 1);
      if (b && !(b.from === move.from && b.to === move.to)) {
        const bt = boardBefore[b.to];
        best = { from: b.from, to: b.to, type: boardBefore[b.from].type, color: S, capture: !!bt, kingCapture: !!bt && bt.type === 'k' && bt.color === O };
      }
    }
    return { cls, text, best };
  }

  (typeof window !== 'undefined' ? window : self).Engine = {
    LEVELS, BOTS, CLASSES, ORDER, VALUE, PATHS,
    setCustom, isCustom, customReason, CUSTOM, NAMES,
    generateMoves, canReach, blockers, kingAttacks, canTakeKing, chooseMove, bestMove, classify, material, findKing, applyMove,
  };
})();
