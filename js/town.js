'use strict';
// ---------- The town: an adaptive defender with a newspaper ----------
function pick(a, r) { return a[Math.floor((r || Math.random)() * a.length)]; }
function newTown() {
  const T = { hallMax: 1800, hallHp: 1800, deputies: 3, budget: 0, towers: [], bars: [null, null, null], paranoia: 8, threat: [0, 0, 0], comp: { swarm: 0, armor: 0, boom: 0, ranged: 0 },
    knowsTap: false, taps: 0, builds: [], belief: 1, nextId: 1, pop: 212,
    denverOrders: 0, shipment: null, lastNight: LAST_NIGHT, railJobs: 0, lineCut: false, deputiesLost: 0, rubble: [], news: [], bldg: {}, bldgHeat: [0, 0, 0], mirrors: [], sun: 1 };
  // the six buildings: x/y is where robots stand to attack (in front of the top row, behind the bottom row)
  BUILDINGS.forEach(b => T.bldg[b.key] = { key: b.key, bldg: true, lane: b.lane, x: b.x, y: b.lane === 0 ? b.y + 12 : b.y - b.h + 18, hp: BLDG.hp, max: BLDG.hp, down: false, repairing: false, hit: 0 });
  addTower(T, 1, 1, 'rifle', true); addTower(T, 0, 2, 'rifle', true); addTower(T, 2, 3, 'rifle', true);
  return T;
}
function addTower(T, lane, slot, type, seen) {
  const p = LANES[lane].slots[slot], d = TOWERS[type];
  const hp = Math.round(d.hp * (T.vet || 1)); const tw = { id: T.nextId++, lane, slot, type, x: p.x, y: p.y, hp, max: hp, cd: Math.random(), seen: !!seen, hit: 0, flash: 0, muzzle: [p.x + 24, p.y - 60] };
  T.towers = T.towers.filter(o => !(o.lane === lane && o.slot === slot)); T.towers.push(tw); return tw;
}
function moodOf(p) { return p < 20 ? 'Calm' : p < 40 ? 'Uneasy' : p < 60 ? 'Nervous' : p < 80 ? 'Panicked' : 'Hysterical'; }

