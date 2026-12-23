import { describe, it, expect } from "vitest";
import { legendEntries, legendLayout } from "../../src/illustration/legend.mjs";
import { GEOGRAPHY_TABLE, SPECIAL_FEATURES_TABLE } from "../../src/tables/geography.mjs";

const none = { rivers: [], cliffs: [] };
const names = entries => entries.map(entry => entry.name);

describe("legendEntries", () => {
    it("lists every kind of cell once, terrain in table order before special features", () => {
        const cells = [
            { terrain: "Tor", vegetation: null },
            { terrain: "Swamps", vegetation: "Forested" },
            { terrain: "Hills", vegetation: "Grassy" },
            { terrain: "Plains", vegetation: "Grassy" },
            { terrain: "Hills", vegetation: "Grassy" },
        ];
        expect(names(legendEntries(cells, none))).toEqual(["Grassy Plains", "Grassy Hills", "Forested Swamps", "Tor"]);
    });

    it("lists rivers and cliffs only if the map has any", () => {
        const cells = [{ terrain: "Plains", vegetation: "Grassy" }];
        expect(names(legendEntries(cells, none))).toEqual(["Grassy Plains"]);
        expect(names(legendEntries(cells, { rivers: [{}], cliffs: [{}] }))).toEqual(["Grassy Plains", "River", "Cliff"]);
    });

    it("lists settlements if they will be on the map, never lairs", () => {
        const entries = legendEntries([{ terrain: "Plains", vegetation: "Grassy" }], { ...none, hasPlaces: true });
        expect(names(entries)).toEqual(["Grassy Plains", "Town", "Village", "Homestead"]);
    });

    it("has a place for every result of the tables", () => {
        const terrains = GEOGRAPHY_TABLE.filter(entry => entry?.type === "terrain");
        const features = SPECIAL_FEATURES_TABLE.filter(entry => entry && entry.placement !== "boundary").map(entry => ({ terrain: entry.feature, vegetation: null }));
        const entries = legendEntries([...features, ...terrains], none);
        const firstFeature = entries.findIndex(({ cell }) => !cell.vegetation && features.some(({ terrain }) => terrain === cell.terrain));
        expect(firstFeature).toBe(entries.length - new Set(features.map(({ terrain }) => terrain)).size);
    });
});

describe("legendLayout", () => {
    it("uses one column when everything fits", () => {
        expect(legendLayout(10, { cellSize: 100, height: 2000 }).columns).toBe(1);
    });

    it("gets wider instead of taller on a low map", () => {
        const one = legendLayout(3, { cellSize: 100, height: 800 }), more = legendLayout(20, { cellSize: 100, height: 800 });
        expect(more.columns * more.rows).toBeGreaterThanOrEqual(20);
        expect(more.width).toBeGreaterThan(one.width);
    });

    it("still has a row on a tiny map", () => {
        expect(legendLayout(4, { cellSize: 100, height: 100 })).toMatchObject({ rows: 1, columns: 4 });
    });
});
