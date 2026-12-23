// Foundry side of settlements, ruins and lairs on the map. Each one is a Tile with an invisible map pin on top, as a
// tile has no label and cannot be clicked. The pin shows the name and opens the journal page, and moves with the tile.

import { princeDisplayName } from "../tables/princes.mjs";
import { BLANK_FILE, PLACE_SIZE, placeFile } from "../tables/tiles.mjs";
import { MODULE_ID } from "../settings.mjs";
import { canvasIdle, hexColumnOf } from "./geography-scene.mjs";
import { inset, outlineOf } from "./map-outline.mjs";
import { keyOf } from "./placement-map.mjs";

const image = file => `modules/${MODULE_ID}/assets/tiles/${file}`;
const BORDER_COLORS = ["#8c1c13", "#1f4e79", "#5b3a86", "#9a5b00", "#0f6b5c", "#7a2e5d", "#4a4a4a", "#6b5a00", "#2f5d1e", "#a03c5a"];
const RAIDING_COLOR = "#3f5b1c";

const offsetOf = (scene, { x, y }) => ({ i: y, j: scene.grid.isHexagonal ? hexColumnOf(x, y) : x });
const centerOf = (scene, cell) => scene.grid.getCenterPoint(offsetOf(scene, cell));

/** The cell a tile lies on, or null if the GM moved it off the map. */
function cellUnder(scene, tile, { width, height }) {
    const { i: y, j } = scene.grid.getOffset({ x: tile.x, y: tile.y });
    const x = scene.grid.isHexagonal ? j - hexColumnOf(0, y) : j;
    return x >= 0 && y >= 0 && x < width && y < height ? { x, y } : null;
}

/**
 * Puts settlements, ruins or lairs on the scene, and sets their `tileId`. Moves the tile of those that have one.
 * @param {Scene} scene
 * @param {{entry: object, kind: string, sign: string, variant?: number, isRotated?: boolean, name: string, isHidden: boolean, pageId: string, anchor?: string}[]} places
 *   `entry` is the settlement, ruin or lair, with its `cell`. `anchor` is a heading on the page
 * @param {string} journalId
 * @param {{width: number, height: number}} mapSize
 */
export async function showPlaces(scene, places, journalId, mapSize) {
    const size = Math.round(scene.grid.size * PLACE_SIZE);
    const tiles = [], notes = [], moved = [];
    for (const { entry, kind, sign, variant, isRotated, name, isHidden, pageId, anchor } of places) {
        if (!entry.cell) continue;
        const center = centerOf(scene, entry.cell), x = Math.round(center.x), y = Math.round(center.y);
        if (entry.tileId) {
            const tile = scene.tiles.get(entry.tileId);
            if (tile && keyOf(cellUnder(scene, tile, mapSize) ?? {}) !== keyOf(entry.cell)) moved.push({ _id: tile.id, x, y });
            continue;
        }
        entry.tileId = foundry.utils.randomID();
        tiles.push({
            _id: entry.tileId, name, x, y, width: size, height: size, hidden: isHidden,
            rotation: isRotated ? Math.floor(Math.random() * 360) : 0,
            texture: { src: image(placeFile(sign, variant)), anchorX: 0.5, anchorY: 0.5 },
            flags: { [MODULE_ID]: { kind } },
        });
        notes.push({
            entryId: journalId, pageId, x, y, text: name, fontSize: 24,
            texture: { src: image(BLANK_FILE) }, iconSize: Math.max(32, Math.round(scene.grid.size * 0.6)),
            flags: { [MODULE_ID]: { kind, tileId: entry.tileId, anchor: anchor ?? null } },
        });
    }
    if (moved.length) await scene.updateEmbeddedDocuments("Tile", moved);
    if (!tiles.length) return;
    await scene.createEmbeddedDocuments("Tile", tiles, { keepId: true });
    await scene.createEmbeddedDocuments("Note", notes);
}

/** Takes over where the GM moved tiles. Entries whose tile was deleted are marked `isRemoved`, and stay off the map. */
export function readMovedPlaces(scene, entries, mapSize) {
    for (const entry of entries) {
        if (!entry.tileId) continue;
        const tile = scene.tiles.get(entry.tileId);
        entry.cell = tile ? cellUnder(scene, tile, mapSize) : null;
        if (!tile) Object.assign(entry, { tileId: null, isRemoved: true });
    }
}

/** Removes the tiles and pins of some kinds. */
export async function removePlaces(scene, kinds) {
    for (const type of ["Note", "Tile"]) {
        const ids = scene.getEmbeddedCollection(type).filter(({ flags }) => kinds.includes(flags[MODULE_ID]?.kind)).map(({ id }) => id);
        if (ids.length) await scene.deleteEmbeddedDocuments(type, ids);
    }
}

