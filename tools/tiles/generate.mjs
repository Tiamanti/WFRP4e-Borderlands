// Draws every terrain tile into assets/tiles. Run with `npm run tiles` after changing art.mjs or tables/tiles.mjs.

import { mkdir, rm, writeFile } from "node:fs/promises";
import { BLANK_FILE, FEATURE_TILES, PLACE_SIZE, PLACE_VARIANTS, TERRAIN_VARIANTS, TERRAIN_WASH, TILE_CELL_SIZE, placeFile, tileFile } from "../../src/tables/tiles.mjs";
import { ORIGIN, openPage } from "./browser.mjs";
import { PLACES } from "./places.mjs";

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
    const { drawPlace } = await import(`${origin}tools/tiles/places.mjs`);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (kind === "paper") art.drawPaper(ctx, size);
    else if (kind === "place") {
        if (data) drawPlace(ctx, data);
    } else {
        ctx.translate(size / 2, size / 2);
        art.drawTile(ctx, data);
    }
    return canvas.toDataURL("image/webp", kind === "paper" ? 0.8 : 0.85).split(",")[1];
}, { origin: ORIGIN, kind, data, size: { paper: 512, place: TILE_CELL_SIZE * PLACE_SIZE }[kind] ?? TILE_CELL_SIZE * 2 });

await rm(OUT, { recursive: true, force: true });
for (const folder of ["hex", "square", "places"]) await mkdir(new URL(`${folder}/`, OUT), { recursive: true });
let bytes = 0;
const save = async (name, base64) => {
    const data = Buffer.from(base64, "base64");
    bytes += data.length;
    await writeFile(new URL(name, OUT), data);
};
await save("paper.webp", await render("paper"));
for (const tile of tiles) await save(`${tile.shape}/${tileFile(tile, tile.variant)}`, await render("tile", tile));
const places = Object.keys(PLACES).flatMap(name => Array.from({ length: PLACE_VARIANTS[name] ?? 1 }, (_, variant) => ({ name, variant })));
for (const place of places) await save(placeFile(place.name, place.variant), await render("place", place));
await save(BLANK_FILE, await render("place", null));
await close();
console.log(`${tiles.length + places.length + 2} images, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
