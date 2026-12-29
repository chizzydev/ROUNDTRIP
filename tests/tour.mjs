import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import sharp from "sharp";
const req = createRequire(import.meta.url);
const browser = await chromium.launch({ channel: "msedge" });
try {
  for (const width of [390, 1280, 320, 768, 1024]) {
    const reduced = width === 320 || width === 768;
    const p = await browser.newPage({
      viewport: { width, height: width === 1280 ? 800 : 844 },
      reducedMotion: reduced ? "reduce" : "no-preference",
      hasTouch: width < 1000,
    });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (!r.url().startsWith(process.argv[2]))
        errors.push("unexpected external request");
    });
    const button = (name) => p.getByRole("button", { name, exact: true });
    await p.goto(process.argv[2], { waitUntil: "networkidle" });
    await p.addScriptTag({ path: req.resolve("axe-core/axe.min.js") });
    const shot = async (n) => {
      await p.evaluate(() =>
        Promise.allSettled(document.getAnimations().map((a) => a.finished)),
      );
      assert.equal(
        await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        0,
      );
      await sharp(await p.screenshot())
        .resize(Math.min(width, 830))
        .toFile("qa/tour" + width + "-" + n + ".png");
    };
    await shot("home");
    assert.ok(
      await p
        .locator("#start-tour")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      "walkthrough label must fit",
    );
    if (reduced)
      assert.notEqual(
        await p
          .locator(".bells use")
          .first()
          .evaluate((n) => getComputedStyle(n).transform),
        "none",
      );
    await button("Try the walkthrough").press("Enter");
    for (const [k, expected] of [
      ["60", "120", "3,840 kg"],
      ["57", "114", "3,648 kg"],
      ["57", "112", "3,584 kg"],
      ["57", "112", "3,584 kg"],
    ].entries()) {
      assert.deepEqual(
        await p.locator(".tourTotals strong").allTextContents(),
        expected,
      );
      if (reduced)
        assert.equal(
          await p.evaluate(() => document.getAnimations().length),
          0,
        );
      await shot(k);
      if (width === 390 || width === 1280) {
        const issues = await p.evaluate(async () =>
          (
            await window.axe.run(document, {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa"],
              },
            })
          ).violations.map((x) => x.id),
        );
        assert.deepEqual(issues, []);
      }
      if (k !== 3) await p.locator("#tour-next").press("Enter");
    }
    assert.equal(await p.locator(".row").count(), 57);
    assert.equal(await p.locator(".hit").count(), 3);
    assert.deepEqual(
      await p.locator(".trace strong").allTextContents(),
      Array(3).fill("Set 19"),
    );
    await p.locator(".review select").selectOption({ label: "10" });
    assert.deepEqual(
      await p.locator(".trace strong").allTextContents(),
      Array(3).fill("No set"),
    );
    await button("Replay").click();
    await button("Skip round 10").click();
    await button("Previous step").click();
    await button("Exit").click();
    assert.equal(await p.locator(".miss").count(), 1);
    await button("Try the walkthrough").click();
    await p.locator(".cell").first().click();
    await p.getByRole("button", { name: /^Missed/ }).click();
    assert.equal(await p.locator(".tour").count(), 0);
    assert.ok(
      (await p.locator(".cell").first().getAttribute("class")).includes("miss"),
    );
    await button("Try the walkthrough").click();
    await button("Exit").click();
    assert.ok(
      (await p.locator(".cell").first().getAttribute("class")).includes("miss"),
    );
    // Navigation must work without reloading or silently discarding a real log.
    const logo = button("ROUNDTRIP home");
    await logo.press("Enter");
    assert.ok(
      await p
        .locator(".cell")
        .nth(9)
        .evaluate((el) => el.classList.contains("miss")),
    );
    assert.equal(await p.locator(".miss").count(), 1);
    await button("undo").click();
    assert.ok(
      await p
        .locator(".cell")
        .first()
        .evaluate((el) => el.classList.contains("miss")),
    );
    await logo.click();
    await button("Hevy sets").click();
    await button("Back to rounds").click();
    await p.reload({ waitUntil: "networkidle" });
    const icon = await p
      .locator('link[rel="icon"][type="image/svg+xml"]')
      .first()
      .evaluate((n) => n.href);
    const res = await p.request.get(icon);
    assert.ok(res.ok());
    assert.match(await res.text(), /#d4f86b/);
    await p.evaluate(() => (window.homeTest = true));
    for (const action of ["Back to home", "ROUNDTRIP home", "Home"]) {
      await button("Hevy sets").click();
      if (action === "Home" && width <= 680) await button("Menu").click();
      await button(action).click();
      await p.locator(".intro.welcome").waitFor();
      assert.equal(await p.locator(".cell").count(), 20);
      assert.equal(
        await p.evaluate(() => window.homeTest && window.scrollY),
        0,
      );
    }
    await button("Log my session").click();
    await button("Start blank").click();
    await button("A few changes").click();
    await p.locator(".cell").first().click();
    await p.getByRole("button", { name: /^Missed/ }).click();
    await logo.click();
    await button("Close").click();
    assert.equal(await p.locator(".cell.miss").count(), 1);
    await logo.click();
    await button("Return home").click();
    await p.locator(".intro.welcome").waitFor();
    assert.equal(await p.locator(".cell").count(), 20);
    assert.deepEqual(errors, []);
    console.log(
      width,
      "tour, keyboard, trace, replay, edit, exit, overflow passed",
    );
    await p.close();
  }
} finally {
  await browser.close();
}
