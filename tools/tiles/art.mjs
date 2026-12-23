// The terrain tiles, drawn in ink. Coordinates are pixels from the centre of the cell, which is CELL wide.
//
// What makes the tiles join without visible borders:
// - Small marks (trees, tufts, dashes) sit on a loose lattice that continues in the neighbouring cells.
// - Nothing is cut off at the edge of the cell. Large shapes reach over it, and hide what is behind them.
// - The map is painted from top to bottom, so a shape's base may only touch the cells next to it.

import { INK, PAPER, blob, ribbon, seededRandom, smooth, stroke, tracePath, wobble } from "../../src/illustration/ink.mjs";
import { TILE_CELL_SIZE as CELL } from "../../src/tables/tiles.mjs";

const GREEN = "#2f4127", LEAF = "#dfe6c6", LEAF_SHADE = "#9fb088";
const BLUE = "#22507f", WATER = "#8fc0cb";
const EARTH = "#7a5a3a", OCHRE = "#e9cfa6", LAVA = "#b5402a";

const ROW = { hex: CELL * Math.sqrt(3) / 2, square: CELL };

function inCell(shape, x, y) {
    // Points on a shared edge must belong to exactly one of the cells.
    x += 0.013; y += 0.017;
    if (shape === "square") return Math.abs(x) <= CELL / 2 && Math.abs(y) <= CELL / 2;
    return Math.abs(x) <= CELL / 2 && Math.abs(y) + Math.abs(x) / Math.sqrt(3) <= CELL / Math.sqrt(3);
}

/** Loosely spaced points in the cell, from top to bottom. `columns` and `rows` (per cell) must be even. */
function scatter(random, shape, columns, rows, { jitter = 0.35, keep = 1 } = {}) {
    const dx = CELL / columns, dy = ROW[shape] / rows, points = [];
    for (let row = -rows; row <= rows; row++) {
        for (let column = -columns; column <= columns; column++) {
            const x = (column + (row % 2 ? 0.5 : 0)) * dx, y = row * dy;
            if (!inCell(shape, x, y) || !random.chance(keep)) continue;
            points.push({ x: x + random.between(-jitter, jitter) * dx, y: y + random.between(-jitter, jitter) * dy });
        }
    }
    return points.sort((a, b) => a.y - b.y);
}

function fill(ctx, points, style) {
    tracePath(ctx, points);
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
}

/* ---- Small marks ---- */

function dash(ctx, random, { x, y }, { color = INK, length = 8, width = 1.8 } = {}) {
    const l = length * random.between(0.6, 1.2), tilt = random.between(-1.5, 1.5);
    stroke(ctx, random, [{ x: x - l / 2, y: y - tilt }, { x: x + l / 2, y: y + tilt }], { color, width, unsteady: 0.4 });
}

function tuft(ctx, random, { x, y }, { color = GREEN, size = 11 } = {}) {
    for (const lean of [-0.55, -0.1, 0.4]) {
        const h = size * random.between(0.7, 1.1);
        stroke(ctx, random, [{ x: x + lean * 5, y }, { x: x + lean * h * 0.9, y: y - h }], { color, width: 1.8, unsteady: 0.3 });
    }
}

export function tree(ctx, random, { x, y }, size, { trunk = false } = {}) {
    const w = size * random.between(0.9, 1.1), h = size * random.between(1, 1.2), top = y - h * 0.6;
    if (trunk) stroke(ctx, random, [{ x, y: y - 2 }, { x: x + 0.5, y: y + size * 0.4 }], { color: GREEN, width: 3, taper: 0 });
    const crown = blob(random, x, top + h / 2 - h * 0.4, w, h, { uneven: 0.08 });
    fill(ctx, crown, LEAF);
    ctx.save();
    ctx.clip();
    fill(ctx, blob(random, x + w * 0.42, top + h * 0.38, w * 0.8, h * 1.1), LEAF_SHADE);
    for (const k of [0.12, 0.25, 0.38]) {
        const from = { x: x + w * k, y: top - h * 0.2 + h * k * 0.7 };
        stroke(ctx, random, [from, { x: from.x - 1.5, y: from.y + h * 0.75 }], { color: GREEN, width: 1.6, unsteady: 0.3 });
    }
    ctx.restore();
    ribbon(ctx, crown, t => 2.1 + 1.3 * Math.sin(t * Math.PI * 2 - 0.3), GREEN);
}

