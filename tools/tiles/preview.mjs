// Paints a random region, to judge the tiles without starting Foundry:
//   node tools/tiles/preview.mjs [out.webp] [hex|square] [columns] [rows]

import { writeFile } from "node:fs/promises";
import { ORIGIN, openPage } from "./browser.mjs";

const [out = "preview.webp", shape = "hex", columns = "20", rows = "20"] = process.argv.slice(2);

globalThis.Roll = class {
    constructor(formula) { this.formula = formula; }
    async evaluate() {
        const rolled = this.formula.replace(/(\d+)d(\d+)/g, (_, n, faces) =>
            Array.from({ length: Number(n) }, () => 1 + Math.floor(Math.random() * faces)).reduce((a, b) => a + b, 0));
        return { total: Function(`return ${rolled}`)() };
    }
};
const { rollGeographyBatch } = await import("../../src/generation/geography.mjs");
const { placeTerrainRolls } = await import("../../src/generation/geography-terrain.mjs");
const { placeRivers } = await import("../../src/generation/geography-rivers.mjs");
const { placeIsolatedMountains, placeSpecialFeatures } = await import("../../src/generation/geography-features.mjs");
const { cubeToOffset } = await import("../../src/generation/geography-grid.mjs");

const size = { width: Number(columns), height: Number(rows) };
const { log } = await rollGeographyBatch({ ...size, banLargeRegions: true });
const of = type => log.filter(entry => entry.type === type);
const { grid, regions } = await placeTerrainRolls(of("terrain"), { ...size, type: shape });
await placeIsolatedMountains(of("special"), grid);
const { rivers } = await placeRivers(of("river"), grid, regions);
const { cliffs } = await placeSpecialFeatures(of("special").filter(roll => roll.feature !== "Isolated Mountain"), grid, regions, rivers);

const { page, close } = await openPage();
const base64 = await page.evaluate(async ({ origin, shape, size, cells, rivers, cliffs }) => {
    const { paintMap, pictureWidth, requiredTiles } = await import(`${origin}src/illustration/map-painter.mjs`);
    const { legendEntries } = await import(`${origin}src/illustration/legend.mjs`);
    const S = 100, step = shape === "hex" ? S * Math.sqrt(3) / 2 : S, top = shape === "hex" ? S / Math.sqrt(3) : S / 2;
    const centerOf = (x, y) => ({ x: (x + 0.5 + (shape === "hex" && y % 2 === 0 ? 0.5 : 0)) * S, y: top + y * step });
    const byKey = new Map(cells);
    const picture = {
        width: (size.width + (shape === "hex" ? 0.5 : 0)) * S, height: top * 2 + (size.height - 1) * step,
        cellSize: S, shape, columns: size.width, rows: size.height, centerOf,
        cellAt: (x, y) => byKey.get(`${x},${y}`),
        legend: { title: "The Howling Hills", heading: "Legend", entries: legendEntries(byKey.values(), { rivers, cliffs }) },
        rivers: rivers.map(path => path.map(p => centerOf(p.x, Math.round(p.y)))),
        cliffs: cliffs.map(path => path.map(c => {
            if (shape === "square") return { x: c.x * S, y: c.y * S };
            const points = c.map(o => centerOf(o.x, o.y));
            return { x: points.reduce((s, p) => s + p.x, 0) / 3, y: points.reduce((s, p) => s + p.y, 0) / 3 };
        })),
    };
    const images = new Map(await Promise.all(requiredTiles(picture).map(async file => {
        const image = new Image();
        image.src = `${origin}assets/tiles/${file}`;
        await image.decode();
        return [file, image];
    })));
    const canvas = document.createElement("canvas");
    canvas.width = pictureWidth(picture) * 2; canvas.height = picture.height * 2;
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);
    const start = performance.now();
    paintMap(ctx, picture, images);
    const url = canvas.toDataURL("image/webp", 0.85);
    console.log(`${images.size} tiles, ${Math.round(performance.now() - start)} ms`);
    return url.split(",")[1];
}, {
    origin: ORIGIN, shape, size, cells: [...grid.cells], rivers: rivers.map(river => river.path),
    cliffs: cliffs.map(cliff => cliff.path.map(point => point.hexes ? point.hexes.map(cubeToOffset) : point)),
});
await close();
await writeFile(out, Buffer.from(base64, "base64"));
console.log(`${out}: ${(base64.length * 0.75 / 1024 / 1024).toFixed(1)} MB; features: ${of("special").map(s => s.feature).join(", ")}`);
