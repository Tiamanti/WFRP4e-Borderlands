// Puts settlements and lairs on the map when the "Place Settlements and Lairs" option is on, and writes their journals.
// The rules are in principalities.mjs, settlement-placement.mjs and lair-placement.mjs, the Foundry part in map-places.mjs.

import { SETTINGS, regionSetting } from "../settings.mjs";
import { createHazardsJournal, lairLabel, updateHazardsJournal } from "./hazards-journal.mjs";
import { placeLairs } from "./lair-placement.mjs";
import { readMovedPlaces, removePlaces, showBorders, showPlaces } from "./map-places.mjs";
import { createPlacementMap, keyOf } from "./placement-map.mjs";
import { placePrincipalities } from "./principalities.mjs";
import { placeSettlements } from "./settlement-placement.mjs";
import { createSettlementsJournal, settlementHeading } from "./settlements-journal.mjs";

const sceneOf = region => region.geography.sceneId ? game.scenes.get(region.geography.sceneId) : null;

/** The map with everything on it, or null if nothing should be placed. */
async function prepare(region, settlements, lairs) {
    const scene = sceneOf(region), { map: geography, mapSize } = region.geography;
    if (!scene || !geography || !regionSetting(region, SETTINGS.placeOnMap)) return null;

    readMovedPlaces(scene, [...region.ruins.entries, ...settlements, ...lairs], mapSize);
    const map = createPlacementMap(geography, {
        territories: region.territories,
        ruins: region.ruins.entries.filter(({ cell }) => cell).map(({ cell, menace }) => ({ ...cell, menace })),
    });
    const occupied = new Set([...region.ruins.entries, ...settlements, ...lairs].filter(({ cell }) => cell).map(({ cell }) => keyOf(cell)));
    return { scene, map, occupied };
}

function settlementPlaces(settlements, journal) {
    const pages = new Map(journal.pages.map(page => [page.getFlag("wfrp4e-borderlands", "ownerId") ?? null, page.id]));
    const seen = {};
    return settlements.map(settlement => {
        const heading = settlementHeading(settlement), sign = `${settlement.tier}${settlement.isStronghold ? "-stronghold" : ""}`;
        seen[sign] = (seen[sign] ?? -1) + 1;
        return {
            entry: settlement, kind: "settlement", isHidden: false, sign, variant: seen[sign], isRotated: true,
            name: settlement.name ?? heading, pageId: pages.get(settlement.ownerId),
            anchor: CONFIG.JournalEntryPage.documentClass.slugifyHeading(heading),
        };
    });
}

const lairPlaces = lairs => lairs.map((lair, i) => ({
    entry: lair, kind: "lair", isHidden: true, sign: lair.type.toLowerCase(), name: `Lair ${i + 1}: ${lairLabel(lair)}`, pageId: lair.pageId,
}));

/**
 * Places the settlements that are not on the map yet and writes the journal.
 * @param {object} region
 * @param {object[]} settlements - all of the region, including new ones
 * @returns {Promise<{journal: JournalEntry, unplaced: object[]}>}
 */
export async function publishSettlements(region, settlements) {
    const lairs = region.hazards.entries, princes = region.princes.entries;
    const placement = await prepare(region, settlements, lairs);
    if (placement) {
        await placePrincipalities(placement.map, princes);
        await placeSettlements(placement.map, settlements, placement.occupied);
    }
    const { journal } = await createSettlementsJournal(region, princes, settlements, placement?.map);
    if (!placement) return { journal, unplaced: [] };

    await showPlaces(placement.scene, settlementPlaces(settlements, journal), journal.id, region.geography.mapSize);
    await showBorders(placement.scene, placement.map, princes, lairs, placement.occupied);
    return { journal, unplaced: settlements.filter(({ cell, isRemoved }) => !cell && !isRemoved) };
}

/**
 * Places the lairs that are not on the map yet and writes the journal. Hordes may push settlements away.
 * @param {object} region
 * @param {object[]} lairs - all of the region, including new ones
 * @returns {Promise<{journal: JournalEntry, unplaced: object[]}>}
 */
export async function publishLairs(region, lairs) {
    const settlements = region.settlements.entries;
    const placement = await prepare(region, settlements, lairs);
    let isSettlementMoved = false;
    if (placement) {
        const before = settlements.map(({ cell }) => cell);
        await placeLairs(placement.map, lairs, settlements, placement.occupied);
        isSettlementMoved = settlements.some(({ cell }, i) => cell !== before[i]);
    }

    const written = lairs.filter(({ pageId }) => pageId), added = lairs.filter(({ pageId }) => !pageId);
    const { journal, pages } = await createHazardsJournal(region, added, written.length, placement?.map);
    added.forEach((lair, i) => { lair.pageId = pages[i].id; });
    if (placement && written.length) await updateHazardsJournal(journal, written, placement.map);
    if (!placement) return { journal, unplaced: [] };

    if (isSettlementMoved) {
        const { journal: home } = await createSettlementsJournal(region, region.princes.entries, settlements, placement.map);
        await showPlaces(placement.scene, settlementPlaces(settlements, home), home.id, region.geography.mapSize);
    }
    await showPlaces(placement.scene, lairPlaces(lairs), journal.id, region.geography.mapSize);
    await showBorders(placement.scene, placement.map, region.princes.entries, lairs, placement.occupied);
    return { journal, unplaced: lairs.filter(({ cell, isRemoved }) => !cell && !isRemoved) };
}

/** After Geography made a new map: what was on the old one gets a new place. Ruins do not depend on the land and stay. */
export async function placeAgain(region) {
    const scene = sceneOf(region);
    region.territories.clear();
    await removePlaces(scene, ["settlement", "lair"]);
    for (const entry of [...region.settlements.entries, ...region.hazards.entries]) {
        Object.assign(entry, { cell: null, tileId: null, near: null });
        if (entry.raidingArea) entry.raidingArea.cells = null;
    }
    if (region.settlements.entries.length) {
        const { journal } = await publishSettlements(region, region.settlements.entries);
        region.settlements.journalId = journal.id;
    }
    if (region.hazards.entries.length) {
        const { journal } = await publishLairs(region, region.hazards.entries);
        region.hazards.journalId = journal.id;
    }
}

/** Puts ruins on the map. Their cell is part of the roll, so this does not depend on the option. */
export async function showRuins(region, ruins, journal, pages) {
    await showPlaces(sceneOf(region), ruins.map((ruin, i) => ({
        entry: ruin, kind: "ruin", sign: "ruin", isHidden: true, name: pages[i].name, pageId: pages[i].id,
    })), journal.id, region.geography.mapSize);
}
