// Puts settlements on the map by the rules on p. 43-44 and 47. Pure, no Foundry dependency besides `Roll`.

import { FEATURE_PLACES, UNINHABITABLE } from "../tables/placement.mjs";
import { keyOf, pickBest } from "./placement-map.mjs";

/** The same order for all settlements: Fertile Valley, Tor, river in plains, river in hills. */
function communityRank(map, cell) {
    const feature = map.featureOf(cell), terrain = map.terrainOf(cell);
    if (feature === "Fertile Valley") return 0;
    if (feature === "Tor") return 1;
    if (map.isRiver(cell) && terrain === "Plains") return 2;
    if (map.isRiver(cell) && terrain === "Hills") return 3;
    return 4;
}

const openLandRank = terrain => terrain === "Plains" ? 0 : terrain === "Hills" ? 1 : 2;

/** "If none of those features appear in the region, put the town somewhere interesting." */
const isInteresting = (map, cell) => map.nearest(cell, map.ruins) <= 1
    || map.beside(cell).some(n => map.featureOf(n) || map.hasCliff(cell, n));

/** 0 for the right kind of place, higher for worse. */
const PLACES = {
    pass: (map, cell) => map.isPass(cell) ? 0 : map.isRiver(cell) ? 1 : 2,
    heights: (map, cell) => ["Hills", "Mountains"].includes(map.terrainOf(cell)) ? 0 : 1,
    wet: (map, cell) => map.isRiver(cell) || map.terrainOf(cell) === "Swamps" ? 0 : 1,
    forest: (map, cell) => map.landOf(cell).vegetation === "Forested" ? 0 : 1,
    forestOrSwamp: (map, cell) => map.landOf(cell).vegetation === "Forested" || map.terrainOf(cell) === "Swamps" ? 0 : 1,
    farmland: (map, cell) => ["Plains", "Hills"].includes(map.terrainOf(cell)) && map.landOf(cell).vegetation === "Grassy" ? 0 : 1,
    river: (map, cell) => map.isRiver(cell) ? 0 : 1,
    defensible: (map, cell) => map.terrainOf(cell) === "Hills" || map.isFrontier(cell) ? 0 : 1,
    remote: (map, cell, towns) => (map.isFrontier(cell) ? 0 : 1) + (map.nearest(cell, towns) >= 3 ? 0 : 1),
};

const has = (settlement, name) => settlement.features.some(({ type, kind, detail }) => type === name || kind === name || detail === name);

/** The kind of place the settlement's features ask for, or null. */
export function placeForFeatures(settlement) {
    return FEATURE_PLACES.find(({ is }) => is.some(name => has(settlement, name)))?.place ?? null;
}

function scoreFor(map, settlement, placed) {
    const place = PLACES[placeForFeatures(settlement)] ?? (() => 0);
    const towns = placed.filter(({ tier }) => tier === "town").map(({ cell }) => cell);
    if (settlement.tier === "town") {
        return cell => [communityRank(map, cell), isInteresting(map, cell) ? 0 : 1, openLandRank(map.terrainOf(cell)), place(map, cell, towns)];
    }

    // Villages keep a cell between them and other communities, homesteads between them and everyone.
    const others = placed.filter(({ tier }) => settlement.tier === "homestead" || tier !== "homestead").map(({ cell }) => cell);
    return cell => {
        const rank = communityRank(map, cell);
        return [
            place(map, cell, towns), Math.min(rank, 2), map.nearest(cell, others) < 2 ? 1 : 0,
            rank, openLandRank(map.terrainOf(cell)),
        ];
    };
}

/**
 * Sets `cell` on the settlements that have none, inside their principality or outside all of them. One per cell.
 * Those that do not fit keep `cell: null`.
 * @param {object} map - from createPlacementMap
 * @param {object[]} settlements - all of the region, some may be placed already
 * @param {Set<string>} occupied - keys of cells in use. Grows.
 */
export async function placeSettlements(map, settlements, occupied) {
    const order = ({ tier, ...settlement }) => tier === "town" ? 0 : placeForFeatures(settlement) ? 1 : tier === "village" ? 2 : 3;
    const homeless = settlements.filter(({ cell, isRemoved }) => !cell && !isRemoved).sort((a, b) => order(a) - order(b));
    for (const settlement of homeless) {
        const cells = map.cells.filter(cell => map.ownerOf(cell) === settlement.ownerId && !occupied.has(keyOf(cell))
            && !UNINHABITABLE.has(map.featureOf(cell)));
        settlement.cell = await pickBest(cells, scoreFor(map, settlement, settlements.filter(({ cell }) => cell)));
        if (settlement.cell) occupied.add(keyOf(settlement.cell));
    }
}
