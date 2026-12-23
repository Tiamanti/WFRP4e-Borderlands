import { REGION_PHASES, createRegion, runPhase, isPhaseDone } from "../generation/region.mjs";
import { promptLairStyle } from "./lair-style-dialog.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Steps the GM through the six Borderlands generation phases (SPECS.md),
 * building up a single region data object one phase at a time.
 */
export default class BorderlandsWizard extends HandlebarsApplicationMixin(ApplicationV2) {

    static DEFAULT_OPTIONS = {
        id: "borderlands-wizard",
        classes: ["borderlands-wizard", "warhammer"],
        window: {
            title: "BORDERLANDS.WizardTitle",
            resizable: true,
        },
        position: {
            width: 480,
            height: "auto",
        },
        actions: {
            runPhase: BorderlandsWizard._onRunPhase,
        }
    };

    static PARTS = {
        form: {
            template: "modules/wfrp4e-borderlands/templates/apps/borderlands-wizard.hbs"
        }
    };

    /** The buttons are disabled meanwhile. */
    #isRunning = false;

    /** @param {{sceneName?: string, mapSize?: {width: number, height: number}, options?: object}} [options] */
    constructor({ sceneName, mapSize, options, ...appOptions } = {}) {
        super(appOptions);
        this.region = createRegion({ sceneName, mapSize, options });
    }

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        context.phases = REGION_PHASES.map(phase => ({
            id: phase.id,
            label: phase.label,
            done: isPhaseDone(this.region, phase.id),
        }));
        context.region = this.region;
        context.isRunning = this.#isRunning;
        return context;
    }

    static async _onRunPhase(event, target) {
        const phaseId = target.dataset.phase;
        const args = [];
        if (phaseId === "hazards") {
            const style = this.region.options.lairStyle ?? await promptLairStyle();
            if (!style) return; // dialog dismissed
            args.push(style);
        }

        const princeCount = this.region.princes.entries.length;
        this.#isRunning = true;
        await this.render();
        const isDone = await this.#runPhase(phaseId, ...args);
        this.#isRunning = false;
        this.render();
        if (!isDone) return;

        if (phaseId === "princes") {
            const count = this.region.princes.entries.length - princeCount;
            ui.notifications.info(game.i18n.format("BORDERLANDS.PrincesGenerated", { count }));
        } else {
            game.journal.get(this.region[phaseId].journalId)?.sheet.render(true);
        }
    }

    /** Runs all phases in order, without opening their journals. Stops when one fails. */
    async runAllPhases() {
        this.#isRunning = true;
        await this.render();
        let isDone = true;
        for (const { id } of REGION_PHASES) {
            // One roll in ten makes a single prince, who has nobody to relate to.
            if (id === "relationships" && this.region.princes.entries.length < 2) {
                ui.notifications.info(game.i18n.localize("BORDERLANDS.RelationshipsSkipped"));
                continue;
            }
            isDone = await this.#runPhase(id, ...id === "hazards" ? [this.region.options.lairStyle] : []);
            if (!isDone) break;
            await this.render();
        }
        this.#isRunning = false;
        await this.render();
        if (isDone) ui.notifications.info(game.i18n.format("BORDERLANDS.RegionReady", { name: this.region.geography.sceneName }));
    }

    async #runPhase(phaseId, ...args) {
        try {
            await runPhase(this.region, phaseId, ...args);
            return true;
        } catch (err) {
            ui.notifications.warn(err.message);
            console.warn("wfrp4e-borderlands |", err);
            return false;
        }
    }
}
