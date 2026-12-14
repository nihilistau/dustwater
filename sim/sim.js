'use strict';
// Headless balance simulator for Dustwater.
// It loads the game's own rules (art.js for geometry, data.js, town.js, battle.js) into a sandbox, so the
// town AI and the night battles are the real thing. The day/night flow from js/main.js is mirrored here,
// because main.js is tied to the page. If you change a rule in main.js (scavenging, nightfall, launch,
// endNight, tap, sabotage), change it here too.
//
// Usage: node sim/sim.js [games per strategy, default 200] [seed, default 1] [strategy names...]
// Set DIFF=easy or DIFF=hard to play at another difficulty.
const fs = require('fs'), path = require('path'), vm = require('vm');

// ---------- load the game rules ----------
let SOURCES = null, OVERRIDES = {};
// Change balance numbers for this run without touching the game files: setOverrides({ TUNING: { hallRegen: 30 }, RAIL: { supplyCut: .75 } }).
function setOverrides(o) { OVERRIDES = o || {}; }
function loadGame(seed) {
  const files = SOURCES || (SOURCES = ['art.js', 'data.js', 'brain-weights.js', 'brain.js', 'dialogue.js', 'lines.js', 'town.js', 'battle.js'].filter(f => fs.existsSync(path.join(__dirname, '..', 'js', f))).map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8')));
  const exportsList = 'newTown townDawn telegram gazette newBattle stepBattle recallAll rally packBattle unpackBattle BATTLE_DT normalizeSave SAVE_VERSION coresForRun LANES TOWERS ROBOTS ROBOT_ORDER SITES WEATHER SOLAR_PER_PANEL LAST_NIGHT RAIL BARRICADE TUNING BLDG BUILDINGS GUARD DIFFICULTY applyDifficultyLevel registerDesign clamp MIRRORS META BRAIN'.split(' ');
  // Sound is a no-op here; every SFX.x() call just returns.
  const ctx = vm.createContext({ SFX: new Proxy({}, { get: () => () => { } }), console });
  vm.runInContext(`Math.random = (() => { let s = ${seed >>> 0 || 1}; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();`, ctx);
  const g = vm.runInContext(files.join('\n;\n') + `\n;({ ${exportsList.join(', ')}, rand: () => Math.random() })`, ctx);
  if (process.env.DIFF) g.applyDifficultyLevel(process.env.DIFF); // DIFF=easy|normal|hard node sim/sim.js ...
  Object.keys(OVERRIDES).forEach(k => Object.assign(g[k], OVERRIDES[k]));
  return g;
}

// ---------- a player bot ----------
// opts.bank: hold the robots until the battery is (nearly) full, then go all-in. Otherwise attack every night.
// opts.trestle: 'late' blows the trestle when the Cavalry is close, 'asap' whenever it can.
// opts.derail: splice the telegraph each day and derail the train when a telegram mentions Denver crates.
function playGame(g, opts) {
  const { RAIL, ROBOTS, SITES, WEATHER, LANES, TOWERS } = g, R = g.rand;
  const P = { day: 1, parts: { scrap: 4, gear: 1, wire: 2, glass: 1, dynamite: 1, barrel: 0, coil: 0 }, robots: { roller: 2, scrapper: 3, driller: 0, boomer: 0, gatling: 0, sparky: 0 },
    panels: 3, cap: 40, charge: 10, weather: WEATHER[0], wrecks: {} };
  const T = g.newTown(); let night = 0;
  // opts.swap: { blueprint: modules } builds a custom design in place of that blueprint (same slot in the build order)
  const swap = {}; Object.keys(opts.swap || {}).forEach(bp => { const k = g.registerDesign(opts.swap[bp]); P.robots[k] = P.robots[k] || 0; swap[bp] = k; });
  const S = k => swap[k] || k;
  const st = { hallDmg: 0, lowestHall: 1, trestles: 0, derailCrates: 0, derailFreight: 0, ambushes: 0, cratesArrived: 0, taps: 0, launches: 0, bldgLost: 0 };
  const can = c => Object.keys(c).every(k => (P.parts[k] || 0) >= c[k]), pay = c => Object.keys(c).forEach(k => P.parts[k] -= c[k]);
  const cheapest = () => ['roller', 'scrapper', 'boomer', 'driller', 'gatling', 'sparky'].find(k => P.robots[k] > 0);
  const roll = () => { const tot = WEATHER.reduce((a, w) => a + w.w, 0); let r = R() * tot; for (const w of WEATHER) if ((r -= w.w) < 0) return w; return WEATHER[0]; };
  const reserve = () => (opts.trestle ? 2 : 0) + (opts.derail ? 1 : 0);

  // mirrors scavenge() in main.js
  function scavenge(key) {
    const S = SITES[key], got = {};
    if (S.field) { Object.assign(got, P.wrecks); P.wrecks = {}; }
    else S.loot.forEach(([k, a, b]) => { const n = a + Math.floor(R() * (b - a + 1)); if (n) got[k] = (got[k] || 0) + n; });
    Object.keys(got).forEach(k => P.parts[k] += got[k]); T.paranoia = g.clamp(T.paranoia + S.risk, 0, 100);
  }
  // mirrors tap() in main.js; returns the telegram text
  function tap() {
    P.parts.scrap--; const tg = g.telegram(T), chance = .15 + .1 * T.taps; T.taps++; st.taps++;
    if (!T.knowsTap && R() < chance) { T.knowsTap = true; T.paranoia = g.clamp(T.paranoia + 8, 0, 100); }
    return tg.text;
  }
  // mirrors sabotage() in main.js
  function sabotage(kind) {
    pay(RAIL[kind].cost);
    const caught = R() < Math.min(RAIL.guardMax, RAIL.guardStep * T.railJobs); T.railJobs++;
    if (caught) { const k = cheapest(); if (k) P.robots[k]--; T.paranoia = g.clamp(T.paranoia + 6, 0, 100); T.news.push('foiled'); st.ambushes++; return; }
    if (kind === 'trestle') { T.lastNight++; T.lineCut = true; T.paranoia = g.clamp(T.paranoia + 10, 0, 100); T.news.push('trestle'); st.trestles++; return; }
    const got = {};
    if (T.shipment) { Object.assign(got, RAIL.denverLoot); if (R() < RAIL.barrelChance) got.barrel = 1; T.shipment = null; T.news.push('derail'); T.paranoia = g.clamp(T.paranoia + 15, 0, 100); st.derailCrates++; }
    else { RAIL.freight.forEach(([k, a, b]) => { const n = a + Math.floor(R() * (b - a + 1)); if (n) got[k] = n; }); T.news.push('freight'); T.paranoia = g.clamp(T.paranoia + 8, 0, 100); st.derailFreight++; }
    Object.keys(got).forEach(k => P.parts[k] += got[k]);
  }

  function day() {
    let slots = 3;
    // Denver crates are only ordered when the town is scared, so only bother splicing the line once the town is Nervous (the HUD shows this).
    if (opts.derail && slots && P.parts.scrap >= 1 && T.paranoia >= 40) { slots--; const text = tap();
      if (/DENVER/.test(text) && slots && P.parts.dynamite >= 1) { slots--; sabotage('derail'); } }
    const delayed = T.lastNight - g.LAST_NIGHT;
    // 'prestrike': blow the line the day before the battery fills, so the town is short of money on the night of the big attack.
    const gain = Math.round(P.panels * g.SOLAR_PER_PANEL * .85), full = P.cap * .95;
    const when = opts.trestle === 'asap' || (opts.trestle === 'late' && night >= T.lastNight - 3) || (opts.trestle === 'prestrike' && P.charge + gain < full && P.charge + 2 * gain >= full);
    if (opts.trestle && slots && delayed < RAIL.maxDelay && P.parts.dynamite >= 2 && when) { slots--; sabotage('trestle'); }
    // Scavenging: the battlefield when there's salvage, otherwise the Deep Mine (the town never notices),
    // with a quiet Junkyard trip only when glass or scrap runs short (opts.scav = 'junk' always uses the Junkyard).
    while (slots-- > 0) {
      if (Object.keys(P.wrecks).some(k => P.wrecks[k] > 0)) scavenge('field');
      else if (opts.scav === 'junk' || (P.parts.glass < 2 && P.panels < 8) || P.parts.scrap < 2) scavenge('junk');
      else if (opts.scav === 'rail' && P.parts.gear < 1 && (slots === 0 || (opts.adapt && antiSwarm()))) scavenge('rail'); // noisy trips for gears
      else scavenge('mine');
    }
    // the workshop: panels first, then the best robots the parts allow
    for (let guard = 0; guard < 40; guard++) {
      if (P.panels < 8 && can({ glass: 2, wire: 1 })) { pay({ glass: 2, wire: 1 }); P.panels++; continue; }
      if (opts.battery !== false && P.cap < (opts.maxCap || 80) && P.panels >= 5 && can({ scrap: 3, wire: 2 })) { pay({ scrap: 3, wire: 2 }); P.cap += 20; continue; }
      // opts.mix: 'boom' (default) spends dynamite on Boomers; 'rush' keeps a few Boomers to crack towers
      // and puts copper into Tumbleweeds, which ignore towers and run for the Hall.
      // opts.adapt: build armour (Drillers, Boomers) when the town has built against swarms, swarms when it has built cannons.
      const rush = opts.mix === 'rush' && !(opts.adapt && antiSwarm());
      const order = rush ? ['gatling', 'sparky', 'driller', 'roller', 'boomer', 'scrapper'] : ['gatling', 'sparky', 'driller', 'boomer', 'scrapper'];
      // (custom designs swapped in by opts.swap take their blueprint's place; their own cost and charge apply)
      const k = order.map(S).find(r => can(ROBOTS[r].cost) && (r !== 'boomer' || (P.parts.dynamite > reserve() && (!rush || P.robots.boomer < 6)))
        && (r !== 'roller' || P.panels >= 8 || P.parts.wire >= 2));
      if (k) { pay(ROBOTS[k].cost); P.robots[k]++; continue; }
      break;
    }
  }
  // Has the town built more against swarms (dynamite, Tesla) than against armour (cannons)?
  function antiSwarm() { const n = t => T.towers.filter(x => x.type === t).length; return n('dynamite') + n('tesla') > n('cannon') + 1; }
  // the lane with the least firepower (the bot cheats and sees every tower). With opts.adapt, towers that counter
  // the army it would send count triple: splash and Tesla against a light army, cannons against a heavy one.
  function weakestLane() {
    const n = k => P.robots[S(k)] || 0, light = n('roller') + n('scrapper') > n('driller') * 2;
    const mult = t => !opts.adapt ? 1 : (light && (t === 'dynamite' || t === 'tesla')) || (!light && t === 'cannon') ? 3 : 1;
    const score = [0, 1, 2].map(l => T.towers.filter(t => t.lane === l).reduce((a, t) => a + mult(t.type) * t.hp * TOWERS[t.type].dmg / TOWERS[t.type].rate / 100, 0) + (T.bars[l] ? T.bars[l].hp / 4 : 0));
    return score.indexOf(Math.min(...score));
  }
  // opts.bldg: send a side road's robots at a building ('perk': the most valuable one standing, by the town's own repair order;
  // 'near': the first one on the road). Otherwise side roads go to the Hall. opts.sides: prefer a side road when it's no
  // more than this much stronger than the weakest road.
  function targets(lane) {
    const t = [null, null, null]; if (!opts.bldg || lane === 1) return t;
    // 'smart': leave a row alone once the town has put a guard post among its buildings
    if (opts.bldg === 'smart' && T.towers.some(x => x.lane === lane && x.slot === g.GUARD)) return t;
    const up = g.BUILDINGS.filter(b => b.lane === lane && !T.bldg[b.key].down).map(b => b.key);
    t[lane] = opts.bldg === 'near' ? up[0] || null : g.BLDG.repairOrder.find(k => up.includes(k)) || null; return t;
  }
  function nightPlan() {
    const plan = [{}, {}, {}];
    const last = night + 1 >= T.lastNight;
    // Bank until the battery is (nearly) full, unless the Hall is already badly hurt: then finish it off.
    const finish = opts.finish !== false && T.hallHp < T.hallMax * .5 && P.charge >= 25;
    if (opts.bank && P.charge < P.cap * .95 && !last && !finish) {
      // opts.feint: once per saving cycle (battery at least 60% full), send two cheap robots down a road it doesn't mean to attack, so the town
      // spends its next dawn there (its memory weighs where charge was sent)
      if (opts.feint && !st.feinted && P.charge >= P.cap * .6) { st.feinted = true; const real = weakestLane(), fake = [0, 1, 2].filter(l => l !== real)[night % 2]; let n = 0;
        ['scrapper', 'roller'].forEach(k => { while (n < 2 && (plan[fake][k] || 0) < P.robots[k]) { plan[fake][k] = (plan[fake][k] || 0) + 1; n++; } }); }
      return plan;
    }
    st.feinted = false; // one feint per saving cycle
    const lane = weakestLane(); plan.lane = lane; let charge = P.charge;
    // opts.split: a squad of Drillers and Boomers (up to a third of the charge) goes at a building on a side road
    // while the rest of the wave takes the weakest road.
    if (opts.split) {
      const side = lane === 0 ? 2 : lane === 2 ? 0 : [0, 2][night % 2], up = g.BLDG.repairOrder.filter(k => !T.bldg[k].down && g.BUILDINGS.find(b => b.key === k).lane === side);
      if (up.length) { let squad = P.charge / 3; plan.squad = { lane: side, key: up[0] };
        ['driller', 'boomer'].forEach(k => { while ((plan[side][k] || 0) < P.robots[k] && squad >= ROBOTS[k].charge) { plan[side][k] = (plan[side][k] || 0) + 1; squad -= ROBOTS[k].charge; charge -= ROBOTS[k].charge; } }); }
    }
    const squadOf = k => plan.squad && plan.squad.lane !== lane ? (plan[plan.squad.lane][k] || 0) : 0;
    ['gatling', 'sparky', 'driller', 'boomer', 'scrapper', 'roller'].map(S).forEach(k => {
      while ((plan[lane][k] || 0) + squadOf(k) < P.robots[k] && charge >= ROBOTS[k].charge) { plan[lane][k] = (plan[lane][k] || 0) + 1; charge -= ROBOTS[k].charge; }
    });
    return plan;
  }

  while (true) {
    day();
    // nightfall
    P.charge = Math.min(P.cap, P.charge + Math.round(P.panels * g.SOLAR_PER_PANEL * P.weather.f)); P.wrecks = {};
    // launch
    const plan = nightPlan(); let cost = 0;
    for (let l = 0; l < 3; l++) Object.keys(plan[l]).forEach(k => { cost += plan[l][k] * ROBOTS[k].charge; P.robots[k] -= plan[l][k]; });
    P.charge -= cost; if (cost) st.launches++;
    const tg = targets(plan.lane); if (plan.squad) tg[plan.squad.lane] = plan.squad.key;
    T.sun = P.weather.f; // the town's Tesla Coils run on the day's sunshine too
    const B = g.newBattle(plan, T, tg);
    // Same fixed step as the page (js/battle.js BATTLE_DT). 300s is the old 20Hz × 300s cap.
    const step = g.BATTLE_DT;
    for (let i = 0; i < Math.ceil(300 / step) && !B.over; i++) g.stepBattle(B, T, step);
    // endNight
    B.robots.forEach(r => { if (!r.dead) B.returned[r.type] = (B.returned[r.type] || 0) + 1; });
    Object.keys(B.returned).forEach(k => P.robots[k] += B.returned[k]);
    P.wrecks = B.wrecks; st.hallDmg += B.report.hallDmg; st.bldgLost += B.report.bldgLost.length; st.lowestHall = Math.min(st.lowestHall, T.hallHp / T.hallMax);
    if (B.won) return { won: true, night: night + 1, ...st, delay: T.lastNight - g.LAST_NIGHT };
    night++;
    if (night >= T.lastNight) return { won: false, night, ...st, delay: T.lastNight - g.LAST_NIGHT };
    P.weather = roll(); P.day = night + 1;
    const hadShipment = !!T.shipment;
    g.townDawn(T, night, B.report, P.weather);
    if (hadShipment && !T.shipment) st.cratesArrived++;
    g.gazette(T, night, B.report, P); // clears the town's news, as the real game does
  }
}

// ---------- run ----------
// 'simple' banks charge, finishes off a hurt Hall, builds Tumbleweed-heavy and makes one Rail Yard trip for gears.
// 'best' (the strongest bot so far) also adapts: it reads the town's counters, builds the opposite and picks the road
// weakest against its own army, and it always banks a full wave instead of trickling robots in.
const SIMPLE = { bank: true, mix: 'rush', scav: 'rail' }, BEST = { ...SIMPLE, adapt: true, finish: false };
const STRATEGIES = {
  naive: { bank: false },
  bank: { bank: true },
  simple: SIMPLE,
  best: BEST,
  'best+trestle-late': { ...BEST, trestle: 'late' },
  'best+trestle-asap': { ...BEST, trestle: 'asap' },
  'best+trestle-prestrike': { ...BEST, trestle: 'prestrike' },
  'best+derail': { ...BEST, derail: true },
  'best+both': { ...BEST, trestle: 'prestrike', derail: true },
  'best+bldg': { ...BEST, bldg: 'perk' },
  'best+bldg-near': { ...BEST, bldg: 'near' },
  'best+bldg+trestle': { ...BEST, bldg: 'perk', trestle: 'prestrike' },
  'best+split': { ...BEST, split: true },
  // modular robots: one blueprint swapped for a custom design
  'best+climbers': { ...BEST, swap: { driller: { chassis: 'cart', legs: 'spider', tool: 'drill', cell: 'std' } } },
  'best+bigdrill': { ...BEST, swap: { driller: { chassis: 'cart', legs: 'treads', tool: 'drill', cell: 'big' } } },
  'best+spiderbomb': { ...BEST, swap: { boomer: { chassis: 'boiler', legs: 'spider', tool: 'bomb', cell: 'std' } } },
  'best+cheapclaw': { ...BEST, swap: { scrapper: { chassis: 'barrel', legs: 'feet', tool: 'claw', cell: 'small' } } },
  'best+tankclaw': { ...BEST, swap: { scrapper: { chassis: 'cart', legs: 'feet', tool: 'claw', cell: 'std' } } },
  'best+feint': { ...BEST, feint: true },
  'best+bldg-smart': { ...BEST, bldg: 'smart' },
  'smart': { ...BEST, bldg: 'smart', trestle: 'prestrike' },
};
if (require.main === module) {
  const n = +process.argv[2] || 200, seed = +process.argv[3] || 1, names = process.argv.slice(4).length ? process.argv.slice(4) : Object.keys(STRATEGIES);
  const pct = x => (100 * x).toFixed(0).padStart(3) + '%', avg = (a, f) => a.length ? (a.reduce((s, r) => s + f(r), 0) / a.length) : 0;
  console.log(`${n} games per strategy, seed ${seed}\n`);
  const cols = [['strategy', 23], ['wins', 6], ['±', 5], ['win night', 10], ['late wins', 10], ['hall dmg', 9], ['lowest hall', 12], ['delay', 6], ['crates seized', 14], ['freight', 8], ['ambushes', 9], ['crates arrived', 14], ['bldgs', 6]];
  console.log(cols.map(([h, w]) => h.padEnd(w)).join(' ')); // late wins: share of wins after Night 5
  names.forEach(name => {
    const res = []; for (let i = 0; i < n; i++) res.push(playGame(loadGame(seed * 100003 + i), STRATEGIES[name]));
    const wins = res.filter(r => r.won), p = wins.length / n, se = Math.sqrt(p * (1 - p) / n) * 1.96; // 95% margin
    const row = [name, pct(p), pct(se), wins.length ? avg(wins, r => r.night).toFixed(1) : '-', wins.length ? pct(wins.filter(r => r.night > 5).length / wins.length) : '-', avg(res, r => r.hallDmg).toFixed(0), pct(avg(res, r => r.lowestHall)),
      avg(res, r => r.delay).toFixed(1), avg(res, r => r.derailCrates).toFixed(2), avg(res, r => r.derailFreight).toFixed(1), avg(res, r => r.ambushes).toFixed(1), avg(res, r => r.cratesArrived).toFixed(2), avg(res, r => r.bldgLost).toFixed(1)];
    console.log(row.map((v, i) => String(v).padEnd(cols[i][1])).join(' '));
  });
}
module.exports = { loadGame, playGame, setOverrides, STRATEGIES, BEST };
