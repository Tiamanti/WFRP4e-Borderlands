import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { rollGeographyBatch } from "../../src/generation/geography.mjs";
import { placeIsolatedMountains, placeSpecialFeatures } from "../../src/generation/geography-features.mjs";
import { placeRivers } from "../../src/generation/geography-rivers.mjs";
import { placeTerrainRolls } from "../../src/generation/geography-terrain.mjs";
import { rollLairs } from "../../src/generation/hazards.mjs";
import { behaviourOf, placeLairs } from "../../src/generation/lair-placement.mjs";
import { createPlacementMap, keyOf } from "../../src/generation/placement-map.mjs";
import { placePrincipalities } from "../../src/generation/principalities.mjs";
import { rollPrinces } from "../../src/generation/princes.mjs";
import { placeForFeatures, placeSettlements } from "../../src/generation/settlement-placement.mjs";
import { rollOwnerSettlements } from "../../src/generation/settlements.mjs";
import { MAX_CLAIMED, NO_LAIR, UNINHABITABLE } from "../../src/tables/placement.mjs";
import { CRAFTS_TABLE, RESOURCES_TABLE } from "../../src/tables/settlements.mjs";
import { mapOf, rollSeeded } from "../helpers/random-region.mjs";

const { Roll } = globalThis;
beforeEach(({ task }) => rollSeeded(task.name));
afterAll(() => { globalThis.Roll = Roll; });

const settlement = (tier, { ownerId = null, features = [], cell = null } = {}) => ({ tier, ownerId, features, cell });
const feature = type => ({ type });
const resource = detail => ({ type: "EconomicResource", kind: "Resource", detail });

async function settle(rows, settlements, { owned = false, ruins, ...lines } = {}) {
    const map = createPlacementMap(mapOf(rows, lines), { ruins });
    if (owned) for (const cell of map.cells) map.territories.set(keyOf(cell), "prince");
    const occupied = new Set(settlements.filter(({ cell }) => cell).map(({ cell }) => keyOf(cell)));
    await placeSettlements(map, settlements, occupied);
    return settlements.map(({ cell }) => cell && [cell.x, cell.y]);
}

describe("placeSettlements", () => {
    const town = () => settlement("town", { ownerId: "prince" });
    const river = [[{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }]];

    it("puts a town in a Fertile Valley, else on a Tor, else by a river in plains, else by a river in hills", async () => {
        expect(await settle(["hTp", "hpp", "ppV"], [town()], { owned: true, rivers: river })).toEqual([[2, 2]]);
        expect(await settle(["hTp", "hpp", "ppp"], [town()], { owned: true, rivers: river })).toEqual([[1, 0]]);
        expect(await settle(["hhp", "hhp", "ppp"], [town()], { owned: true, rivers: river })).toEqual([[2, 1]]);
        expect(await settle(["ppp", "mhm", "ppp"], [town()], { owned: true, rivers: river })).toEqual([[1, 1]]);
    });

    it("gives villages what the town left", async () => {
        expect(await settle(["ppppp", "pVppp", "ppppT"], [settlement("village", { ownerId: "prince" }), town()], { owned: true })).toEqual([[4, 2], [1, 1]]);
    });

    it("keeps villages apart if there is room", async () => {
        const [first, second] = await settle(["ppppp"], [settlement("village"), settlement("village")]);
        expect(Math.abs(first[0] - second[0])).toBeGreaterThan(1);
    });

    it("gives homesteads the same places as villages, after them", async () => {
        const homestead = () => settlement("homestead");
        expect(await settle(["mpp", "pVp", "ppT"], [homestead(), settlement("village"), homestead()])).toEqual([[2, 2], [1, 1], expect.anything()]);
        expect(await settle(["mmm", "mpm", "mmm"], [homestead()])).toEqual([[1, 1]]);
    });

    it("keeps homesteads two squares away from every settlement if there is room", async () => {
        const homes = await settle(["ppppppp"], [settlement("village", { cell: { x: 0, y: 0 } }), settlement("homestead"), settlement("homestead")]);
        const columns = homes.map(([x]) => x).sort((a, b) => a - b);
        expect(columns[1] - columns[0]).toBeGreaterThanOrEqual(2);
        expect(columns[2] - columns[1]).toBeGreaterThanOrEqual(2);
        expect(await settle(["pp"], [settlement("village", { cell: { x: 0, y: 0 } }), settlement("homestead")])).toEqual([[0, 0], [1, 0]]);
    });

    it("puts a mine in the hills, a carpenter in a forest, and a chokepoint in a pass", async () => {
        expect(await settle(["ppp", "pph", "ppp"], [settlement("village", { features: [resource("Mine, tin")] })])).toEqual([[2, 1]]);
        expect(await settle(["ppp", "Ppp", "ppp"], [settlement("village", { features: [resource("Carpenter")] })])).toEqual([[0, 1]]);
        const [[x, y]] = await settle(["pppmppp", "ppppppp", "pppmppp"], [settlement("village", { features: [feature("Chokepoint")] })]);
        expect([y, Math.abs(x - 3) <= 1]).toEqual([1, true]);
    });

    it("leaves out who does not fit, lives on no volcano, and never moves who is there", async () => {
        const old = settlement("village", { cell: { x: 0, y: 0 } });
        expect(await settle(["ppO"], [old, settlement("village"), settlement("village")])).toEqual([[0, 0], [1, 0], null]);
    });

    it("does not bring back what the GM deleted", async () => {
        expect(await settle(["pp"], [{ ...settlement("village"), isRemoved: true }])).toEqual([null]);
    });

    it("knows names that exist in the tables", () => {
        const details = [...RESOURCES_TABLE.map(r => r.resource), ...CRAFTS_TABLE.map(c => c.craft)];
        const placed = details.filter(detail => placeForFeatures(settlement("village", { features: [resource(detail)] })));
        expect(placed.length).toBeGreaterThanOrEqual(18);
        for (const type of ["Chokepoint", "Stronghold", "Cultists", "Templars", "Witch", "Wizard"]) {
            expect(placeForFeatures(settlement("village", { features: [feature(type)] }))).toBeTruthy();
        }
    });
});

