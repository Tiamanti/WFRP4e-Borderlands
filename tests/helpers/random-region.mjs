import { seededRandom } from "../../src/illustration/ink.mjs";

/** Replaces the test setup's `Roll` by one that rolls real dice, the same ones for the same seed. */
export function rollSeeded(seed) {
    const random = seededRandom(seed);
    globalThis.Roll = class {
        constructor(formula) { this.formula = formula; }
        async evaluate() {
            const rolled = this.formula.replace(/(\d+)d(\d+)/g, (_, count, faces) =>
                Array.from({ length: Number(count) }, () => 1 + Math.floor(random.next() * faces)).reduce((a, b) => a + b, 0));
            this.total = Function(`return ${rolled}`)();
            return this;
        }
    };
}

/**
 * A map drawn with letters: p(lains) h(ills) m(ountains) s(wamps) b(adlands), upper case for forest,
 * V(alley), T(or), O volcano, C(aves).
 */
export function mapOf(rows, { type = "square", rivers = [], cliffs = [] } = {}) {
    const terrain = { p: "Plains", h: "Hills", m: "Mountains", s: "Swamps", b: "Badlands" };
    const special = { V: "Fertile Valley", T: "Tor", O: "Volcano", C: "Caves" };
    const cells = new Map();
    rows.forEach((row, y) => [...row].forEach((letter, x) => {
        cells.set(`${x},${y}`, special[letter]
            ? { kind: "special", terrain: special[letter], vegetation: null, base: { terrain: "Hills", vegetation: "Grassy" } }
            : { kind: "terrain", terrain: terrain[letter.toLowerCase()], vegetation: letter === letter.toLowerCase() ? "Scrubland" : "Forested" });
    }));
    return { grid: { width: rows[0].length, height: rows.length, type, cells }, rivers: rivers.map(path => ({ path })), cliffs: cliffs.map(path => ({ path })) };
}
