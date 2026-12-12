'use strict';
// ---------- Night battle simulation ----------
// Fixed step used by the page (accumulator in main.js) and by sim/sim.js. Cooldowns keep the
// fraction of a step left over, so a 60 Hz screen, a 144 Hz screen and the sim fire at the same rate.
const BATTLE_DT = 0.05;
// targets: for North Ridge (0) and Dry Creek (2), the key of the building that road's robots go for (null = the Hall).
function newBattle(plan, T, targets) {
  const B = { robots: [], queues: [[], [], []], spawnT: [0, .6, 1.2], shots: [], fx: [], texts: [], over: false, won: false, time: 0, targets: targets || [null, null, null],
    report: { laneCharge: [0, 0, 0], comp: { swarm: 0, armor: 0, boom: 0, ranged: 0 }, hallDmg: 0, seen: 0, towersLost: 0, bldgLost: [], bldgHit: [0, 0, 0], killed: 0, sent: 0, none: false },
    wrecks: {}, lost: {}, returned: {} };
  let any = false;
  const order = Object.keys(ROBOTS).sort((a, b) => spawnRank(a) - spawnRank(b));
  for (let l = 0; l < 3; l++) order.forEach(type => { const n = plan[l][type] || 0; for (let i = 0; i < n; i++) { B.queues[l].push(type); any = true; B.report.laneCharge[l] += ROBOTS[type].charge; B.report.sent++;
    const k = robotRole(ROBOTS[type]); B.report.comp[k] += k === 'armor' ? 1.5 : 1; } });
  B.report.none = !any;
  // Posts stay hidden until a robot gets within range (revealContact) or the player scouts the road.
  return B;
}
// A robot spots a post when it can shoot it, or the post can shoot the robot. Other roads stay dark.
function revealContact(T, r) {
  const reach = ROBOTS[r.type].range || 0;
  T.towers.forEach(tw => { if (!tw.seen && Math.hypot(tw.x - r.x, tw.y - r.y) <= Math.max(TOWERS[tw.type].range, reach)) tw.seen = true; });
  const sight = Math.max(reach, 120);
  T.bars.forEach(b => { if (b && !b.seen && Math.hypot(b.x - r.x, b.y - r.y) <= sight) b.seen = true; });
}
function addWreck(B, w, mult) { Object.keys(w).forEach(k => { const n = Math.round(w[k] * (mult || 1)); if (n > 0) B.wrecks[k] = (B.wrecks[k] || 0) + n; }); }
function floatText(B, x, y, s, col, size) { B.texts.push({ x, y, s, col: col || '#fff', size: size || 18, life: 1.2 }); }
function structures(T) { return T.towers.concat(T.bars.filter(Boolean)); }
function damageStructure(B, T, st, dmg) {
  if (st === 'hall') { dmg *= (B.hallArmor || .7); const d = Math.min(dmg, T.hallHp); T.hallHp -= dmg; B.report.hallDmg += d; SFX.hallHit(); if (T.hallHp <= 0) { T.hallHp = 0; B.over = true; B.won = true; SFX.hallFall(); B.fx.push({ kind: 'boom', x: HALL.x, y: HALL.y, k: 0, big: true }); } return; }
  if (st.bldg) {
    if (st.down) return; B.report.bldgHit[st.lane] += Math.min(dmg, st.hp) / st.max; st.hp -= dmg; st.hit = .15;
    if (st.hp <= 0) { const b = BUILDINGS.find(o => o.key === st.key);
      st.hp = 0; st.down = true; B.report.bldgLost.push(st.key);
      B.fx.push({ kind: 'boom', x: b.x, y: b.y - b.h / 2, k: 0, big: true }); shake(9); SFX.crash(b.x); SFX.hallHit();
      floatText(B, b.x, b.y - b.h - 10, BLDG.info[st.key].name + ' wrecked!', '#ffd23f', 22);
      floatText(B, HALL.x, HALL.y - 90, 'Hall -' + BLDG.hallHit, '#ff9a6a', 20);
      const d = Math.min(BLDG.hallHit, T.hallHp); T.hallHp -= d; B.report.hallDmg += d;
      if (T.hallHp <= 0) { T.hallHp = 0; B.over = true; B.won = true; SFX.hallFall(); B.fx.push({ kind: 'boom', x: HALL.x, y: HALL.y, k: 0, big: true }); }
    }
    return;
  }
  st.hp -= dmg; st.hit = .15;
  if (st.hp <= 0) {
    if (st.s !== undefined && st.lane !== undefined && T.bars[st.lane] === st) { T.bars[st.lane] = null; addWreck(B, BARRICADE.wreck); floatText(B, st.x, st.y - 30, 'Barricade down!', '#ffd23f', 20); }
    else { T.towers = T.towers.filter(t => t !== st); if (TUNING.rubbleNights > 0) T.rubble.push({ lane: st.lane, slot: st.slot, x: st.x, y: st.y, nights: TUNING.rubbleNights + 1 }); addWreck(B, TOWERS[st.type].wreck); B.report.towersLost++; floatText(B, st.x, st.y - 60, TOWERS[st.type].name + ' wrecked!', '#ffd23f', 20); }
    B.fx.push({ kind: 'boom', x: st.x, y: st.y - 20, k: 0, big: false }); shake(6); SFX.crash(st.x);
  }
}
function hurtRobot(B, r, dmg) {
  if (r.dead) return; r.hp -= dmg; r.hit = .12;
  if (r.hp <= 0) { r.dead = true; B.report.killed++; B.lost[r.type] = (B.lost[r.type] || 0) + 1; addWreck(B, ROBOTS[r.type].wreck); SFX.robotDie(r.x); B.fx.push({ kind: 'pop', x: r.x, y: r.y - 14, k: 0 }); }
}
let shakeAmt = 0; function shake(n) { shakeAmt = Math.max(shakeAmt, n); }

