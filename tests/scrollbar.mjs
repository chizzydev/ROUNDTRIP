import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: "msedge",
  ignoreDefaultArgs: ["--hide-scrollbars"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1030, height: 480 },
  });
  page.setDefaultTimeout(4000);
  await page.goto(process.argv[2], { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Compare sessions" }).click();
  const card = page.locator("dialog[open]");
  await card.waitFor();
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished)),
  );
  const { x, y, gutter } = await card.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const gutter = el.offsetWidth - el.clientWidth;
    return { x: box.right - Math.max(2, gutter / 2), y: box.top + 36, gutter };
  });
  // Some browser builds consume native scrollbar gestures before dispatching DOM events.
  await card.dispatchEvent("pointerdown", {
    clientX: x,
    clientY: y,
    button: 0,
  });
  await page.waitForTimeout(100);
  assert.equal(
    await card.count(),
    1,
    "Pressing the scrollbar must keep the dialog open",
  );
  if (gutter > 0) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 80, { steps: 10 });
    await page.mouse.up();
    await page.waitForFunction(
      () => document.querySelector("dialog[open]")?.scrollTop > 0,
    );
    console.log("Dragged native scrollbar", gutter, "px wide");
  }
  await page.mouse.move(520, 340);
  const before = await card.evaluate((el) => el.scrollTop);
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(
    (n) => document.querySelector("dialog[open]")?.scrollTop > n,
    before,
  );
  await page.mouse.click(25, 100);
  await card.waitFor({ state: "hidden" });
  console.log("Scrollbar press, wheel and outside dismissal passed");
} finally {
  await browser.close();
}
