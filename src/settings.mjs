export const MODULE_ID = "wfrp4e-borderlands";

export const SETTINGS = {
    defaultMapSize: "defaultMapSize",
    banLargeRegions: "banLargeRegions",
    generateNames: "generateNames",
    defaultGridShape: "defaultGridShape",
    mapStyle: "mapStyle",
    mapLegend: "mapLegend",
    placeOnMap: "placeOnMap",
};

/** The value chosen for this region when it was created, otherwise the module setting. */
export function regionSetting(region, key) {
    return region.options[key] ?? game.settings.get(MODULE_ID, key);
}

export function registerSettings() {
    game.settings.register(MODULE_ID, SETTINGS.defaultMapSize, {
        name: "BORDERLANDS.Settings.DefaultMapSize.Name",
        hint: "BORDERLANDS.Settings.DefaultMapSize.Hint",
        scope: "world",
        config: true,
        type: String,
        default: "20x20",
    });

    game.settings.register(MODULE_ID, SETTINGS.banLargeRegions, {
        name: "BORDERLANDS.Settings.BanLargeRegions.Name",
        hint: "BORDERLANDS.Settings.BanLargeRegions.Hint",
        scope: "world",
        config: true,
        type: Boolean,
        default: false,
    });

    game.settings.register(MODULE_ID, SETTINGS.generateNames, {
        name: "BORDERLANDS.Settings.GenerateNames.Name",
        hint: "BORDERLANDS.Settings.GenerateNames.Hint",
        scope: "world",
        config: true,
        type: Boolean,
        default: true,
    });

    game.settings.register(MODULE_ID, SETTINGS.defaultGridShape, {
        name: "BORDERLANDS.Settings.DefaultGridShape.Name",
        hint: "BORDERLANDS.Settings.DefaultGridShape.Hint",
        scope: "world",
        config: true,
        type: String,
        choices: {
            square: "BORDERLANDS.Settings.DefaultGridShape.Square",
            hex: "BORDERLANDS.Settings.DefaultGridShape.Hex",
        },
        default: "square",
    });

    game.settings.register(MODULE_ID, SETTINGS.mapStyle, {
        name: "BORDERLANDS.Settings.MapStyle.Name",
        hint: "BORDERLANDS.Settings.MapStyle.Hint",
        scope: "world",
        config: true,
        type: String,
        choices: {
            illustrated: "BORDERLANDS.Settings.MapStyle.Illustrated",
            colored: "BORDERLANDS.Settings.MapStyle.Colored",
        },
        default: "illustrated",
    });

    game.settings.register(MODULE_ID, SETTINGS.mapLegend, {
        name: "BORDERLANDS.Settings.MapLegend.Name",
        hint: "BORDERLANDS.Settings.MapLegend.Hint",
        scope: "world",
        config: true,
        type: Boolean,
        default: true,
    });

    game.settings.register(MODULE_ID, SETTINGS.placeOnMap, {
        name: "BORDERLANDS.Settings.PlaceOnMap.Name",
        hint: "BORDERLANDS.Settings.PlaceOnMap.Hint",
        scope: "world",
        config: true,
        type: Boolean,
        default: false,
    });
}
