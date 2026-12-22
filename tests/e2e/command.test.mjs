import { describe, expect } from "vitest";
import { test } from "./fw.mjs";
import { donePhases, openWizard, region, warnings } from "./wizard.mjs";

describe("/borderlands", () => {
    test("opens the wizard with all six phases to do", async ({ fw }) => {
        await openWizard(fw);
        const labels = [...document.querySelectorAll("#borderlands-wizard .borderlands-wizard__phase-label")].map(l => l.textContent);
        expect(labels).toEqual(["1. Geography", "2. Ancient Ruins", "3. Princes", "4. Relationships", "5. Settlements", "6. Monsters & Hazards"]);
        expect(donePhases()).toEqual([]);
    });

    test("takes the region's name and map size", async ({ fw }) => {
        await openWizard(fw, "Masserschloss mapSize=15x10");
        expect(region().geography).toMatchObject({ sceneName: "Masserschloss", mapSize: { width: 15, height: 10 } });
    });

    test("takes a name with spaces after sceneName=", async ({ fw }) => {
        await openWizard(fw, "sceneName=The Howling Hills mapSize=15x10");
        expect(region().geography).toMatchObject({ sceneName: "The Howling Hills", mapSize: { width: 15, height: 10 } });
    });

    // The command's own example. Only the first word is used.
    test.fails("takes a name with spaces, as in the example in /help", async ({ fw }) => {
        await openWizard(fw, "My Region mapSize=15x15");
        expect(region().geography.sceneName).toBe("My Region");
    });

    test("without arguments uses the default name and the Default Map Size setting", async ({ fw }) => {
        await game.settings.set("wfrp4e-borderlands", "defaultMapSize", "12x9");
        await openWizard(fw, "");
        expect(region().geography).toMatchObject({ sceneName: "Borderlands", mapSize: { width: 12, height: 9 } });
    });

    test("warns about an invalid map size and uses the default", async ({ fw }) => {
        await openWizard(fw, "Test mapSize=huge");
        expect(warnings()).toEqual([expect.stringContaining('Invalid map size "huge"')]);
        expect(region().geography.mapSize).toEqual({ width: 20, height: 20 });
    });

    test("is refused for players", async ({ fw }) => {
        const player = await fw.openAsUser("Player");
        try {
            await player.sendChatCommand("/borderlands Test");
            const error = await player.waitFor(() => document.querySelector("#notifications .notification.error")?.textContent.trim());
            expect(error).toBe(game.i18n.localize("BORDERLANDS.GMOnly"));
            expect(await player.executeInFoundry(() => foundry.applications.instances.has("borderlands-wizard"))).toBe(false);
        } finally {
            await player.close();
        }
    });
});
