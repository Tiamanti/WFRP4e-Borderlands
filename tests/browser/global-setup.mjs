import { startHeadlessServer } from "foundryvtt-test-framework/headless";
import { prepareWorld } from "foundryvtt-test-framework/world";
import world from "../e2e/test-config.mjs";

/** Playwright globalSetup: one Foundry server for the whole run. The returned function stops it. */
export default async () => {
    const config = await prepareWorld(world);
    const server = await startHeadlessServer(config);
    process.env.FOUNDRY_TEST_CONFIG = JSON.stringify({
        ...config,
        foundryServerPort: Number(new URL(server.baseUrl).port),
        serverAlreadyRunning: true,
        headless: true,
    });
    return server.stop;
};