function stepFx(B, dt) {
  if (B.flag) { B.flag.t -= dt; if (B.flag.t <= 0) B.flag = null; }
  B.fx.forEach(f => f.k += dt * 1.6); B.fx = B.fx.filter(f => f.k < 1);
  B.texts.forEach(t => { t.life -= dt; t.y -= 24 * dt; }); B.texts = B.texts.filter(t => t.life > 0);
}
function stepBattle(B, T, dt) {
  if (B.over) { stepFx(B, dt); return; }
  B.time += dt;
  // spawn
  for (let l = 0; l < 3; l++) { B.spawnT[l] -= dt; if (B.spawnT[l] <= 0 && B.queues[l].length) { const type = B.queues[l].shift(), d = ROBOTS[type], p = LANES[l].at(0);
    SFX.whirr(p.x); B.robots.push({ type, lane: l, s: 0, x: p.x, y: p.y, hp: d.hp, max: d.hp, cd: Math.random() * .4, hit: 0, t: Math.random() * 10, dead: false, seenBy: false, goal: d.hallOnly ? null : B.targets[l], off: false }); B.spawnT[l] = .85; } }
  Object.values(T.bldg).forEach(b => b.hit = Math.max(0, b.hit - dt));
  const sts = structures(T);
  // robots
  B.robots.forEach(r => {
    if (r.dead) return; const d = ROBOTS[r.type], L = LANES[r.lane];
    r.hit = Math.max(0, r.hit - dt); r.cd -= dt;
    if (r.switchTo !== undefined) { // crossing the desert to another road
      const NL = LANES[r.switchTo], ns = NL.sAtX(r.x).d, p = NL.at(ns), dist = Math.hypot(p.x - r.x, p.y - r.y), step = d.speed * dt;
      if (dist <= step) { r.lane = r.switchTo; r.s = ns; delete r.switchTo; } else { r.x += (p.x - r.x) / dist * step; r.y += (p.y - r.y) / dist * step; r.t += dt * d.speed / 40; }
      if (r.cd < 0) r.cd = 0; revealContact(T, r); return;
    }
    if (!r.seenBy && r.x > 480) { r.seenBy = true; B.report.seen++; }
    const bar = r.off || d.climb ? null : T.bars[r.lane]; // spider legs climb straight over barricades
    const atHall = Math.hypot(HALL.x - r.x, HALL.y - r.y) <= d.range + HALL.r;
    // a robot sent at a building leaves the road at the edge of town; once the building falls it heads for the Hall
    const goal = r.goal && !T.bldg[r.goal].down ? T.bldg[r.goal] : null;
    if (r.goal && !r.off && r.s >= L.branchS) r.off = true;
    let target = null;
    if (bar && r.s >= bar.s - 26) target = bar;
    else if (!d.hallOnly) { let best = 1e9; sts.forEach(st => { if (st.hp <= 0 || (d.climb && T.bars[st.lane] === st && st.s !== undefined)) return; const dist = Math.hypot(st.x - r.x, (st.y - 12) - r.y); if (dist <= d.range + 18 && dist < best) { best = dist; target = st; } }); }
    if (!target && goal && r.off && Math.hypot(goal.x - r.x, goal.y - r.y) <= d.range + 36) target = goal;
    if (!target && atHall && !(goal && r.off)) target = 'hall';
    if (target) {
      const tx = target === 'hall' ? HALL.x : target.x, ty = target === 'hall' ? HALL.y : target.y - 16;
      if (d.explode) {
        B.fx.push({ kind: 'boom', x: r.x, y: r.y - 20, k: 0, big: true }); shake(10); SFX.boom(r.x, true);
        structures(T).forEach(st => { if (Math.hypot(st.x - r.x, st.y - r.y) <= d.splash) damageStructure(B, T, st, d.dmg); });
        if (r.off) Object.values(T.bldg).forEach(st => { if (!st.down && Math.hypot(st.x - r.x, st.y - r.y) <= d.splash + 36) damageStructure(B, T, st, d.dmg * 2); }); // only robots sent at the buildings
        if (Math.hypot(HALL.x - r.x, HALL.y - r.y) <= d.splash + HALL.r) damageStructure(B, T, 'hall', d.dmg);
        r.dead = true; B.report.killed++; B.lost[r.type] = (B.lost[r.type] || 0) + 1; revealContact(T, r); return;
      }
      if (r.cd <= 0) {
        // Keep the time already past the firing instant. Resetting to `rate` drops that fraction and
        // makes a fast gun (Gatling Nest, rate .12) slower on a coarse step than on a fine one.
        r.cd += d.rate; if (r.cd < 0) r.cd = 0; const mult = (d.structMult || 1);
        if (d.zap) { SFX.zap(r.x); let cur = target, hits = [target]; for (let k = 1; k < d.chain && cur !== 'hall'; k++) { const nx = structures(T).filter(st => !hits.includes(st) && Math.hypot(st.x - cur.x, st.y - cur.y) < 110)[0]; if (!nx) break; hits.push(nx); cur = nx; }
          let px = r.x, py = r.y - 58; hits.forEach(h => { const hx = h === 'hall' ? HALL.x : h.x, hy = h === 'hall' ? HALL.y : h.y - 30; B.shots.push({ kind: 'zap', x1: px, y1: py, x2: hx, y2: hy, life: .18 }); px = hx; py = hy; damageStructure(B, T, h, d.dmg); }); }
        else { if (d.ranged) SFX.gun(r.x, 'gatling'); else SFX.clank(tx, r.type === 'driller'); if (d.ranged) B.shots.push({ kind: 'tracer', x1: r.x + 40, y1: r.y - 50, x2: tx + (Math.random() - .5) * 14, y2: ty + (Math.random() - .5) * 14, life: .06, col: '#ffe08a' });
          else { B.fx.push({ kind: 'spark', x: tx - 10 + Math.random() * 20, y: ty + Math.random() * 10, k: 0 }); }
          damageStructure(B, T, target, d.dmg * mult); }
      }
    } else if (r.off) { // across open ground, straight at the building (or the Hall)
      const gx = goal ? goal.x : HALL.x, gy = goal ? goal.y : HALL.y, dist = Math.hypot(gx - r.x, gy - r.y) || 1, step = Math.min(dist, d.speed * dt);
      r.x += (gx - r.x) / dist * step; r.y += (gy - r.y) / dist * step; r.t += dt * d.speed / 40;
    } else {
      let ns = r.s + d.speed * dt; if (bar && ns > bar.s - 26) ns = bar.s - 26; ns = Math.min(ns, L.len);
      r.s = ns; r.t += dt * d.speed / 40;
    }
    // Ready and waiting: don't let an idle clock go largely negative, or the next target eats a burst.
    if (!target && r.cd < 0) r.cd = 0;
    if (!r.off) { const p = L.at(r.s); r.x = p.x; r.y = p.y; }
    revealContact(T, r);
  });
  // towers fire
  const live = B.robots.filter(r => !r.dead);
  T.towers.forEach(tw => {
    const d = TOWERS[tw.type]; tw.cd -= dt; tw.hit = Math.max(0, tw.hit - dt); tw.flash = Math.max(0, tw.flash - dt * 6);
    if (tw.cd > 0) return;
    let tgt = null, best = 1e9; live.forEach(r => { if (r.dead) return; const dist = Math.hypot(r.x - tw.x, r.y - tw.y); if (dist <= d.range && dist < best) { best = dist; tgt = r; } });
    if (!tgt) { tw.cd = 0; return; }
    tw.seen = true; tw.cd += d.rate; if (tw.cd < 0) tw.cd = 0; tw.flash = 1;
    const mx = tw.x + 20, my = tw.y - 60; tw.muzzle = [mx, my];
    if (d.arc) SFX.toss(tw.x); else if (d.ball) SFX.cannon(tw.x); else if (d.zap) SFX.zap(tw.x); else SFX.gun(tw.x, tw.type);
    if (d.arc) B.shots.push({ kind: 'dyn', x1: tw.x, y1: tw.y - 40, x2: tgt.x, y2: tgt.y - 8, t: 0, dur: .65, dmg: d.dmg, splash: d.splash });
    else if (d.ball) B.shots.push({ kind: 'ball', x1: tw.x + 26, y1: tw.y - 34, tgt, t: 0, dur: .4, dmg: d.dmg });
    else if (d.zap) { let cur = tgt, hits = [tgt]; for (let k = 1; k < d.chain; k++) { const nx = live.filter(o => !o.dead && !hits.includes(o) && Math.hypot(o.x - cur.x, o.y - cur.y) < 90)[0]; if (!nx) break; hits.push(nx); cur = nx; }
      const pow = teslaPower(T);
      let px = tw.x, py = tw.y - 74; hits.forEach(h => { B.shots.push({ kind: 'zap', x1: px, y1: py, x2: h.x, y2: h.y - 14, life: .18 }); px = h.x; py = h.y - 14; hurtRobot(B, h, d.dmg * pow); }); }
    else { B.shots.push({ kind: 'tracer', x1: mx, y1: my, x2: tgt.x, y2: tgt.y - 14, life: .07, col: '#fff7c2' }); hurtRobot(B, tgt, d.dmg); }
  });
  // the sheriff on the Town Hall steps
  B.sheriffCd = (B.sheriffCd || 0) - dt;
  if (B.sheriffCd <= 0) { let tgt = null, best = 230; live.forEach(r => { const dd = Math.hypot(r.x - HALL.x, r.y - HALL.y); if (!r.dead && dd < best) { best = dd; tgt = r; } });
    if (tgt) { B.sheriffCd += .8 / (T.deputies || 2); if (B.sheriffCd < 0) B.sheriffCd = 0; SFX.gun(HALL.x - 70, 'rifle'); B.shots.push({ kind: 'tracer', x1: HALL.x - 70, y1: HALL.y + 20, x2: tgt.x, y2: tgt.y - 14, life: .07, col: '#fff7c2' }); hurtRobot(B, tgt, 8); }
    else B.sheriffCd = 0; }
  // projectiles
  B.shots.forEach(s => {
    if (s.kind === 'dyn') { s.t += dt; if (s.t >= s.dur && !s.done) { s.done = true; SFX.boom(s.x2, false); B.fx.push({ kind: 'boom', x: s.x2, y: s.y2, k: 0, big: false }); B.robots.forEach(r => { if (!r.dead && Math.hypot(r.x - s.x2, r.y - s.y2) <= s.splash) hurtRobot(B, r, s.dmg); }); s.life = 0; } }
    else if (s.kind === 'ball') { s.t += dt; if (s.t >= s.dur && !s.done) { s.done = true; if (!s.tgt.dead) hurtRobot(B, s.tgt, s.dmg); B.fx.push({ kind: 'pop', x: s.tgt.x, y: s.tgt.y - 14, k: 0 }); s.life = 0; } }
    else s.life -= dt;
  });
  B.shots = B.shots.filter(s => (s.kind === 'dyn' || s.kind === 'ball') ? !s.done : s.life > 0);
  stepFx(B, dt);
  B.robots = B.robots.filter(r => !r.dead || false);
  if (!B.over && B.queues.every(q => !q.length) && B.robots.length === 0) B.over = true;
}
// Rally orders from the mine's steam whistle, mid-battle.
// { lane }: robots still in the open desert by the mine (x < RALLY.x), and any still queued, cross over to that road.
// { bldg }: that side road's robots go for this building instead. { hall: true }: side roads go for the Hall.
// Returns how many robots took the order.
function rally(B, T, cmd) {
  let n = 0;
  if (cmd.lane !== undefined) {
    const to = cmd.lane, L = LANES[to];
    B.robots.forEach(r => {
      if (r.dead || r.x >= RALLY.x || r.off) return;
      // Charge sits on the road they're heading to, which may already be a crossing (switchTo), not the road they left.
      const from = r.switchTo !== undefined ? r.switchTo : r.lane;
      if (from === to) return;
      r.switchTo = to; r.goal = ROBOTS[r.type].hallOnly ? null : B.targets[to]; n++;
      const c = ROBOTS[r.type].charge; B.report.laneCharge[from] -= c; B.report.laneCharge[to] += c;
    });
    B.queues.forEach((q, l) => { if (l === to || !q.length) return; q.forEach(t => { B.report.laneCharge[l] -= ROBOTS[t].charge; B.report.laneCharge[to] += ROBOTS[t].charge; }); n += q.length; B.queues[to].push(...q); B.queues[l] = []; });
    if (n) { const p = L.at(L.sAtX(RALLY.x - 60).d); B.flag = { x: p.x, y: p.y, t: 2.5 }; }
  } else {
    const lane = cmd.bldg ? T.bldg[cmd.bldg].lane : null, goal = cmd.bldg || null;
    [0, 2].forEach(l => { if (lane !== null && l !== lane) return; B.targets[l] = goal; });
    B.robots.forEach(r => { if (r.dead || ROBOTS[r.type].hallOnly) return; const rl = r.switchTo !== undefined ? r.switchTo : r.lane; if (rl === 1 || (lane !== null && rl !== lane)) return; if ((r.goal || null) === goal) return; r.goal = goal; n++; });
    if (n) { const b = cmd.bldg ? BUILDINGS.find(o => o.key === cmd.bldg) : null; B.flag = b ? { x: b.x, y: b.y - b.h - 20, t: 2.5 } : { x: HALL.x, y: HALL.y - 120, t: 2.5 }; }
  }
  return n;
}
function drawFlag(c, f) {
  c.globalAlpha = clamp(f.t, 0, 1); line(c, f.x, f.y, f.x, f.y - 46, 3, '#2b1a10');
  poly(c, [[f.x, f.y - 46], [f.x + 28, f.y - 39], [f.x, f.y - 30]], '#d63a2f', 2.5); c.globalAlpha = 1;
}
// How hard the town's Tesla Coils hit tonight: its mirrors (on standing roofs) and the day's sunshine.
function teslaPower(T) { const m = (T.mirrors || []).filter(k => !T.bldg[k].down).length; return (MIRRORS.base + MIRRORS.perMirror * m) * (MIRRORS.dim + (1 - MIRRORS.dim) * (T.sun === undefined ? 1 : T.sun)); }
function recallAll(B) { B.robots.forEach(r => { if (!r.dead) { B.returned[r.type] = (B.returned[r.type] || 0) + 1; r.dead = true; } }); B.robots = []; B.queues.forEach((q, i) => { q.forEach(t => B.returned[t] = (B.returned[t] || 0) + 1); B.queues[i] = []; }); B.over = true; }

