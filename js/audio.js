'use strict';
// ---------- Sound: everything is synthesised with WebAudio, no audio files ----------
// Browsers only allow audio after a click or key press, so the context is created on the first one.
// Combat sounds are throttled per kind and capped in total, so a busy night stays readable.
const SFX = (() => {
  const VOL = .8, MAX_VOICES = 26, KEY = 'dustwater-muted';
  let ac = null, master, sfxBus, ambBus, noiseBuf, windF, windG;
  let muted = false; try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { }
  const lastAt = {}; let voices = 0;

  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ac = new AC();
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .2;
      master = ac.createGain(); master.gain.value = muted ? 0 : VOL;
      sfxBus = ac.createGain(); sfxBus.gain.value = .9; ambBus = ac.createGain(); ambBus.gain.value = .55;
      sfxBus.connect(comp); ambBus.connect(comp); comp.connect(master); master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      startWind();
    }
    if (ac.state === 'suspended') ac.resume();
  }
  ['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, unlock, { capture: true }));

  // ---------- building blocks ----------
  const now = () => ac.currentTime;
  const live = () => ac && !muted && ac.state === 'running';
  // Throttle: one sound of this kind per `gap` seconds, and never more than MAX_VOICES at once.
  // Story and UI sounds pass `always` so a busy battle can't swallow them.
  function gate(kind, gap, always) {
    if (!live() || (!always && voices >= MAX_VOICES)) return false;
    const t = now(); if (lastAt[kind] !== undefined && t - lastAt[kind] < gap) return false;
    lastAt[kind] = t; return true;
  }
  // An output gain, panned by battlefield x (0..1280), feeding a bus. `life` is how long the voice lasts.
  function out(x, vol, life, bus) {
    const g = ac.createGain(); g.gain.value = vol;
    if (x !== undefined && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(x / 640 - 1, -1, 1) * .7; g.connect(p); p.connect(bus || sfxBus); }
    else g.connect(bus || sfxBus);
    if (!bus) { voices++; setTimeout(() => voices--, life * 1000 + 60); }
    return g;
  }
  function env(param, t, peak, a, d) { param.setValueAtTime(.0001, t); param.exponentialRampToValueAtTime(peak, t + a); param.exponentialRampToValueAtTime(.0001, t + a + d); }
  function noise(t, dur, dest, type, f, q) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const bq = ac.createBiquadFilter(); bq.type = type; bq.frequency.value = f; bq.Q.value = q || 1;
    const g = ac.createGain(); g.gain.value = 0; s.connect(bq); bq.connect(g); g.connect(dest);
    s.start(t, Math.random() * Math.max(0, 1.9 - dur), dur + .05); return { g: g.gain, f: bq.frequency };
  }
  function tone(t, dur, dest, type, f) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    const g = ac.createGain(); g.gain.value = 0; o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + .05); return { g: g.gain, f: o.frequency, o };
  }
  function lowpass(dest, f) { const bq = ac.createBiquadFilter(); bq.type = 'lowpass'; bq.frequency.value = f; bq.connect(dest); return bq; }
  // Gate a steady tone on and off for a list of [start, end] times, without clicks.
  function pulses(g, list, v) { g.setValueAtTime(0, list[0][0]); list.forEach(([a, b]) => { g.setValueAtTime(0, a); g.linearRampToValueAtTime(v, a + .004); g.setValueAtTime(v, b - .004); g.linearRampToValueAtTime(0, b); }); }
  const NOTE = { G3: 196, C4: 261.6, E4: 329.6, G4: 392, B4: 493.9, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784 };

  // ---------- weapons and impacts ----------
  function gun(x, kind) {
    const g = kind === 'gatling'; if (!gate(g ? 'gat' : 'gun', g ? .07 : .05)) return;
    const t = now(), o = out(x, g ? .32 : .55, .6);
    const n = noise(t, .25, o, 'bandpass', g ? 2400 : 1500, .8); env(n.g, t, 1, .002, g ? .06 : .14);
    const b = tone(t, .12, o, 'sine', 150); b.f.exponentialRampToValueAtTime(45, t + .1); env(b.g, t, .8, .002, .1);
    if (!g) { const e = noise(t + .17, .3, o, 'lowpass', 900); env(e.g, t + .17, .22, .01, .22); } // canyon echo
    if (!g && Math.random() < .12) { const r = tone(t + .03, .35, o, 'sine', 2600); r.f.exponentialRampToValueAtTime(900, t + .33); env(r.g, t + .03, .1, .01, .3); } // ricochet
  }
  function cannon(x) {
    if (!gate('cannon', .12)) return; const t = now(), o = out(x, .8, 1);
    const n = noise(t, .9, o, 'lowpass', 500); env(n.g, t, 1, .004, .7);
    const b = tone(t, .6, o, 'sine', 110); b.f.exponentialRampToValueAtTime(32, t + .5); env(b.g, t, 1, .004, .5);
  }
  function boom(x, big, always) {
    if (!gate(big ? 'bigboom' : 'boom', .08, always)) return; const t = now(), dur = big ? 1.3 : .7, o = out(x, big ? .95 : .6, dur + .3);
    const n = noise(t, dur + .1, o, 'lowpass', 2500); n.f.exponentialRampToValueAtTime(120, t + dur); env(n.g, t, 1, .004, dur);
    const b = tone(t, dur, o, 'sine', 70); b.f.exponentialRampToValueAtTime(25, t + dur * .8); env(b.g, t, 1, .004, dur * .8);
    for (let i = 0; i < (big ? 5 : 2); i++) { const s = t + .05 + Math.random() * dur * .6, c = noise(s, .05, o, 'highpass', 2500); env(c.g, s, .3, .001, .03); }
  }
  function toss(x) { // dynamite fuse hiss
    if (!gate('toss', .15)) return; const t = now(), o = out(x, .25, .5);
    const n = noise(t, .45, o, 'highpass', 5000); env(n.g, t, .8, .02, .4);
  }
  function zap(x) {
    if (!gate('zap', .1)) return; const t = now(), o = out(x, .4, .4);
    const z = tone(t, .25, o, 'sawtooth', 90); for (let i = 0; i < 9; i++) z.f.setValueAtTime(60 + Math.random() * 260, t + i * .025); env(z.g, t, .5, .003, .22);
    const c = noise(t, .25, o, 'highpass', 3000); env(c.g, t, .7, .002, .18);
  }
  function clankAt(t, o, base, heavy) {
    [1, 2.76, 5.4].forEach((m, i) => { const p = tone(t, .3, o, i ? 'sine' : 'square', base * m); env(p.g, t, i ? .25 : .1, .001, heavy ? .25 : .14); });
    const c = noise(t, .04, o, 'bandpass', 3000); env(c.g, t, .5, .001, .03);
  }
  function clank(x, heavy) { // robot claw or drill hitting a building
    if (!gate('clank', .06)) return; const t = now(), o = out(x, .35, .4);
    clankAt(t, o, (heavy ? 260 : 480) * (.9 + Math.random() * .2), heavy);
    if (heavy) { const d = tone(t, .25, o, 'sawtooth', 55); env(d.g, t, .25, .005, .2); }
  }
  function robotDie(x) { // scrap clatter and a cartoon power-down
    if (!gate('die', .08)) return; const t = now(), o = out(x, .4, .6);
    [0, .07, .15].forEach((dt, i) => clankAt(t + dt, o, 300 + Math.random() * 500, false));
    const p = tone(t, .4, o, 'square', 420); p.f.exponentialRampToValueAtTime(60, t + .35); env(p.g, t, .12, .005, .33);
  }
  function crash(x) { // a tower or barricade collapsing: splintering wood
    if (!gate('crash', .1)) return; const t = now(), o = out(x, .7, 1);
    const n = noise(t, .7, o, 'bandpass', 700, .7); env(n.g, t, 1, .005, .6);
    for (let i = 0; i < 6; i++) { const s = t + Math.random() * .4, c = noise(s, .05, o, 'bandpass', 1500 + Math.random() * 1500, 2); env(c.g, s, .6, .001, .04); }
    const b = tone(t, .4, o, 'sine', 90); b.f.exponentialRampToValueAtTime(40, t + .3); env(b.g, t, .7, .004, .3);
  }
  function hallHit() {
    if (!gate('hall', .22)) return; const t = now(), o = out(HALL.x, .45, .4);
    const b = tone(t, .3, o, 'sine', 80); b.f.exponentialRampToValueAtTime(40, t + .25); env(b.g, t, .8, .003, .25);
    const n = noise(t, .25, o, 'lowpass', 400); env(n.g, t, .6, .002, .2);
  }
  function bellAt(t, f, o, vol) {
    [[.5, 1, 2.6], [1, .8, 2.2], [1.19, .5, 1.6], [1.5, .4, 1.4], [2, .5, 1.2], [2.51, .25, .9], [3.01, .2, .7]]
      .forEach(([r, a, d]) => { const p = tone(t, d, o, 'sine', f * r); env(p.g, t, vol * a, .003, d); });
  }
  function hallFall() { if (!live()) return; lastAt.bigboom = undefined; boom(HALL.x, true, true); const t = now(), o = out(HALL.x, .5, 4); bellAt(t + .25, 196, o, .5); bellAt(t + .9, 185, o, .3); }
  function whirr(x) { // robot motors spinning up as it leaves the mine
    if (!gate('whirr', .25)) return; const t = now(), o = out(x, .1, .3);
    const w = tone(t, .22, lowpass(o, 1200), 'sawtooth', 180); w.f.exponentialRampToValueAtTime(340, t + .18); env(w.g, t, .8, .02, .18);
  }

  // ---------- UI and story beats ----------
  function click() { if (!gate('click', .03, true)) return; const t = now(), o = out(undefined, .25, .1); const p = tone(t, .05, o, 'sine', 1100); env(p.g, t, .6, .001, .04); const n = noise(t, .03, o, 'highpass', 4000); env(n.g, t, .4, .001, .015); }
  function build() { // ratchet, clank, then a little "I'm awake" beep
    if (!gate('build', .2, true)) return; const t = now(), o = out(640, .4, 1);
    for (let i = 0; i < 4; i++) { const n = noise(t + i * .05, .03, o, 'bandpass', 2500, 3); env(n.g, t + i * .05, .7, .001, .02); }
    clankAt(t + .24, o, 420, false);
    ['G4', 'C5', 'G5'].forEach((k, i) => { const s = t + .45 + i * .07, p = tone(s, .14, o, 'square', NOTE[k]); env(p.g, s, .12, .005, .12); });
  }
  function dig() { // shovel scrapes and pebbles
    if (!gate('dig', .2, true)) return; const t = now(), o = out(undefined, .4, 1);
    [0, .25, .5].forEach(dt => { const n = noise(t + dt, .14, o, 'bandpass', 900, 1.5); n.f.exponentialRampToValueAtTime(500, t + dt + .12); env(n.g, t + dt, .8, .01, .12);
      for (let i = 0; i < 3; i++) { const s = t + dt + .1 + Math.random() * .1, c = noise(s, .02, o, 'bandpass', 3500, 4); env(c.g, s, .3, .001, .015); } });
  }
  function morse() {
    if (!gate('morse', .5, true)) return; const t = now(), o = out(undefined, .14, 2);
    const list = []; let s = t + .05; for (let i = 0; i < 12; i++) { const len = Math.random() < .4 ? .18 : .06; list.push([s, s + len]); s += len + (Math.random() < .25 ? .18 : .06); }
    const p = tone(t, s - t, o, 'sine', 760); pulses(p.g, list, 1);
  }
  function whistle() { // the mine's steam whistle: the robots are out
    if (!gate('whistle', .5, true)) return; const t = now(), o = out(160, .3, 1.8), lp = lowpass(o, 2200);
    [466, 587].forEach(f => { const p = tone(t, 1.5, lp, 'sawtooth', f * .92); p.f.exponentialRampToValueAtTime(f, t + .15); p.g.setValueAtTime(0, t); p.g.linearRampToValueAtTime(.4, t + .08); p.g.setValueAtTime(.4, t + 1.1); p.g.linearRampToValueAtTime(0, t + 1.45); });
    const n = noise(t, 1.5, o, 'bandpass', 1500, .8); n.g.setValueAtTime(0, t); n.g.linearRampToValueAtTime(.35, t + .05); n.g.linearRampToValueAtTime(0, t + 1.45);
  }
  function howl(distant) { // coyote
    if (!gate('howl', 2, !distant)) return; const t = now(), x = Math.random() * 1280, o = distant ? out(x, .08, 2.5, ambBus) : out(x, .2, 2.5), dest = lowpass(o, distant ? 1400 : 3500);
    const p = tone(t, 1.9, dest, 'sine', 420), h = tone(t, 1.9, dest, 'triangle', 840);
    [p, h].forEach((v, i) => { const m = i ? 2 : 1; v.f.linearRampToValueAtTime(880 * m, t + .5); v.f.linearRampToValueAtTime(760 * m, t + 1.2); v.f.linearRampToValueAtTime(380 * m, t + 1.8);
      v.g.setValueAtTime(0, t); v.g.linearRampToValueAtTime(i ? .15 : .6, t + .2); v.g.setValueAtTime(i ? .15 : .6, t + 1.3); v.g.linearRampToValueAtTime(0, t + 1.85); });
    const lfo = tone(t, 1.9, p.f, 'sine', 6); lfo.g.value = 14; // vibrato (feeds the pitch, not the speakers)
  }
  function recall() { if (!gate('recall', .5, true)) return; const t = now(), o = out(undefined, .25, .8); [[1800, 1300, 0], [1500, 900, .22]].forEach(([a, b, d]) => { const p = tone(t + d, .2, o, 'sine', a); p.f.exponentialRampToValueAtTime(b, t + d + .18); env(p.g, t + d, .6, .01, .18); }); }
  function dawn() { if (!gate('dawn', 1, true)) return; const t = now(), o = out(HALL.x, .3, 4); bellAt(t, 220, o, .5); bellAt(t + 1.1, 220, o, .4); }
  function fanfare() { // a little banjo victory lick
    if (!gate('fanfare', 2, true)) return; const t = now(), o = out(undefined, .3, 3);
    [['G4', 0], ['B4', .12], ['D5', .24], ['G5', .36], ['D5', .6], ['G5', .72], ['G5', .84]].forEach(([k, d], i) => { const s = t + d, p = tone(s, .6, o, 'triangle', NOTE[k]); env(p.g, s, .5, .003, i === 6 ? 1.2 : .35); const c = noise(s, .02, o, 'highpass', 3000); env(c.g, s, .15, .001, .01); });
  }
  function bugle() { // the cavalry charge: G C E G, E G
    if (!gate('bugle', 2, true)) return; const t = now(), o = out(1100, .22, 3), lp = lowpass(o, 1800); let s = t;
    [['G4', .14], ['C5', .14], ['E5', .14], ['G5', .32], ['E5', .14], ['G5', .9]].forEach(([k, d]) => { const p = tone(s, d, lp, 'sawtooth', NOTE[k]); p.g.setValueAtTime(0, s); p.g.linearRampToValueAtTime(.5, s + .02); p.g.setValueAtTime(.5, s + d - .03); p.g.linearRampToValueAtTime(0, s + d); s += d + .03; });
  }

  // ---------- the railroad ----------
  function farBoom(t, x, vol, dur) { // an explosion out on the horizon: muffled, long, with a rolling echo
    const o = out(x, vol, dur + 1, undefined), lp = lowpass(o, 700);
    const n = noise(t, dur + .1, lp, 'lowpass', 1200); n.f.exponentialRampToValueAtTime(80, t + dur); env(n.g, t, 1, .01, dur);
    const b = tone(t, dur, o, 'sine', 60); b.f.exponentialRampToValueAtTime(22, t + dur); env(b.g, t, .9, .01, dur * .8);
    const e = noise(t + .45, .8, lp, 'lowpass', 500); env(e.g, t + .45, .35, .05, .7);
  }
  function trainWhistle(t, x, vol) { // a two-tone locomotive whistle, a little flat with distance
    const o = out(x, vol, 1.5), lp = lowpass(o, 1600);
    [349, 440, 523].forEach(f => { const p = tone(t, 1.1, lp, 'sawtooth', f); p.g.setValueAtTime(0, t); p.g.linearRampToValueAtTime(.3, t + .06); p.g.setValueAtTime(.3, t + .35); p.g.linearRampToValueAtTime(.05, t + .45); p.g.linearRampToValueAtTime(.3, t + .55); p.g.setValueAtTime(.3, t + .9); p.g.linearRampToValueAtTime(0, t + 1.05); });
  }
  function trestle() {
    if (!gate('trestle', 1, true)) return; const t = now(), x = RAIL.trestle.x;
    farBoom(t, x, .9, 1.6);
    const o = out(x, .4, 1.2); for (let i = 0; i < 10; i++) { const s = t + .15 + Math.random() * .7, c = noise(s, .06, o, 'bandpass', 900 + Math.random() * 1600, 2); env(c.g, s, .7, .001, .05); } // timbers
  }
  function derail() {
    if (!gate('derail', 1, true)) return; const t = now(), x = RAIL.derail.x;
    trainWhistle(t, x, .2);
    const o = out(x, .35, 2.5); // wheels screeching on bent rails
    [1900, 2650].forEach(f => { const p = tone(t + 1.1, 1, lowpass(o, 4000), 'sawtooth', f); p.f.linearRampToValueAtTime(f * .6, t + 2); p.g.setValueAtTime(0, t + 1.1); p.g.linearRampToValueAtTime(.2, t + 1.2); p.g.linearRampToValueAtTime(0, t + 2.05); });
    const n = noise(t + 1.1, 1, o, 'bandpass', 3200, 3); n.g.setValueAtTime(0, t + 1.1); n.g.linearRampToValueAtTime(.5, t + 1.2); n.g.linearRampToValueAtTime(0, t + 2.05);
    farBoom(t + 1.9, x, .8, 1.3);
    for (let i = 0; i < 4; i++) clankAt(t + 2 + i * .12 + Math.random() * .05, o, 200 + Math.random() * 300, true); // cars piling up
  }
  function ambushed() { // two rifle shots by the tracks, then a robot going down
    if (!gate('ambushed', 1, true)) return;
    const shot = () => { lastAt.gun = undefined; gun(RAIL.derail.x, 'rifle'); };
    shot(); setTimeout(shot, 260); setTimeout(() => { lastAt.die = undefined; robotDie(RAIL.derail.x); }, 420);
  }

  // ---------- ambience: wind always, crickets at night, a hawk by day, the odd coyote ----------
  function startWind() {
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 400; windF.Q.value = .6;
    windG = ac.createGain(); windG.gain.value = 0; s.connect(windF); windF.connect(windG); windG.connect(ambBus); s.start();
  }
  function cricket(tod, busy) {
    const t = now(), o = out(Math.random() * 1280, (busy ? .03 : .07) * tod, 0, ambBus), p = tone(t, .2, o, 'sine', 4100 + Math.random() * 500);
    const n = 2 + Math.floor(Math.random() * 3), list = []; for (let i = 0; i < n; i++) list.push([t + i * .045, t + i * .045 + .022]); pulses(p.g, list, 1);
  }
  function hawk() {
    const t = now(), o = out(Math.random() * 1280, .05, 0, ambBus), p = tone(t, 1, o, 'sine', 2600);
    p.f.exponentialRampToValueAtTime(1700, t + .9); env(p.g, t, .8, .06, .8);
  }
  let gustPhase = 0, cricketT = 0, hawkT = 10, howlT = 25;
  // Called every frame with the time of day (0 = noon, 1 = midnight) and whether a battle is on.
  function tick(tod, dt, busy) {
    if (!ac || ac.state !== 'running') return;
    const t = now(); gustPhase += dt * .15;
    const g = .5 + .5 * Math.sin(gustPhase) * Math.sin(gustPhase * .37 + 1);
    windF.frequency.setTargetAtTime(250 + 450 * g + 200 * (1 - tod), t, .3);
    windG.gain.setTargetAtTime(.05 + .1 * g, t, .3);
    if (muted) return;
    if ((cricketT -= dt) <= 0) { cricketT = .35 + Math.random() * .9; if (tod > .45) cricket(tod, busy); }
    if ((hawkT -= dt) <= 0) { hawkT = 18 + Math.random() * 30; if (tod < .3) hawk(); }
    if ((howlT -= dt) <= 0) { howlT = 35 + Math.random() * 50; if (tod > .6 && !busy) howl(true); }
  }

  function toggle() {
    muted = !muted; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { }
    if (ac) master.gain.setTargetAtTime(muted ? 0 : VOL, now(), .05);
    return muted;
  }
  return { trestle, derail, ambushed, gun, cannon, boom, toss, zap, clank, robotDie, crash, hallHit, hallFall, whirr, click, build, dig, morse, whistle, howl, recall, dawn, fanfare, bugle, tick, toggle, get muted() { return muted; }, get ctx() { return ac; } };
})();
