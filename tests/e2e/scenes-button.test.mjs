import { describe, expect } from "vitest";
import { test } from "./fw.mjs";
import { donePhases, phaseButton, region, runPhase, warnings } from "./wizard.mjs";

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

const submit = (fw, action = "ok") => fw.user.click(dialog().querySelector(`[data-action="${action}"]`));

async function runAutomatically(fw, values = {}) {
    await openDialog(fw);
    fill({ sceneName: "Automatic Region", width: 8, height: 6, ...values });
    await submit(fw, "automatic");
    const infos = () => [...document.querySelectorAll("#notifications .notification.info")].map(n => n.textContent.trim());
    await fw.waitFor(() => [...document.querySelectorAll("#notifications .notification")].some(n => n.textContent.includes("is ready")), 60_000);
    await fw.settle();
    return infos();
}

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

    test("Continue Automatically runs all phases in order, without opening the journals", async ({ fw }) => {
        // One prince in ten regions is alone, and then Relationships are skipped.
        let infos;
        do infos = await runAutomatically(fw, { lairStyle: "many" }); while (region().princes.entries.length < 2);
        expect(donePhases()).toEqual(["geography", "ruins", "princes", "relationships", "settlements", "hazards"]);
        expect(infos.some(text => text.includes("Automatic Region is ready"))).toBe(true);
        expect(region().hazards.entries.length).toBeGreaterThanOrEqual(10);
        expect(game.journal.filter(journal => journal.sheet.rendered)).toEqual([]);
        expect(phaseButton("geography").disabled).toBe(false);
        expect(warnings()).toEqual([]);
        const order = game.messages.contents.slice(-6).map(message => message.content.match(/— (.+?) Results/)[1]);
        expect(order).toEqual(["Geography", "Ancient Ruins", "Princes", "Relationships", "Settlements", "Hazards"]);
    });

    test("uses the number of lairs from the popup instead of asking", async ({ fw }) => {
        await openDialog(fw);
        fill({ lairStyle: "few" });
        await submit(fw);
        await fw.waitForElement("#borderlands-wizard [data-phase]");
        await fw.queueDiceOverride(10, 1, 1);
        await fw.user.click(phaseButton("hazards"));
        await fw.waitFor(() => game.messages.size > 0, 20_000);
        await fw.settle();
        expect(region().hazards.entries).toHaveLength(1);
    });

    test("does nothing when the dialog is closed", async ({ fw }) => {
        await openDialog(fw);
        await foundry.applications.instances.get("borderlands-region-details").close();
        await fw.settle();
        expect(wizard()).toBeNull();
    });
});
