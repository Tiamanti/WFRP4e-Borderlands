import { defineConfig } from "@playwright/test";

// Foundry in Chromium, for what needs a canvas. See tests/e2e/README.md.
export default defineConfig({
    testDir: "./tests/browser",
    testMatch: /.*\.test\.mjs/,
    globalSetup: "./tests/browser/global-setup.mjs",
    workers: 1,
    timeout: 90_000,
    reporter: [["list"]],
});
