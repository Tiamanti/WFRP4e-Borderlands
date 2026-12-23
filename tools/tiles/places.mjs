// The signs for settlements, ruins and lairs, seen from above like on an old survey map: red roofs, pale walls with
// round bastions, ploughed fields, and black badges for lairs. Coordinates are pixels from the middle, 200 per cell.

import { puddle, tree } from "./art.mjs";
import { INK, PAPER, blob, ribbon, seededRandom, smooth, stroke, tracePath, wobble } from "../../src/illustration/ink.mjs";

const RED = "#9a1812", BLACK = "#1f1a16", PALE = "#f6f0de", FIELD = ["#a5682c", "#c08a45", "#7d4a22"];

function fill(ctx, points, style) {
    tracePath(ctx, points);
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
}

const around = (count, radius, start = -Math.PI / 2) => Array.from({ length: count }, (_, i) => {
    const angle = start + i / count * Math.PI * 2, r = typeof radius === "function" ? radius(i) : radius;
    return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
});

/** A pale wall with an ink line on both sides, and a bastion on every corner. */
function wall(ctx, corners, { width = 9, bastion = 9, line = 5, color = PALE } = {}) {
    for (const [extra, style] of [[line, BLACK], [0, color]]) {
        tracePath(ctx, corners);
        ctx.closePath();
        ctx.strokeStyle = style;
        ctx.lineWidth = width + extra * 2;
        ctx.lineJoin = "round";
        ctx.stroke();
        for (const { x, y } of corners) {
            ctx.beginPath();
            ctx.arc(x, y, bastion + extra, 0, Math.PI * 2);
            ctx.fillStyle = style;
            ctx.fill();
        }
    }
}

/** Cuts a convex shape in two along a line through `point`. */
function cut(shape, point, angle) {
    const side = p => (p.x - point.x) * Math.sin(angle) - (p.y - point.y) * Math.cos(angle);
    const halves = [[], []];
    shape.forEach((a, i) => {
        const b = shape[(i + 1) % shape.length], sa = side(a), sb = side(b);
        halves[sa >= 0 ? 0 : 1].push(a);
        if (sa * sb < 0) {
            const t = sa / (sa - sb), crossing = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            halves[0].push(crossing);
            halves[1].push(crossing);
        }
    });
    return halves.filter(half => half.length > 2);
}

const middle = shape => ({ x: shape.reduce((s, p) => s + p.x, 0) / shape.length, y: shape.reduce((s, p) => s + p.y, 0) / shape.length });
const areaOf = shape => Math.abs(shape.reduce((s, a, i) => {
    const b = shape[(i + 1) % shape.length];
    return s + a.x * b.y - b.x * a.y;
}, 0)) / 2;

/** Blocks of houses with streets in between. */
function blocks(ctx, random, shape, size, street = 3.4) {
    if (areaOf(shape) > size) {
        const longest = shape.map((a, i) => [a, shape[(i + 1) % shape.length]]).reduce((m, e) =>
            Math.hypot(e[1].x - e[0].x, e[1].y - e[0].y) > Math.hypot(m[1].x - m[0].x, m[1].y - m[0].y) ? e : m);
        const across = Math.atan2(longest[1].y - longest[0].y, longest[1].x - longest[0].x) + Math.PI / 2;
        const c = middle(shape);
        for (const half of cut(shape, { x: c.x + random.between(-5, 5), y: c.y + random.between(-5, 5) }, across + random.between(-0.25, 0.25))) {
            blocks(ctx, random, half, size, street);
        }
        return;
    }
    const c = middle(shape);
    fill(ctx, shape.map(p => {
        const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
        return { x: p.x - (p.x - c.x) / d * street + random.between(-0.8, 0.8), y: p.y - (p.y - c.y) / d * street + random.between(-0.8, 0.8) };
    }), RED);
}

function house(ctx, random, x, y, angle, length = 19, width = 11) {
    const turn = (dx, dy) => ({
        x: x + dx * Math.cos(angle) - dy * Math.sin(angle) + random.between(-0.8, 0.8),
        y: y + dx * Math.sin(angle) + dy * Math.cos(angle) + random.between(-0.8, 0.8),
    });
    fill(ctx, [turn(-length / 2, -width / 2), turn(length / 2, -width / 2), turn(length / 2, width / 2), turn(-length / 2, width / 2)], RED);
}

