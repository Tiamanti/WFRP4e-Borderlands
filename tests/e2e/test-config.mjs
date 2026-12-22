import { defineWorld } from "foundryvtt-test-framework/world";
import { character } from "foundryvtt-test-framework/wfrp4e";

/** The world all e2e tests run in. Installed and built automatically; see README.md. */
export default defineWorld(import.meta.url, {
    foundry: "14.371",
    world: "borderlands-test",
    system: "wfrp4e@10.2.1",
    modules: [
        "warhammer-lib@3.5.2",
        "wfrp4e-core@8.0.2",
        { id: "wfrp4e-borderlands", path: "../..", build: "npm run release" },
    ],
    users: ["Player"],
    actors: [character("Hero", { owner: "Player" })],
});
