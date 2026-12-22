import { join } from "node:path";
import { inject, test as vitestTest } from "vitest";
import { HeadlessFoundry } from "foundryvtt-test-framework/headless";

const MODULE = "wfrp4e-borderlands";

// Foundry's client boots once per worker process and is shared by every test file.
const fw = await (globalThis.__headlessFoundry ??= new HeadlessFoundry(inject("foundry")).start());

// Foundry schedules a canvas update when a scene changes size, even without a canvas.
canvas.app ??= { ticker: { addOnce() {} } };

// wfrp4e 10.2.1 throws whenever an NPC gets a talent, after doing everything else. Fixed in its sources, so remove
// this with the next version.
const Talent = CONFIG.Item.dataModels.talent.prototype;
const onCreateTalent = Talent._onCreate;
Talent._onCreate = function (...args) {
    return onCreateTalent.apply(this, args).catch(error => {
        if (!error.message.includes("handleTalentAdvancement")) throw error;
    });
};

const collections = () => [game.scenes, game.journal, game.actors, game.folders];
const original = new Set(collections().flatMap(collection => collection.map(document => document.uuid)));

/** Everything a test may leave behind. Runs before each test, so a failure can still be inspected in the logs. */
async function resetWorld() {
    for (const app of [...foundry.applications.instances.values()]) {
        if (app.id === "borderlands-wizard" || app.options.classes.some(c => c === "journal-entry" || c === "dialog")) await app.close();
    }
    for (const collection of collections()) {
        const created = collection.filter(document => !original.has(document.uuid)).map(document => document.id);
        if (created.length) await collection.documentClass.deleteDocuments(created);
    }
    for (const setting of game.settings.settings.values()) {
        if (setting.namespace === MODULE) await game.settings.set(MODULE, setting.key, setting.default);
    }
    // The simulated DOM cannot paint. tests/browser covers illustrated maps.
    await game.settings.set(MODULE, "mapStyle", "colored");
    ui.notifications.clear();
    await fw.clearChat();
}

/** Vitest's `test` with the Foundry client as the `fw` fixture. Saves the page HTML on failure. */
export const test = (name, fn) => vitestTest(name, async ({ task }) => {
    await resetWorld();
    try {
        await fn({ fw });
    } catch (error) {
        const path = await fw.screenshot(join(import.meta.dirname, "../../test-results", `${task.name.replace(/[^\w-]+/g, "-")}.html`));
        error.message += `\nPage HTML at failure: ${path}`;
        throw error;
    }
});

/** A known bug: passes while `fn` fails. Once the bug is fixed this fails, and should become a normal `test`. */
test.fails = (name, fn) => vitestTest.fails(name, async () => {
    await resetWorld();
    await fn({ fw });
});
