// Gives every prince a piece of the map (p. 33): "Most principalities cover plains and hills and have borders defined by
// mountains, rivers, cliffs, or similar geographical features." Pure, no Foundry dependency besides `Roll`.

import { MAX_CLAIMED, TERRITORY_COST, UNINHABITABLE } from "../tables/placement.mjs";
import { keyOf, pickBest } from "./placement-map.mjs";

const CROSSING = 3;

/** Capitals keep away from each other, and prefer the land where a town would be. */
function capitalScore(map, capitals, spacing) {
    return cell => {
        const feature = map.featureOf(cell), terrain = map.terrainOf(cell);
        const isOpen = terrain === "Plains" || terrain === "Hills";
        const appeal = feature === "Fertile Valley" ? 0 : feature === "Tor" ? 1 : !isOpen ? 5 : map.isRiver(cell) ? 2 : 3;
        const crowding = Math.max(0, spacing - map.nearest(cell, capitals));
        return [UNINHABITABLE.has(feature) ? 1 : 0, appeal + crowding * 1.5];
    };
}

/** How little a prince wants to add `cell`, coming from `from`. */
function claimCost(map, capital, from, cell) {
    const isAcross = map.hasCliff(from, cell) || (map.isRiver(from) && !map.isRiver(cell) && keyOf(from) !== keyOf(capital));
    return TERRITORY_COST[map.terrainOf(cell)] + (isAcross ? CROSSING : 0) + map.steps(capital, cell) * 0.6;
}

/**
 * Adds territories for princes that have none to `map.territories`.
 * @param {object} map - from createPlacementMap
 * @param {{actorId: string, principalitySize: number}[]} princes
 */
export async function placePrincipalities(map, princes) {
    const { territories } = map;
    const owners = new Set(territories.values());
    const landless = princes.filter(({ actorId }) => !owners.has(actorId)).sort((a, b) => b.principalitySize - a.principalitySize);
    if (!landless.length) return;

    const wanted = landless.reduce((sum, { principalitySize }) => sum + principalitySize, 0);
    const available = Math.max(0, map.cells.length * MAX_CLAIMED - territories.size);
    const scale = Math.min(1, available / wanted);
    const spacing = Math.sqrt(map.cells.length / princes.length);
    const isFree = cell => !territories.has(keyOf(cell));

    const realms = [], capitals = [];
    for (const { actorId, principalitySize } of landless) {
        const capital = await pickBest(map.cells.filter(isFree), capitalScore(map, capitals, spacing));
        if (!capital) break;
        capitals.push(capital);
        territories.set(keyOf(capital), actorId);
        realms.push({ actorId, capital, cells: [capital], size: Math.max(1, Math.round(principalitySize * scale)) });
    }

    // Everyone grows at the same pace, so that nobody gets enclosed early.
    let growing = realms.filter(realm => realm.cells.length < realm.size);
    while (growing.length) {
        const realm = growing.reduce((a, b) => b.cells.length / b.size < a.cells.length / a.size ? b : a);
        let best = null;
        for (const from of realm.cells) {
            for (const cell of map.beside(from)) {
                if (!isFree(cell)) continue;
                const cost = claimCost(map, realm.capital, from, cell);
                if (!best || cost < best.cost) best = { cell, cost };
            }
        }
        if (best) {
            territories.set(keyOf(best.cell), realm.actorId);
            realm.cells.push(best.cell);
        }
        growing = growing.filter(other => other !== realm || (best && realm.cells.length < realm.size));
    }
}
