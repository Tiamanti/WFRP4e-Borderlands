import BorderlandsWizard from "./borderlands-wizard.mjs";
import { promptRegionDetails } from "./region-details-dialog.mjs";

async function createBorderland() {
    const details = await promptRegionDetails();
    if (!details) return;
    const { isAutomatic, ...region } = details;
    const wizard = new BorderlandsWizard(region);
    await wizard.render(true);
    if (isAutomatic) await wizard.runAllPhases();
}

/** Adds "Create Borderland" below the Scenes tab's own buttons. Only GMs have a Scenes tab. */
export function addCreateBorderlandButton(app, html) {
    // The header is kept when only the list of scenes renders again.
    if (html.querySelector(".create-borderland")) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "create-borderland";
    button.innerHTML = `<i class="fa-solid fa-map" inert></i> <span>${game.i18n.localize("BORDERLANDS.CreateBorderland")}</span>`;
    button.addEventListener("click", createBorderland);

    const row = document.createElement("div");
    row.className = "action-buttons flexrow";
    row.append(button);
    html.querySelector(".header-actions")?.after(row);
}