const bush = (ctx, random, point, size = 13) => tree(ctx, random, point, size * random.between(0.8, 1.1));

function rock(ctx, random, { x, y }, size) {
    const w = size * random.between(0.9, 1.3), h = size * random.between(0.6, 0.9);
    const shape = [{ x: x - w / 2, y }, { x: x - w * 0.3, y: y - h * 0.8 }, { x: x + w * 0.1, y: y - h }, { x: x + w / 2, y: y - h * 0.35 }, { x: x + w * 0.45, y }];
    fill(ctx, shape, PAPER);
    fill(ctx, [shape[2], shape[3], shape[4], { x: x + w * 0.05, y }], "#b9aa92");
    stroke(ctx, random, shape, { width: 2.2, curved: false, unsteady: 0 });
    stroke(ctx, random, [shape[2], { x: x + w * 0.05, y: y - h * 0.2 }], { width: 1.5, unsteady: 0.3 });
}

export function puddle(ctx, random, { x, y }, width) {
    const shore = blob(random, x, y, width, width * random.between(0.45, 0.7), { points: 7, uneven: 0.28 });
    fill(ctx, shore, WATER);
    ribbon(ctx, shore, t => 2 + Math.sin(t * Math.PI * 2 + 2.5), BLUE);
}

/* ---- Heights ---- */

/**
 * A mountain or hill, lit from the left.
 * @param {number} o.round - 0 for a sharp peak, 1 for a round top
 */
function height(ctx, random, { x, y }, w, h, { round = 0, paper = PAPER, shade = "#a39a8a", ink = INK, line = 5, hatch = 7 } = {}) {
    const peak = { x: x + w * random.between(-0.08, 0.06), y: y - h };
    const slope = (sign, steps) => steps.map(([along, down]) => ({
        x: peak.x + (x + sign * w / 2 - peak.x) * along + random.between(-0.015, 0.015) * w,
        y: peak.y + h * down + random.between(-0.02, 0.02) * h,
    }));
    const steps = round
        ? [[0.16, 0.03], [0.36, 0.2], [0.6, 0.52], [0.82, 0.84], [1, 1]]
        : [[0.07, 0.05], [0.26, 0.29], [0.44, 0.44], [0.7, 0.74], [1, 1]];
    const left = smooth([peak, ...slope(-1, steps)], 4), right = smooth([peak, ...slope(1, steps)], 4);
    // The crest between the lit and the shaded side.
    const crest = smooth([peak, { x: peak.x + w * 0.05, y: y - h * 0.68 }, { x: peak.x - w * 0.02, y: y - h * 0.4 }, { x: peak.x + w * 0.07, y }], 4);

    // Opaque at the top, so that it hides what is behind, and fading into the ground at the base.
    const fade = (color, to) => {
        const gradient = ctx.createLinearGradient(0, y - h, 0, y + 2);
        gradient.addColorStop(0, color); gradient.addColorStop(to, color); gradient.addColorStop(1, `${color}00`);
        return gradient;
    };
    fill(ctx, [...left.toReversed(), ...right], fade(paper, 0.62));
    fill(ctx, [...crest.toReversed(), ...right], fade(shade, 0.25));

    ctx.save();
    tracePath(ctx, [...crest.toReversed(), ...right]);
    ctx.clip();
    for (let i = 2; i < right.length; i += Math.max(1, Math.round(hatch / 3.2))) {
        const from = right[i], length = (y - from.y) * random.between(0.72, 1.02) + 3;
        stroke(ctx, random, [from, { x: from.x - length * 0.05, y: from.y + length * 0.5 }, { x: from.x + length * 0.02, y: from.y + length }],
            { color: ink, width: 1.9, unsteady: 0.5, taper: 0.2 });
    }
    ctx.restore();
    // A few lines on the lit side.
    for (let i = 0; i < 3; i++) {
        const from = left[Math.floor(left.length * random.between(0.3, 0.75))], length = h * random.between(0.08, 0.18);
        stroke(ctx, random, [{ x: from.x + 5, y: from.y + 5 }, { x: from.x + 4 - length * 0.15, y: from.y + 5 + length }], { color: ink, width: 1.5, unsteady: 0.3 });
    }
    ribbon(ctx, wobble(left, random, 0.8), t => line * 0.72 * Math.min(1, 0.3 + t * 9) * (1 - t * 0.55), ink);
    ribbon(ctx, wobble(right, random, 0.8), t => line * 1.25 * Math.min(1, 0.35 + t * 9) * (1 - t * 0.6), ink);
}

