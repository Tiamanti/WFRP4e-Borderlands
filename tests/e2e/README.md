# End-to-end tests

These tests run the module in a real Foundry server and client on a simulated DOM, using [foundryvtt-test-framework](https://github.com/Tiamanti/foundryvtt-test-framework). They cover what the unit tests cannot: the scenes, drawings, notes, journals, actors and chat messages each phase creates. Foundry, the wfrp4e system, all modules and the test world are installed automatically. You need:

- Node.js 24.15+
- A local Foundry installation, or its API key (see `.env.example`)
- A Foundry licence whose account owns the WFRP4e Core Rulebook

```bash
npm install
cp .env.example .env    # then fill it in
npm run test:e2e        # or: npm run test:e2e -- princes
```

The first run downloads everything and builds the world, which takes a few minutes. Later runs reuse it.

| File | Contents |
|------|----------|
| `test-config.mjs` | The world: package versions, users and actors. It is rebuilt when this file changes |
| `fw.mjs` | `test` with the `fw` fixture. Removes everything a test created before the next one |
| `wizard.mjs` | Opens the wizard, runs a phase, reads its journal |
| `full-region.test.mjs` | All six phases in a row |
| `*.test.mjs` | One file per phase, and one for opening the wizard |

- The simulated DOM cannot paint, so these tests use the "Colored cells" map style. `tests/browser` covers illustrated maps in Chromium: `npm run test:e2e:browser`, after `npx playwright install chromium`.
- `runPhase(fw, id, { dice })` forces the first rolls of a phase. The rest stay random, so assert only what is true for every region.
- `test.fails` marks a known bug: it passes while the bug exists and fails once it is fixed. Then turn it into a normal `test`.
- Foundry may store documents that are created together in another order. Find them by name, flag or position, not by index. `shufflePages()` makes it happen every time.

When a test fails, the page HTML is saved to `test-results/`. Foundry's console output is in `.foundry-test/Logs/`.

Never commit or upload `.env`, `.foundry-test/` or `test-results/`. They contain your licence, Foundry itself and paid content.
