import { describe, expect } from "vitest";
import { PRINCE_TYPES, PRINCE_TYPE_TABLE } from "../../src/tables/princes.mjs";
import { test } from "./fw.mjs";
import { BROKEN_TEXT, donePhases, lastMessage, openWizard, runPhase } from "./wizard.mjs";

const actorOf = prince => game.actors.get(prince.actorId);
const names = (actor, type) => actor.itemTypes[type].map(item => item.name);
const withoutBonus = name => name.replace(/ \+\d+%$/, "");

describe("Princes", () => {
    // Table 1-3 gives one prince for a 1, then Table 2-1 their type.
    for (const { max, type } of PRINCE_TYPE_TABLE) {
        test(`creates a ${type} with their career, skills and talents`, async ({ fw }) => {
            const { career, characteristics, skills, talents } = PRINCE_TYPES[type];
            await openWizard(fw);
            const { entries: [prince] } = await runPhase(fw, "princes", { dice: [[100, 1, 1], [100, 1, max]] });
            const actor = actorOf(prince);

            expect(actor.type).toBe("npc");
            expect(actor.name).toBe(`${prince.title} (${type})`);
            expect(actor.system.details.species.value).toBe(prince.race);
            // Talents such as Warrior Born change the prepared values.
            const { ws, i } = actor._source.system.characteristics;
            expect([ws.initial, i.initial]).toEqual([characteristics.ws, prince.characteristics.initiative]);

            expect(actor.itemTypes.career.map(item => [item.name, item.system.current.value])).toEqual([[career.level, true]]);
            const biography = actor.system.details.biography.value;
            expect(biography).not.toMatch(BROKEN_TEXT);
            // What no compendium has is mentioned in the biography instead.
            const missing = [...biography.matchAll(/<li>([^<]+) — not found in any installed compendium/g)].map(match => match[1]);
            expect(names(actor, "skill")).toEqual(expect.arrayContaining(skills.filter(name => !missing.includes(name)).map(withoutBonus)));
            expect(names(actor, "talent").sort()).toEqual(talents.filter(name => !missing.includes(name)).sort());
        });
    }

    // "Public Speaking" is called "Public Speaker" in the Core Rulebook.
    test.fails("finds every skill and talent of the princes in the compendiums", async () => {
        const { findExactName, findBaseName } = game.wfrp4e.utility;
        const missing = new Set();
        for (const { skills, talents } of Object.values(PRINCE_TYPES)) {
            for (const [type, list] of [["skill", skills], ["talent", talents]]) {
                for (const name of list.map(withoutBonus)) {
                    if (!await findExactName.call(game.wfrp4e.utility, name, type) && !await findBaseName.call(game.wfrp4e.utility, name, type)) missing.add(name);
                }
            }
        }
        expect([...missing]).toEqual([]);
    });

    test("gives every prince the basic skills, none of them twice", async ({ fw }) => {
        await openWizard(fw);
        // A Bandit has "Dodge +10%", which must not come on top of the basic Dodge.
        const { entries: [prince] } = await runPhase(fw, "princes", { dice: [[100, 1, 1], [100, 1, 1]] });
        const skills = names(actorOf(prince), "skill");
        const basic = (await game.wfrp4e.utility.allBasicSkills()).map(skill => skill.name);

        expect(skills.filter((name, i) => skills.indexOf(name) !== i)).toEqual([]);
        expect(skills).toEqual(expect.arrayContaining(basic));
        expect(actorOf(prince).itemTypes.skill.find(skill => skill.name === "Dodge").system.advances.value).toBe(10);
    });

    test("needs no Geography, and files the actors in one folder over several runs", async ({ fw }) => {
        await openWizard(fw);
        await runPhase(fw, "princes", { dice: [[100, 1, 15]] });
        expect(lastMessage().content).toContain("2 princes generated");
        const { entries } = await runPhase(fw, "princes", { dice: [[100, 1, 1]] });

        expect(donePhases()).toEqual(["princes"]);
        expect(entries).toHaveLength(3);
        const folder = actorOf(entries[0]).folder;
        expect(folder.name).toBe("Test Region");
        expect(folder.contents).toHaveLength(3);
    });
});
