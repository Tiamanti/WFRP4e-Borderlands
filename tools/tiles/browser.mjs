import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const ORIGIN = "http://tiles.local/";

/** Opens an empty page in Chromium that can import this package's modules from ORIGIN, without a server. */
export async function openPage() {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.route(`${ORIGIN}**`, async route => {
        const path = decodeURIComponent(new URL(route.request().url()).pathname).slice(1);
        if (!path) return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
        const type = path.endsWith(".mjs") ? "text/javascript" : "image/webp";
        await readFile(ROOT + path).then(body => route.fulfill({ contentType: type, body }), () => route.fulfill({ status: 404 }));
    });
    page.on("pageerror", error => console.error(error));
    await page.goto(ORIGIN);
    return { page, close: () => browser.close() };
}
