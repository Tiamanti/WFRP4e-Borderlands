import { expect } from "vitest";
import { test } from "./fw.mjs";
import { donePhases, journalOf, openWizard, region, runPhase, warnings } from "./wizard.mjs";

const PHASES = ["geography", "ruins", "princes", "relationships", "settlements", "hazards"];

test("all six phases build one region", async ({ fw }) => {
    await openWizard(fw);
    for (const [i, id] of PHASES.entries()) {
        // Two princes, so that Relationships can run.
        await runPhase(fw, id, id === "princes" ? { dice: [[100, 1, 15]] } : {});
        expect(donePhases()).toEqual(PHASES.slice(0, i + 1));
    }

    const journals = PHASES.filter(id => id !== "princes").map(id => journalOf(id).journal);
    expect(new Set(journals.map(journal => journal.folder.id))).toEqual(new Set([region().journalFolderId]));
    expect(journals[0].folder.contents).toHaveLength(5);
    expect(game.messages.size).toBe(6);
    expect(game.messages.filter(message => !message.whisper.length)).toEqual([]);
    expect(warnings()).toEqual([]);
});
