/* Runs the Illegal Chess bot search off the main thread so the UI never freezes while it thinks. */
self.window = self;
importScripts('engine.js');
self.onmessage = (e) => {
  const d = e.data || {};
  try {
    self.Engine.setCustom(d.custom || []);
    const m = self.Engine.chooseMove(d.board, d.color, d.opts);
    self.postMessage({ id: d.id, m });
  } catch (err) {
    self.postMessage({ id: d.id, error: String(err && err.message || err) });
  }
};
