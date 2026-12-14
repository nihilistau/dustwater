# Design notes: Dustwater (continuity file)

The core pillars came out of the original brainstorm:
1. **Information is expensive.** Towers the town built since dawn are hidden (shown as `?` signs) until you scout that road or a robot gets within range of the post (its own range or the post's, whichever is longer). Staying in the mine, or recalling before contact, reveals nothing — including towers on roads you didn't reach. Scouting costs a robot (the cheapest one). The telegraph costs daylight and scrap, and each splice raises the chance of being caught (15% + 10% per earlier splice). Once the town knows, telegrams are false 60% of the time.
2. **Salvage.** Wrecked towers drop parts on the battlefield, and robot wrecks drop a few too. You must spend a day block to collect them the next day, or the town hauls them off at nightfall. Gatling Nest → Gatling barrel → Gatling Bot. Tesla Coil → coil → Sparky.
3. **Race the scaling.** The town's budget at dawn is `70 + 26·night + paranoia/3`, it carries over (capped at 120), and dust storms give it a bonus. New towers get +6% HP per night. Once all slots are full, it upgrades its cheapest towers, then reinforces the Hall (capped at 3000 HP).
4. **The town has a voice.** The Gazette (every dawn) and telegrams (on demand) show what the town believes and fears. Paranoia rises with Hall damage, sightings, lost towers and risky scavenging. Above 60, Denver ships crates (a one-off budget bonus).

## Town AI (js/town.js → townDawn)
- `threat[lane]` = 0.5·old + this night's share of charge sent down that lane. `belief` = the argmax.
- `comp` = 0.5·old + this night's counts (swarm / armor / boom / ranged).
- Lane choice is weighted random on threat + noise. Counter choice: swarm→dynamite, armor→cannon, ranged→cannon, boom→gatling, and Tesla when paranoia > 55 (from Night 8).
- Barricades go on threatened lanes (from Night 3 they go anywhere). Barricade HP is 170 + 12·night.
- Feints work because memory decays by half each night.

## Balance (see sim/README.md)
- `node sim/sim.js` plays the real town AI and battle code with scripted bots. The town's numbers live in `TUNING` (js/data.js).
- Combat steps at a fixed `BATTLE_DT` (0.05s) in both the page and the sim. Weapon cooldowns keep the leftover fraction of a step, so a Gatling Nest (`rate` 0.12) fires at 1/0.12 whether the monitor is 60 Hz, 144 Hz, or the sim. Before that, the same nest in 60 seconds fired 400 times in the sim, 450 times at 60 Hz and 480 at 144 Hz (500 is the written rate). After the fix those three land on 500 / 499 / 500. No `TUNING` values were changed to compensate. On 200 games, seed 1, `best` went from 20% to 4% because the sim had been under-firing Gatlings and the deputies; a 60 Hz screen only gains the Gatling difference (sheriffs there were already on time). See sim/README.md.
- Current (12 Dec 2026, 300 games): naive 0%, "bank it" 3–4%, adaptive bot 18–19% with about a third of wins after Night 5, adaptive bot with well-timed rail sabotage 30–32%.
- **The deputies firing from the Hall are the biggest single lever on difficulty.** Now `3 + floor(night/4.5)` on Prospector. Budget, Hall repair and panic spending barely move the win rate.
- **Progress carries over between waves.** The town's crews build or upgrade only 2 towers per dawn, and a wrecked tower leaves rubble that blocks its slot for 3 dawns. Without this, the town re-armed every road with fresh counters each dawn, and every win came from the first wave. See sim/README.md for how that was diagnosed.
- The bots don't feint, recall or scout, and they see every tower, so a human's curve will differ.
- Other knobs: Hall 1800 HP and armour ×0.7 (`B.hallArmor`), deputy range 230, `SOLAR_PER_PANEL = 4`, Hall regen 30/day, town budget `70 + 26·night + paranoia/3`.

## Town buildings (BLDG in js/data.js, BUILDINGS in js/art.js)
- Six buildings, three per side road: Saloon, Bank, Store (North Ridge); Hotel, Sheriff's Office, Smithy (Dry Creek). 320 HP each. State lives in `T.bldg[key]` (`down`, `repairing`).
- The attack plan picks a target per side road (`G.targets`, default the first standing building; "Hall" walks past). Robots leave the road at x≈1010 (`L.branchS`, after the barricade), walk straight to the building, wreck it, then walk on to the Hall. They still stop to fight towers in range. Tumbleweeds ignore buildings. Boomers sent at buildings do double blast damage to them; Boomers on the way to the Hall don't touch them.
- A collapse takes `BLDG.hallHit` (120) straight off the Hall (no armour) and can win the game.
- While down, a perk is off at each dawn: Saloon, fear rises half as fast; Bank, -25% budget; Store, no barricades; Hotel, one fewer crew; Sheriff, one fewer deputy; Smithy, no upgrades.
- Repair: at dawn the town starts rebuilding one building (priority Sheriff, Hotel, Bank, Smithy, Store, Saloon) for one crew and 40 budget. It stands again the next dawn, and the Hall gets its 120 back. So a wrecked building costs the town at least one night of its perk and one tower build.
- Guard posts: each side road has a fifth tower slot by its building row (`GUARD`, `GUARD_SLOT`). The town keeps `T.bldgHeat[lane]` = 0.5·old + last night's building damage on that road (1 = one building's worth). At 1.3 (two nights of hits) it builds a post there with a crew, choosing its usual counter; at 1.7 (three) it upgrades a rifle there. It's reported by telegram ("RIFLEMEN TO GUARD THE SALOON AND BANK AND STORE") and in the Gazette. The "?" marker on a guard spot only shows once you've hit that row. Its ordinary tower building never uses the guard slot.
- Simulated: a whole wave sent at a building does about as well as one sent at the Hall. A small squad split off to raid a building does very badly: the side road's posts stop it, and the main wave misses its tanks. Hitting buildings is an option, not the new best play.