describe("placeLairs", () => {
    const wide = Array(9).fill("ppppppppp");
    const monster = (attitude, name = "Griffon") => ({ type: "Monster", monster: name, attitude });

    async function den(rows, lairs, settlements = [], ruins = []) {
        const map = createPlacementMap(mapOf(rows), { ruins });
        const occupied = new Set([...settlements.map(({ cell }) => cell), ...ruins].map(keyOf));
        await placeLairs(map, lairs, settlements, occupied);
        return { map, lairs };
    }

    it("puts raiders 3-4 squares from a community, and tribute takers 1-2", async () => {
        const village = settlement("village", { cell: { x: 0, y: 0 } });
        const { map, lairs: [raider, taker] } = await den(wide, [monster("Raider"), monster("Tribute")], [village]);
        expect([3, 4]).toContain(map.steps(raider.cell, village.cell));
        expect([1, 2]).toContain(map.steps(taker.cell, village.cell));
        expect([raider.near, taker.near]).toEqual([village, village]);
    });

    it("ties a tribute taker to the settlement that suffers from a monster", async () => {
        const afflicted = settlement("homestead", { cell: { x: 8, y: 8 }, features: [feature("Monster")] });
        const { lairs: [lair] } = await den(wide, [monster("Tribute")], [settlement("village", { cell: { x: 0, y: 0 } }), afflicted]);
        expect(lair.near).toBe(afflicted);
    });

    it("never ties a lair to a prince's town", async () => {
        const { lairs: [lair] } = await den(wide, [monster("Raider")], [settlement("town", { ownerId: "prince", cell: { x: 4, y: 4 } })]);
        expect(lair.near).toBeNull();
    });

    it("hides reclusive monsters in difficult terrain away from people", async () => {
        const rows = ["mpppppppm", ...Array(7).fill("ppppppppp"), "ppppppppp"];
        const { lairs: [lair] } = await den(rows, [monster("Reclusive")], [settlement("village", { cell: { x: 1, y: 1 } })]);
        expect(lair.cell).toEqual({ x: 8, y: 0 });
    });

    it("puts the Undead next to a ruin, best a haunted one", async () => {
        const ruins = [{ x: 0, y: 0, menace: "Plague" }, { x: 8, y: 8, menace: "Undead" }];
        const { map, lairs: [lair] } = await den(wide, [{ type: "Undead", undeadClass: "Lone Menace" }], [], ruins);
        expect(map.steps(lair.cell, ruins[1])).toBe(1);
    });

    it("gives a horde land that belongs to nobody, and moves settlements out of it", async () => {
        const map = createPlacementMap(mapOf(wide));
        for (const cell of map.cells) if (cell.x < 4) map.territories.set(keyOf(cell), "prince");
        const villages = [6, 7].flatMap(x => [3, 4, 5].map(y => settlement("village", { cell: { x, y } })));
        const horde = { type: "Greenskin", total: 1500, raidingArea: { feature: "Caves", size: 20, sizeUnit: "squares" } };
        await placeLairs(map, [horde], villages, new Set(villages.map(({ cell }) => keyOf(cell))));

        const area = horde.raidingArea.cells.map(keyOf);
        expect(area).toHaveLength(20);
        expect(horde.raidingArea.cells.every(cell => !map.ownerOf(cell))).toBe(true);
        expect(villages.filter(({ cell }) => area.includes(keyOf(cell)))).toEqual([]);
        expect(new Set([horde, ...villages].map(({ cell }) => keyOf(cell))).size).toBe(7);
    });
});

