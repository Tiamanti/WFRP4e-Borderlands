// Questions the placement rules ask about a generated map. Pure, no Foundry dependency besides `Roll`.

import { allCells, cubeToOffset, neighborsOfCube, offsetToCube, pickRandomCell } from "./geography-grid.mjs";

export const keyOf = ({ x, y }) => `${x},${y}`;

const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

/** The pairs of cells that have a cliff between them. */
function cliffEdges({ type }, cliffs) {
    const edges = new Set();
    const add = (a, b) => edges.add(`${keyOf(a)}|${keyOf(b)}`).add(`${keyOf(b)}|${keyOf(a)}`);
    for (const { path } of cliffs) {
        for (let i = 1; i < path.length; i++) {
            const p = path[i - 1], q = path[i];
            if (type === "hex") {
                // Two neighbouring corners have the two hexes on either side in common.
                const id = cube => `${cube.q},${cube.r}`;
                const shared = p.hexes.filter(cube => q.hexes.some(other => id(other) === id(cube)));
                if (shared.length === 2) add(...shared.map(cubeToOffset));
            } else {
                const x = Math.min(p.x, q.x), y = Math.min(p.y, q.y);
                add({ x, y }, p.x === q.x ? { x: x - 1, y } : { x, y: y - 1 });
            }
        }
    }
    return edges;
}

/**
 * @param {{grid: object, rivers: object[], cliffs: object[]}} map - `region.geography.map`
 * @param {object} [o]
 * @param {Map<string, string>} [o.territories] - owner by cell key
 * @param {{x: number, y: number, menace?: string}[]} [o.ruins]
 */
export function createPlacementMap({ grid, rivers, cliffs }, { territories = new Map(), ruins = [] } = {}) {
    const riverCells = new Set(rivers.flatMap(({ path }) => path.map(keyOf)));
    const walls = cliffEdges(grid, cliffs);
    const isInside = ({ x, y }) => x >= 0 && y >= 0 && x < grid.width && y < grid.height;
    const isHex = grid.type === "hex";
    const cellOf = cell => grid.cells.get(keyOf(cell));
    /** The land itself, also below a special feature. */
    const landOf = cell => {
        const data = cellOf(cell);
        return (data?.kind === "special" ? data.base : data) ?? { terrain: "Plains", vegetation: null };
    };

    const map = {
        grid, territories, ruins, cells: allCells(grid),
        landOf,
        terrainOf: cell => landOf(cell).terrain,
        featureOf: cell => cellOf(cell)?.kind === "special" ? cellOf(cell).terrain : null,
        isRiver: cell => riverCells.has(keyOf(cell)),
        hasCliff: (a, b) => walls.has(`${keyOf(a)}|${keyOf(b)}`),
        ownerOf: cell => territories.get(keyOf(cell)) ?? null,

        /** The cells around a cell, clockwise, also outside the map. */
        ring: ({ x, y }) => isHex
            ? neighborsOfCube(offsetToCube(x, y)).map(cubeToOffset)
            : RING.map(([dx, dy]) => ({ x: x + dx, y: y + dy })),
        /** The cells that share a side with a cell. */
        beside: cell => map.ring(cell).filter(n => isInside(n) && (isHex || n.x === cell.x || n.y === cell.y)),

        /** Distance in squares or hexes, as the book counts it. */
        steps(a, b) {
            if (!isHex) return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
            const p = offsetToCube(a.x, a.y), q = offsetToCube(b.x, b.y);
            return Math.max(Math.abs(p.q - q.q), Math.abs(p.r - q.r), Math.abs(p.s - q.s));
        },
        nearest: (cell, others) => Math.min(Infinity, ...others.map(other => map.steps(cell, other))),

        /** At the border of a principality, on either side. */
        isFrontier: cell => map.beside(cell).some(n => map.ownerOf(n) !== map.ownerOf(cell)),

        /** Open land squeezed between mountains, swamps or cliffs, so that travellers must come through. */
        isPass(cell) {
            const isBlocked = n => isInside(n) && (["Mountains", "Swamps"].includes(map.terrainOf(n)) || map.hasCliff(cell, n));
            if (isBlocked(cell)) return false;
            const around = map.ring(cell).map(isBlocked);
            return around.filter((blocked, i) => blocked && !around.at(i - 1)).length >= 2;
        },

        /** For journals: "Grassy Hills, on a river". */
        describe(cell) {
            const { terrain, vegetation } = landOf(cell);
            const place = map.featureOf(cell) ?? [vegetation, terrain].filter(Boolean).join(" ");
            return `${place}${map.isRiver(cell) ? ", on a river" : ""}`;
        },
    };
    return map;
}

/**
 * The cell with the lowest score. Scores are lists, compared from left to right. Rolls between equal cells.
 * @param {object[]} cells
 * @param {(cell: object) => number[]} score
 */
export async function pickBest(cells, score) {
    let best = null, equal = [];
    for (const cell of cells) {
        const scored = score(cell);
        const difference = best ? scored.map((value, i) => value === best[i] ? 0 : value - best[i]).find(d => d !== 0) ?? 0 : -1;
        if (difference < 0) { best = scored; equal = [cell]; }
        else if (difference === 0) equal.push(cell);
    }
    return pickRandomCell(equal);
}