function borderDrawings(scene, cells, { color, kind, id, isHidden = false }) {
    const corners = cells.map(cell => scene.grid.getVertices(offsetOf(scene, cell)));
    return outlineOf(corners).map(loop => {
        const line = inset(loop, scene.grid.size * 0.035);
        const x = Math.min(...line.map(p => p.x)), y = Math.min(...line.map(p => p.y));
        return {
            x, y,
            shape: {
                type: "p", points: [...line, line[0]].flatMap(p => [p.x - x, p.y - y]),
                width: Math.max(...line.map(p => p.x)) - x, height: Math.max(...line.map(p => p.y)) - y,
            },
            strokeColor: color, strokeWidth: Math.max(2, Math.round(scene.grid.size * 0.05)), strokeAlpha: 0.85,
            fillType: CONST.DRAWING_FILL_TYPES.NONE, hidden: isHidden,
            flags: { [MODULE_ID]: { kind, owner: id } },
        };
    });
}

function borderLabel(scene, map, cell, text, { color, kind, id, isHidden = false }) {
    const { size } = scene.grid, center = centerOf(scene, cell), width = size * 4, height = size * 0.6;
    // Not over the edge of the map. The scene can be wider, for the legend.
    const right = Math.max(...[0, 1].map(y => centerOf(scene, { x: map.grid.width - 1, y }).x)) + size / 2;
    const x = Math.max(0, Math.min(right - width, center.x - width / 2));
    return {
        x, y: center.y - height / 2, shape: { type: "r", width, height },
        text, fontSize: Math.round(size * 0.3), textColor: color, strokeWidth: 0, fillType: CONST.DRAWING_FILL_TYPES.NONE,
        hidden: isHidden, flags: { [MODULE_ID]: { kind, owner: id, isLabel: true } },
    };
}

/** The cell where a name is least in the way: free, and deep inside. */
function labelCell(map, cells, occupied) {
    const inside = new Set(cells.map(keyOf));
    const outer = map.cells.filter(cell => !inside.has(keyOf(cell)));
    const depth = cell => Math.min(map.nearest(cell, outer), cell.x + 1, cell.y + 1, map.grid.width - cell.x, map.grid.height - cell.y);
    const isTaken = (cell, dx) => occupied.has(keyOf({ x: cell.x + dx, y: cell.y }));
    const score = cell => Math.min(3, depth(cell)) - (isTaken(cell, 0) ? 3 : 0) - (isTaken(cell, -1) ? 1 : 0) - (isTaken(cell, 1) ? 1 : 0);
    return cells.reduce((best, cell) => score(cell) > score(best) ? cell : best);
}

/** Draws the borders of principalities and of raiding areas that are not on the scene yet. Raiding areas only show to the GM. */
export async function showBorders(scene, map, princes, lairs, occupied) {
    const drawn = new Set(scene.drawings.map(({ flags }) => flags[MODULE_ID]?.owner).filter(Boolean));
    const drawings = [];
    const add = (cells, name, look) => drawings.push(...borderDrawings(scene, cells, look), borderLabel(scene, map, labelCell(map, cells, occupied), name, look));

    princes.forEach((prince, i) => {
        const cells = map.cells.filter(cell => map.ownerOf(cell) === prince.actorId);
        if (!cells.length || drawn.has(prince.actorId)) return;
        add(cells, princeDisplayName(prince), { color: BORDER_COLORS[i % BORDER_COLORS.length], kind: "principality", id: prince.actorId });
    });
    for (const { raidingArea, tileId } of lairs) {
        if (!raidingArea?.cells || !tileId || drawn.has(tileId)) continue;
        add(raidingArea.cells, game.i18n.localize("BORDERLANDS.RaidingArea"), { color: RAIDING_COLOR, kind: "raidingArea", id: tileId, isHidden: true });
    }
    if (!drawings.length) return;
    await canvasIdle(); // Foundry shows a text twice if the canvas is still drawing.
    await scene.createEmbeddedDocuments("Drawing", drawings);
}

const pinOf = tile => tile.parent?.notes.find(({ flags }) => flags[MODULE_ID]?.tileId === tile.id);

/** Keeps the pins on their tiles, and lets a pin open its page at a heading. */
export function registerPlaceHooks() {
    Hooks.on("updateTile", (tile, changes, options, userId) => {
        if (userId !== game.user.id || !("x" in changes || "y" in changes)) return;
        pinOf(tile)?.update({ x: tile.x, y: tile.y });
    });
    Hooks.on("deleteTile", (tile, options, userId) => {
        if (userId === game.user.id) pinOf(tile)?.delete();
    });
    // Foundry puts a framed square behind the icon of a pin, which would cover the tile. Only show the frame on hover.
    Hooks.on("refreshNote", note => {
        if (!note.document.flags[MODULE_ID]?.tileId) return;
        note.controlIcon.bg.visible = false;
        note.controlIcon.border.visible = note.hover || note.controlled || note.isPreview;
    });
    Hooks.on("activateNote", (note, options) => {
        const anchor = note.document.flags[MODULE_ID]?.anchor;
        if (anchor) options.anchor = anchor;
    });
}
