'use strict';
// ---------- Main: screens, UI, loop ----------
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const hud = $('hud'), card = $('card'), bar = $('bar'), modal = $('modal'), introui = $('introui');
const G = window.G = { screen: 'menu', tod: 1, todTarget: 1, t: 0, speed: 1, introT: 0, P: null, town: null, battle: null, night: 0, plan: null, msg: '', cardKind: null };

function fit() { const s = Math.min(innerWidth / W, innerHeight / H); const st = $('stage'); st.style.transform = `scale(${s})`; st.style.left = ((innerWidth - W * s) / 2) + 'px'; st.style.top = ((innerHeight - H * s) / 2) + 'px'; }
addEventListener('resize', fit); fit();
buildBackground(LANES);
if (document.fonts) document.fonts.ready.then(() => buildBackground(LANES));

function toast(s) { const d = document.createElement('div'); d.textContent = s; $('toast').appendChild(d); setTimeout(() => d.remove(), 3300); }
const chips = (cost, have) => Object.keys(cost).map(k => `<span class="chip ${have && (have[k] || 0) < cost[k] ? 'miss' : ''}"><b style="background:${PARTS[k].col}"></b>${cost[k]} ${PARTS[k].name}</span>`).join('');
const canAfford = (cost, have) => Object.keys(cost).every(k => (have[k] || 0) >= cost[k]);
const pay = (cost, have) => Object.keys(cost).forEach(k => have[k] -= cost[k]);
const totalRobots = P => ROBOT_ORDER.reduce((a, k) => a + (P.robots[k] || 0), 0);
// The robots this run can build: the blueprints plus the player's own saved designs.
const myRobots = P => ROBOT_ORDER.filter(k => BLUEPRINTS[k] || (P.designs || []).some(d => d.key === k));
// Register the player's design and give it a robot count; returns its key.
function adoptDesign(P, mods, name) {
  const key = registerDesign(mods, name); P.robots[key] = P.robots[key] || 0;
  if (!BLUEPRINTS[key]) { P.designs = P.designs || []; const d = P.designs.find(o => o.key === key); if (d) d.name = ROBOTS[key].name; else P.designs.push({ key, mods: Object.assign({}, mods), name: ROBOTS[key].name }); }
  return key;
}
const solarGain = P => Math.round(P.panels * SOLAR_PER_PANEL * P.weather.f);
function rollWeather() { const tot = WEATHER.reduce((a, w) => a + w.w, 0); let r = Math.random() * tot; for (const w of WEATHER) { if ((r -= w.w) < 0) return w; } return WEATHER[0]; }

// ---------- Save / continue ----------
// The run is saved on the day screen, at the moment robots roll out, through the night, and on the morning
// paper. Refreshing mid-night resumes that fight with the charge already spent — it does not rewind the day.
// A finished game deletes the save. Older saves (v1) are filled in by normalizeSave.
const SAVE_KEY = 'dustwater-save';
function saveGame() {
  if (!G.P || !G.town) return;
  let phase = null;
  if (G.screen === 'day') phase = 'day';
  else if (G.screen === 'night' && G.battle) phase = 'night';
  else if (G.screen === 'gazette' && G.pendingGz) phase = 'gazette';
  else return;
  const data = { v: SAVE_VERSION, phase, P: G.P, town: G.town, night: G.night, diff: G.diff || 'normal', at: Date.now() };
  if (phase === 'night') data.battle = packBattle(G.battle);
  if (phase === 'gazette') { data.gazette = G.pendingGz.gz; data.dateStr = G.pendingGz.date; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { }
}
function loadSave() { try { return normalizeSave(JSON.parse(localStorage.getItem(SAVE_KEY))); } catch (e) { return null; } }
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }
function adoptRun(s) {
  G.P = s.P; G.town = s.town; G.night = s.night; G.diff = s.diff || 'normal';
  (G.P.designs || []).forEach(d => { d.key = registerDesign(d.mods, d.name); G.P.robots[d.key] = G.P.robots[d.key] || 0; });
  const wx = w => WEATHER.find(o => o.name === (w && w.name)) || WEATHER[0];
  G.P.weather = wx(G.P.weather); G.P.forecast = (G.P.forecast || [rollWeather(), rollWeather()]).map(wx);
  applyDifficulty();
}
function continueGame() {
  const s = loadSave(); if (!s) return showMenu();
  adoptRun(s); modal.classList.add('hidden'); bar.style.display = 'flex';
  if (s.phase === 'night' && s.battle) {
    G.battle = unpackBattle(s.battle); G.battleAcc = 0; G.ending = false; G.speed = 1;
    G.screen = 'night'; G.tod = G.todTarget = 1;
    G.msg = G.battle.report.none ? 'The machines stay in the mine tonight. The town watches the dark and waits.' : 'The night goes on from where you left it. The charge is already spent.';
    renderAll(); return;
  }
  if (s.phase === 'gazette' && s.gazette) {
    G.battle = null; G.screen = 'gazette'; G.tod = G.todTarget = 0.1;
    G.pendingGz = { gz: s.gazette, date: s.dateStr };
    showGazette(s.gazette, s.dateStr || 'Morning', () => startDay()); return;
  }
  G.battle = null; G.tod = G.todTarget = 0; startDay(true);
}

// ---------- Tips: a light tutorial ----------
// Each tip shows once, the first time its moment comes up, and is remembered in the browser. "No more tips" turns them off.
const TIP_KEY = 'dustwater-tips';
const TIPS = [
  { k: 'day1', when: () => G.screen === 'day' && G.P.day === 1 && G.P.slots === 3, text: 'You have <b>3 blocks of daylight ☀</b>. Spend one on <b>⛏️ Scavenge</b> to find parts. The Deep Mine is safe; the Junkyard and Rail Yard make the town nervous.' },
  { k: 'workshop', when: () => G.screen === 'day' && G.P.day === 1 && G.P.slots < 3, text: 'Open the <b>🔧 Workshop</b> and turn parts into robots. Building is free. Use a classic blueprint, or design your own from a chassis, legs, a tool and a power cell. <b>Solar panels</b> mean more battery charge every night.' },
  { k: 'nightfall', when: () => G.screen === 'day' && G.P.day === 1 && G.P.slots === 0, text: 'Out of daylight. Press <b>🌙 Nightfall</b> to plan tonight\'s attack.' },
  { k: 'plan', when: () => G.screen === 'plan', text: 'Put robots on a road with <b>+</b>. Each costs battery charge. North Ridge and Dry Creek can go for a <b>building</b> instead of the Hall. Then <b>Release the robots!</b> (Or stay in the mine and bank the charge.)' },
  { k: 'night', when: () => G.screen === 'night' && G.battle && !G.battle.report.none, text: `They fight their way to the Town Hall. <b>↩ Recall</b> brings the survivors home for tomorrow. <b>⏩</b> speeds things up. <b>Rally</b> them for ⚡${RALLY.cost}: click a road near the mine to switch robots that haven't reached the posts yet, or click a building or the Hall to retarget a side road.` },
  { k: 'day2', when: () => G.screen === 'day' && G.P.day === 2, text: 'The town saw what you sent and built <b>counters</b> overnight. <b>📡 Telegraph</b> reads the Sheriff\'s orders; <b>🔭 Scout</b> shows what\'s on a road. Change roads and change your mix.' },
  { k: 'day3', when: () => G.screen === 'day' && G.P.day >= 3, text: '<b>🚂 Railroad:</b> blow the trestle to make the Cavalry late and the town a deputy short, best the day before a big attack. Every building you wreck costs the town something until it\'s rebuilt.' }
];
function tipsSeen() { try { return JSON.parse(localStorage.getItem(TIP_KEY)) || {}; } catch (e) { return {}; } }
function markTip(k) { const s = tipsSeen(); s[k] = 1; try { localStorage.setItem(TIP_KEY, JSON.stringify(s)); } catch (e) { } }
function maybeTip() {
  const el = $('tip'), seen = tipsSeen();
  if (seen.off) { el.classList.add('hidden'); return; }
  if (!el.classList.contains('hidden') && el.dataset.k && !seen[el.dataset.k]) { const cur = TIPS.find(t => t.k === el.dataset.k); if (cur && cur.when()) return; }
  const t = TIPS.find(t => !seen[t.k] && t.when());
  if (!t) { el.classList.add('hidden'); return; }
  el.dataset.k = t.k; el.innerHTML = `<div>${t.text}</div><div class="tipb"><button class="btn small" data-a="tipok">Got it</button><button class="btn small" data-a="tipoff">No more tips</button></div>`;
  el.classList.remove('hidden');
}
$('tip').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'tipoff') markTip('off'); else markTip($('tip').dataset.k); $('tip').classList.add('hidden'); maybeTip(); });

