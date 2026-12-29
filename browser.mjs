import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ reducedMotion: "reduce" });
page.setDefaultTimeout(3500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("request", (r) => {
  if (!r.url().startsWith(process.argv[2])) errors.push(r.url());
});
const button = (name) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const click = async (name) => button(name).click();
const cells = page.locator(".cell");
const check = async () =>
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
    0,
  );
const open = async () => {
  await page.goto(process.argv[2]);
  await page.waitForLoadState("networkidle");
};
const start = async () => {
  await click("Log my session");
  await click("Start blank");
};
const outcome = async (n, re) => {
  await cells.nth(n - 1).click();
  await page.locator("dialog button.option").filter({ hasText: re }).click();
};
try {
  await open();
  for (const w of [320, 360, 390, 768, 1024, 1440, 844]) {
    await page.setViewportSize({ width: w, height: w === 844 ? 390 : 844 });
    await check();
    assert.ok((await cells.first().boundingBox()).width >= 48);
    await click("Hevy sets");
    await check();
    assert.equal(await page.locator(".row").count(), 57);
    assert.equal(await page.locator(".hit").count(), 3);
    await click("Rounds");
    console.log(w, "map and preview OK");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => {
    document.body.style.zoom = "200%";
  });
  await check();
  await page.evaluate(() => {
    document.body.style.zoom = "";
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().setOffline(true);
  await cells.first().focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  assert.ok(await cells.nth(1).evaluate((el) => document.activeElement === el));
  await outcome(20, /Full round/);
  assert.match(await page.locator(".stats").innerText(), /3,648/);
  await click("undo");
  assert.match(await page.locator(".stats").innerText(), /3,584/);
  await click("redo");
  await click("undo");
  await click("List");
  await check();
  await click("Grid");
  await click("Review Hevy sets");
  const dl = page.waitForEvent("download");
  await click("Download local preview");
  await dl;
  console.log("Offline download, keyboard, undo and redo OK");
  await page.context().setOffline(false);
  for (const n of [3, 30]) {
    await open();
    await start();
    await click("Edit plan");
    await page.getByLabel("Intervals", { exact: true }).fill(String(n));
    await click("Apply plan");
    await click("All " + n + " complete");
    assert.equal(await page.locator(".row").count(), 3 * n);
    await click("Edit session time");
    await click("Confirm time");
    await click("Rounds");
    if (n === 3) {
      await outcome(2, /2 cleans/);
      await cells.last().focus();
      assert.match(
        await page.locator(".mapping").innerText(),
        /Clean 3 · Press 2 · Squat 2/,
      );
    } else {
      const samples = [];
      for (let i = 0; i < 5; i++) {
        await cells.last().click();
        samples.push(
          await page.evaluate(
            () =>
              new Promise((resolve) => {
                const t = performance.now();
                document.querySelectorAll("dialog .option")[iForTest()].click();
                function iForTest() {
                  return document
                    .querySelector(".cell:last-child")
                    .classList.contains("partial")
                    ? 0
                    : 5;
                }
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve(performance.now() - t)),
                );
              }),
          ),
        );
      }
      console.log("30-round edit, ms through two animation frames", samples);
      await cells.nth(10).click();
      await page.getByLabel("Ended after this round").check();
      await click(/Full round/);
      assert.equal(await page.locator(".ended").count(), 19);
    }
  }
  console.log("3/30 full, middle, early finish OK");
  await open();
  await start();
  await page.evaluate(() => {
    window.actions = 0;
    document.addEventListener("click", () => window.actions++, true);
  });
  await click("A few changes");
  await outcome(10, /Missed/);
  await outcome(20, /1 squat/);
  await click(/Confirm 18/);
  assert.equal(await page.evaluate(() => window.actions), 6);
  console.log("Two exceptions through review: six clicks");
  assert.equal(await page.locator(".row").count(), 57);
  await open();
  await start();
  await click("I only know my totals");
  for (const [label, n] of [
    ["Full round", 17],
    ["Missed", 2],
    ["1 squat", 1],
  ])
    await page.getByLabel(label).selectOption(String(n));
  assert.ok(await button("Hevy sets").isDisabled());
  await click(/All remaining/);
  await click("Confirm totals & review");
  assert.equal(await page.locator(".row").count(), 54);
  assert.equal(await page.locator(".row button").count(), 0);
  await check();
  await open();
  await page.evaluate(() => {
    document.body.style.zoom = "200%";
  });
  await page.setViewportSize({ width: 1024, height: 900 });
  await check();
  await page.evaluate(() => {
    document.body.style.zoom = "100%";
  });
  await click("Edit plan");
  await page.getByLabel("Intervals", { exact: true }).fill("5");
  await click("Apply plan");
  await page.locator("dialog").getByRole("alert").waitFor();
  await page.getByLabel(/Allow shortening/).check();
  await click("Apply plan");
  assert.equal(await cells.count(), 5);
  await click("undo");
  assert.equal(await cells.count(), 20);
  await click("Mark a completed span");
  await click("Mark full");
  assert.equal(await page.locator(".miss").count(), 0);
  await click("Reset");
  await click("Reset draft");
  assert.equal(await page.locator(".miss").count(), 1);
  assert.deepEqual(errors, []);
  console.log("Manual hero and unresolved/resolved counts OK");
} finally {
  await browser.close();
}
