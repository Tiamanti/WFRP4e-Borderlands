// Pen strokes in the style of an engraved map, on a 2D canvas. Shared by the map painter and by tools/tiles, which
// draws the terrain tiles. No Foundry dependency. All randomness is seeded: it only affects how things look, so it
// does not go through `Roll`, and the same map is always drawn the same way.

export const INK = "#3b342c";
export const PAPER = "#f3ecda";

/** A random number generator that repeats the same numbers for the same seed. */
export function seededRandom(seed) {
    let state = 2166136261;
    for (const char of String(seed)) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
    const next = () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
        next,
        between: (min, max) => min + next() * (max - min),
        chance: probability => next() < probability,
        pick: list => list[Math.floor(next() * list.length)],
    };
}

/** Points along a smooth curve through `points`, about `step` apart. */
export function smooth(points, step = 4) {
    if (points.length < 2) return [...points];
    const result = [];
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i - 1] ?? points[i], p1 = points[i], p2 = points[i + 1], p3 = points[i + 2] ?? p2;
        const count = Math.max(1, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) / step));
        for (let k = 0; k < count; k++) {
            const t = k / count, t2 = t * t, t3 = t2 * t;
            const spline = axis => 0.5 * (2 * p1[axis] + (p2[axis] - p0[axis]) * t
                + (2 * p0[axis] - 5 * p1[axis] + 4 * p2[axis] - p3[axis]) * t2
                + (3 * p1[axis] - p0[axis] - 3 * p2[axis] + p3[axis]) * t3);
            result.push({ x: spline("x"), y: spline("y") });
        }
    }
    result.push(points.at(-1));
    return result;
}

/** The unit normal of a line at each of its points. */
export function normals(line) {
    return line.map((_, i) => {
        const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
    });
}

/** Moves the points of a line sideways by slowly changing amounts, as an unsteady hand would. */
export function wobble(line, random, amount, every = 5) {
    const normal = normals(line);
    const offsets = Array.from({ length: Math.ceil(line.length / every) + 2 }, () => random.between(-amount, amount));
    return line.map((point, i) => {
        const at = i / every, k = Math.floor(at), t = at - k;
        const offset = offsets[k] + (offsets[k + 1] - offsets[k]) * t * t * (3 - 2 * t);
        return { x: point.x + normal[i].x * offset, y: point.y + normal[i].y * offset };
    });
}

export function tracePath(ctx, points) {
    ctx.beginPath();
    points.forEach(({ x, y }, i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
}

/**
 * Draws a line whose width changes along the way.
 * @param {number|((t: number) => number)} width - full width, or a function of the position from 0 to 1
 */
export function ribbon(ctx, line, width, color) {
    if (line.length < 2) return;
    const normal = normals(line);
    const half = i => (typeof width === "function" ? width(i / (line.length - 1)) : width) / 2;
    const side = sign => line.map((p, i) => ({ x: p.x + sign * normal[i].x * half(i), y: p.y + sign * normal[i].y * half(i) }));
    tracePath(ctx, [...side(1), ...side(-1).reverse()]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

/** A pen stroke: slightly unsteady, uneven in width, and thin at the ends. */
export function stroke(ctx, random, points, { width = 3, color = INK, unsteady = 0.8, taper = 0.35, curved = true } = {}) {
    const line = wobble(curved ? smooth(points) : points, random, unsteady);
    const phase = random.between(0, 6), waves = random.between(4, 9);
    ribbon(ctx, line, t => {
        const end = taper ? Math.min(1, Math.min(t, 1 - t) / taper + 0.3) : 1;
        return width * end * (0.85 + 0.25 * Math.sin(phase + t * waves));
    }, color);
}

/** The outline of an uneven round shape. */
export function blob(random, x, y, width, height, { points = 9, uneven = 0.12 } = {}) {
    const corners = Array.from({ length: points }, (_, i) => {
        const angle = i / points * Math.PI * 2, r = 1 + random.between(-uneven, uneven);
        return { x: x + Math.cos(angle) * width / 2 * r, y: y + Math.sin(angle) * height / 2 * r };
    });
    return smooth([...corners, corners[0]], 3);
}
