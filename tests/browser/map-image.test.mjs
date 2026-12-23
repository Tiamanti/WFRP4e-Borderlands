import { test as base, expect } from "@playwright/test";
import { FoundryTestFramework } from "foundryvtt-test-framework";

const test = base.extend({
    fw: [async ({}, use) => {
        const fw = await new FoundryTestFramework(JSON.parse(process.env.FOUNDRY_TEST_CONFIG)).start();
        await use(fw);
        await fw.stop();
    }, { scope: "worker", timeout: 120_000 }],
});

/** Opens the wizard, runs Geography and describes the scene it made. The map always has a Tor. */
async function runGeography(fw, { shape = "hex", isRerun = false } = {}) {
    await fw.executeInFoundry(async ({ shape, isRerun }) => {
        if (!isRerun) {
            await foundry.applications.instances.get("borderlands-wizard")?.close();
            await game.settings.set("wfrp4e-borderlands", "defaultGridShape", shape);
            ui.chat.processMessage("/borderlands sceneName=Test Region mapSize=10x8");
        }
    }, { shape, isRerun });
    await fw.waitForSelector('#borderlands-wizard [data-phase="geography"]');
    // Table 1-1 gives a special feature for more than 100, which takes the bonus of an earlier roll.
    for (const roll of [[100, 1, 6], [100, 1, 20], [100, 1, 100], [10, 1, 7], [100, 1, 8], [100, 1, 80]]) await fw.queueDiceOverride(...roll);
    const before = await fw.executeInFoundry(() => game.messages.size);
    await fw.executeInFoundry(() => document.querySelector('#borderlands-wizard [data-phase="geography"]').click());
    await fw.waitFor(count => game.messages.size > count, 60_000, before);
    await fw.waitFor(() => !canvas.loading && canvas.drawings.placeables.length === canvas.scene.drawings.size
        && canvas.drawings.placeables.every(drawing => drawing.text || !drawing.document.text));
    return fw.executeInFoundry(async () => {
        const { region } = foundry.applications.instances.get("borderlands-wizard");
        const scene = game.scenes.get(region.geography.sceneId);
        const src = scene.initialLevel.background.src;
        const result = {
            id: scene.id, src, width: scene.width, height: scene.height,
            thumb: scene.thumb, gridAlpha: scene.grid.alpha,
            rightmost: Math.max(...scene.drawings.map(drawing => drawing.x + drawing.shape.width)),
            doubled: canvas.drawings.placeables.filter(d => d.shape.children.filter(child => child instanceof PIXI.Text).length > 1).length,
            drawings: scene.drawings.map(drawing => drawing.flags["wfrp4e-borderlands"].terrain),
            warnings: [...document.querySelectorAll("#notifications .warning, #notifications .error")].map(n => n.textContent),
        };
        if (!src) return result;
        const response = await fetch(foundry.utils.getRoute(src));
        const image = await createImageBitmap(await response.blob());
        const ctx = new OffscreenCanvas(40, 40).getContext("2d");
        ctx.drawImage(image, 0, 0, 40, 40);
        const { data } = ctx.getImageData(0, 0, 40, 40);
        const alpha = data.filter((_, i) => i % 4 === 3);
        return { ...result, type: response.headers.get("content-type"), imageWidth: image.width, imageHeight: image.height, isOpaque: alpha.every(a => a === 255) };
    });
}