## Modular robots (MODULES, makeRobot, BLUEPRINTS in js/data.js)
- Four slots: chassis (Wire Ball, Barrel, Boiler, Stilt Frame, Mine Cart), legs (Rolling: fast, half HP, rushes the Hall; Stompers; Treads: +25% HP, slow; Spider Legs: climb over barricades), tool (Spikes, Claw, Drill, Dynamite Belly, Gatling Gun, Tesla Coil) and power cell (Standard; Pocket: 2/3 charge, -15% HP; Big: 1.4x charge, +30% damage, 1 wire).
- `makeRobot` sums them: hp = chassis x legs x cell multipliers, speed = legs x chassis, charge = (chassis + legs + tool) x cell, cost and wreck added up. The six classics are `BLUEPRINTS` built from the same modules; `CLASSIC` pins the few numbers that came out slightly different (Driller, Boomer, Gatling speeds; Sparky's HP), so their balance is unchanged.
- Custom designs live in `P.designs` and are registered into `ROBOTS` / `ROBOT_ORDER` under a key built from their modules (`x-cart-spider-drill-std`); saves re-register them. A design with a blueprint's exact modules is that blueprint.
- The town reads `robotRole`: explosive = boom, ranged = ranged, 110+ HP = armour, else swarm. Spawn order within a road follows role (`spawnRank`): tanks, brawlers, bombs, guns, Tesla, rushers.
- Art: blueprints keep their hand-drawn art; custom designs are drawn from their parts (`drawModular`).
- Simulated (swapping one blueprint for a custom design in the best bot, seeds 1/2): a Mine Cart brawler in place of Scrappers 21%/18% (same as the classics), spider-legged Boomers 17%/12%, Pocket-cell Scrappers 12%/9%, Big-cell Drillers 4%/4%, spider-legged Drillers 0%/1% (they climb the barricade, leave the wave behind and die alone). No design beats the classics; they're situational.

## Save, difficulty, tips, rally (js/main.js)
- Save: `localStorage['dustwater-save']` holds `{ v, phase, P, town, night, diff }`. `v` is 2. Loading a v1 save fills fields added since (sun mirrors, custom designs, the owl, building heat, and the rest) so an old run doesn't crash when Tesla unlocks. It's written on every day-screen change, when the robots launch (charge and robots already deducted), about ten times a second through the night, and when the morning paper is ready. A refresh mid-night resumes that fight; it does not rewind to the morning. Refreshing on the paper shows the same paper. Victory and defeat delete the save. New Game asks before it replaces a save.
- Difficulty: `DIFFICULTY` in js/data.js replaces some `TUNING` values (`applyDifficultyLevel`). The fixed-step fire-rate fix made the town's guns fire as fast as they should, which dropped the best bot to Greenhorn 20%, Prospector 4%, Desperado 1%. Retuned (14 Dec) to restore the old spread: Prospector gets a deputy every 4.5 nights instead of 3; Greenhorn starts with 2 deputies (+1 every 3 nights), a 25 budget at dawn and +20 a night; Desperado a deputy every 3.5 nights; Pinkerton keeps 2 deputies (+1 every 5) with a 50 starting budget. Best / smart bot, 200 games, seeds 3 and 4: Greenhorn 46/60%, Prospector 23/42%, Desperado 16/30%, Pinkerton 4/9%. Odd finding: a town that builds random towers (lower `counterSkill`) is *harder* for the bots, whose armies are built against the expected counters, so it can't be used to make Greenhorn easier. The sim takes `DIFF=easy|hard|learning`.
- Pinkerton (`learning`): `TUNING.brain = 1` hands the town's road weights, tower choice, barricade keenness and lie rate to the trained net in js/brain.js (358 weights, trained by train/train.js), with a leaner town (2 starting deputies, deputies every 5 nights, 50 starting budget, +20 a night). Best bot 4%, smart bot 9%. Roads are scored by one shared rule over each road's own threat, posts and barricade, so the brain can't favour a road by name (the first version always guarded Main Road). Telegrams and the Gazette pick their words from js/lines.js via js/dialogue.js; the brain decides the facts, so the words can't leak the real plan. Without those files the game falls back to the old fixed text.
- Tips: `TIPS` in main.js, each with a `when()` condition, shown once in the #tip box; seen ones are kept in `localStorage['dustwater-tips']`.
- Rally (`rally()` in battle.js, `RALLY` in data.js): at night, click a road at x < 520 to send robots still in the open desert (x < 480) and any still queued to that road. They walk across, then carry on. Click a building or the Hall to change a side road's target, including robots already off the road. 3 charge per order, played as the mine whistle, and only if someone new actually took it — repeating the order they're already following is free. The town's lane memory follows the road a robot is heading to, including one already crossing; changing its destination moves that charge off the current target, not the road it left. Posts stay hidden until a robot is in range, so a rally is a guess, not a look at the map.

## The mine remembers (META in js/data.js)
- `localStorage['dustwater-meta']` = `{ cores, owned, runs }`. Cores per run: nights you sent at least one robot + town buildings wrecked + 8 for a win (`awardCores`, called by victory/defeat). A night spent in the mine adds nothing. Buildings wrecked on the night the run ends count too (that night never reaches `townDawn`, which is what normally adds to `T.wrecked`). An old save keeps credit for nights already survived.
- Unlocks (one-time): Old Solar Array (4 panels, 5), Mothballed Driller (6), Spare Battery Bank (cap 60, 20 charge, 6), Forgotten Cache (+3 dynamite, 4), Clockwork Owl (first scout each day costs no robot, 8). All are starting-position boosts; none changes the town. The sim plays without them.

## Weather, the barometer and sun mirrors
- Weather is rolled two days ahead (`P.forecast`). The Barometer (Workshop: 2 scrap, 1 glass, 1 gear, once) shows those two days in the HUD.
- From the night the town can field Tesla Coils, it buys one sun mirror a dawn (40 budget, no crew, max 4) and bolts it to a standing roof (Bank, Saloon, Store, Hotel, Smithy, Sheriff). Tesla damage = base x (0.75 + 0.1 x mirrors on standing roofs) x (0.6 + 0.4 x that day's sunshine): 105% with 3 mirrors on a sunny day, 69% in a dust storm. Wrecking a building with a mirror destroys it. The attack plan shows tonight's Tesla power once you've seen a coil.
- Simulated: no change to the bot's win rates (best 20% / 17%, prestrike 32% / 30%). It's a planning tool for humans: a sunny forecast for your big night, or a dull day when the coils are weak.

## Rail sabotage (RAIL in js/data.js, sabotage() in js/main.js)
- A day action: ☀ plus dynamite. **Trestle** (2 dynamite): `T.lastNight` +1, max +3. Tomorrow's train can't get through, so at the next dawn the town has one deputy fewer for that night and 50% less budget (`RAIL.supplyCut`, `RAIL.deputyCut`). **Derail** (1 dynamite): seizes the Denver crates if a shipment is in transit (4 scrap, 2 gears, 2 dynamite, 40% chance of a Gatling barrel); otherwise ordinary freight (a few scrap, wire, gears).
- Denver crates now travel by rail. The town orders them at dawn when paranoia > 60 (and a second time above 80, from Night 6), and they arrive at the next dawn (+70 budget). That leaves one day to derail them. The telegraph reports the order; a town that knows you're tapping may send a fake one as bait.
- Rail guard: ambush chance = 15% x jobs so far (max 60%). An ambush wastes the dynamite and costs your cheapest robot.
- Simulated (sim/README.md): the delay itself rarely matters, but the lost deputy does. Blowing the trestle the day before a big attack is worth about +5 to +12 points of win rate; blowing it at random is worth nothing. Derailing is roughly neutral on its own and adds a few points alongside the trestle.

## Sound (js/audio.js)
- Everything is synthesised; there are no audio files. The context starts on the first click or key press (browser rule).
- Combat sounds are throttled per kind (e.g. one rifle shot per 50 ms) and capped at 26 at once, so a 3× speed night stays readable. Story and UI sounds (bells, whistle, fanfare, bugle, clicks) skip the cap.
- Sounds are panned by battlefield x. Ambience follows the time of day: wind always, crickets at night, a hawk by day, the odd distant coyote.
- Story beats: dawn bell on each Gazette, coyote howl at nightfall, the mine's steam whistle at launch, a banjo lick for victory, the cavalry bugle for defeat.

## Ideas not built yet
- Mid-wave rally flags, or re-targeting a wave between buildings while it's live.
- Weather forecasts (scouting the sky), and the town stealing sunlight with its own panels once it has Tesla tech.
- Robot modular assembly (chassis / legs / tool / cell) instead of fixed blueprints.
- Persistent unlocks between runs ("the mine remembers").
- A language-model Mayor that writes the Gazette and the telegrams from the actual game state, and can bluff.