// ---------- The mine remembers: unlocks between runs ----------
const META_KEY = 'dustwater-meta';
function meta() { try { const m = JSON.parse(localStorage.getItem(META_KEY)); return m && typeof m.cores === 'number' ? m : { cores: 0, owned: [], runs: 0 }; } catch (e) { return { cores: 0, owned: [], runs: 0 }; } }
function saveMeta(m) { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) { } }
const owns = k => meta().owned.includes(k);
// Called once when a run ends; returns the cores earned.
function awardCores(won) {
  const T = G.town, P = G.P, m = meta();
  // townDawn has not run for this battle (victory and the last night both return first), so count its wrecks here.
  const pending = G.battle && G.battle.report && G.battle.report.bldgLost ? G.battle.report.bldgLost.length : 0;
  const n = coresForRun(P.activeNights, T.wrecked, pending, won);
  m.cores += n; m.runs = (m.runs || 0) + 1; saveMeta(m); return n;
}
function showMeta() {
  const m = meta(); modal.className = '';
  modal.innerHTML = `<div class="panel howto"><h2>The Mine Remembers</h2><div class="sub">Every run leaves something behind in the deep works. Memory cores: <b>${m.cores}</b>. You earn 1 for every night you send robots out, 1 for every town building you wreck, and ${META.win} more for a win. A night spent hiding in the mine banks charge, and nothing else. Unlocks apply to every new game.</div>`
    + Object.keys(META.unlocks).map(k => { const u = META.unlocks[k], have = m.owned.includes(k);
      return `<div class="row"><div class="grow"><div class="name">${u.name}${have ? ' ✓' : ''}</div><div class="desc">${u.desc}</div></div>${have ? '<span class="stat">Owned</span>' : `<button class="btn small" data-a="unlock" data-k="${k}" ${m.cores >= u.cost ? '' : 'disabled'}>${u.cost} cores</button>`}</div>`; }).join('')
    + `<div style="text-align:center;margin-top:8px"><button class="btn" data-a="back">Back</button></div></div>`;
}

// ---------- Difficulty ----------
const DIFF_KEY = 'dustwater-diff';
function chosenDiff() { try { const d = localStorage.getItem(DIFF_KEY); return DIFFICULTY[d] ? d : 'normal'; } catch (e) { return 'normal'; } }
function applyDifficulty() { applyDifficultyLevel(G.diff || 'normal'); }

// ---------- Game flow ----------
function newGame(withIntro) {
  G.diff = chosenDiff(); applyDifficulty();
  G.P = { day: 1, slots: 3, parts: { scrap: 4, gear: 1, wire: 2, glass: 1, dynamite: 1, barrel: 0, coil: 0 }, robots: { roller: 2, scrapper: 3, driller: 0, boomer: 0, gatling: 0, sparky: 0 },
    designs: [], panels: 3, cap: 40, charge: 10, weather: WEATHER[0], forecast: [rollWeather(), rollWeather()], barometer: false, wrecks: {}, telegrams: [], lastReport: null, activeNights: 0, owlUsed: false };
  const P = G.P; // the mine remembers
  if (owns('panel')) P.panels++; if (owns('driller')) P.robots.driller++; if (owns('battery')) { P.cap = 60; P.charge = 20; } if (owns('dynamite')) P.parts.dynamite += 3;
  G.town = newTown(); G.night = 0; G.battle = null;
  if (withIntro) { G.screen = 'intro'; G.introT = 0; hideAll(); introui.classList.remove('hidden'); }
  else firstMorning();
}
function hideAll() { $('tip').classList.add('hidden'); card.classList.add('hidden'); modal.classList.add('hidden'); introui.classList.add('hidden'); hud.innerHTML = ''; bar.innerHTML = ''; bar.style.display = 'none'; }
function firstMorning() {
  introui.classList.add('hidden'); G.screen = 'gazette'; G.tod = G.todTarget = 0.1;
  showGazette({ head: 'STRANGE NOISES FROM OLD MINE', deck: 'Blasting crew reports "a room full of iron men"; Sheriff unconcerned', body: [
    'A blasting crew working the deep seam of the Dustwater Mine fled the works yesterday, reporting a sealed chamber "full of iron men, with a sign on the wall telling us not to wake them." The crew insists they did not wake them. They are no longer sure.',
    'Sheriff Colt has posted riflemen on all three roads from the mine "as a courtesy." Mayor Pennywhistle reminds citizens that the mine is the lifeblood of this town and that "machines do not hold grudges."',
    'Old-timers recall the Consolidated Automata Company, which worked this claim with "clockwork men" before going bust in \'51. The company\'s instructions to its machines were, by all accounts, very simple.'],
    ad: 'CONSOLIDATED AUTOMATA CO. - "Our Men Never Sleep." (Company dissolved 1851.)', mood: 'Calm' }, 'Morning, Day 1', () => startDay());
}
function startDay(resumed) {
  const P = G.P; if (!resumed) { P.slots = 3; P.owlUsed = false; } G.screen = 'day'; G.todTarget = 0; G.battle = null; modal.classList.add('hidden'); bar.style.display = 'flex';
  G.msg = P.day === 1 ? 'The sun is up and the panels are drinking it in. Scavenge parts, build robots, gather intel. At nightfall, send them down the roads to the Town Hall.' : `Day ${P.day}. ${P.weather.icon} ${P.weather.name}: your panels will make +${solarGain(P)} charge by nightfall.`;
  renderAll();
}
function nightfall() {
  const P = G.P, gain = solarGain(P); P.charge = Math.min(P.cap, P.charge + gain);
  if (Object.keys(P.wrecks).length) toast('The town hauls off the battlefield scrap you left behind.');
  P.wrecks = {}; G.railFx = null;
  G.plan = [{}, {}, {}]; G.targets = [standing(0)[0] || null, null, standing(2)[0] || null]; G.screen = 'plan'; G.todTarget = .78; SFX.howl(false); toast(`+${gain} charge from the sun`);
  G.msg = 'Dusk. Assign robots to the three roads. Every robot needs battery charge to wake.'; openCard('plan'); renderAll();
}
const standing = lane => BUILDINGS.filter(b => b.lane === lane && !G.town.bldg[b.key].down).map(b => b.key);
function launch() {
  const P = G.P; let cost = 0;
  for (let l = 0; l < 3; l++) ROBOT_ORDER.forEach(k => { const n = G.plan[l][k] || 0; if (!n) return; cost += n * ROBOTS[k].charge; P.robots[k] -= n; });
  P.charge -= cost; closeCard(); G.town.sun = P.weather.f; G.battle = newBattle(G.plan, G.town, G.targets); G.battleAcc = 0; G.ending = false; G.screen = 'night'; G.todTarget = 1; G.speed = 1; if (!G.battle.report.none) SFX.whistle();
  G.msg = G.battle.report.none ? 'The machines stay in the mine tonight. The town watches the dark and waits.' : 'The robots roll out into the dark. Recall them before they are all scrap, if you must.';
  renderAll();
}
function endNight() {
  const P = G.P, B = G.battle, T = G.town;
  if (B.report && !B.report.none) P.activeNights = (P.activeNights || 0) + 1;
  B.robots.forEach(r => { if (!r.dead) B.returned[r.type] = (B.returned[r.type] || 0) + 1; });
  Object.keys(B.returned).forEach(k => P.robots[k] += B.returned[k]);
  P.wrecks = B.wrecks;
  const lost = Object.values(B.lost).reduce((a, b) => a + b, 0), back = Object.values(B.returned).reduce((a, b) => a + b, 0);
  if (B.won) { G.screen = 'end'; return victory(); }
  G.night++;
  if (!B.report.none) toast(`Night ${G.night}: ${lost} robot${lost === 1 ? '' : 's'} lost, ${back} home, ${B.report.towersLost} town post${B.report.towersLost === 1 ? '' : 's'} wrecked, Hall -${Math.round(B.report.hallDmg)}`);
  if (G.night >= T.lastNight) { G.screen = 'end'; return defeat(); }
  P.weather = (P.forecast || []).shift() || rollWeather(); P.forecast = (P.forecast || []).concat([rollWeather()]); P.day = G.night + 1;
  townDawn(T, G.night, B.report, P.weather);
  const gz = gazette(T, G.night, B.report, P);
  G.screen = 'gazette'; G.todTarget = 0.1;
  G.pendingGz = { gz, date: `Morning after Night ${G.night}` };
  saveGame();
  setTimeout(() => showGazette(gz, G.pendingGz.date, () => startDay()), 700);
}

