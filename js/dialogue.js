'use strict';
// ---------- Dialogue: pick the best-fitting line from js/lines.js for what the town means ----------
// The approach is the one Valve used for Left 4 Dead's characters (Elan Ruskin, GDC 2012): every line lists the
// facts it needs (mood, fear, whether the town is lying...). Lines whose facts all match are candidates, the most
// specific ones win, and a short memory stops the same line coming back night after night.
// No language model runs in the game: the library was written ahead of time, and the town brain decides the facts.
const DIALOG = { recent: [], memory: 40 };
const MOOD_GROUPS = { low: ['Calm', 'Uneasy'], mid: ['Nervous'], high: ['Panicked', 'Hysterical'], scared: ['Nervous', 'Panicked', 'Hysterical'] };
function dlgMatch(w, F) {
  for (const k in w) {
    const want = w[k];
    if (k === 'minNight') { if (!(F.night >= want)) return false; continue; }
    if (k === 'maxNight') { if (!(F.night <= want)) return false; continue; }
    if (k === 'mood') { const set = typeof want === 'string' && MOOD_GROUPS[want] ? MOOD_GROUPS[want] : [].concat(want); if (!set.includes(F.mood)) return false; continue; }
    if (Array.isArray(want) ? !want.includes(F[k]) : F[k] !== want) return false;
  }
  return true;
}
function dlgFill(t, F) { return t.replace(/\{(\w+)\}/g, (_, k) => F[k] !== undefined ? F[k] : ''); }
// say(kind, facts) -> a line of text, or '' if the library has nothing for it.
function say(kind, F) {
  if (typeof LINES === 'undefined') return '';
  const cands = LINES.filter(l => l[0] === kind && dlgMatch(l[1], F)); if (!cands.length) return '';
  const spec = l => Object.keys(l[1]).length, top = Math.max(...cands.map(spec));
  let pool = cands.filter(l => spec(l) >= top - 1 && !DIALOG.recent.includes(l[2]));
  if (!pool.length) pool = cands.filter(l => spec(l) >= top - 1);
  const wt = pool.map(l => Math.pow(3, spec(l) - top + 1)), sum = wt.reduce((a, b) => a + b);
  let r = Math.random() * sum, pickL = pool[0]; for (let i = 0; i < pool.length; i++) if ((r -= wt[i]) <= 0) { pickL = pool[i]; break; }
  DIALOG.recent.push(pickL[2]); if (DIALOG.recent.length > DIALOG.memory) DIALOG.recent.shift();
  return dlgFill(pickL[2], F);
}
// The facts the town knows about itself at this moment.
function townFacts(T, night, extra) {
  const c = T.comp || {}, top = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
  return Object.assign({ mood: moodOf(T.paranoia), night: night || 0, fear: c[top] > .5 ? top : 'none', tap: !!T.knowsTap, lie: false,
    hall: T.hallHp < T.hallMax * .5 ? 'low' : 'ok', speaker: 'sheriff' }, extra || {});
}