/** A flat-topped, broken rock of the badlands. */
function mesa(ctx, random, { x, y }, w, h) {
    const top = y - h, l = x - w / 2, r = x + w / 2;
    const outline = [{ x: l, y }, { x: l + w * 0.1, y: y - h * 0.45 }, { x: l + w * 0.16, y: top + h * 0.08 }, { x: x - w * 0.12, y: top },
        { x: x + w * 0.02, y: top + h * 0.1 }, { x: x + w * 0.2, y: top + h * 0.03 }, { x: r - w * 0.14, y: top + h * 0.14 }, { x: r - w * 0.1, y: y - h * 0.4 }, { x: r, y }]
        .map(p => ({ x: p.x + random.between(-2, 2), y: p.y + random.between(-2, 2) }));
    const gradient = ctx.createLinearGradient(l, 0, r, 0);
    gradient.addColorStop(0, OCHRE); gradient.addColorStop(0.45, OCHRE); gradient.addColorStop(1, "#b98d62");
    fill(ctx, outline, gradient);
    ctx.save();
    tracePath(ctx, outline);
    ctx.clip();
    for (let at = l + w * 0.45; at < r; at += random.between(5, 8)) {
        stroke(ctx, random, [{ x: at, y: top + h * random.between(0.1, 0.25) }, { x: at + 1, y: y - h * random.between(0, 0.2) }], { color: INK, width: 1.8, unsteady: 0.6 });
    }
    for (const layer of [0.3, 0.52]) {
        stroke(ctx, random, [{ x: l, y: top + h * layer }, { x, y: top + h * (layer + 0.05) }, { x: r, y: top + h * layer }], { color: EARTH, width: 1.7, unsteady: 1.2 });
    }
    ctx.restore();
    stroke(ctx, random, outline, { width: 4, curved: false, unsteady: 0.4, taper: 0.1 });
}

function crack(ctx, random, { x, y }, length) {
    const points = [{ x, y }];
    let angle = random.between(-0.5, 0.5) + (random.chance(0.5) ? Math.PI : 0);
    for (let i = 0; i < 4; i++) {
        angle += random.between(-0.8, 0.8);
        points.push({ x: points[i].x + Math.cos(angle) * length / 4, y: points[i].y + Math.sin(angle) * length / 5 });
    }
    stroke(ctx, random, points, { color: EARTH, width: 2.4, curved: false, unsteady: 0 });
    stroke(ctx, random, [points[2], { x: points[2].x + length * 0.12, y: points[2].y + length * 0.14 }], { color: EARTH, width: 1.6, unsteady: 0.2 });
}

/* ---- Ground cover per vegetation ---- */