// Cannonballs point at a robot. JSON can't keep that pointer, so a mid-night save stores an index.
function packBattle(B) {
  const shots = B.shots.map(s => {
    const o = Object.assign({}, s);
    if (s.kind === 'ball') {
      const i = B.robots.indexOf(s.tgt);
      delete o.tgt;
      if (i >= 0) o.ti = i; else o.ghost = { dead: true, x: s.tgt ? s.tgt.x : 0, y: s.tgt ? s.tgt.y : 0 };
    }
    return o;
  });
  return {
    robots: B.robots.map(r => Object.assign({}, r)), queues: B.queues.map(q => q.slice()), spawnT: B.spawnT.slice(), shots,
    fx: B.fx.map(f => Object.assign({}, f)), texts: B.texts.map(t => Object.assign({}, t)),
    over: !!B.over, won: !!B.won, time: B.time || 0, targets: (B.targets || [null, null, null]).slice(),
    report: JSON.parse(JSON.stringify(B.report)), wrecks: Object.assign({}, B.wrecks), lost: Object.assign({}, B.lost), returned: Object.assign({}, B.returned),
    flag: B.flag ? Object.assign({}, B.flag) : null, sheriffCd: B.sheriffCd || 0
  };
}
function unpackBattle(d) {
  (d.shots || []).forEach(s => {
    if (s.kind !== 'ball') return;
    s.tgt = s.ti !== undefined ? d.robots[s.ti] : (s.ghost || { dead: true, x: 0, y: 0 });
    delete s.ti; delete s.ghost;
  });
  if (!d.flag) d.flag = null;
  return d;
}