function field(ctx, random, x, y, angle, length = 34, rows = 5) {
    const color = random.pick(FIELD);
    for (let i = 0; i < rows; i++) {
        const off = (i - (rows - 1) / 2) * 7.5, l = length * random.between(0.75, 1.05) / 2, slip = random.between(-3, 3);
        const at = along => ({ x: x + along * Math.cos(angle) - off * Math.sin(angle), y: y + along * Math.sin(angle) + off * Math.cos(angle) });
        stroke(ctx, random, [at(-l + slip), at(slip), at(l + slip)], { color, width: 3.6, unsteady: 0.9, taper: 0.15 });
    }
}

function town(ctx, random, { corners, radius, size }) {
    const plan = around(corners, () => radius * random.between(0.9, 1.08));
    fill(ctx, plan, PALE);
    const scale = (radius - 13) / radius;
    blocks(ctx, random, plan.map(({ x, y }) => ({ x: x * scale, y: y * scale })), size);
    wall(ctx, plan);
}

function ring(ctx, radius) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = PALE;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.stroke();
}

/** Cleared ground, so that small things stay visible in a forest. */
function clearing(ctx, width, height) {
    ctx.save();
    ctx.scale(1, height / width);
    const gradient = ctx.createRadialGradient(0, 0, width * 0.26, 0, 0, width / 2);
    gradient.addColorStop(0, `${PAPER}b4`);
    gradient.addColorStop(1, `${PAPER}00`);
    ctx.fillStyle = gradient;
    ctx.fillRect(-width / 2, -width / 2, width, width);
    ctx.restore();
}

/** A fence with posts, open at the gate. */
function fence(ctx, random, corners) {
    stroke(ctx, random, corners, { width: 3.4, curved: false, unsteady: 0.6, taper: 0 });
    corners.slice(1).forEach((b, i) => {
        const a = corners[i], posts = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 13));
        for (let k = 0; k <= posts; k++) {
            const x = a.x + (b.x - a.x) * k / posts, y = a.y + (b.y - a.y) * k / posts;
            stroke(ctx, random, [{ x, y: y - 5 }, { x, y: y + 4 }], { width: 3.4, curved: false, unsteady: 0, taper: 0 });
        }
    });
}

function orchard(ctx, random, x, y, columns, rows, gap = 19) {
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            tree(ctx, random, { x: x + (column - (columns - 1) / 2) * gap, y: y + (row - (rows - 1) / 2) * gap + 5 }, 13);
        }
    }
}

// Without trunks, as the tiles are rotated.
const trees = (ctx, random, points, size = 19) => points.toSorted((a, b) => a[1] - b[1]).forEach(([x, y]) => tree(ctx, random, { x, y }, size));

function logs(ctx, random, x, y) {
    for (const [dx, dy] of [[0, 0], [2, 7], [-1, 14]]) stroke(ctx, random, [{ x: x - 13 + dx, y: y + dy }, { x: x + 13 + dx, y: y + dy }], { color: FIELD[2], width: 5.5, taper: 0, unsteady: 0.4 });
}

function well(ctx, x, y, radius = 7) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#8fc0cb";
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();
}

const path = (ctx, random, points) => stroke(ctx, random, points, { color: "#8a5a2b", width: 5, taper: 0.05 });

