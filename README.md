# Dustwater: Robots vs Humans

A reverse tower defence prototype. The town is the defender, and it's run by the computer. You are the old machines in the mine, and you send the waves.

**Play it online:** https://nihilistau.github.io/dustwater/

**To play locally:** open `index.html` in a browser (Chrome, Edge or Firefox). There's no build step and no server. The fonts load from Google Fonts, and fall back to system fonts if you're offline.

![menu](docs/menu.png)

## The pitch
It's 1879, and a silver boomtown digs a little too deep. Behind the rock is a sealed chamber of Consolidated Automata Co. robots, whose one remaining directive is *keep the mine claim clear of obstructions*. The town is the obstruction.

## Playing
Choose a difficulty on the menu: Greenhorn, Prospector (normal), Desperado or Pinkerton. Pinkerton's town is run by a small neural net trained against the simulator's bots (js/brain.js; see train/README.md), and it lies on the telegraph when it knows you're listening. Lying telegrams have tells. The run saves itself in your browser on the day screen and through the night, so **Continue** picks up the current day, or the night already underway (the charge stays spent). Starting a new game asks before it replaces a save. Tips appear the first time you reach each part of the game; "No more tips" turns them off. Every run, won or lost, earns memory cores — 1 for each night you send robots out, 1 for a wrecked building, +8 for a win — to spend on permanent unlocks under **The Mine Remembers**. A night spent hiding in the mine earns nothing.

## The loop
- **Day.** You get 3 blocks of daylight (☀). Spend them scavenging (Junkyard, Rail Yard, Deep Mine, last night's Battlefield), splicing the telegraph, scouting a road, or sabotaging the railroad. Building in the Workshop is free if you have the parts. Your solar panels charge the battery at nightfall, and weather matters.
- **Night.** Assign robots to the three roads (North Ridge, Main Road, Dry Creek) and release them. Each robot needs battery charge to wake. Posts built since dawn stay hidden until you scout that road or a robot gets within range; staying in the mine, or recalling before contact, reveals nothing. Recall the survivors to keep them for tomorrow. Rally orders (3 charge each, and free if everyone is already doing it) switch robots still near the mine to another road, or retarget a side road's robots at a building or the Hall.
- **Dawn.** The town remembers which roads you used and what you sent, then builds counters: dynamite against swarms, cannons against armour, and so on. Its carpenters can only put up two posts a day, and a wrecked post leaves rubble for three days, so a strong attack opens a gap you can push through. Then the Dustwater Gazette reports the night with rising paranoia.
- **The buildings.** North Ridge runs past the Saloon, Bank and Store; Dry Creek past the Hotel, Sheriff's Office and Smithy. On the attack plan, pick one for that road's robots (or send them past, to the Hall). Wrecking a building shakes the Hall (-120) and costs the town something until it's rebuilt: the Sheriff's Office houses deputies, the Hotel boards the carpenters, the Bank funds the town, the Store sells barricade lumber, the Smithy upgrades guns, and the Saloon is where fear spreads. Rebuilding takes one of the town's two daily builds and a full day, and gives the Hall its 120 back. Keep hitting the same road's buildings and the town puts a guard post among them, and later a better gun in it. Main Road goes straight for the Hall.
- **Weather.** Sunshine charges your battery, and from Night 8 it also powers the town's Tesla Coils through sun mirrors on its roofs (wreck the building to take a mirror out). Build a Barometer to see the next two days' weather.
- **The railroad.** Blow Coyote Trestle (2 dynamite) to delay the Cavalry by a night (up to 3 times) and leave the town a deputy short the next night. Or derail the next train (1 dynamite): if it's carrying the town's crates from Denver, you take them. Each job makes an ambush by the rail guard more likely.
- **Win** by destroying the Town Hall. You **lose** if the Cavalry arrives by rail after Night 12 (later if you've delayed it).

## Robots
Every robot is a chassis, legs, a tool and a power cell (`MODULES` in js/data.js). Design your own in the Workshop, or build one of the six classic blueprints below. The town judges a robot by its role (light, heavy, explosive or ranged), not its name.

| Robot | Built from | Role |
|---|---|---|
| Tumbleweed | scrap + wire | fast, fragile, ignores towers and rushes the Town Hall |
| Scrapper | scrap ×2 | cheap brawler |
| Driller | scrap ×3 + gear | tank, double damage to towers and barricades |
| Boomer | scrap + dynamite | explodes on the first structure it reaches |
| Gatling Bot | needs a **salvaged Gatling barrel** | long-range tower killer |
| Sparky | needs a **salvaged Tesla coil** | chain lightning between buildings |

## Files
- `index.html`, `style.css`: the page and the cartoon UI
- `js/art.js`: all the procedural cartoon drawing (sky, ground, town, towers, robots, effects)
- `js/audio.js`: all the sound, synthesised with WebAudio (gunfire, explosions, clanks, the mine whistle, coyotes, crickets, wind). Press **M** or the speaker button to mute.
- `js/data.js`: robots, towers, sites, weather and lane geometry
- `js/town.js`: town AI (learning, building), telegraph intercepts, the Gazette
- `js/battle.js`: night simulation and the battlefield renderer
- `js/intro.js`: the 6-scene intro cutscene and the menu background
- `js/main.js`: screens, UI, the game loop
- `DESIGN.md`: design notes, balance numbers and next ideas
- `sim/`: headless balance simulator (`node sim/sim.js`), see `sim/README.md`
