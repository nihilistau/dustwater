'use strict';
// ---------- Game data ----------
const PARTS = {
  scrap: { name: 'Scrap', col: '#9a9a9a' }, gear: { name: 'Gears', col: '#d4a72c' }, wire: { name: 'Copper Wire', col: '#c96a2b' },
  glass: { name: 'Glass', col: '#8fd3e6' }, dynamite: { name: 'Dynamite', col: '#d63a2f' },
  barrel: { name: 'Gatling Barrel', col: '#556b2f' }, coil: { name: 'Tesla Coil', col: '#4b7bd1' }
};
const PART_ORDER = ['scrap', 'gear', 'wire', 'glass', 'dynamite', 'barrel', 'coil'];

// Robots are assembled from four modules: a chassis, legs, a tool and a power cell. A robot's stats and part cost
// are the sum of its modules (makeRobot). The six classic robots are blueprints: fixed designs from the same modules.
// hp = chassis.hp x legs.hpMult x cell.hpMult; speed = legs.speed x chassis.speedMult; charge to wake =
// (chassis + legs + tool charge) x cell.chargeMult; the tool gives the attack; cost and wreck are added up.
const MODULES = {
  chassis: {
    ball: { name: 'Wire Ball', desc: 'A tangle of bailing wire. Tiny and fragile.', hp: 44, speedMult: 1, charge: 1, cost: { wire: 1 }, wreck: { wire: 1 } },
    barrel: { name: 'Barrel', desc: 'An iron barrel. Cheap, middling.', hp: 48, speedMult: 1, charge: 1, cost: { scrap: 2 }, wreck: { scrap: 1 } },
    boiler: { name: 'Boiler', desc: 'A dented boiler. Room inside for something nasty.', hp: 60, speedMult: 1, charge: 1, cost: { scrap: 1 }, wreck: {} },
    stilts: { name: 'Stilt Frame', desc: 'A tall frame that lifts a gun over the brush.', hp: 100, speedMult: .7, charge: 3, cost: { scrap: 2 }, wreck: { scrap: 1 } },
    cart: { name: 'Mine Cart', desc: 'Heavy iron. Slow, very tough.', hp: 112, speedMult: .7, charge: 3, cost: { scrap: 3 }, wreck: { scrap: 2 } }
  },
  legs: {
    roll: { name: 'Rolling', desc: 'No legs: it rolls. Fast, half HP, ignores towers and rushes the Town Hall.', speed: 80, hpMult: .5, charge: 0, cost: { scrap: 1 }, hallOnly: true },
    feet: { name: 'Stompers', desc: 'Two iron feet. Ordinary.', speed: 46, hpMult: 1, charge: 0, cost: {} },
    treads: { name: 'Treads', desc: 'Slow, armoured: +25% HP.', speed: 38, hpMult: 1.25, charge: 0, cost: {} },
    spider: { name: 'Spider Legs', desc: 'Climbs straight over barricades.', speed: 40, hpMult: 1, charge: 1, cost: { wire: 1 }, climb: true }
  },
  tool: {
    spikes: { name: 'Spikes', desc: 'Pokes at whatever it bumps into.', charge: 1, cost: {}, dmg: 5, rate: .7, range: 30 },
    claw: { name: 'Claw', desc: 'One big claw. A brawler.', charge: 2, cost: {}, dmg: 7, rate: .6, range: 54 },
    drill: { name: 'Drill', desc: 'Double damage to buildings and posts.', charge: 3, cost: { gear: 1 }, dmg: 15, rate: .85, range: 56, structMult: 2 },
    bomb: { name: 'Dynamite Belly', desc: 'Explodes on the first structure it reaches.', charge: 3, cost: { dynamite: 1 }, dmg: 95, splash: 80, range: 50, explode: true },
    gatling: { name: 'Gatling Gun', desc: 'Shoots posts from long range.', charge: 5, cost: { gear: 2, barrel: 1 }, dmg: 5, rate: .14, range: 160, ranged: true, wreck: { gear: 1 } },
    tesla: { name: 'Tesla Coil', desc: 'Lightning that arcs between buildings.', charge: 6, cost: { wire: 2, coil: 1 }, dmg: 14, rate: 1.2, range: 135, chain: 3, ranged: true, zap: true, wreck: { wire: 1 } }
  },
  cell: {
    std: { name: 'Standard Cell', desc: 'Nothing special.', chargeMult: 1, hpMult: 1, dmgMult: 1, cost: {} },
    small: { name: 'Pocket Cell', desc: 'A third less charge to wake, 15% less HP.', chargeMult: .67, hpMult: .85, dmgMult: 1, cost: {} },
    big: { name: 'Big Cell', desc: '40% more charge to wake, 30% more damage.', chargeMult: 1.4, hpMult: 1, dmgMult: 1.3, cost: { wire: 1 } }
  }
};
const MODULE_SLOTS = ['chassis', 'legs', 'tool', 'cell'];
function addCost(a, b) { const o = Object.assign({}, a); Object.keys(b || {}).forEach(k => o[k] = (o[k] || 0) + b[k]); return o; }
// Build a robot's stats from its modules.
function makeRobot(m, name, desc) {
  const ch = MODULES.chassis[m.chassis], lg = MODULES.legs[m.legs], tl = MODULES.tool[m.tool], cl = MODULES.cell[m.cell];
  const r = { name, desc, mods: Object.assign({}, m),
    hp: Math.round(ch.hp * lg.hpMult * cl.hpMult), speed: Math.round(lg.speed * ch.speedMult),
    dmg: Math.round(tl.dmg * cl.dmgMult * 10) / 10, rate: tl.rate, range: tl.range,
    charge: Math.max(1, Math.round((ch.charge + lg.charge + tl.charge) * cl.chargeMult)),
    cost: [ch, lg, tl, cl].reduce((a, x) => addCost(a, x.cost), {}), wreck: addCost(ch.wreck, tl.wreck) };
  ['splash', 'chain'].forEach(k => { if (tl[k]) r[k] = tl[k]; });
  ['structMult', 'explode', 'ranged', 'zap'].forEach(k => { if (tl[k]) r[k] = tl[k]; });
  if (lg.hallOnly) r.hallOnly = true; if (lg.climb) r.climb = true;
  return r;
}
// What the town sees: swarm (light), armor (heavy), boom (explosive) or ranged.
function robotRole(d) { return d.explode ? 'boom' : d.ranged ? 'ranged' : d.hp >= 110 ? 'armor' : 'swarm'; }
// The classic robots, as blueprints.
const BLUEPRINTS = {
  roller: { name: 'Tumbleweed', desc: 'A ball of bailing wire with an eye. Fast, fragile, ignores towers and rushes the Town Hall.', mods: { chassis: 'ball', legs: 'roll', tool: 'spikes', cell: 'std' } },
  scrapper: { name: 'Scrapper', desc: 'Barrel body, one claw, zero fear. Cheap brawler.', mods: { chassis: 'barrel', legs: 'feet', tool: 'claw', cell: 'std' } },
  driller: { name: 'Driller', desc: 'A mine cart on treads with a big drill. Tough, slow, double damage to buildings.', mods: { chassis: 'cart', legs: 'treads', tool: 'drill', cell: 'std' } },
  boomer: { name: 'Boomer', desc: 'A nervous boiler stuffed with dynamite. Explodes on the first structure it reaches.', mods: { chassis: 'boiler', legs: 'feet', tool: 'bomb', cell: 'std' } },
  gatling: { name: 'Gatling Bot', desc: 'A salvaged Gatling gun on stilts. Shoots towers from long range.', mods: { chassis: 'stilts', legs: 'feet', tool: 'gatling', cell: 'std' } },
  sparky: { name: 'Sparky', desc: "Built around the town's own Tesla coil. Lightning arcs between buildings.", mods: { chassis: 'stilts', legs: 'feet', tool: 'tesla', cell: 'std' } }
};
// The classics keep the exact numbers they were balanced with, where the module sums come out a little different.
const CLASSIC = { driller: { speed: 28 }, boomer: { speed: 42 }, gatling: { speed: 30 }, sparky: { hp: 85, speed: 34, wreck: { wire: 1 } } };
// ROBOTS holds every design in play: the blueprints, plus custom designs registered by registerDesign.
const ROBOTS = {};
Object.keys(BLUEPRINTS).forEach(k => ROBOTS[k] = Object.assign(makeRobot(BLUEPRINTS[k].mods, BLUEPRINTS[k].name, BLUEPRINTS[k].desc), CLASSIC[k]));
const ROBOT_ORDER = ['roller', 'scrapper', 'driller', 'boomer', 'gatling', 'sparky'];
const designKey = m => MODULE_SLOTS.map(s => m[s]).join('-');
// Register a custom design (idempotent). A combination that matches a blueprint returns the blueprint's key.
function registerDesign(m, name) {
  const bp = Object.keys(BLUEPRINTS).find(k => MODULE_SLOTS.every(s => BLUEPRINTS[k].mods[s] === m[s])); if (bp) return bp;
  const key = 'x-' + designKey(m);
  if (!ROBOTS[key]) { ROBOTS[key] = makeRobot(m, name || autoName(m), 'Your own design.'); ROBOT_ORDER.push(key); }
  else if (name) ROBOTS[key].name = name;
  return key;
}
function autoName(m) { const tl = { spikes: 'Poker', claw: 'Clawer', drill: 'Borer', bomb: 'Bomber', gatling: 'Gunner', tesla: 'Sparker' }[m.tool], lg = { roll: 'Rolling', feet: '', treads: 'Tracked', spider: 'Spider' }[m.legs], ch = { ball: 'Wire', barrel: 'Barrel', boiler: 'Boiler', stilts: 'Stilt', cart: 'Cart' }[m.chassis]; return [lg, ch, tl].filter(Boolean).join(' ') + (m.cell === 'big' ? ' Mk II' : m.cell === 'small' ? ' Lite' : ''); }
// Spawn order inside a road's wave: tanks first, then brawlers, bombs, guns, and the rushers last.
function spawnRank(k) { const d = ROBOTS[k], role = robotRole(d); return d.hallOnly ? 5 : role === 'armor' ? 0 : role === 'swarm' ? 1 : role === 'boom' ? 2 : d.zap ? 4 : 3; }

