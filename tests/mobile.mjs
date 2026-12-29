import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 690 },
  });
  p.setDefaultTimeout(5000);
  p.on("dialog", (d) => d.accept());
  const click = (name) => p.getByRole("button", { name, exact: true }).tap();
  const issues = [];
  async function check(label) {
    await p.waitForTimeout(320);
    const result = await p.evaluate(async () => {
      const dialog = document.querySelector("dialog[open]");
      const violations = (
        await window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        })
      ).violations;
      return [
        document.documentElement.scrollWidth - innerWidth,
        dialog ? dialog.scrollWidth - dialog.clientWidth : 0,
        violations.map((v) => [
          v.id,
          v.nodes[0].target,
          v.nodes[0].failureSummary,
        ]),
      ];
    });
    console.log(label, JSON.stringify(result));
    if (result[0] > 0 || result[1] > 0 || result[2].length) issues.push(label);
  }
  const inject = () =>
    p.addScriptTag({
      path: createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
    });
  await p.goto(process.argv[2], { waitUntil: "networkidle" });
  await inject();
  for (const width of [390, 320, 680]) {
    await p.setViewportSize({ width, height: 844 });
    const sheet = p.locator("dialog[open]");
    for (const [option, heading] of [
      ["How it works", "How it works"],
      ["My sessions", "My sessions"],
      ["Connect Hevy", "Hevy connection"],
    ]) {
      await click("Menu");
      await sheet.waitFor();
      const w = await sheet.evaluate((el) => el.clientWidth);
      assert.equal(w, width, "Mobile navigation must fill the viewport");
      if (option === "How it works") {
        await check("menu " + width);
        await p.screenshot({ path: "qa/menu-" + width + ".png" });
      }
      await sheet.getByRole("button", { name: option, exact: true }).tap();
      await sheet
        .getByRole("heading", { name: heading, exact: true })
        .waitFor();
      assert.ok(
        await sheet.evaluate(
          (el) =>
            el.clientWidth >= innerWidth * 0.95 &&
            el.scrollWidth <= el.clientWidth,
        ),
      );
      await click("Close");
      await sheet.waitFor({ state: "hidden" });
    }
    await click("Menu");
    await p.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });
  }
  await p.setViewportSize({ width: 320, height: 690 });
  await click("Compare sessions");
  await check("journal");
  await click("Keep plan");
  await p.getByText(/Kept on/).waitFor();
  await p.evaluate(
    () =>
      new Promise((res, rej) => {
        const r = indexedDB.open("roundtrip-local", 1);
        r.onsuccess = () => {
          const tx = r.result.transaction("journal", "readwrite");
          tx.objectStore("journal").put({ v: -1 }, "guest:invalid");
          tx.oncomplete = () => {
            r.result.close();
            res();
          };
          tx.onerror = rej;
        };
      }),
  );
  await click("Close");
  await click("Compare sessions");
  await p.getByText(/record is invalid/).waitFor();
  await click("Clear this collection");
  await p.getByText(/No records saved/).waitFor();
  await click("Close");
  await click("Log my session");
  await click("Start blank");
  await check("choices");
  await click("Edit plan");
  await check("plan");
  await click("Close");
  await click("Guide intervals");
  await check("clock");
  await click("Start intervals");
  await p.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await p.getByText("interrupted", { exact: true }).waitFor();
  await click("End & record outcomes");
  await click("I only know my totals");
  await check("totals");
  await p.goto(process.argv[2] + "/privacy", { waitUntil: "networkidle" });
  await inject();
  await check("privacy");
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
