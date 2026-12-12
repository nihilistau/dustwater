'use strict';
// ---------- Intro cutscene ----------
const INTRO = [
  { d: 5.5, cap: '1879. The Dust Basin. Nothing for a hundred miles but cactus and sky.' },
  { d: 6.5, cap: 'Then the settlers came for the silver, with hammers, hope, and a great many hats.' },
  { d: 6.5, cap: 'They dug. And dug. And dug a little too deep.' },
  { d: 6.5, cap: 'Behind the rock: a sealed chamber nobody had written down.' },
  { d: 7, cap: 'Something old remembered its job.' },
  { d: 6.5, cap: 'The obstructions would have to be removed.' }
];
function plainGround(c, tod) {
  const g = c.createLinearGradient(0, HORIZON, 0, H); g.addColorStop(0, '#e2b06a'); g.addColorStop(1, '#eec486'); c.fillStyle = g; c.fillRect(0, HORIZON, W, H - HORIZON);
  cactus(c, 300, 420, .9); cactus(c, 760, 560, .7); rock(c, 520, 330, 14); rock(c, 980, 610, 10); skull(c, 420, 600); cactus(c, 1100, 300, .6);
}
function wagon(c, x, y, t) {
  shadow(c, x, y + 4, 90, 10);
  // horse
  const hx = x - 92; [-14, 14].forEach((o, i) => { line(c, hx + o, y - 20, hx + o + Math.sin(t * 10 + i * 3) * 8, y, 5); });
  c.beginPath(); c.ellipse(hx, y - 34, 26, 15, 0, 0, 7); ink(c, '#8b5a2b');
  poly(c, [[hx - 18, y - 40], [hx - 34, y - 64], [hx - 48, y - 58], [hx - 30, y - 34]], '#8b5a2b');
  line(c, hx - 26, y - 62, hx - 20, y - 42, 4, '#3b2414'); line(c, hx + 26, y - 38, hx + 38, y - 24, 4, '#3b2414');
  circ(c, hx - 41, y - 60, 2, INK, 1);
  line(c, hx + 20, y - 30, x - 46, y - 26, 3);
  // wagon
  rr(c, x - 50, y - 42, 100, 22, 4); ink(c, '#9b6a3f');
  c.beginPath(); c.moveTo(x - 46, y - 42); c.bezierCurveTo(x - 50, y - 100, x + 50, y - 100, x + 46, y - 42); ink(c, '#f4efe2');
  for (let i = -2; i <= 2; i++) line(c, x + i * 18, y - 44, x + i * 20, y - 84 + Math.abs(i) * 6, 2);
  [[x - 32, y - 12], [x + 32, y - 12]].forEach(w => { circ(c, w[0], w[1], 16, '#c9995a'); for (let k = 0; k < 4; k++) { const a = t * 6 + k * Math.PI / 4; line(c, w[0] - Math.cos(a) * 15, w[1] - Math.sin(a) * 15, w[0] + Math.cos(a) * 15, w[1] + Math.sin(a) * 15, 2); } });
  cowboy(c, x - 40, y - 40, .7, '#6b4224', '#b5452f', 0);
}
function train(c, x, t) {
  const y = HORIZON - 4;
  for (let i = 0; i < 5; i++) { const k = (t * .7 + i / 5) % 1; c.globalAlpha = 1 - k; circ(c, x + 10 + k * 60, y - 40 - k * 40, 6 + k * 12, '#eeeeee', 1.5); c.globalAlpha = 1; }
  rr(c, x - 10, y - 26, 40, 20, 3); ink(c, '#2b2b2b', 2); rr(c, x + 6, y - 40, 8, 14, 1); ink(c, '#2b2b2b', 2);
  for (let i = 1; i < 4; i++) { rr(c, x + i * 44 - 4, y - 24, 38, 18, 2); ink(c, ['#8b3a2a', '#6b4a2a', '#8b3a2a'][i - 1], 2); }
}
function underground(c, lt, shakeOff) {
  c.save(); c.translate(shakeOff, 0);
  c.fillStyle = '#5a3420'; c.fillRect(-20, 0, W + 40, H);
  const bands = ['#6b3f26', '#4d2c1a', '#734528', '#3f2416'];
  bands.forEach((b, i) => { c.beginPath(); c.moveTo(-20, 80 + i * 150); for (let x = 0; x <= W + 40; x += 80) c.lineTo(x, 80 + i * 150 + Math.sin(x * .01 + i) * 20); c.lineTo(W + 40, H); c.lineTo(-20, H); c.fillStyle = b; c.fill(); });
  // tunnel
  rr(c, -20, 300, 720, 170, 20); ink(c, '#2a1810', 4);
  for (let x = 40; x < 700; x += 160) { line(c, x, 470, x, 300, 10, '#7a4a22'); line(c, x - 30, 304, x + 30, 304, 10, '#7a4a22'); }
  line(c, -20, 462, 690, 462, 4, '#888'); 
  // the wall + chamber
  const blown = lt > 2.3;
  if (!blown) { poly(c, [[690, 290], [760, 300], [770, 480], [690, 480]], '#6b4a30', 4); }
  else {
    poly(c, [[690, 250], [1240, 230], [1260, 560], [680, 520]], '#140c08', 4);
    const dust = clamp(1 - (lt - 2.3) / 2.5, 0, 1);
    ['scrapper', 'driller', 'boomer'].forEach((k, i) => drawRobot(c, k, 820 + i * 140, 500, 0, 1.6, 0, '#2a2a2a'));
    rr(c, 860, 290, 280, 40, 4); ink(c, '#a8834e', 3); txt(c, 'CONSOLIDATED AUTOMATA CO.', 1000, 302, 15, INK, "'Rye', serif"); txt(c, 'DO NOT WAKE', 1000, 320, 13, '#8b1a1a', "'Rye', serif");
    if (dust > 0) { c.fillStyle = 'rgba(200,170,120,' + dust * .9 + ')'; c.fillRect(0, 0, W, H); }
    for (let i = 0; i < 10; i++) { const k = clamp((lt - 2.3) * 1.5, 0, 3); rock(c, 720 + Math.cos(i) * k * 70, 380 + Math.sin(i * 2) * k * 40 + k * k * 12, 8 + (i % 3) * 3); }
  }
  // miners
  if (!blown) {
    cowboy(c, 560, 460, 1.1, '#888', '#4f7cac', lt, 'walk'); cowboy(c, 620, 460, 1.1, '#888', '#b5452f', 0);
    rr(c, 676, 380, 8, 26, 2); ink(c, '#d63a2f', 2);
    c.beginPath(); c.moveTo(680, 406); c.quadraticCurveTo(650, 440, 600 - lt * 30, 462); ink(c, null, 2);
    circ(c, 680 - (lt / 2.3) * 0, 406 + (lt / 2.3) * 56, 5 + Math.random() * 3, '#ffd23f', 1.5);
  } else {
    const run = (lt - 2.3) * 260; cowboy(c, 560 - run, 460, 1.1, '#888', '#4f7cac', lt * 2, 'walk'); cowboy(c, 620 - run * 1.2, 460, 1.1, '#888', '#b5452f', lt * 2, 'walk');
    if (lt < 4.5) txt(c, 'NOPE!', 560 - run, 360, 34, '#fff6e0', "'Rye', serif", 'center', 6);
  }
  c.restore();
  if (lt > 2.25 && lt < 2.7) { c.fillStyle = 'rgba(255,250,220,' + (1 - (lt - 2.25) / .45) + ')'; c.fillRect(0, 0, W, H); if (lt < 2.6) boomFx(c, 720, 380, (lt - 2.25) * 2, true); }
}
function wakeScene(c, lt, t) {
  c.fillStyle = '#0c0806'; c.fillRect(0, 0, W, H);
  // light beam through the blasted hole
  const g = c.createLinearGradient(820, 0, 640, 600); g.addColorStop(0, 'rgba(255,220,140,.55)'); g.addColorStop(1, 'rgba(255,220,140,0)');
  c.fillStyle = g; c.beginPath(); c.moveTo(780, 0); c.lineTo(880, 0); c.lineTo(760, 620); c.lineTo(560, 620); c.fill();
  [[300, 600, 'driller'], [980, 610, 'boomer'], [1140, 600, 'roller']].forEach(([x, y, k], i) => drawRobot(c, k, x, y, 0, 2.2, 0, lt > 4 + i * .5 ? '#ff5a2a' : '#222'));
  const flick = lt < 1.5 ? '#222' : lt < 2.6 ? (Math.sin(lt * 40) > 0 ? '#ff5a2a' : '#331a10') : '#ff5a2a';
  drawRobot(c, 'scrapper', 660, 610, 0, 4.2, 0, flick);
  if (lt > 1.5) { c.save(); c.globalCompositeOperation = 'lighter'; const gg = c.createRadialGradient(686, 470, 0, 686, 470, 90); gg.addColorStop(0, 'rgba(255,90,40,.7)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gg; c.fillRect(560, 360, 260, 220); c.restore(); }
  const lines = ['> SOLAR CELL ........ 3%', '> MEMORY ............ CORRUPT (MOSTLY)', '> PRIMARY DIRECTIVE: KEEP MINE CLAIM', '  CLEAR OF ALL OBSTRUCTIONS', '> SCANNING SURFACE ...', '> OBSTRUCTIONS DETECTED: 212', '> RESUMING WORK.'];
  c.font = "22px 'Courier New', monospace"; c.textAlign = 'left'; c.textBaseline = 'top';
  lines.forEach((s, i) => { const st = 1.8 + i * .65; if (lt < st) return; const n = Math.min(s.length, Math.floor((lt - st) * 40)); c.fillStyle = i === 5 ? '#ff8a5a' : '#ffb347'; c.fillText(s.slice(0, n), 60, 60 + i * 32); });
}
function drawIntro(c, it, t) {
  let acc = 0, idx = 0; while (idx < INTRO.length - 1 && it > acc + INTRO[idx].d) { acc += INTRO[idx].d; idx++; }
  const lt = it - acc;
  c.save();
  if (idx === 0) { drawSky(c, 0, t); plainGround(c); wagon(c, lerp(1460, 780, clamp(lt / 4.2, 0, 1)), 420 + Math.abs(Math.sin(lt * 7)) * 2, lt < 4.2 ? lt : 0); }
  else if (idx === 1) {
    drawSky(c, 0, t); plainGround(c);
    wagon(c, 780, 420, 0);
    const tents = [[960, 470], [1060, 500], [880, 560], [1010, 590]];
    tents.forEach((p, i) => { const k = clamp((lt - i * .3) * 3, 0, 1); if (k <= 0 || lt > 3.2) return; c.save(); c.translate(p[0], p[1]); c.scale(k, k); poly(c, [[-26, 0], [0, -36], [26, 0]], '#f4efe2'); line(c, 0, -36, 0, 0, 2); c.restore(); });
    if (lt > 2.4) BUILDINGS.forEach((b, i) => { const k = clamp((lt - 2.4 - i * .25) * 2.2, 0, 1); if (k <= 0) return; c.save(); c.beginPath(); c.rect(b.x - 70, b.y - b.h * k - 10, 140, b.h * k + 12); c.clip(); falseFront(c, b); c.restore(); });
    if (lt > 3.6) { const k = clamp((lt - 3.6) * 1.5, 0, 1); c.save(); c.beginPath(); c.rect(HALL.x - 100, HALL.y + 60 - 260 * k, 200, 260 * k); c.clip(); drawHall(c, 1, 1, t, 0); c.restore(); }
    const pop = Math.floor(lerp(4, 212, clamp((lt - 1) / 4.5, 0, 1)));
    rr(c, 760, 520, 150, 58, 6); ink(c, '#d9a95e'); txt(c, 'DUSTWATER', 835, 538, 20, INK, "'Rye', serif"); txt(c, 'POP. ' + pop, 835, 562, 18, INK, "'Rye', serif");
    line(c, 790, 578, 790, 600, 5); line(c, 880, 578, 880, 600, 5);
  } else if (idx === 2) {
    drawSky(c, 0, t); c.drawImage(BG, 0, HORIZON, W, H - HORIZON, 0, HORIZON, W, H - HORIZON); drawHall(c, 1, 1, t, 0);
    train(c, lerp(1400, -260, lt / 6.5), t);
    for (let i = 0; i < 4; i++) { const k = ((lt * .25 + i * .25) % 1); const L = LANES[i % 3]; const p = L.at(L.len * (1 - k) * .55); cowboy(c, p.x, p.y + 6, .8, '#888', ['#4f7cac', '#b5452f', '#6b8e4e', '#d9a95e'][i], t + i, 'walk');
      line(c, p.x + 6, p.y - 30, p.x + 18, p.y - 44, 3); line(c, p.x + 12, p.y - 48, p.x + 24, p.y - 40, 3); }
    for (let i = 0; i < 2; i++) { const k = ((lt * .2 + i * .5) % 1); const p = LANES[1 + i].at(LANES[1 + i].len * k * .45); rr(c, p.x - 18, p.y - 22, 36, 18, 3); ink(c, '#8b3a2a'); circ(c, p.x - 4, p.y - 26, 7, '#c0c0c0', 2); circ(c, p.x + 6, p.y - 27, 6, '#c0c0c0', 2); }
    if (lt > 3.5) { const k = (lt - 3.5); c.globalAlpha = clamp(1 - k / 2, 0, 1); txt(c, 'clink!', 190, 240 - k * 20, 26, '#fff6e0', "'Rye', serif", 'center', 5); txt(c, 'clank!', 210, 380 - k * 20, 24, '#fff6e0', "'Rye', serif", 'center', 5); c.globalAlpha = 1; }
  } else if (idx === 3) { const sh = lt > 2.25 && lt < 3.2 ? (Math.random() - .5) * 24 : 0; underground(c, lt, sh); }
  else if (idx === 4) wakeScene(c, lt, t);
  else {
    drawSky(c, 1, t); c.drawImage(BG, 0, HORIZON, W, H - HORIZON, 0, HORIZON, W, H - HORIZON); drawHall(c, 1, 1, t, 1);
    c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = mix('#ffffff', '#4b4f9a', .85); c.fillRect(0, HORIZON - 4, W, H); c.restore();
    drawWindows(c, 1);
    c.save(); c.globalCompositeOperation = 'lighter';
    MINE_MOUTHS.forEach((y, i) => { if (lt > .5 + i * .6) { [146, 158].forEach(x => { const g = c.createRadialGradient(x, y + 2, 0, x, y + 2, 16); g.addColorStop(0, 'rgba(255,70,30,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - 16, y - 14, 32, 32); }); } });
    c.restore();
    if (lt > 2.5) { const k = clamp((lt - 2.5) * 1.2, 0, 1); c.globalAlpha = k; txt(c, 'DUSTWATER', W / 2, 250, 96, '#ffcf5a', "'Rye', serif", 'center', 10); txt(c, 'ROBOTS  vs.  HUMANS', W / 2, 330, 38, '#fff6e0', "'Rye', serif", 'center', 7); c.globalAlpha = 1; }
  }
  c.restore();
  return { idx, done: it >= INTRO.reduce((a, s) => a + s.d, 0) };
}
function drawMenuBg(c, t) {
  drawSky(c, 1, t); c.drawImage(BG, 0, HORIZON, W, H - HORIZON, 0, HORIZON, W, H - HORIZON); drawHall(c, 1, 1, t, 1);
  drawRobot(c, 'scrapper', 260 + Math.sin(t * .5) * 10, 640, t * .4, 1.4, 0); drawRobot(c, 'roller', 360, 660, t, 1.2, 0); drawRobot(c, 'driller', 150, 660, t * .3, 1.3, 0);
  cowboy(c, 960, 520, 1.3, '#5a3a1a', '#b5452f', 0); line(c, 966, 480, 996, 470, 4);
  c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = mix('#ffffff', '#4b4f9a', .8); c.fillRect(0, HORIZON - 4, W, H); c.restore();
  drawWindows(c, 1);
  c.save(); c.globalCompositeOperation = 'lighter';
  [[264, 602], [361, 644], [140, 610], [152, 610]].concat(MINE_MOUTHS.flatMap(y => [[146, y + 2], [158, y + 2]])).forEach(([x, y], i) => { if (Math.sin(t * 1.3 + i) < -.6) return; const g = c.createRadialGradient(x, y, 0, x, y, 18); g.addColorStop(0, 'rgba(255,70,30,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - 18, y - 18, 36, 36); });
  c.restore();
  txt(c, 'DUSTWATER', W / 2, 140, 104, '#ffcf5a', "'Rye', serif", 'center', 11);
  txt(c, 'ROBOTS  vs.  HUMANS', W / 2, 222, 40, '#fff6e0', "'Rye', serif", 'center', 7);
}
