import { vi } from "vitest";

const wizard = () => foundry.applications.instances.get("borderlands-wizard");

/** The region data of the open wizard. */
export const region = () => wizard().region;

/** Opens the wizard with `/borderlands`. A small map keeps the tests fast. A name with spaces needs `sceneName=`. */
export async function openWizard(fw, args = "sceneName=Test Region mapSize=8x6") {
    await fw.sendChatCommand(`/borderlands ${args}`);
    await fw.waitForElement("#borderlands-wizard [data-phase]");
}

export const phaseButton = id => wizard().element.querySelector(`[data-phase="${id}"]`);

export const donePhases = () => [...wizard().element.querySelectorAll(".borderlands-wizard__phase--done [data-phase]")]
    .map(button => button.dataset.phase);

/**
 * Clicks a phase's button and waits for its chat summary, the last thing every phase creates.
 * @param {number[][]} [dice] - forced rolls, as arguments of `queueDiceOverride`
 * @returns {Promise<object>} the phase's data
 */
export async function runPhase(fw, id, { dice = [], lairs = "few" } = {}) {
    const before = game.messages.size;
    for (const roll of dice) await fw.queueDiceOverride(...roll);
    await fw.user.click(phaseButton(id));
    if (id === "hazards") {
        await fw.waitForElement(`dialog [data-action="${lairs}"], .dialog [data-action="${lairs}"]`);
        await fw.user.click(document.querySelector(`.dialog [data-action="${lairs}"]`));
    }
    await fw.waitFor(count => game.messages.size > count, 20_000, before);
    await fw.settle();
    return region()[id];
}

export const warnings = () => [...document.querySelectorAll("#notifications .notification.warning")].map(n => n.textContent.trim());

export const lastMessage = () => game.messages.contents.at(-1);

/** The journal of a phase, with its pages parsed to HTML. */
export function journalOf(id) {
    const journal = game.journal.get(region()[id].journalId);
    const pages = journal.pages.contents.map(page => {
        const html = document.createElement("div");
        html.innerHTML = page.text.content;
        return { document: page, name: page.name, html, headings: [...html.querySelectorAll("h3")].map(h => h.textContent) };
    });
    return { journal, pages };
}

/**
 * Foundry often stores documents created together in another order, and returns them in that order.
 * This makes it happen every time for the pages of a journal. Restore with `vi.restoreAllMocks()`.
 */
export function shufflePages() {
    const create = JournalEntry.prototype.createEmbeddedDocuments;
    vi.spyOn(JournalEntry.prototype, "createEmbeddedDocuments").mockImplementation(function (type, data, operation) {
        return create.call(this, type, data.toReversed(), operation);
    });
}

/** Values that were missing when a text was put together. */
export const BROKEN_TEXT = /\b(undefined|null|NaN)\b|\[object/;
