import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { store } from "../server/store.ts";
import { operate } from "../server/engine.ts";
import { transport, pages } from "../server/hevy.ts";
import { compare, prepare } from "../server/export.ts";
import { expected, progress } from "../contract.ts";
import { fresh } from "../core.ts";
const dir = mkdtempSync(join(tmpdir(), "rt-")),
  file = join(dir, "test.db"),
  secret = randomBytes(32);
let db = store(file, secret);
const day = 86400000;
db.put("map", "legacy", "", ["choice"], 365 * day);
db.put("creation", "legacy", "", true, 331 * day);
db.db.exec("PRAGMA user_version=1");
db.db.close();
db = store(file, secret);
assert.deepEqual(db.get("map", "legacy"), ["choice"]);
assert.equal(db.get("creation", "legacy"), null);
const createdAt = Date.now() - 29 * day;
db.put("intent", "legacy", "", { created: createdAt });
const expiry = () =>
  Number(
    db.db.prepare("SELECT expires FROM ledger WHERE bucket='intent'").get()
      .expires,
  );
assert.equal(expiry(), createdAt + 30 * day);
db.db.close();
db = store(file, secret);
assert.equal(expiry(), createdAt + 30 * day);
db.purge("legacy");
const templates = expected.map((title, i) => ({
  title,
  id: "lift" + i,
  is_custom: true,
  type: "weight_reps",
  equipment: "kettlebell",
}));
let posts = 0,
  mode = "",
  saved = [];
const api = async (path, b) => {
  if (path.startsWith("exercise_templates?"))
    return { page_count: 1, exercise_templates: templates };
  if (path.startsWith("workouts?")) return { page_count: 1, workouts: saved };
  if (b) {
    posts++;
    const w = { ...b.workout, id: randomUUID() };
    if (mode !== "lost") saved.push(w);
    if (mode === "drop" || mode === "lost") throw Error("network");
    return mode === "broken" ? {} : { workout: [w] };
  }
  if (path.startsWith("workouts/"))
    return saved.find((x) => x.id === path.split("/")[1]);
  const t = path.split("/")[1].split("?")[0];
  return {
    exercise_history:
      mode === "pending"
        ? []
        : saved.flatMap((w) =>
            w.exercises
              .filter((x) => x.exercise_template_id === t)
              .flatMap((e) =>
                e.sets.map((s) => ({
                  ...s,
                  set_type: "normal",
                  workout_id: w.id,
                  exercise_template_id: t,
                })),
              ),
          ),
  };
};
const a = {
  api,
  valid: () => true,
  owner: "one",
  account: "browser",
  create: false,
};
const call = (op, params = {}) =>
  operate(db, a, { op, account: "browser", ...params });
