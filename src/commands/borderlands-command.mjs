import BorderlandsWizard from "../apps/borderlands-wizard.mjs";
import { parseMapSize, DEFAULT_MAP_SIZE } from "../generation/map-size.mjs";
import { MODULE_ID, SETTINGS } from "../settings.mjs";

/**
 * Splits "My Region mapSize=15x15" into its parts. The system's own parser ends the name at the first space.
 * @param {string} text - what follows `/borderlands`
 * @returns {{sceneName: string|null, mapSize: string|null}}
 */
export function parseBorderlandsArgs(text) {
    const mapSizeArg = /(?:^|\s)mapSize=(\S*)/i;
    const mapSize = mapSizeArg.exec(text)?.[1] || null;
    const sceneName = text.replace(mapSizeArg, " ").trim().replace(/^sceneName=/i, "").trim() || null;
    return { sceneName, mapSize };
}

/** `chatMessage` hook. Returns false when it handled the message, so that Foundry and the system ignore it. */
export function onChatMessage(log, message) {
    const text = new DOMParser().parseFromString(message, "text/html").body.textContent.trim();
    const command = /^\/borderlands(?:\s+(?<args>.*))?$/is.exec(text);
    if (!command) return;
    const { sceneName, mapSize } = parseBorderlandsArgs(command.groups.args ?? "");
    handleBorderlandsCommand(sceneName, mapSize);
    return false;
}

/** GM-only: `/borderlands` is restricted to the GM at the point it runs, since the
 * shared ChatCommands framework has no registry-level permission gate of its own. */
export async function handleBorderlandsCommand(sceneName, mapSize) {
    if (!game.user.isGM) {
        ui.notifications.error(game.i18n.localize("BORDERLANDS.GMOnly"));
        return;
    }

    // The "Default Map Size" setting is itself just a "WxH" string, parsed the same way as
    // the command's own arg — an invalid setting value (shouldn't happen, since the setting
    // never accepts anything else) falls back to the hardcoded 20x20 constant.
    const defaultMapSize = parseMapSize(game.settings.get(MODULE_ID, SETTINGS.defaultMapSize), DEFAULT_MAP_SIZE);

    new BorderlandsWizard({
        sceneName: sceneName || "Borderlands",
        mapSize: parseMapSize(mapSize, defaultMapSize),
    }).render(true);
}
