import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPlacementMap, pickBest } from "../../src/generation/placement-map.mjs";
import { mapOf, rollSeeded } from "../helpers/random-region.mjs";

const { Roll } = globalThis;
beforeAll(() => rollSeeded("placement-map"));
afterAll(() => { globalThis.Roll = Roll; });

describe("createPlacementMap", () => {
    it("counts steps like the book: diagonals are one square, and hexes are hexes", () => {
        expect(createPlacementMap(mapOf(["ppp", "ppp", "ppp"])).steps({ x: 0, y: 0 }, { x: 2, y: 1 })).toBe(2);
        const hex = createPlacementMap(mapOf(["pppp", "pppp", "pppp"], { type: "hex" }));
        expect(hex.steps({ x: 0, y: 0 }, { x: 0, y: 2 })).toBe(2);
        expect(hex.beside({ x: 1, y: 1 })).toHaveLength(6);
    });

    it("knows the land below a special feature", () => {
        const map = createPlacementMap(mapOf(["T"]));
        expect([map.featureOf({ x: 0, y: 0 }), map.terrainOf({ x: 0, y: 0 })]).toEqual(["Tor", "Hills"]);
    });

    it("finds a pass between two mountains, but not at the foot of one", () => {
        const map = createPlacementMap(mapOf(["pmp", "ppp", "pmp"]));
        expect(map.isPass({ x: 1, y: 1 })).toBe(true);
        expect(createPlacementMap(mapOf(["mmm", "ppp", "ppp"])).isPass({ x: 1, y: 1 })).toBe(false);
    });

    it("knows which cells a cliff separates", () => {
        const map = createPlacementMap(mapOf(["pp", "pp"], { cliffs: [[{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }]] }));
        expect(map.hasCliff({ x: 0, y: 0 }, { x: 1, y: 0 })).toBe(true);
        expect(map.hasCliff({ x: 1, y: 1 }, { x: 1, y: 0 })).toBe(true);
        expect(map.hasCliff({ x: 0, y: 1 }, { x: 1, y: 1 })).toBe(false);
    });

    it("describes a cell for the journal", () => {
        const map = createPlacementMap(mapOf(["PT"], { rivers: [[{ x: 0, y: 0 }]] }));
        expect(map.describe({ x: 0, y: 0 })).toBe("Forested Plains, on a river");
        expect(map.describe({ x: 1, y: 0 })).toBe("Tor");
    });
});

describe("pickBest", () => {
    it("compares scores from left to right", async () => {
        const cells = [{ x: 0, score: [1, 0] }, { x: 1, score: [0, 5] }, { x: 2, score: [0, 7] }];
        expect((await pickBest(cells, ({ score }) => score)).x).toBe(1);
    });

    it("treats equal infinities as equal, and returns null without cells", async () => {
        expect(await pickBest([{ x: 0 }], () => [-Infinity, 1])).toEqual({ x: 0 });
        expect((await pickBest([{ x: 0, s: 2 }, { x: 1, s: 1 }], ({ s }) => [Infinity, s])).x).toBe(1);
        expect(await pickBest([], () => [0])).toBeNull();
    });
});
