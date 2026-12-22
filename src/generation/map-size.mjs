import { MODULE_ID, SETTINGS } from "../settings.mjs";

export const DEFAULT_MAP_SIZE = { width: 20, height: 20 };

/** Parses a "WxH" map size string (e.g. "20x20", "15x30"). Falls back to 20x20 on anything else. */
export function parseMapSize(input, fallback = DEFAULT_MAP_SIZE) {
    if (!input) return fallback;

    const match = /^(\d+)x(\d+)$/i.exec(input.trim());
    if (!match) {
        ui.notifications.warn(game.i18n.format("BORDERLANDS.InvalidMapSize", { input }));
        return fallback;
    }

    return { width: Number(match[1]), height: Number(match[2]) };
}

/** The "Default Map Size" setting, or 20x20 if it is invalid. */
export const getDefaultMapSize = () => parseMapSize(game.settings.get(MODULE_ID, SETTINGS.defaultMapSize));
