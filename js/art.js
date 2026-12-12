'use strict';
// ---------- Cartoon art helpers: everything is drawn procedurally ----------
const W = 1280, H = 720, HORIZON = 172, INK = '#2b1a10';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hex(c) { if (c[0] === 'r') return c.match(/[\d.]+/g).slice(0, 3).map(Number); c = c.replace('#', ''); return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]; }
function mix(a, b, t) { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',') + ')'; }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function ink(ctx, fill, lw) { if (fill) { ctx.fillStyle = fill; ctx.fill(); } ctx.lineWidth = lw || 3; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
function circ(ctx, x, y, r, fill, lw) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ink(ctx, fill, lw); }
function poly(ctx, pts, fill, lw) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ink(ctx, fill, lw); }
function line(ctx, x1, y1, x2, y2, lw, col) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineWidth = lw || 3; ctx.strokeStyle = col || INK; ctx.lineCap = 'round'; ctx.stroke(); }
function shadow(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(60,30,10,.25)'; ctx.fill(); }
function txt(ctx, s, x, y, size, col, font, align, outline) {
  ctx.font = (size | 0) + 'px ' + (font || "'Patrick Hand', cursive"); ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  if (outline) { ctx.lineWidth = outline; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = col || INK; ctx.fillText(s, x, y);
}

// ---------- Sky & horizon ----------
// tod: 0 = midday, 1 = deep night
function drawSky(ctx, tod, t, h) {
  h = h || HORIZON + 6;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  const dusk = Math.sin(clamp(tod, 0, 1) * Math.PI); // peaks at dusk
  g.addColorStop(0, mix(mix('#7cc6f0', '#0e1336', tod), '#c25a5a', dusk * 0.35));
  g.addColorStop(1, mix(mix('#ffe3a6', '#3a2758', tod), '#ff9a4a', dusk * 0.55));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
  // stars
  if (tod > 0.4) {
    const r = rng(7); ctx.fillStyle = '#fff6d8';
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * h * 0.85, tw = 0.5 + 0.5 * Math.sin(t * 2 + i); ctx.globalAlpha = (tod - 0.4) / 0.6 * (0.4 + 0.6 * tw); ctx.fillRect(x, y, 2, 2); }
    ctx.globalAlpha = 1;
  }
  // sun / moon
  const sx = lerp(980, 260, tod), sy = 70 + Math.pow(tod - 0.5, 2) * 160 + tod * 40;
  if (tod < 0.75) { ctx.globalAlpha = 1 - tod / 0.75; circ(ctx, sx, sy, 34, '#ffe06b', 3); ctx.globalAlpha = 1; }
  if (tod > 0.45) { ctx.globalAlpha = (tod - 0.45) / 0.55; circ(ctx, 1040, 64, 26, '#fff4cf', 3); circ(ctx, 1031, 58, 5, '#e8dcae', 2); circ(ctx, 1048, 72, 4, '#e8dcae', 2); ctx.globalAlpha = 1; }
  // mesas
  const far = mix('#d8996a', '#2c2244', tod), near = mix('#b86f44', '#22192f', tod);
  poly(ctx, [[0, h], [0, 128], [60, 122], [90, 132], [210, 132], [230, 110], [330, 108], [350, 132], [520, 136], [700, 134], [720, 116], [860, 112], [880, 136], [1280, 132], [1280, h]], far, 2.5);
  poly(ctx, [[0, h], [0, 150], [140, 148], [160, 140], [250, 140], [270, 152], [600, 154], [620, 144], [700, 142], [716, 156], [1280, 152], [1280, h]], near, 2.5);
  // railroad on the horizon
  ctx.fillStyle = mix('#7a5a3a', '#1c1424', tod); ctx.fillRect(0, h - 10, W, 4);
  for (let x = 0; x < W; x += 14) { ctx.fillRect(x, h - 12, 3, 8); }
}

// ---------- Static ground layer (cached) ----------
let BG = null;
function buildBackground(lanes) {
  BG = document.createElement('canvas'); BG.width = W; BG.height = H;
  const c = BG.getContext('2d'), r = rng(42);
  const g = c.createLinearGradient(0, HORIZON, 0, H); g.addColorStop(0, '#e2b06a'); g.addColorStop(1, '#eec486');
  c.fillStyle = g; c.fillRect(0, HORIZON, W, H - HORIZON);
  for (let i = 0; i < 55; i++) { c.beginPath(); c.ellipse(r() * W, HORIZON + 20 + r() * 500, 30 + r() * 70, 8 + r() * 14, 0, 0, 7); c.fillStyle = r() < .5 ? 'rgba(200,140,70,.22)' : 'rgba(255,230,170,.35)'; c.fill(); }
  // cracks
  c.strokeStyle = 'rgba(120,70,30,.35)'; c.lineWidth = 2;
  for (let i = 0; i < 28; i++) { let x = r() * W, y = HORIZON + 30 + r() * 480; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - .5) * 40; y += (r() - .3) * 14; c.lineTo(x, y); } c.stroke(); }
  // lanes (dirt roads)
  lanes.forEach(L => {
    c.beginPath(); L.samples.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = INK; c.lineWidth = 46; c.stroke();
    c.strokeStyle = '#c9995a'; c.lineWidth = 40; c.stroke();
    c.strokeStyle = 'rgba(140,90,45,.35)'; c.lineWidth = 3; c.setLineDash([14, 10]);
    c.beginPath(); L.samples.forEach((p, i) => i ? c.lineTo(p.x, p.y - 9) : c.moveTo(p.x, p.y - 9)); c.stroke();
    c.beginPath(); L.samples.forEach((p, i) => i ? c.lineTo(p.x, p.y + 9) : c.moveTo(p.x, p.y + 9)); c.stroke();
    c.setLineDash([]);
  });
  // scenery: cacti, rocks, skulls
  const avoid = (x, y) => lanes.some(L => L.samples.some(p => Math.abs(p.x - x) < 30 && Math.abs(p.y - y) < 42)) || x < 210 || x > 990 || y > 590;
  for (let i = 0; i < 46; i++) {
    const x = 210 + r() * 780, y = HORIZON + 18 + r() * 410; if (avoid(x, y)) continue;
    const k = r();
    if (k < .35) cactus(c, x, y, 0.6 + r() * 0.5); else if (k < .8) rock(c, x, y, 6 + r() * 12); else skull(c, x, y);
  }
  mineHill(c);
  town(c);
}
function cactus(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  shadow(c, 0, 2, 16, 5);
  rr(c, -7, -46, 14, 48, 7); ink(c, '#5c9a3e');
  rr(c, -22, -32, 10, 18, 5); ink(c, '#5c9a3e'); rr(c, -22, -20, 18, 8, 4); ink(c, '#5c9a3e');
  rr(c, 12, -38, 10, 20, 5); ink(c, '#5c9a3e'); rr(c, 4, -24, 18, 8, 4); ink(c, '#5c9a3e');
  c.strokeStyle = 'rgba(30,60,20,.5)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -40); c.lineTo(0, -4); c.stroke();
  c.restore();
}
function rock(c, x, y, s) { shadow(c, x, y + 2, s * 1.2, s * .35); poly(c, [[x - s, y], [x - s * .7, y - s * .8], [x + s * .2, y - s], [x + s, y - s * .4], [x + s * 1.1, y]], '#a88a6a', 2.5); }
function skull(c, x, y) { shadow(c, x, y + 3, 14, 4); circ(c, x, y - 6, 8, '#f3ead6', 2); rr(c, x - 5, y - 2, 10, 6, 2); ink(c, '#f3ead6', 2); circ(c, x - 3, y - 7, 2, INK, 1); circ(c, x + 3, y - 7, 2, INK, 1); line(c, x - 14, y - 10, x - 9, y - 6, 4, '#f3ead6'); line(c, x + 14, y - 10, x + 9, y - 6, 4, '#f3ead6'); }

