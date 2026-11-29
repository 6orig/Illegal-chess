/*
 * Normal chess helpers: opening names, Stockfish-based move review (the same six
 * classes as Illegal mode) and bot personalities layered on top of Stockfish.
 * Uses chess.js (window.Chess) for rules.
 */
(function () {
  'use strict';

  // --- Openings (longest SAN-prefix match) ------------------------------------
  const OPENINGS = [
    ['e4', "King's Pawn Opening"],
    ['d4', "Queen's Pawn Opening"],
    ['c4', 'English Opening'],
    ['Nf3', 'Réti Opening'],
    ['g3', "King's Fianchetto Opening"],
    ['b3', 'Nimzo-Larsen Attack'],
    ['f4', "Bird's Opening"],
    ['b4', 'Polish Opening'],
    ['Nc3', 'Van Geet Opening'],
    ['e3', "Van 't Kruijs Opening"],
    ['d3', 'Mieses Opening'],
    ['g4', 'Grob Opening'],
    ['a3', 'Anderssen Opening'],
    ['h4', 'Desprez Opening'],
    ['e4 e5', 'Open Game'],
    ['e4 e5 Nf3', "King's Knight Opening"],
    ['e4 e5 Nf3 Nc6', "King's Knight Opening: Normal Variation"],
    ['e4 e5 Nf3 Nc6 Bb5', 'Ruy López Opening'],
    ['e4 e5 Nf3 Nc6 Bb5 a6', 'Ruy López: Morphy Defense'],
    ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'Ruy López: Closed'],
    ['e4 e5 Nf3 Nc6 Bb5 Nf6', 'Ruy López: Berlin Defense'],
    ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'Italian Game: Giuoco Piano'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'Italian Game: Evans Gambit'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3', 'Italian Game: Classical Variation'],
    ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'Italian Game: Two Knights Defense'],
    ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5', 'Two Knights Defense: Fried Liver territory'],
    ['e4 e5 Nf3 Nc6 d4', 'Scotch Game'],
    ['e4 e5 Nf3 Nc6 Nc3', 'Three Knights Opening'],
    ['e4 e5 Nf3 Nc6 Nc3 Nf6', 'Four Knights Game'],
    ['e4 e5 Nf3 Nc6 c3', 'Ponziani Opening'],
    ['e4 e5 Nf3 Nf6', 'Petrov Defense'],
    ['e4 e5 Nf3 d6', 'Philidor Defense'],
    ['e4 e5 Nf3 f6', 'Damiano Defense'],
    ['e4 e5 Nf3 d5', 'Elephant Gambit'],
    ['e4 e5 Nf3 f5', 'Latvian Gambit'],
    ['e4 e5 f4', "King's Gambit"],
    ['e4 e5 f4 exf4', "King's Gambit Accepted"],
    ['e4 e5 f4 Bc5', "King's Gambit Declined"],
    ['e4 e5 Nc3', 'Vienna Game'],
    ['e4 e5 Bc4', "Bishop's Opening"],
    ['e4 e5 d4', 'Center Game'],
    ['e4 e5 Qh5', 'Wayward Queen Attack'],
    ['e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7', "Scholar's Mate"],
    ['e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7', "Scholar's Mate"],
    ['e4 c5', 'Sicilian Defense'],
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Sicilian Defense: Najdorf Variation'],
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'Sicilian Defense: Dragon Variation'],
    ['e4 c5 Nf3 Nc6', 'Sicilian Defense: Old Sicilian'],
    ['e4 c5 Nf3 e6', 'Sicilian Defense: French Variation'],
    ['e4 c5 Nf3 d6', 'Sicilian Defense: Modern Variations'],
    ['e4 c5 Nc3', 'Sicilian Defense: Closed'],
    ['e4 c5 c3', 'Sicilian Defense: Alapin Variation'],
    ['e4 c5 d4', 'Sicilian Defense: Smith-Morra Gambit'],
    ['e4 c5 b4', 'Sicilian Defense: Wing Gambit'],
    ['e4 e6', 'French Defense'],
    ['e4 e6 d4 d5', 'French Defense: Normal Variation'],
    ['e4 e6 d4 d5 e5', 'French Defense: Advance Variation'],
    ['e4 e6 d4 d5 exd5', 'French Defense: Exchange Variation'],
    ['e4 e6 d4 d5 Nc3', 'French Defense: Paulsen Variation'],
    ['e4 e6 d4 d5 Nd2', 'French Defense: Tarrasch Variation'],
    ['e4 c6', 'Caro-Kann Defense'],
    ['e4 c6 d4 d5 e5', 'Caro-Kann Defense: Advance Variation'],
    ['e4 c6 d4 d5 exd5', 'Caro-Kann Defense: Exchange Variation'],
    ['e4 c6 d4 d5 Nc3', 'Caro-Kann Defense: Main Line'],
    ['e4 d5', 'Scandinavian Defense'],
    ['e4 d5 exd5 Qxd5', 'Scandinavian Defense: Main Line'],
    ['e4 d6', 'Pirc Defense'],
    ['e4 g6', 'Modern Defense'],
    ['e4 Nf6', 'Alekhine Defense'],
    ['e4 Nc6', 'Nimzowitsch Defense'],
    ['e4 b6', 'Owen Defense'],
    ['e4 a6', "St. George Defense"],
    ['e4 f5', 'Duras Gambit'],
    ['e4 g5', 'Borg Defense'],
    ['d4 d5', 'Closed Game'],
    ['d4 d5 c4', "Queen's Gambit"],
    ['d4 d5 c4 dxc4', "Queen's Gambit Accepted"],
    ['d4 d5 c4 e6', "Queen's Gambit Declined"],
    ['d4 d5 c4 c6', 'Slav Defense'],
    ['d4 d5 c4 e6 Nc3 Nf6 Nf3 c6', 'Semi-Slav Defense'],
    ['d4 d5 c4 e5', 'Albin Countergambit'],
    ['d4 d5 c4 Nc6', 'Chigorin Defense'],
    ['d4 d5 Bf4', 'London System'],
    ['d4 d5 Nf3 Nf6 Bf4', 'London System'],
    ['d4 Nf6 Bf4', 'London System'],
    ['d4 Nf6 Nf3 d5 Bf4', 'London System'],
    ['d4 d5 e3', 'Colle System'],
    ['d4 d5 Bg5', 'Pseudo-Trompowsky'],
    ['d4 d5 e4', 'Blackmar-Diemer Gambit'],
    ['d4 Nf6', 'Indian Defense'],
    ['d4 Nf6 c4', 'Indian Defense: Normal Variation'],
    ['d4 Nf6 c4 g6', "King's Indian Defense"],
    ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6', "King's Indian Defense: Normal Variation"],
    ['d4 Nf6 c4 g6 Nc3 d5', 'Grünfeld Defense'],
    ['d4 Nf6 c4 e6', 'Indian Defense: East Indian'],
    ['d4 Nf6 c4 e6 Nc3 Bb4', 'Nimzo-Indian Defense'],
    ['d4 Nf6 c4 e6 Nf3 b6', "Queen's Indian Defense"],
    ['d4 Nf6 c4 e6 g3', 'Catalan Opening'],
    ['d4 Nf6 c4 c5', 'Benoni Defense'],
    ['d4 Nf6 c4 c5 d5 b5', 'Benko Gambit'],
    ['d4 Nf6 c4 e5', 'Budapest Gambit'],
    ['d4 Nf6 Bg5', 'Trompowsky Attack'],
    ['d4 f5', 'Dutch Defense'],
    ['d4 e5', 'Englund Gambit'],
    ['d4 g6', 'Modern Defense'],
    ['d4 d6', 'Old Indian Defense'],
    ['d4 c5', 'Old Benoni Defense'],
    ['d4 b5', 'Polish Defense'],
    ['c4 e5', 'English Opening: Reversed Sicilian'],
    ['c4 c5', 'English Opening: Symmetrical'],
    ['c4 Nf6', 'English Opening: Anglo-Indian'],
    ['c4 e6', 'English Opening: Agincourt Defense'],
    ['Nf3 d5', 'Réti Opening'],
    ['Nf3 d5 c4', 'Réti Gambit'],
    ['Nf3 Nf6', 'Réti Opening: Symmetrical'],
    ['f4 e5', "From's Gambit"],
    ['e4 e5 Ke2', 'Bongcloud Attack'],
    ['e4 e5 Nf3 Nc6 Bc4 Nd4', 'Blackburne Shilling Gambit'],
    ['f3 e5 g4 Qh4', "Fool's Mate"],
    ['f3 e6 g4 Qh4', "Fool's Mate"],
    ['f4 e5 g4 Qh4', "Fool's Mate"],
    ['f4 e6 g4 Qh4', "Fool's Mate"],
  ].map(([s, n]) => [s.split(' '), n]);

  function openingName(sans) {
    const clean = sans.map((s) => s.replace(/[+#?!]/g, ''));
    let best = null, bestLen = 0;
    for (const [seq, name] of OPENINGS) {
      if (seq.length > clean.length || seq.length <= bestLen) continue;
      let ok = true;
      for (let i = 0; i < seq.length; i++) if (seq[i] !== clean[i]) { ok = false; break; }
      if (ok) { best = name; bestLen = seq.length; }
    }
    return best;
  }

  // --- Evaluation helpers -----------------------------------------------------
  /** Win chance (0..100) for White from a white-POV {cp, mate}. */
  function winW(ev) {
    if (!ev) return 50;
    if (ev.mate != null) return ev.mate > 0 ? 100 : ev.mate < 0 ? 0 : (ev.mateFor === 'w' ? 100 : 0);
    const cp = Math.max(-1500, Math.min(1500, ev.cp || 0));
    return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  }
  const winFor = (ev, color) => (color === 'w' ? winW(ev) : 100 - winW(ev));

  /** Convert a UCI line (side-to-move POV) to white POV. */
  function toWhite(line, stm) {
    if (!line) return null;
    const s = stm === 'w' ? 1 : -1;
    return { cp: line.cp == null ? null : line.cp * s, mate: line.mate == null ? null : line.mate * s, uci: line.uci, pv: line.pv };
  }

  function fmtEval(ev) {
    if (!ev) return '0.0';
    if (ev.mate != null) {
      if (ev.mate === 0) return ev.mateFor === 'w' ? '1-0' : '0-1';
      return (ev.mate > 0 ? '' : '-') + 'M' + Math.abs(ev.mate);
    }
    const v = (ev.cp || 0) / 100;
    return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  }

  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

  function uciToSan(fen, uci) {
    if (!uci) return null;
    try {
      const c = new window.Chess(fen);
      const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
      return m ? m.san : null;
    } catch (_) { return null; }
  }

  /** Did the mover leave a piece en prise on purpose (a real sacrifice)? */
  function isSacrifice(fenAfter, move) {
    if (!move || move.promotion) return false;
    const val = VALUE[move.piece];
    if (val < 3) return false;
    const gained = move.captured ? VALUE[move.captured] : 0;
    if (gained >= val) return false;
    try {
      const c = new window.Chess(fenAfter);
      const opp = move.color === 'w' ? 'b' : 'w';
      const att = c.attackers(move.to, opp);
      if (!att.length) return false;
      const minAtt = Math.min(...att.map((sq) => VALUE[c.get(sq).type] || 100));
      const defended = c.attackers(move.to, move.color).length > 0;
      return minAtt < val || !defended;
    } catch (_) { return false; }
  }

  /**
   * Review one move.
   *  before/after: white-POV evals of the positions before/after the move
   *  ({cp, mate, best, lines, second}).
   *  move: chess.js verbose move. fenBefore/fenAfter.
   */
  function classify({ before, after, move, fenBefore, fenAfter, mated }) {
    const c = move.color;
    const uci = move.from + move.to + (move.promotion || '');
    const wb = winFor(before, c);
    const wa = mated ? 100 : winFor(after, c);
    let loss = Math.max(0, wb - wa);
    const isBest = before.best === uci;
    if (isBest) loss = 0;
    const bestSan = isBest ? null : uciToSan(fenBefore, before.best);
    const second = before.second ? winFor(before.second, c) : null;
    const onlyMove = second != null && wb - second >= 18 && wb >= 30;
    const sac = loss <= 2 && wa >= 40 && isSacrifice(fenAfter, move);
    const ea = fmtEval(after), eb = fmtEval(before);
    let cls, text;
    if (mated) { cls = sac ? 'brilliant' : 'great'; text = sac ? 'Brilliant!! A sacrifice that ends in checkmate.' : 'Checkmate! A great finish.'; }
    else if (sac) { cls = 'brilliant'; text = `Brilliant!! You offer the ${NAMES[move.piece]} and Stockfish says it works (${ea}).`; }
    else if (loss <= 2 && onlyMove) { cls = 'great'; text = 'Great! The only good move here. Everything else loses ground.'; }
    else if (loss <= 2 && after.mate != null && (c === 'w' ? after.mate > 0 : after.mate < 0)) { cls = 'great'; text = `Great! There's a forced mate in ${Math.abs(after.mate)} now.`; }
    else if (loss <= 3) { cls = 'good'; text = isBest ? 'Best move. Stockfish agrees.' : 'Good move. Solid and accurate.'; }
    else if (loss <= 8) { cls = 'ok'; text = `OK. Playable, but there was something a bit stronger (${eb} → ${ea}).`; }
    else if (loss <= 20) { cls = 'miss'; text = `Miss. You missed a clearly better move (${eb} → ${ea}).`; }
    else {
      cls = 'blunder';
      if (after.mate != null && (c === 'w' ? after.mate < 0 : after.mate > 0)) text = `Blunder?? This allows mate in ${Math.abs(after.mate)}.`;
      else if (move.captured == null && after && before && Math.abs((after.cp || 0) - (before.cp || 0)) >= 250) text = `Blunder?? That hangs material. The eval drops from ${eb} to ${ea}.`;
      else text = `Blunder?? The evaluation swings from ${eb} to ${ea}.`;
    }
    const accuracy = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
    return { cls, text, bestSan, loss, accuracy, after };
  }

  // --- Bot personalities on top of Stockfish ----------------------------------
  const BOTS = [
    { id: 'stockfish', name: 'Stockfish 19', tagline: 'The real engine', intro: 'I calculate millions of positions per second. Good luck.', img: 'img/bots/stockfish.jpg', accent: '#1d6f8a',
      win: 'As calculated.', lose: 'Impossible… recalculating… you actually won.' },
    { id: 'chaos', name: 'Chaos Carl', tagline: 'Random moves, real engine', intro: 'Stockfish is in my head, but sometimes I just do whatever.', img: 'img/bots/chaos.jpg', accent: '#7b3fa0',
      win: 'Chaos wins again!', lose: 'Order… has prevailed. Ugh.' },
    { id: 'pawnzilla', name: 'Pawnzilla', tagline: 'Pawn storms only', intro: 'Pawns forward. ALL of them.', img: 'img/bots/pawnzilla.jpg', accent: '#4f8a2f',
      win: 'ROAR! The pawns have spoken.', lose: 'My pawns… they were so brave.' },
    { id: 'fiona', name: 'Trade-Happy Fiona', tagline: 'Takes everything', intro: 'If it can be captured, I will capture it.', img: 'img/bots/fiona.jpg', accent: '#a03a3a',
      win: 'Everything traded, everything won.', lose: 'Okay, maybe not every trade was good.' },
    { id: 'queenbee', name: 'Queen Bee', tagline: 'The queen does the work', intro: 'Bzz. My queen will handle this.', img: 'img/bots/queenbee.jpg', accent: '#b8860b',
      win: 'Long live the queen!', lose: 'The hive will remember this.' },
    { id: 'assassin', name: 'The Assassin', tagline: 'Checks and attacks', intro: 'I go straight for your king. Every check counts.', img: 'img/bots/assassin.jpg', accent: '#2b2b3a',
      win: 'Target eliminated.', lose: 'You saw me coming. Impressive.' },
  ];

  /**
   * Choose the bot's move. `res` is the Stockfish result (multipv lines, side-to-move POV).
   */
  function personaPick(botId, level, fen, res) {
    const best = res.best;
    if (!best || botId === 'stockfish') return best;
    const c = new window.Chess(fen);
    const legal = c.moves({ verbose: true });
    const tol = 320 - level * 28; // centipawns a personality may give up
    const top = res.lines[0];
    const score = (l) => (l.mate != null ? (l.mate > 0 ? 100000 - l.mate : -100000 - l.mate) : l.cp);
    const cands = res.lines.filter((l) => l && l.uci && top && score(top) - score(l) <= tol);
    const info = (uci) => legal.find((m) => m.from + m.to + (m.promotion || '') === uci);
    const prefer = (fn) => { const m = cands.find((l) => { const mv = info(l.uci); return mv && fn(mv); }); return m ? m.uci : best; };
    switch (botId) {
      case 'chaos': {
        if (Math.random() < Math.max(0, 0.5 - level * 0.045)) { const m = legal[Math.floor(Math.random() * legal.length)]; return m.from + m.to + (m.promotion || ''); }
        return cands.length ? cands[Math.floor(Math.random() * cands.length)].uci : best;
      }
      case 'pawnzilla': return prefer((m) => m.piece === 'p');
      case 'fiona': return prefer((m) => !!m.captured);
      case 'queenbee': return prefer((m) => m.piece === 'q');
      case 'assassin': return prefer((m) => /[+#]/.test(m.san));
      default: return best;
    }
  }

  window.Normal = { openingName, winW, winFor, toWhite, fmtEval, uciToSan, classify, BOTS, personaPick, NAMES, VALUE };
})();