await assert.rejects(
  call("map", { ids: ["lift1", "lift1", "lift2"], confirm: true }),
);
await call("map", { ids: templates.map((x) => x.id), confirm: true });
await assert.rejects(call("catalog", { account: "wrong" }));
await assert.rejects(call("create", { index: 1, confirm: expected[1] }));
const created = [];
let requests = 0;
const creator = {
  ...a,
  owner: "created",
  create: true,
  api: async (path, body) => {
    if (body) {
      requests++;
      assert.equal(body.exercise.exercise_type, "weight_reps");
      created.push(templates[0]);
      return {};
    }
    return { page_count: 1, exercise_templates: created };
  },
};
const create = {
  op: "create",
  index: 0,
  confirm: expected[0],
  account: a.account,
};
await operate(db, creator, create);
await operate(db, creator, create);
assert.equal(requests, 1);
await assert.rejects(
  operate(
    db,
    {
      ...creator,
      api: async (path, b) => {
        if (b) throw Error("quota");
        return { page_count: 1, exercise_templates: [] };
      },
    },
    { ...create, index: 1, confirm: expected[1] },
  ),
);
let i = 0;
function make(slots) {
  const key = randomUUID(),
    draft = fresh(false, new Date(Date.UTC(2025, 1, 1, i++)), key);
  Object.assign(draft, { confirmed: true, mode: "map", actual: true, slots });
  draft.plan.n = slots.length;
  return { session: { draft, zone: "UTC" }, key };
}
for (const [scenario, slots] of [
  ["", ["213", "213"]],
  ["drop", ["213", "000", "213"]],
  ["broken", ["213", "211"]],
  ["pending", ["100"]],
  ["lost", ["200"]],
]) {
  mode = scenario;
  const input = make(slots),
    review = await call("review", input);
  const params = { ...input, ticket: review.ticket, confirm: true };
  await assert.rejects(call("save", { ...params, ticket: "changed" }));
  const before = posts;
  await Promise.all([call("save", params), call("save", params)]);
  assert.equal(posts, before + 1);
  db.db.close();
  db = store(file, secret);
  const current = await call("save", params);
  assert.equal(
    current.state,
    scenario === "pending" ? "pending" : scenario ? "uncertain" : "matched",
  );
  mode = "";
  const checked = await call("check", input);
  assert.equal(checked.state, scenario === "lost" ? "uncertain" : "matched");
  assert.equal(posts, before + 1);
}
for (const endpoint of ["exercise_templates?", "workouts?"]) {
  const input = make(["213"]);
  const review = await call("review", input);
  const count = posts;
  await assert.rejects(
    operate(
      db,
      {
        ...a,
        api: async (path, body) => {
          if (path.startsWith(endpoint)) throw Error("simulated offline");
          return api(path, body);
        },
      },
      {
        op: "save",
        account: a.account,
        ...input,
        ticket: review.ticket,
        confirm: true,
      },
    ),
    /This attempt sent no workout/,
  );
  assert.equal(posts, count);
  assert.equal(db.get("intent", a.owner, input.key), null);
  assert.equal(db.get("review", a.owner, input.key), review.ticket);
}
for (const matches of [1, 2]) {
  const trial = make(["213"]);
  const review = await call("review", trial);
  const original = posts;
  for (let n = 0; n < matches; n++)
    saved.push({ ...review.workout, id: randomUUID() });
  const res = await call("save", {
    ...trial,
    confirm: true,
    ticket: review.ticket,
  });
  assert.equal(res.state, matches === 1 ? "duplicate" : "multiple");
  assert.equal(
    (await call("check", trial)).state,
    matches === 1 ? "matched" : "multiple",
  );
  assert.equal(posts, original);
}
const stale = make(["213"]);
const reviewed = await call("review", stale);
db.remove("review", "one", stale.key);
await assert.rejects(
  call("save", { ...stale, confirm: true, ticket: reviewed.ticket }),
);
const w = saved[2];
for (const change of [
  (x) => (x.id = "x"),
  (x) => (x.description += "!"),
  (x) => (x.start_time = x.end_time),
  (x) => x.exercises.reverse(),
  (x) => x.exercises[2].sets.reverse(),
  (x) => x.exercises[2].sets[0].weight_kg++,
  (x) => (x.exercises[0].notes = "different"),
  (x) => (x.is_private = false),
  (x) => (x.exercises[0].pinned_notes = [{ content: "edited" }]),
  (x) => (x.exercises[0].superset_id = null),
]) {
  const bad = structuredClone(w);
  change(bad);
  assert.notEqual(compare(w, bad, w.id), "private");
}
assert.equal(compare(w, { ...w, is_private: undefined }, w.id), "unknown");
const session = make(Array(20).fill("213")).session,
  d = session.draft;
assert.equal(progress(d, { ...d, seconds: 1800 }, true).change, 50);
assert.equal(progress(d, { ...d, seconds: 1800 }, false).change, null);
assert.throws(() =>
  prepare({ ...session, draft: { ...d, example: true } }, templates, "x"),
);
assert.throws(() =>
  prepare({ ...session, draft: { ...d, seconds: 0 } }, templates, "x"),
);
await assert.rejects(
  pages(
    async () => ({ page_count: 1, workouts: [{ id: "one" }, { id: "one" }] }),
    "workouts",
  ),
);
await assert.rejects(
  pages(async () => ({ page_count: 2, workouts: [] }), "workouts"),
);
for (const status of [401, 403, 429])
  await assert.rejects(
    transport("fake", async () => new Response("", { status }))("workouts"),
  );
assert.equal(db.list("intent", "two").length, 0);
await call("clear");
assert.equal(db.list("intent", "one").length, 0);
db.db.close();
rmSync(dir, { recursive: true });
console.log(
  "Simulated export, races, reopen, missing replies, history, altered records, page and isolation guards passed",
);
