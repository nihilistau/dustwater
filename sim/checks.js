'use strict';
// Behavioral checks for the night rules. Run with: node sim/checks.js
const { loadGame } = require('./sim');
const g = loadGame(1);
let failed = 0;
function check(name, ok) { console.log(`${ok ? 'ok' : 'FAIL'}  ${name}`); if (!ok) failed++; }

function freshTown() {
  const T = g.newTown();
  T.towers.forEach(t => t.seen = false);
  T.bars.forEach(b => { if (b) b.seen = false; });
  T.deputies = 0;
  return T;
}
function run(B, T, n, dt) { for (let i = 0; i < n && !B.over; i++) g.stepBattle(B, T, dt || g.BATTLE_DT); }
function spawn(plan, T) {
  const B = g.newBattle(plan, T, [null, null, null]);
  B.sheriffCd = 1e9; T.towers.forEach(t => t.cd = 1e9);
  let guard = 0; while (!B.robots.length && guard++ < 80) g.stepBattle(B, T, g.BATTLE_DT);
  return B;
}

// 1. Staying in the mine reveals nothing.
{
  const T = freshTown();
  const B = g.newBattle([{}, {}, {}], T, [null, null, null]);
  run(B, T, 30);
  check('empty night marks no post seen', T.towers.every(t => !t.seen) && B.over);
}

// 1b. Recall before contact reveals nothing.
{
  const T = freshTown();
  const B = spawn([{}, { scrapper: 1 }, {}], T);
  check('recall starts near the mine', B.robots[0] && B.robots[0].x < 250);
  g.recallAll(B);
  check('recall before contact marks no post seen', T.towers.every(t => !t.seen) && B.report.killed === 0);
}

// 1c. A robot within range reveals that post, not a far one.
{
  const T = freshTown();
  const near = T.towers.find(t => t.lane === 1);
  const far = T.towers.find(t => t.lane === 2);
  const B = spawn([{}, { scrapper: 1 }, {}], T);
  const r = B.robots[0];
  const road = g.LANES[1].sAtX(near.x);
  r.lane = 1; r.s = road.d; r.x = near.x; r.y = near.y; r.cd = 10; B.over = false;
  g.stepBattle(B, T, g.BATTLE_DT);
  check('contact reveals the post in range', near.seen === true);
  check('a far post stays hidden', far.seen === false);
}

// 2. An exploding Boomer counts as destroyed, so the Gazette can call a wipe.
{
  const T = freshTown();
  const tw = T.towers.find(t => t.lane === 1);
  const hp = tw.hp;
  const B = spawn([{}, { boomer: 1 }, {}], T);
  const r = B.robots[0];
  r.x = tw.x; r.y = tw.y; r.cd = 0; r.hp = 500; B.over = false; B.sheriffCd = 1e9;
  g.stepBattle(B, T, g.BATTLE_DT);
  const gz = g.gazette(T, 1, B.report, {});
  check('explosion increments killed', B.report.killed === 1 && B.report.sent === 1);
  check('explosion damages the post', tw.hp < hp);
  check('wipe headline', gz.deck.indexOf('Not one contraption reached the Town Hall') >= 0);
}

// 3. Rally does not double-charge a crossing robot, and a third lane takes charge off the current target.
{
  const T = freshTown();
  const B = spawn([{ scrapper: 1 }, {}, {}], T);
  const c = g.ROBOTS.scrapper.charge;
  check('spawn charge is on the original road', B.report.laneCharge[0] === c && B.report.laneCharge[1] === 0);
  const n1 = g.rally(B, T, { lane: 1 });
  check('first rally retargets', n1 === 1 && B.robots[0].switchTo === 1 && B.report.laneCharge.join() === [0, c, 0].join());
  const snap = B.report.laneCharge.slice();
  const n2 = g.rally(B, T, { lane: 1 });
  check('rally to the same road again is free', n2 === 0 && B.report.laneCharge.join() === snap.join());
  const n3 = g.rally(B, T, { lane: 2 });
  check('third road takes charge from the current target', n3 === 1 && B.report.laneCharge.join() === [0, 0, c].join() && B.robots[0].switchTo === 2);
  const again = g.rally(B, T, { bldg: 'sheriff' });
  const goal = B.robots[0].goal;
  const n4 = g.rally(B, T, { bldg: 'sheriff' });
  check('repeating a building order does not count again', again === 1 && n4 === 0 && goal === 'sheriff' && B.robots[0].goal === goal);
}