// Called at dawn after night N. `report` = what the town saw last night.
function townDawn(T, night, report, weather) {
  if (!T.mirrors) T.mirrors = [];
  if (!T.bldgHeat) T.bldgHeat = [0, 0, 0];
  T.builds = []; T.lastDawn = night;
  // 0. buildings the crews started on yesterday are back up, and the Hall gets back what their collapse cost it
  const B = T.bldg, down = k => B[k].down;
  Object.values(B).forEach(b => { if (b.down && b.repairing) { b.down = b.repairing = false; T.hallHp = Math.min(T.hallMax, T.hallHp + BLDG.hallHit); T.news.push('rebuilt:' + b.key); } b.hp = b.max; });
  (report.bldgLost || []).forEach(k => { T.wrecked = (T.wrecked || 0) + 1; T.news.push('wrecked:' + k); if ((T.mirrors || []).includes(k)) { T.mirrors = T.mirrors.filter(m => m !== k); T.news.push('mirror-lost:' + k); } });
  T.bldgHeat = T.bldgHeat.map((h, l) => h * .5 + ((report.bldgHit || [])[l] || 0));
  // 1. learn: exponential memory of where & what the machines sent
  const tot = report.laneCharge.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i < 3; i++) T.threat[i] = T.threat[i] * .5 + (report.laneCharge[i] / tot) * (tot > 1 ? 1 : 0);
  Object.keys(T.comp).forEach(k => T.comp[k] = T.comp[k] * .5 + (report.comp[k] || 0));
  T.belief = T.threat.indexOf(Math.max(...T.threat));
  // 2. mood
  let fear = report.hallDmg * TUNING.hallDmgParanoia + report.seen * .5 + (report.towersLost + (report.bldgLost || []).length) * 4 - (report.seen === 0 ? 8 : 0);
  if (fear > 0 && down('saloon')) fear *= .5; // nobody at the saloon to work each other up
  T.paranoia = clamp(T.paranoia + fear, 0, 100);
  // 3. money: the boomtown keeps booming
  let budget = TUNING.budgetBase + TUNING.budgetPerNight * night + Math.floor(T.paranoia * TUNING.paranoiaBudget) + (weather && weather.townBonus || 0) + T.budget;
  const cut = T.lineCut; T.lineCut = false;
  if (cut) budget = Math.floor(budget * (1 - RAIL.supplyCut)); // no supplies came in on the cut line
  if (down('bank')) budget = Math.floor(budget * .75);
  // Denver crates come by rail: ordered at one dawn, they arrive the next, unless the train is derailed in between.
  if (T.shipment && T.shipment.due <= night) { budget += RAIL.crates; T.shipment = null; T.builds.push({ note: 'crates' }); T.news.push('crates'); }
  if (!T.shipment && ((T.paranoia > 60 && T.denverOrders === 0) || (T.paranoia > 80 && T.denverOrders === 1 && night >= 6))) {
    T.denverOrders++; T.shipment = { due: night + 1 }; T.builds.push({ note: 'denver' });
  }
  T.hallHp = Math.min(T.hallMax, T.hallHp + TUNING.hallRegen); T.vet = 1 + TUNING.vetPerNight * night; T.deputies = TUNING.deputiesBase + Math.floor(night / TUNING.deputiesEvery);
  // deputies come in by rail: a cut line keeps them away
  if (cut && RAIL.deputyCut === 'forever') T.deputiesLost++;
  T.deputies = Math.max(1, T.deputies - T.deputiesLost - (cut && RAIL.deputyCut === 'night' ? 1 : 0) - (down('sheriff') ? 1 : 0));
  T.rubble.forEach(r => r.nights--); T.rubble = T.rubble.filter(r => r.nights > 0); // crews clear the wreckage
  T.towers.forEach(t => { t.hp = t.max; });
  T.bars.forEach(b => { if (b) b.hp = b.max; });
  T.pop += 6 + Math.floor(Math.random() * 10);
  // 4. spend: pick a lane by belief, pick a counter by composition
  const upNight = night + 1, avail = k => TOWERS[k].minNight <= upNight;
  const BR = typeof brainDecide === 'function' ? brainDecide(T, night) : null; T.brain = BR; // trained intent, or null
  const counter = () => {
    const c = T.comp, top = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
    if (Math.random() > TUNING.counterSkill) return pick(Object.keys(TOWERS).filter(avail));
    if (BR) return brainPickType(BR, avail);
    if (c[top] < .5) return avail('gatling') && Math.random() < .5 ? 'gatling' : 'rifle';
    if (top === 'swarm') return avail('dynamite') ? 'dynamite' : 'rifle';
    if (top === 'armor') return avail('cannon') ? 'cannon' : avail('gatling') ? 'gatling' : 'rifle';
    if (top === 'ranged') return avail('cannon') ? 'cannon' : avail('dynamite') ? 'dynamite' : 'rifle';
    return avail('gatling') ? 'gatling' : 'rifle'; // boomers: kill them before they arrive
  };
  let guard = 0, crews = TUNING.crews - (down('hotel') ? 1 : 0);
  // rebuild one wrecked building a day, most important first: it takes a crew and the day, and stands again tomorrow
  const fix = BLDG.repairOrder.find(k => down(k) && !B[k].repairing);
  if (fix && crews > 0 && budget >= BLDG.repairCost) { B[fix].repairing = true; budget -= BLDG.repairCost; crews--; T.builds.push({ note: 'repair', key: fix }); }
  // sun mirrors for the Tesla Coils: one a day, on a standing roof, once the town has Tesla tech (no crew needed)
  if (avail('tesla') && T.mirrors.length < MIRRORS.max && budget >= MIRRORS.cost + 60) {
    const roof = MIRRORS.order.find(k => !down(k) && !T.mirrors.includes(k));
    if (roof) { T.mirrors.push(roof); budget -= MIRRORS.cost; T.builds.push({ note: 'mirror', key: roof }); T.news.push('mirror:' + roof); }
  }
  // guard the buildings the machines keep going for: a post by the row, then a better gun in it
  [0, 2].sort((a, b) => T.bldgHeat[b] - T.bldgHeat[a]).forEach(lane => {
    const heat = T.bldgHeat[lane], g = T.towers.find(t => t.lane === lane && t.slot === GUARD), blocked = T.rubble.some(r => r.lane === lane && r.slot === GUARD);
    if (crews <= 0 || blocked || heat < (g ? BLDG.upgradeHeat : BLDG.guardHeat)) return;
    let type = counter(); if (budget < TOWERS[type].cost) type = 'rifle';
    if (!g && heat >= BLDG.guardHeat && budget >= TOWERS[type].cost) { addTower(T, lane, GUARD, type, false); budget -= TOWERS[type].cost; crews--; T.builds.push({ lane, type, guard: true }); }
    else if (g && g.type === 'rifle' && type !== 'rifle' && heat >= BLDG.upgradeHeat && !down('smithy') && budget >= TOWERS[type].cost - TOWERS.rifle.cost) { budget -= TOWERS[type].cost - TOWERS.rifle.cost; addTower(T, lane, GUARD, type, false); crews--; T.builds.push({ lane, type, guard: true, upgrade: true }); }
  });
  while (guard++ < 12) {
    const w = BR ? BR.lane.map(v => v * (.85 + Math.random() * .3)) : T.threat.map(v => v + .18 + Math.random() * .25), sum = w.reduce((a, b) => a + b);
    let r = Math.random() * sum, lane = 0; while (r > w[lane]) { r -= w[lane]; lane++; } lane = Math.min(lane, 2);
    if (!T.bars[lane] && !down('store') && budget >= BARRICADE.cost && (BR ? Math.random() < BR.bar : (T.threat[lane] > .3 || night >= 3) && Math.random() < .6)) {
      const L = LANES[lane]; T.bars[lane] = { x: L.bar.x, y: L.bar.y, s: L.bar.s, hp: BARRICADE.hp + night * 12, max: BARRICADE.hp + night * 12, seen: false, lane };
      budget -= BARRICADE.cost; T.builds.push({ lane, type: 'barricade' }); continue;
    }
    if (crews <= 0) break; // the carpenters are busy
    let type = counter(); if (!BR && avail('tesla') && T.paranoia > 55 && Math.random() < .35) type = 'tesla';
    const cost = TOWERS[type].cost;
    if (budget < cost) { if (budget >= TOWERS.rifle.cost && Math.random() < .5) type = 'rifle'; else break; }
    const free = [0, 1, 2, 3].filter(s => !T.towers.some(t => t.lane === lane && t.slot === s) && !T.rubble.some(r => r.lane === lane && r.slot === s));
    if (free.length) { const s = free[Math.floor(Math.random() * free.length)]; addTower(T, lane, s, type, false); budget -= TOWERS[type].cost; T.builds.push({ lane, type }); crews--; continue; }
    const weak = T.towers.filter(t => t.lane === lane && t.slot !== GUARD && TOWERS[t.type].cost < TOWERS[type].cost).sort((a, b) => TOWERS[a.type].cost - TOWERS[b.type].cost)[0];
    if (weak && !down('smithy') && budget >= TOWERS[type].cost - TOWERS[weak.type].cost) { budget -= TOWERS[type].cost - TOWERS[weak.type].cost; addTower(T, lane, weak.slot, type, false); T.builds.push({ lane, type, upgrade: true }); crews--; continue; }
    if (budget >= 50 && T.hallMax < 3000) { T.hallMax += 40; T.hallHp += 40; budget -= 50; T.builds.push({ note: 'hall' }); continue; }
    break;
  }
  T.budget = Math.max(0, Math.min(budget, TUNING.budgetCarry));
}

