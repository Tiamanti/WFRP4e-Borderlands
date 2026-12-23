// Welds terrain tiles, rivers and cliffs into one picture of the whole map. Works on any 2D canvas and knows nothing
// about Foundry: generation/geography-image.mjs gives it the geometry of the scene.

import { washOf, placeFile, tileFile, TILE_CELL_SIZE, TERRAIN_VARIANTS, FEATURE_TILES } from "../tables/tiles.mjs";
import { legendLayout, paintLegend } from "./legend.mjs";
import { INK, normals, ribbon, seededRandom, smooth, stroke, tracePath, wobble } from "./ink.mjs";

const RIVER = { bank: "#1c3f6b", water: "#5b9cbd", halo: "243, 236, 218" };

/**
 * @typedef {object} MapPicture
 * @property {number} width - of the map, in pixels of the scene
 * @property {number} height
 * @property {number} cellSize - width of a cell
 * @property {"hex"|"square"} shape
 * @property {number} columns
 * @property {number} rows
 * @property {(x: number, y: number) => object} cellAt - the generated cell
 * @property {(x: number, y: number) => {x: number, y: number}} centerOf - middle of a cell, also for one just outside the map
 * @property {{x: number, y: number}[][]} rivers - in scene pixels, from source to mouth
 * @property {{x: number, y: number}[][]} cliffs
 * @property {{title: string, heading: string, entries: object[]}} [legend] - painted to the right of the map
 */

/** Width of the whole picture: the map and its legend. */
export function pictureWidth({ width, height, cellSize, legend }) {
    return width + (legend ? legendLayout(legend.entries.length, { cellSize, height }).width : 0);
}

/** All cells to paint, row by row. Includes a ring outside the map, so that the art reaches its edges. */
function paintedCells({ columns, rows, cellAt, centerOf }) {
    const clamp = (value, max) => Math.min(Math.max(value, 0), max);
    const cells = [], variants = new Map();
    for (let y = -1; y <= rows; y++) {
        for (let x = -1; x <= columns; x++) {
            const cell = cellAt(clamp(x, columns - 1), clamp(y, rows - 1));
            if (!cell) continue;
            const isOutside = x < 0 || y < 0 || x >= columns || y >= rows;
            const isFeature = FEATURE_TILES.includes(cell.terrain);
            // The land a special feature was placed on.
            const land = isFeature ? cell.base ?? { terrain: "Plains", vegetation: "Grassy" } : cell;
            // Not the same image as to the left or above.
            const used = [variants.get(`${x - 1},${y}`), variants.get(`${x},${y - 1}`)];
            const variant = seededRandom(`${x},${y}`).pick([...Array(TERRAIN_VARIANTS).keys()].filter(v => !used.includes(v)));
            variants.set(`${x},${y}`, variant);
            cells.push({ ...centerOf(x, y), land, feature: isFeature && !isOutside ? cell : null, variant, isDrawn: !isFeature || isOutside });
        }
    }
    return cells;
}

/** The images a map needs, as paths below assets/tiles. */
export function requiredTiles(picture) {
    const files = new Set(["paper.webp"]);
    for (const { land, feature, variant, isDrawn } of paintedCells(picture)) {
        if (isDrawn) files.add(`${picture.shape}/${tileFile(land, variant)}`);
        if (feature) files.add(`${picture.shape}/${tileFile(feature)}`);
    }
    for (const { cell, place } of picture.legend?.entries ?? []) {
        if (cell) files.add(`${picture.shape}/${tileFile(cell)}`);
        if (place) files.add(placeFile(place));
    }
    return [...files];
}

function paintPaper(ctx, picture, paper) {
    ctx.fillStyle = ctx.createPattern(paper, "repeat");
    ctx.fillRect(0, 0, pictureWidth(picture), picture.height);
}

/** The outline of a cell around its middle. */
function cellOutline(shape, cellSize, grow = 0) {
    const half = cellSize / 2 + grow, tall = cellSize / Math.sqrt(3) + grow;
    const corners = shape === "hex"
        ? [[0, -tall], [half, -tall / 2], [half, tall / 2], [0, tall], [-half, tall / 2], [-half, -tall / 2]]
        : [[-half, -half], [half, -half], [half, half], [-half, half]];
    return corners.map(([x, y]) => ({ x, y }));
}

/** Tints the ground of every cell. Painted tiny and then enlarged, which blends the colours of neighbouring cells. */
function paintWash(ctx, { width, height, cellSize, shape }, cells) {
    const small = 5 / cellSize;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * small);
    canvas.height = Math.ceil(height * small);
    const wash = canvas.getContext("2d");
    wash.scale(canvas.width / width, canvas.height / height);
    const outline = cellOutline(shape, cellSize, 1);
    for (const { x, y, land } of cells) {
        tracePath(wash, outline.map(corner => ({ x: x + corner.x, y: y + corner.y })));
        wash.fillStyle = washOf(land) ?? "#ffffff";
        wash.fill();
    }
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, width, height);
    ctx.restore();
}

function paintTile(ctx, { cellSize, shape }, images, file, { x, y }) {
    const image = images.get(`${shape}/${file}`);
    const width = image.width * cellSize / TILE_CELL_SIZE, height = image.height * cellSize / TILE_CELL_SIZE;
    ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
}