// ---------- The mine (robot home) ----------
const MINE_MOUTHS = [270, 395, 520];
function mineHill(c) {
  poly(c, [[0, HORIZON - 6], [70, HORIZON - 40], [150, HORIZON - 20], [205, 230], [225, 330], [215, 460], [230, 600], [0, 600]], '#9c5e36', 3.5);
  poly(c, [[0, 300], [80, 280], [170, 300], [200, 360], [180, 420], [80, 440], [0, 430]], '#8a5230', 0.01);
  c.strokeStyle = 'rgba(60,30,10,.35)'; c.lineWidth = 3;
  for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0, 230 + i * 62); c.quadraticCurveTo(100, 210 + i * 62, 205, 240 + i * 62); c.stroke(); }
  MINE_MOUTHS.forEach(y => {
    c.beginPath(); c.moveTo(118, y + 26); c.lineTo(118, y - 6); c.arc(150, y - 6, 32, Math.PI, 0); c.lineTo(182, y + 26); c.closePath(); ink(c, '#1d120c', 3);
    line(c, 112, y + 28, 112, y - 14, 8, '#7a4a22'); line(c, 188, y + 28, 188, y - 14, 8, '#7a4a22'); line(c, 104, y - 26, 196, y - 26, 9, '#7a4a22');
    line(c, 112, y + 28, 112, y - 14, 2); line(c, 188, y + 28, 188, y - 14, 2);
    for (let k = 0; k < 4; k++) line(c, 128 + k * 14, y + 24, 128 + k * 14, y + 30, 3, '#5a3a1a');
  });
  // sign
  rr(c, 8, 556, 150, 30, 5); ink(c, '#d9a95e'); txt(c, 'MINE - KEEP OUT', 83, 571, 14, INK, "'Rye', serif");
  line(c, 30, 586, 30, 600, 4); line(c, 136, 586, 136, 600, 4);
}
// solar panels + battery shed are dynamic (count/charge change)
function drawSolar(c, n, charge, cap, tod, t) {
  for (let i = 0; i < Math.min(n, 12); i++) {
    const col = i % 4, row = (i / 4) | 0, x = 12 + col * 44, y = 180 + row * 30;
    line(c, x + 18, y + 22, x + 18, y + 30, 3);
    poly(c, [[x, y + 22], [x + 6, y], [x + 40, y], [x + 36, y + 22]], mix('#3d6fb5', '#1d2c55', tod * .6), 2.5);
    c.strokeStyle = 'rgba(200,230,255,.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 4, y + 11); c.lineTo(x + 38, y + 11); c.moveTo(x + 22, y); c.lineTo(x + 19, y + 22); c.stroke();
    if (tod < .5) { c.fillStyle = 'rgba(255,255,255,' + (0.35 * (0.5 + 0.5 * Math.sin(t * 2 + i))) + ')'; c.fillRect(x + 8, y + 3, 6, 4); }
  }
  // battery shed
  const bx = 28, by = 318; rr(c, bx - 4, by, 54, 58, 6); ink(c, '#7d8c8f');
  rr(c, bx + 6, by + 10, 34, 40, 4); ink(c, '#2b2b2b', 2);
  const f = cap ? clamp(charge / cap, 0, 1) : 0;
  c.fillStyle = f > .25 ? '#ffd23f' : '#ff7a3f'; c.fillRect(bx + 9, by + 47 - 34 * f, 28, 34 * f);
  txt(c, '⚡', bx + 23, by - 8, 20, '#ffd23f', null, 'center', 3);
}