/** What surrounds a village. The ring or the fort in the middle is what makes it one. */
const VILLAGE_LAND = [
    (ctx, random) => {
        field(ctx, random, -58, -34, -0.35); field(ctx, random, 60, -30, 1.15); field(ctx, random, 50, 50, -0.2); field(ctx, random, -48, 50, 1.3);
        house(ctx, random, -30, -52, 0.4); house(ctx, random, 34, -56, -0.5); house(ctx, random, 74, 14, 1.3); house(ctx, random, 8, 62, 0.15); house(ctx, random, -74, 14, 1.5);
    },
    (ctx, random) => {
        path(ctx, random, [{ x: -104, y: 20 }, { x: -60, y: 8 }, { x: 0, y: 0 }, { x: 56, y: -10 }, { x: 104, y: -30 }]);
        for (const [x, y, angle] of [[-76, -8, -0.25], [-52, -14, -0.2], [-66, 30, -0.2], [54, -32, -0.25], [78, -40, -0.35], [62, 12, -0.25]]) house(ctx, random, x, y, angle);
        field(ctx, random, -14, -60, 1.4, 36, 6); field(ctx, random, 10, 60, 0.1, 40, 5); field(ctx, random, -46, 66, 1.2, 28, 4);
    },
    (ctx, random) => {
        orchard(ctx, random, 58, 42, 3, 3);
        field(ctx, random, -56, 46, 0.2, 38, 5); field(ctx, random, -62, -34, 1.2, 34, 5);
        for (const [x, y, angle] of [[-22, -56, 0.1], [8, -64, -0.1], [38, -50, 0.5], [66, -22, 1.2], [-2, 60, 0]]) house(ctx, random, x, y, angle);
    },
    (ctx, random) => {
        puddle(ctx, random, { x: -58, y: 44 }, 60);
        field(ctx, random, 56, -44, 0.3, 38, 5); field(ctx, random, 54, 42, 1.4, 36, 5);
        for (const [x, y, angle] of [[-74, -4, 1.4], [-50, -36, 0.7], [-16, -60, 0.2], [-10, 58, -0.2], [84, 0, 1.5]]) house(ctx, random, x, y, angle);
    },
    (ctx, random) => {
        path(ctx, random, [{ x: 12, y: -100 }, { x: 4, y: -50 }, { x: 0, y: 0 }, { x: 42, y: 52 }, { x: 76, y: 84 }]);
        path(ctx, random, [{ x: 0, y: 0 }, { x: -50, y: 34 }, { x: -92, y: 56 }]);
        for (const [x, y, angle] of [[28, -58, 1.45], [-18, -66, 1.45], [22, 66, 0.85], [64, 42, 0.8], [-50, 58, -0.5], [-68, 24, -0.5]]) house(ctx, random, x, y, angle);
        field(ctx, random, -58, -34, 0.1, 38, 6); field(ctx, random, 66, -14, 1.35, 34, 5); trees(ctx, random, [[-12, 72], [2, 84]], 17);
    },
];

