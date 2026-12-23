import { describe, expect } from "vitest";
import { test } from "./fw.mjs";
import { BROKEN_TEXT, journalOf, lastMessage, openWizard, region, runPhase, warnings } from "./wizard.mjs";

const MODULE = "wfrp4e-borderlands";
const scene = () => game.scenes.get(region().geography.sceneId);
const flags = document => document.flags[MODULE] ?? {};
const tiles = kind => scene().tiles.filter(tile => flags(tile).kind === kind);
const drawings = kind => scene().drawings.filter(drawing => flags(drawing).kind === kind);
const pinOf = tile => scene().notes.find(note => flags(note).tileId === tile.id);
const placed = id => region()[id].entries.filter(({ cell }) => cell);
const TWO_PRINCES = { dice: [[100, 1, 15]] };

async function buildRegion(fw, phases = ["geography", "ruins", "princes", "settlements", "hazards"], size = "14x12") {
    await game.settings.set(MODULE, "placeOnMap", true);
    await openWizard(fw, `sceneName=Test Region mapSize=${size}`);
    for (const id of phases) await runPhase(fw, id, id === "princes" ? TWO_PRINCES : {});
}

describe("Place Settlements and Lairs", () => {
    test("is off by default", async ({ fw }) => {
        expect(game.settings.get(MODULE, "placeOnMap")).toBe(false);
        await openWizard(fw);
        for (const id of ["geography", "princes", "settlements", "hazards"]) await runPhase(fw, id);
        expect([scene().tiles.size, scene().notes.size, region().territories.size]).toEqual([0, 0, 0]);
        expect(journalOf("settlements").pages[0].html.textContent).toContain("Placement:");
    });

    for (const shape of ["square", "hex"]) {
        test(`puts settlements and hidden lairs on a ${shape} map, each with a pin`, async ({ fw }) => {
            await game.settings.set(MODULE, "defaultGridShape", shape);
            await buildRegion(fw);
            expect(tiles("settlement")).toHaveLength(placed("settlements").length);
            expect(tiles("settlement").length).toBeGreaterThan(0);
            expect(tiles("lair")).toHaveLength(placed("hazards").length);
            expect(tiles("settlement").some(tile => tile.hidden)).toBe(false);
            expect(tiles("lair").every(tile => tile.hidden && !tile.rotation)).toBe(true);
            expect(tiles("ruin").every(tile => !tile.rotation)).toBe(true);

            const spots = scene().tiles.map(({ x, y }) => `${x},${y}`);
            expect(new Set(spots).size).toBe(spots.length);
            expect(scene().notes.size).toBe(scene().tiles.size);
            for (const tile of scene().tiles) {
                const pin = pinOf(tile);
                expect([pin.x, pin.y]).toEqual([tile.x, tile.y]);
                expect(pin.page).toBeTruthy();
                expect(pin.text).not.toMatch(BROKEN_TEXT);
            }
            expect(warnings()).toEqual([]);
        });
    }

    test("does not give every homestead the same image", async ({ fw }) => {
        await buildRegion(fw, ["geography", "princes", "settlements"]);
        const homesteads = placed("settlements").filter(({ tier, isStronghold }) => tier === "homestead" && !isStronghold);
        const images = new Set(homesteads.map(({ tileId }) => scene().tiles.get(tileId).texture.src));
        expect(images.size).toBeGreaterThan(Math.min(8, homesteads.length) / 2);
        expect(new Set(tiles("settlement").map(tile => tile.rotation)).size).toBeGreaterThan(1);
    });

    test("draws the borders of the principalities with the names of the princes", async ({ fw }) => {
        await buildRegion(fw);
        const { entries } = region().princes;
        for (const { actorId } of entries) {
            const own = drawings("principality").filter(drawing => flags(drawing).owner === actorId);
            expect(own.filter(drawing => flags(drawing).isLabel)).toHaveLength(1);
            expect(own.filter(drawing => drawing.shape.type === "p").length).toBeGreaterThan(0);
            expect(own.some(drawing => drawing.hidden)).toBe(false);
            const label = own.find(drawing => flags(drawing).isLabel);
            expect(label.x).toBeGreaterThanOrEqual(0);
            expect(label.x + label.shape.width).toBeLessThanOrEqual(scene().width);
        }
        const areas = region().hazards.entries.filter(({ raidingArea }) => raidingArea?.cells);
        expect(drawings("raidingArea").filter(drawing => flags(drawing).isLabel)).toHaveLength(areas.length);
        expect(drawings("raidingArea").every(drawing => drawing.hidden)).toBe(true);
    });

    test("opens a settlement's pin at its own heading", async ({ fw }) => {
        await buildRegion(fw, ["geography", "princes", "settlements"]);
        const [settlement] = placed("settlements");
        const note = pinOf(scene().tiles.get(settlement.tileId));
        const options = {};
        Hooks.call("activateNote", { document: note }, options);
        const headings = journalOf("settlements").pages.find(({ document }) => document.id === note.pageId).headings;
        const { slugifyHeading } = CONFIG.JournalEntryPage.documentClass;
        const heading = headings.find(text => slugifyHeading.call(CONFIG.JournalEntryPage.documentClass, text) === options.anchor);
        expect(heading).toContain(settlement.name);
        expect(heading).toContain(String(settlement.population));
    });

    test("writes in the journals where everything is", async ({ fw }) => {
        await buildRegion(fw);
        const pages = [...journalOf("settlements").pages, ...journalOf("hazards").pages];
        for (const { html } of pages) {
            expect(html.textContent).toContain("Location:");
            expect(html.textContent).not.toMatch(BROKEN_TEXT);
        }
    });

    test("a pin follows its tile, and goes away with it", async ({ fw }) => {
        await buildRegion(fw, ["geography", "princes", "settlements"]);
        const [tile, other] = tiles("settlement"), pin = pinOf(tile), otherPin = pinOf(other), count = scene().notes.size;
        await tile.update({ x: 50, y: 50 });
        await fw.settle();
        expect([pin.x, pin.y]).toEqual([50, 50]);
        await other.delete();
        await fw.settle();
        expect(scene().notes.size).toBe(count - 1);
        expect(scene().notes.has(otherPin.id)).toBe(false);
    });

    test("a re-run keeps what the GM moved or deleted, and adds the new ones", async ({ fw }) => {
        await buildRegion(fw, ["geography", "princes", "settlements"]);
        const [first, second] = placed("settlements"), before = tiles("settlement").length, all = region().settlements.entries.length;
        const taken = new Set(placed("settlements").map(({ cell }) => `${cell.x},${cell.y}`));
        const free = [...region().geography.map.grid.cells.keys()].find(key => !taken.has(key)).split(",").map(Number);
        await scene().tiles.get(first.tileId).update({ x: free[0] * 100 + 50, y: free[1] * 100 + 50 });
        await scene().tiles.get(second.tileId).delete();
        await runPhase(fw, "settlements");

        expect(first.cell).toEqual({ x: free[0], y: free[1] });
        expect(second).toMatchObject({ cell: null, isRemoved: true });
        const added = region().settlements.entries.slice(all).filter(({ cell }) => cell).length;
        expect(tiles("settlement")).toHaveLength(before - 1 + added);
        expect(drawings("principality").filter(drawing => flags(drawing).isLabel)).toHaveLength(2);
    });

    test("a new Geography places everything again, and keeps the ruins", async ({ fw }) => {
        await buildRegion(fw);
        const ruins = tiles("ruin").map(({ id }) => id), old = tiles("settlement").map(({ id }) => id);
        const pages = ["settlements", "hazards"].map(id => journalOf(id).pages.length);
        await runPhase(fw, "geography");
        expect(tiles("ruin").map(({ id }) => id)).toEqual(ruins);
        expect(tiles("settlement").some(({ id }) => old.includes(id))).toBe(false);
        expect(tiles("settlement")).toHaveLength(placed("settlements").length);
        expect(tiles("lair")).toHaveLength(placed("hazards").length);
        expect(scene().notes.size).toBe(scene().tiles.size);
        expect(["settlements", "hazards"].map(id => journalOf(id).pages.length)).toEqual(pages);
        expect(drawings("principality").filter(drawing => flags(drawing).isLabel)).toHaveLength(2);
    });

    test("places settlements that were rolled before the map existed", async ({ fw }) => {
        await buildRegion(fw, ["princes", "settlements", "geography"]);
        expect(tiles("settlement").length).toBeGreaterThan(0);
    });

    test("says in chat what did not fit on a small map", async ({ fw }) => {
        await game.settings.set(MODULE, "placeOnMap", true);
        await openWizard(fw, "sceneName=Test Region mapSize=5x5");
        await runPhase(fw, "geography");
        await runPhase(fw, "princes", { dice: [[100, 1, 100]] });
        await runPhase(fw, "settlements");
        const missing = region().settlements.entries.filter(({ cell }) => !cell).length;
        expect(missing).toBeGreaterThan(0);
        expect(lastMessage().content).toContain(`No room on the map for ${missing} of them`);
    });
});