// ---------- Town buildings (static) ----------
const HALL = { x: 1168, y: 395, r: 60 };
const BUILDINGS = [
  { key: 'saloon', lane: 0, x: 1040, y: 262, w: 86, h: 74, col: '#c97b4a', sign: 'SALOON' }, { key: 'bank', lane: 0, x: 1148, y: 250, w: 80, h: 64, col: '#8fa3b5', sign: 'BANK' }, { key: 'store', lane: 0, x: 1246, y: 262, w: 66, h: 70, col: '#d9b25e', sign: 'STORE' },
  { key: 'hotel', lane: 2, x: 1040, y: 590, w: 84, h: 70, col: '#b5795a', sign: 'HOTEL' }, { key: 'sheriff', lane: 2, x: 1148, y: 600, w: 78, h: 62, col: '#9c8c6a', sign: 'SHERIFF' }, { key: 'smithy', lane: 2, x: 1246, y: 588, w: 66, h: 66, col: '#a35d4a', sign: 'SMITHY' }
];
function falseFront(c, b) {
  const x = b.x - b.w / 2, y = b.y - b.h;
  shadow(c, b.x, b.y + 2, b.w * .6, 7);
  rr(c, x, y + 14, b.w, b.h - 14, 3); ink(c, b.col);
  poly(c, [[x - 4, y + 18], [x - 4, y + 2], [x + 10, y + 2], [x + 14, y - 6], [x + b.w - 14, y - 6], [x + b.w - 10, y + 2], [x + b.w + 4, y + 2], [x + b.w + 4, y + 18]], mix(b.col, '#ffffff', .15));
  txt(c, b.sign, b.x, y + 8, 13, INK, "'Rye', serif");
  rr(c, b.x - 9, b.y - 24, 18, 24, 2); ink(c, '#6b4224', 2);
  b.windows = [[x + 8, y + 24], [x + b.w - 24, y + 24]];
  b.windows.forEach(w => { rr(c, w[0], w[1], 16, 14, 2); ink(c, '#3b4a5a', 2); });
  // porch posts
  line(c, x + 2, b.y, x + 2, y + 34, 3); line(c, x + b.w - 2, b.y, x + b.w - 2, y + 34, 3);
}
function town(c) {
  // water tower behind
  const wx = 1250, wy = 200;
  line(c, wx - 18, wy + 40, wx - 12, wy, 4); line(c, wx + 18, wy + 40, wx + 12, wy, 4);
  rr(c, wx - 22, wy - 30, 44, 34, 6); ink(c, '#9b6a3f');
  poly(c, [[wx - 26, wy - 30], [wx, wy - 48], [wx + 26, wy - 30]], '#7a4e2a');
  txt(c, 'DUSTWATER', wx, wy - 14, 9, '#f6e7c6', "'Rye', serif");
  // the six buildings are drawn live by drawBuilding (they can be wrecked)
}
// A town building, standing or wrecked. st = the town's record for it ({ hp, max, down, repairing, hit }).
function drawBuilding(c, b, st, t, mirror) {
  if (!st || !st.down) {
    if (mirror) { // a sun mirror on a frame behind the false front, glinting
      const mx = b.x + b.w / 2 - 20, my = b.y - b.h - 16;
      line(c, mx - 6, my + 16, mx - 2, my + 2, 3); line(c, mx + 10, my + 16, mx + 12, my + 2, 3);
      c.save(); c.translate(mx + 4, my); c.rotate(-.35); rr(c, -16, -9, 32, 16, 2); ink(c, '#8fd3e6', 2.5);
      c.globalAlpha = .5 + .5 * Math.sin(t * 2 + b.x); line(c, -10, 4, -2, -6, 2, '#ffffff'); c.globalAlpha = 1; c.restore();
    }
    falseFront(c, b);
    if (st && st.hp < st.max) { // cracks and scorch as it takes damage
      const r = rng(b.x), f = 1 - st.hp / st.max, x0 = b.x - b.w / 2, y0 = b.y - b.h;
      for (let i = 0; i < Math.ceil(f * 6); i++) { const cx = x0 + 6 + r() * (b.w - 12), cy = y0 + 18 + r() * (b.h - 26); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 6, cy + 7); c.lineTo(cx + 2, cy + 13); c.stroke(); }
      c.globalAlpha = f * .45; rr(c, x0, y0 + 14, b.w, b.h - 14, 3); c.fillStyle = '#2b1a10'; c.fill(); c.globalAlpha = 1;
    }
    if (st && st.hit > 0) { c.globalAlpha = st.hit * 3; rr(c, b.x - b.w / 2, b.y - b.h + 14, b.w, b.h - 14, 3); c.fillStyle = '#fff'; c.fill(); c.globalAlpha = 1; }
    return;
  }
  // a husk, nearly as big as the building was: the left wall still stands to the false front, the right side has
  // fallen in, the windows are burnt out, rubble spills over the porch, the sign hangs by one nail, and it smokes
  const x = b.x - b.w / 2, top = b.y - b.h - 4, r = rng(b.x + 7), dark = mix(b.col, '#2b1a10', .5), char = '#2b1a10';
  shadow(c, b.x, b.y + 4, b.w * .75, 9);
  const prof = [[x - 4, b.y], [x - 4, top + 6], [x + 10, top + 6], [x + 14, top - 2], [x + b.w * .32, top + 2]];
  for (let i = 1; i <= 5; i++) { const f = i / 5; prof.push([x + b.w * (.32 + .68 * f) + (i < 5 ? r() * 6 - 3 : 4), top + 10 + f * b.h * .45 + (i % 2 ? -10 : 8) * r()]); }
  prof.push([x + b.w + 4, b.y]);
  poly(c, prof, dark, 3);
  // burnt-out windows and doorway
  [[x + 8, top + 30], [x + b.w - 24, top + 30 + b.h * .3]].forEach(([wx, wy], k) => { if (wy < b.y - 18) { rr(c, wx, wy, 16, 14, 2); c.fillStyle = char; c.fill(); line(c, wx + 2, wy + 12, wx + 14, wy + 2, 2, '#6b4224'); } });
  rr(c, b.x - 9, b.y - 24, 18, 24, 2); c.fillStyle = char; c.fill();
  // fallen beams across the front
  line(c, x + 4, top + 22, x + b.w * .8, b.y - 8, 6, '#3a2616'); line(c, x + b.w * .25, b.y - 6, x + b.w + 2, top + b.h * .45, 6, '#4a301c'); line(c, x + b.w * .55, top + 18, x + b.w * .62, b.y - 2, 4, '#3a2616');
  // rubble spilling past the porch
  for (let i = 0; i < 7; i++) rock(c, x - 6 + r() * (b.w + 12), b.y + 4 - r() * 6, 5 + r() * 7);
  // the sign, hanging by one nail off the false front
  c.save(); c.translate(x + 2, top + 2); c.rotate(.5); rr(c, 0, -2, b.w * .7, 18, 2); ink(c, mix(b.col, '#ffffff', .1), 2.5); txt(c, b.sign, b.w * .35, 7, 12, INK, "'Rye', serif"); c.restore();
  circ(c, x + 3, top + 1, 2.5, '#888', 1.5);
  if (st.repairing) { // scaffolding to full height: the town is rebuilding it
    const sc = '#c9a46a';
    line(c, x - 8, b.y + 2, x - 8, top - 14, 3, sc); line(c, x + b.w / 2, b.y + 2, x + b.w / 2, top - 14, 3, sc); line(c, x + b.w + 8, b.y + 2, x + b.w + 8, top - 14, 3, sc);
    [top - 6, top + b.h * .4, b.y - 18].forEach(yy => line(c, x - 12, yy, x + b.w + 12, yy, 3, sc));
    line(c, x - 8, b.y - 18, x + b.w / 2, top + b.h * .4, 2, sc); line(c, x + b.w / 2, b.y - 18, x + b.w + 8, top + b.h * .4, 2, sc);
  }
  for (let i = 0; i < 8; i++) { const ph = (t * .22 + i / 8) % 1, sx = b.x + b.w * .15 + Math.sin(t * .7 + i * 2.3) * 10 + ph * 24, sy = top + b.h * .3 - ph * 95;
    c.globalAlpha = (1 - ph) * .6; circ(c, sx, sy, 7 + ph * 16, i % 2 ? '#6b5d55' : '#857468', 1.5); }
  c.globalAlpha = 1;
}
function drawWindows(c, tod, bl) {
  if (tod < 0.35) return;
  const lit = BUILDINGS.filter(b => !(bl && bl[b.key] && bl[b.key].down));
  c.globalCompositeOperation = 'lighter';
  lit.forEach(b => (b.windows || []).forEach(w => {
    const gr = c.createRadialGradient(w[0] + 8, w[1] + 7, 2, w[0] + 8, w[1] + 7, 30);
    gr.addColorStop(0, 'rgba(255,200,90,' + (0.7 * tod) + ')'); gr.addColorStop(1, 'rgba(255,160,40,0)');
    c.fillStyle = gr; c.fillRect(w[0] - 22, w[1] - 22, 60, 60);
  }));
  c.globalCompositeOperation = 'source-over';
  lit.forEach(b => (b.windows || []).forEach(w => { c.fillStyle = 'rgba(255,214,110,' + tod + ')'; c.fillRect(w[0] + 2, w[1] + 2, 12, 10); }));
}