/** A complete region, rolled like in the wizard. */
async function rollRegion(seed, { width, height, type }) {
    rollSeeded(seed);
    const { log } = await rollGeographyBatch({ width, height });
    const of = kind => log.filter(entry => entry.type === kind);
    const { grid, regions } = await placeTerrainRolls(of("terrain"), { width, height, type });
    await placeIsolatedMountains(of("special"), grid);
    const { rivers } = await placeRivers(of("river"), grid, regions);
    const { cliffs } = await placeSpecialFeatures(of("special").filter(roll => roll.feature !== "Isolated Mountain"), grid, regions, rivers);

    const princes = (await rollPrinces({})).map((prince, i) => ({ ...prince, actorId: `prince${i}` }));
    const map = createPlacementMap({ grid, rivers, cliffs }, { ruins: [{ x: 2, y: 2, menace: "Undead" }] });
    await placePrincipalities(map, princes);
    const settlements = [];
    for (const { actorId, principalitySize } of princes) settlements.push(...await rollOwnerSettlements(actorId, principalitySize));
    settlements.push(...await rollOwnerSettlements(null, null));
    const occupied = new Set(["2,2"]);
    await placeSettlements(map, settlements, occupied);
    const lairs = await rollLairs("many");
    await placeLairs(map, lairs, settlements, occupied);
    return { map, princes, settlements, lairs };
}

describe("a random region", () => {
    for (const type of ["square", "hex"]) {
        for (const [width, height] of [[20, 20], [10, 8], [5, 5]]) {
            it(`follows the rules on ${width}x${height} ${type} maps`, async () => {
                for (let i = 0; i < 25; i++) {
                    const { map, princes, settlements, lairs } = await rollRegion(`${type}-${width}-${i}`, { width, height, type });
                    const placed = [...settlements, ...lairs].filter(({ cell }) => cell);
                    expect(new Set(placed.map(({ cell }) => keyOf(cell))).size).toBe(placed.length);
                    expect(placed.some(({ cell }) => keyOf(cell) === "2,2")).toBe(false);
                    expect(map.territories.size).toBeLessThanOrEqual(Math.max(map.cells.length * MAX_CLAIMED + princes.length, princes.length));

                    for (const { cell, ownerId } of settlements.filter(({ cell }) => cell)) {
                        expect(map.ownerOf(cell)).toBe(ownerId);
                        expect(UNINHABITABLE.has(map.featureOf(cell))).toBe(false);
                    }
                    for (const lair of lairs.filter(({ cell }) => cell)) {
                        expect(NO_LAIR.has(map.featureOf(lair.cell))).toBe(false);
                        if (lair.near) expect(["raider", "ruler", "tribute", "horde"]).toContain(behaviourOf(lair));
                    }
                    // Every principality is one piece.
                    for (const { actorId } of princes) {
                        const cells = map.cells.filter(cell => map.ownerOf(cell) === actorId);
                        if (!cells.length) continue;
                        const reached = new Set([keyOf(cells[0])]), queue = [cells[0]];
                        while (queue.length) {
                            for (const next of map.beside(queue.pop())) {
                                if (map.ownerOf(next) !== actorId || reached.has(keyOf(next))) continue;
                                reached.add(keyOf(next));
                                queue.push(next);
                            }
                        }
                        expect(reached.size).toBe(cells.length);
                    }
                }
            });
        }
    }
});
