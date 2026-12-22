import { describe, it, expect } from "vitest";
import { parseBorderlandsArgs } from "../../src/commands/borderlands-command.mjs";

describe("parseBorderlandsArgs", () => {
    for (const [text, sceneName, mapSize] of [
        ["", null, null],
        ["Test", "Test", null],
        ["My Region mapSize=15x15", "My Region", "15x15"],
        ["sceneName=My Region mapSize=15x15", "My Region", "15x15"],
        ["mapSize=15x15 sceneName=My Region", "My Region", "15x15"],
        ["mapSize=15x15", null, "15x15"],
        ["Test mapSize=", "Test", null],
    ]) {
        it(`reads "${text}"`, () => expect(parseBorderlandsArgs(text)).toEqual({ sceneName, mapSize }));
    }
});
