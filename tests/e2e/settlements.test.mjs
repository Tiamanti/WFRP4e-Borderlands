import { describe, expect } from "vitest";
import { test } from "./fw.mjs";
import { BROKEN_TEXT, donePhases, journalOf, lastMessage, openWizard, phaseButton, runPhase, warnings } from "./wizard.mjs";

const TWO_PRINCES = { dice: [[100, 1, 15]] };
const UNNAMED = /^(Town|Village|Homestead)( \(Stronghold\))? — population \d+$/;
const population = heading => Number(heading.match(/population (\d+)$/)[1]);

describe("Settlements", () => {
    test("asks for the princes first", async ({ fw }) => {
        await openWizard(fw);
        await fw.user.click(phaseButton("settlements"));
        await fw.settle();
        expect(warnings()).toEqual([expect.stringContaining("Run the Princes phase first")]);
        expect(donePhases()).toEqual([]);
    });

    test("lists each prince's settlements and the uncontrolled ones, largest first", async ({ fw }) => {
        await openWizard(fw);
        const { entries: princes } = await runPhase(fw, "princes", TWO_PRINCES);
        const { entries } = await runPhase(fw, "settlements");
        const { journal, pages } = journalOf("settlements");

        expect(journal.name).toBe("Test Region - Settlements");
        const owners = Object.fromEntries(pages.map(page => [page.document.getFlag("wfrp4e-borderlands", "ownerId"), page.name]));
        expect(owners).toEqual({ ...Object.fromEntries(princes.map(p => [p.actorId, `${p.title} (${p.type})`])), null: "Uncontrolled Areas" });
        expect(pages.flatMap(page => page.headings)).toHaveLength(entries.length);
        for (const { headings, html } of pages) {
            const sizes = headings.map(population);
            expect(sizes).toEqual(sizes.toSorted((a, b) => b - a));
            expect(html.textContent).not.toMatch(BROKEN_TEXT);
        }
        const total = entries.reduce((sum, settlement) => sum + settlement.population, 0);
        expect(lastMessage().content).toContain(`Total population of Test Region:</strong> ${total}`);
    });

    for (const generateNames of [true, false]) {
        test(`${generateNames ? "names" : "does not name"} settlements with Generate Names ${generateNames ? "on" : "off"}`, async ({ fw }) => {
            await game.settings.set("wfrp4e-borderlands", "generateNames", generateNames);
            await openWizard(fw);
            await runPhase(fw, "princes", TWO_PRINCES);
            await runPhase(fw, "settlements");
            const headings = journalOf("settlements").pages.flatMap(page => page.headings);
            expect(headings.filter(heading => UNNAMED.test(heading))).toHaveLength(generateNames ? 0 : headings.length);
        });
    }

    test("a re-run extends the existing pages", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "princes", TWO_PRINCES);
        await runPhase(fw, "settlements");
        const ids = journalOf("settlements").pages.map(page => page.document.id);
        const { entries } = await runPhase(fw, "settlements");

        const { pages } = journalOf("settlements");
        expect(pages.map(page => page.document.id)).toEqual(ids);
        expect(pages.flatMap(page => page.headings)).toHaveLength(entries.length);
    });
});