// Town defences. minNight = first night the town can field it.
const TOWERS = {
  rifle: { name: "Rifleman's Post", hp: 120, range: 160, dmg: 10, rate: .9, cost: 30, minNight: 1, wreck: { scrap: 2 } },
  dynamite: { name: 'Dynamite Shack', hp: 120, range: 175, dmg: 18, splash: 64, rate: 2.2, cost: 50, minNight: 2, arc: true, wreck: { scrap: 1, dynamite: 1 } },
  gatling: { name: 'Gatling Nest', hp: 160, range: 125, dmg: 4, rate: .12, cost: 75, minNight: 4, wreck: { scrap: 2, gear: 1, barrel: 1 } },
  cannon: { name: 'Cannon', hp: 190, range: 220, dmg: 48, rate: 3, cost: 90, minNight: 6, ball: true, wreck: { scrap: 3, gear: 1 } },
  tesla: { name: 'Tesla Coil', hp: 160, range: 145, dmg: 13, chain: 3, rate: 1.6, cost: 115, minNight: 8, zap: true, wreck: { wire: 2, coil: 1 } }
};
const BARRICADE = { name: 'Barricade', hp: 170, cost: 22, wreck: { scrap: 2 } };

const SITES = {
  junk: { name: 'Town Junkyard', desc: 'Busted wagons, bedframes and a mountain of bottles. Quiet pickings.', loot: [['scrap', 3, 6], ['gear', 0, 1], ['glass', 1, 2]], risk: 4 },
  rail: { name: 'Rail Yard', desc: 'Spikes, telegraph wire, gears, the odd crate of blasting powder. The town will notice.', loot: [['scrap', 1, 3], ['gear', 1, 2], ['wire', 1, 3], ['dynamite', 0, 1]], risk: 14 },
  mine: { name: 'Deep Mine', desc: "The old works below. Dynamite caches the miners left behind, and copper.", loot: [['dynamite', 1, 2], ['scrap', 0, 2], ['wire', 1, 2]], risk: 0 },
  field: { name: "Last Night's Battlefield", desc: 'Wreckage from both sides. Clear it before the town does.', field: true, risk: 6 }
};