for (const shape of ["hex", "square"]) {
    test(`paints a ${shape} map as one WebP background`, async ({ fw }) => {
        const map = await runGeography(fw, { shape });
        expect(map.warnings).toEqual([]);
        expect(map.src).toContain(`worlds/borderlands-test/borderlands/${map.id}.webp`);
        expect(map).toMatchObject({ type: "image/webp", isOpaque: true });
        expect(map.imageWidth).toBe(Math.round(map.width * 2));
        expect(map.imageHeight).toBe(Math.round(map.height * 2));
        expect(map.thumb).toBeTruthy();
        // The legend is to the right of the 10 columns, and the grid is part of the picture.
        expect(map.width).toBeGreaterThan(14 * 100);
        expect(map.rightmost).toBeLessThanOrEqual(10.5 * 100);
        expect(map.gridAlpha).toBe(0);
        // Only special features are labelled.
        expect(map.drawings).toEqual(["Tor"]);
        expect(map.doubled).toBe(0);
        await fw.executeInFoundry(async () => {
            await Promise.all([...foundry.applications.instances.values()].filter(app => app.hasFrame).map(app => app.close()));
            ui.notifications.clear();
        });
        await fw.screenshot(`map-${shape}.png`);
    });
}

test("shows every label of a new map with colored cells once", async ({ fw }) => {
    await fw.executeInFoundry(() => game.settings.set("wfrp4e-borderlands", "mapStyle", "colored"));
    try {
        const map = await runGeography(fw);
        expect(map.drawings.filter(Boolean)).toHaveLength(10 * 8);
        expect(map.doubled).toBe(0);
    } finally {
        await fw.executeInFoundry(() => game.settings.set("wfrp4e-borderlands", "mapStyle", "illustrated"));
    }
});

test("the legend can be turned off", async ({ fw }) => {
    const first = await runGeography(fw);
    await fw.executeInFoundry(() => game.settings.set("wfrp4e-borderlands", "mapLegend", false));
    try {
        const map = await runGeography(fw, { isRerun: true });
        expect(map.width).toBeLessThan(first.width);
        expect(map.imageWidth).toBe(Math.round(map.width * 2));
        expect(map.gridAlpha).toBeCloseTo(0.2);
        expect(map.warnings).toEqual([]);
    } finally {
        await fw.executeInFoundry(() => game.settings.set("wfrp4e-borderlands", "mapLegend", true));
    }
});

test("the popup of the Create Borderland button checks the size, and its choices beat the settings", async ({ fw }) => {
    await fw.executeInFoundry(async () => {
        await foundry.applications.instances.get("borderlands-wizard")?.close();
        await ui.scenes.render({ force: true });
        ui.scenes.element.querySelector("button.create-borderland").click();
    });
    await fw.waitForSelector("#borderlands-region-details form");
    await fw.screenshot("region-details.png");
    const submit = values => fw.executeInFoundry(values => {
        const { elements } = document.querySelector("#borderlands-region-details form");
        for (const [name, value] of Object.entries(values)) elements[name][typeof value === "boolean" ? "checked" : "value"] = value;
        document.querySelector('#borderlands-region-details [data-action="ok"]')?.click();
    }, values);
    await submit({ sceneName: "Popup Region", width: 0, height: 8, defaultGridShape: "square", mapLegend: false });
    expect(await fw.executeInFoundry(() => Boolean(document.querySelector("#borderlands-region-details form:invalid")))).toBe(true);
    await submit({ width: 10 });
    const map = await runGeography(fw, { isRerun: true });
    expect(map).toMatchObject({ width: 10 * 100, height: 8 * 100, warnings: [] });
    expect(map.src).toBeTruthy();
});

