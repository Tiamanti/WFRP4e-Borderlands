/**
 * Adds pages to a journal, listed in the given order after the existing ones.
 *
 * Foundry may store and return documents created together in another order, so the order has to be set explicitly.
 * @param {JournalEntry} journal
 * @param {object[]} pages
 * @returns {Promise<JournalEntryPage[]>} the created pages, in the same order as `pages`
 */
export async function createJournalPages(journal, pages) {
    const last = Math.max(0, ...journal.pages.map(page => page.sort));
    const created = await journal.createEmbeddedDocuments("JournalEntryPage", pages.map((page, i) => ({
        ...page, sort: last + (i + 1) * CONST.SORT_INTEGER_DENSITY,
    })));
    return created.sort((a, b) => a.sort - b.sort);
}
