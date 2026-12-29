import { z } from "zod";
import { expected, stampSchema } from "../contract.ts";
import { id, prepare, type Template, type Workout } from "./export.ts";
import {
  catalog,
  fail,
  matches,
  verify,
  InvalidWorkout,
  Problem,
  type Api,
} from "./hevy.ts";
import type { Store } from "./store.ts";
type Intent = {
  key: string;
  ref: string;
  workout: Workout;
  map: Template[];
  state: string;
  visibility?: string;
  remote?: string;
  created: number;
  signature: string;
};
export type Access = {
  owner: string;
  account: string;
  api: Api;
  valid: () => boolean;
  create: boolean;
  synthetic?: boolean;
};
export async function operate(db: Store, a: Access, value: unknown) {
  const b = z
    .object({ op: z.string(), account: z.string() })
    .passthrough()
    .parse(value);
  const { owner, api } = a;
  function check() {
    if (!a.valid() || b.account !== a.account)
      fail("Account changed or expired. Reconnect and review.");
  }
  check();
  const load = () => db.get("map", owner) as Template[] | null;
  if (b.op === "catalog") return { options: await catalog(api), map: load() };
  if (b.op === "create") {
    const j = z.int().min(0).max(2).parse(b.index);
    if (!a.create || b.confirm !== expected[j])
      fail("This connection allows manual setup only.");
    const items = await catalog(api);
    if (items.some((x) => x.title === expected[j])) return { options: items };
    const name = String(j);
    db.tx(() => {
      check();
      if (db.get("creation", owner, name))
        fail("Creation already attempted. Check Hevy before proceeding.");
      db.put("creation", owner, name, true);
    });
    await api("exercise_templates", {
      exercise: {
        title: expected[j],
        exercise_type: "weight_reps",
        equipment_category: "kettlebell",
        muscle_group: ["full_body", "shoulders", "quadriceps"][j],
        other_muscles: [],
      },
    });
    const options = await catalog(api);
    if (options.filter((x) => x.title === expected[j]).length !== 1)
      fail("Creation uncertain. Check Hevy and refresh the list.");
    return { options };
  }
  if (b.op === "map") {
    const ids = z.array(id).length(3).parse(b.ids);
    if (new Set(ids).size !== 3 || b.confirm !== true)
      fail("Choose three different, confirmed movements.");
    const items = await catalog(api);
    const map = ids.map(
      (k) =>
        items.find((x) => x.id === k) ??
        fail("Exercise changed. Refresh your choices."),
    );
    check();
    db.put("map", owner, "", map);
    return { map };
  }
  const show = (x: Intent) => ({
    key: x.key,
    state: x.state,
    visibility: x.visibility,
    workout: x.workout,
    map: x.map,
    ref: x.ref,
  });
  if (b.op === "receipts")
    return { records: db.list("intent", owner).map(show) };
  if (b.op === "clear") {
    check();
    db.tx(() => {
      db.purge(owner);
      db.put("revoked", owner, "", Date.now(), 3600000);
    });
    return {};
  }
  const key = z.uuid().parse(b.key);
  const find = () => db.get("intent", owner, key) as Intent | null;
  if (b.op === "check") {
    const item = find() ?? fail("No receipt for this session.");
    const ids = item.remote
      ? [{ id: item.remote }]
      : await matches(api, item.ref);
    if (item.state === "rejected") return show(item);
    if (ids.length !== 1) {
      check();
      const updated = { ...item, state: ids.length ? "multiple" : "uncertain" };
      const current = find();
      if (current && !current.remote && current.state !== "rejected")
        db.put("intent", owner, key, updated);
      return show(find() ?? fail("Receipt cleared."));
    }
    return reconcile(item, ids[0].id);
  }
  if (!["review", "save"].includes(b.op)) fail("Unknown action.");
  const stamp = stampSchema.parse(b.session);
  if (key !== stamp.draft.plan.id) fail("Session changed.");
  const map = load() ?? fail("Choose your exercise histories first.");
  const ref = db.hash(owner + key).slice(0, 16);
  const workout = prepare(stamp, map, ref);
  if (a.synthetic) {
    workout.title = "ROUNDTRIP test · " + workout.title;
    workout.description = "Synthetic test. " + workout.description;
  }
  const signature = db.hash(JSON.stringify([workout, map, stamp]));
  const existing = find();
  if (existing) {
    if (existing.signature !== signature)
      fail(
        "This session has a different receipt. Check it before logging another.",
      );
    return show(existing);
  }
  if (db.list("intent", owner).some((x) => x.state === "public"))
    fail("Check workout visibility in Hevy. Further saves are blocked.");
  function failedRead(error: unknown): never {
    if (error instanceof Problem || b.op !== "save") throw error;
    return fail(
      "Pre-save check failed. This attempt sent no workout. Check receipts before reviewing again.",
    );
  }
  const items = await catalog(api).catch(failedRead);
  if (
    map.some((m) => !items.some((t) => JSON.stringify(m) === JSON.stringify(t)))
  )
    fail("A movement changed. Review your mapping again.");
  check();
  const near = db
    .list("intent", owner)
    .some(
      (x) =>
        Math.abs(
          Date.parse(x.workout.end_time) - Date.parse(workout.end_time),
        ) < 600000,
    );
  const ticket = db.hash(a.account + signature);
  const intent: Intent = {
    key,
    workout,
    map,
    ref,
    signature,
    state: "uncertain",
    created: Date.now(),
  };
  if (b.op === "review") {
    db.put("review", owner, key, ticket, 300000);
    return { ...show({ ...intent, state: "review" }), ticket, near };
  }
  if (b.confirm !== true || b.ticket !== ticket || (near && b.ack !== true))
    fail("Review this workout again before saving.");
  const before = await matches(api, ref).catch(failedRead);
  if (before.length)
    intent.state = before.length === 1 ? "duplicate" : "multiple";
  const locked = db.tx(() => {
    check();
    if (find()) return false;
    if (
      db.get("review", owner, key) !== ticket ||
      JSON.stringify(load()) !== JSON.stringify(map)
    )
      fail("Review expired or changed. Check the preview again.");
    const receipts = db.list("intent", owner);
    if (
      b.ack !== true &&
      receipts.some(
        (x) =>
          Math.abs(
            Date.parse(x.workout.end_time) - Date.parse(workout.end_time),
          ) < 600000,
      )
    )
      fail("Another workout just arrived. Review again.");
    if (
      receipts.some(
        (x) =>
          x.state === "public" ||
          (x.state !== "rejected" &&
            x.workout.start_time === workout.start_time &&
            x.workout.end_time === workout.end_time),
      )
    )
      fail("Check your previous receipt and session times before saving.");
    db.remove("review", owner, key);
    db.put("intent", owner, key, intent);
    return true;
  });
  if (!locked) return show(find() ?? fail("Receipt unavailable."));
  if (before.length) return show(intent);
  try {
    const response = z
      .object({
        workout: z
          .array(z.object({ id, is_private: z.boolean().optional() }))
          .length(1),
      })
      .parse(await api("workouts", { workout }));
    const x = response.workout[0];
    if (x.is_private === false) {
      intent.state = "public";
      intent.remote = x.id;
      if (find()) db.put("intent", owner, key, intent);
      return show(intent);
    }
    check();
    intent.remote = x.id;
    intent.state = "verifying";
    if (find()) db.put("intent", owner, key, intent);
    return await reconcile(intent, x.id);
  } catch (error) {
    if (
      error instanceof InvalidWorkout &&
      !intent.remote &&
      find()?.state === "uncertain"
    ) {
      intent.state = "rejected";
      db.put("intent", owner, key, intent);
    }
    return show(find() || intent);
  }
  async function reconcile(item: Intent, remote: string) {
    check();
    if (!find()) fail("Receipt cleared.");
    const result = { ...item, remote };
    db.put("intent", owner, key, result);
    const checked = await verify(api, result.workout, remote);
    check();
    if (!find()) fail("Receipt cleared.");
    const record = { ...result, ...checked };
    if (find()?.state === "public" && checked.visibility !== "private")
      record.state = "public";
    db.put("intent", owner, key, record);
    return show(record);
  }
}
