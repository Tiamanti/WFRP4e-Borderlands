// Puts monster lairs on the map by the rules on p. 60 and 64. Pure, no Foundry dependency besides `Roll`.

import { DIFFICULT_TERRAIN, LAIR_TERRAIN, NO_LAIR, UNINHABITABLE } from "../tables/placement.mjs";
import { pickRandomCell } from "./geography-grid.mjs";
import { keyOf, pickBest } from "./placement-map.mjs";

/** How a lair relates to the people around it. */
export function behaviourOf(lair) {
    if (lair.type === "Greenskin") return lair.raidingArea ? "horde" : "raider";
    if (lair.type === "Undead") return "undead";
    if (lair.type === "Monster") return { Guardian: "guardian", Raider: "raider", Reclusive: "reclusive", Tribute: "tribute" }[lair.attitude];
    if (lair.leader === "Minotaur") return "guardian";
    if (lair.leader === "Daemon") return "ruler";
    if (lair.leader === "Chaos Warrior") return lair.aim === "Rulership" ? "ruler" : "raider";
    // "Small groups usually just want to worship in peace, larger ones may dream of ruling."
    if (lair.leader === "Mutant") return lair.count <= 10 ? "reclusive" : lair.count >= 75 ? "ruler" : "raider";
    return "raider";
}

const hasFeature = (settlement, type) => settlement.features.some(feature => feature.type === type);

/** The community a lair is tied to, or null if there is none. Never a prince's town: "that would guarantee a state of war". */
async function pickCommunity(lair, behaviour, settlements, linked) {
    const free = settlements.filter(settlement => !linked.has(settlement));
    const afflicted = free.filter(settlement => hasFeature(settlement, "Monster"));
    if (lair.type === "Monster" && behaviour === "tribute" && afflicted.length) return pickRandomCell(afflicted);

    const rural = settlements.filter(({ tier, ownerId }) => (tier !== "town" || !ownerId) && (behaviour !== "ruler" || !ownerId));
    const cultists = rural.filter(settlement => !linked.has(settlement) && hasFeature(settlement, "Cultists"));
    if (lair.type === "Chaos" && cultists.length) return pickRandomCell(cultists);
    const unlinked = rural.filter(settlement => !linked.has(settlement));
    const pool = unlinked.length ? unlinked : rural;
    const villages = pool.filter(({ tier }) => tier !== "homestead");
    return pickRandomCell(villages.length ? villages : pool);
}

const outside = (steps, [min, max]) => steps < min ? min - steps : Math.max(0, steps - max);

function scoreFor(map, lair, behaviour, { settlements, lairs, community }) {
    const homes = settlements.map(({ cell }) => cell), dens = lairs.map(({ cell }) => cell);
    const towns = settlements.filter(({ tier }) => tier === "town").map(({ cell }) => cell);
    const likes = LAIR_TERRAIN[lair.monster] ?? LAIR_TERRAIN[lair.type] ?? [];
    const comfort = cell => {
        const { terrain, vegetation } = map.landOf(cell);
        return likes.includes(terrain) || likes.includes(vegetation) || map.featureOf(cell) === "Caves" ? 0 : 1;
    };
    const wild = cell => DIFFICULT_TERRAIN.has(map.terrainOf(cell)) || map.featureOf(cell) === "Caves" ? 0 : 1;
    const crowded = cell => map.nearest(cell, dens) <= 1 ? 1 : 0;
    const alone = cell => [Math.max(0, 3 - map.nearest(cell, homes)), wild(cell), crowded(cell), comfort(cell)];

    if (behaviour === "guardian" && map.ruins.length) return cell => [map.nearest(cell, map.ruins) <= 1 ? 0 : 1, crowded(cell), ...alone(cell)];
    if (behaviour === "undead" && map.ruins.length) {
        const haunted = map.ruins.filter(({ menace }) => menace === "Undead");
        return cell => [map.nearest(cell, haunted) <= 1 ? 0 : map.nearest(cell, map.ruins) <= 1 ? 1 : 2, crowded(cell), ...alone(cell)];
    }
    if (!community) return alone;

    const range = behaviour === "raider" ? [3, 4] : [1, 2];
    return cell => [
        behaviour === "ruler" && map.ownerOf(cell) ? 1 : 0, outside(map.steps(cell, community.cell), range),
        map.nearest(cell, towns) <= 1 ? 1 : 0, crowded(cell), wild(cell), comfort(cell),
    ];
}

