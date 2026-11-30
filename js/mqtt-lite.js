/* Illegal Chess: a tiny MQTT 3.1.1 client over WebSockets (QoS 0 only).
   Just enough to relay chess moves through free public brokers. No dependencies.
   window.MqttLite: new MqttLite(url).connect() → on('message', (topic, text, retained) => …) */
(function () {
  'use strict';
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function str(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
  function varLen(n) { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return out; }
  function packet(type, body) { return new Uint8Array([type, ...varLen(body.length), ...body]); }

  class MqttLite {
    constructor(url, opts = {}) {
      this.url = url;
      this.keepalive = opts.keepalive || 30;
      this.handlers = { message: [], connect: [], close: [] };
      this.subs = new Set();
      this.connected = false;
      this.closedByUser = false;
      this.buf = new Uint8Array(0);
      this.pid = 1;
      this.retry = 0;
    }
    on(ev, fn) { this.handlers[ev].push(fn); return this; }
    emit(ev, ...a) { for (const fn of this.handlers[ev]) { try { fn(...a); } catch (e) { console.warn(e); } } }

    connect() {
      this.closedByUser = false;
      let ws;
      // Credentials can be given in the URL (wss://user:pass@host/path); browsers refuse them in WebSocket URLs.
      let url = this.url, user = '', pass = '';
      const m = /^(wss?:\/\/)([^:@/]+):([^@/]*)@(.*)$/.exec(url);
      if (m) { url = m[1] + m[4]; user = decodeURIComponent(m[2]); pass = decodeURIComponent(m[3]); }
      try { ws = new WebSocket(url, ['mqtt']); } catch (e) { this.scheduleReconnect(); return this; }
      // A blocked port can hang for minutes without an error: give up after 9 s and retry.
      clearTimeout(this.openT);
      this.openT = setTimeout(() => { if (this.ws === ws && !this.connected) { try { ws.close(); } catch (_) { /* ignore */ } if (ws.onclose) ws.onclose(); } }, 9000);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;
      const id = 'ic' + Math.random().toString(36).slice(2, 12);
      ws.onopen = () => {
        // CONNECT: protocol "MQTT" level 4, clean session, keepalive
        const flags = 0x02 | (user ? 0x80 : 0) | (user ? 0x40 : 0);
        const body = [...str('MQTT'), 4, flags, this.keepalive >> 8, this.keepalive & 255, ...str(id), ...(user ? [...str(user), ...str(pass)] : [])];
        ws.send(packet(0x10, body));
      };
      ws.onmessage = (e) => this.feed(new Uint8Array(e.data));
      ws.onclose = ws.onerror = () => {
        if (this.ws !== ws) return;
        this.ws = null;
        const was = this.connected;
        this.connected = false;
        clearInterval(this.pingT);
        if (was) this.emit('close');
        if (!this.closedByUser) this.scheduleReconnect();
      };
      return this;
    }
    scheduleReconnect() {
      clearTimeout(this.reT);
      const wait = Math.min(15000, 800 * 2 ** this.retry++) + Math.random() * 400;
      this.reT = setTimeout(() => { if (!this.closedByUser) this.connect(); }, wait);
    }
    close() {
      this.closedByUser = true;
      clearTimeout(this.reT);
      clearInterval(this.pingT);
      const ws = this.ws;
      this.ws = null;
      this.connected = false;
      if (ws) { try { if (ws.readyState === 1) ws.send(new Uint8Array([0xe0, 0])); ws.close(); } catch (_) { /* ignore */ } }
    }

    // Incoming bytes may hold several packets or a partial one.
    feed(chunk) {
      const b = new Uint8Array(this.buf.length + chunk.length);
      b.set(this.buf); b.set(chunk, this.buf.length);
      let i = 0;
      while (i + 2 <= b.length) {
        let len = 0, mul = 1, j = i + 1, byte;
        do { if (j >= b.length) { this.buf = b.slice(i); return; } byte = b[j++]; len += (byte & 127) * mul; mul *= 128; } while (byte & 128);
        if (j + len > b.length) break;
        this.handle(b[i], b.subarray(j, j + len));
        i = j + len;
      }
      this.buf = b.slice(i);
    }
    handle(h, body) {
      const type = h >> 4;
      if (type === 2) { // CONNACK
        if (body[1] !== 0) { this.ws && this.ws.close(); return; }
        this.connected = true;
        this.retry = 0;
        for (const t of this.subs) this.sendSub(t);
        clearInterval(this.pingT);
        this.pingT = setInterval(() => this.raw(new Uint8Array([0xc0, 0])), (this.keepalive * 1000) / 2);
        this.emit('connect');
      } else if (type === 3) { // PUBLISH
        const qos = (h >> 1) & 3, retained = !!(h & 1);
        const tl = (body[0] << 8) | body[1];
        const topic = dec.decode(body.subarray(2, 2 + tl));
        const start = 2 + tl + (qos ? 2 : 0);
        this.emit('message', topic, dec.decode(body.subarray(start)), retained);
      }
      // SUBACK (9), PINGRESP (13): nothing to do
    }
    raw(bytes) { if (this.ws && this.ws.readyState === 1) { try { this.ws.send(bytes); return true; } catch (_) { /* ignore */ } } return false; }
    sendSub(topic) {
      const id = this.pid = (this.pid % 65535) + 1;
      this.raw(packet(0x82, [id >> 8, id & 255, ...str(topic), 0]));
    }
    subscribe(topic) { this.subs.add(topic); if (this.connected) this.sendSub(topic); }
    unsubscribe(topic) {
      this.subs.delete(topic);
      if (!this.connected) return;
      const id = this.pid = (this.pid % 65535) + 1;
      this.raw(packet(0xa2, [id >> 8, id & 255, ...str(topic)]));
    }
    publish(topic, text, retain) {
      if (!this.connected) return false;
      return this.raw(packet(0x30 | (retain ? 1 : 0), [...str(topic), ...enc.encode(text)]));
    }
  }
  window.MqttLite = MqttLite;
})();
