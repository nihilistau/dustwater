'use strict';
// ---------- The line library for js/dialogue.js ----------
// Each entry: [kind, facts it needs, text]. More facts = more specific = preferred when they all match.
// Facts: mood ('Calm'..'Hysterical', or a group: low / mid / high / scared), event (quiet / mauled / held / struck),
// fear (swarm / armor / boom / ranged / none), lie (true when the town is feeding a tapped line false orders),
// speaker (sheriff / mayor / deputy), tap, hall ('low' / 'ok'), minNight, maxNight.
// Slots filled from the facts: {lane}, {types}, {fearT}, {fearP}, {lost}, {from}.
// Written ahead of time with Claude, from the game's own vocabulary; edit freely.
const LINES = [
  // ===== Telegraph: openers (after the FROM line) =====
  ['tele-open', {}, 'READ AND DESTROY STOP'],
  ['tele-open', {}, 'ORDERS FOR TONIGHT STOP'],
  ['tele-open', { mood: 'low' }, 'ALL QUIET HERE STOP ROUTINE ORDERS FOLLOW STOP'],
  ['tele-open', { mood: 'low' }, 'GOOD MORNING POSTS STOP COFFEE IS ON STOP'],
  ['tele-open', { mood: 'mid' }, 'KEEP YOUR POWDER DRY STOP'],
  ['tele-open', { mood: 'mid' }, 'NO MORE NAPPING ON WATCH STOP'],
  ['tele-open', { mood: 'high' }, 'ALL POSTS ON EDGE STOP'],
  ['tele-open', { mood: 'high' }, 'URGENT URGENT URGENT STOP'],
  ['tele-open', { mood: 'Hysterical' }, 'LANTERNS LIT ALL NIGHT BY ORDER STOP NO EXCEPTIONS STOP'],
  ['tele-open', { mood: 'high', speaker: 'mayor' }, 'THE MAYOR EXPECTS EVERY MAN TO DO HIS DUTY STOP AND MORE STOP'],
  ['tele-open', { speaker: 'deputy' }, 'SHERIFF SAYS PASS THIS ON STOP'],
  ['tele-open', { speaker: 'mayor', mood: 'low' }, 'CIVIC PRIDE IS OUR FINEST DEFENCE STOP ALSO GUNS STOP'],
  ['tele-open', { lie: true }, 'ROUTINE ORDERS STOP NOTHING TO REMARK STOP'],
  ['tele-open', { lie: true, mood: 'high' }, 'ALL IS WELL STOP ALL IS VERY WELL STOP'],

  // ===== Telegraph: new works on a road =====
  ['tele-build', {}, 'NEW {types} ON {lane} STOP'],
  ['tele-build', {}, '{types} SENT TO {lane} STOP'],
  ['tele-build', {}, 'CARPENTERS PUT {types} ON {lane} STOP'],
  ['tele-build', { mood: 'high' }, '{types} ON {lane} AND HURRY STOP'],
  ['tele-build', { mood: 'low' }, '{types} UP ON {lane} AT NO GREAT EXPENSE STOP'],
  ['tele-build', { lie: true }, '{types} ON {lane} STOP VERY STRONG STOP VERY STRONG INDEED STOP'],
  ['tele-build', { lie: true }, 'ALL NEW {types} ON {lane} STOP NONE ANYWHERE ELSE STOP'],
  ['tele-build', { speaker: 'mayor' }, 'TOWN FUNDS PAID FOR {types} ON {lane} STOP RECEIPTS TO MY OFFICE STOP'],
  ['tele-none', {}, 'NO NEW WORKS TODAY STOP MEN TIRED STOP'],
  ['tele-none', {}, 'NOTHING BUILT TODAY STOP HOLD WHAT YOU HAVE STOP'],
  ['tele-none', { mood: 'high' }, 'NO LUMBER NO NAILS NO MEN STOP HOLD ON STOP'],
  ['tele-none', { mood: 'low' }, 'NO NEW WORKS STOP TOWN CONFIDENT STOP'],

  // ===== Telegraph: where they expect you =====
  ['tele-expect', {}, 'MACHINES EXPECTED BY {lane} AGAIN STOP'],
  ['tele-expect', {}, 'WATCH {lane} TONIGHT STOP'],
  ['tele-expect', {}, 'THEY FAVOUR {lane} STOP BE READY STOP'],
  ['tele-expect', { mood: 'high' }, 'THEY WILL COME DOWN {lane} STOP I FEEL IT IN MY TEETH STOP'],
  ['tele-expect', { mood: 'low' }, 'IF THEY COME AT ALL IT WILL BE {lane} STOP'],
  ['tele-expect', { speaker: 'mayor' }, 'THE MAYOR HAS A HUNCH ABOUT {lane} STOP'],
  ['tele-expect', { lie: true }, 'MACHINES CERTAIN TO USE {lane} STOP ALL OTHER ROADS SAFE STOP'],
  ['tele-expect', { lie: true }, 'SCOUT SAW TRACKS ON {lane} STOP ONLY {lane} STOP'],

  // ===== Telegraph: what they fear =====
  ['tele-watch', {}, 'WATCH FOR THE {fearT} STOP'],
  ['tele-watch', {}, 'SHOOT THE {fearT} FIRST STOP'],
  ['tele-watch', { fear: 'swarm' }, 'THE SMALL QUICK ONES GET THROUGH STOP WIDE SHOT NOT GOOD SHOT STOP'],
  ['tele-watch', { fear: 'armor' }, 'DRILL CARTS TOUGH AS BANK VAULTS STOP AIM FOR THE TREADS STOP'],
  ['tele-watch', { fear: 'boom' }, 'WALKING BOMBS STOP SHOOT THEM FAR OUT STOP DO NOT LET THEM HUG YOU STOP'],
  ['tele-watch', { fear: 'ranged' }, 'THE ONES THAT SHOOT BACK STOP KEEP YOUR HEADS DOWN STOP'],
  ['tele-watch', { fear: 'armor', mood: 'high' }, 'CANNON FOR THE DRILL CARTS STOP NOTHING ELSE STOPS THEM STOP'],
  ['tele-watch', { fear: 'swarm', mood: 'high' }, 'TUMBLEWEEDS EVERYWHERE STOP DYNAMITE STOP MORE DYNAMITE STOP'],

  // ===== Telegraph: Denver crates (must mention DENVER: the derail bot and players read for it) =====
  ['tele-crates', {}, 'DENVER SENDING CRATES BY RAIL STOP'],
  ['tele-crates', {}, 'CRATES FROM DENVER ON THE MORNING TRAIN STOP GUARD THE CUTTING STOP'],
  ['tele-crates', { mood: 'high' }, 'DENVER CRATES COMING STOP DO NOT TELL THE MACHINES STOP'],
  ['tele-crates', { lie: true }, 'DENVER SENDING CRATES BY RAIL STOP VERY VALUABLE STOP ONE GUARD ONLY STOP'],
  ['tele-crates', { lie: true }, 'BIG CRATES FROM DENVER TOMORROW STOP TRAIN UNGUARDED STOP'],

  // ===== Telegraph: sign-offs. Lying sign-offs are a little too insistent (a tell for players who read closely) =====
  ['tele-close', {}, 'GOD BLESS DUSTWATER STOP'],
  ['tele-close', {}, 'ACKNOWLEDGE STOP'],
  ['tele-close', {}, 'EYES OPEN STOP'],
  ['tele-close', { mood: 'high' }, 'PRAY STOP'],
  ['tele-close', { mood: 'low' }, 'SEE YOU AT THE SALOON STOP'],
  ['tele-close', { speaker: 'mayor' }, 'VOTE PENNYWHISTLE STOP'],
  ['tele-close', { lie: true }, 'THIS IS CERTAIN STOP REPEAT CERTAIN STOP'],
  ['tele-close', { lie: true }, 'NO NEED TO CHECK STOP'],
  ['tele-close', { lie: true }, 'TRUST THESE ORDERS STOP'],

  // ===== Gazette: headlines =====
  ['head', { event: 'quiet' }, 'A QUIET NIGHT AT LAST'],
  ['head', { event: 'quiet' }, 'NO MACHINES SIGHTED'],
  ['head', { event: 'quiet' }, 'TOWN SLEEPS SOUNDLY (MOSTLY)'],
  ['head', { event: 'quiet', mood: 'high' }, 'SILENCE FROM THE MINE: "WORSE THAN THE CLANKING"'],
  ['head', { event: 'quiet', mood: 'high' }, 'WHAT ARE THEY WAITING FOR?'],
  ['head', { event: 'quiet', mood: 'low' }, 'MACHINES GIVE UP, SAYS MAYOR'],
  ['head', { event: 'mauled' }, 'TOWN HALL MAULED!'],
  ['head', { event: 'mauled' }, 'MACHINES AT THE DOORSTEP'],
  ['head', { event: 'mauled' }, 'MAYOR HIDES IN BELL TOWER'],
  ['head', { event: 'mauled', hall: 'low' }, 'TOWN HALL "HANGING BY A NAIL"'],
  ['head', { event: 'mauled', mood: 'Hysterical' }, 'IS THIS THE END OF DUSTWATER?'],
  ['head', { event: 'held' }, 'DEFENDERS HOLD THE LINE!'],
  ['head', { event: 'held' }, 'MACHINES ROUTED!'],
  ['head', { event: 'held' }, 'SCRAP HEAP GROWS'],
  ['head', { event: 'held', mood: 'low' }, 'IRON MENACE "A NUISANCE AT MOST"'],
  ['head', { event: 'held', mood: 'high' }, 'HELD — BUT FOR HOW LONG?'],
  ['head', { event: 'struck' }, 'MACHINES STRIKE AGAIN'],
  ['head', { event: 'struck' }, 'ANOTHER NIGHT OF CLANKING'],
  ['head', { event: 'struck' }, 'IRON MENACE GROWS BOLDER'],
  ['head', { event: 'struck', mood: 'high' }, 'NIGHT OF TERROR ON THE ROADS'],
  ['head', { event: 'struck', fear: 'boom' }, 'BOMBS THAT WALK!'],
  ['head', { event: 'struck', fear: 'armor' }, 'DRILL CARTS CHEW THROUGH DEFENCES'],
  ['head', { event: 'struck', fear: 'swarm' }, 'TUMBLEWEEDS WITH TEETH'],
  ['head', { event: 'struck', fear: 'ranged' }, 'THE MACHINES ARE SHOOTING BACK'],

  // ===== Gazette: decks (the line under the headline) =====
  ['deck', { event: 'quiet' }, 'Mayor credits "strong civic spirit and stronger whiskey."'],
  ['deck', { event: 'quiet' }, 'Deputies report "nothing, and plenty of it."'],
  ['deck', { event: 'quiet', mood: 'high' }, 'Sheriff warns the quiet "is the kind you get before the other kind."'],
  ['deck', { event: 'mauled' }, 'Iron horde reaches the heart of Dustwater by way of {lane}'],
  ['deck', { event: 'mauled' }, 'Drills on the Hall itself; attack came by {lane}'],
  ['deck', { event: 'held' }, 'Not one contraption reached the Town Hall. Deputies "a little deaf, very proud."'],
  ['deck', { event: 'held' }, 'Machines turned back on {lane}; Sheriff orders a round for the posts'],
  ['deck', { event: 'struck' }, 'Attack came chiefly by {lane}; {lost}'],
  ['deck', { event: 'struck' }, 'Machines pour down {lane} at dusk; {lost}'],

  // ===== Gazette: lead paragraphs =====
  ['lede', { event: 'quiet' }, 'Not one clank was heard from the old mine last night. Sheriff Colt says the machines have "lost their nerve." His deputies are not so sure, and slept in their boots.'],
  ['lede', { event: 'quiet' }, 'The roads were empty last night but for one coyote, which was shot at eleven times and is believed to be fine.'],
  ['lede', { event: 'quiet', mood: 'high' }, 'No machines came last night. Nobody slept anyway. "They\'re saving up," says Deputy Hollis, who has been right before.'],
  ['lede', { event: 'mauled' }, 'Citizens woke to the sound of drills on the Town Hall itself. Mayor Pennywhistle, speaking from inside a flour barrel, promised "a response of tremendous proportions."'],
  ['lede', { event: 'mauled' }, 'The machines reached the Town Hall steps before dawn and set about the walls "like termites with a grudge." The bell tower is leaning and so is the Mayor.'],
  ['lede', { event: 'held' }, 'Sheriff Colt reports the machines came mostly by {lane} and were "turned into horseshoes." He has asked the blacksmith to make actual horseshoes out of them.'],
  ['lede', { event: 'held' }, 'The posts on {lane} held all night. Deputies collected a wagonload of bolts, springs and one glass eye, which is now on display at the Saloon.'],
  ['lede', { event: 'struck' }, 'The contraptions came out of the old mine at dusk once more. Witnesses describe "a walking barrel with one red eye," "a thing like a tumbleweed, but rude," and "my late uncle\'s mine cart, now armed."'],
  ['lede', { event: 'struck' }, 'Another night, another column of machines down {lane}. The posts held some of them and wished they had held more.'],
  ['lede', { event: 'struck', mood: 'high' }, 'It was the worst night yet. The machines came down {lane} in the dark, and the sound of them, says one widow, "is like a factory that hates you."'],

  // ===== Gazette: what the town fears =====
  ['fear', { fear: 'swarm' }, 'The small fast ones are the talk of the saloon. The blacksmith is said to be "working on something that goes bang in a wide way."'],
  ['fear', { fear: 'swarm' }, 'Folk complain the little rolling machines "go right past the guns." The Sheriff has ordered dynamite, "lots, and then some more."'],
  ['fear', { fear: 'armor' }, 'Folk are rattled by the big drilling carts. Talk at the bank is of "a proper cannon, like they have in Denver."'],
  ['fear', { fear: 'armor' }, 'Bullets bounce off the drill carts "like hail off a stove." The Sheriff wants heavier guns and is prepared to pay for them with the Mayor\'s money.'],
  ['fear', { fear: 'boom' }, 'The walking bombs have the town spooked. Deputies are told to "shoot them early, and from far away."'],
  ['fear', { fear: 'boom' }, 'Since the walking bombs, nobody will stand near a guard post if they can help it, including the guards.'],
  ['fear', { fear: 'ranged' }, 'The machines that shoot back are a new and unwelcome development, says the Sheriff, who has ordered heavier guns.'],
  ['fear', { fear: 'ranged' }, 'Deputies report being "fired upon by a chair with a Gatling gun." The Sheriff has ordered guns that reach further.'],

  // ===== Gazette: the town's mood =====
  ['mood', { mood: 'Calm' }, 'Business at the saloon is brisk and the mood is good.'],
  ['mood', { mood: 'Calm' }, 'The town remains in good spirits. A dance is planned for Saturday "unless the machines come, and possibly even then."'],
  ['mood', { mood: 'Uneasy' }, 'There is a nervousness in town. Sales of padlocks are up.'],
  ['mood', { mood: 'Uneasy' }, 'Folk are polite but jumpy. A dropped skillet at the hotel caused three people to faint and one to enlist.'],
  ['mood', { mood: 'Nervous' }, 'The church bell now rings on the hour "for reassurance." It is not reassuring.'],
  ['mood', { mood: 'Nervous' }, 'Children are kept indoors after dusk, and so, increasingly, are the deputies.'],
  ['mood', { mood: 'Panicked' }, 'Several families have packed their wagons "just in case." The Mayor calls them "un-Dustwaterian."'],
  ['mood', { mood: 'Panicked' }, 'The price of a horse has tripled. The price of a mine cart has fallen to nothing, as nobody will go near one.'],
  ['mood', { mood: 'Hysterical' }, 'The Mayor has ordered every lantern lit all night. Citizens report seeing glowing red eyes "everywhere, including in the soup."'],
  ['mood', { mood: 'Hysterical' }, 'A man was arrested for tapping a tin bucket "in a mechanical manner." He has been released, with apologies, and is leaving town.'],

  // ===== Gazette: a quote from the town's leaders =====
  ['quote', { speaker: 'mayor', mood: 'low' }, '"Dustwater has seen off drought, locusts and the Democrats," said Mayor Pennywhistle. "It will see off a few kettles on legs."'],
  ['quote', { speaker: 'mayor', mood: 'low' }, '"I have every confidence in our deputies," said the Mayor, "and in the insurance."'],
  ['quote', { speaker: 'mayor', mood: 'mid' }, 'Mayor Pennywhistle urged calm. "Panic is what they want," he said, "if they want anything, which I am told they do."'],
  ['quote', { speaker: 'mayor', mood: 'high' }, '"Everything is under control," said the Mayor, from the roof of the bank.'],
  ['quote', { speaker: 'mayor', mood: 'high' }, 'The Mayor has proposed a law against machines. The Sheriff asked who would enforce it. The Mayor looked at the Sheriff.'],
  ['quote', { speaker: 'sheriff', mood: 'low' }, '"They\'re just tin," says Sheriff Colt. "Tin rusts."'],
  ['quote', { speaker: 'sheriff', mood: 'mid' }, '"They learn," says Sheriff Colt. "Well. So do we."'],
  ['quote', { speaker: 'sheriff', mood: 'high' }, '"I have fought Comanche, rustlers and my wife\'s family," says Sheriff Colt. "Nothing like this."'],
  ['quote', { speaker: 'sheriff', event: 'held' }, '"Tell them to come back," says the Sheriff. "We have more where that came from." He would prefer they did not.'],
  ['quote', { speaker: 'sheriff', event: 'mauled' }, '"They went straight past us," the Sheriff admits. "Like they knew."'],
  ['quote', { speaker: 'sheriff', fear: 'swarm' }, '"Shooting a tumbleweed is a fool\'s errand," says Sheriff Colt. "Blowing one up is a better errand."'],
  ['quote', { speaker: 'sheriff', fear: 'armor' }, '"You don\'t shoot a mine cart," says Sheriff Colt. "You cannon it."'],
  ['quote', { speaker: 'deputy', mood: 'scared' }, 'Deputy Hollis, asked how he was holding up, said "with both hands," and showed us.'],

  // ===== Gazette: when the town knows the line is tapped =====
  ['tap', { tap: true }, 'The telegraph office warns that the line "makes funny noises" and that messages "may not be private." The Sheriff says he has "a plan for that."'],
  ['tap', { tap: true }, 'The Sheriff believes the machines "read the wires." He has begun sending telegrams he calls "creative." Deputies are told to ignore any order that seems too good to be true.'],
  ['tap', { tap: true, mood: 'high' }, 'A splice was found on the telegraph line north of town, wrapped in copper wire "with a craftsman\'s care." The Sheriff smiled for the first time in a week.'],

  // ===== Gazette: advertisements =====
  ['ad', {}, 'FOR SALE: one mine cart, gently used, possibly haunted. Inquire at the Smithy.'],
  ['ad', {}, 'LOST: one (1) bedframe from the junkyard. If found, do not reassemble.'],
  ['ad', {}, "DR. FENWICK'S NERVE TONIC: for jitters, clanks, and visions of red eyes. 25¢."],
  ['ad', {}, 'WANTED: brave men for night watch. Must own hat.'],
  ['ad', {}, 'GIDEON & SONS SANDBAGS - now in "extra sandy."'],
  ['ad', { mood: 'high' }, 'WAGONS FOR SALE OR RENT. Eastbound only. Ask at the Livery, quickly.'],
  ['ad', { mood: 'high' }, 'PRAYER MEETING nightly at the church. Bring a rifle.'],
  ['ad', { mood: 'low' }, 'SATURDAY DANCE at the Saloon. Fiddle, punch, no machines.'],
  ['ad', { fear: 'boom' }, 'EARMUFFS. All sizes. Highly recommended. - Hendry\'s Dry Goods'],
  ['ad', { fear: 'armor' }, 'WANTED: one (1) cannon, any condition. Reply to the Sheriff.'],
  ['ad', { tap: true }, 'TELEGRAPH OFFICE: all messages now sent "with discretion." Rates unchanged.']
];