function paintRiver(ctx, path, unit, index) {
    const random = seededRandom(`river ${index}`);
    const line = wobble(wobble(smooth(path, 3), random, unit * 0.11, 14), random, unit * 0.02, 4);
    const width = scale => t => unit * scale * (0.15 + 0.85 * Math.min(1, t * 1.8));
    // Bare paper along the banks keeps the river readable where it crosses trees and slopes.
    for (const [extra, alpha] of [[0.13, 0.35], [0.07, 0.8]]) ribbon(ctx, line, t => width(0.075)(t) + unit * extra, `rgba(${RIVER.halo}, ${alpha})`);
    ribbon(ctx, line, width(0.075), RIVER.bank);
    ribbon(ctx, line, t => Math.max(0, width(0.075)(t) - unit * 0.032), RIVER.water);
}

/** A dark edge with short strokes running down on one side. */
function paintCliff(ctx, path, unit, index) {
    const random = seededRandom(`cliff ${index}`);
    const line = wobble(smooth(path, 3), random, unit * 0.03, 6);
    const normal = normals(line);
    // Falls towards the bottom of the map, where its face can be seen.
    const side = normal.reduce((sum, n) => sum + n.y, 0) >= 0 ? 1 : -1;
    const foot = line.map((p, i) => ({ x: p.x + side * normal[i].x * unit * 0.16, y: p.y + side * normal[i].y * unit * 0.16 }));
    tracePath(ctx, [...line, ...foot.toReversed()]);
    ctx.closePath();
    ctx.fillStyle = "rgba(205, 184, 150, 0.9)";
    ctx.fill();
    for (let i = 0; i < line.length; i += 1) {
        const length = unit * random.between(0.08, 0.19);
        const from = line[i], to = { x: from.x + side * normal[i].x * length, y: from.y + side * normal[i].y * length };
        stroke(ctx, random, [from, to], { width: unit * 0.011, color: "#6b5236", unsteady: 0.2 });
    }
    ribbon(ctx, line, t => unit * 0.035 * (0.6 + 0.4 * Math.sin(t * Math.PI)), INK);
}

/** Foundry would draw its grid across the legend too, so with a legend the grid is part of the picture. */
function paintGridLines(ctx, { shape, cellSize }, cells) {
    // Three sides of a hex and two of a square; the neighbours have the others.
    const sides = cellOutline(shape, cellSize).slice(0, shape === "hex" ? 4 : 3);
    ctx.beginPath();
    for (const { x, y } of cells) sides.forEach((corner, i) => i ? ctx.lineTo(x + corner.x, y + corner.y) : ctx.moveTo(x + corner.x, y + corner.y));
    ctx.strokeStyle = "rgba(0, 0, 0, 0.22)";
    ctx.lineWidth = 1;
    ctx.stroke();
}

/** One symbol of the legend, around the origin. */
function paintSwatch(ctx, { shape }, images, { cell, line, place }, size) {
    const outline = cellOutline(shape, size / (shape === "hex" ? 1.1547 : 1));
    ctx.save();
    tracePath(ctx, outline);
    ctx.closePath();
    ctx.clip();
    if (cell) {
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = washOf(cell) ?? washOf({ terrain: "Plains", vegetation: "Grassy" });
        ctx.fillRect(-size, -size, size * 2, size * 2);
        ctx.globalCompositeOperation = "source-over";
        paintTile(ctx, { shape, cellSize: size * 0.88 }, images, tileFile(cell), { x: 0, y: 0 });
    } else if (place) {
        ctx.drawImage(images.get(placeFile(place)), -size / 2, -size / 2, size, size);
    } else {
        const path = [{ x: -size * 0.6, y: size * 0.12 }, { x: -size * 0.15, y: -size * 0.14 }, { x: size * 0.15, y: size * 0.06 }, { x: size * 0.6, y: -size * 0.12 }];
        if (line === "river") paintRiver(ctx, path, size * 1.3, "legend");
        else paintCliff(ctx, path, size * 1.3, "legend");
    }
    ctx.restore();
    tracePath(ctx, outline);
    ctx.closePath();
    ctx.strokeStyle = INK;
    ctx.lineWidth = size * 0.025;
    ctx.stroke();
}

/**
 * Paints the whole map.
 * @param {CanvasRenderingContext2D} ctx - scaled so that one unit is one pixel of the scene
 * @param {MapPicture} picture
 * @param {Map<string, CanvasImageSource>} images - by the paths from `requiredTiles`
 */
export function paintMap(ctx, picture, images) {
    const cells = paintedCells(picture);
    ctx.imageSmoothingQuality = "high";
    paintPaper(ctx, picture, images.get("paper.webp"));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, picture.width, picture.height);
    ctx.clip();
    paintWash(ctx, picture, cells);
    for (const cell of cells) {
        if (cell.isDrawn) paintTile(ctx, picture, images, tileFile(cell.land, cell.variant), cell);
    }
    picture.cliffs.forEach((path, i) => paintCliff(ctx, path, picture.cellSize, i));
    picture.rivers.forEach((path, i) => paintRiver(ctx, path, picture.cellSize, i));
    // Last, so that rivers run behind them.
    for (const cell of cells) {
        if (cell.feature) paintTile(ctx, picture, images, tileFile(cell.feature), cell);
    }
    if (picture.legend) paintGridLines(ctx, picture, cells);
    ctx.restore();
    if (!picture.legend) return;

    paintLegend(ctx, {
        ...picture.legend, x: picture.width, height: picture.height, cellSize: picture.cellSize,
        paintSwatch: (target, entry, size) => paintSwatch(target, picture, images, entry, size),
    });
    ctx.fillStyle = INK;
    ctx.fillRect(picture.width - picture.cellSize * 0.02, 0, picture.cellSize * 0.04, picture.height);
}