// ---------- Telegraph intercepts ----------
const TYPE_TELE = { rifle: 'RIFLEMEN', dynamite: 'DYNAMITE MEN', gatling: 'GATLING GUN', cannon: 'CANNON', tesla: 'TESLA APPARATUS', barricade: 'BARRICADE' };
const COMP_TELE = { swarm: 'SMALL QUICK ONES', armor: 'BIG DRILL CARTS', boom: 'WALKING BOMBS', ranged: 'ONES THAT SHOOT BACK' };
function telegram(T) {
  let lie = T.knowsTap && Math.random() < (T.brain ? T.brain.lie : .6);
  const fromKey = pick(['sheriff', 'mayor', 'deputy']), from = { sheriff: 'SHERIFF COLT', mayor: 'MAYOR PENNYWHISTLE', deputy: 'DEPUTY HOLLIS' }[fromKey];
  // words come from the line library (js/dialogue.js + js/lines.js) when it's loaded; the old fixed text otherwise
  const F = typeof townFacts === 'function' ? townFacts(T, T.lastDawn || 0, { lie, speaker: fromKey }) : null;
  const S = (kind, extra, fallback) => (F && say(kind, Object.assign({}, F, extra))) || fallback;
  const lane = i => LANES[lie ? (i + 1 + (Math.random() < .5 ? 1 : 0)) % 3 : i].name.toUpperCase();
  const lines = []; const opener = S('tele-open', {}, ''); if (opener) lines.push(opener);
  const real = T.builds.filter(b => b.type && !b.guard);
  T.builds.filter(b => b.note === 'mirror').forEach(b => lines.push(`SUN MIRRORS ON ${BUILDINGS.find(o => o.key === b.key).sign} ROOF FOR THE TESLA STOP`));
  T.builds.filter(b => b.guard).forEach(b => lines.push(`${TYPE_TELE[b.type]} TO GUARD THE ${BUILDINGS.filter(o => o.lane === (lie ? 2 - b.lane : b.lane)).map(o => o.sign).join(' AND ')} STOP`));
  if (real.length) {
    const by = {}; real.forEach(b => { (by[b.lane] = by[b.lane] || []).push(TYPE_TELE[b.type]); });
    Object.keys(by).forEach(l => { const ln = lane(+l); lines.push(S('tele-build', { types: by[l].join(' AND '), lane: ln }, `NEW ${by[l].join(' AND ')} ON ${ln} STOP`)); });
  } else if (lines.length <= (opener ? 1 : 0)) lines.push(S('tele-none', {}, 'NO NEW WORKS TODAY STOP MEN TIRED STOP'));
  const top = Object.keys(T.comp).sort((a, b) => T.comp[b] - T.comp[a])[0];
  { const ln = lane(T.belief); lines.push(S('tele-expect', { lane: ln }, `MACHINES EXPECTED BY ${ln} AGAIN STOP`)); }
  if (T.comp[top] > .5) lines.push(S('tele-watch', { fear: top, fearT: COMP_TELE[top] }, `WATCH FOR THE ${COMP_TELE[top]} STOP`));
  if (T.builds.some(b => b.note === 'denver')) lines.push(S('tele-crates', { lie: false }, 'DENVER SENDING CRATES BY RAIL STOP'));
  else if (lie && Math.random() < .35) lines.push(S('tele-crates', {}, 'DENVER SENDING CRATES BY RAIL STOP')); // bait for an ambush
  const closer = S('tele-close', {}, ''); if (closer) lines.push(closer);
  return { text: `FROM ${from} TO ALL POSTS\n` + lines.join('\n') + '\nEND', lie };
}

