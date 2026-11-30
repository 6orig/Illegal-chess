// CI check for online play: loads the app's own js/mqtt-lite.js + js/net.js in Node and plays a
// host/join/move/chat round-trip through each public broker (and all of them together).
// Usage: node online-check.mjs [brokerUrl,...]   (Node 22+, which has a global WebSocket)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function load(override) {
  const store = new Map(override ? [['ic-brokers', override]] : []);
  const win = {
    WebSocket, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView, Promise, Error, crypto: globalThis.crypto, setTimeout, clearTimeout, setInterval, clearInterval, console, Date, Math, JSON, performance,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
  };
  win.window = win;
  const ctx = vm.createContext(win);
  for (const f of ['js/mqtt-lite.js', 'js/net.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  return win.Net;
}

const wait = (pred, ms) => new Promise((res) => { const t0 = Date.now(); const i = setInterval(() => { if (pred()) { clearInterval(i); res(true); } else if (Date.now() - t0 > ms) { clearInterval(i); res(false); } }, 100); });

async function trial(label, brokers) {
  const t0 = Date.now();
  const A = load(brokers).host({ variant: 'illegal', time: 300, hostColor: 'w', rules: { friendly: true, knightJump: false } }, { name: 'CI-Host' });
  const got = { a: [], b: [] }; let startA = null, startB = null, err = null;
  A.on('start', (i) => (startA = i)); A.on('msg', (t, m) => got.a.push([t, m])); A.on('error', (e) => (err = e));
  if (!(await wait(() => A.linkCount() > 0, 15000))) { A.leave(); return { label, ok: false, why: 'could not connect' }; }
  const tConn = Date.now() - t0;
  await sleep(800);
  const B = load(brokers).join(A.code, { name: 'CI-Guest' });
  B.on('start', (i) => (startB = i)); B.on('msg', (t, m) => got.b.push([t, m])); B.on('error', (e) => (err = e));
  const started = await wait(() => (startA && startB) || err, 25000);
  if (!started || err) { A.leave(); B.leave(); return { label, ok: false, why: err || 'no start' }; }
  const tStart = Date.now() - t0;
  A.send('move', { n: 0, from: 12, to: 28 });
  const m1 = await wait(() => got.b.some(([t]) => t === 'move'), 12000);
  B.send('move', { n: 1, from: 52, to: 36 });
  B.send('chat', { text: 'gg' });
  const m2 = await wait(() => got.a.some(([t]) => t === 'move') && got.a.some(([t]) => t === 'chat'), 12000);
  const tMoves = Date.now() - t0;
  const ok = m1 && m2 && startB.color === 'b' && startA.color === 'w' && startB.oppName === 'CI-Host';
  A.leave(); B.leave();
  return { label, ok, links: `${A.linkCount()}/${A.links.length}`, connectMs: tConn, startMs: tStart, movesMs: tMoves, why: ok ? '' : `moves ${m1}/${m2}` };
}

const all = load(null).BROKERS.slice();
const list = process.argv[2] ? [process.argv[2]] : all;
const results = [];
for (const b of list) { results.push(await trial(b, b)); await sleep(500); }
if (!process.argv[2]) results.push(await trial('ALL (as the app uses them)', null));
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.label}  ${r.ok ? `connect ${r.connectMs}ms, start ${r.startMs}ms, moves ${r.movesMs}ms` : r.why}`);
const combined = results[results.length - 1];
const port443 = results.filter((r) => /^wss:\/\/[^:]*(:[^@]*@)?[^:/]+(\/|$)/.test(r.label) && r.ok).length;
console.log(`443-relays-ok ${port443}`);
await sleep(500);
process.exit(combined.ok ? 0 : 1);
