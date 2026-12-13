'use strict';
// Measures player-bot win rates against the trained town brain at different settings.
// Usage: node train/calibrate.js <games per strategy> <temp> <counterSkill> [off]
// TUNE='{"deputiesEvery":4}' adds TUNING overrides for the run.
const { loadGame, playGame, STRATEGIES } = require('../sim/sim.js');
const [n, temp, skill, off] = [+process.argv[2] || 40, +process.argv[3] || .6, +process.argv[4] || 1, process.argv[5] === 'off'];
const strats = ['best', 'best+trestle-prestrike', 'smart'];
const out = strats.map((s, si) => { let w = 0; for (let i = 0; i < n; i++) { const g = loadGame(500000 + si * 10007 + i); Object.assign(g.TUNING, JSON.parse(process.env.TUNE || '{}')); g.TUNING.brain = off ? 0 : 1; g.BRAIN.temp = temp; g.TUNING.counterSkill = skill; w += playGame(g, STRATEGIES[s]).won ? 1 : 0; } return `${s} ${(100 * w / n).toFixed(0)}%`; });
console.log(`${off ? 'hand-written' : 'brain temp ' + temp + ' skill ' + skill} ${process.env.TUNE || ''}: ${out.join(', ')}`);