/** Small farms for hard country: "most homesteads are simple, fortified homes". */
const HOMESTEADS = [
    (ctx, random) => {
        field(ctx, random, -34, 16, 0.05, 38, 6); field(ctx, random, 30, 26, 1.5, 38, 6); field(ctx, random, 34, -22, -0.1, 34, 4);
        house(ctx, random, -30, -28, 1.35, 23, 13); house(ctx, random, -6, -34, 0.1, 21, 13);
    },
    (ctx, random) => { // a farmyard
        fence(ctx, random, [{ x: 4, y: 24 }, { x: -44, y: 24 }, { x: -44, y: -36 }, { x: 34, y: -36 }, { x: 34, y: 24 }, { x: 22, y: 24 }]);
        house(ctx, random, -22, -20, 0, 32, 14); house(ctx, random, -30, 4, 1.57, 24, 14); house(ctx, random, 20, -14, 1.57, 24, 13);
        field(ctx, random, -18, 48, 0.05, 48, 4); field(ctx, random, 62, 6, 1.5, 44, 4);
    },
    (ctx, random) => { // an orchard
        orchard(ctx, random, 24, 8, 4, 4);
        house(ctx, random, -46, -18, 1.45, 34, 14); house(ctx, random, -30, 24, 0.1, 19, 12);
        path(ctx, random, [{ x: -76, y: 48 }, { x: -58, y: 22 }, { x: -34, y: 2 }, { x: -22, y: -2 }]);
    },
    (ctx, random) => { // behind a palisade
        const ring = around(22, 46).map(({ x, y }) => ({ x, y: y * 0.9 }));
        for (const { x, y } of ring.filter((_, i) => i !== 11)) {
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, Math.PI * 2);
            ctx.fillStyle = FIELD[2]; ctx.fill();
            ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
        }
        house(ctx, random, -12, -18, 0.1, 30, 14); house(ctx, random, -20, 10, 1.5, 20, 12); house(ctx, random, 20, 8, 1.4, 22, 13); well(ctx, 2, 14, 6);
        field(ctx, random, 72, 8, 1.45, 40, 3); field(ctx, random, -72, 10, 1.6, 40, 3);
    },
    (ctx, random) => { // by a pond
        puddle(ctx, random, { x: 32, y: 14 }, 66);
        house(ctx, random, -18, -20, 0.5, 27, 14); house(ctx, random, 14, -34, 0.15, 20, 12);
        field(ctx, random, -42, 24, 1.3, 42, 6); trees(ctx, random, [[66, -18], [76, 4], [52, -30]], 17);
    },
    (ctx, random) => { // cattle
        fence(ctx, random, [{ x: -14, y: 34 }, { x: 14, y: 42 }, { x: 58, y: 36 }, { x: 66, y: -4 }, { x: 40, y: -28 }, { x: -4, y: -20 }, { x: -14, y: 12 }]);
        for (const [x, y] of [[12, 2], [30, -8], [26, 18], [46, 8], [8, 24]]) {
            fill(ctx, blob(random, x, y, 11, 7, { uneven: 0.12 }), FIELD[2]);
            fill(ctx, blob(random, x + 6, y - 3, 5, 4), FIELD[2]);
        }
        house(ctx, random, -44, -14, 1.4, 32, 15); house(ctx, random, -36, 24, 0.2, 20, 13);
        field(ctx, random, -4, -48, 0.1, 44, 3);
    },
    (ctx, random) => { // a few families around a well
        well(ctx, 0, 0);
        for (const [x, y, angle] of [[-30, -16, 1.1], [4, -34, 0], [34, -6, 1.7], [-14, 32, -0.4]]) house(ctx, random, x, y, angle, 24, 13);
        field(ctx, random, 46, 38, 0.3, 36, 5); field(ctx, random, -60, 22, 1.35, 34, 4);
    },
    (ctx, random) => { // woodcutters
        house(ctx, random, -10, -10, 0.15, 28, 14); house(ctx, random, 24, 10, 1.3, 20, 12);
        logs(ctx, random, -26, 20); logs(ctx, random, 4, 36);
        trees(ctx, random, [[-58, -12], [-46, -32], [-24, -40], [2, -44], [28, -36], [50, -22], [62, 4], [-64, 12], [54, 32]]);
    },
];

/** Land of a village fort, without what would lie under its walls. */
const FORT_LAND = [
    (ctx, random) => {
        field(ctx, random, -46, 26, 0.05, 34, 5); field(ctx, random, 48, 28, 1.5, 34, 5); field(ctx, random, 48, -24, -0.1, 30, 4);
    },
    (ctx, random) => {
        orchard(ctx, random, 56, 10, 2, 4, 17); field(ctx, random, -52, 0, 1.5, 44, 5);
        path(ctx, random, [{ x: 0, y: 34 }, { x: 4, y: 56 }, { x: -8, y: 78 }]);
    },
    (ctx, random) => {
        field(ctx, random, -48, -18, 0.2, 34, 4); field(ctx, random, 2, 52, 0.05, 52, 3);
        house(ctx, random, 50, -10, 1.4, 19, 12); house(ctx, random, 46, 20, 0.2, 19, 12); trees(ctx, random, [[-58, 26], [-44, 34], [-66, 40]], 16);
    },
];

/** A badge with a sign on it. */
function badge(ctx, random, draw) {
    const disc = blob(random, 0, 0, 142, 142, { points: 14, uneven: 0.012 });
    fill(ctx, disc, BLACK);
    ribbon(ctx, disc.map(({ x, y }) => ({ x: x * 0.89, y: y * 0.89 })), 3, PALE);
    draw();
}

/** A bone-coloured shape with an ink outline. */
function bone(ctx, points) {
    fill(ctx, points, PALE);
}

const mirrored = half => [...half, ...half.toReversed().map(({ x, y }) => ({ x: -x, y }))];

