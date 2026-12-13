'use strict';
// How the town brain spreads its attention over the three roads, against bots that attack each road.
// For every dawn it records the brain's share of road weight per road, alongside the share of robots that came by each road.
// Usage: node train/roads.js [games per strategy=30]
const { loadGame, playGame, STRATEGIES } = require('../sim/sim.js');
const n = +process.argv[2] || 30, sum = { brain: [0, 0, 0], sent: [0, 0, 0], match: 0, dawns: 0 };
['best', 'smart', 'best+trestle-prestrike'].forEach((s, si) => { for (let i = 0; i < n; i++) {
  const g = loadGame(700000 + si * 10007 + i); g.applyDifficultyLevel('learning');
  const dawn = g.townDawn; let last = null;
  g.townDawn = function (T, night, report) { const r = dawn.apply(this, arguments);
    if (T.brain && report && !report.none) { const w = T.brain.lane, tot = w[0] + w[1] + w[2], lc = report.laneCharge, lt = lc[0] + lc[1] + lc[2] || 1;
      for (let l = 0; l < 3; l++) { sum.brain[l] += w[l] / tot; sum.sent[l] += lc[l] / lt; }
      if (w.indexOf(Math.max(...w)) === lc.indexOf(Math.max(...lc))) sum.match++; sum.dawns++; }
    return r; };
  playGame(g, STRATEGIES[s]);
} });
const pc = a => a.map(v => (100 * v / sum.dawns).toFixed(0) + '%').join(' / ');
console.log(`road weight (North Ridge / Main Road / Dry Creek): ${pc(sum.brain)}`);
console.log(`robots sent the night before:                    ${pc(sum.sent)}`);
console.log(`brain's top road = the road hit hardest last night: ${(100 * sum.match / sum.dawns).toFixed(0)}% of ${sum.dawns} dawns`);
