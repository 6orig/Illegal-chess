/* Illegal Chess: online rooms.
   No server of our own: every message is relayed through several free public MQTT brokers
   at once (whichever are reachable). Messages are de-duplicated, and important ones
   (moves, resign, draw, chat, rematch) are acknowledged and re-sent until they arrive.

   Net.host(info, me) / Net.join(code, me) → Room
   room.on('start' | 'msg' | 'links' | 'peer' | 'error' | 'status', fn)
   room.send(type, data)      (reliable)
   room.leave() */
(function () {
  'use strict';
  // Several relays at once. The first two use the normal HTTPS port (443), which works on mobile
  // networks and Wi-Fi that block unusual ports; the others are extra backups.
  const BROKERS = [
    'wss://mqtt.eclipseprojects.io/mqtt',
    'wss://public:public@public.cloud.shiftr.io',
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt',
  ];
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
  const TOPIC = (code) => 'illegalchess/v2/room/' + code;
  const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, n * 2);

  function brokers() {
    // Tests can point the app at a local broker: localStorage['ic-brokers'] = 'ws://host:port'
    try { const o = localStorage.getItem('ic-brokers'); if (o) return o.split(',').map((s) => s.trim()).filter(Boolean); } catch (_) { /* ignore */ }
    return BROKERS;
  }
  function newCode() { return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHABET[b % ALPHABET.length]).join(''); }

  class Room {
    constructor(code, role, me) {
      this.code = code;
      this.role = role;              // 'host' | 'guest'
      this.me = me;                  // { name }
      this.cid = rid(6);
      this.peer = null;              // opponent client id
      this.peerName = '';
      this.seq = 0;
      this.seen = new Map();         // message key -> time
      this.pending = new Map();      // key -> { obj, tries }
      this.handlers = {};
      this.started = false;
      this.lastPeer = 0;
      this.peerOnline = false;
      this.closed = false;
      this.links = brokers().map((url) => {
        const l = new window.MqttLite(url);
        l.on('connect', () => { l.subscribe(TOPIC(code)); this.onLink(l); });
        l.on('close', () => this.emit('links', this.linkCount()));
        l.on('message', (t, text) => this.onRaw(text));
        l.connect();
        return l;
      });
      this.tick = setInterval(() => this.onTick(), 1000);
      this.t0 = Date.now();
    }
    on(ev, fn) { (this.handlers[ev] = this.handlers[ev] || []).push(fn); return this; }
    emit(ev, ...a) { (this.handlers[ev] || []).forEach((fn) => { try { fn(...a); } catch (e) { console.error(e); } }); }
    linkCount() { return this.links.filter((l) => l.connected).length; }

    post(obj, retain) {
      obj.c = this.cid;
      if (!obj.k) obj.k = this.cid + '.' + ++this.seq;
      const s = JSON.stringify(obj);
      let ok = false;
      for (const l of this.links) ok = l.publish(TOPIC(this.code), s, retain) || ok;
      return ok;
    }
    /** Reliable send: re-sent until the opponent acknowledges it. */
    send(t, data = {}) {
      const obj = { ...data, t, r: 1 };
      this.post(obj);
      this.pending.set(obj.k, { obj, tries: 0, at: Date.now() });
      return obj.k;
    }

    onLink(l) {
      this.emit('links', this.linkCount());
      if (this.role === 'host' && !this.started && this.info) l.publish(TOPIC(this.code), JSON.stringify({ ...this.info, t: 'room', c: this.cid, k: this.cid + '.room' }), true);
    }

    onTick() {
      const now = Date.now();
      // Re-send unacknowledged messages.
      for (const [k, p] of this.pending) {
        if (now - p.at < 2200) continue;
        if (++p.tries > 40) { this.pending.delete(k); continue; }
        p.at = now;
        this.post(p.obj);
      }
      if (this.role === 'host' && !this.started && this.info && now % 4000 < 1000) this.post({ ...this.info, t: 'room', k: this.cid + '.room' });
      if (this.role === 'guest' && !this.started) {
        if (this.peer && now % 2000 < 1000) this.post({ t: 'join', name: this.me.name, k: this.cid + '.join' });
        if (!this.peer && now - this.t0 > 15000 && !this.notFound) { this.notFound = true; this.emit('error', this.linkCount() ? 'Room not found. Check the code, or ask your friend to create a new room.' : 'Could not reach the game servers. Check your internet connection.'); }
      }
      if (this.started) {
        if (now % 4000 < 1000) this.post({ t: 'ping', n: this.pingInfo ? this.pingInfo() : 0 });
        const online = now - this.lastPeer < 14000;
        if (online !== this.peerOnline) { this.peerOnline = online; this.emit('peer', online); }
      }
      for (const [k, t] of this.seen) if (now - t > 120000) this.seen.delete(k);
    }

    onRaw(text) {
      if (!text || this.closed) return;
      let m;
      try { m = JSON.parse(text); } catch (_) { return; }
      if (!m || m.c === this.cid || !m.t) return;
      if (this.peer && m.c !== this.peer) {
        if (m.t === 'join' && this.role === 'host' && this.started) this.post({ t: 'full', to: m.c });
        return;
      }
      if (m.peer && m.peer !== this.cid) return;
      if (m.c === this.peer) {
        this.lastPeer = Date.now();
        if (!this.peerOnline && this.started) { this.peerOnline = true; this.emit('peer', true); }
      }
      if (m.r) this.post({ t: 'ack', a: m.k, peer: m.c });
      if (m.t === 'ack') { this.pending.delete(m.a); return; }
      if (this.seen.has(m.k)) return;
      this.seen.set(m.k, Date.now());
      this.dispatch(m);
    }

    dispatch(m) {
      if (this.role === 'host') {
        if (m.t === 'join' && (!this.peer || m.c === this.peer)) {
          const first = !this.peer;
          this.peer = m.c;
          this.peerName = (m.name || 'Friend').slice(0, 16);
          this.lastPeer = Date.now();
          this.seen.delete(m.k); // joins repeat until the guest sees 'start'
          if (first) { this.game = 1; this.started = true; this.clearRetained(); this.sendStart(); }
          return;
        }
      } else {
        if (m.t === 'room' && !this.peer) {
          this.peer = m.c;
          this.peerName = (m.name || 'Friend').slice(0, 16);
          this.emit('status', 'found');
          this.post({ t: 'join', name: this.me.name, k: this.cid + '.join' });
          return;
        }
        if (m.t === 'full' && m.to === this.cid) { this.emit('error', 'That room is already full.'); return; }
        if (m.t === 'start' && m.to === this.cid) {
          if (this.game && m.game <= this.game) return;
          this.game = m.game;
          this.started = true;
          this.emit('start', { color: m.hostColor === 'w' ? 'b' : 'w', oppName: this.peerName, variant: m.variant, time: m.time, rules: m.rules, game: m.game });
          return;
        }
      }
      if (m.t === 'room' || m.t === 'join' || m.t === 'ping') { if (m.t === 'ping') this.emit('msg', 'ping', m); return; }
      this.emit('msg', m.t, m);
    }

    sendStart() {
      const i = this.info;
      this.send('start', { to: this.peer, game: this.game, hostColor: i.hostColor, variant: i.variant, time: i.time, rules: i.rules });
      this.emit('start', { color: i.hostColor, oppName: this.peerName, variant: i.variant, time: i.time, rules: i.rules, game: this.game });
    }
    /** Host only: start the next game with colours swapped. */
    rematch() {
      if (this.role !== 'host') return;
      this.info.hostColor = this.info.hostColor === 'w' ? 'b' : 'w';
      this.game++;
      this.sendStart();
    }
    clearRetained() { for (const l of this.links) l.publish(TOPIC(this.code), '', true); }

    leave() {
      if (this.closed) return;
      if (this.started && this.peer) this.post({ t: 'bye', r: 0 });
      if (this.role === 'host' && !this.started) this.clearRetained();
      this.closed = true;
      clearInterval(this.tick);
      setTimeout(() => this.links.forEach((l) => l.close()), 300);
    }
  }

  /* Quick match: players looking for a game announce themselves on a lobby topic (one per variant).
     When two seekers see each other, the one with the larger id hosts a private room and invites the
     other. If the invite is not accepted in time, both go back to seeking. */
  function quick(info, me) {
    const id = Date.now().toString(36) + rid(3);
    const topic = 'illegalchess/v2/lobby/' + info.variant;
    const handlers = {};
    const emit = (ev, ...a) => (handlers[ev] || []).forEach((fn) => { try { fn(...a); } catch (e) { console.error(e); } });
    let state = 'seek', offerT = null, room = null, closed = false;
    const seen = new Set();
    const links = brokers().map((url) => {
      const l = new window.MqttLite(url);
      l.on('connect', () => { l.subscribe(topic); emit('links', links.filter((x) => x.connected).length); announce(); });
      l.on('message', (t, text) => onMsg(text));
      l.connect();
      return l;
    });
    const pub = (o) => { const sx = JSON.stringify(o); links.forEach((l) => l.publish(topic, sx, false)); };
    const announce = () => { if (state === 'seek' && !closed) pub({ t: 'seek', id, name: me.name, k: id + Date.now() }); };
    const tick = setInterval(announce, 2000);
    function onMsg(text) {
      let m; try { m = JSON.parse(text); } catch (_) { return; }
      if (!m || m.id === id || closed) return;
      const key = m.k || text; if (seen.has(key)) return; seen.add(key);
      if (m.t === 'seek' && state === 'seek' && m.id < id) {
        state = 'offer';
        room = window.Net.host(info, me);
        pub({ t: 'match', id, to: m.id, code: room.code, k: id + 'm' + Date.now() });
        emit('room', room);
        room.on('start', () => finish());
        offerT = setTimeout(() => { if (state === 'offer' && room && !room.started) { room.leave(); room = null; state = 'seek'; emit('retry'); announce(); } }, 9000);
      } else if (m.t === 'match' && m.to === id && state === 'seek') {
        state = 'done';
        room = window.Net.join(m.code, me);
        emit('room', room);
        room.on('start', () => finish());
        room.on('error', () => { if (closed) return; state = 'seek'; room = null; emit('retry'); announce(); });
      }
    }
    function finish() { state = 'done'; stop(); }
    function stop() { clearInterval(tick); clearTimeout(offerT); setTimeout(() => links.forEach((l) => l.close()), 300); }
    return {
      on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return this; },
      cancel() { closed = true; stop(); if (room && !room.started) room.leave(); },
      get links() { return links.filter((x) => x.connected).length; },
    };
  }

  window.Net = {
    BROKERS,
    brokers,
    cleanCode: (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6),
    quick,
    host(info, me, code) {
      const room = new Room(code || newCode(), 'host', me);
      room.info = { name: me.name, variant: info.variant, time: info.time, hostColor: info.hostColor, rules: info.rules, v: 2 };
      return room;
    },
    join(code, me) { return new Room(code, 'guest', me); },
  };
})();
