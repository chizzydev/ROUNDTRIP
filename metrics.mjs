import { chromium } from "playwright-core";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const b = await chromium.launch({ channel: "msedge" });
try {
  const page = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await page.addInitScript(() => {
    window.metrics = { lcp: 0, cls: 0 };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.metrics.lcp = e.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        if (!e.hadRecentInput) window.metrics.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  const c = await page.context().newCDPSession(page);
  await c.send("Network.enable");
  await c.send("Network.setCacheDisabled", { cacheDisabled: true });
  await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  for (let n = 0; n < 3; n++) {
    await page.goto(process.argv[2], { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.metrics.lcp > 0);
    await page.waitForTimeout(650);
    console.log("mobile", await page.evaluate(() => window.metrics));
  }
  await c.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  async function audit() {
    await page.waitForTimeout(250);
    await page.evaluate(() =>
      Promise.allSettled(document.getAnimations().map((x) => x.finished)),
    );
    const result = await page.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        })
      ).violations.map((v) => [
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]),
    );
    console.log("axe", JSON.stringify(result));
    if (result.length) throw Error("Accessibility check failed");
  }
  await audit();
  await page.locator(".cell").first().tap();
  await audit();
  await page.keyboard.press("Escape");
  await page.getByText("Hevy sets", { exact: true }).tap();
  await audit();
} finally {
  await b.close();
}
