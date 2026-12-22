import { describe, expect } from "vitest";
import { test } from "./fw.mjs";
import { BROKEN_TEXT, journalOf, lastMessage, openWizard, region, runPhase, warnings } from "./wizard.mjs";

const scene = () => game.scenes.get(region().geography.sceneId);
const flags = drawing => drawing.flags["wfrp4e-borderlands"];
const cells = () => scene().drawings.filter(drawing => flags(drawing).terrain);
const setting = (key, value) => game.settings.set("wfrp4e-borderlands", key, value);

describe("Geography", () => {
    test("creates a lit, active scene covered by one drawing per square", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "geography");

        expect(scene()).toMatchObject({ name: "Test Region", active: true, width: 800, height: 600, padding: 0 });
        expect(scene().grid.type).toBe(CONST.GRID_TYPES.SQUARE);
        expect(scene().grid).toMatchObject({ distance: 4, units: "mi" });
        expect(scene().environment.globalLight.enabled).toBe(true);

        const corners = cells().map(({ x, y }) => `${x},${y}`);
        expect(corners).toHaveLength(8 * 6);
        expect(new Set(corners).size).toBe(8 * 6);
        for (const { x, y, shape, text } of cells()) {
            expect(shape).toMatchObject({ type: "r", width: 100, height: 100 });
            expect(x + shape.width).toBeLessThanOrEqual(800);
            expect(y + shape.height).toBeLessThanOrEqual(600);
            expect(text).not.toBe("");
        }
    });

    test("paints hexes on a hex grid, all inside the scene", async ({ fw }) => {
        await setting("defaultGridShape", "hex");
        await openWizard(fw);
        await runPhase(fw, "geography");

        expect(scene().grid.type).toBe(CONST.GRID_TYPES.HEXODDR);
        expect(scene().grid).toMatchObject({ distance: 4, units: "mi" });
        expect(cells()).toHaveLength(8 * 6);
        expect(scene().drawings.some(drawing => flags(drawing).feature === "HexBorderFiller")).toBe(true);
        const { width, height } = scene();
        for (const drawing of scene().drawings.filter(d => flags(d).terrain || flags(d).feature === "HexBorderFiller")) {
            expect(drawing.shape.type).toBe("p");
            expect(drawing.x).toBeGreaterThanOrEqual(-1);
            expect(drawing.y).toBeGreaterThanOrEqual(-1);
            expect(drawing.x + drawing.shape.width).toBeLessThanOrEqual(width + 1);
            expect(drawing.y + drawing.shape.height).toBeLessThanOrEqual(height + 1);
        }
    });

    test("draws at least one river", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "geography");
        const rivers = scene().drawings.filter(drawing => flags(drawing).feature === "River");
        expect(rivers.length).toBeGreaterThan(0);
        for (const river of rivers) expect(river.shape.points.length).toBeGreaterThanOrEqual(4);
    });

    test("describes the rolled terrain in a journal, and lists the rolls for the GM only", async ({ fw }) => {
        await openWizard(fw);
        // Forested Hills, 60 squares: enough to fill the map with one roll.
        const { log } = await runPhase(fw, "geography", { dice: [[100, 1, 16], [100, 1, 60]] });
        expect(log).toHaveLength(1);

        const { journal, pages } = journalOf("geography");
        expect(journal.name).toBe("Test Region - Geography");
        expect(journal.folder.name).toBe("Test Region");
        expect(journal.sheet.rendered).toBe(true);
        expect(pages[0].html.textContent).toContain("Forested Hills");
        expect(pages[0].html.textContent).not.toMatch(BROKEN_TEXT);

        expect(lastMessage().content).toContain("Forested Hills — 60 squares (16)");
        expect(lastMessage().whisper).toEqual([game.user.id]);
    });

    test("uses colored cells when the illustrated map cannot be painted", async ({ fw }) => {
        await setting("mapStyle", "illustrated");
        await openWizard(fw);
        await runPhase(fw, "geography");
        expect(warnings()).toEqual([expect.stringContaining("uses colored cells instead")]);
        expect(cells()).toHaveLength(8 * 6);
    });

    test("a re-run measures an older scene in miles, but keeps a distance the GM chose", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "geography");
        await scene().update({ grid: game.system.grid });
        await runPhase(fw, "geography");
        expect(scene().grid).toMatchObject({ distance: 4, units: "mi" });
        await scene().update({ "grid.distance": 6, "grid.units": "km" });
        await runPhase(fw, "geography");
        expect(scene().grid).toMatchObject({ distance: 6, units: "km" });
    });

    test("a re-run repaints the same scene and keeps its grid", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "geography");
        const before = scene();
        const old = before.drawings.map(drawing => drawing.id);

        await setting("defaultGridShape", "hex");
        await runPhase(fw, "geography");

        expect(scene()).toBe(before);
        expect(scene().grid.type).toBe(CONST.GRID_TYPES.SQUARE);
        expect(cells()).toHaveLength(8 * 6);
        expect(scene().drawings.filter(drawing => old.includes(drawing.id))).toEqual([]);
    });
});
