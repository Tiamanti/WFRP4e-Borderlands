// Borders around groups of cells. Pure geometry.

const id = ({ x, y }) => `${Math.round(x)},${Math.round(y)}`;

/**
 * The outlines of a group of cells: one closed line per connected part, and per hole.
 * @param {{x: number, y: number}[][]} polygons - the corners of each cell, all in the same direction
 * @returns {{x: number, y: number}[][]}
 */
export function outlineOf(polygons) {
    const edges = new Map();
    for (const corners of polygons) {
        corners.forEach((from, i) => {
            const to = corners[(i + 1) % corners.length];
            // A side between two cells of the group is there twice, in opposite directions.
            if (!edges.delete(`${id(to)}|${id(from)}`)) edges.set(`${id(from)}|${id(to)}`, { from, to });
        });
    }
    const starts = new Map();
    for (const edge of edges.values()) {
        if (!starts.has(id(edge.from))) starts.set(id(edge.from), []);
        starts.get(id(edge.from)).push(edge);
    }
    const loops = [];
    for (const first of edges.values()) {
        const loop = [];
        let edge = first;
        while (edge && !edge.isUsed) {
            edge.isUsed = true;
            loop.push(edge.from);
            edge = starts.get(id(edge.to))?.find(next => !next.isUsed);
        }
        if (loop.length > 2) loops.push(loop);
    }
    return loops;
}

/** Moves a closed line towards the inside of its group of cells, so that two neighbours' borders lie next to each other. */
export function inset(loop, distance) {
    const normal = (a, b) => {
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
    };
    return loop.map((point, i) => {
        const m = normal(loop.at(i - 1), point), n = normal(point, loop[(i + 1) % loop.length]);
        const scale = distance / Math.max(0.3, 1 + m.x * n.x + m.y * n.y);
        return { x: point.x + (m.x + n.x) * scale, y: point.y + (m.y + n.y) * scale };
    });
}