const COVER = {
    Barren(ctx, random, shape) {
        for (const p of scatter(random, shape, 12, 14, { keep: 0.6 })) dash(ctx, random, p, { length: 7, width: 2.2, color: "#6b5d4a" });
        for (const p of scatter(random, shape, 4, 4, { keep: 0.16 })) rock(ctx, random, p, 12);
    },
    Scrubland(ctx, random, shape) {
        for (const p of scatter(random, shape, 12, 14, { keep: 0.5 })) dash(ctx, random, p, { length: 7, width: 2.1, color: "#59603d" });
        for (const p of scatter(random, shape, 6, 6, { keep: 0.34 })) bush(ctx, random, p);
    },
    Grassy(ctx, random, shape) {
        for (const p of scatter(random, shape, 12, 14, { keep: 0.6 })) dash(ctx, random, p, { length: 8, color: "#5d7040", width: 2.1 });
        for (const p of scatter(random, shape, 6, 6, { keep: 0.55 })) tuft(ctx, random, p, { size: 13 });
    },
    Forested(ctx, random, shape) {
        for (const p of scatter(random, shape, 8, shape === "hex" ? 10 : 12, { jitter: 0.22 })) tree(ctx, random, p, 27);
    },
    Desert(ctx, random, shape) {
        for (const p of scatter(random, shape, 14, 14, { keep: 0.5 })) dash(ctx, random, p, { length: 3, color: "#8a6f42" });
        for (const p of scatter(random, shape, 2, 4, { keep: 0.9 })) {
            const w = random.between(40, 62);
            stroke(ctx, random, [{ x: p.x - w / 2, y: p.y + 7 }, { x: p.x - w * 0.1, y: p.y - 8 }, { x: p.x + w / 2, y: p.y + 6 }], { color: EARTH, width: 2.8 });
            for (let k = 0.15; k < 0.5; k += 0.1) stroke(ctx, random, [{ x: p.x + w * k, y: p.y - 6 + k * 22 }, { x: p.x + w * k - 3, y: p.y + 4 + k * 12 }], { color: EARTH, width: 1.5 });
        }
    },
};

/** Places for four heights, in two uneven rows half a cell apart, so that they do not form lines across the map. */
function range(random, shape, bottom) {
    const row = (y, shift) => [-50, 50].map(x => ({ x: x + shift + random.between(-15, 15), y: y + random.between(-13, 13) }));
    return [...row(bottom - ROW[shape] / 2, 16), ...row(bottom, -16)].sort((a, b) => a.y - b.y);
}

/** Heights rising out of a forest: whatever stands further down the map hides what is behind it. */
function forestedRange(ctx, random, shape, heights, drawHeight, keep) {
    const trees = scatter(random, shape, 8, shape === "hex" ? 10 : 12, { jitter: 0.3, keep }).map(p => ({ ...p, isTree: true }));
    for (const p of [...heights, ...trees].sort((a, b) => a.y - b.y)) p.isTree ? tree(ctx, random, p, 26) : drawHeight(p);
}