// ---------- Day actions ----------
function scavenge(key) {
  const P = G.P, S = SITES[key]; if (P.slots < 1) return;
  const got = {};
  if (S.field) { Object.assign(got, P.wrecks); P.wrecks = {}; }
  else S.loot.forEach(([k, a, b]) => { const n = a + Math.floor(Math.random() * (b - a + 1)); if (n) got[k] = (got[k] || 0) + n; });
  Object.keys(got).forEach(k => P.parts[k] += got[k]);
  P.slots--; G.town.paranoia = clamp(G.town.paranoia + S.risk, 0, 100); SFX.dig();
  const s = Object.keys(got).map(k => `${got[k]} ${PARTS[k].name}`).join(', ') || 'nothing but sand';
  G.msg = `${S.name}: found ${s}.` + (S.risk >= 10 ? ' Somebody in town saw a robot by the tracks...' : ''); toast('Found ' + s);
  renderAll();
}
// ---------- The robot designer (in the Workshop) ----------
G.draft = { chassis: 'barrel', legs: 'feet', tool: 'claw', cell: 'std' };
const SLOT_NAMES = { chassis: 'Chassis', legs: 'Legs', tool: 'Tool', cell: 'Power cell' };
function statLine(d) {
  const atk = d.explode ? `Explodes ${d.dmg} (splash ${d.splash})` : `${d.dmg}${d.chain ? ' ×' + d.chain + ' arcs' : ''} every ${d.rate}s`;
  return `HP ${d.hp} · Speed ${d.speed} · ⚡${d.charge} to wake · Attack ${atk}${d.range > 100 ? ' · Range ' + d.range : ''}${d.structMult ? ' · ×2 on buildings' : ''}${d.hallOnly ? ' · rushes the Hall' : ''}${d.climb ? ' · climbs barricades' : ''} · seen as <i>${robotRole(d)}</i>`;
}
function designerHTML(P) {
  const m = G.draft, d = makeRobot(m, autoName(m), ''), bp = Object.keys(BLUEPRINTS).find(k => MODULE_SLOTS.every(s => BLUEPRINTS[k].mods[s] === m[s]));
  let h = `<div class="designer"><div class="dhead"><b>Design a robot</b>${robotPic('draft', 64)}</div>`;
  MODULE_SLOTS.forEach(slot => { h += `<div class="dslot"><span class="dl">${SLOT_NAMES[slot]}</span>` + Object.keys(MODULES[slot]).map(k => `<button class="btn small ${m[slot] === k ? 'on' : ''}" data-a="mod" data-s="${slot}" data-k="${k}" title="${MODULES[slot][k].desc}">${MODULES[slot][k].name}</button>`).join('') + `</div>`; });
  h += `<div class="stat">${statLine(d)}</div>${chips(d.cost, P.parts)}`;
  h += `<div class="dfoot">${bp ? `<span class="stat">That's the <b>${BLUEPRINTS[bp].name}</b> blueprint.</span>` : `<input id="dname" maxlength="18" placeholder="${autoName(m)}"><button class="btn small" data-a="savedesign">Save design</button>`}<button class="btn small" data-a="builddraft" ${canAfford(d.cost, P.parts) ? '' : 'disabled'}>Build one</button></div></div>`;
  return h;
}
function buildRobot(k) { const P = G.P, d = ROBOTS[k]; if (!canAfford(d.cost, P.parts)) return; pay(d.cost, P.parts); P.robots[k]++; SFX.build(); toast(`${d.name} assembled!`); G.msg = `The workshop clanks. A new ${d.name} blinks awake.`; renderAll(); }
function buildPower(kind) {
  const P = G.P;
  if (kind === 'panel') { const c = { glass: 2, wire: 1 }; if (!canAfford(c, P.parts) || P.panels >= 12) return; pay(c, P.parts); P.panels++; toast('New solar panel bolted to the hill'); }
  else if (kind === 'barometer') { if (!canAfford(BAROMETER, P.parts) || P.barometer) return; pay(BAROMETER, P.parts); P.barometer = true; toast('A barometer ticks on the workshop wall'); }
  else { const c = { scrap: 3, wire: 2 }; if (!canAfford(c, P.parts)) return; pay(c, P.parts); P.cap += 20; toast('Battery bank expanded (+20)'); }
  SFX.build(); renderAll();
}
function cheapestRobot(P) { return myRobots(P).filter(k => P.robots[k] > 0).sort((a, b) => ROBOTS[a].charge - ROBOTS[b].charge || ROBOTS[a].hp - ROBOTS[b].hp)[0]; }
function scout(lane) {
  const P = G.P, T = G.town, owl = owns('owl') && !P.owlUsed, k = owl ? 'owl' : cheapestRobot(P); if (P.slots < 1 || !k) return;
  P.slots--; if (owl) P.owlUsed = true; else P.robots[k]--; SFX.whirr(160); setTimeout(() => SFX.gun(700, 'rifle'), 900);
  T.towers.forEach(t => { if (t.lane === lane) t.seen = true; }); if (T.bars[lane]) T.bars[lane].seen = true;
  T.paranoia = clamp(T.paranoia + 3, 0, 100);
  const n = T.towers.filter(t => t.lane === lane).length;
  G.msg = owl ? `The clockwork owl flew the length of ${LANES[lane].name} and came home with a sketch:` : `Your ${ROBOTS[k].name} crept down ${LANES[lane].name} and was shot to pieces, but not before it sent back a sketch: ${n} post${n === 1 ? '' : 's'}${T.bars[lane] ? ' and a barricade' : ''}.`;
  toast(`${LANES[lane].name} scouted`); renderAll();
}
function railOdds(T) { return Math.min(RAIL.guardMax, RAIL.guardStep * T.railJobs); }
function sabotage(kind) {
  const P = G.P, T = G.town, R = RAIL[kind];
  if (P.slots < 1 || !canAfford(R.cost, P.parts) || (kind === 'trestle' && T.lastNight - LAST_NIGHT >= RAIL.maxDelay)) return;
  P.slots--; pay(R.cost, P.parts);
  const caught = Math.random() < railOdds(T); T.railJobs++;
  if (caught) {
    const k = cheapestRobot(P); if (k) P.robots[k]--;
    T.paranoia = clamp(T.paranoia + 6, 0, 100); T.news.push('foiled'); SFX.ambushed();
    G.msg = `Deputies were waiting by the tracks. ${k ? `Your ${ROBOTS[k].name} was shot before it could light the fuse.` : 'The charge was found and thrown in the creek.'} The dynamite is gone.`;
    toast('Ambushed by the rail guard!');
  } else if (kind === 'trestle') {
    T.lastNight++; T.lineCut = true; T.paranoia = clamp(T.paranoia + 10, 0, 100); T.news.push('trestle');
    G.railFx = { x: R.x, t0: G.t }; SFX.trestle(); shake(5);
    G.msg = `Coyote Trestle goes up in a ball of fire and splinters. The Fort Bridger line is cut: the Cavalry will be a night late (now due after Night ${T.lastNight}), and tomorrow's train won't bring the town its supplies or a new deputy.`;
    toast('Cavalry delayed by a night!');
  } else {
    const got = {}, denver = !!T.shipment;
    if (denver) { Object.assign(got, RAIL.denverLoot); if (Math.random() < RAIL.barrelChance) got.barrel = 1; T.shipment = null; T.news.push('derail'); T.paranoia = clamp(T.paranoia + 15, 0, 100); }
    else { RAIL.freight.forEach(([k, a, b]) => { const n = a + Math.floor(Math.random() * (b - a + 1)); if (n) got[k] = n; }); T.news.push('freight'); T.paranoia = clamp(T.paranoia + 8, 0, 100); }
    Object.keys(got).forEach(k => P.parts[k] += got[k]);
    G.railFx = { x: R.x, t0: G.t }; SFX.derail(); shake(4);
    const s = Object.keys(got).map(k => `${got[k]} ${PARTS[k].name}`).join(', ') || 'nothing at all';
    G.msg = denver ? `The Denver train is off the rails, and the crates meant for the town are ours: ${s}.` : `Just an ordinary freight train. The robots pick through the wreck: ${s}.`;
    toast(denver ? 'Denver crates seized!' : 'Freight derailed: ' + s);
  }
  renderAll();
}
function tap() {
  const P = G.P, T = G.town; if (P.slots < 1 || P.parts.scrap < 1) return;
  P.slots--; P.parts.scrap--; SFX.morse();
  const tg = telegram(T); const chance = .15 + .1 * T.taps; T.taps++;
  let note = '';
  if (!T.knowsTap && Math.random() < chance) { T.knowsTap = true; T.paranoia = clamp(T.paranoia + 8, 0, 100); if (Math.random() < .5) note = 'The line crackled strangely as you hung up. Did someone hear the splice?'; }
  P.telegrams.unshift({ day: P.day, text: tg.text, note }); P.telegrams = P.telegrams.slice(0, 6);
  G.msg = 'A Scrapper shins up a telegraph pole and splices the line. Dots and dashes come through...'; renderAll(); openCard('tele');
}

