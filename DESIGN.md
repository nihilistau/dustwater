# Design notes: Dustwater (continuity file)

The core pillars came out of the original brainstorm:
1. **Information is expensive.** Towers the town built since dawn are hidden (shown as `?` signs) until you scout or attack. Scouting costs a robot (the cheapest one). The telegraph costs daylight and scrap, and each splice raises the chance of being caught (15% + 10% per earlier splice). Once the town knows, telegrams are false 60% of the time.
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
- `node sim/sim.js` plays the real town AI and battle code with scripted bots. Results from 12 Dec 2026, 300 games each:
  - Naive: 0%. "Bank it": 0%. The best bot found (bank, finish off a hurt Hall, Tumbleweed-heavy): ~2%.
  - The old figure ("bank it" wins ~35%) came from an earlier bot that wasn't saved, and no bot tried here comes close.
- Every win comes from the first big wave around Night 4–5. After that the town outbuilds the bot, so the Cavalry deadline rarely decides anything.
- A human using feints, recall, salvage and scouting should do better than the bots, but the curve looks too steep.
- Key knobs: Hall 1800 HP and armour ×0.7 (`B.hallArmor`), deputies `3 + night/2` firing from the Hall (range 230), `SOLAR_PER_PANEL = 4`, Hall regen 60/day, town budget `70 + 26·night + paranoia/3`.

## Rail sabotage (RAIL in js/data.js, sabotage() in js/main.js)
- A day action: ☀ plus dynamite. **Trestle** (2 dynamite): `T.lastNight` +1, max +3; the town pays 25 for repairs at the next dawn. **Derail** (1 dynamite): seizes the Denver crates if a shipment is in transit (4 scrap, 2 gears, 2 dynamite, 40% chance of a Gatling barrel); otherwise ordinary freight (a few scrap, wire, gears).
- Denver crates now travel by rail. The town orders them at dawn when paranoia > 60 (and a second time above 80, from Night 6), and they arrive at the next dawn (+70 budget). That leaves one day to derail them. The telegraph reports the order; a town that knows you're tapping may send a fake one as bait.
- Rail guard: ambush chance = 15% x jobs so far (max 60%). An ambush wastes the dynamite and costs your cheapest robot.
- Simulated (sim/README.md): delaying the Cavalry doesn't help, because the bots have lost the arms race well before the deadline. Derailing seizes about a third of shipments, but the daily telegraph splicing costs more scavenging than it gains.

## Sound (js/audio.js)
- Everything is synthesised; there are no audio files. The context starts on the first click or key press (browser rule).
- Combat sounds are throttled per kind (e.g. one rifle shot per 50 ms) and capped at 26 at once, so a 3× speed night stays readable. Story and UI sounds (bells, whistle, fanfare, bugle, clicks) skip the cap.
- Sounds are panned by battlefield x. Ambience follows the time of day: wind always, crickets at night, a hawk by day, the odd distant coyote.
- Story beats: dawn bell on each Gazette, coyote howl at nightfall, the mine's steam whistle at launch, a banjo lick for victory, the cavalry bugle for defeat.

## Ideas not built yet
- Mid-wave rally flags, or splitting a wave between roads while it's live.
- Weather forecasts (scouting the sky), and the town stealing sunlight with its own panels once it has Tesla tech.
- Robot modular assembly (chassis / legs / tool / cell) instead of fixed blueprints.
- Persistent unlocks between runs ("the mine remembers").
- A language-model Mayor that writes the Gazette and the telegrams from the actual game state, and can bluff.