const TERRAIN = {
    Plains(ctx, random, shape, vegetation) {
        COVER[vegetation](ctx, random, shape);
    },

    Hills(ctx, random, shape, vegetation) {
        const hill = p => height(ctx, random, p, random.between(94, 124), random.between(38, 60), { round: 1, paper: "#f1ebd3", shade: "#bdb898", line: 4, hatch: 9 });
        if (vegetation === "Forested") return forestedRange(ctx, random, shape, range(random, shape, 50), p => hill({ x: p.x, y: p.y - 6 }), 0.9);
        COVER[vegetation](ctx, random, shape);
        for (const p of range(random, shape, 50)) {
            hill(p);
            if (vegetation === "Scrubland") for (let i = 0; i < 3; i++) bush(ctx, random, { x: p.x + random.between(-45, 15), y: p.y - random.between(-6, 18) });
            if (vegetation === "Grassy") for (let i = 0; i < 3; i++) tuft(ctx, random, { x: p.x + random.between(-40, 5), y: p.y - random.between(-4, 18) });
        }
    },

    Mountains(ctx, random, shape, vegetation) {
        const mountain = p => height(ctx, random, p, random.between(124, 152), random.between(84, 118), { line: 6 });
        if (vegetation === "Forested") return forestedRange(ctx, random, shape, range(random, shape, 50), mountain, 0.8);
        range(random, shape, 58).forEach(mountain);
        for (const p of scatter(random, shape, 8, 10, { keep: 0.6 })) {
            if (p.y < 58) continue;
            if (vegetation === "Barren") dash(ctx, random, p, { length: 6 });
            else if (vegetation === "Grassy") tuft(ctx, random, p);
            else bush(ctx, random, p);
        }
    },

    Swamps(ctx, random, shape, vegetation) {
        for (const p of scatter(random, shape, 8, 14, { keep: 0.62 })) dash(ctx, random, p, { length: 13, color: "#3a709c", width: 1.9 });
        for (const p of scatter(random, shape, 4, 4, { keep: 0.33, jitter: 0.48 })) puddle(ctx, random, p, random.between(18, 46));
        const reeds = { Barren: 0.12, Scrubland: 0.2, Grassy: 0.6, Forested: 0.25 }[vegetation];
        for (const p of scatter(random, shape, 6, 6, { keep: reeds })) tuft(ctx, random, p, { size: 14 });
        if (vegetation === "Scrubland") for (const p of scatter(random, shape, 6, 6, { keep: 0.22 })) bush(ctx, random, p);
        if (vegetation === "Forested") for (const p of scatter(random, shape, 6, 8, { keep: 0.5 })) tree(ctx, random, p, 26, { trunk: true });
    },

    Badlands(ctx, random, shape, vegetation) {
        for (const p of scatter(random, shape, 10, 12, { keep: 0.4 })) dash(ctx, random, p, { length: 5, color: EARTH });
        for (const p of scatter(random, shape, 2, 4, { keep: 0.6 })) crack(ctx, random, p, random.between(40, 65));
        for (const p of range(random, shape, 50)) if (random.chance(0.8)) mesa(ctx, random, p, random.between(52, 88), random.between(32, 62));
        const keep = { Barren: 0, Scrubland: 0.3, Grassy: 0.4, Forested: 0.62 }[vegetation];
        for (const p of scatter(random, shape, 6, 8, { keep })) {
            if (vegetation === "Grassy") tuft(ctx, random, p);
            else if (vegetation === "Scrubland") bush(ctx, random, p);
            else if (p.y > 30 || p.y < -60) tree(ctx, random, p, 25, { trunk: true });
        }
    },
};

/* ---- Special features ---- */

const ground = (ctx, random, shape, color = "#6b5d4a") => {
    for (const p of scatter(random, shape, 10, 12, { keep: 0.35 })) dash(ctx, random, p, { length: 5, color });
};

