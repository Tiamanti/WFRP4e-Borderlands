import { describe, expect } from "vitest";
import { test } from "./fw.mjs";
import { donePhases, region, runPhase } from "./wizard.mjs";

const setting = (key, value) => game.settings.set("wfrp4e-borderlands", key, value);
const buttons = () => [...ui.scenes.element.querySelectorAll("button.create-borderland")];
const dialog = () => document.querySelector("#borderlands-region-details");
const field = name => dialog().querySelector("form").elements[name];
const wizard = () => document.querySelector("#borderlands-wizard");

async function openDialog(fw) {
    await ui.scenes.render({ force: true });
    await fw.user.click(buttons()[0]);
    await fw.waitForElement("#borderlands-region-details form");
}

function fill(values) {
    for (const [name, value] of Object.entries(values)) {
        const input = field(name);
        if (input.type === "checkbox") input.checked = value;
        else input.value = value;
        input.dispatchEvent(new Event("change", { bubbles: true }));
    }
}

const submit = fw => fw.user.click(dialog().querySelector('[data-action="ok"]'));

describe("Create Borderland button", () => {
    test("is shown once in the Scenes tab, however often the tab renders", async () => {
        await ui.scenes.render({ force: true });
        await ui.scenes.render({ parts: ["directory"] });
        await ui.scenes.render({ parts: ["header"] });
        expect(buttons().map(button => button.textContent.trim())).toEqual(["Create Borderland"]);
    });

    test("asks for the details first, with the settings as defaults", async ({ fw }) => {
        await setting("defaultMapSize", "12x9");
        await setting("defaultGridShape", "hex");
        await setting("generateNames", false);
        await openDialog(fw);
        expect(wizard()).toBeNull();
        expect([field("width").value, field("height").value]).toEqual(["12", "9"]);
        expect([field("defaultGridShape").value, field("mapStyle").value]).toEqual(["hex", "colored"]);
        expect(["mapLegend", "banLargeRegions", "generateNames"].map(name => field(name).checked)).toEqual([true, false, false]);
        expect(dialog().textContent).not.toContain("BORDERLANDS.");

        await submit(fw);
        await fw.waitForElement("#borderlands-wizard [data-phase]");
        expect(region().geography).toMatchObject({ sceneName: "Borderlands", mapSize: { width: 12, height: 9 } });
        expect(donePhases()).toEqual([]);
    });

    test("generates the region with the chosen details, and leaves the settings alone", async ({ fw }) => {
        await openDialog(fw);
        fill({ sceneName: "The Howling Hills", width: 7, height: 6, defaultGridShape: "hex", generateNames: false });
        await submit(fw);
        await fw.waitForElement("#borderlands-wizard [data-phase]");
        await runPhase(fw, "geography");

        const scene = game.scenes.get(region().geography.sceneId);
        expect(scene.name).toBe("The Howling Hills");
        expect(scene.grid.type).toBe(CONST.GRID_TYPES.HEXODDR);
        expect(scene.drawings.filter(drawing => drawing.flags["wfrp4e-borderlands"].terrain)).toHaveLength(7 * 6);
        expect(game.settings.get("wfrp4e-borderlands", "defaultGridShape")).toBe("square");

        await runPhase(fw, "ruins");
        await runPhase(fw, "princes");
        const { entries } = await runPhase(fw, "settlements");
        expect(entries.length).toBeGreaterThan(0);
        expect(entries.filter(({ name }) => name)).toEqual([]);
    });

    test("only offers the legend for illustrated maps", async ({ fw }) => {
        await openDialog(fw);
        expect(field("mapLegend").disabled).toBe(true);
        fill({ mapStyle: "illustrated" });
        expect(field("mapLegend").disabled).toBe(false);
    });

    for (const [name, value] of [["width", ""], ["width", "0"], ["height", "101"], ["height", "7.5"]]) {
        test(`does not accept "${value}" as ${name}`, async ({ fw }) => {
            await openDialog(fw);
            fill({ [name]: value });
            await submit(fw);
            await fw.settle();
            expect(dialog()).not.toBeNull();
            expect(wizard()).toBeNull();
        });
    }

    test("does nothing when the dialog is closed", async ({ fw }) => {
        await openDialog(fw);
        await foundry.applications.instances.get("borderlands-region-details").close();
        await fw.settle();
        expect(wizard()).toBeNull();
    });
});
