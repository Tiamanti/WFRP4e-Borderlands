// Foundry-side effects for materializing Hazards — one JournalEntry ("<Map Name> -
// Hazards") with one page per lair (matches ruins-scene.mjs's pattern — a lair has no
// natural "owner" to group by the way a relationship or settlement has a prince). Says where
// a lair is if it is on the map, and otherwise gives the book's advice on placing it. Kept separate from the pure roll logic in
// generation/hazards.mjs so that stays unit-testable without a real Foundry environment.

import {
    PLACEMENT_GUIDANCE, CHAOS_LEADER_DESCRIPTIONS, GREENSKIN_COLUMNS, MONSTER_DESCRIPTIONS,
    MONSTER_ATTITUDE_DESCRIPTIONS, DEAD_LORD_DESCRIPTIONS, LONE_MENACE_DESCRIPTIONS,
    SHAMBLING_HORDE_COLUMNS,
} from "../tables/hazards.mjs";
import {
    GOAL_DESCRIPTIONS, PRINCIPLE_DESCRIPTIONS, STYLE_DESCRIPTIONS, SECRET_DESCRIPTIONS, QUIRK_DESCRIPTIONS,
} from "../tables/princes.mjs";
import { getOrCreateJournalFolder } from "./journal-folder.mjs";
import { createJournalPages } from "./journal-pages.mjs";

export function lairLabel(lair) {
    if (lair.type === "Chaos") return `Chaos (${lair.leader})`;
    if (lair.type === "Greenskin") return `Greenskin${lair.leader ? ` (${lair.leader} led)` : ""}`;
    if (lair.type === "Monster") return lair.monster;
    if (lair.undeadClass === "Dead Lord") return lair.deadLordType;
    if (lair.undeadClass === "Lone Menace") return lair.menace;
    return "Shambling Horde";
}

function renderChaosLairHtml(lair) {
    let html = `<p><strong>Leader:</strong> ${lair.leader} — ${CHAOS_LEADER_DESCRIPTIONS[lair.leader]}</p>
<p><strong>Creature Count:</strong> ${lair.count}</p>`;
    if (lair.aim) html += `<p><strong>Aim:</strong> ${lair.aim}</p>`;
    if (lair.followers) html += `<p><strong>Followers:</strong> ${lair.followers}</p>`;
    return html;
}

function renderGreenskinLairHtml(lair) {
    const countItems = GREENSKIN_COLUMNS.filter(c => lair.counts[c] > 0).map(c => `<li>${c}: ${lair.counts[c]}</li>`).join("");
    let html = `<p><strong>Total:</strong> ${lair.total}</p>
<ul>${countItems || "<li>None</li>"}</ul>
<p><strong>Leader:</strong> ${lair.leader ?? "None"}</p>`;
    if (lair.raidingArea) {
        // Most features have no size, and a Cliff's is its height in feet.
        const { feature, size, sizeUnit } = lair.raidingArea;
        const area = size && sizeUnit === "squares" ? `${size} squares` : "no size given, choose one yourself";
        html += lair.raidingArea.cells
            ? `<p><strong>Raiding Area:</strong> ${lair.raidingArea.cells.length} squares, outlined on the map for the GM only.</p>`
            : `<p><strong>Raiding Area</strong> (Table 1-2 roll: ${feature}): ${area} —
place between principalities, moving any inconvenient villages to the edge (they're probably refugees from the Greenskins' territory).</p>`;
    }
    return html;
}

function renderMonsterLairHtml(lair) {
    return `<p><strong>${lair.monster}</strong> — ${MONSTER_DESCRIPTIONS[lair.monster]}</p>
<p><strong>Count:</strong> ${lair.count}</p>
<p><strong>Attitude:</strong> ${lair.attitude} — ${MONSTER_ATTITUDE_DESCRIPTIONS[lair.attitude]}</p>`;
}

function renderShamblingHordeHtml(horde) {
    const countItems = SHAMBLING_HORDE_COLUMNS.filter(c => horde.counts[c] > 0).map(c => `<li>${c}: ${horde.counts[c]}</li>`).join("");
    return `<p><strong>Total:</strong> ${horde.total}</p>
<ul>${countItems || "<li>None</li>"}</ul>
<p><strong>Curse:</strong> ${horde.cursed ? "Yes — anything it kills rises to join it." : "No"}</p>`;
}

