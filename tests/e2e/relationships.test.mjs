import { describe, expect } from "vitest";
import { test } from "./fw.mjs";
import { BROKEN_TEXT, donePhases, journalOf, openWizard, phaseButton, runPhase, warnings } from "./wizard.mjs";

const TWO_PRINCES = { dice: [[100, 1, 15]] };
const ENVY = 4, RIVALRY = 8;
const pageOf = prince => journalOf("relationships").pages.find(page => page.document.getFlag("wfrp4e-borderlands", "princeId") === prince.actorId);
const natures = prince => pageOf(prince).headings.map(heading => heading.split(": ").at(-1));

describe("Relationships", () => {
    test("asks for at least two princes first", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "princes", { dice: [[100, 1, 1]] });
        await fw.user.click(phaseButton("relationships"));
        await fw.settle();
        expect(warnings()).toEqual([expect.stringContaining("Run the Princes phase first")]);
        expect(donePhases()).toEqual(["princes"]);
    });

    test("shows a mutual relationship to both princes, a feeling only to the one who has it", async ({ fw }) => {
        await openWizard(fw);
        const { entries: [first, second] } = await runPhase(fw, "princes", TWO_PRINCES);
        // Two relationships per prince. Rivalry has no cause to roll; Envy has one.
        await runPhase(fw, "relationships", {
            dice: [RIVALRY, ENVY, 1, RIVALRY, RIVALRY].map(value => [10, 1, value]),
        });

        expect(natures(first)).toEqual(["Rivalry", "Envy", "Rivalry", "Rivalry"]);
        expect(natures(second)).toEqual(["Rivalry", "Rivalry", "Rivalry"]);
        expect(pageOf(first).html.innerHTML).toContain(`@UUID[Actor.${second.actorId}]`);
    });

    test("describes every kind of relationship", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "princes", { dice: [[100, 1, 100]] });
        const { entries } = await runPhase(fw, "relationships");
        expect(entries).toHaveLength(20);
        for (const { html } of journalOf("relationships").pages) expect(html.textContent).not.toMatch(BROKEN_TEXT);
    });

    test("a re-run extends the existing pages", async ({ fw }) => {
        await openWizard(fw);
        const { entries: [first] } = await runPhase(fw, "princes", TWO_PRINCES);
        const rivals = { dice: Array(4).fill([10, 1, RIVALRY]) };
        await runPhase(fw, "relationships", rivals);
        const { id } = pageOf(first).document;
        await runPhase(fw, "relationships", rivals);

        expect(journalOf("relationships").pages).toHaveLength(2);
        expect(pageOf(first).document.id).toBe(id);
        expect(natures(first)).toHaveLength(8);
    });
});