// ---------- Cards ----------
function openCard(kind) { G.cardKind = kind; card.classList.remove('hidden'); renderCard(); }
function closeCard() { G.cardKind = null; card.classList.add('hidden'); }
function robotPic(k, size) { return `<canvas data-robot="${k}" width="${size || 64}" height="${size || 64}"></canvas>`; }
function paintPics(root) { root.querySelectorAll('canvas[data-robot]').forEach(cn => { const c = cn.getContext('2d'); c.clearRect(0, 0, cn.width, cn.height); const s = cn.width / 64; drawRobot(c, cn.dataset.robot === 'draft' ? G.draft : cn.dataset.robot, cn.width / 2 - 4 * s, cn.height - 6 * s, 0, .95 * s, 0); }); }
function knownLane(l) {
  const T = G.town, seen = T.towers.filter(t => t.lane === l && t.seen), bar = T.bars[l] && T.bars[l].seen;
  if (!seen.length && !bar) return 'No defences seen';
  const c = {}; seen.forEach(t => c[t.type] = (c[t.type] || 0) + 1);
  return Object.keys(c).map(k => `${c[k]}× ${TOWERS[k].name}`).join(', ') + (bar ? ', Barricade' : '');
}
function renderCard() {
  const P = G.P, T = G.town, k = G.cardKind; if (!k) return;
  let h = `<button class="btn small close" data-a="close">✕</button>`;
  if (k === 'workshop') {
    h += `<h2>The Workshop</h2><div class="sub">Bolt scavenged parts together. Building is free; it's the parts that are scarce.</div>`;
    h += designerHTML(P);
    myRobots(P).forEach(r => { const d = ROBOTS[r], ok = canAfford(d.cost, P.parts);
      h += `<div class="row">${robotPic(r)}<div class="grow"><div class="name">${d.name} <span class="stat">(have ${P.robots[r]})</span></div><div class="desc">${d.desc}</div><div class="stat">HP ${d.hp} · Speed ${d.speed} · ⚡${d.charge} to wake${d.range > 100 ? ' · Range ' + d.range : ''}</div>${chips(d.cost, P.parts)}</div><button class="btn small" data-a="build" data-k="${r}" ${ok ? '' : 'disabled'}>Build</button></div>`; });
    h += `<h2 style="margin-top:10px">Power</h2><div class="sub">Panels: ${P.panels} (+${SOLAR_PER_PANEL} charge each on a sunny day) · Battery: ${P.charge}/${P.cap}</div>`;
    h += `<div class="row"><div class="grow"><div class="name">Solar Panel</div><div class="desc">More charge every day. Cloudy days still hurt.</div>${chips({ glass: 2, wire: 1 }, P.parts)}</div><button class="btn small" data-a="power" data-k="panel" ${canAfford({ glass: 2, wire: 1 }, P.parts) && P.panels < 12 ? '' : 'disabled'}>Build</button></div>`;
    h += `<div class="row"><div class="grow"><div class="name">Barometer${P.barometer ? ' ✓' : ''}</div><div class="desc">Read the sky: shows the next two days' weather at the top of the screen. Plan your big night for a sunny day, and remember the town's Tesla Coils run on sunshine too.</div>${P.barometer ? '' : chips(BAROMETER, P.parts)}</div><button class="btn small" data-a="power" data-k="barometer" ${!P.barometer && canAfford(BAROMETER, P.parts) ? '' : 'disabled'}>Build</button></div>`;
    h += `<div class="row"><div class="grow"><div class="name">Battery Bank</div><div class="desc">+20 storage. Bank sunshine for a big night.</div>${chips({ scrap: 3, wire: 2 }, P.parts)}</div><button class="btn small" data-a="power" data-k="battery" ${canAfford({ scrap: 3, wire: 2 }, P.parts) ? '' : 'disabled'}>Build</button></div>`;
  } else if (k === 'scavenge') {
    h += `<h2>Scavenge</h2><div class="sub">Each trip takes one block of daylight (☀). Riskier places make the town nervous, and a nervous town spends more on guns.</div>`;
    Object.keys(SITES).forEach(s => { const S = SITES[s]; let loot, dis = P.slots < 1;
      if (S.field) { const w = P.wrecks, keys = Object.keys(w).filter(x => w[x] > 0); loot = keys.length ? chips(w) : '<span class="stat">Nothing left out there.</span>'; if (!keys.length) dis = true; }
      else loot = S.loot.map(([pk, a, b]) => `<span class="chip"><b style="background:${PARTS[pk].col}"></b>${a}-${b} ${PARTS[pk].name}</span>`).join('');
      h += `<div class="row"><div class="grow"><div class="name">${S.name}</div><div class="desc">${S.desc}</div>${loot}<div class="stat">Town notices: ${S.risk >= 10 ? 'likely' : S.risk > 0 ? 'maybe' : 'never'}</div></div><button class="btn small" data-a="scav" data-k="${s}" ${dis ? 'disabled' : ''}>Go ☀</button></div>`; });
  } else if (k === 'tele') {
    const chance = Math.round((.15 + .1 * T.taps) * 100);
    h += `<h2>The Telegraph Line</h2><div class="sub">Splice the town's line and read the Sheriff's orders. Costs ☀ and 1 Scrap. Each splice risks discovery (now ~${T.knowsTap ? '?' : chance}%). A town that knows you're listening may send <i>false</i> orders.</div>`;
    h += `<button class="btn" data-a="tap" ${P.slots < 1 || P.parts.scrap < 1 ? 'disabled' : ''}>Splice the line ☀</button>`;
    P.telegrams.forEach(m => { h += `<div class="telegram"><b>Day ${m.day}</b>\n${m.text}${m.note ? `\n\n<i>${m.note}</i>` : ''}</div>`; });
  } else if (k === 'rail') {
    const odds = Math.round(railOdds(T) * 100), delayed = T.lastNight - LAST_NIGHT, k1 = RAIL.trestle, k2 = RAIL.derail;
    h += `<h2>The Railroad</h2><div class="sub">The Fort Bridger line runs past the mine, and every train that reaches Dustwater helps the town. Each job takes ☀ and dynamite. Rail guard: ~${odds}% chance of an ambush, rising every time. An ambush costs your cheapest robot.</div>`;
    h += `<div class="row"><div class="grow"><div class="name">${k1.name}</div><div class="desc">Cut the line and the Cavalry arrives a night later. Tomorrow's train can't get through either, so the town is one deputy short tomorrow night and gets ${Math.round(RAIL.supplyCut * 100)}% less money at dawn. Best done the day before a big attack. Delayed ${delayed}/${RAIL.maxDelay} so far; the Cavalry is due after Night ${T.lastNight}.</div>${chips(k1.cost, P.parts)}</div><button class="btn small" data-a="rail" data-k="trestle" ${P.slots < 1 || !canAfford(k1.cost, P.parts) || delayed >= RAIL.maxDelay ? 'disabled' : ''}>Blow it ☀</button></div>`;
    h += `<div class="row"><div class="grow"><div class="name">${k2.name}</div><div class="desc">If it's carrying crates from Denver for the town, they're yours and the town never sees them. If not, it's ordinary freight and a few parts. The telegraph may tell you which.</div>${chips(k2.cost, P.parts)}</div><button class="btn small" data-a="rail" data-k="derail" ${P.slots < 1 || !canAfford(k2.cost, P.parts) ? 'disabled' : ''}>Derail it ☀</button></div>`;
  } else if (k === 'scout') {
    const r = cheapestRobot(P);
    h += `<h2>Scout a Road</h2><div class="sub">Send your cheapest robot down a road to sketch what the town built since dawn. It will not come back. Costs ☀.</div>`;
    LANES.forEach((L, i) => { h += `<div class="row"><div class="grow"><div class="name">${L.name}</div><div class="desc">Known: ${knownLane(i)}</div></div><button class="btn small" data-a="scout" data-k="${i}" ${P.slots < 1 || (!r && !(owns('owl') && !P.owlUsed)) ? 'disabled' : ''}>${owns('owl') && !P.owlUsed ? 'Send the owl' : 'Send ' + (r ? ROBOTS[r].name : '—')} ☀</button></div>`; });
  } else if (k === 'plan') {
    let used = 0, assigned = {}; for (let l = 0; l < 3; l++) ROBOT_ORDER.forEach(r => { const n = G.plan[l][r] || 0; used += n * ROBOTS[r].charge; assigned[r] = (assigned[r] || 0) + n; });
    const have = ROBOT_ORDER.filter(r => P.robots[r] > 0);
    h = `<h2>Tonight's Attack</h2><div class="sub">Battery: <b>${used}</b> / ${P.charge} charge · robots left in the mine: ${ROBOT_ORDER.reduce((a, r) => a + P.robots[r] - (assigned[r] || 0), 0)}. Tanks lead the way. <b>?</b> signs are posts you haven't seen since dawn.${T.towers.some(t => t.type === 'tesla' && t.seen) ? ` Town Tesla Coils tonight: <b>${Math.round(teslaPower(Object.assign({}, T, { sun: P.weather.f })) * 100)}%</b> power (${T.mirrors.filter(k => !T.bldg[k].down).length} sun mirror${T.mirrors.length === 1 ? '' : 's'}, ${P.weather.name.toLowerCase()} day).` : ''}</div>`;
    h += `<div style="display:flex;gap:10px;margin:4px 0 8px;justify-content:center">` + (used ? `<button class="btn red" data-a="launch">Release the robots!</button>` : `<button class="btn" data-a="launch">Stay in the mine tonight</button>`) + `</div><div class="lanes">`;
    LANES.forEach((L, l) => { h += `<div class="lane"><h3>${L.name}</h3><div class="known">${knownLane(l)}</div>`;
      if (l !== 1) { const tg = G.targets[l]; // side roads: pick a building to wreck, or go on to the Hall
        h += `<div class="tgt">` + BUILDINGS.filter(b => b.lane === l).map(b => { const st = T.bldg[b.key], i = BLDG.info[b.key];
          return `<button class="btn small ${tg === b.key ? 'on' : ''}" data-a="target" data-l="${l}" data-k="${b.key}" ${st.down ? 'disabled' : ''} title="${i.perk}">${i.name.replace('General ', '').replace("'s Office", '')}${st.down ? ' (wrecked)' : ''}</button>`; }).join('')
          + `<button class="btn small ${tg ? '' : 'on'}" data-a="target" data-l="${l}" data-k="hall" title="Walk past the buildings to the Town Hall">Hall</button></div>`
          + `<div class="known tgd">${tg ? BLDG.info[tg].perk + ` Wrecking it shakes the Hall (-${BLDG.hallHit}).` : 'Past the buildings, straight to the Town Hall.'}</div>`; }
      else h += `<div class="tgt"></div><div class="known tgd">Straight at the Town Hall.</div>`;
      have.forEach(r => { const n = G.plan[l][r] || 0, can = assigned[r] < P.robots[r] && used + ROBOTS[r].charge <= P.charge;
        h += `<div class="ln"><button class="btn small" data-a="minus" data-l="${l}" data-k="${r}" ${n ? '' : 'disabled'}>−</button><span class="lnm">${ROBOTS[r].name}</span><b class="cnt">${n}</b><button class="btn small" data-a="plus" data-l="${l}" data-k="${r}" ${can ? '' : 'disabled'}>+</button></div>`; });
      if (!have.length) h += '<div class="known">No robots left!</div>';
      h += `</div>`; });
    h += `</div>`;
  }
  card.innerHTML = h; paintPics(card);
}
card.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a, k = b.dataset.k;
  if (a === 'mod') { G.draft[b.dataset.s] = k; renderCard(); }
  else if (a === 'savedesign' || a === 'builddraft') { const inp = $('dname'), name = inp && inp.value.trim(); const key = adoptDesign(G.P, G.draft, name || null);
    if (a === 'builddraft') buildRobot(key); else { toast(`${ROBOTS[key].name} added to your blueprints`); SFX.build(); renderCard(); } }
  else if (a === 'close') closeCard(); else if (a === 'build') buildRobot(k); else if (a === 'power') buildPower(k); else if (a === 'scav') scavenge(k); else if (a === 'tap') tap(); else if (a === 'scout') scout(+k); else if (a === 'rail') sabotage(k);
  else if (a === 'plus' || a === 'minus') { const l = +b.dataset.l; G.plan[l][k] = Math.max(0, (G.plan[l][k] || 0) + (a === 'plus' ? 1 : -1)); renderCard(); }
  else if (a === 'target') { G.targets[+b.dataset.l] = k === 'hall' ? null : k; renderCard(); }
  else if (a === 'launch') launch();
});

