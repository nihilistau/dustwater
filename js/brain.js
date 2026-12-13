'use strict';
// ---------- The town brain: a tiny neural net trained by evolution (see train/) ----------
// It reads what the town remembers and decides *what the town means to do*: which roads to fortify, which
// counters to build, whether to barricade, and whether to lie on the telegraph. The words come from js/dialogue.js.
// With no trained weights loaded (BRAIN.weights === null) the town falls back to its hand-written rules.
const BRAIN = { IN: 18, H: 12, OUT: 10, weights: (typeof BRAIN_WEIGHTS !== 'undefined' ? BRAIN_WEIGHTS : null), temp: .6 };
const BRAIN_TYPES = ['rifle', 'dynamite', 'gatling', 'cannon', 'tesla'];
BRAIN.size = BRAIN.IN * BRAIN.H + BRAIN.H + BRAIN.H * BRAIN.OUT + BRAIN.OUT; // 358 numbers

function brainFeatures(T, night) {
  const c = T.comp, cs = c.swarm + c.armor + c.boom + c.ranged + 1;
  const perLane = [0, 1, 2].map(l => T.towers.filter(t => t.lane === l).length / 5);
  return [T.threat[0], T.threat[1], T.threat[2], c.swarm / cs, c.armor / cs, c.boom / cs, c.ranged / cs,
    T.paranoia / 100, night / 12, T.hallHp / T.hallMax, Math.min(T.budget || 0, 200) / 200,
    perLane[0], perLane[1], perLane[2], T.bars[0] ? 1 : 0, T.bars[1] ? 1 : 0, T.bars[2] ? 1 : 0, T.knowsTap ? 1 : 0];
}
function brainForward(w, x) {
  const { IN, H, OUT } = BRAIN, h = new Array(H), o = new Array(OUT);
  let k = 0;
  for (let j = 0; j < H; j++) { let s = 0; for (let i = 0; i < IN; i++) s += w[k++] * x[i]; h[j] = s; }
  for (let j = 0; j < H; j++) h[j] = Math.tanh(h[j] + w[k++]);
  for (let j = 0; j < OUT; j++) { let s = 0; for (let i = 0; i < H; i++) s += w[k++] * h[i]; o[j] = s; }
  for (let j = 0; j < OUT; j++) o[j] += w[k++];
  return o;
}
// Returns the town's intent for this dawn, or null if no brain is loaded.
function brainDecide(T, night) {
  const w = BRAIN.weights; if (!w || w.length !== BRAIN.size || (typeof TUNING !== 'undefined' && !TUNING.brain)) return null;
  const o = brainForward(w, brainFeatures(T, night)), sig = v => 1 / (1 + Math.exp(-v));
  const type = {}; BRAIN_TYPES.forEach((k, i) => type[k] = o[3 + i]);
  return { lane: [0, 1, 2].map(i => Math.exp(Math.max(-4, Math.min(4, o[i])))), type, bar: sig(o[8]), lie: sig(o[9]) };
}
// Pick a tower type from the brain's preferences among those the town can field (soft-max with a little temperature).
function brainPickType(BR, avail) {
  const ks = BRAIN_TYPES.filter(avail); if (!ks.length) return 'rifle';
  const ex = ks.map(k => Math.exp(BR.type[k] / BRAIN.temp)), sum = ex.reduce((a, b) => a + b);
  let r = Math.random() * sum; for (let i = 0; i < ks.length; i++) if ((r -= ex[i]) <= 0) return ks[i];
  return ks[ks.length - 1];
}
