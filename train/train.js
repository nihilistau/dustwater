'use strict';
// Trains the town brain (js/brain.js) by evolution strategies against the simulator's player bots.
// The town is scored on how often it survives to the Cavalry and how much of the Town Hall is left at its lowest.
// Usage: node train/train.js [generations to run now=5] [population pairs=10] [games per strategy=3]
// Progress is kept in train/state.json, so you can run it in short bursts; delete that file to start over.
// Writes js/brain-weights.js at every checkpoint, so the game always has the latest brain.
const path = require('path'), fs = require('fs'), os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const STRATS = ['best', 'best+trestle-prestrike', 'smart', 'best+feint', 'best+derail', 'simple'];

if (!isMainThread) {
  const { loadGame, playGame, STRATEGIES } = require('../sim/sim.js');
  parentPort.on('message', ({ id, w, games }) => {
    let score = 0, wins = 0;
    for (const [seed, s] of games) {
      const g = loadGame(seed); g.BRAIN.weights = w; g.TUNING.brain = w ? 1 : 0;
      const r = playGame(g, STRATEGIES[s]);
      score += (r.won ? 0 : 1) + .25 * r.lowestHall; wins += r.won ? 1 : 0;
    }
    parentPort.postMessage({ id, score: score / games.length, wins: wins / games.length });
  });
  return;
}

const RUN = +process.argv[2] || 5, PAIRS = +process.argv[3] || 10, PER = +process.argv[4] || 3;
const SIZE = 18 * 12 + 12 + 12 * 7 + 7 + 3 + 3 * 12, SIGMA = .12, LR = .06; // must match BRAIN.size in js/brain.js
let seedState = 12345; const rnd = () => { seedState ^= seedState << 13; seedState >>>= 0; seedState ^= seedState >> 17; seedState ^= seedState << 5; seedState >>>= 0; return seedState / 4294967296; };
const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const outFile = path.join(__dirname, '..', 'js', 'brain-weights.js'), logFile = path.join(__dirname, 'log.txt');
let theta = Array.from({ length: SIZE }, () => gauss() * .1);
let m = new Array(SIZE).fill(0), v = new Array(SIZE).fill(0), done = 0, base = null; // Adam moments
const stateFile = path.join(__dirname, 'state.json');
if (fs.existsSync(stateFile)) { const S = JSON.parse(fs.readFileSync(stateFile, 'utf8')); ({ theta, m, v, done, base } = S); seedState = S.seedState;
  if (S.layout !== 'shared-roads') { // a state from the first brain (one output per road): keep its hidden layer and its tower,
    // barricade and lie outputs, and start the shared road rule at "go where the threat is"
    const old = theta, H = 12, W1 = 18 * H + H, oldRow = j => old.slice(W1 + j * H, W1 + j * H + H), oldB = j => old[W1 + 10 * H + j];
    theta = old.slice(0, W1); for (let j = 3; j < 10; j++) theta.push(...oldRow(j)); for (let j = 3; j < 10; j++) theta.push(oldB(j));
    theta.push(1.5, -.5, -.3); for (let i = 0; i < 3 * H; i++) theta.push(gauss() * .05);
    m = new Array(SIZE).fill(0); v = new Array(SIZE).fill(0); done = 0; base = null;
    fs.appendFileSync(path.join(__dirname, 'log.txt'), `--- shared road rule: warm start from the first brain (${old.length} weights) ---\n`);
  } }
const saveState = () => fs.writeFileSync(stateFile, JSON.stringify({ theta, m, v, done, base, seedState, layout: 'shared-roads' }));
const workers = Array.from({ length: Math.max(1, os.cpus().length) }, () => new Worker(__filename));
let jobs = 0; const pending = new Map();
workers.forEach(wk => wk.on('message', msg => { pending.get(msg.id)(msg); pending.delete(msg.id); }));
let rr = 0; const evalW = (w, games) => new Promise(res => { const id = jobs++; pending.set(id, res); workers[rr++ % workers.length].postMessage({ id, w, games }); });
const log = s => { console.log(s); fs.appendFileSync(logFile, s + '\n'); };
const save = (gen, info) => fs.writeFileSync(outFile, `// Trained town brain: ${SIZE} weights, generation ${gen}. ${info}\n// Made by train/train.js. Delete this file (or set BRAIN.weights = null) to go back to the hand-written town.\nconst BRAIN_WEIGHTS = [${theta.map(x => +x.toFixed(4)).join(',')}];\n`);
const valGames = []; STRATS.forEach((s, i) => { for (let k = 0; k < 10; k++) valGames.push([900000 + i * 1000 + k, s]); });

(async () => {
  if (!base) { base = await evalW(null, valGames); log(`hand-written town on validation: player wins ${(base.wins * 100).toFixed(1)}%, score ${base.score.toFixed(3)}`); }
  const last = done + RUN;
  for (let gen = done + 1; gen <= last; gen++) {
    const t0 = Date.now(), games = []; STRATS.forEach(s => { for (let k = 0; k < PER; k++) games.push([Math.floor(rnd() * 1e9), s]); });
    const eps = Array.from({ length: PAIRS }, () => Array.from({ length: SIZE }, gauss));
    const cands = []; eps.forEach(e => { cands.push(theta.map((x, i) => x + SIGMA * e[i])); cands.push(theta.map((x, i) => x - SIGMA * e[i])); });
    const res = await Promise.all(cands.map(c => evalW(c, games)));
    // rank-normalise the scores, then a step along the antithetic gradient estimate
    const order = res.map((r, i) => [r.score, i]).sort((a, b) => a[0] - b[0]), rank = new Array(res.length);
    order.forEach(([, i], k) => rank[i] = k / (res.length - 1) - .5);
    const grad = new Array(SIZE).fill(0);
    eps.forEach((e, p) => { const d = rank[2 * p] - rank[2 * p + 1]; for (let i = 0; i < SIZE; i++) grad[i] += d * e[i]; });
    for (let i = 0; i < SIZE; i++) { const gi = grad[i] / (PAIRS * SIGMA) - .002 * theta[i]; m[i] = .9 * m[i] + .1 * gi; v[i] = .999 * v[i] + .001 * gi * gi;
      theta[i] += LR * (m[i] / (1 - Math.pow(.9, gen))) / (Math.sqrt(v[i] / (1 - Math.pow(.999, gen))) + 1e-8); }
    const meanWins = res.reduce((a, r) => a + r.wins, 0) / res.length;
    let line = `gen ${gen}: population player-wins ${(meanWins * 100).toFixed(1)}%, best score ${order[order.length - 1][0].toFixed(3)} (${((Date.now() - t0) / 1000).toFixed(0)}s)`;
    if (gen % 5 === 0 || gen === last) { const val = await evalW(theta, valGames); line += ` | validation: player wins ${(val.wins * 100).toFixed(1)}% (hand-written ${(base.wins * 100).toFixed(1)}%)`; save(gen, `Validation player wins ${(val.wins * 100).toFixed(1)}% vs hand-written ${(base.wins * 100).toFixed(1)}%.`); }
    log(line); done = gen; saveState();
  }
  workers.forEach(w => w.terminate());
})();