// ---------- Town Hall (core, dynamic) ----------
function drawHall(c, hp, max, t, tod) {
  const x = HALL.x, y = HALL.y + 52, dmg = 1 - hp / max;
  if (hp <= 0) { // rubble, with a drill sticking out of it
    shadow(c, x, y + 3, 90, 12);
    poly(c, [[x - 86, y], [x - 60, y - 40], [x - 20, y - 58], [x + 30, y - 50], [x + 70, y - 30], [x + 88, y]], '#cdb48c');
    for (let i = 0; i < 9; i++) { rr(c, x - 70 + (i * 37) % 130, y - 30 - (i * 13) % 26, 22, 12, 2); ink(c, i % 3 ? '#e2c9a0' : '#a8432f', 2); }
    c.save(); c.translate(x + 10, y - 60); c.rotate(-1.1); poly(c, [[0, -10], [34, 0], [0, 10]], '#c9c9c9', 2.5); c.restore();
    rr(c, x - 40, y - 84, 64, 16, 3); ink(c, '#e8c98f', 2); txt(c, 'CLAIM CLEAR', x - 8, y - 76, 11, INK, "'Rye', serif");
    line(c, x - 8, y - 68, x - 8, y - 50, 3);
    return;
  }
  shadow(c, x, y + 3, 82, 12);
  rr(c, x - 70, y - 92, 140, 92, 4); ink(c, '#e2c9a0');
  poly(c, [[x - 78, y - 92], [x, y - 128], [x + 78, y - 92]], '#a8432f');
  rr(c, x - 16, y - 168, 32, 46, 3); ink(c, '#e2c9a0'); poly(c, [[x - 20, y - 168], [x, y - 190], [x + 20, y - 168]], '#a8432f');
  circ(c, x, y - 148, 10, '#fff8e8', 2.5); line(c, x, y - 148, x + Math.cos(t * .5) * 6, y - 148 + Math.sin(t * .5) * 6, 2); line(c, x, y - 148, x, y - 155, 2);
  line(c, x, y - 190, x, y - 214, 3); poly(c, [[x, y - 214], [x + 22, y - 208 + Math.sin(t * 4) * 2], [x, y - 200]], '#c93a3a', 2);
  rr(c, x - 52, y - 86, 104, 18, 3); ink(c, '#6b4224', 2); txt(c, 'TOWN HALL', x, y - 77, 13, '#f6e7c6', "'Rye', serif");
  [[x - 52, y - 58], [x + 30, y - 58]].forEach(w => { rr(c, w[0], w[1], 22, 20, 2); ink(c, tod > .35 ? '#ffd46e' : '#3b4a5a', 2); });
  rr(c, x - 13, y - 40, 26, 40, 3); ink(c, '#6b4224', 2);
  for (let i = 0; i < 5; i++) line(c, x - 60 + i * 30, y, x - 60 + i * 30, y - 6, 3);
  // damage: cracks, scorch, smoke
  if (dmg > .15) { c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 40, y - 92); c.lineTo(x - 30, y - 70); c.lineTo(x - 38, y - 52); c.stroke(); }
  if (dmg > .4) { c.beginPath(); c.moveTo(x + 50, y - 92); c.lineTo(x + 40, y - 66); c.lineTo(x + 52, y - 40); c.stroke(); circ(c, x - 50, y - 20, 12, 'rgba(40,25,15,.45)', 0.01); }
  if (dmg > .65) { poly(c, [[x + 20, y - 128], [x + 40, y - 108], [x + 10, y - 104]], '#3b2a1f', 2); }
  if (dmg > .3) for (let i = 0; i < 3; i++) { const k = (t * .6 + i / 3) % 1; c.globalAlpha = (1 - k) * .6; circ(c, x + 34 + Math.sin(k * 6 + i) * 8, y - 120 - k * 70, 8 + k * 16, '#5a5550', 0.01); c.globalAlpha = 1; }
}

