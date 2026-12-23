import { existsSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { GEOGRAPHY_TABLE, SPECIAL_FEATURES_TABLE } from "../../src/tables/geography.mjs";
import { MONSTER_TYPE_TABLE } from "../../src/tables/hazards.mjs";
import { BLANK_FILE, PLACE_VARIANTS, TERRAIN_VARIANTS, placeFile, tileFile, washOf } from "../../src/tables/tiles.mjs";

const isThere = (shape, file) => existsSync(new URL(`../../assets/tiles/${shape}/${file}`, import.meta.url));

describe("terrain tiles", () => {
    for (const shape of ["hex", "square"]) {
        it(`has a ${shape} image for every result of Table 1-1`, () => {
            const files = GEOGRAPHY_TABLE.filter(entry => entry?.type === "terrain")
                .flatMap(entry => Array.from({ length: TERRAIN_VARIANTS }, (_, variant) => tileFile(entry, variant)));
            expect([...new Set(files)].filter(file => !isThere(shape, file))).toEqual([]);
        });

        it(`has a ${shape} image for every special feature that fills a cell`, () => {
            const files = SPECIAL_FEATURES_TABLE.filter(entry => entry && entry.placement !== "boundary").map(entry => tileFile({ terrain: entry.feature }));
            expect(files.filter(file => !isThere(shape, file))).toEqual([]);
        });
    }

    it("has a sign for every settlement, ruin and lair", () => {
        const signs = ["town", "village", "homestead"].flatMap(tier => [tier, `${tier}-stronghold`]);
        const files = [...signs, "ruin", ...MONSTER_TYPE_TABLE.map(({ type }) => type.toLowerCase())].flatMap(sign => Array.from({ length: PLACE_VARIANTS[sign] ?? 1 }, (_, variant) => placeFile(sign, variant)));
        expect(new Set(files).size).toBe(files.length);
        expect([...files, BLANK_FILE].filter(file => !isThere(".", file))).toEqual([]);
    });

    it("has a ground color for every result of Table 1-1", () => {
        expect(GEOGRAPHY_TABLE.filter(entry => entry?.type === "terrain" && !washOf(entry))).toEqual([]);
    });
});
