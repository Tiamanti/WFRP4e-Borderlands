import { describe, expect, it } from "vitest";
import { inset, outlineOf } from "../../src/generation/map-outline.mjs";

const square = (x, y) => [{ x, y }, { x: x + 10, y }, { x: x + 10, y: y + 10 }, { x, y: y + 10 }];

describe("outlineOf", () => {
    it("leaves out the sides between cells", () => {
        const [loop, ...others] = outlineOf([square(0, 0), square(10, 0)]);
        expect(others).toEqual([]);
        expect(loop).toHaveLength(6);
    });

    it("gives a line per separate part and per hole", () => {
        expect(outlineOf([square(0, 0), square(50, 0)])).toHaveLength(2);
        const around = [0, 10, 20].flatMap(x => [0, 10, 20].map(y => [x, y])).filter(([x, y]) => x !== 10 || y !== 10);
        expect(outlineOf(around.map(([x, y]) => square(x, y)))).toHaveLength(2);
    });
});

describe("inset", () => {
    it("moves the line inside", () => {
        expect(inset(square(0, 0), 1).map(({ x, y }) => [Math.round(x), Math.round(y)])).toEqual([[1, 1], [9, 1], [9, 9], [1, 9]]);
    });
});