// What's left of a wrecked post: the town can't rebuild there until its crews clear it.
function drawRubble(c, x, y, seed) {
  const r = rng(seed + 11); shadow(c, x, y + 2, 34, 8);
  line(c, x - 26, y - 4, x + 14, y - 14, 6, '#7a5230'); line(c, x - 6, y - 2, x + 26, y - 8, 6, '#8a6038'); // charred planks
  for (let i = 0; i < 5; i++) rock(c, x - 22 + r() * 44, y + 2 - r() * 6, 5 + r() * 6);
  line(c, x + 8, y - 6, x + 18, y - 24, 3, '#5a3a20'); // a broken post sticking up
}

// Smoke rising from the railroad on the horizon after a sabotage, with a flash when it first goes off.
function drawRailFx(c, f, t) {
  const age = t - f.t0, y0 = HORIZON - 8;
  for (let i = 0; i < 9; i++) {
    const ph = (t * .22 + i / 9) % 1, grow = Math.min(1, age / 2);
    const x = f.x + Math.sin(t * .8 + i * 2.1) * 5 + ph * 26, y = y0 - ph * 95 * grow, r = 5 + ph * 15;
    c.globalAlpha = (1 - ph) * .7 * grow; circ(c, x, y, r, i % 2 ? '#6b5d55' : '#857468', 1.5);
  }
  c.globalAlpha = 1;
  if (age < .7) { c.save(); c.translate(f.x, y0); c.scale(.4, .4); boomFx(c, 0, 0, age / .7, true); c.restore(); }
}

