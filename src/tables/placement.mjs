// Where things go on the map, for the placement modules in generation/. The book only ranks terrain for towns, villages
// and homesteads (p. 43-44) and describes chokepoints (p. 47) and lairs (p. 64). The rest is our reading, see
// docs/DECISIONS.md "Settlements and lairs on the map".

/** How reluctantly a principality spreads into a terrain: "Badlands, mountains, and swamps may be unclaimed" (p. 33). */
export const TERRITORY_COST = { Plains: 1, Hills: 1, Badlands: 4, Swamps: 5, Mountains: 6 };

/** Princes leave at least this part of the map to nobody. */
export const MAX_CLAIMED = 0.7;

/** Special features nobody can live on. */
export const UNINHABITABLE = new Set(["Volcano", "Geyser", "Pool", "Waterfall", "Whirlpool", "Caves"]);

/** Lairs may be in caves, but leave the best land to people. */
export const NO_LAIR = new Set(["Volcano", "Geyser", "Pool", "Waterfall", "Whirlpool", "Fertile Valley"]);

export const DIFFICULT_TERRAIN = new Set(["Mountains", "Swamps", "Badlands"]);

/**
 * Settlement features that need a certain kind of place, most demanding first. `is` is a feature's `type`, or the
 * `detail` of an economic resource or its `kind`.
 */
export const FEATURE_PLACES = [
    { is: ["Chokepoint"], place: "pass" },
    { is: ["Mine, coal", "Mine, copper", "Mine, iron", "Mine, lead", "Mine, gemstones", "Mine, gold", "Mine, silver", "Mine, tin",
        "Quarry, building stone", "Quarry, marble"], place: "heights" },
    { is: ["Quarry, clay", "Potter"], place: "wet" },
    { is: ["Medicinal Plants"], place: "forestOrSwamp" },
    { is: ["Furs", "Carpenter", "Bowyer", "Cooper"], place: "forest" },
    { is: ["Vintner", "Brewer"], place: "farmland" },
    { is: ["Cultists", "Witch", "Wizard"], place: "remote" },
    { is: ["Market"], place: "river" },
    { is: ["Stronghold", "Templars"], place: "defensible" },
];

/** Breaks ties between places for a lair. */
export const LAIR_TERRAIN = {
    "Giant": ["Hills"], "Great Eagle": ["Mountains"], "Griffon": ["Mountains"], "Hippogriff": ["Mountains"],
    "Hydra": ["Swamps"], "Jabberwock": ["Forested"], "Manticore": ["Mountains", "Badlands"], "Wyvern": ["Mountains"],
    "Chaos": ["Forested", "Badlands"], "Greenskin": ["Hills", "Mountains", "Badlands"], "Undead": ["Swamps", "Badlands"],
};