// ---------- HUD + bar ----------
function renderAll() { renderHUD(); renderBar(); if (G.cardKind) renderCard(); saveGame(); maybeTip(); }
function renderHUD() {
  const P = G.P, T = G.town; if (!P) return;
  const parts = PART_ORDER.filter(k => P.parts[k] > 0 || ['scrap', 'gear', 'wire', 'glass', 'dynamite'].includes(k)).map(k => `<span class="chip" title="${PARTS[k].name}"><b style="background:${PARTS[k].col}"></b>${P.parts[k]}</span>`).join('');
  const left = T.lastNight - G.night;
  hud.innerHTML = `<div class="pill day">${G.screen === 'night' ? 'Night ' + (G.night + 1) : 'Day ' + P.day} <span style="font-size:16px">${P.weather.icon}</span></div>
    <div class="pill" title="Battery charge">⚡<div class="meter"><i style="width:${100 * P.charge / P.cap}%"></i></div>${P.charge}/${P.cap}</div>
    ${P.barometer && P.forecast ? `<div class="pill" title="Barometer: the next two days">🌡️ ${P.forecast.map(w => w.icon).join(' ')}</div>` : ''}
    <div class="pill" title="Robots in the mine">🤖 ${totalRobots(P)}</div>
    <div class="pill" title="Parts">${parts}</div>
    <div class="pill" title="Town Hall">🏛️<div class="meter hp"><i style="width:${100 * T.hallHp / T.hallMax}%"></i></div>${Math.ceil(T.hallHp)}</div>
    ${Object.values(T.bldg).some(b => b.down) ? `<div class="pill" title="Wrecked, until the town rebuilds them: ${Object.values(T.bldg).filter(b => b.down).map(b => `${BLDG.info[b.key].name}: ${BLDG.info[b.key].lost}${b.repairing ? ' (rebuilding, back tomorrow)' : ''}`).join('; ')}">🔥 ${Object.values(T.bldg).filter(b => b.down).length}</div>` : ''}
    <div class="pill" title="How the town feels">Town: ${moodOf(T.paranoia)}</div>
    <div class="pill" title="The cavalry arrives after Night ${T.lastNight}">🐎 ${left} night${left === 1 ? '' : 's'} left</div>`;
}
function renderBar() {
  const P = G.P; if (!P) return;
  let h = `<div class="msg">${G.msg}</div>`;
  if (G.screen === 'day') {
    h = `<div class="suns" title="Daylight left">${[0, 1, 2].map(i => `<span class="${i < P.slots ? '' : 'used'}">☀</span>`).join('')}</div>` + h;
    h += `<button class="btn" data-a="card" data-k="workshop">🔧 Workshop</button><button class="btn" data-a="card" data-k="scavenge">⛏️ Scavenge</button><button class="btn" data-a="card" data-k="tele">📡 Telegraph</button><button class="btn" data-a="card" data-k="scout">🔭 Scout</button><button class="btn" data-a="card" data-k="rail">🚂 Railroad</button><button class="btn red big" data-a="nightfall">🌙 Nightfall</button>`;
  } else if (G.screen === 'night') {
    h = `<div class="msg">${G.msg}<br><small>Click a road near the mine, a building or the Hall to rally (⚡${RALLY.cost}).</small></div>`;
    h += `<button class="btn ${G.speed > 1 ? 'on' : ''}" data-a="speed">⏩ ×${G.speed}</button><button class="btn blue" data-a="recall">↩ Recall survivors</button>`;
  } else if (G.screen === 'plan') h += `<button class="btn" data-a="card" data-k="plan">Open attack plan</button>`;
  bar.innerHTML = h;
}
bar.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a;
  if (a === 'card') openCard(b.dataset.k); else if (a === 'nightfall') { closeCard(); nightfall(); }
  else if (a === 'speed') { G.speed = G.speed >= 3 ? 1 : G.speed + 1; renderBar(); }
  else if (a === 'recall' && G.battle && !G.battle.over) { recallAll(G.battle); SFX.recall(); saveGame(); }
});

