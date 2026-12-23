// The panel next to an illustrated map that explains its symbols. Only lists what is on the map.

import { FEATURE_TILES, TERRAIN_WASH } from "../tables/tiles.mjs";
import { INK, ribbon, seededRandom, smooth, wobble } from "./ink.mjs";

const FONT = "CaslonAntique, \"Modesto Condensed\", serif";

// Sizes in cells.
const MARGIN = 0.45, TITLE = 1.5, ROW = 0.92, COLUMN = 3.5, SWATCH = 0.7;

/**
 * What a map shows, in the order of the tables.
 * @param {Iterable<object>} cells - the generated cells
 * @param {{rivers: object[], cliffs: object[], hasPlaces?: boolean}} o - `hasPlaces` if settlements will be put on the map
 * @returns {{name: string, cell?: object, line?: "river"|"cliff", place?: string}[]}
 */
export function legendEntries(cells, { rivers, cliffs, hasPlaces = false }) {
    const entries = new Map();
    for (const { terrain, vegetation } of cells) {
        const name = vegetation ? `${vegetation} ${terrain}` : terrain;
        if (!entries.has(name)) entries.set(name, { name, cell: { terrain, vegetation } });
    }
    const terrains = Object.keys(TERRAIN_WASH);
    const rank = ({ cell }) => {
        const terrain = terrains.indexOf(cell.terrain);
        if (terrain < 0) return 1000 + FEATURE_TILES.indexOf(cell.terrain);
        return terrain * 10 + Object.keys(TERRAIN_WASH[cell.terrain]).indexOf(cell.vegetation);
    };
    return [
        ...[...entries.values()].sort((a, b) => rank(a) - rank(b)),
        ...rivers.length ? [{ name: "River", line: "river" }] : [],
        ...cliffs.length ? [{ name: "Cliff", line: "cliff" }] : [],
        ...hasPlaces ? [{ name: "Town", place: "town" }, { name: "Village", place: "village" }, { name: "Homestead", place: "homestead" }] : [],
    ];
}

/** Spreads the entries over as many columns as the height of the map requires. */
export function legendLayout(count, { cellSize, height }) {
    const rows = Math.max(1, Math.floor((height / cellSize - 2 * MARGIN - TITLE - 0.2) / ROW));
    const columns = Math.max(1, Math.ceil(count / rows));
    return { rows, columns, width: Math.round((columns * COLUMN + 2 * MARGIN) * cellSize) };
}

/** Loads the font, which the browser otherwise only does once the page shows it. */
export const loadLegendFont = () => document.fonts.load(`20px ${FONT}`).catch(() => {});

function frame(ctx, x, y, width, height, line) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.strokeRect(x, y, width, height);
}

function text(ctx, value, x, y, size, maxWidth, { align = "left", color = INK } = {}) {
    ctx.font = `${size}px ${FONT}`;
    // Smaller instead of squeezed.
    const width = ctx.measureText(value).width;
    if (width > maxWidth) ctx.font = `${size * maxWidth / width}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
}

/**
 * Paints the panel to the right of the map.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} o
 * @param {number} o.x - left edge
 * @param {number} o.height
 * @param {number} o.cellSize
 * @param {string} o.title
 * @param {string} o.heading
 * @param {object[]} o.entries
 * @param {(ctx: CanvasRenderingContext2D, entry: object, size: number) => void} o.paintSwatch - paints a symbol around the origin
 */
export function paintLegend(ctx, { x, height, cellSize, title, heading, entries, paintSwatch }) {
    const { rows, width } = legendLayout(entries.length, { cellSize, height });
    const inset = cellSize * 0.14, middle = x + width / 2, inner = width - 2 * MARGIN * cellSize;

    ctx.fillStyle = "rgba(255, 250, 234, 0.45)";
    ctx.fillRect(x, 0, width, height);
    frame(ctx, x + inset, inset, width - 2 * inset, height - 2 * inset, cellSize * 0.035);
    frame(ctx, x + inset * 1.5, inset * 1.5, width - 3 * inset, height - 3 * inset, cellSize * 0.01);

    text(ctx, title, middle, (MARGIN + 0.35) * cellSize, cellSize * 0.56, inner, { align: "center", color: "#7a1f16" });
    text(ctx, heading, middle, (MARGIN + 0.95) * cellSize, cellSize * 0.3, inner, { align: "center" });
    const rule = [{ x: middle - inner * 0.3, y: 0 }, { x: middle + inner * 0.3, y: 0 }].map(p => ({ ...p, y: (MARGIN + 1.27) * cellSize }));
    ribbon(ctx, wobble(smooth(rule), seededRandom("rule"), cellSize * 0.008), t => cellSize * 0.035 * Math.sin(t * Math.PI), INK);

    entries.forEach((entry, i) => {
        const left = x + (MARGIN + Math.floor(i / rows) * COLUMN) * cellSize, y = (MARGIN + TITLE + (i % rows + 0.5) * ROW) * cellSize;
        ctx.save();
        ctx.translate(left + SWATCH / 2 * cellSize, y);
        paintSwatch(ctx, entry, SWATCH * cellSize);
        ctx.restore();
        text(ctx, entry.name, left + (SWATCH + 0.18) * cellSize, y, cellSize * 0.3, (COLUMN - SWATCH - 0.3) * cellSize);
    });
}
