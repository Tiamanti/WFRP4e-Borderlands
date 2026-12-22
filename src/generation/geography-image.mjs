// Foundry side of the illustrated map: gives illustration/map-painter.mjs the geometry of the scene, uploads the
// picture to the world and makes it the scene's background.

import { legendEntries, loadLegendFont } from "../illustration/legend.mjs";
import { paintMap, pictureWidth, requiredTiles } from "../illustration/map-painter.mjs";
import { MODULE_ID, SETTINGS } from "../settings.mjs";
import { cliffPoint, hexColumnOf, riverPoint } from "./geography-scene.mjs";

/** Pixels in the picture per pixel of the scene. Lower for large maps, as many graphics cards stop at MAX_SIDE. */
const RESOLUTION = 2;
const MAX_SIDE = 8192;
const QUALITY = 0.85;

const folder = () => `worlds/${game.world.id}/borderlands`;
const level = scene => scene.initialLevel ?? scene; // Foundry 14 moved the background to levels.

/** The last point of a river can lie on the border of a cell: continue across the edge of the map, or a bit into the swamp. */
function extendMouth(path, points, grid) {
    const { x, y } = path.at(-1);
    if (Number.isInteger(x) && Number.isInteger(y)) return points;
    const isInside = x >= 0 && y >= 0 && x <= grid.width - 1 && y <= grid.height - 1;
    const [from, to] = points.slice(-2), further = isInside ? 0.5 : 2;
    return [...points, { x: to.x + (to.x - from.x) * further, y: to.y + (to.y - from.y) * further }];
}

/** @returns {import("../illustration/map-painter.mjs").MapPicture} */
function pictureOf(scene, { grid, rivers, cliffs }) {
    const isHex = scene.grid.isHexagonal;
    const hasLegend = game.settings.get(MODULE_ID, SETTINGS.mapLegend);
    return {
        legend: hasLegend ? {
            title: scene.name, heading: game.i18n.localize("BORDERLANDS.Legend"),
            entries: legendEntries(grid.cells.values(), { rivers, cliffs }),
        } : null,
        width: scene.width, height: scene.height, cellSize: scene.grid.size,
        shape: isHex ? "hex" : "square", columns: grid.width, rows: grid.height,
        cellAt: (x, y) => grid.cells.get(`${x},${y}`),
        centerOf: (x, y) => scene.grid.getCenterPoint({ i: y, j: isHex ? hexColumnOf(x, y) : x }),
        rivers: rivers.filter(({ path }) => path.length > 1).map(({ path }) => extendMouth(path, path.map(riverPoint(scene)), grid)),
        cliffs: cliffs.filter(({ path }) => path.length > 1).map(({ path }) => path.map(cliffPoint(scene))),
    };
}

async function loadTile(file) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = foundry.utils.getRoute(`modules/${MODULE_ID}/assets/tiles/${file}`);
    await image.decode();
    return [file, image];
}

async function upload(blob, name) {
    const FilePicker = foundry.applications.apps.FilePicker.implementation;
    await FilePicker.browse("data", folder()).catch(() => FilePicker.createDirectory("data", folder()));
    const file = new File([blob], `${name}.${blob.type.split("/")[1]}`, { type: blob.type });
    const { path } = await FilePicker.upload("data", folder(), file, {}, { notify: false });
    if (!path) throw new Error("The map image could not be uploaded.");
    return path;
}

/**
 * Paints the map and uploads it. Throws if any step is not possible.
 * @returns {Promise<{src: string, width: number, hasLegend: boolean}>} the address of the picture, and its width in the scene
 */
export async function createMapImage(scene, { grid, rivers, cliffs }) {
    const picture = pictureOf(scene, { grid, rivers, cliffs });
    const images = new Map(await Promise.all(requiredTiles(picture).map(loadTile)));
    if (picture.legend) await loadLegendFont();

    const canvas = document.createElement("canvas");
    const width = pictureWidth(picture);
    const scale = Math.min(RESOLUTION, MAX_SIDE / width, MAX_SIDE / picture.height);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(picture.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(canvas.width / width, canvas.height / picture.height);
    paintMap(ctx, picture, images);

    // Browsers that cannot write WebP make a PNG instead.
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", QUALITY));
    if (!blob) throw new Error("The browser could not create the map image.");
    const path = await upload(blob, scene.id);
    // A re-run replaces the file. The new address makes every client load it again.
    return { src: `${path}?${Date.now()}`, width, hasLegend: Boolean(picture.legend) };
}

/** Shows the picture on the scene, which gets wider to fit the legend. Redraws the canvas, so do this after creating drawings (see `canvasIdle`). */
export async function showMapImage(scene, { src, width, hasLegend }) {
    // The picture has its own grid lines then.
    if (hasLegend) await scene.update({ width, "grid.alpha": 0 });
    await level(scene).update({ "background.src": src });
    // Only cosmetic, and not possible without a canvas.
    await scene.createThumbnail().then(({ thumb }) => scene.update({ thumb })).catch(err => console.warn("wfrp4e-borderlands |", err));
}

/** Removes a picture made by an earlier run. Leaves a background the GM chose alone. */
export async function clearMapImage(scene) {
    const current = level(scene).background?.src;
    if (current?.includes(`${folder()}/${scene.id}.`)) await level(scene).update({ "background.src": null });
}