const WEATHER = [
  { name: 'Sunny', icon: '☀️', f: 1, w: 5 }, { name: 'Fair', icon: '🌤️', f: .8, w: 4 },
  { name: 'Overcast', icon: '☁️', f: .45, w: 2 }, { name: 'Dust Storm', icon: '🌪️', f: .15, w: 1, townBonus: 35 }
];
const SOLAR_PER_PANEL = 4, LAST_NIGHT = 12;

// The town's growth curve. sim/sim.js tunes against these; see sim/README.md.
const TUNING = {
  budgetBase: 70, budgetPerNight: 26, // dawn budget = base + perNight x night + paranoia x paranoiaBudget (+ carry-over)
  paranoiaBudget: 1 / 3, budgetCarry: 120,
  hallRegen: 30, // Town Hall HP repaired every dawn
  hallDmgParanoia: 1 / 30, // paranoia gained per point of Hall damage
  vetPerNight: .06, // new towers get this much extra HP per night
  crews: 2, // towers the town can build or upgrade per dawn (barricades and Hall work don't count)
  rubbleNights: 3, // a wrecked tower leaves rubble: the town can't build on that slot for this many dawns
  brain: 0, // 1 = the trained town brain (js/brain.js) picks roads, counters, barricades and lies instead of the hand-written rules
  counterSkill: 1, // chance the town builds the right counter to what it has seen (otherwise a random tower)
  deputiesBase: 3, deputiesEvery: 4.5 // deputies firing from the Hall: base + floor(night / every). The biggest lever on difficulty by far.
};