// ---------- The Dustwater Gazette ----------
function gazette(T, night, report, P) {
  const mood = moodOf(T.paranoia), L = n => LANES[n].name;
  const heavy = report.laneCharge.indexOf(Math.max(...report.laneCharge));
  let head, deck, body = [];
  const event = report.none ? 'quiet' : report.hallDmg > 220 ? 'mauled' : (report.killed >= report.sent && report.sent > 0) ? 'held' : 'struck';
  const fearK = Object.keys(report.comp).sort((a, b) => report.comp[b] - report.comp[a])[0];
  const F = typeof townFacts === 'function' ? townFacts(T, night, { event, fear: !report.none && report.comp[fearK] > 0 ? fearK : 'none', lane: L(heavy),
    lost: report.towersLost ? report.towersLost + ' defensive post(s) lost' : 'damage modest' }) : null;
  const S = (kind, extra, fallback) => (F && say(kind, Object.assign({}, F, extra))) || fallback;
  if (report.none) {
    head = S('head', {}, pick(['A QUIET NIGHT AT LAST', 'NO MACHINES SIGHTED', 'TOWN SLEEPS SOUNDLY (MOSTLY)']));
    deck = S('deck', {}, 'Mayor credits "strong civic spirit and stronger whiskey."');
    body.push(S('lede', {}, 'Not one clank was heard from the old mine last night. Sheriff Colt says the machines have "lost their nerve." His deputies are not so sure, and slept in their boots.'));
  } else if (report.hallDmg > 220) {
    head = S('head', {}, pick(['TOWN HALL MAULED!', 'MACHINES AT THE DOORSTEP', 'MAYOR HIDES IN BELL TOWER']));
    deck = S('deck', {}, `Iron horde reaches the heart of Dustwater by way of ${L(heavy)}`);
    body.push(S('lede', {}, `Citizens woke to the sound of drills on the Town Hall itself. Mayor Pennywhistle, speaking from inside a flour barrel, promised "a response of tremendous proportions."`));
  } else if (report.killed >= report.sent && report.sent > 0) {
    head = S('head', {}, pick(['DEFENDERS HOLD THE LINE!', 'MACHINES ROUTED!', 'SCRAP HEAP GROWS']));
    deck = S('deck', {}, `Not one contraption reached the Town Hall. Deputies "a little deaf, very proud."`);
    body.push(S('lede', {}, `Sheriff Colt reports the machines came mostly by ${L(heavy)} and were "turned into horseshoes." He has asked the blacksmith to make actual horseshoes out of them.`));
  } else {
    head = S('head', {}, pick(['MACHINES STRIKE AGAIN', 'ANOTHER NIGHT OF CLANKING', 'IRON MENACE GROWS BOLDER']));
    deck = S('deck', {}, `Attack came chiefly by ${L(heavy)}; ${report.towersLost ? report.towersLost + ' defensive post(s) lost' : 'damage modest'}`);
    body.push(S('lede', {}, `The contraptions came out of the old mine at dusk once more. Witnesses describe "a walking barrel with one red eye," "a thing like a tumbleweed, but rude," and "my late uncle's mine cart, now armed."`));
  }
  const fear = Object.keys(report.comp).sort((a, b) => report.comp[b] - report.comp[a])[0];
  if (!report.none && report.comp[fear] > 0) body.push(S('fear', {}, ({ swarm: 'The small fast ones are the talk of the saloon. The blacksmith is said to be "working on something that goes bang in a wide way."', armor: 'Folk are rattled by the big drilling carts. Talk at the bank is of "a proper cannon, like they have in Denver."', boom: 'The walking bombs have the town spooked. Deputies are told to "shoot them early, and from far away."', ranged: 'The machines that shoot back are a new and unwelcome development, says the Sheriff, who has ordered heavier guns.' })[fear]));
  const moodLine = { Calm: 'Business at the saloon is brisk and the mood is good.', Uneasy: 'There is a nervousness in town. Sales of padlocks are up.', Nervous: 'The church bell now rings on the hour "for reassurance." It is not reassuring.', Panicked: 'Several families have packed their wagons "just in case." The Mayor calls them "un-Dustwaterian."', Hysterical: 'The Mayor has ordered every lantern lit all night. Citizens report seeing glowing red eyes "everywhere, including in the soup."' }[mood];
  body.push(S('mood', {}, moodLine));
  const quote = S('quote', { speaker: pick(['mayor', 'sheriff', 'sheriff', 'deputy']) }, ''); if (quote) body.push(quote);
  if (T.rubble.length) body.push(pick(['Work crews are still hauling wreckage off the roads. The Sheriff promises the posts will be rebuilt "directly, or soon after."', 'The carpenters report they are "behind on posts, ahead on coffins." Wreckage still blocks parts of the roads.', 'Wreckage from the night\'s fighting still litters the roads. The Mayor has ordered it cleared "at a dignified pace."']));
  if (T.knowsTap) body.push(S('tap', {}, 'The telegraph office warns that the line "makes funny noises" and that messages "may not be private." The Sheriff says he has "a plan for that."'));
  const RAIL_NEWS = {
    trestle: 'The Fort Bridger line was blown apart at Coyote Trestle yesterday. Repair crews say the Cavalry will be a day late, and so will the lumber, the cartridges, the payroll and the new deputy from Laramie. The Mayor says the Cavalry "was always going to be a day late."',
    derail: 'The Denver train was derailed in the cutting below the old mine. Its crates, said to contain "modern defensive apparatus," were found open and empty. Sheriff Colt is "very upset about the crates."',
    freight: 'A freight train was derailed below the mine. Nothing of value was taken but a crate of bolts and the engineer\'s lunch. The railroad is sending a strongly worded letter.',
    foiled: 'Deputies guarding the railroad drove off a machine carrying dynamite. The rail guard will be doubled, and the deputies would like a raise.',
    crates: 'Crates from Denver arrived on the morning train. The Sheriff will not say what was in them, but he is smiling, which is worse.'
  };
  const BLDG_NEWS = {
    saloon: 'The Saloon was wrecked in the night. With nowhere to drink, folk have gone home early and worried quietly, which the Mayor calls "progress."',
    bank: 'The Bank was torn open by the machines. The vault held, but the banker has fled to his sister in Cheyenne with the ledgers, and the town\'s credit with him.',
    store: 'The General Store is a ruin. There will be no lumber for barricades "until further notice, or a miracle."',
    hotel: 'The Hotel was smashed to kindling. The carpenters who boarded there are sleeping in the livery and "not working at their best."',
    sheriff: 'The machines wrecked the Sheriff\'s Office. The deputies\' bunks, rifles and coffee pot are under the rubble. One deputy has resigned "on account of the rubble."',
    smithy: 'The Smithy was flattened. The blacksmith says he can mend horseshoes on a rock, "but not guns, not properly."'
  };
  T.news.forEach(n => { const [kind, key] = n.split(':'); body.splice(1, 0, kind === 'wrecked' ? BLDG_NEWS[key] : kind === 'rebuilt' ? `The ${BLDG.info[key].name} is open again after a day of hammering. The Mayor cut a ribbon.`
    : kind === 'mirror' ? `Workmen have bolted great sun mirrors to the roof of the ${BLDG.info[key].name} "to feed the Tesla apparatus." Citizens are asked not to look directly at the ${BLDG.info[key].name}.`
    : kind === 'mirror-lost' ? `The sun mirrors on the ${BLDG.info[key].name} came down with the roof. The Tesla engineer is "beside himself."` : RAIL_NEWS[n]); }); T.news = [];
  T.builds.filter(b => b.guard).forEach(b => { const row = BUILDINGS.filter(o => o.lane === b.lane).map(o => BLDG.info[o.key].name); body.push(b.upgrade
    ? `The guard post by the ${row.join(', ')} has been given a ${TOWERS[b.type].name}. "Let them come back," says the Sheriff, who would prefer they did not.`
    : `After the machines' visits to the ${row[0]}, ${row[1]} and ${row[2]}, the Sheriff has put up a ${TOWERS[b.type].name} among them. Shopkeepers are "grateful, and a little deafened."`); });
  const fixing = Object.values(T.bldg).filter(b => b.repairing).map(b => BLDG.info[b.key].name);
  if (fixing.length) body.push(`Crews are rebuilding the ${fixing.join(' and ')}, and expect to be done by morning.`);
  const due = T.lastNight;
  if (night >= due - 4 && night < due) body.push(`A wire from Fort Bridger: the U.S. Cavalry will arrive by rail in ${due - night} day${due - night === 1 ? '' : 's'}. "Hold on, Dustwater."`);
  const ads = ['FOR SALE: one mine cart, gently used, possibly haunted. Inquire at the Smithy.', 'LOST: one (1) bedframe from the junkyard. If found, do not reassemble.', "DR. FENWICK'S NERVE TONIC: for jitters, clanks, and visions of red eyes. 25¢.", 'WANTED: brave men for night watch. Must own hat.', 'GIDEON & SONS SANDBAGS - now in "extra sandy."'];
  return { head, deck, body, ad: S('ad', {}, pick(ads)), mood };
}

