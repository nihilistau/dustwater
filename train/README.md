# The town brain and the line library

Two additions that make the town feel like it's thinking, with no language model running in the game.

## 1. The town brain (`js/brain.js`, `js/brain-weights.js`)
A tiny neural net (18 inputs → 12 hidden → 7 outputs, plus a shared road rule: 358 weights). Each dawn it reads what the town remembers:
road threat, the robot mix it has seen, paranoia, the night, Hall HP, money, posts per road, barricades, and whether
it knows the line is tapped. It outputs the town's **intent**:
- how much to favour each road
- a preference over Rifle / Dynamite / Gatling / Cannon / Tesla
- how keen it is on barricades
- how often to **lie** on the telegraph once it knows you're listening

Roads are scored by **one shared rule applied to each road's own facts** (its threat, its posts, its barricade); the
hidden layer only sets how much each fact counts tonight. So a road can rank high for what happened on it, never for
which road it is. The first brain had one output per road and learned to guard Main Road whatever the player did
(45% of its weight there while the bots sent 19% of their robots that way; its top road matched last night's
hardest-hit road on only 25% of dawns). With the shared rule it's 38% against 39%, and 100% (`node train/roads.js`).

`townDawn` in `js/town.js` uses these when `TUNING.brain` is 1, and the hand-written rules otherwise. Only the
**Pinkerton** difficulty turns it on.

### Training (`train/train.js`)
Evolution strategies (antithetic sampling, rank-normalised fitness, Adam) against the simulator's strongest bots:
best, best+trestle-prestrike, smart, best+feint, best+derail and simple. The battles and the town are the real game
code via `sim/sim.js`. Fitness = survive to the Cavalry, plus a bit for Town Hall HP left at its lowest.
```
node train/train.js 5        # 5 more generations (about 2.5 min on 4 cores); progress kept in train/state.json
node train/calibrate.js 40 .6 1            # bot win rates vs the brain
TUNE='{"deputiesEvery":5}' node train/calibrate.js 40 .6 1
node train/calibrate.js 40 .6 1 off        # same games vs the hand-written town
```
**Results (Dec 13).** On validation, the bots beat the hand-written town 30% of the time. Against the brain it was 8%
after 4 generations and **0% after 9**, so I stopped there. Run at full strength with normal economy, nothing wins.
So Pinkerton pairs the brain with a leaner town (`deputiesEvery: 5, budgetPerNight: 20`). There, best wins ~0%,
best+trestle-prestrike ~3% and smart ~10% (40 games each), which is about Desperado level.

**Retrained with the shared road rule (Dec 13).** Warm-started from the first brain's hidden layer and tower,
barricade and lie outputs, then 10 generations. Validation: bots win 0% against it at full strength (15% against the
hand-written town; the bots have changed since the first run). It was stronger than before on Pinkerton, so Pinkerton
now also starts with 2 deputies instead of 3: best 3%, smart 9%, best+trestle-prestrike 6% (200 games each).
After the fixed-step fire-rate fix (PR #1) it also starts with a 50 budget instead of 70, which puts it back at best 4%, smart 9%.
`train/state.json` records the layout; an old-layout state is converted on load.

What it learned, from watching it play: it piles defences onto the road you actually used (and eases off once that road is built up), and it leans hard on
Dynamite and Cannon, since the bots run Tumbleweed-heavy armies. It builds fewer barricades than the hand-written town,
and it lies about half the time once tapped. All of these are counters to *bot* habits. A human who mixes up armies
and roads will find it more beatable, so retrain it if you add new bots.

## 2. The line library (`js/lines.js`, `js/dialogue.js`)
Telegrams and the Gazette now pull from about 140 tagged lines instead of fixed strings. This is the Left 4 Dead
dynamic-dialogue approach (Elan Ruskin, GDC 2012): each line lists the facts it needs (mood, event, fear, speaker,
lie, tap, night...). Every line whose facts all match is a candidate, the most specific ones win, and a 40-line
memory stops repeats. If the library is missing, `town.js` falls back to the old fixed text.

- The **brain decides what's true and whether to lie. The library only picks the words**, so a line can't leak the
  real plan or invent a tower.
- **Lying telegrams have tells.** Lie-only openers and sign-offs ("THIS IS CERTAIN STOP REPEAT CERTAIN STOP",
  "ALL IS WELL STOP ALL IS VERY WELL STOP") are a bit too insistent. It's a poker read for players who pay attention.
- Every `tele-crates` line contains DENVER, which the derail bot (and players) look for.
- The lines were written ahead of time with Claude. Add more by appending `[kind, {facts}, 'text']` entries;
  `{lane}`, `{types}`, `{fearT}` and `{lost}` are filled in from the facts.
