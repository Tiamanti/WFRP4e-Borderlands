// Foundry-side effects for materializing Ancient Ruins — one JournalEntry ("<Map Name> -
// Ancient Ruins") with a page per ruin, and a scene Note per ruin deep-linked to its page.
// Kept separate from the pure roll logic in generation/ruins.mjs so that stays
// unit-testable without a real Foundry environment (mirrors geography-scene.mjs).

import { RUIN_TYPE_DESCRIPTIONS, MENACE_DESCRIPTIONS, PURPOSE_DESCRIPTIONS, REASON_DESCRIPTIONS } from "../tables/ruins.mjs";
import { getOrCreateJournalFolder } from "./journal-folder.mjs";
import { createJournalPages } from "./journal-pages.mjs";
import { hexColumnOf } from "./geography-scene.mjs";

function renderRuinPageHtml(ruin) {
    const purposeText = ruin.purpose
        .map(purpose => `${purpose} (${PURPOSE_DESCRIPTIONS[purpose]})`)
        .join(" and ");

    return `<p><strong>Type</strong>: ${ruin.type} — ${RUIN_TYPE_DESCRIPTIONS[ruin.type]}</p>
<p><strong>Ancient Menace</strong>: ${ruin.menace} — ${MENACE_DESCRIPTIONS[ruin.menace]}</p>
<p><strong>Original Purpose</strong>: ${purposeText}</p>
<p><strong>Reason for Ruin</strong>: ${ruin.reason} — ${REASON_DESCRIPTIONS[ruin.reason]}</p>
<p><strong>Suggested Age</strong>: ~${ruin.age.yearsAgo} years ago (${ruin.age.period}). The book leaves this to
the GM rather than a roll — this is only a starting suggestion, edit it freely to fit the region's history.</p>`;
}

/** Creates (or reuses, appending pages) the "<Map Name> - Ancient Ruins" JournalEntry. */
export async function createRuinsJournal(region, ruins) {
    const folder = await getOrCreateJournalFolder(region);
    let journal = region.ruins.journalId ? game.journal.get(region.ruins.journalId) : null;
    if (!journal) {
        journal = await JournalEntry.create({ name: `${region.geography.sceneName} - Ancient Ruins`, folder: folder.id });
    }

    const startIndex = region.ruins.entries.length;
    const pages = await createJournalPages(journal, ruins.map((ruin, i) => ({
        name: `Ruin ${startIndex + i + 1}: ${ruin.type}`,
        text: { content: renderRuinPageHtml(ruin), format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML },
    })));
    return { journal, pages };
}

/** One Note per ruin, deep-linked to its journal page, centered on its grid cell (real hex center on a hex Scene, via the live `scene.grid` instance — `ruins.mjs`'s own cell picking is grid-shape-agnostic, it never needs to know which type is active). Column resolved through geography-scene.mjs's `hexColumnOf` so Notes land on the same Foundry columns the painted terrain Drawings use. */
export async function placeRuinNotes(scene, journal, ruins, pages) {
    const gridSize = scene.grid.size;
    const centerOf = scene.grid.isHexagonal
        ? cell => scene.grid.getCenterPoint({ i: cell.y, j: hexColumnOf(cell.x, cell.y) })
        : cell => ({ x: cell.x * gridSize + gridSize / 2, y: cell.y * gridSize + gridSize / 2 });
    const notes = ruins.map((ruin, i) => ({
        entryId: journal.id,
        pageId: pages[i].id,
        ...centerOf(ruin.cell),
        text: ruin.type,
    }));
    return scene.createEmbeddedDocuments("Note", notes);
}