function renderUndeadLairHtml(lair) {
    if (lair.undeadClass === "Dead Lord") {
        const p = lair.personality;
        const secretItems = p.secrets.map(s => `<li><strong>${s}</strong> — ${SECRET_DESCRIPTIONS[s]}</li>`).join("");
        const quirkItems = p.quirks.map(q => `<li><strong>${q}</strong> — ${QUIRK_DESCRIPTIONS[q]}</li>`).join("");
        return `<p><strong>${lair.deadLordType}</strong> — ${DEAD_LORD_DESCRIPTIONS[lair.deadLordType]}</p>
<p><strong>Goal:</strong> ${p.goal}<br>${GOAL_DESCRIPTIONS[p.goal]}</p>
<p><strong>Principle:</strong> ${p.principle}<br>${PRINCIPLE_DESCRIPTIONS[p.principle]}</p>
<p><strong>Style:</strong> ${p.style}<br>${STYLE_DESCRIPTIONS[p.style]}</p>
<p><strong>Secrets:</strong></p><ul>${secretItems || "<li>None</li>"}</ul>
<p><strong>Quirks:</strong></p><ul>${quirkItems}</ul>
<h4>Shambling Horde Servants</h4>
${renderShamblingHordeHtml(lair.servants)}`;
    }
    if (lair.undeadClass === "Lone Menace") {
        return `<p><strong>${lair.menace}</strong> — ${LONE_MENACE_DESCRIPTIONS[lair.menace]}</p>`;
    }
    return renderShamblingHordeHtml(lair.horde);
}

function renderLairHtml(lair) {
    if (lair.type === "Chaos") return renderChaosLairHtml(lair);
    if (lair.type === "Greenskin") return renderGreenskinLairHtml(lair);
    if (lair.type === "Monster") return renderMonsterLairHtml(lair);
    return renderUndeadLairHtml(lair);
}

function renderLocation({ cell, near }, map) {
    if (!near?.cell) return `${map.describe(cell)}.`;
    const steps = map.steps(cell, near.cell), unit = map.grid.type === "hex" ? "hex" : "square";
    const plural = steps === 1 ? "" : unit === "hex" ? "es" : "s";
    return `${map.describe(cell)}, ${steps} ${unit}${plural} from ${near.name ?? `a ${near.tier}`}.`;
}

/** @param {object} [map] - the placement map, if lairs are on the map */
function renderLairPageHtml(lair, map) {
    return `<p><strong>Type:</strong> ${lair.type}</p>
${renderLairHtml(lair)}
${map && lair.cell ? `<p><strong>Location:</strong> ${renderLocation(lair, map)}</p>` : `<p><strong>Placement:</strong> ${PLACEMENT_GUIDANCE}</p>`}`;
}

/** Creates (or reuses, appending pages) the "<Map Name> - Hazards" JournalEntry. */
export async function createHazardsJournal(region, lairs, startIndex, map) {
    const folder = await getOrCreateJournalFolder(region);
    let journal = region.hazards.journalId ? game.journal.get(region.hazards.journalId) : null;
    if (!journal) {
        journal = await JournalEntry.create({ name: `${region.geography.sceneName} - Hazards`, folder: folder.id });
    }

    if (!lairs.length) return { journal, pages: [] };
    const pages = await createJournalPages(journal, lairs.map((lair, i) => ({
        name: `Lair ${startIndex + i + 1}: ${lairLabel(lair)}`,
        text: { content: renderLairPageHtml(lair, map), format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML },
    })));
    return { journal, pages };
}

/** Rewrites the pages of lairs that were on the map before, as their location or neighbours may have changed. */
export async function updateHazardsJournal(journal, lairs, map) {
    const pages = lairs.filter(({ pageId }) => journal.pages.has(pageId));
    await journal.updateEmbeddedDocuments("JournalEntryPage", pages.map(lair => ({ _id: lair.pageId, "text.content": renderLairPageHtml(lair, map) })));
}
