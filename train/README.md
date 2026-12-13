# The town brain and the line library

Two additions that make the town feel like it's thinking, with no language model running in the game.

## 1. The town brain (`js/brain.js`, `js/brain-weights.js`)
A tiny neural net (18 inputs → 12 hidden → 10 outputs, 358 weights). Each dawn it reads what the town remembers:
road threat, the robot mix it has seen, paranoia, the night, Hall HP, money, posts per road, barricades, and whether
it knows the line is tapped. It outputs the town's **intent**:
- how much to favour each road
- a preference over Rifle / Dynamite / Gatling / Cannon / Tesla
- how keen it is on barricades
- how often to **lie** on the telegraph once it knows you're listening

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

What it learned, from watching it play: it piles defences onto the road you actually used, and it leans hard on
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