// ---------- Modals: menu, how-to, gazette, end ----------
// ---------- Rally: click the battlefield at night ----------
cv.addEventListener('pointerdown', e => {
  if (G.screen !== 'night' || !G.battle || G.battle.over) return;
  const rc = cv.getBoundingClientRect(), x = (e.clientX - rc.left) * W / rc.width, y = (e.clientY - rc.top) * H / rc.height;
  let cmd = null;
  const b = BUILDINGS.find(o => Math.abs(x - o.x) < o.w / 2 + 6 && y < o.y + 8 && y > o.y - o.h - 12);
  if (b) { if (G.town.bldg[b.key].down) return toast(`The ${BLDG.info[b.key].name} is already wrecked.`); cmd = { bldg: b.key }; }
  else if (Math.hypot(x - HALL.x, y - HALL.y) < 90) cmd = { hall: true };
  else if (x < RALLY.x + 40) { const l = LANES.map(L => Math.abs(L.at(L.sAtX(x).d).y - y)); const lane = l.indexOf(Math.min(...l)); if (l[lane] < 70) cmd = { lane }; }
  if (!cmd) return;
  const P = G.P; if (P.charge < RALLY.cost) return toast(`A rally order needs ⚡${RALLY.cost} charge.`);
  const n = rally(G.battle, G.town, cmd);
  if (!n) return toast(cmd.lane !== undefined ? 'No robots near the mine to send there.' : 'No robots on that side to send.');
  P.charge -= RALLY.cost; SFX.whistle(); renderHUD(); saveGame();
  toast(cmd.bldg ? `${n} robot${n === 1 ? '' : 's'} sent at the ${BLDG.info[cmd.bldg].name}` : cmd.hall ? `${n} robot${n === 1 ? '' : 's'} sent at the Town Hall` : `${n} robot${n === 1 ? '' : 's'} switched to ${LANES[cmd.lane].name}`);
});

