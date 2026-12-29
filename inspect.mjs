import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import {mkdirSync} from "node:fs";mkdirSync("qa",{recursive:true});const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage();
for (const w of [1440, 390]) {
  await page.setViewportSize({ width: w, height: 900 });
  await page.goto(
    process.argv[2] ||
      pathToFileURL("../../work/blueprint/visual-reference.html").href,
  );
  await page.evaluate(() => document.fonts.ready);
  await sharp(await page.screenshot({ fullPage: true }))
    .resize(w === 390 ? 290 : 820)
    .toFile("qa/test" + w + ".png");
}
await browser.close();

