# Balance simulator

```
node sim/sim.js [games per strategy, default 200] [seed, default 1] [strategy names...]
node sim/sim.js 300 1 best best+derail
```
For sweeps, `require('./sim')` and call `setOverrides({ TUNING: { deputiesBase: 2 }, RAIL: { supplyCut: .75 } })` before `loadGame()`. This changes the numbers for that run only.

The simulator loads the game's own rules (`js/art.js`, `js/data.js`, `js/town.js`, `js/battle.js`) into a Node sandbox, so the town AI and the night battles are the real code. Sound calls do nothing. The day and night flow from `js/main.js` (scavenging, nightfall, launch, end of night, telegraph, sabotage) is copied into `sim.js`, because `main.js` is tied to the page. **If you change one of those rules in `main.js`, change it in `sim.js` too.**

Nights step at `BATTLE_DT` (0.05s, from `js/battle.js`) — the same fixed step the page accumulates — and cooldowns keep the leftover fraction of a step. Don't pass a different `dt` into `stepBattle` from here; the page and the sim have to fire at the same rate. `node sim/checks.js` covers fog of war, Boomer wipes, rally accounting, that fire rate, and save migration.

Each game runs about 0.15 s. Random numbers are seeded, so a run with the same seed gives the same result.

## The bots
All bots see every tower (a human has to scout) and send everything down the least-defended road.
- `naive`: attacks every night with everything it has.
- `bank`: waits until the battery is nearly full, then attacks. Attacks early if the Town Hall is below half HP, or on the last night.
- `simple`: `bank`, plus a Tumbleweed-heavy army (they ignore towers and run for the Hall), up to 6 Boomers to crack towers, batteries up to 80, and one Rail Yard trip for gears when it runs out.
- `best`: `simple`, but it adapts the way a player would. It reads the town's counters and builds the opposite (armour against Dynamite Shacks and Tesla Coils, swarms against cannons). It attacks the road that's weakest against its own army, goes to the Rail Yard for gears when it needs Drillers, and always banks a full wave instead of trickling robots in.
- `+trestle-late` / `+trestle-asap` / `+trestle-prestrike`: blows the trestle when the Cavalry is 3 nights out, whenever it has 2 dynamite, or the day before its battery fills (so the town is short a deputy on the night of the big attack).
- `+derail`: once the town is at least Nervous (the HUD shows this, and crates are only ordered when it's scared), splices the telegraph each day and derails the next train when a telegram mentions Denver crates. That includes the town's fake ones.
- `+both`: prestrike and derail together.
- `+bldg`: when the weakest road is a side road, sends the wave at the most valuable building standing there (the town's own repair order: Sheriff, Hotel, Bank...). `+bldg-near`: the first building on the road instead.
- `+feint`: once per saving cycle (battery at least 60% full), sends two cheap robots down a road it doesn't plan to attack.
- `+bldg-smart`: like `+bldg`, but leaves a row of buildings alone once the town has put a guard post among them.
- `smart`: `+bldg-smart` plus the prestrike trestle.
- `+split`: a squad of Drillers and Boomers (up to a third of the charge) goes at a building on a side road, and the rest of the wave takes the weakest road.

## Columns
- **wins**: win rate. **±**: 95% margin of error. **win night**: average night of a win. **late wins**: share of wins after Night 5.
- **hall dmg**: total Town Hall damage over the game. **lowest hall**: the lowest Hall HP reached, as a share of its maximum. These still move when nobody wins.
- **delay**: nights the Cavalry was delayed. **crates seized / arrived**: Denver shipments per game. **freight**: freight trains derailed. **ambushes**: rail guard ambushes. **bldgs**: town buildings wrecked per game.

## Fire-rate fix (12 Dec 2026, 200 games, seed 1)

Combat now steps at `BATTLE_DT` and keeps cooldown overshoot, so a Gatling Nest fires at 1/0.12 instead of once per `ceil(rate/dt)` frames. On the old code a 60-second nest got 400 shots at the sim's 0.05s step, 450 at 60 Hz and 480 at 144 Hz (ideal 500). After the fix those three steps land on 500, 499 and 500. Sheriffs were already on time at 60 Hz; the sim's coarse step had been firing them slow as well. No `TUNING` numbers were changed. Win rates fell because the sim had been the easy outlier:

| strategy | before | after |
|---|---|---|
| naive | 0% | 0% |
| bank | 3% | 0% |
| simple | 16% | 3% |
| best | 20% | 4% |
| best+trestle-prestrike | 28% | 12% |
| best+both | 26% | 12% |
| best+bldg | 18% | 4% |

`best` at the other difficulties, same sample: Greenhorn 20%, Desperado 1% (previously quoted as 38% / 19% / 10% on an older, slower-firing sim). The difficulties were then retuned to bring the spread back; see DESIGN.md (best bot now Greenhorn 46%, Prospector 23%, Desperado 16%, Pinkerton 4%).

The tables below are the earlier measurements, from before this fix.

## Earlier results, after the first-wave fix (300 games each, before the fire-rate fix)
Seed 1:
```
strategy                wins   ±     win night  late wins  hall dmg  lowest hall  delay  crates seized  freight  ambushes  crates arrived
naive                     0%     0%  -          -          221        90%         0.0    0.00           0.0      0.0       2.00
bank                      3%     2%  4.5         13%       1127       46%         0.0    0.00           0.0      0.0       1.36
simple                   16%     4%  4.6         13%       1307       32%         0.0    0.00           0.0      0.0       1.44
best                     19%     4%  5.2         31%       1374       30%         0.0    0.00           0.0      0.0       1.43
best+trestle-late        20%     5%  5.4         30%       1415       30%         2.1    0.00           0.0      0.5       1.42
best+trestle-asap        21%     5%  4.4         17%       1146       41%         2.7    0.00           0.0      0.8       1.42
best+trestle-prestrike   32%     5%  5.3         27%       1452       25%         2.0    0.00           0.0      0.4       1.27
best+derail              19%     4%  5.2         32%       1377       30%         0.0    0.57           0.1      0.0       0.94
best+both                31%     5%  5.1         18%       1402       27%         1.9    0.42           0.1      0.8       0.90
```
Seed 2:
```
strategy                wins   ±     win night  late wins  hall dmg  lowest hall  delay  crates seized  freight  ambushes  crates arrived
naive                     0%     0%  -          -          223        90%         0.0    0.00           0.0      0.0       1.99
bank                      4%     2%  5.0         18%       1198       43%         0.0    0.00           0.0      0.0       1.37
simple                   15%     4%  4.8         18%       1333       31%         0.0    0.00           0.0      0.0       1.47
best                     18%     4%  5.4         34%       1376       30%         0.0    0.00           0.0      0.0       1.48
best+trestle-prestrike   30%     5%  5.2         28%       1435       27%         2.1    0.00           0.0      0.4       1.29
best+both                26%     5%  5.1         23%       1402       28%         2.0    0.49           0.1      0.7       0.89
```
- Attacking every night never wins. Banking wins 3–4%. The adaptive bot wins 18–19%, and **about a third of its wins now come after Night 5**. Before this fix, none did.
- Well-timed rail sabotage (blowing the trestle the day before the big attack) lifts it to 30–32%. Blowing the trestle at random or late adds little.
- The bots don't feint, recall or scout, and they see every tower, so a human's curve will differ.

## Town buildings (13 Dec 2026, 300 games each)
Without building targets the results above are unchanged, to the game. With them:
```
strategy               seed 1  seed 2  bldgs wrecked/game
best                    19%     18%     0
best+bldg               19%     25%     1.4-1.5
best+bldg-near          19%     17%     1.2
best+bldg+trestle       35%     31%     1.4-1.6
best+split               1%      0%     0.4
```
- Sending a whole wave at the most valuable building (Sheriff's Office first) is as good as or a little better than going for the Hall. Hitting just the nearest building is no better. Neither dominates.
- Splitting off a Driller-and-Boomer squad to raid a building is terrible: the side road's posts stop it, and the main wave loses its tanks.
- With guard posts (the town guards a row of buildings after two nights of hits): `best+bldg` 19% / 22%, `best+bldg-near` 19% / 17%, `best+bldg+trestle` 33% / 30%. A little weaker, within noise. The bot doesn't switch roads when a guard goes up; a player would.
- **The dice matter more than they look.** A change that only drew extra random numbers at dawn, without changing any rule, moved `best` from 19%/18% to 24%/21%. Differences under ~5 points between runs are noise.
- Boomers only damage buildings when they were sent at one. An earlier version let Boomers heading for the Hall flatten buildings by accident, which raised `best` to 23-26%.

## Modular robots (13 Dec 2026, 300 games each)
`+climbers`, `+bigdrill`, `+spiderbomb`, `+cheapclaw` and `+tankclaw` swap one classic robot for a custom design (`opts.swap`).
```
strategy            seed 1  seed 2
best                 20%     17%
best+tankclaw        21%     18%
best+spiderbomb      17%     12%
best+cheapclaw       12%      9%
best+bigdrill         4%      4%
best+climbers         0%      1%
```
The first module numbers made the Mine Cart as cheap as a Barrel (a cart brawler won 33-36%) and nudged the classics' stats, which dropped `best` to 11%/7%. The fix: a Mine Cart costs 3 scrap and 3 charge, Treads are free, rolling halves HP, and the classics keep their exact old stats.

## Smarter bots (13 Dec 2026, 300 games each)
```
strategy           seed 1  seed 2
best+feint           1%      0%
best+bldg-smart     19%     22%
smart               32%     30%
```
- **Feinting backfires against this town.** It learns from a feint's mix of robots as well as its road: two Scrappers down a decoy road make it build Dynamite Shacks, which then shred the real wave. The feint robots are lost every cycle too. A human who feints with the robots they'll actually send (or with nothing) might do better. Worth a look if feints should be a real tactic: e.g. the town could weigh composition by how much charge it saw.
- Avoiding guarded rows changes nothing for the bot: it rarely hits the same row twice anyway.
- Weather and sun mirrors (added the same day) left `best` at 20% / 17% and prestrike at 32% / 30%.

## The first-wave fix (12 Dec 2026)
Before: every win came from the first big wave around Night 4–5. Later waves did about 30 Hall damage on average, against ~1,200 for the first.

What the measurements showed:
- **Not barricades.** First waves that met a barricade did *more* damage.
- **Not deputies, Hall repair, or any single tower type.** Turning each off left later waves under 90 damage.
- **A swap test found it.** Wave 1's army does 1,092 damage against wave 1's town but only 119 against wave 2's. Giving wave 2's town back wave 1's *towers* restored 474. Barricades and deputies changed almost nothing.
- Between waves the town re-armed every road with the counter to what it had just seen (rifles → Dynamite Shacks → Tesla Coils), filling all 12 slots by about Night 5 and rebuilding whatever was wrecked the next dawn.
- **The old bot made it worse.** Its "finish it off" rule trickled small waves in every night once the Hall was hurt. Even banked waves failed, though, because it never changed what it built. Hence the new adaptive `best` bot.
- **Even the adaptive bot failed** (about 50 damage per later wave). It wrecked up to 5 towers a wave, but the town rebuilt them all at dawn, so no progress carried over.

The fix makes that progress stick. These live in `TUNING` in js/data.js:
- `crews: 2`: the town can build or upgrade only 2 towers per dawn. Barricades and Hall work don't count.
- `rubbleNights: 3`: a wrecked tower leaves rubble, and nothing can be built on that slot for 3 dawns.
- Those made the game easier (31%), so the deputies went back to +1 every 3 nights (`deputiesEvery: 3`), and Hall repair went from 60 to 30 a day. Hall repair barely matters (60/30/0 all gave 31–32%).
- Sweep results (adaptive bot, 160–200 games): no change → 16%, 0% late. Crews 2 + rubble 3 → 28–31%, ~30% late. Plus deputies every 3 → 17–20%, 20–33% late.

## The tuning pass (12 Dec 2026, earlier)
Results then: naive 0%, bank 4%, simple 19%, with well-timed rail sabotage 24–32%. All wins came from the first wave.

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
