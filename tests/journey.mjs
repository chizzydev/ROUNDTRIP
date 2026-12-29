import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { store } from "../server/store.ts";
import { bridge } from "../server/bridge.ts";
import { expected } from "../contract.ts";
import sharp from "sharp";
import next from "next";
import { mkdirSync } from "node:fs";
mkdirSync("qa", { recursive: true });
const origin = "http://127.0.0.1:3541",
  redirect = origin + "/callback";
const db = store(":memory:", randomBytes(32));
const saved = [],
  templates = expected.map((title, i) => ({
    id: "t" + i,
    title,
    equipment: "kettlebell",
    type: "weight_reps",
    is_custom: true,
  }));
let fault = "",
  block,
  arrived;
let calls = 0,
  expired = false,
  identity = "demo";
const gateway = bridge(
  db,
  {
    origin,
    redirect,
    client: "simulation",
    secret: "dummy",
    allowCreate: false,
    testUsername: "simulation",
  },
  async (url, options) => {
    if (url === "https://hevy.com/api/token" && fault === "network")
      throw Error("offline");
    if (url === "https://hevy.com/api/token" && fault === "client")
      return Response.json(
        { error: "invalid_client", error_description: "never expose" },
        { status: 401 },
      );
    if (url === "https://hevy.com/api/token")
      return Response.json({
        token_type: "Bearer",
        expires_in: 3600,
        user_id: identity,
        username: identity === "wrong" ? "other" : "simulation",
        access_token: "dummy",
      });
    assert.equal(options.headers.Authorization, "Bearer dummy");
    if (expired) return new Response(null, { status: 401 });
    const path = new URL(url).pathname.slice(4);
    if (path === "exercise_templates")
      return Response.json({ exercise_templates: templates, page_count: 1 });
    if (path === "workouts" && options.method === "POST") {
      calls++;
      if (fault === "reject") return new Response(null, { status: 400 });
      const w = { ...JSON.parse(options.body).workout, id: "w" + calls };
      saved.push(w);
      if (fault === "drop") throw new Error("response lost");
      if (fault === "hold") {
        arrived();
        await new Promise((resolve) => {
          block = resolve;
        });
      }
      return Response.json({ workout: [w] }, { status: 201 });
    }
    if (path === "workouts")
      return Response.json({ workouts: saved, page_count: 1 });
    if (fault === "pending" && path.startsWith("workouts/"))
      throw new Error("read unavailable");
    if (path.startsWith("workouts/"))
      return Response.json(saved.find((w) => w.id === path.split("/")[1]));
    if (path.startsWith("exercise_history/"))
      return Response.json({
        exercise_history: saved.flatMap((w) =>
          w.exercises
            .filter((e) => e.exercise_template_id === path.split("/")[1])
            .flatMap((e) =>
              e.sets.map((s) => ({
                ...s,
                set_type: s.type,
                exercise_template_id: e.exercise_template_id,
                workout_id: w.id,
              })),
            ),
        ),
      });
    throw Error("unexpected");
  },
);
const app = next({ dev: false, hostname: "127.0.0.1", port: 3541 });
await app.prepare();
const handler = app.getRequestHandler();
const server = createServer((req, res) => {
  if (/^\/(bridge|callback)/.test(req.url)) return gateway(req, res);
  return handler(req, res);
});
server.listen(3541, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch({ channel: "msedge" });
const context = await browser.newContext({
  viewport: { width: 1180, height: 820 },
});
const p = await context.newPage();
p.setDefaultTimeout(4500);
const errors = [];
p.on("pageerror", (e) => errors.push(e.name));
p.on("dialog", (d) => d.accept());
const b = (name) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
const click = (name) => b(name).click();
const snap = async (name) => {
  await p.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished)),
  );
  await sharp(await p.screenshot())
    .resize(590)
    .toFile("qa/" + name + ".png");
};
const reload = () => p.goto(origin, { waitUntil: "networkidle" });
try {
  await reload();
  await click("Build a custom complex");
  await p.locator("select[name=order]").waitFor();
  await reload();
  await click("Compare sessions");
  await p.getByText(/50% higher/).waitFor();
  await snap("journal");
  await click("Elapsed");
  await p.getByText("10 minutes faster").waitFor();
  await click("Keep plan");
  await p.getByText(/Kept on/).waitFor();
  await reload();
  await click("My sessions");
  await click("Repeat");
  await click("Guide intervals");
  await snap("timer");
  await p.getByLabel(/checkpoint/).check();
  await click("Start intervals");
  await click("Pause");
  await click("Resume");
  await click("Pause");
  await click("Close");
  await reload();
  await click("My sessions");
  await click("Restore clock plan");
  await click("Guide intervals");
  await p.getByText("interrupted", { exact: true }).waitFor();
  await click("End & record outcomes");
  assert.equal(await p.locator(".cell").count(), 0);
  await click("A few changes");
  await p.locator(".cell").nth(9).click();
  await click(/^Missed/);
  await click("My sessions");
  await click("Save draft");
  await p.getByText(/Kept on/).waitFor();
  await reload();
  await click("My sessions");
  await click("Open");
  assert.equal(await p.locator(".miss").count(), 1);
  await click(/Confirm 19/);
  await click("Edit session time");
  await click("Confirm time");
  await click("My sessions");
  await click("Keep session locally");
  await p.getByText(/Kept on/).waitFor();
  await click("Close");
  console.log(
    "Local plan repeat, timer pause, checkpoint, no credit, IndexedDB reload and completed session OK",
  );
  await reload();
  await click("Log my session");
  await click("Start blank");
  await click("Edit plan");
  await click("75 s");
  assert.equal(
    await p.getByLabel("Seconds", { exact: true }).inputValue(),
    "75",
  );
  await p.getByLabel("Seconds", { exact: true }).fill("1");
  await p.getByLabel("Intervals", { exact: true }).fill("1");
  await click("Apply plan");
  await click("Guide intervals");
  await click("Test & enable sound");
  await b("Mute cues").waitFor();
  await click("Start intervals");
  await p.getByText("Time up").waitFor();
  await click("End & record outcomes");
  assert.equal(await p.locator(".cell").count(), 0);
  await b("All 1 complete").waitFor();
  const post = async (op) =>
    p.request.post(origin + "/bridge", {
      headers: { origin, "X-Roundtrip": "1" },
      data: { op, consent: "local-v1", transfer: true },
    });
  assert.equal(
    (
      await p.request.post(origin + "/bridge", { data: { op: "status" } })
    ).status(),
    403,
  );
  for (const body of [
    { op: "connect" },
    { op: "connect", consent: "local-v1" },
  ])
    assert.equal(
      (
        await p.request.post(origin + "/bridge", {
          headers: { origin, "X-Roundtrip": "1" },
          data: body,
        })
      ).status(),
      400,
    );
  const consent = async () =>
    new URL((await (await post("connect")).json()).url).searchParams.get(
      "state",
    );
  const cb = async (state) =>
    (
      await p.request.get(redirect + "?code=fixture&state=" + state, {
        maxRedirects: 0,
      })
    ).headers().location;
  await reload();
  await click("Connect Hevy");
  const proceed = b("Continue to Hevy ↗");
  assert.equal(await proceed.isEnabled(), false);
  const dataBox = p.getByRole("checkbox", { name: /explicitly consent/ });
  const transferBox = p.getByRole("checkbox", { name: /consent to transfers/ });
  const originalSize = p.viewportSize();
  for (const width of [320, 390, 1180]) {
    await p.setViewportSize({ width, height: 844 });
    for (const box of [dataBox, transferBox]) {
      const bounds = await box.boundingBox();
      assert.ok(bounds.width >= 26 && bounds.height >= 26);
      assert.equal(await box.isChecked(), false);
    }
    assert.ok(
      await p
        .locator(".connection")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    await p.getByText("Training data", { exact: true }).click();
    assert.ok(await dataBox.isChecked());
    assert.equal(await proceed.isEnabled(), false);
    await transferBox.focus();
    await transferBox.press("Space");
    assert.ok(await proceed.isEnabled());
    await transferBox.press("Space");
    assert.equal(await proceed.isEnabled(), false);
    await dataBox.uncheck();
    if (width === 390) {
      await p
        .locator(".consentChoice")
        .first()
        .evaluate((el) => el.scrollIntoView({ block: "start" }));
      await p.waitForTimeout(400);
      await p.screenshot({ path: "qa/consent390.png" });
    }
  }
  await p.setViewportSize(originalSize);
  await dataBox.check();
  assert.equal(await proceed.isEnabled(), false);
  await p.getByRole("checkbox", { name: /consent to transfers/ }).check();
  assert.equal(await proceed.isEnabled(), true);
  await proceed.click();
  const authorizeLink = p.getByRole("link", { name: /Authorize on Hevy/ });
  await authorizeLink.waitFor();
  await dataBox.uncheck();
  assert.equal(await authorizeLink.count(), 0);
  assert.equal(await proceed.isEnabled(), false);
  await click("Close");
  const refused = await consent();
  assert.match(
    (
      await p.request.get(redirect + "?error=access_denied&state=" + refused, {
        maxRedirects: 0,
      })
    ).headers().location,
    /declined/,
  );
  for (fault of ["network", "client"]) {
    assert.equal(await cb(await consent()), origin + "/#" + fault);
  }
  fault = "";
  await p.goto("about:blank");
  await p.goto(origin + "/#client");
  await p
    .getByText(/Hevy rejected the app credentials/)
    .first()
    .waitFor({ timeout: 5000 });
  identity = "wrong";
  assert.match(await cb(await consent()), /account/);
  identity = "demo";
  const state = await consent();
  assert.match(await cb("invalid"), /stale/);
  assert.match(await cb(state), /connected/);
  assert.match(await cb(state), /stale/);
  await reload();
  await click("My Hevy");
  await click("Choose exercise histories");
  await click("Confirm these paired, combined-load lifts");
  await p.getByText(/Three histories/).waitFor();
  await click("Close");
  for (let i = 0; i < 3; i++) {
    await reload();
    await click("Log my session");
    await click("Start blank");
    await p.evaluate(() => {
      window.actions = 0;
      document.addEventListener("click", () => window.actions++, true);
    });
    if (!i) await click("All 20 complete");
    else {
      await click("A few changes");
      await p
        .locator(".cell")
        .nth(i === 1 ? 9 : 19)
        .click();
      await click(i === 1 ? /^Missed/ : /^1 squat/);
      await click(/Confirm 19/);
    }
    await click("Edit session time");
    await p.locator("[name=end]").fill("2025-01-0" + (i + 1) + "T12:00");
    await click("Confirm time");
    await click("Review exact request");
    await b("Save private workout to Hevy").waitFor();
    assert.equal(calls, i);
    await click("Save private workout to Hevy");
    await p.getByText(/History checked/).waitFor();
    console.log(
      ["full", "miss", "partial"][i],
      await p.evaluate(() => window.actions),
      "clicks plus one time-field fill",
    );
    assert.equal(calls, i + 1);
    assert.equal(saved[i].is_private, true);
    assert.equal(
      saved[i].exercises.flatMap((e) => e.sets).length,
      i === 1 ? 57 : 60,
    );
    if (i === 2) assert.equal(saved[i].exercises[2].sets.at(-1).reps, 1);
  }
  await reload();
  await click("My Hevy");
  await click("Check receipts");
  await p
    .getByText(/History checked/)
    .first()
    .waitFor();
  assert.equal(await p.getByText(/History checked/).count(), 3);
  await click("Close");
  await reload();
  await click("Log my session");
  await click("Start blank");
  await click("A few changes");
  await p.locator(".cell").nth(9).click();
  await click(/^Missed/);
  await p.locator(".cell").nth(19).click();
  await click(/^1 squat/);
  await click(/Confirm 18/);
  await click("Edit session time");
  await p.locator("[name=end]").fill("2025-01-04T12:00");
  await click("Confirm time");
  await click("Review exact request");
  await click("Save private workout to Hevy");
  await p.getByText(/History checked/).waitFor();
  const example = saved.at(-1);
  assert.equal(example.is_private, true);
  assert.match(example.description, /Synthetic test/);
  assert.deepEqual(
    example.exercises.map((e) => e.sets.length),
    [19, 19, 19],
  );
  const sets = example.exercises.flatMap((e) => e.sets);
  assert.equal(sets.length, 57);
  assert.equal(
    sets.reduce((n, s) => n + s.reps, 0),
    112,
  );
  assert.equal(
    sets.reduce((n, s) => n + s.reps * s.weight_kg, 0),
    3584,
  );
  assert.equal(example.exercises[2].sets.at(-1).reps, 1);
  await click("Check again");
  await p.getByText(/History checked/).waitFor();
  assert.equal(calls, 4);
  console.log(
    "Combined exceptions, 57 sets, 112 reps, 3584 kg, read-only recheck OK",
  );
  for (const n of [3, 30]) {
    await p.clock.setFixedTime(
      new Date("2025-02-" + (n === 3 ? "01" : "02") + "T12:00:00Z"),
    );
    await reload();
    await click("Log my session");
    await click("Start blank");
    await click("Edit plan");
    await p.getByLabel("Intervals", { exact: true }).fill(String(n));
    await click("Apply plan");
    await click("My sessions");
    await click("Keep plan");
    await p.getByText(/Kept on/).waitFor();
    await reload();
    await click("My sessions");
    await p.evaluate(() => {
      window.actions = 0;
      document.addEventListener("click", () => window.actions++, true);
    });
    await b("Repeat").first().click();
    await click(new RegExp("^Confirm all " + n + " rounds"));
    await b("Save private workout to Hevy").waitFor();
    await snap("review" + n);
    await click("Save private workout to Hevy");
    await p.getByText(/History checked/).waitFor();
    const actions = await p.evaluate(() => window.actions);
    assert.equal(actions, 3);
    assert.equal(saved.at(-1).exercises[0].sets.length, n);
    console.log(
      n,
      "rounds repeat to verified simulated save",
      actions,
      "clicks",
    );
  }
  await p.clock.setFixedTime(new Date("2025-02-03T12:00:00Z"));
  await reload();
  await click("My Hevy");
  await click("Close");
  await click("Log my session");
  await click("Start blank");
  await click("Edit plan");
  await p.getByLabel("Movement order").selectOption("squat");
  await p.locator('select[name="Clean"]').selectOption("1");
  await p.locator('select[name="Strict Overhead Press"]').selectOption("2");
  await p.getByLabel("Intervals", { exact: true }).fill("3");
  await click("Apply plan");
  await click("My sessions");
  await click("Keep plan");
  await p.getByText(/Kept on/).waitFor();
  await reload();
  await click(/Repeat last plan/);
  await click("A few changes");
  await p.locator(".cell").last().click();
  await click(/^1 press/);
  await click(/Confirm 2/);
  await click("Edit session time");
  await p.locator("[name=end]").fill("2025-01-09T12:00");
  await click("Confirm time");
  await click("Review exact request");
  await click("Save private workout to Hevy");
  await p.getByText(/History checked/).waitFor();
  const w = saved.at(-1);
  assert.deepEqual(
    w.exercises.map((e) => e.exercise_template_id),
    ["t0", "t2", "t1"],
  );
  assert.deepEqual(
    w.exercises.map((e) => e.sets.at(-1).reps),
    [1, 3, 1],
  );
  assert.equal(w.is_private, true);
  await click("My sessions");
  await click("Keep session locally");
  await p.getByText(/Kept on/).waitFor();
  await click("Close");
  await click("Use this plan again");
  await click("All 3 complete");
  await click("Edit session time");
  await p.locator("[name=end]").fill("2025-01-10T12:00");
  await click("Confirm time");
  await click("My sessions");
  await click("Explore progression");
  await p.getByText(/higher session density/).waitFor();
  await click("Volume");
  await p.getByText(/Volume · .32 kg/).waitFor();
  await snap("comparison");
  await click("Close");
  await reload();
  await click("My Hevy");
  console.log(
    "Custom order, repeat, partial, saved histories and personal progression OK",
  );
  const status = async () => (await post("status")).json();
  const original = await status();
  expired = true;
  await click("Review mapping");
  await b("Continue to Hevy ↗").waitFor();
  assert.equal((await status()).account, undefined);
  expired = false;
  identity = "second";
  assert.match(await cb(await consent()), /connected/);
  assert.equal((await status()).map, null);
  assert.notEqual((await status()).space, original.space);
  identity = "demo";
  assert.match(await cb(await consent()), /connected/);
  assert.equal((await status()).space, original.space);
  assert.notEqual((await status()).account, original.account);
  await reload();
  await click("My Hevy");
  await click("Check receipts");
  await p
    .getByText(/History checked/)
    .first()
    .waitFor();
  assert.equal(await p.getByText(/History checked/).count(), 7);
  const prepareTrial = async (n) => {
    await reload();
    await click("Log my session");
    await click("Start blank");
    await click("All 20 complete");
    await click("Edit session time");
    await p.locator("[name=end]").fill("2025-01-" + n + "T12:00");
    await click("Confirm time");
    await click("Review exact request");
    await b("Save private workout to Hevy").waitFor();
  };
  for (const [n, scenario, msg] of [
    [12, "reject", "Workout not saved"],
    [13, "drop", "Did it reach Hevy?"],
    [14, "pending", "Saved · verification pending"],
  ]) {
    await prepareTrial(n);
    fault = scenario;
    const prior = calls;
    await click("Save private workout to Hevy");
    await p.getByText(msg, { exact: true }).waitFor();
    await snap(scenario);
    const colors = await p
      .locator(".result")
      .first()
      .evaluate((n) =>
        [n, n.querySelector("h3")].map((el) => getComputedStyle(el).color),
      );
    for (const color of colors)
      assert.ok(Math.max(...color.match(/\d+/g).map(Number)) < 180, color);
    fault = "";
    if (scenario !== "reject") {
      await click("Check again");
      await p.getByText(/History checked/).waitFor();
    }
    assert.equal(calls, prior + 1);
  }
  await prepareTrial(15);
  const pendingRequest = p.waitForRequest(
    (r) => r.url().endsWith("/bridge") && r.postDataJSON()?.op === "save",
  );
  const peer = await p.context().newPage();
  await peer.goto(origin, { waitUntil: "networkidle" });
  const countBefore = calls;
  const sent = new Promise((resolve) => {
    arrived = resolve;
  });
  fault = "hold";
  await click("Save private workout to Hevy");
  const payload = (await pendingRequest).postDataJSON();
  await sent;
  const replay = (tab) =>
    tab.evaluate(
      async (data) =>
        (
          await fetch("/bridge", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Roundtrip": "1" },
            body: JSON.stringify(data),
          })
        ).json(),
      payload,
    );
  const racing = await Promise.all([replay(peer), replay(p)]);
  assert.ok(racing.every((x) => x.state === "uncertain"));
  assert.equal(calls, countBefore + 1);
  await peer.close();
  await browser.close();
  fault = "";
  block();
  const recovered = await chromium.launch({ channel: "msedge" });
  try {
    const tab = await recovered.newPage();
    const api = async (data) =>
      (
        await tab.request.post(origin + "/bridge", {
          headers: { origin, "X-Roundtrip": "1" },
          data,
        })
      ).json();
    assert.equal((await api({ op: "status" })).account, undefined);
    const challenge = await api({
      op: "connect",
      consent: "local-v1",
      transfer: true,
    });
    await tab.request.get(
      redirect +
        "?code=dummy&state=" +
        new URL(challenge.url).searchParams.get("state"),
      { maxRedirects: 0 },
    );
    await tab.goto(origin, { waitUntil: "networkidle" });
    const user = await api({ op: "status" });
    const receipts = await api({ op: "receipts", account: user.account });
    assert.equal(
      receipts.records.filter((r) => r.key === payload.key).length,
      1,
    );
    const checked = await api({
      op: "check",
      account: user.account,
      key: payload.key,
    });
    assert.equal(checked.state, "matched");
    assert.equal(calls, countBefore + 1);
    console.log(
      "Simulated rejection, lost reply, verification pending, concurrent tabs, browser termination and fresh sign-in passed",
    );
    await tab.getByRole("button", { name: "My Hevy" }).click();
    tab.on("dialog", (dialog) => dialog.accept());
    await tab.getByRole("button", { name: "Disconnect", exact: true }).click();
    await tab.getByRole("button", { name: "Continue to Hevy ↗" }).waitFor();
  } finally {
    await recovered.close();
  }

  assert.equal(
    db.db
      .prepare(
        "SELECT COUNT(*) AS n FROM ledger WHERE bucket IN ('map','intent','auth')",
      )
      .get().n,
    0,
  );
  assert.equal(db.get("consent", db.hash("demo")), null);
  assert.equal(db.get("consent", db.hash("second")).transfer, true);
  await new Promise((r) => setTimeout(r, 10));
  const lastBrowser = await chromium.launch({ channel: "msedge" });
  try {
    const p = await lastBrowser.newPage();
    p.on("dialog", (d) => d.accept());
    const status = async () =>
      (
        await p.request.post(origin + "/bridge", {
          headers: { origin, "X-Roundtrip": "1" },
          data: { op: "status" },
        })
      ).json();
    const connection = await (
      await p.request.post(origin + "/bridge", {
        headers: { origin, "X-Roundtrip": "1" },
        data: { op: "connect", consent: "local-v1", transfer: true },
      })
    ).json();
    await p.request.get(
      redirect +
        "?code=dummy&state=" +
        new URL(connection.url).searchParams.get("state"),
      { maxRedirects: 0 },
    );
    const reload = () => p.goto(origin, { waitUntil: "networkidle" }),
      b = (name) => p.getByRole("button", { name, exact: true }),
      click = (name) => b(name).click();
    await reload();
    await click("My Hevy");
    await click("Delete account data");
    await b("Continue to Hevy ↗").waitFor();
    assert.equal((await status()).account, undefined);
  } finally {
    await lastBrowser.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Simulated consent, CSRF, denial, replay, mapping, full, skipped, partial, readback, receipts and account deletion OK",
  );
} catch (error) {
  process.exitCode = 1;
  console.error(error);
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
  await app.close();
  db.db.close();
}