// Difficulty: each level replaces some TUNING numbers for the run (see applyDifficulty). Calibrated with sim/sim.js.
const TUNING_BASE = Object.assign({}, TUNING);
const DIFFICULTY = {
  // Win rates, best bot / smart bot (200 games, seeds 3 and 4), retuned after the fixed-step fire-rate fix made the
  // town's guns fire as fast as they should: easy 46/60%, normal 23/42%, hard 16/30%, Pinkerton 4/9%.
  easy: { name: 'Greenhorn', desc: 'A sleepy town: only two deputies at the start and an empty treasury.', tuning: { deputiesBase: 2, deputiesEvery: 3, budgetBase: 25, budgetPerNight: 20 } },
  normal: { name: 'Prospector', desc: 'The town as intended.', tuning: {} },
  hard: { name: 'Desperado', desc: 'A town that saw you coming: new deputies keep arriving.', tuning: { deputiesEvery: 3.5 } },
  // the trained town brain (js/brain.js) with a leaner town to make up for it
  learning: { name: 'Pinkerton', desc: 'A town that learns. Its brain was trained on thousands of simulated sieges, and it lies on the telegraph when it knows you are listening.', tuning: { brain: 1, deputiesBase: 2, deputiesEvery: 5, budgetBase: 50, budgetPerNight: 20 } }
};
function applyDifficultyLevel(key) { Object.assign(TUNING, TUNING_BASE, (DIFFICULTY[key] || DIFFICULTY.normal).tuning); }

// The town's sun mirrors (from the night it can field Tesla Coils): each sits on a standing building's roof and powers
// its coils. Tesla damage x (base + perMirror x mirrors) x (dim + (1 - dim) x today's sunshine). A wrecked building
// loses its mirror.
const MIRRORS = { max: 4, cost: 40, base: .75, perMirror: .1, dim: .6, order: ['bank', 'saloon', 'store', 'hotel', 'smithy', 'sheriff'] };
// The player's barometer: a one-time Workshop build that shows the next two days' weather.
const BAROMETER = { scrap: 2, glass: 1, gear: 1 };

// "The mine remembers": unlocks bought between runs with memory cores. A run earns 1 core for each night
// robots were actually sent out, 1 for each town building wrecked (including the night the run ends), and
// +8 for a win. Staying in the mine banks charge and earns nothing. Unlocks apply to every new game.
const META = {
  win: 8,
  unlocks: {
    panel: { name: 'Old Solar Array', desc: 'Start with 4 solar panels instead of 3.', cost: 5 },
    driller: { name: 'Mothballed Driller', desc: 'Start with a Driller in the mine.', cost: 6 },
    battery: { name: 'Spare Battery Bank', desc: 'Start with 60 battery capacity and 20 charge.', cost: 6 },
    dynamite: { name: 'Forgotten Cache', desc: 'Start with 3 extra dynamite.', cost: 4 },
    owl: { name: 'Clockwork Owl', desc: 'The first scout each day costs no robot.', cost: 8 }
  }
};

// Rally orders at night (the mine's steam whistle): cost in battery charge, and how far from the mine robots can still change road.
const RALLY = { cost: 3, x: 480 };

// Rail sabotage. Every job raises the guard: ambush chance = guardStep x jobs so far (capped).
const RAIL = {
  trestle: { name: 'Blow the Coyote Trestle', cost: { dynamite: 2 }, x: 1000 },
  derail: { name: 'Derail the next train', cost: { dynamite: 1 }, x: 430 },
  maxDelay: 3, supplyCut: .5, // a cut line costs the town this share of its next dawn's budget
  deputyCut: 'night', // and its deputies: 'night' = one fewer for the next night, 'forever' = one fewer for good, 'none'
  guardStep: .15, guardMax: .6,
  crates: 70, // what a Denver shipment adds to the town's budget if it arrives
  freight: [['scrap', 1, 3], ['wire', 0, 2], ['gear', 0, 1]],
  denverLoot: { scrap: 4, gear: 2, dynamite: 2 }, barrelChance: .4
};

