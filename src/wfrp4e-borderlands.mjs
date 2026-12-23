import { handleBorderlandsCommand, onChatMessage } from "./commands/borderlands-command.mjs";
import { addCreateBorderlandButton } from "./apps/scenes-button.mjs";
import { registerPlaceHooks } from "./generation/map-places.mjs";
import { registerSettings } from "./settings.mjs";

Hooks.once("init", registerSettings);

Hooks.on("renderSceneDirectory", addCreateBorderlandButton);

registerPlaceHooks();

// Registered before the system's own listener, so that names with spaces work.
Hooks.on("chatMessage", onChatMessage);

// Lists the command in /help.
Hooks.once("setup", () => {
    game.wfrp4e.commands.add({
        borderlands: {
            description: game.i18n.localize("BORDERLANDS.CommandDescription"),
            args: ["sceneName", "mapSize"],
            defaultArg: "sceneName",
            examples: "<br><span style='font-family:monospaced'>/borderlands</span><br><span style='font-family:monospaced'>/borderlands My Region mapSize=15x15</span>",
            callback: (sceneName, mapSize) => handleBorderlandsCommand(sceneName, mapSize),
        }
    });
});
