# [WFRP4e] Borderlands

A [Foundry VTT](https://foundryvtt.com) module for the [Warhammer Fantasy Roleplay 4th Edition](https://github.com/moo-man/WFRP4e-FoundryVTT) system that automates Borderlands region generation from the *Renegade Crowns* sourcebook.

Click **Create Borderland** in the Scenes tab and fill in the details (**Continue Automatically** rolls everything for you), or run `/borderlands`, to open the region generator and step through:

1. Geography
2. Ancient Ruins
3. Princes
4. Relationships between Princes
5. Settlements
6. Monsters & Hazards

## Map style

Geography paints the region as one illustrated background image, saved in `worlds/<world>/borderlands/`. To get an
editable, labelled drawing per cell instead, set **Map Style** to "Colored cells" in the module settings.

A legend to the right of the map explains its symbols. It is part of the image, and the scene is that much wider than
the map. **Map Legend** turns it off. Changes to these settings apply the next time you run Geography.

## Settlements and lairs on the map

Turn on **Place Settlements and Lairs** in the popup or the module settings. Every prince then gets a piece of the map with
borders that follow the landscape, and settlements and lairs go where the book wants them. Each one is a tile you can move.
Hover over it for its name, and double-click to open its journal page. Lairs and ruins are hidden from players until you
reveal their tile.

The terrain tiles in `assets/tiles/` are original art, drawn by `tools/tiles/`.

## Status

All six phases are implemented: Geography, Ancient Ruins, Princes, Relationships,
Settlements, and Monsters & Hazards. World-scope settings cover the map style, placing settlements and lairs, default map size and grid shape, banning oversized geography regions, and
generating Appendix I place names for settlements. See `CLAUDE.md` for a phase-by-phase summary, `docs/SOURCE-MAP.md` for the full source
map, and `PLAN.md`/`docs/DECISIONS.md` for the design rationale behind each phase.

## Requirements

| Dependency | Minimum version |
|---|---|
| Foundry VTT | 14 |
| WFRP4e system | — |
| [`wfrp4e-core`](https://foundryvtt.com) module | — (required by `module.json` for the whole module, though only the Princes phase actually needs its Career/Skill/Talent compendiums — see `CLAUDE.md`'s Known Limitations) |

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for the build / test workflow and project layout.

## License

This module is released under the [MIT License](LICENSE) and is free for anyone to use, modify, or maintain.  
This work is licensed under Foundry Virtual Tabletop [EULA - Limited License for Package Development from March 2, 2023](https://foundryvtt.com/article/license/).