// Town buildings along North Ridge (Saloon, Bank, Store) and Dry Creek (Hotel, Sheriff, Smithy). Robots on those
// roads can be sent at one of them instead of the Hall. A wrecked building shakes the Hall (hallHit) and switches
// off a perk of the town's. The town rebuilds one building per dawn with one of its crews; it is back up the
// dawn after, and the Hall gets its hallHit back.
const BLDG = {
  hp: 320, hallHit: 120, repairCost: 40,
  // the town's memory of attacks on each side road's buildings: heat = 0.5 x old + this night's damage (1 = a building's worth).
  // At guardHeat (two nights of hits) it builds a guard post by the buildings; at upgradeHeat (about three) it upgrades a rifle guard post.
  guardHeat: 1.3, upgradeHeat: 1.7,
  repairOrder: ['sheriff', 'hotel', 'bank', 'smithy', 'store', 'saloon'],
  info: {
    saloon: { name: 'Saloon', perk: 'The town frets less: its fear rises half as fast.', lost: 'Fear rises half as fast' },
    bank: { name: 'Bank', perk: 'Funds the town: a quarter less money at dawn while it is down.', lost: '-25% money at dawn' },
    store: { name: 'General Store', perk: 'Sells the lumber: no barricades while it is down.', lost: 'No barricades' },
    hotel: { name: 'Hotel', perk: 'Boards the carpenters: one fewer crew at dawn while it is down.', lost: 'One fewer crew' },
    sheriff: { name: "Sheriff's Office", perk: 'Houses the deputies: one fewer deputy while it is down.', lost: 'One fewer deputy' },
    smithy: { name: 'Smithy', perk: 'Forges the guns: no tower upgrades while it is down.', lost: 'No upgrades' }
  }
};

// ---------- Lane geometry ----------
const LANES = [{ name: 'North Ridge', y: 270, w: 18 }, { name: 'Main Road', y: 395, w: -14 }, { name: 'Dry Creek', y: 520, w: 20 }];
const SLOT_X = [560, 690, 810, 912], SLOT_SIDE = [-1, 1, -1, 1], BARRICADE_X = 962, GUARD = 4;
const GUARD_SLOT = { 0: { x: 1084, y: 306 }, 2: { x: 1094, y: 512 } };
(function buildLanes() {
  function cr(p0, p1, p2, p3, t) { const t2 = t * t, t3 = t2 * t; return .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
  LANES.forEach((L, i) => {
    const y = L.y, pts = [[150, y], [380, y + L.w], [620, y - L.w], [950, y], [1060, (y + 395) / 2], [1112, 395]];
    const P = [pts[0]].concat(pts, [pts[pts.length - 1]]), S = [];
    for (let k = 0; k < pts.length - 1; k++) for (let j = 0; j < 24; j++) { const t = j / 24; S.push({ x: cr(P[k][0], P[k + 1][0], P[k + 2][0], P[k + 3][0], t), y: cr(P[k][1], P[k + 1][1], P[k + 2][1], P[k + 3][1], t) }); }
    S.push({ x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] });
    let d = 0; S.forEach((p, k) => { if (k) d += Math.hypot(p.x - S[k - 1].x, p.y - S[k - 1].y); p.d = d; });
    L.samples = S; L.len = d; L.index = i;
    L.at = s => { s = Math.max(0, Math.min(L.len, s)); let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].d < s) lo = m; else hi = m; } const a = S[lo], b = S[hi], f = (s - a.d) / ((b.d - a.d) || 1); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; };
    L.sAtX = x => { let best = S[0]; S.forEach(p => { if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p; }); return best; };
    L.slots = SLOT_X.map((sx, k) => { const p = L.sAtX(sx); return { x: p.x, y: p.y + SLOT_SIDE[k] * 54 }; });
    const bp = L.sAtX(BARRICADE_X); L.bar = { x: bp.x, y: bp.y, s: bp.d };
    L.branchS = L.sAtX(1010).d; // where robots sent at a building leave the road
    // side roads get a fifth slot by the building row: a guard post the town only builds once you keep hitting buildings there
    if (i !== 1) L.slots.push({ x: GUARD_SLOT[i].x, y: GUARD_SLOT[i].y, guard: true });
  });
})();