// ---------- Draw the battlefield (also used by day view) ----------
function drawWorld(c, G, t) {
  const tod = G.tod, T = G.town, P = G.P, B = G.battle;
  drawSky(c, tod, t);
  c.drawImage(BG, 0, HORIZON, W, H - HORIZON, 0, HORIZON, W, H - HORIZON);
  if (G.railFx) drawRailFx(c, G.railFx, t);
  drawSolar(c, P.panels, P.charge, P.cap, tod, t);
  // depth-sorted entities
  const ents = [];
  T.towers.forEach(tw => { if (tw.seen) ents.push({ y: tw.y, f: () => drawTower(c, tw, t, tw.flash) }); });
  T.bars.forEach(b => { if (b && b.seen) ents.push({ y: b.y, f: () => drawBarricade(c, b) }); });
  (T.rubble || []).forEach(r => ents.push({ y: r.y - 1, f: () => drawRubble(c, r.x, r.y, r.lane * 4 + r.slot) }));
  ents.push({ y: HALL.y + 52, f: () => drawHall(c, T.hallHp, T.hallMax, t, tod) });
  BUILDINGS.forEach(b => { const st = T.bldg && T.bldg[b.key]; ents.push({ y: b.y, f: () => { drawBuilding(c, b, st, t, T.mirrors && T.mirrors.includes(b.key));
    if (B && st && !st.down && st.hp < st.max) { c.fillStyle = '#2b1a10'; c.fillRect(b.x - 30, b.y - b.h - 22, 60, 7); c.fillStyle = '#ff9a3f'; c.fillRect(b.x - 29, b.y - b.h - 21, 58 * st.hp / st.max, 5); } } }); });
  if (B) B.robots.forEach(r => { if (!r.dead) ents.push({ y: r.y, f: () => { drawRobot(c, r.type, r.x, r.y, r.t, .9, r.hit); if (r.hp < r.max) { c.fillStyle = '#2b1a10'; c.fillRect(r.x - 15, r.y + 4, 30, 5); c.fillStyle = '#ffd23f'; c.fillRect(r.x - 14, r.y + 5, 28 * r.hp / r.max, 3); } } }); });
  // idle robots peeking from the mine in the day
  if (!B && G.screen !== 'menu') { const shown = ROBOT_ORDER.filter(k => P.robots[k] > 0).slice(0, 3); shown.forEach((k, i) => ents.push({ y: MINE_MOUTHS[i] + 30, f: () => drawRobot(c, k, 150 + Math.sin(t + i) * 6, MINE_MOUTHS[i] + 26, t * .3, .8, 0) })); }
  // unknown slots: haze marks where the town may have built
  ents.sort((a, b) => a.y - b.y).forEach(e => e.f());
  if (B) {
    B.shots.forEach(s => {
      if (s.kind === 'tracer') line(c, s.x1, s.y1, s.x2, s.y2, 2.5, s.col);
      else if (s.kind === 'zap') { c.strokeStyle = '#bff0ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(s.x1, s.y1); for (let i = 1; i <= 6; i++) { const f = i / 6; c.lineTo(lerp(s.x1, s.x2, f) + (i < 6 ? (Math.random() - .5) * 16 : 0), lerp(s.y1, s.y2, f) + (i < 6 ? (Math.random() - .5) * 16 : 0)); } c.stroke(); }
      else if (s.kind === 'dyn') { const f = s.t / s.dur, x = lerp(s.x1, s.x2, f), y = lerp(s.y1, s.y2, f) - Math.sin(f * Math.PI) * 80; c.save(); c.translate(x, y); c.rotate(f * 12); rr(c, -4, -9, 8, 18, 2); ink(c, '#d63a2f', 2); c.restore(); circ(c, x + 3, y - 10, 3, '#ffd23f', 1); }
      else if (s.kind === 'ball') { const f = s.t / s.dur, x = lerp(s.x1, s.tgt.x, f), y = lerp(s.y1, s.tgt.y - 14, f) - Math.sin(f * Math.PI) * 30; circ(c, x, y, 7, '#2a2a2a', 2); }
    });
    if (B.flag) drawFlag(c, B.flag);
    B.fx.forEach(f => { if (f.kind === 'boom') boomFx(c, f.x, f.y, f.k, f.big); else if (f.kind === 'pop') { c.globalAlpha = 1 - f.k; for (let i = 0; i < 6; i++) { const a = i * 1.05; circ(c, f.x + Math.cos(a) * f.k * 30, f.y + Math.sin(a) * f.k * 20 - f.k * 10, 4, i % 2 ? '#9aa1aa' : '#d4a72c', 1.5); } c.globalAlpha = 1; } else if (f.kind === 'spark') { c.globalAlpha = 1 - f.k; txt(c, '*', f.x, f.y, 24, '#ffe08a', null, 'center', 3); c.globalAlpha = 1; } });
  }
  // night tint
  if (tod > 0.02) { c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = mix('#ffffff', '#4b4f9a', tod * .85); c.fillRect(0, HORIZON - 4, W, H); c.restore(); }
  drawWindows(c, tod, T.bldg);
  // glowing eyes & muzzle flashes after the tint so they pop
  if (tod > .3) { c.save(); c.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
    if (B) { B.robots.forEach(r => glow(r.x + 4, r.y - 30, 22, 'rgba(255,80,30,.55)')); B.fx.forEach(f => f.kind === 'boom' && glow(f.x, f.y, 90, 'rgba(255,170,60,' + (0.8 * (1 - f.k)) + ')')); B.shots.forEach(s => s.kind === 'zap' && glow(s.x2, s.y2, 40, 'rgba(120,220,255,.6)')); }
    else MINE_MOUTHS.forEach((y, i) => { if (Math.sin(t * 1.3 + i * 2) > -.3) { glow(146, y + 2, 14, 'rgba(255,70,30,.8)'); glow(158, y + 2, 14, 'rgba(255,70,30,.8)'); } });
    T.towers.forEach(tw => tw.seen && tw.flash > 0 && glow(tw.muzzle[0], tw.muzzle[1], 30, 'rgba(255,230,140,' + tw.flash + ')'));
    glow(51, 348, 40, 'rgba(255,210,60,' + (.25 + .3 * (P.charge / (P.cap || 1))) + ')');
    c.restore();
    if (!B) MINE_MOUTHS.forEach((y, i) => { if (Math.sin(t * 1.3 + i * 2) > -.3) { circ(c, 146, y + 2, 3, '#ffb08a', 0.01); circ(c, 158, y + 2, 3, '#ffb08a', 0.01); } });
  }
  if (B) B.texts.forEach(tx => { c.globalAlpha = clamp(tx.life, 0, 1); txt(c, tx.s, tx.x, tx.y, tx.size, tx.col, null, 'center', 4); c.globalAlpha = 1; });
}
