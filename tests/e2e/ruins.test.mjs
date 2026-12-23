import { afterEach, describe, expect, vi } from "vitest";
import { test } from "./fw.mjs";
import { BROKEN_TEXT, donePhases, journalOf, lastMessage, openWizard, phaseButton, region, runPhase, shufflePages, warnings } from "./wizard.mjs";

const THREE_RUINS = { dice: [[100, 1, 30]] };
const scene = () => game.scenes.get(region().geography.sceneId);
const pageNames = () => journalOf("ruins").pages.map(page => page.name);

/** The centres of all painted squares or hexes. */
const centres = () => scene().drawings.filter(drawing => drawing.flags["wfrp4e-borderlands"].terrain)
    .map(({ x, y, shape }) => ({ x: x + shape.width / 2, y: y + shape.height / 2 }));

afterEach(() => vi.restoreAllMocks());

describe("Ancient Ruins", () => {
    test("asks for Geography first", async ({ fw }) => {
        await openWizard(fw);
        await fw.user.click(phaseButton("ruins"));
        await fw.settle();
        expect(warnings()).toEqual([expect.stringContaining("Run the Geography phase first")]);
        expect(donePhases()).toEqual([]);
    });

    test("describes every ruin on a page of its own", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "geography");
        const { entries } = await runPhase(fw, "ruins", THREE_RUINS);
        const { journal, pages } = journalOf("ruins");

        expect(entries).toHaveLength(3);
        expect(journal.name).toBe("Test Region - Ancient Ruins");
        expect(pages).toHaveLength(3);
        entries.forEach((ruin, i) => {
            const { html } = pages.find(page => page.name === `Ruin ${i + 1}: ${ruin.type}`);
            for (const text of [ruin.menace, ruin.reason, ...ruin.purpose]) expect(html.textContent).toContain(text);
            expect(html.textContent).not.toMatch(BROKEN_TEXT);
        });
        expect(lastMessage().content).toContain("3 ruins generated");
    });

    for (const shape of ["square", "hex"]) {
        test(`puts a hidden tile and a pin in the middle of a different ${shape} for every ruin`, async ({ fw }) => {
            await game.settings.set("wfrp4e-borderlands", "defaultGridShape", shape);
            await openWizard(fw);
            await runPhase(fw, "geography");
            await runPhase(fw, "ruins", THREE_RUINS);

            const cells = scene().tiles.map(tile => centres().findIndex(({ x, y }) => Math.hypot(x - tile.x, y - tile.y) < 2));
            expect(cells).toHaveLength(3);
            expect(cells).not.toContain(-1);
            expect(new Set(cells).size).toBe(3);
            for (const tile of scene().tiles) {
                expect(tile).toMatchObject({ hidden: true, width: 120, height: 120 });
                expect(tile.texture.src).toContain("places/ruin.webp");
                expect(scene().notes.filter(({ x, y }) => x === tile.x && y === tile.y)).toHaveLength(1);
            }
            for (const note of scene().notes) expect(note.entryId).toBe(region().ruins.journalId);
        });
    }

    test("links every pin to the page of its own ruin", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "geography");
        shufflePages();
        const { entries, journalId } = await runPhase(fw, "ruins", THREE_RUINS);

        const pages = entries.map(({ cell }) => {
            const note = scene().notes.find(({ x, y }) => x === cell.x * 100 + 50 && y === cell.y * 100 + 50);
            return game.journal.get(journalId).pages.get(note.pageId).name;
        });
        expect(pages).toEqual(entries.map((ruin, i) => `Ruin ${i + 1}: ${ruin.type}`));
    });

    test("a re-run adds to the same journal and continues the numbering", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "geography");
        const { journalId } = await runPhase(fw, "ruins", THREE_RUINS);
        const second = await runPhase(fw, "ruins", { dice: [[100, 1, 5]] });

        expect(second.journalId).toBe(journalId);
        expect(second.entries).toHaveLength(4);
        expect([scene().notes.size, scene().tiles.size]).toEqual([4, 4]);
        expect(pageNames().map(name => name.split(":")[0]).sort()).toEqual(["Ruin 1", "Ruin 2", "Ruin 3", "Ruin 4"]);
    });
});