// ---------- People ----------
function cowboy(c, x, y, s, hatCol, shirt, t, pose) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const bob = Math.sin((t || 0) * 8) * (pose === 'walk' ? 2 : 0);
  if (pose === 'walk') { line(c, -4, -10, -4 + Math.sin(t * 8) * 5, 0, 4); line(c, 4, -10, 4 - Math.sin(t * 8) * 5, 0, 4); }
  rr(c, -8, -30 + bob, 16, 20, 5); ink(c, shirt || '#4f7cac', 2.5);
  circ(c, 0, -38 + bob, 8, '#f2c79b', 2.5);
  c.beginPath(); c.ellipse(0, -43 + bob, 14, 3.5, 0, 0, 7); ink(c, hatCol || '#6b4224', 2.5);
  rr(c, -7, -54 + bob, 14, 11, 4); ink(c, hatCol || '#6b4224', 2.5);
  c.restore();
}

// ---------- Towers ----------
function drawTower(c, tw, t, flash) {
  const x = tw.x, y = tw.y, type = tw.type;
  c.save(); if (tw.hit > 0) { c.translate((Math.random() - .5) * 4, 0); }
  shadow(c, x, y + 2, 26, 7);
  if (type === 'rifle') {
    line(c, x - 16, y, x - 12, y - 36, 5, '#7a4a22'); line(c, x + 16, y, x + 12, y - 36, 5, '#7a4a22'); line(c, x - 15, y - 14, x + 15, y - 24, 4, '#7a4a22');
    rr(c, x - 22, y - 44, 44, 10, 2); ink(c, '#a8703c');
    cowboy(c, x, y - 40, .7, '#5a3a1a', '#b5452f', t);
    line(c, x + 4, y - 66, x + 30, y - 72, 4, '#3b2a1f');
    poly(c, [[x - 26, y - 70], [x, y - 84], [x + 26, y - 70]], '#8b5a2b');
  } else if (type === 'dynamite') {
    rr(c, x - 22, y - 34, 44, 34, 2); ink(c, '#b07a48'); poly(c, [[x - 27, y - 32], [x - 10, y - 48], [x + 27, y - 40]], '#7a4e2a');
    rr(c, x - 14, y - 26, 28, 12, 2); ink(c, '#d63a2f', 2); txt(c, 'TNT', x, y - 20, 11, '#fff');
    cowboy(c, x + 20, y + 2, .55, '#333', '#d9a95e', t);
    for (let i = 0; i < 3; i++) { rr(c, x - 30 + i * 7, y - 12, 6, 12, 2); ink(c, '#d63a2f', 1.5); }
  } else if (type === 'gatling') {
    c.beginPath(); c.ellipse(x, y - 8, 28, 14, 0, 0, 7); ink(c, '#cdb27a');
    for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(x - 22 + i * 9, y - 12, 7, 6, 0, 0, 7); ink(c, '#bfa06a', 2); }
    cowboy(c, x - 6, y - 10, .6, '#2b2b2b', '#6b8e4e', t);
    line(c, x - 2, y - 26, x + 4, y - 14, 3); rr(c, x, y - 34, 30, 10, 3); ink(c, '#4a4a4a', 2.5);
    for (let i = 0; i < 3; i++) line(c, x + 28, y - 32 + i * 3, x + 38, y - 32 + i * 3, 2);
  } else if (type === 'cannon') {
    circ(c, x - 10, y - 10, 11, '#7a4a22'); circ(c, x - 10, y - 10, 3, INK, 1);
    c.save(); c.translate(x - 4, y - 18); c.rotate(-0.35); rr(c, -10, -9, 44, 18, 8); ink(c, '#3a3a3a'); circ(c, 34, 0, 9, '#2a2a2a', 2.5); c.restore();
    circ(c, x + 18, y - 4, 5, '#2a2a2a', 2); circ(c, x + 26, y - 4, 5, '#2a2a2a', 2); circ(c, x + 22, y - 11, 5, '#2a2a2a', 2);
    cowboy(c, x - 26, y + 2, .55, '#6b4224', '#4f7cac', t);
  } else if (type === 'tesla') {
    rr(c, x - 14, y - 16, 28, 16, 3); ink(c, '#6b6b6b'); rr(c, x - 6, y - 66, 12, 52, 3); ink(c, '#b87333');
    for (let i = 0; i < 6; i++) line(c, x - 9, y - 22 - i * 8, x + 9, y - 22 - i * 8, 2.5, '#7a4a1a');
    circ(c, x, y - 74, 11, '#cfd8e3');
    c.strokeStyle = '#9fe0ff'; c.lineWidth = 2; c.beginPath();
    for (let k = 0; k < 2; k++) { let px = x, py = y - 74; c.moveTo(px, py); for (let j = 0; j < 4; j++) { px += (Math.sin(t * 30 + j + k * 9) * 10); py += 6 - j * 3 + Math.cos(t * 40 + j) * 5; c.lineTo(px, py); } }
    c.stroke();
  }
  if (flash > 0 && tw.muzzle) { c.globalAlpha = flash; circ(c, tw.muzzle[0], tw.muzzle[1], 8, '#fff0a0', 0.01); c.globalAlpha = 1; }
  c.restore();
  if (tw.hp < tw.max) { rr(c, x - 22, y + 6, 44, 6, 3); c.fillStyle = '#3b2a1f'; c.fill(); c.fillStyle = '#e0603e'; c.fillRect(x - 21, y + 7, 42 * clamp(tw.hp / tw.max, 0, 1), 4); }
}
function drawBarricade(c, b) {
  const x = b.x, y = b.y;
  shadow(c, x, y + 20, 34, 6);
  for (let i = -1; i <= 1; i++) { c.save(); c.translate(x, y + i * 14); c.rotate(.5); rr(c, -26, -5, 52, 10, 4); ink(c, '#9b6a3f', 2.5); c.restore(); c.save(); c.translate(x, y + i * 14); c.rotate(-.5); rr(c, -26, -5, 52, 10, 4); ink(c, '#8b5a2b', 2.5); c.restore(); }
  circ(c, x + 4, y, 13, null, 3); line(c, x + 4, y - 13, x + 4, y + 13, 2); line(c, x - 9, y, x + 17, y, 2);
  if (b.hp < b.max) { c.fillStyle = '#3b2a1f'; c.fillRect(x - 22, y + 28, 44, 6); c.fillStyle = '#e0603e'; c.fillRect(x - 21, y + 29, 42 * clamp(b.hp / b.max, 0, 1), 4); }
}