/** Takes the land around `seed` that belongs to nobody. */
function growRaidingArea(map, seed, size, isTaken) {
    const area = [seed], seen = new Set([keyOf(seed)]);
    const reachable = [];
    const look = from => {
        for (const cell of map.beside(from)) {
            if (seen.has(keyOf(cell)) || isTaken(cell)) continue;
            seen.add(keyOf(cell));
            reachable.push(cell);
        }
    };
    look(seed);
    while (area.length < size && reachable.length) {
        reachable.sort((a, b) => map.steps(seed, a) - map.steps(seed, b));
        const cell = reachable.shift();
        area.push(cell);
        look(cell);
    }
    return area;
}

/** "Place this between principalities on your map, and move any inconvenient villages to the edge." */
async function placeHorde(map, lair, { settlements, lairs, occupied, hordesLeft }) {
    const taken = new Set(lairs.flatMap(({ raidingArea }) => raidingArea?.cells?.map(keyOf) ?? []));
    const isTaken = cell => taken.has(keyOf(cell)) || Boolean(map.ownerOf(cell));
    const free = map.cells.filter(cell => !isTaken(cell));
    const claimed = map.cells.filter(isTaken);
    const dens = free.filter(cell => !NO_LAIR.has(map.featureOf(cell)) && !occupied.has(keyOf(cell)));
    const homes = settlements.map(({ cell }) => cell);
    const seed = await pickBest(dens, cell => [-Math.min(5, map.nearest(cell, claimed)), -Math.min(2, map.nearest(cell, homes))]);
    if (!seed) return false;

    // Table 1-2 mostly gives no number of squares. The book's example rolls d%.
    const { size, sizeUnit } = lair.raidingArea;
    const rolled = size && sizeUnit === "squares" ? size : (await new Roll("1d100").evaluate()).total;
    lair.cell = seed;
    lair.raidingArea.cells = growRaidingArea(map, seed, Math.min(rolled, Math.ceil(free.length / hordesLeft)), isTaken);

    const inside = new Set(lair.raidingArea.cells.map(keyOf));
    for (const settlement of settlements.filter(({ cell }) => inside.has(keyOf(cell)))) {
        const from = settlement.cell;
        const refuges = map.cells.filter(cell => !isTaken(cell) && !inside.has(keyOf(cell)) && !occupied.has(keyOf(cell))
            && !UNINHABITABLE.has(map.featureOf(cell)));
        const refuge = await pickBest(refuges, cell => [map.steps(from, cell)]);
        if (!refuge) continue;
        occupied.delete(keyOf(from));
        occupied.add(keyOf(refuge));
        settlement.cell = refuge;
    }
    return true;
}

/**
 * Sets `cell` on the lairs that have none, `near` if they are tied to a settlement, and `raidingArea.cells` for hordes.
 * May move settlements out of a horde's way.
 * @param {object} map - from createPlacementMap
 * @param {object[]} lairs - all of the region, some may be placed already
 * @param {object[]} settlements
 * @param {Set<string>} occupied - keys of cells in use. Grows.
 */
export async function placeLairs(map, lairs, settlements, occupied) {
    const homes = settlements.filter(({ cell }) => cell);
    const linked = new Set(lairs.map(({ near }) => near).filter(Boolean));
    const isHorde = lair => behaviourOf(lair) === "horde";
    // Hordes first, as they push settlements around.
    const homeless = lairs.filter(({ cell, isRemoved }) => !cell && !isRemoved).sort((a, b) => isHorde(b) - isHorde(a));
    let hordesLeft = homeless.filter(isHorde).length;

    for (const lair of homeless) {
        const placed = lairs.filter(({ cell }) => cell);
        let behaviour = behaviourOf(lair);
        if (behaviour === "horde") {
            const isPlaced = await placeHorde(map, lair, { settlements: homes, lairs: placed, occupied, hordesLeft: hordesLeft-- });
            if (isPlaced) {
                occupied.add(keyOf(lair.cell));
                continue;
            }
            behaviour = "raider"; // no land left between the principalities
        }

        const community = ["raider", "ruler", "tribute"].includes(behaviour) ? await pickCommunity(lair, behaviour, homes, linked) : null;
        const cells = map.cells.filter(cell => !occupied.has(keyOf(cell)) && !NO_LAIR.has(map.featureOf(cell)));
        lair.cell = await pickBest(cells, scoreFor(map, lair, behaviour, { settlements: homes, lairs: placed, community }));
        if (!lair.cell) continue;
        occupied.add(keyOf(lair.cell));
        lair.near = community;
        if (community) linked.add(community);
    }
}