const FEATURE = {
    "Caves"(ctx, random, shape) {
        ground(ctx, random, shape);
        height(ctx, random, { x: 0, y: 48 }, 158, 98, { round: 1, line: 6 });
        const mouth = smooth([{ x: -30, y: 48 }, { x: -27, y: 18 }, { x: -6, y: 2 }, { x: 17, y: 16 }, { x: 22, y: 48 }]);
        fill(ctx, mouth, "#1d1915");
        stroke(ctx, random, mouth, { width: 5.5, taper: 0 });
        for (const x of [-46, -34, 28, 42]) rock(ctx, random, { x, y: 54 + random.between(-3, 4) }, 16);
    },

    "Fertile Valley"(ctx, random, shape) {
        const field = (x, y, w, h, tilt, color) => {
            ctx.save();
            ctx.translate(x, y); ctx.rotate(tilt);
            ctx.fillStyle = color; ctx.fillRect(-w / 2, -h / 2, w, h);
            for (let at = -w / 2 + 3; at < w / 2; at += 7) stroke(ctx, random, [{ x: at, y: -h / 2 }, { x: at + 1, y: h / 2 }], { color: EARTH, width: 2, unsteady: 0.5 });
            ctx.restore();
        };
        for (const p of scatter(random, shape, 10, 12, { keep: 0.4 })) dash(ctx, random, p, { length: 7, color: "#5d7040" });
        field(-42, -26, 62, 40, -0.12, "#e3d79a"); field(30, -38, 56, 36, 0.16, "#cfdc9d");
        field(-24, 28, 58, 38, 0.1, "#cfdc9d"); field(44, 22, 54, 42, -0.14, "#e3d79a");
        for (const [x, y] of [[-78, -48], [-4, -58], [70, -56], [-70, 6], [4, -2], [78, -8], [-62, 58], [10, 60], [36, 56], [72, 54]]) tree(ctx, random, { x, y }, 21, { trunk: true });
    },

    "Geyser"(ctx, random, shape) {
        ground(ctx, random, shape);
        puddle(ctx, random, { x: 0, y: 44 }, 92);
        for (const [lean, h] of [[-26, 84], [-12, 116], [2, 130], [15, 112], [30, 80]]) {
            stroke(ctx, random, [{ x: lean * 0.15, y: 42 }, { x: lean * 0.5, y: 42 - h * 0.6 }, { x: lean * 1.3, y: 42 - h }], { color: "#3a709c", width: 5 });
        }
        for (const [x, y, w] of [[-34, -52, 38], [32, -48, 40], [-10, -82, 46], [18, -76, 38]]) {
            const cloud = blob(random, x, y, w, w * 0.7, { uneven: 0.16 });
            fill(ctx, cloud, "#f4f3ea");
            ribbon(ctx, cloud, t => 1.8 + Math.sin(t * Math.PI * 2), "#4c6f8c");
        }
        for (const x of [-42, 40]) rock(ctx, random, { x, y: 58 }, 18);
    },

    "Isolated Mountain"(ctx, random, shape) {
        ground(ctx, random, shape);
        height(ctx, random, { x: 0, y: 66 }, 188, 176, { line: 8, hatch: 7 });
        height(ctx, random, { x: -52, y: 72 }, 78, 52, { line: 5 });
        height(ctx, random, { x: 56, y: 74 }, 70, 44, { line: 5 });
    },

    "Pool"(ctx, random, shape) {
        ground(ctx, random, shape, "#5d7040");
        const shore = blob(random, 0, 6, 136, 92, { points: 9, uneven: 0.16 });
        fill(ctx, shore, "#b7d8dc");
        for (const k of [0.82, 0.64, 0.46, 0.28]) {
            const ring = shore.map(p => ({ x: p.x * k, y: 6 + (p.y - 6) * k }));
            for (let i = 0; i + 3 < ring.length; i += 5) ribbon(ctx, ring.slice(i, i + 4), 1.7, "#4b8fae");
        }
        ribbon(ctx, shore, t => 4 + 1.5 * Math.sin(t * Math.PI * 2), BLUE);
        for (const [x, y] of [[-74, -28], [-62, 50], [70, 44], [62, -40]]) tuft(ctx, random, { x, y }, { size: 15 });
    },

    "Tor"(ctx, random, shape) {
        ground(ctx, random, shape, "#59603d");
        height(ctx, random, { x: 0, y: 58 }, 176, 72, { round: 1, paper: "#f1ebd3", shade: "#bdb898", line: 5 });
        mesa(ctx, random, { x: -4, y: 6 }, 74, 56);
        for (const [x, y] of [[-56, 44], [-34, 58], [40, 56]]) bush(ctx, random, { x, y }, 16);
    },

    "Volcano"(ctx, random, shape) {
        ground(ctx, random, shape, "#5a4a40");
        for (const [x, y, w] of [[10, -92, 40], [26, -120, 52], [50, -146, 58]]) {
            const smoke = blob(random, x, y, w, w * 0.72, { uneven: 0.15 });
            fill(ctx, smoke, "#d3cbbf");
            ribbon(ctx, smoke, t => 2 + Math.sin(t * Math.PI * 2), "#5d544b");
        }
        height(ctx, random, { x: 0, y: 68 }, 186, 150, { round: 0, paper: "#e6d8c4", shade: "#8f7f70", line: 8, hatch: 6 });
        const rim = blob(random, -2, -70, 46, 17, { uneven: 0.08 });
        fill(ctx, rim, LAVA);
        ribbon(ctx, rim, 4, INK);
        for (const flow of [[{ x: -10, y: -64 }, { x: -20, y: -30 }, { x: -12, y: 4 }, { x: -30, y: 44 }], [{ x: 6, y: -63 }, { x: 10, y: -34 }, { x: 24, y: -6 }]]) {
            stroke(ctx, random, flow, { color: LAVA, width: 6.5 });
        }
    },

    "Waterfall"(ctx, random, shape) {
        ground(ctx, random, shape);
        const lip = -34, foot = 40;
        const wall = [{ x: -86, y: lip + 8 }, { x: -50, y: lip - 6 }, { x: -20, y: lip }, { x: 22, y: lip }, { x: 54, y: lip - 5 }, { x: 88, y: lip + 9 }];
        fill(ctx, [...wall, { x: 80, y: foot }, { x: -80, y: foot }], "#cdbfa6");
        for (let x = -80; x < 84; x += random.between(6, 9)) {
            if (Math.abs(x) < 22) continue;
            stroke(ctx, random, [{ x, y: lip + 4 }, { x: x + random.between(-2, 2), y: foot - random.between(0, 20) }], { width: 2 });
        }
        stroke(ctx, random, wall, { width: 5.5 });
        fill(ctx, [{ x: -20, y: lip }, { x: 21, y: lip }, { x: 25, y: foot + 4 }, { x: -25, y: foot + 4 }], "#dbecee");
        for (let x = -19; x <= 20; x += 6.5) stroke(ctx, random, [{ x, y: lip }, { x: x * 1.2, y: foot }], { color: "#3f7fa8", width: 2.6, unsteady: 0.6 });
        puddle(ctx, random, { x: 0, y: foot + 14 }, 84);
        for (const [x, y] of [[-24, foot + 6], [0, foot + 3], [24, foot + 6]]) {
            const foam = blob(random, x, y, 28, 15);
            fill(ctx, foam, "#f6f8f4");
            ribbon(ctx, foam, 1.6, "#4b8fae");
        }
    },

    "Whirlpool"(ctx, random) {
        const shore = blob(random, 0, 4, 150, 118, { points: 10, uneven: 0.08 });
        fill(ctx, shore, "#9dcad4");
        ribbon(ctx, shore, t => 4 + Math.sin(t * Math.PI * 2), BLUE);
        for (const start of [0, Math.PI * 2 / 3, Math.PI * 4 / 3]) {
            const arm = Array.from({ length: 46 }, (_, i) => {
                const t = i / 45, angle = start + t * Math.PI * 2.6, r = 62 * (1 - t) + 5;
                return { x: Math.cos(angle) * r, y: 4 + Math.sin(angle) * r * 0.76 };
            });
            stroke(ctx, random, arm, { color: BLUE, width: 4, curved: false, unsteady: 0.5 });
        }
        fill(ctx, blob(random, 0, 4, 16, 12), "#16324f");
    },
};

