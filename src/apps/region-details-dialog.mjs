import { getDefaultMapSize } from "../generation/map-size.mjs";
import { LAIR_STYLES } from "./lair-style-dialog.mjs";
import { MODULE_ID, SETTINGS } from "../settings.mjs";

const ID = "borderlands-region-details";

/** Foundry's dialogs accept invalid input when a button is clicked. */
class RegionDetailsDialog extends foundry.applications.api.DialogV2 {
    async _onSubmit(target, event) {
        if (this.element.querySelector("form").reportValidity()) return super._onSubmit(target, event);
        event.preventDefault();
        return this;
    }
}

/**
 * Asks for the name, size and options of a new region. The module settings are the defaults.
 * @returns {Promise<{sceneName: string, mapSize: {width: number, height: number}, options: object, isAutomatic: boolean}|null>} null if the dialog was closed
 */
export async function promptRegionDetails() {
    const open = foundry.applications.instances.get(ID);
    if (open) {
        open.bringToFront();
        return null;
    }

    const setting = key => game.settings.get(MODULE_ID, key);
    const choices = key => game.settings.settings.get(`${MODULE_ID}.${key}`).choices;
    const content = await foundry.applications.handlebars.renderTemplate(`modules/${MODULE_ID}/templates/apps/region-details.hbs`, {
        ...getDefaultMapSize(),
        gridShapes: choices(SETTINGS.defaultGridShape), gridShape: setting(SETTINGS.defaultGridShape),
        mapStyles: choices(SETTINGS.mapStyle), mapStyle: setting(SETTINGS.mapStyle),
        mapLegend: setting(SETTINGS.mapLegend),
        placeOnMap: setting(SETTINGS.placeOnMap),
        banLargeRegions: setting(SETTINGS.banLargeRegions),
        generateNames: setting(SETTINGS.generateNames),
        lairStyles: LAIR_STYLES, lairStyle: "moderate",
    });

    const read = (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object;
    const data = await RegionDetailsDialog.prompt({
        id: ID,
        window: { title: "BORDERLANDS.CreateBorderland", icon: "fa-solid fa-map" },
        position: { width: 480 },
        content,
        ok: { label: "BORDERLANDS.RegionDetails.Continue", icon: "fa-solid fa-arrow-right", callback: read },
        buttons: [{
            action: "automatic", label: "BORDERLANDS.RegionDetails.ContinueAutomatically", icon: "fa-solid fa-dice",
            callback: (event, button) => ({ ...read(event, button), isAutomatic: true }),
        }],
        render: (event, { element }) => {
            const form = element.querySelector("form");
            // Only illustrated maps have a legend.
            const toggleLegend = () => { form.elements.mapLegend.disabled = form.elements.mapStyle.value !== "illustrated"; };
            form.elements.mapStyle.addEventListener("change", toggleLegend);
            toggleLegend();
        },
    });
    if (!data) return null;

    const { sceneName, width, height, isAutomatic = false, ...options } = data;
    return { sceneName: sceneName?.trim() || "Borderlands", mapSize: { width, height }, options, isAutomatic };
}
