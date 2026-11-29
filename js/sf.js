/*
 * Stockfish 19 (lite, single-threaded WASM) running in Web Workers.
 *
 * Two independent engines:
 *   - "play":    the opponent. Strength is limited with Skill Level / UCI_Elo per level.
 *   - "analyse": the coach + eval bar. Always full strength, MultiPV 2.
 *
 * window.SF = {
 *   LEVELS,                               // 1..10 strength table
 *   available(),                          // false if workers/WASM failed
 *   bestMove(fen, level, {multipv}) -> Promise<{best, lines}>
 *   analyse(fen, {movetime}) -> Promise<{lines:[{uci, cp, mate, pv}], depth}>
 *   cancel(),                             // drop queued/running jobs (new game, undo)
 * }
 * cp / mate are from the side to move's point of view (UCI convention).
 */
(function () {
  'use strict';

  const SCRIPT = 'js/sf/stockfish-19-lite-single.js';

  // Elo values are rough guides for players, not exact ratings.
  const LEVELS = [null,
    { elo: 400, label: 'Beginner', skill: 0, depth: 1 },
    { elo: 600, label: 'Novice', skill: 1, depth: 2 },
    { elo: 800, label: 'Casual', skill: 3, depth: 3 },
    { elo: 1000, label: 'Club rookie', skill: 5, depth: 5 },
    { elo: 1200, label: 'Club player', skill: 8, depth: 7 },
    { elo: 1500, label: 'Intermediate', uciElo: 1500, movetime: 350 },
    { elo: 1800, label: 'Advanced', uciElo: 1800, movetime: 450 },
    { elo: 2100, label: 'Expert', uciElo: 2100, movetime: 600 },
    { elo: 2500, label: 'Master', uciElo: 2500, movetime: 800 },
    { elo: 3200, label: 'Full Stockfish', skill: 20, movetime: 1500 },
  ];

  let failed = false;

  class Engine {
    constructor(name, init) {
      this.name = name;
      this.queue = [];
      this.job = null;
      this.token = 0;
      this.ready = false;
      this.options = {};
      try {
        this.w = new Worker(SCRIPT);
      } catch (e) {
        failed = true;
        console.warn('Stockfish worker failed: ' + e.message);
        return;
      }
      this.w.onerror = (e) => {
        failed = true;
        console.warn('Stockfish error: ' + (e.message || e));
        if (this.job) { this.job.reject(new Error('engine crashed')); this.job = null; }
        this.queue.forEach((j) => j.reject(new Error('engine crashed')));
        this.queue = [];
      };
      this.w.onmessage = (e) => this.onLine(String(e.data));
      this.send('uci');
      for (const [k, v] of Object.entries(init || {})) this.setOption(k, v);
      this.send('isready');
    }

    send(cmd) { if (this.w) this.w.postMessage(cmd); }

    setOption(name, value) {
      if (this.options[name] === value) return;
      this.options[name] = value;
      this.send(`setoption name ${name} value ${value}`);
    }

    onLine(line) {
      if (line === 'readyok') { this.ready = true; this.pump(); return; }
      const j = this.job;
      if (!j) return;
      if (line.startsWith('info ') && line.includes(' pv ')) {
        const depth = +(/ depth (\d+)/.exec(line) || [])[1];
        const mpv = +((/ multipv (\d+)/.exec(line) || [])[1] || 1);
        const cp = / score cp (-?\d+)/.exec(line);
        const mate = / score mate (-?\d+)/.exec(line);
        const pv = line.slice(line.indexOf(' pv ') + 4).trim().split(' ');
        if (/ (lowerbound|upperbound)/.test(line)) return;
        j.depth = depth;
        j.lines[mpv - 1] = { uci: pv[0], pv, cp: cp ? +cp[1] : null, mate: mate ? +mate[1] : null, depth };
      } else if (line.startsWith('bestmove')) {
        const best = line.split(' ')[1];
        this.job = null;
        j.resolve({ best: best && best !== '(none)' ? best : null, lines: j.lines.filter(Boolean), depth: j.depth });
        this.pump();
      }
    }

    run(fen, go, opts) {
      if (!this.w || failed) return Promise.reject(new Error('Stockfish unavailable'));
      return new Promise((resolve, reject) => {
        this.queue.push({ fen, go, opts: opts || {}, resolve, reject, lines: [], depth: 0, token: this.token });
        this.pump();
      });
    }

    pump() {
      if (!this.ready || this.job || !this.queue.length) return;
      const j = this.queue.shift();
      this.job = j;
      for (const [k, v] of Object.entries(j.opts)) this.setOption(k, v);
      this.send('position fen ' + j.fen);
      this.send('go ' + j.go);
    }

    cancel() {
      this.token++;
      this.queue.forEach((j) => j.reject(new Error('cancelled')));
      this.queue = [];
      if (this.job) {
        const j = this.job;
        // Let the running search finish quietly; its result is discarded.
        j.resolve = () => {};
        j.reject = () => {};
        this.send('stop');
      }
      this.send('ucinewgame');
      this.send('isready');
      this.ready = false;
    }
  }

  let play = null, analyst = null;
  const getPlay = () => play || (play = new Engine('play', { Hash: 16 }));
  const getAnalyst = () => analyst || (analyst = new Engine('analyse', { Hash: 16, MultiPV: 2 }));

  function bestMove(fen, level, extra) {
    const L = LEVELS[Math.max(1, Math.min(10, level | 0))];
    const opts = { MultiPV: (extra && extra.multipv) || 1 };
    if (L.uciElo) { opts.UCI_LimitStrength = 'true'; opts.UCI_Elo = L.uciElo; opts['Skill Level'] = 20; }
    else { opts.UCI_LimitStrength = 'false'; opts['Skill Level'] = L.skill; }
    const go = L.depth ? `depth ${L.depth}` : `movetime ${L.movetime}`;
    return getPlay().run(fen, go, opts);
  }

  function analyse(fen, o) {
    const ms = (o && o.movetime) || 600;
    return getAnalyst().run(fen, `movetime ${ms}`);
  }

  window.SF = {
    LEVELS,
    available: () => !failed && typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined',
    warm() { if (window.SF.available()) { getPlay(); getAnalyst(); } },
    bestMove,
    analyse,
    cancel(which) {
      if (play && which !== 'analyse') play.cancel();
      if (analyst && which !== 'play') analyst.cancel();
    },
  };
})();