// Memory cores for a finished run. `wreckedBefore` is what earlier dawns already recorded; `wreckedThisNight`
// is this battle's buildings, which victory and the last night never pass through townDawn.
function coresForRun(activeNights, wreckedBefore, wreckedThisNight, won) {
  return (activeNights || 0) + (wreckedBefore || 0) + (wreckedThisNight || 0) + (won ? META.win : 0);
}

// Old saves (v1) predate sun mirrors, custom designs, the owl and a few town fields. Fill them so dawn
// doesn't crash once the town can build Tesla Coils, and so a half-written record still loads.
const SAVE_VERSION = 2;
function normalizeSave(s) {
  if (!s || !s.P || !s.town) return null;
  if (s.v !== 1 && s.v !== SAVE_VERSION) return null;
  const P = s.P, T = s.town, v = s.v;
  P.designs = Array.isArray(P.designs) ? P.designs : [];
  P.owlUsed = !!P.owlUsed;
  P.barometer = !!P.barometer;
  P.telegrams = Array.isArray(P.telegrams) ? P.telegrams : [];
  P.wrecks = P.wrecks && typeof P.wrecks === 'object' ? P.wrecks : {};
  P.parts = Object.assign({ scrap: 0, gear: 0, wire: 0, glass: 0, dynamite: 0, barrel: 0, coil: 0 }, P.parts || {});
  P.robots = P.robots || {};
  if (P.slots == null) P.slots = 3;
  if (P.panels == null) P.panels = 3;
  if (P.cap == null) P.cap = 40;
  if (P.charge == null) P.charge = 0;
  if (P.day == null) P.day = (s.night || 0) + 1;
  if (!P.weather) P.weather = WEATHER[0];
  if (!Array.isArray(P.forecast) || !P.forecast.length) P.forecast = [WEATHER[0], WEATHER[0]];
  // Nights already survived under the old "one core a night" rule still count. Later nights have to be fought.
  if (typeof P.activeNights !== 'number') P.activeNights = v < SAVE_VERSION ? (s.night || 0) : 0;
  T.mirrors = Array.isArray(T.mirrors) ? T.mirrors : [];
  if (T.sun == null) T.sun = 1;
  if (!Array.isArray(T.bldgHeat) || T.bldgHeat.length !== 3) T.bldgHeat = [0, 0, 0];
  T.rubble = Array.isArray(T.rubble) ? T.rubble : [];
  T.news = Array.isArray(T.news) ? T.news : [];
  T.builds = Array.isArray(T.builds) ? T.builds : [];
  T.towers = Array.isArray(T.towers) ? T.towers : [];
  T.bars = Array.isArray(T.bars) ? T.bars : [null, null, null];
  while (T.bars.length < 3) T.bars.push(null);
  T.lineCut = !!T.lineCut;
  T.deputiesLost = T.deputiesLost || 0;
  T.railJobs = T.railJobs || 0;
  T.denverOrders = T.denverOrders || 0;
  T.wrecked = T.wrecked || 0;
  T.taps = T.taps || 0;
  T.knowsTap = !!T.knowsTap;
  if (!T.threat || T.threat.length !== 3) T.threat = [0, 0, 0];
  if (!T.comp) T.comp = { swarm: 0, armor: 0, boom: 0, ranged: 0 };
  if (T.paranoia == null) T.paranoia = 8;
  if (T.budget == null) T.budget = 0;
  if (T.pop == null) T.pop = 212;
  if (T.lastNight == null) T.lastNight = LAST_NIGHT;
  if (T.hallMax == null) T.hallMax = 1800;
  if (T.hallHp == null) T.hallHp = T.hallMax;
  if (T.deputies == null) T.deputies = 3;
  if (T.belief == null) T.belief = 1;
  if (T.nextId == null) T.nextId = (T.towers.reduce((m, t) => Math.max(m, t.id || 0), 0) + 1);
  if (!T.bldg) T.bldg = {};
  BUILDINGS.forEach(b => {
    const st = T.bldg[b.key];
    if (!st) T.bldg[b.key] = { key: b.key, bldg: true, lane: b.lane, x: b.x, y: b.lane === 0 ? b.y + 12 : b.y - b.h + 18, hp: BLDG.hp, max: BLDG.hp, down: false, repairing: false, hit: 0 };
    else { if (st.hp == null) st.hp = st.max || BLDG.hp; if (st.max == null) st.max = BLDG.hp; if (st.hit == null) st.hit = 0; }
  });
  s.night = s.night || 0;
  s.diff = DIFFICULTY[s.diff] ? s.diff : 'normal';
  s.phase = s.phase === 'night' || s.phase === 'gazette' ? s.phase : 'day';
  if (s.phase === 'night' && !s.battle) s.phase = 'day';
  if (s.phase === 'gazette' && !s.gazette) s.phase = 'day';
  s.v = SAVE_VERSION;
  return s;
}
