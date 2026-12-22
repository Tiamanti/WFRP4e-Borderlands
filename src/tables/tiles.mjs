// Which image and ground colour represents each kind of cell on an illustrated map. The images are made by
// tools/tiles. Any of them can be replaced: they are 2 x 2 cells large, transparent, with the cell in the middle.

/** Images per terrain, so that the same one does not repeat next to itself. */
export const TERRAIN_VARIANTS = 4;

/** Resolution of the tile images, in pixels per cell width. */
export const TILE_CELL_SIZE = 200;

/** Ground colours, multiplied with the paper. `default` is for a missing vegetation. */
export const TERRAIN_WASH = {
    Plains: { Barren: "#f1e6cb", Scrubland: "#e9e7c3", Grassy: "#dce6b8", Forested: "#c3d2a6", Desert: "#f6e0a4" },
    Hills: { Barren: "#eadfc4", Scrubland: "#e0dfb8", Grassy: "#d2deab", Forested: "#bccc9f" },
    Mountains: { Barren: "#e2ddd3", Scrubland: "#dddccb", Grassy: "#d6dcc3", Forested: "#c8d1b6" },
    Swamps: { Barren: "#cfdcd4", Scrubland: "#c8dacb", Grassy: "#c4dcc4", Forested: "#b3cdb4" },
    Badlands: { Barren: "#eac59b", Scrubland: "#e4c69c", Grassy: "#dfca9f", Forested: "#cfc096" },
};

/** Special features that fill a cell. Cliffs run between cells instead. */
export const FEATURE_TILES = [
    "Caves", "Fertile Valley", "Geyser", "Isolated Mountain", "Pool", "Tor", "Volcano", "Waterfall", "Whirlpool",
];

const slug = text => text.toLowerCase().replaceAll(" ", "-");

/** The vegetation whose art and colour a terrain cell uses. */
export function vegetationOf({ terrain, vegetation }) {
    return TERRAIN_WASH[terrain]?.[vegetation] ? vegetation : "Scrubland";
}

/** File name of a cell's tile, without folder. `variant` counts from 0. */
export function tileFile(cell, variant = 0) {
    if (FEATURE_TILES.includes(cell.terrain)) return `${slug(cell.terrain)}.webp`;
    return `${slug(cell.terrain)}-${slug(vegetationOf(cell))}-${variant % TERRAIN_VARIANTS + 1}.webp`;
}

export function washOf(cell) {
    return TERRAIN_WASH[cell.terrain]?.[vegetationOf(cell)] ?? null;
}