// ---------- Robots ----------
function eye(c, x, y, r, col) { circ(c, x, y, r, '#1b1b1b', 2); circ(c, x + r * .25, y, r * .55, col || '#ff5a2a', 0.01); }
function drawRobot(c, type, x, y, t, s, hit, eyeCol) {
  // custom designs (or a module set from the designer) are drawn from their parts
  if (typeof type === 'object' || (typeof BLUEPRINTS !== 'undefined' && !BLUEPRINTS[type] && ROBOTS[type] && ROBOTS[type].mods)) return drawModular(c, typeof type === 'object' ? type : ROBOTS[type].mods, x, y, t, s, hit, eyeCol);
  s = s || 1; c.save(); c.translate(x, y); c.scale(s, s);
  const bob = Math.abs(Math.sin(t * 9)) * 3, ec = eyeCol || (hit > 0 ? '#ffffff' : '#ff5a2a');
  shadow(c, 0, 2, 18, 5);
  if (type === 'roller') {
    c.save(); c.translate(0, -13); c.rotate(t * 6);
    c.strokeStyle = '#8a5a2a'; c.lineWidth = 2;
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(Math.cos(i) * 3, Math.sin(i * 2) * 3, 11 - (i % 3), i, i + 4); c.stroke(); }
    c.restore(); circ(c, 0, -13, 12, null, 2.5); eye(c, 1, -13, 5, ec);
  } else if (type === 'scrapper') {
    line(c, -6, -8, -6 - Math.sin(t * 9) * 4, 0, 4); line(c, 6, -8, 6 + Math.sin(t * 9) * 4, 0, 4);
    rr(c, -13, -38 - bob, 26, 32, 9); ink(c, '#9aa1aa'); line(c, -12, -28 - bob, 12, -28 - bob, 2.5); line(c, -12, -16 - bob, 12, -16 - bob, 2.5);
    line(c, 10, -22 - bob, 22, -20 - bob, 4); line(c, 22, -20 - bob, 28, -26 - bob, 3); line(c, 22, -20 - bob, 29, -15 - bob, 3);
    eye(c, 4, -33 - bob, 6, ec); line(c, -4, -38 - bob, -8, -48 - bob, 2); circ(c, -8, -49 - bob, 2.5, '#ffd23f', 1.5);
  } else if (type === 'driller') {
    rr(c, -24, -12, 44, 12, 6); ink(c, '#3b3b3b'); for (let i = 0; i < 4; i++) circ(c, -17 + i * 11, -6, 4, '#777', 1.5);
    poly(c, [[-26, -36 - bob * .4], [22, -36 - bob * .4], [16, -12], [-20, -12]], '#b5462f');
    line(c, -22, -26, 18, -26, 2);
    eye(c, -8, -38 - bob * .4, 5, ec); eye(c, 4, -38 - bob * .4, 5, ec);
    c.save(); c.translate(22, -22); poly(c, [[0, -10], [26, 0], [0, 10]], '#c9c9c9', 2.5);
    c.strokeStyle = INK; c.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const k = ((t * 3 + i / 3) % 1) * 22; c.beginPath(); c.moveTo(k, -10 + k * .45); c.lineTo(k + 4, 10 - k * .45); c.stroke(); } c.restore();
  } else if (type === 'boomer') {
    line(c, -6, -8, -6 - Math.sin(t * 11) * 4, 0, 4); line(c, 6, -8, 6 + Math.sin(t * 11) * 4, 0, 4);
    rr(c, -15, -44 - bob, 30, 38, 12); ink(c, '#3d3d42');
    for (let i = 0; i < 4; i++) circ(c, -10 + i * 6.5, -12 - bob, 1.6, '#aaa', 0.01);
    rr(c, -10, -26 - bob, 20, 10, 2); ink(c, '#d63a2f', 2); txt(c, 'TNT', 0, -21 - bob, 9, '#fff');
    eye(c, -5, -36 - bob, 5, ec); eye(c, 6, -36 - bob, 5, ec);
    c.beginPath(); c.moveTo(0, -44 - bob); c.quadraticCurveTo(8, -54 - bob, 4, -60 - bob); ink(c, null, 2);
    circ(c, 4, -61 - bob, 3 + Math.random() * 2, '#ffd23f', 1.5);
  } else if (type === 'gatling') {
    line(c, -8, -2, -6 + Math.sin(t * 7) * 4, -40, 3.5); line(c, 8, -2, 6 - Math.sin(t * 7) * 4, -40, 3.5);
    rr(c, -16, -58 - bob, 30, 22, 5); ink(c, '#6b7b44'); eye(c, -6, -48 - bob, 5, ec);
    rr(c, 10, -54 - bob, 28, 10, 3); ink(c, '#4a4a4a', 2.5); for (let i = 0; i < 3; i++) line(c, 36, -53 - bob + i * 3, 46, -53 - bob + i * 3, 2);
  } else if (type === 'sparky') {
    circ(c, -10, -6, 6, '#444', 2.5); circ(c, 10, -6, 6, '#444', 2.5);
    rr(c, -16, -36 - bob, 32, 28, 6); ink(c, '#3b6fb0'); eye(c, 4, -26 - bob, 6, '#9fe0ff');
    rr(c, -4, -54 - bob, 8, 18, 2); ink(c, '#b87333', 2); circ(c, 0, -58 - bob, 6, '#cfd8e3', 2);
    c.strokeStyle = '#9fe0ff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -58 - bob); c.lineTo(Math.sin(t * 50) * 12, -66 - bob); c.moveTo(0, -58 - bob); c.lineTo(Math.cos(t * 43) * 12, -64 - bob); c.stroke();
  }
  c.restore();
}