// 4. Gatling Nest fire rate does not depend on the step size.
function gatlingShots(dt, seconds) {
  const T = freshTown();
  T.towers.length = 0;
  const slot = g.LANES[1].slots[1];
  const road = g.LANES[1].sAtX(slot.x);
  const d = g.TOWERS.gatling;
  T.towers.push({ id: 99, lane: 1, slot: 1, type: 'gatling', x: slot.x, y: slot.y, hp: 1e9, max: 1e9, cd: d.rate, seen: false, hit: 0, flash: 0, muzzle: [0, 0] });
  const B = spawn([{}, { driller: 1 }, {}], T);
  const r = B.robots[0];
  const prevSpeed = g.ROBOTS.driller.speed;
  g.ROBOTS.driller.speed = 0;
  try {
    r.s = road.d; r.hp = 1e15; r.max = 1e15; r.cd = 1e9; r.dead = false;
    T.towers[0].cd = d.rate; B.sheriffCd = 1e9; B.over = false;
    const start = r.hp;
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) {
      r.dead = false; r.cd = 1e9; r.s = road.d;
      if (!B.robots.includes(r)) B.robots.push(r);
      B.over = false; B.sheriffCd = 1e9;
      g.stepBattle(B, T, dt);
    }
    return Math.round((start - r.hp) / d.dmg);
  } finally { g.ROBOTS.driller.speed = prevSpeed; }
}
{
  const seconds = 60, ideal = seconds / g.TOWERS.gatling.rate;
  const counts = [g.BATTLE_DT, 1 / 60, 1 / 144].map(dt => gatlingShots(dt, seconds));
  console.log('   gatling shots at dt .05 / 60Hz / 144Hz:', counts.join(', '), '(ideal ~' + ideal.toFixed(0) + ')');
  const spread = Math.max(...counts) - Math.min(...counts);
  check('fire rate matches across step sizes', spread <= 1 && counts.every(n => Math.abs(n - ideal) <= 2));
  check('sim step is the shared BATTLE_DT', g.BATTLE_DT === 0.05);
}

// 5. Old saves gain the fields dawn needs, and a night-10 dawn does not throw.
{
  check('a future save version is refused', g.normalizeSave({ v: 99, P: {}, town: {} }) === null);
  const s = g.normalizeSave({ v: 1, night: 4, P: { day: 5, parts: { scrap: 1 }, robots: {} }, town: { hallHp: 400, hallMax: 1800, towers: [], bars: [null, null, null] } });
  check('v1 save gains mirrors, designs, owl flag', s && Array.isArray(s.town.mirrors) && Array.isArray(s.P.designs) && s.P.owlUsed === false && s.v === 2);
  check('v1 nights already survived still count', s.P.activeNights === 4);
  let threw = false;
  try { g.townDawn(s.town, 10, { laneCharge: [0, 0, 0], comp: { swarm: 0, armor: 0, boom: 0, ranged: 0 }, hallDmg: 0, seen: 0, towersLost: 0, bldgLost: [], bldgHit: [0, 0, 0], killed: 0, sent: 0, none: true }, g.WEATHER[0]); }
  catch (e) { threw = true; console.log('   townDawn threw', e); }
  check('dawn with Tesla unlocked does not throw', !threw && Array.isArray(s.town.mirrors));
}

// 6. Cores: idle nights pay nothing; the night a run ends still counts its wrecks.
{
  check('idle run earns no cores', g.coresForRun(0, 0, 0, false) === 0);
  check('active nights and a win', g.coresForRun(3, 1, 0, true) === 3 + 1 + g.META.win);
  check('final-night wrecks count on a loss', g.coresForRun(2, 1, 2, false) === 5);
}

// Cannonball pointers survive a save round-trip.
{
  const T = freshTown();
  const B = spawn([{}, { driller: 1 }, {}], T);
  B.shots.push({ kind: 'ball', x1: 1, y1: 2, tgt: B.robots[0], t: 0, dur: 9, dmg: 3 });
  const back = g.unpackBattle(JSON.parse(JSON.stringify(g.packBattle(B))));
  check('packed cannonball still hits its robot', back.shots.some(s => s.kind === 'ball' && s.tgt === back.robots[0]));
}

console.log(failed ? `\n${failed} failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
