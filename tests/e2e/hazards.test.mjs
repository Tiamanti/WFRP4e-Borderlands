import { afterEach, describe, expect, vi } from "vitest";
import { MONSTER_TYPE_TABLE } from "../../src/tables/hazards.mjs";
import { test } from "./fw.mjs";
import { BROKEN_TEXT, donePhases, journalOf, lastMessage, openWizard, phaseButton, runPhase, shufflePages } from "./wizard.mjs";

const ONE_LAIR = [10, 1, 1];
const GREENSKIN = [10, 1, 5];
const d10 = values => values.map(value => [10, 1, value]);
const pageNumbers = () => journalOf("hazards").pages.map(page => Number(page.name.match(/^Lair (\d+)/)[1]));

afterEach(() => vi.restoreAllMocks());

describe("Hazards", () => {
    for (const [lairs, count] of [["few", 1], ["moderate", 5], ["many", 10]]) {
        test(`creates ${count} lair${count === 1 ? "" : "s"} for a 1 when the GM picks "${lairs}"`, async ({ fw }) => {
            await openWizard(fw);
            const { entries } = await runPhase(fw, "hazards", { lairs, dice: [ONE_LAIR] });

            expect(entries).toHaveLength(count);
            expect(journalOf("hazards").journal.name).toBe("Test Region - Hazards");
            expect(pageNumbers().sort((a, b) => a - b)).toEqual(entries.map((_, i) => i + 1));
            expect(lastMessage().content).toContain(`${count} lair${count === 1 ? "" : "s"} generated`);
        });
    }

    for (const { max, type } of MONSTER_TYPE_TABLE) {
        test(`describes a ${type} lair`, async ({ fw }) => {
            await openWizard(fw);
            // A Greenskin horde of over 1000 has a test of its own.
            const numbers = type === "Greenskin" ? [4, 4, 1, 4, 1] : [];
            const { entries } = await runPhase(fw, "hazards", { dice: [ONE_LAIR, ...d10([max, ...numbers])] });
            expect(entries.map(lair => lair.type)).toEqual([type]);
            const [page] = journalOf("hazards").pages;
            expect(page.html.textContent).toContain(`Type: ${type}`);
            expect(page.name + page.html.textContent + lastMessage().content).not.toMatch(BROKEN_TEXT);
        });
    }

    test.fails("names the leader of a Greenskin horde", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "hazards", { dice: [ONE_LAIR, GREENSKIN, ...d10([1, 1, 1, 1, 4])] });
        // Shows "Black Orcss".
        expect(journalOf("hazards").pages[0].html.textContent).toMatch(/Leader: Black Orcs\b/);
    });

    // Most results of Table 1-2 have no size, and are shown as "null squares".
    test.fails("gives a horde of over 1000 a raiding area", async ({ fw }) => {
        await openWizard(fw);
        const FERTILE_VALLEY = 3;
        await runPhase(fw, "hazards", { dice: [ONE_LAIR, GREENSKIN, ...d10([10, 10, 1, 1, 1, FERTILE_VALLEY])] });
        const text = journalOf("hazards").pages[0].html.textContent;
        expect(text).toContain("Fertile Valley");
        expect(text).not.toMatch(BROKEN_TEXT);
    });

    test("closing the question creates nothing", async ({ fw }) => {
        await openWizard(fw);
        await fw.user.click(phaseButton("hazards"));
        await fw.waitForElement('.dialog [data-action="few"]');
        await fw.user.click(document.querySelector('.dialog [data-action="close"]'));
        await fw.settle();
        expect(donePhases()).toEqual([]);
        expect(game.messages.size).toBe(0);
    });

    test("a re-run adds to the same journal and continues the numbering", async ({ fw }) => {
        await openWizard(fw);
        const first = await runPhase(fw, "hazards", { dice: [ONE_LAIR] });
        const second = await runPhase(fw, "hazards", { dice: [ONE_LAIR] });
        expect(second.journalId).toBe(first.journalId);
        expect(pageNumbers().sort()).toEqual([1, 2]);
    });

    // Without a `sort` value the journal lists the pages in the order Foundry happened to store them.
    test.fails("lists the lairs in order", async ({ fw }) => {
        await openWizard(fw);
        shufflePages();
        await runPhase(fw, "hazards", { lairs: "moderate", dice: [ONE_LAIR] });
        const shown = journalOf("hazards").journal.pages.contents.sort((a, b) => a.sort - b.sort);
        expect(shown.map(page => Number(page.name.match(/\d+/)[0]))).toEqual([1, 2, 3, 4, 5]);
    });
});