// A robot drawn from its modules: legs, then the chassis on top, the tool on its right, the power cell on its back.
const CHASSIS_ART = { ball: { w: 26, h: 26, col: '#8a5a2a' }, barrel: { w: 26, h: 32, col: '#9aa1aa' }, boiler: { w: 30, h: 38, col: '#3d3d42' }, stilts: { w: 30, h: 22, col: '#6b7b44', lift: 30 }, cart: { w: 46, h: 24, col: '#b5462f' } };
function drawModular(c, m, x, y, t, s, hit, eyeCol) {
  s = s || 1; c.save(); c.translate(x, y); c.scale(s, s);
  const ec = eyeCol || (hit > 0 ? '#ffffff' : '#ff5a2a'), A = CHASSIS_ART[m.chassis] || CHASSIS_ART.barrel, rolling = m.legs === 'roll';
  const bob = rolling ? 0 : Math.abs(Math.sin(t * 9)) * 3, legH = { roll: 0, feet: 8, treads: 12, spider: 14 }[m.legs] + (A.lift || 0);
  shadow(c, 0, 2, Math.max(18, A.w * .6), 5);
  // legs
  if (m.legs === 'feet') { const top = -(A.lift || 0) - 6; line(c, -6, top - 2, -6 - Math.sin(t * 9) * 4, 0, 4); line(c, 6, top - 2, 6 + Math.sin(t * 9) * 4, 0, 4); }
  else if (m.legs === 'treads') { rr(c, -A.w / 2 - 4, -12, A.w + 8, 12, 6); ink(c, '#3b3b3b'); for (let i = 0; i < 4; i++) circ(c, -A.w / 2 + 3 + i * (A.w + 2) / 4, -6, 3.5, '#777', 1.5); if (A.lift) { line(c, -8, -12, -8, -legH, 3.5); line(c, 8, -12, 8, -legH, 3.5); } }
  else if (m.legs === 'spider') { for (let i = 0; i < 4; i++) { const sx = (i - 1.5) * 9, ph = Math.sin(t * 10 + i * 1.7) * 4, top = -legH + 4; line(c, sx * .5, top, sx * 1.6 + ph, top + 6 + (legH - 14) * .3, 3); line(c, sx * 1.6 + ph, top + 6 + (legH - 14) * .3, sx * 1.9 + ph * .5, 0, 3); } }
  if (A.lift && m.legs !== 'treads' && m.legs !== 'roll') { line(c, -8, -10, -6 + Math.sin(t * 7) * 3, -legH, 3.5); line(c, 8, -10, 6 - Math.sin(t * 7) * 3, -legH, 3.5); }
  // chassis
  const top = -legH - A.h - bob, mid = top + A.h / 2;
  c.save(); if (rolling) { c.translate(0, mid); c.rotate(t * 6); c.translate(0, -mid); }
  if (m.chassis === 'ball') { c.strokeStyle = A.col; c.lineWidth = 2; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(Math.cos(i) * 3, mid + Math.sin(i * 2) * 3, 12 - (i % 3), i, i + 4); c.stroke(); } circ(c, 0, mid, 13, null, 2.5); }
  else if (m.chassis === 'cart') { poly(c, [[-A.w / 2 - 2, top], [A.w / 2 - 2, top], [A.w / 2 - 8, top + A.h], [-A.w / 2 + 4, top + A.h]], A.col); line(c, -A.w / 2 + 2, top + 10, A.w / 2 - 6, top + 10, 2); }
  else { rr(c, -A.w / 2, top, A.w, A.h, m.chassis === 'boiler' ? 12 : m.chassis === 'barrel' ? 9 : 5); ink(c, A.col); if (m.chassis === 'barrel') { line(c, -A.w / 2 + 1, top + 10, A.w / 2 - 1, top + 10, 2.5); line(c, -A.w / 2 + 1, top + 22, A.w / 2 - 1, top + 22, 2.5); } }
  c.restore();
  // power cell on its back
  if (m.cell !== 'std') { const big = m.cell === 'big'; rr(c, -A.w / 2 - (big ? 12 : 8), mid - (big ? 10 : 6), big ? 10 : 7, big ? 20 : 12, 2); ink(c, '#ffd23f', 2); line(c, -A.w / 2 - (big ? 7 : 4.5), mid - (big ? 13 : 9), -A.w / 2 - (big ? 7 : 4.5), mid - (big ? 10 : 6), 2); }
  // tool
  const tx = A.w / 2 - 2, ty = mid;
  if (m.tool === 'spikes') { for (let i = -1; i <= 1; i++) poly(c, [[tx, ty + i * 7 - 3], [tx + 9, ty + i * 7], [tx, ty + i * 7 + 3]], '#c9c9c9', 2); }
  else if (m.tool === 'claw') { line(c, tx, ty, tx + 12, ty + 2, 4); line(c, tx + 12, ty + 2, tx + 18, ty - 4, 3); line(c, tx + 12, ty + 2, tx + 19, ty + 7, 3); }
  else if (m.tool === 'drill') { c.save(); c.translate(tx, ty); poly(c, [[0, -9], [24, 0], [0, 9]], '#c9c9c9', 2.5); c.strokeStyle = INK; c.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const k = ((t * 3 + i / 3) % 1) * 20; c.beginPath(); c.moveTo(k, -9 + k * .45); c.lineTo(k + 4, 9 - k * .45); c.stroke(); } c.restore(); }
  else if (m.tool === 'bomb') { rr(c, -10, ty - 4, 20, 10, 2); ink(c, '#d63a2f', 2); txt(c, 'TNT', 0, ty + 1, 9, '#fff'); c.beginPath(); c.moveTo(0, top); c.quadraticCurveTo(8, top - 10, 4, top - 16); ink(c, null, 2); circ(c, 4, top - 17, 3 + Math.random() * 2, '#ffd23f', 1.5); }
  else if (m.tool === 'gatling') { rr(c, tx, ty - 5, 28, 10, 3); ink(c, '#4a4a4a', 2.5); for (let i = 0; i < 3; i++) line(c, tx + 26, ty - 4 + i * 3, tx + 36, ty - 4 + i * 3, 2); }
  else if (m.tool === 'tesla') { rr(c, -4, top - 18, 8, 18, 2); ink(c, '#b87333', 2); circ(c, 0, top - 22, 6, '#cfd8e3', 2); c.strokeStyle = '#9fe0ff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, top - 22); c.lineTo(Math.sin(t * 50) * 12, top - 30); c.moveTo(0, top - 22); c.lineTo(Math.cos(t * 43) * 12, top - 28); c.stroke(); }
  // eye(s)
  if (m.chassis === 'cart') { eye(c, -8, top - 2, 5, ec); eye(c, 4, top - 2, 5, ec); } else eye(c, m.chassis === 'ball' ? 1 : 3, top + Math.min(10, A.h * .3), m.chassis === 'boiler' ? 5 : 6, ec);
  c.restore();
}
function drawUnknown(c, x, y, t) {
  line(c, x, y + 4, x, y - 22, 4, '#7a4a22');
  c.save(); c.translate(x, y - 30); c.rotate(Math.sin(t * 1.5 + x) * .06); rr(c, -13, -12, 26, 24, 4); ink(c, '#e8c98f', 2.5); txt(c, '?', 0, 1, 20, INK, "'Rye', serif"); c.restore();
}
// ---------- Misc FX ----------
function boomFx(c, x, y, k, big) {
  const R = (big ? 70 : 40) * (0.4 + k);
  c.globalAlpha = clamp(1.2 - k, 0, 1);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; circ(c, x + Math.cos(a) * R * .5, y + Math.sin(a) * R * .35, R * .45, i % 2 ? '#ffb02e' : '#ff6a2a', 2.5); }
  circ(c, x, y, R * .55, '#fff1a6', 2.5);
  if (big && k < .7) txt(c, 'KA-BOOM!', x, y - R - 10, 26, '#ffd23f', "'Rye', serif", 'center', 5);
  c.globalAlpha = 1;
}