function skull(ctx, random) {
    bone(ctx, smooth(mirrored([{ x: 0, y: -44 }, { x: 26, y: -38 }, { x: 38, y: -14 }, { x: 34, y: 8 }, { x: 20, y: 18 }, { x: 19, y: 36 }, { x: 0, y: 39 }]), 3));
    for (const side of [-1, 1]) fill(ctx, blob(random, side * 16, -4, 20, 21, { uneven: 0.1 }), BLACK);
    fill(ctx, [{ x: 0, y: 8 }, { x: 6, y: 20 }, { x: -6, y: 20 }], BLACK);
    for (const x of [-10, 0, 10]) fill(ctx, [{ x: x - 1.4, y: 27 }, { x: x + 1.4, y: 27 }, { x: x + 1.4, y: 42 }, { x: x - 1.4, y: 42 }], BLACK);
}

/** Every sign, by name. Those in PLACE_VARIANTS (src/tables/tiles.mjs) have more than one image. */
export const PLACES = {
    town: (ctx, random) => town(ctx, random, { corners: 8, radius: 66, size: 620 }),
    "town-stronghold"(ctx, random) {
        town(ctx, random, { corners: 10, radius: 88, size: 760 });
        const castle = around(4, 31, -Math.PI / 4);
        fill(ctx, castle, PALE);
        house(ctx, random, 0, 0, 0, 18, 18);
        wall(ctx, castle, { width: 6, bastion: 8, line: 4 });
    },
    village(ctx, random, variant) {
        VILLAGE_LAND[variant](ctx, random);
        ring(ctx, 25);
    },
    "village-stronghold"(ctx, random, variant) {
        VILLAGE_LAND[variant](ctx, random);
        const fort = around([4, 5, 4][variant], [41, 40, 41][variant], [-Math.PI / 4, -Math.PI / 2, 0][variant]);
        fill(ctx, fort, PALE);
        house(ctx, random, 0, 0, [0, 0, Math.PI / 4][variant], 25, 25);
        wall(ctx, fort, { width: 7, bastion: 10 });
    },
    homestead(ctx, random, variant) {
        HOMESTEADS[variant](ctx, random);
    },
    "homestead-stronghold"(ctx, random, variant) {
        FORT_LAND[variant](ctx, random);
        const fort = around([4, 4, 3][variant], [31, 31, 33][variant], [-Math.PI / 4, 0, -Math.PI / 2][variant]);
        fill(ctx, fort, PALE);
        house(ctx, random, 0, variant === 2 ? 2 : 0, [0, Math.PI / 4, 0][variant], 15, 15);
        wall(ctx, fort, { width: 6, bastion: 7, line: 4 });
    },
    ruin(ctx, random) {
        const stone = (points, width = 5) => {
            fill(ctx, points, PALE);
            const xs = points.map(p => p.x), left = Math.min(...xs), right = Math.max(...xs), ys = points.map(p => p.y), top = Math.min(...ys), foot = Math.max(...ys);
            ctx.save();
            tracePath(ctx, points);
            ctx.clip();
            for (let x = left + (right - left) * 0.55; x < right + 12; x += 5) stroke(ctx, random, [{ x, y: top }, { x: x - 3, y: foot }], { width: 2.4, unsteady: 0.6 });
            ctx.restore();
            stroke(ctx, random, [...points, points[0]], { width, curved: false, unsteady: 0.5, taper: 0 });
        };
        for (let i = 0; i < 26; i++) {
            const x = random.between(-78, 78), y = random.between(48, 66);
            stroke(ctx, random, [{ x, y }, { x: x + random.between(6, 12), y: y + random.between(-1, 1) }], { width: 2.6 });
        }
        stone([{ x: -58, y: 54 }, { x: -56, y: -26 }, { x: -48, y: -38 }, { x: -34, y: -32 }, { x: -32, y: 54 }]);
        stone([{ x: -10, y: 54 }, { x: -9, y: -32 }, { x: 14, y: -34 }, { x: 16, y: 54 }]);
        stone([{ x: -22, y: -34 }, { x: -20, y: -54 }, { x: 50, y: -60 }, { x: 56, y: -48 }, { x: 50, y: -36 }]);
        stone([{ x: 34, y: 54 }, { x: 33, y: -35 }, { x: 54, y: -37 }, { x: 57, y: 54 }]);
        stone([{ x: -88, y: 60 }, { x: -86, y: 44 }, { x: -70, y: 38 }, { x: -60, y: 48 }, { x: -60, y: 60 }], 4);
        stone([{ x: 64, y: 62 }, { x: 70, y: 46 }, { x: 88, y: 50 }, { x: 90, y: 62 }], 4);
    },
    chaos: (ctx, random) => badge(ctx, random, () => {
        for (let i = 0; i < 8; i++) {
            ctx.save();
            ctx.rotate(i * Math.PI / 4);
            const tip = i % 2 ? 46 : 53;
            bone(ctx, [{ x: -3.6, y: 0 }, { x: -3, y: -tip + 13 }, { x: -10, y: -tip + 15 }, { x: 0, y: -tip }, { x: 10, y: -tip + 15 }, { x: 3, y: -tip + 13 }, { x: 3.6, y: 0 }]);
            ctx.restore();
        }
        fill(ctx, blob(random, 0, 0, 27, 27, { uneven: 0.03 }), PALE);
        fill(ctx, blob(random, 0, 0, 13, 13, { uneven: 0.03 }), RED);
    }),
    greenskin: (ctx, random) => badge(ctx, random, () => {
        // A brutish face: low brow, big ears, tusks.
        bone(ctx, smooth(mirrored([
            { x: 0, y: -33 }, { x: 20, y: -32 }, { x: 31, y: -18 }, { x: 54, y: -25 }, { x: 40, y: 0 }, { x: 34, y: 6 }, { x: 36, y: 24 }, { x: 20, y: 38 }, { x: 0, y: 40 },
        ]), 3));
        for (const side of [-1, 1]) {
            fill(ctx, [{ x: side * 5, y: -7 }, { x: side * 27, y: -16 }, { x: side * 23, y: -3 }, { x: side * 10, y: -1 }], RED);
            fill(ctx, [{ x: side * 2, y: 9 }, { x: side * 8, y: 7 }, { x: side * 6, y: 12 }], BLACK);
        }
        fill(ctx, smooth([{ x: -27, y: 18 }, { x: 0, y: 21 }, { x: 27, y: 18 }, { x: 20, y: 31 }, { x: 0, y: 33 }, { x: -20, y: 31 }, { x: -27, y: 18 }], 3), BLACK);
        for (const side of [-1, 1]) bone(ctx, [{ x: side * 9, y: 33 }, { x: side * 17, y: 5 }, { x: side * 22, y: 31 }]);
    }),
    monster: (ctx, random) => badge(ctx, random, () => {
        // The marks of a claw.
        for (const [x, lean, length] of [[-27, 13, 76], [-9, 15, 94], [11, 15, 92], [30, 13, 70]]) {
            const line = wobble(smooth([{ x: x + lean, y: -length / 2 }, { x: x + lean * 0.4, y: -4 }, { x: x - lean, y: length / 2 }]), random, 0.8);
            ribbon(ctx, line, t => 13 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.8 + 1, PALE);
        }
    }),
    undead: (ctx, random) => badge(ctx, random, () => skull(ctx, random)),
};

/** Width and height of the cleared ground below a sign. */
const CLEARINGS = { village: [230, 205], "village-stronghold": [230, 205], homestead: [190, 165], "homestead-stronghold": [200, 170] };

/** Draws one sign, with a thin edge of paper that lifts it off the terrain. */
export function drawPlace(ctx, { name, variant }) {
    const { canvas } = ctx, layer = document.createElement("canvas");
    layer.width = canvas.width;
    layer.height = canvas.height;
    const inner = layer.getContext("2d");
    inner.translate(canvas.width / 2, canvas.height / 2);
    PLACES[name](inner, seededRandom(`${name}/${variant}`), variant);
    ctx.save();
    if (CLEARINGS[name]) {
        ctx.translate(canvas.width / 2, canvas.height / 2);
        clearing(ctx, ...CLEARINGS[name]);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.shadowColor = PAPER;
    for (const blur of CLEARINGS[name] ? [4] : [14, 14, 6, 3]) {
        ctx.shadowBlur = blur;
        ctx.drawImage(layer, 0, 0);
    }
    ctx.restore();
}