test("Continue Automatically builds a whole region", async ({ fw }) => {
    const before = await fw.executeInFoundry(async () => {
        await Promise.all([...foundry.applications.instances.values()].filter(app => app.hasFrame).map(app => app.close()));
        ui.notifications.clear();
        await ui.scenes.render({ force: true });
        ui.scenes.element.querySelector("button.create-borderland").click();
        return game.messages.size;
    });
    await fw.waitForSelector("#borderlands-region-details form");
    await fw.executeInFoundry(() => {
        const dialog = document.querySelector("#borderlands-region-details");
        const { elements } = dialog.querySelector("form");
        elements.sceneName.value = "Automatic Region";
        elements.placeOnMap.checked = true;
        dialog.querySelector('[data-action="automatic"]').click();
    });
    await fw.waitFor(() => [...document.querySelectorAll("#notifications .notification")].some(n => n.textContent.includes("Automatic Region is ready")), 60_000);
    const result = await fw.executeInFoundry(() => ({
        messages: game.messages.size,
        warnings: [...document.querySelectorAll("#notifications .warning, #notifications .error")].map(n => n.textContent),
        journals: [...foundry.applications.instances.values()].filter(app => app.document?.documentName === "JournalEntry").length,
        kinds: Object.groupBy(canvas.tiles.placeables.map(tile => `${tile.document.flags["wfrp4e-borderlands"].kind}${tile.document.hidden ? " hidden" : ""}`), kind => kind),
        missing: canvas.tiles.placeables.filter(tile => !tile.texture?.valid).length,
        doubled: canvas.drawings.placeables.filter(d => d.shape.children.filter(child => child instanceof PIXI.Text).length > 1).length,
        princes: foundry.applications.instances.get("borderlands-wizard").region.princes.entries.length,
    }));
    expect(result).toMatchObject({ warnings: [], journals: 0, missing: 0, doubled: 0 });
    expect(Object.keys(result.kinds).sort()).toEqual(["lair hidden", "ruin hidden", "settlement"]);
    // A region with one prince has no Relationships.
    expect(result.messages - before).toBe(result.princes > 1 ? 6 : 5);
    await fw.executeInFoundry(async () => {
        await Promise.all([...foundry.applications.instances.values()].filter(app => app.hasFrame).map(app => app.close()));
        ui.notifications.clear();
        document.querySelector("#chat-notifications")?.replaceChildren();
        if (game.paused) await game.togglePause(false);
    });
    await fw.screenshot("automatic.png");

    // The last settlement on a page, so that the journal has to scroll to it.
    const pin = await fw.executeInFoundry(async () => {
        const note = canvas.notes.placeables.filter(({ document }) => document.flags["wfrp4e-borderlands"].kind === "settlement").at(-1);
        const looks = () => [note.controlIcon.bg.visible, note.controlIcon.border.visible];
        const idle = looks();
        note._onHoverIn(new Event("pointerover"), { hoverOutOthers: false });
        note.applyRenderFlags();
        const hovered = looks();
        note._onClickLeft2(new Event("click"));
        return { idle, hovered, anchor: note.document.flags["wfrp4e-borderlands"].anchor, journalId: note.document.entryId, pageId: note.document.pageId };
    });
    expect(pin).toMatchObject({ idle: [false, false], hovered: [false, true] });
    await fw.waitFor(({ journalId, pageId, anchor }) => {
        const page = game.journal.get(journalId).sheet.element?.querySelector(`[data-page-id="${pageId}"].journal-entry-page`);
        return [...page?.querySelectorAll("h3") ?? []].some(heading => heading.dataset.anchor === anchor);
    }, 10_000, pin);
});

test("a re-run replaces the image, and colored cells remove it", async ({ fw }) => {
    const first = await runGeography(fw);
    const second = await runGeography(fw, { isRerun: true });
    expect(second.id).toBe(first.id);
    expect(second.src.split("?")[0]).toBe(first.src.split("?")[0]);
    expect(second.src).not.toBe(first.src);
    expect(second.doubled).toBe(0);

    await fw.executeInFoundry(() => game.settings.set("wfrp4e-borderlands", "mapStyle", "colored"));
    try {
        const colored = await runGeography(fw, { isRerun: true });
        expect(colored.src ?? null).toBeNull();
        expect(colored.drawings.filter(Boolean)).toHaveLength(10 * 8);
        expect(colored.doubled).toBe(0);
        expect(colored.width).toBeLessThanOrEqual(10.5 * 100);
        expect(colored.gridAlpha).toBeCloseTo(0.2);
    } finally {
        await fw.executeInFoundry(() => game.settings.set("wfrp4e-borderlands", "mapStyle", "illustrated"));
    }
});
