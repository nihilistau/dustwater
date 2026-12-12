# Balance simulator

```
node sim/sim.js [games per strategy, default 200] [seed, default 1] [strategy names...]
node sim/sim.js 300 1 best best+derail
```
For sweeps, `require('./sim')` and call `setOverrides({ TUNING: { deputiesBase: 2 }, RAIL: { supplyCut: .75 } })` before `loadGame()`. This changes the numbers for that run only.

The simulator loads the game's own rules (`js/art.js`, `js/data.js`, `js/town.js`, `js/battle.js`) into a Node sandbox, so the town AI and the night battles are the real code. Sound calls do nothing. The day and night flow from `js/main.js` (scavenging, nightfall, launch, end of night, telegraph, sabotage) is copied into `sim.js`, because `main.js` is tied to the page. **If you change one of those rules in `main.js`, change it in `sim.js` too.**

Each game runs about 0.15 s. Random numbers are seeded, so a run with the same seed gives the same result.

## The bots
All bots see every tower (a human has to scout) and send everything down the least-defended road.
- `naive`: attacks every night with everything it has.
- `bank`: waits until the battery is nearly full, then attacks. Attacks early if the Town Hall is below half HP, or on the last night.
- `best`: `bank`, plus a Tumbleweed-heavy army (they ignore towers and run for the Hall), up to 6 Boomers to crack towers, batteries up to 80, and one Rail Yard trip for gears when it runs out.
- `+trestle-late` / `+trestle-asap` / `+trestle-prestrike`: blows the trestle when the Cavalry is 3 nights out, whenever it has 2 dynamite, or the day before its battery fills (so the town is short a deputy on the night of the big attack).
- `+derail`: once the town is at least Nervous (the HUD shows this, and crates are only ordered when it's scared), splices the telegraph each day and derails the next train when a telegram mentions Denver crates. That includes the town's fake ones.
- `+both`: prestrike and derail together.

## Columns
- **wins**: win rate. **±**: 95% margin of error. **win night**: average night of a win.
- **hall dmg**: total Town Hall damage over the game. **lowest hall**: the lowest Hall HP reached, as a share of its maximum. These still move when nobody wins.
- **delay**: nights the Cavalry was delayed. **crates seized / arrived**: Denver shipments per game. **freight**: freight trains derailed. **ambushes**: rail guard ambushes.

## Current results, after the tuning pass (300 games each, seed 1)
```
strategy           wins   ±     win night  hall dmg  lowest hall  delay  crates seized  freight  ambushes  crates arrived
naive                0%     0%  -          279        89%         0.0    0.00           0.0      0.0       1.99
bank                 4%     2%  5.8        1156       47%         0.0    0.00           0.0      0.0       1.46
best                19%     4%  4.8        1291       34%         0.0    0.00           0.0      0.0       1.37
best+trestle-late   19%     4%  4.8        1292       34%         2.3    0.00           0.0      0.5       1.38
best+trestle-asap   19%     4%  4.2        1019       46%         2.8    0.00           0.0      0.8       1.41
best+trestle-prestrike  24%     5%  4.3        1327       30%         1.8    0.00           0.0      0.3       1.26
best+derail         19%     4%  4.6        1260       35%         0.0    0.43           0.1      0.0       0.99
best+both           28%     5%  4.3        1316       31%         1.7    0.35           0.0      0.5       0.87
```
- Attacking every night never wins. Banking wins 4%. The best bot wins 19%, and **24–32% when it times rail sabotage well**: blowing the trestle the day before the big attack, plus derailing Denver crates. Blowing the trestle at random or late does nothing.
- A second seed (300 games, seed 2): best 19%, best+trestle-prestrike 31%, best+both 32%. The baseline holds. The sabotage bonus has a wide margin (±5 points per run), so call it **+5 to +13 points**.
- Most wins still come from the first big wave (Night 4–5). The bots don't feint, recall or scout, and they see every tower, so a human's curve will differ.

## The tuning pass (12 Dec 2026)
Starting point: every bot won 0–4%. Sweeping one knob at a time (best bot, 100 games each):
- **Deputies firing from the Hall decided everything.** 1 deputy, +1 every 3 nights: 2% → 67%.
- Everything else barely moved it: Hall repair 60 → 0 (2%), panic spending 1/3 → 0 (3%), nightly budget growth 26 → 14 (4%), new-tower HP growth off (2%), fear from Hall damage halved (2%), carry-over cap 120 → 40 (2%). Base budget 70 → 40: 11%.

So the deputies went from 3 (+1 every 2 nights) to **3 (+1 every 4 nights)**. Rail sabotage then needed to touch the deputies to matter:
- Cutting the town's next budget alone (30/50/75%) did nothing, for the same reason.
- **A cut line now also means one fewer deputy for the next night**, because lawmen come by train, plus 50% less money at dawn. That rewards timing (+5 points when done the day before the big attack).
- A permanent deputy loss per trestle was too strong and rewarded spamming it: 53% for blowing it whenever possible.
- The old repair bill (25 off the next budget) is gone.

## Before tuning (12 Dec 2026, 300 games each, seed 1)
```
strategy           wins   ±     win night  hall dmg  lowest hall  delay  crates seized  freight  ambushes  crates arrived
naive                0%     0%  -          226        90%         0.0    0.00           0.0      0.0       1.99
bank                 0%     0%  -          836        60%         0.0    0.00           0.0      0.0       1.38
best                 2%     2%  4.9        997        49%         0.0    0.00           0.0      0.0       1.57
best+trestle-late    2%     2%  4.3        1002       48%         2.8    0.00           0.0      0.7       1.60
best+trestle-asap    1%     1%  4.5        640        66%         2.9    0.00           0.0      1.0       1.67
best+derail          2%     2%  4.0        805        58%         0.0    0.49           0.2      0.0       1.18
best+both            2%     2%  4.2        714        62%         2.4    0.49           0.2      1.1       1.13
```
What it said:
1. **The game is much harder than the old notes claim.** The earlier "bank it wins ~35%" figure came from a bot that wasn't saved. Every bot here, including several variants not listed (Junkyard-only scavenging, battery caps of 40 to 100, no finishing rule), wins 0–4%.
2. **Every win comes from the first big wave, around Night 4–5.** If that wave doesn't finish the Hall, the town repairs it (+60 a day), gets scared, spends more, and outbuilds the bot for good. The Cavalry deadline almost never decides the game, because the bot has usually lost the arms race long before Night 12.
3. **So delaying the Cavalry barely helps.** `trestle-late` buys 2.8 extra nights on average and changes nothing. `trestle-asap` hurts: it spends early dynamite that would have been Boomers, and each blast scares the town (+10 paranoia, which means more budget).
4. **Derailing works as designed but doesn't pay for itself.** The bot seizes about a third of Denver shipments (0.49 of ~1.6 per game). But splicing the telegraph every day costs a third of its scavenging, so it does less damage overall.