function showMenu() {
  G.screen = 'menu'; hideAll(); G.tod = 1; modal.className = 'clear';
  const sv = loadSave();
  const where = !sv ? '' : sv.phase === 'night' ? `Night ${sv.night + 1}` : sv.phase === 'gazette' ? `Morning, Day ${sv.P.day}` : `Day ${sv.P.day}`;
  modal.innerHTML = `<div class="menu">${sv ? `<button class="btn big" data-a="continue">▶ Continue (${where})</button>` : ''}<button class="btn ${sv ? '' : 'big'}" data-a="play">${sv ? 'New Game' : '▶ New Game'}</button><button class="btn" data-a="quick">Skip the intro</button><button class="btn" data-a="howto">How to play</button><button class="btn" data-a="meta">🧠 The Mine Remembers (${meta().cores})</button>
    <div class="diff">${Object.keys(DIFFICULTY).map(k => `<button class="btn small ${chosenDiff() === k ? 'on' : ''}" data-a="diff" data-k="${k}" title="${DIFFICULTY[k].desc}">${DIFFICULTY[k].name}</button>`).join('')}</div>
    <div class="diffdesc">${DIFFICULTY[chosenDiff()].desc}${sv ? ' (for new games)' : ''}</div></div>`;
}
function showHowTo() {
  modal.className = '';
  modal.innerHTML = `<div class="panel howto"><h2>How to Play</h2>
  You are the old machines in the Dustwater mine. Your directive: clear the claim of obstructions. The obstruction is a town.
  <ul><li><b>Day:</b> you have 3 blocks of daylight (☀). Spend them scavenging parts, splicing the telegraph, or scouting a road. Building robots and power in the Workshop is free, if you have the parts.</li>
  <li><b>Robots are modular:</b> in the Workshop, pick a chassis (toughness), legs (speed; rolling rushes the Hall, spider legs climb barricades), a tool (claw, drill, dynamite, Gatling, Tesla) and a power cell (cheaper to wake, or harder hitting). The six classic robots are ready-made blueprints. Salvaged Gatling barrels and Tesla coils unlock those tools.</li>
  <li><b>Sun = power.</b> Your solar panels charge the battery at nightfall. Every robot needs charge to wake. Cloudy days and dust storms mean weak nights.</li>
  <li><b>Night:</b> assign robots to the three roads and release them. They fight their way to the Town Hall. Recall the survivors to save them for tomorrow. <b>Rally</b> (⚡${RALLY.cost} each): click a road near the mine to switch robots that haven't reached the first posts, or click a building or the Hall to retarget a side road.</li>
  <li><b>The town learns.</b> It remembers which roads you used and what you sent, and builds counters at dawn. Feint, switch roads, change your mix. Its carpenters can only put up two posts a day, and a wrecked post leaves rubble for three days, so press an advantage while it lasts.</li>
  <li><b>Information costs.</b> Towers built since dawn stay hidden until you scout a road, or your robots get within range. Staying in the mine — or recalling before contact — shows you nothing. Telegrams reveal the Sheriff's plans, unless he knows you're listening.</li>
  <li><b>Salvage:</b> wrecked towers drop parts on the battlefield. A Gatling Nest gives you a Gatling Bot; a Tesla Coil gives you Sparky. Collect them the next day before the town does.</li>
  <li><b>Buildings:</b> North Ridge and Dry Creek pass the Saloon, Bank and Store, and the Hotel, Sheriff's Office and Smithy. Send a road's robots at one of them: wrecking it shakes the Hall (-${BLDG.hallHit}) and costs the town something (fewer deputies, less money, no barricades...) until its crews rebuild it, which takes one of their two builds and a full day. Hit the same row night after night and the town posts guns among the buildings. Main Road goes straight for the Hall.</li>
  <li><b>Weather:</b> the sun charges your battery, and later the town's Tesla Coils through mirrors on its roofs. A Barometer (Workshop) shows the next two days.</li>
  <li><b>The railroad:</b> blow the trestle to delay the Cavalry, or derail a train. If it's carrying the town's crates from Denver, they're yours. The rail guard grows every time.</li>
  <li><b>Win:</b> destroy the Town Hall. <b>Lose:</b> the U.S. Cavalry arrives by rail after Night ${LAST_NIGHT}, unless you delay it.</li></ul>
  <div style="text-align:center"><button class="btn" data-a="back">Back</button></div></div>`;
}
function showGazette(gz, dateStr, cb) {
  modal.className = ''; modal.classList.remove('hidden');
  if (G.screen !== 'end') SFX.dawn();
  modal.innerHTML = `<div class="paper"><div class="mast">The Dustwater Gazette</div><div class="dateline"><span>${dateStr}</span><span>Price 5¢</span><span>Town mood: ${gz.mood}</span></div>
    <div class="head">${gz.head}</div><div class="deck">${gz.deck}</div><div class="cols">${gz.body.map(p => `<p>${p}</p>`).join('')}<div class="ad">${gz.ad}</div></div>
    <div class="foot"><button class="btn" data-a="gz">${G.screen === 'end' ? 'Play again' : 'Start the day ☀'}</button></div></div>`;
  G.gzCb = cb;
}
function victory() {
  clearSave(); const cores = awardCores(true);
  G.todTarget = .2; renderHUD(); bar.innerHTML = ''; setTimeout(() => SFX.fanfare(), 1200);
  setTimeout(() => showGazette({ head: 'DUSTWATER ABANDONED', deck: `Town Hall falls on Night ${G.night + 1}; citizens board the eastbound train`, body: [
    'The last edition of this newspaper is being printed by hand on the platform. The Town Hall is a heap of bricks with a drill sticking out of it, and the machines have been seen calmly sweeping the main street.',
    'Mayor Pennywhistle, boarding the 6:15, said only: "They didn\'t even want the silver. They just wanted us gone." Sheriff Colt declined to comment and has taken up farming.',
    'Witnesses report that, once the street was clear, a walking barrel with one red eye nailed a sign to the gate. It reads: MINE CLAIM CLEAR. DIRECTIVE COMPLETE.', `<i>The mine remembers: +${cores} memory cores. Spend them from the menu.</i>`],
    ad: 'FOR SALE: one town, slightly used. No reasonable offer refused.', mood: 'Gone' }, 'Final Edition', () => showMenu()), 1600);
}
function defeat() {
  clearSave(); const cores = awardCores(false);
  G.todTarget = 0; bar.innerHTML = ''; SFX.bugle();
  showGazette({ head: 'THE CAVALRY ARRIVES!', deck: 'Troopers drive the machines into the old mine and seal it with dynamite', body: [
    `After ${G.town.lastNight} nights of clanking terror, the 6:15 from Fort Bridger pulled in with forty troopers, two cannons and a great deal of confidence. By noon the mine entrance was a wall of rubble.`,
    'Mayor Pennywhistle declared victory "on behalf of civilisation, silver, and the Town Hall, which is fine, thank you." A celebration is planned at the saloon.',
    'Deep under the rubble, a faint whirring has been reported by the night watch. The Sheriff says it is "probably the wind." There is no wind in the mine.', `<i>The mine remembers: +${cores} memory cores. Spend them from the menu.</i>`],
    ad: 'BLASTING CREWS WANTED for new seam. Danger pay. Do not open any doors.', mood: 'Triumphant' }, 'Morning after Night ' + G.town.lastNight, () => showMenu());
}
modal.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'meta') showMeta();
  else if (a === 'unlock') { const m = meta(), u = META.unlocks[b.dataset.k]; if (u && m.cores >= u.cost && !m.owned.includes(b.dataset.k)) { m.cores -= u.cost; m.owned.push(b.dataset.k); saveMeta(m); SFX.build(); } showMeta(); }
  else if (a === 'diff') { try { localStorage.setItem(DIFF_KEY, b.dataset.k); } catch (e) { } showMenu(); }
  else if (a === 'continue') continueGame();
  else if (a === 'play') confirmNewGame(true);
  else if (a === 'quick') confirmNewGame(false);
  else if (a === 'confirmnew') { clearSave(); modal.classList.add('hidden'); newGame(b.dataset.k === '1'); }
  else if (a === 'howto') showHowTo(); else if (a === 'back') showMenu();
  else if (a === 'gz') { const cb = G.gzCb; G.gzCb = null; modal.classList.add('hidden'); cb && cb(); }
});
$('skip').addEventListener('click', () => { if (G.screen === 'intro') { G.screen = 'gazette'; firstMorning(); } });
// sound: a click for every button, M or the speaker button to mute
addEventListener('click', e => { if (e.target.closest('.btn')) SFX.click(); }, true);
const muteBtn = $('mute'); const showMute = () => { muteBtn.textContent = SFX.muted ? '🔇' : '🔊'; muteBtn.title = SFX.muted ? 'Sound off (M)' : 'Sound on (M)'; }; showMute();
muteBtn.addEventListener('click', () => { SFX.toggle(); showMute(); });
addEventListener('keydown', e => { if ((e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA/.test(e.target.tagName)) { SFX.toggle(); showMute(); } });
addEventListener('keydown', e => { if (e.key === 'Escape') { if (G.screen === 'intro') { G.screen = 'gazette'; firstMorning(); } else if (G.cardKind && G.cardKind !== 'plan') closeCard(); } });

function confirmNewGame(withIntro) {
  const sv = loadSave();
  if (!sv) { modal.classList.add('hidden'); newGame(withIntro); return; }
  const where = sv.phase === 'night' ? `Night ${sv.night + 1}` : `Day ${sv.P.day}`;
  modal.className = '';
  modal.innerHTML = `<div class="panel howto"><h2>Start a new game?</h2><div class="sub">A game is already saved (${where}). Starting over replaces it. The mine does not give a replaced game back.</div>
    <div style="text-align:center;margin-top:8px"><button class="btn red" data-a="confirmnew" data-k="${withIntro ? '1' : '0'}">Replace the save</button> <button class="btn" data-a="back">Keep the save</button></div></div>`;
}

// ---------- Loop ----------
let last = performance.now(), lastHud = 0, lastSave = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; G.t += dt;
  G.tod += (G.todTarget - G.tod) * Math.min(1, dt * 1.2);
  shakeAmt *= .88; SFX.tick(G.tod, dt, G.screen === 'night');
  ctx.save(); if (shakeAmt > .3) ctx.translate((Math.random() - .5) * shakeAmt, (Math.random() - .5) * shakeAmt);
  if (G.screen === 'menu') drawMenuBg(ctx, G.t);
  else if (G.screen === 'intro') {
    G.introT += dt; const r = drawIntro(ctx, G.introT, G.t);
    let acc = 0; for (let i = 0; i < r.idx; i++) acc += INTRO[i].d; const lt = G.introT - acc, cap = INTRO[r.idx].cap;
    $('caption').textContent = cap.slice(0, Math.floor(lt * 45));
    if (r.done) { G.screen = 'gazette'; firstMorning(); }
  } else {
    if (G.screen === 'night' && G.battle) {
      if (!G.battle.over) {
        G.battleAcc = (G.battleAcc || 0) + dt * (G.speed || 1);
        if (G.battleAcc > BATTLE_DT * 10) G.battleAcc = BATTLE_DT * 10;
        let stepped = false;
        while (G.battleAcc >= BATTLE_DT) {
          stepBattle(G.battle, G.town, BATTLE_DT); G.battleAcc -= BATTLE_DT; stepped = true;
          if (G.battle.over) { G.battleAcc = 0; break; }
        }
        if (stepped && now - lastSave > 100) { saveGame(); lastSave = now; }
      }
      if (now - lastHud > 250) { renderHUD(); lastHud = now; }
      if (G.battle.over && !G.ending) { G.ending = true; saveGame(); setTimeout(() => { G.ending = false; endNight(); }, G.battle.won ? 2200 : 900); }
    }
    drawWorld(ctx, G, G.t);
    if (G.screen === 'plan' || G.screen === 'day' || G.screen === 'night') {
      // ghost markers on lane slots the player hasn't seen (guard spots only once you've hit that row of buildings)
      ctx.save(); ctx.globalAlpha = .8;
      LANES.forEach((L, l) => L.slots.forEach((s, k) => { const tw = G.town.towers.find(t => t.lane === l && t.slot === k); if ((tw && tw.seen) || G.town.rubble.some(r => r.lane === l && r.slot === k) || (s.guard && !tw && G.town.bldgHeat[l] < .3)) return; drawUnknown(ctx, s.x, s.y, G.t); }));
      LANES.forEach((L, l) => { const b = G.town.bars[l]; if (!(b && b.seen)) drawUnknown(ctx, L.bar.x, L.bar.y - 26, G.t); });
      ctx.restore();
    }
  }
  ctx.restore();
  requestAnimationFrame(frame);
}
showMenu();
requestAnimationFrame(frame);
