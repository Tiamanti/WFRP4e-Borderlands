// Draws every terrain tile into assets/tiles. Run with `npm run tiles` after changing art.mjs or tables/tiles.mjs.

import { mkdir, rm, writeFile } from "node:fs/promises";
import { FEATURE_TILES, TERRAIN_VARIANTS, TERRAIN_WASH, TILE_CELL_SIZE, tileFile } from "../../src/tables/tiles.mjs";
import { ORIGIN, openPage } from "./browser.mjs";

const OUT = new URL("../../assets/tiles/", import.meta.url);

const tiles = [];
for (const shape of ["hex", "square"]) {
    for (const [terrain, washes] of Object.entries(TERRAIN_WASH)) {
        for (const vegetation of Object.keys(washes)) {
            for (let variant = 0; variant < TERRAIN_VARIANTS; variant++) tiles.push({ shape, terrain, vegetation, variant });
        }
    }
    for (const terrain of FEATURE_TILES) tiles.push({ shape, terrain, vegetation: null, variant: 0 });
}

const { page, close } = await openPage();
const render = (kind, data) => page.evaluate(async ({ origin, kind, data, size }) => {
    const art = await import(`${origin}tools/tiles/art.mjs`);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (kind === "paper") art.drawPaper(ctx, size);
    else {
        ctx.translate(size / 2, size / 2);
        art.drawTile(ctx, data);
    }
    return canvas.toDataURL("image/webp", kind === "paper" ? 0.8 : 0.85).split(",")[1];
}, { origin: ORIGIN, kind, data, size: kind === "paper" ? 512 : TILE_CELL_SIZE * 2 });

await rm(OUT, { recursive: true, force: true });
for (const shape of ["hex", "square"]) await mkdir(new URL(`${shape}/`, OUT), { recursive: true });
let bytes = 0;
const save = async (name, base64) => {
    const data = Buffer.from(base64, "base64");
    bytes += data.length;
    await writeFile(new URL(name, OUT), data);
};
await save("paper.webp", await render("paper"));
for (const tile of tiles) await save(`${tile.shape}/${tileFile(tile, tile.variant)}`, await render("tile", tile));
await close();
console.log(`${tiles.length + 1} images, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