/** Draws one tile around the origin. */
export function drawTile(ctx, { terrain, vegetation, variant, shape }) {
    const random = seededRandom(`${terrain}/${vegetation}/${variant}/${shape}`);
    if (FEATURE[terrain]) FEATURE[terrain](ctx, random, shape);
    else TERRAIN[terrain](ctx, random, shape, vegetation);
}

/** A square of paper that repeats without seams. */
export function drawPaper(ctx, size) {
    const random = seededRandom("paper");
    const layer = cells => {
        const values = Array.from({ length: cells * cells }, () => random.next());
        const ease = t => t * t * (3 - 2 * t);
        return (x, y) => {
            const fx = x / size * cells, fy = y / size * cells, ix = Math.floor(fx), iy = Math.floor(fy);
            const at = (cx, cy) => values[(cy % cells) * cells + cx % cells];
            const tx = ease(fx - ix), ty = ease(fy - iy);
            return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
        };
    };
    const layers = [[layer(3), 10], [layer(8), 8], [layer(32), 5], [layer(128), 4]];
    const image = ctx.createImageData(size, size);
    for (let y = 0, i = 0; y < size; y++) {
        for (let x = 0; x < size; x++, i += 4) {
            const tone = layers.reduce((sum, [value, weight]) => sum + (value(x, y) - 0.5) * weight, 0);
            image.data[i] = 243 + tone; image.data[i + 1] = 236 + tone; image.data[i + 2] = 218 + tone * 1.3; image.data[i + 3] = 255;
        }
    }
    ctx.putImageData(image, 0, 0);
}
