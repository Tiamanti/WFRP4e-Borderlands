import { describe, expect } from "vitest";
import { test } from "./fw.mjs";
import { donePhases, region } from "./wizard.mjs";

const buttons = () => [...ui.scenes.element.querySelectorAll("button.create-borderland")];

describe("Create Borderland button", () => {
    test("is shown once in the Scenes tab, however often the tab renders", async () => {
        await ui.scenes.render({ force: true });
        await ui.scenes.render({ parts: ["directory"] });
        await ui.scenes.render({ parts: ["header"] });
        expect(buttons().map(button => button.textContent.trim())).toEqual(["Create Borderland"]);
    });

    test("opens the wizard for a new region with the default settings", async ({ fw }) => {
        await game.settings.set("wfrp4e-borderlands", "defaultMapSize", "12x9");
        await ui.scenes.render({ force: true });
        await fw.user.click(buttons()[0]);
        await fw.waitForElement("#borderlands-wizard [data-phase]");
        expect(region().geography).toMatchObject({ sceneName: "Borderlands", mapSize: { width: 12, height: 9 } });
        expect(donePhases()).toEqual([]);
    });
});
