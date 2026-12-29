import { z } from "zod";
import { compare, id, template, type Workout } from "./export.ts";
export class Problem extends Error {}
export class InvalidWorkout extends Problem {}
export function fail(msg: string): never {
  throw new Problem(msg);
}
export function transport(token: string, send: typeof fetch = fetch) {
  let waitUntil = 0;
  return async (path: string, body?: unknown) => {
    if (Date.now() < waitUntil)
      fail("Hevy is busy. Wait before checking again.");
    const response = await send("https://api.hevyapp.com/v1/" + path, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (body && path === "workouts" && response.status === 400)
      throw new InvalidWorkout("Invalid workout");
    if (response.status === 401)
      fail("Connection expired. Reconnect to the same account.");
    if (response.status === 429) {
      const after = response.headers.get("retry-after") || "60";
      waitUntil = Number.isFinite(+after)
        ? Date.now() + 1000 * Number(after)
        : Date.parse(after) || Date.now() + 60000;
      fail(
        "Hevy rate limit. Wait " +
          Math.ceil((waitUntil - Date.now()) / 1000) +
          " seconds before checking.",
      );
    }
    if (response.status === 403)
      fail(
        "Permission or free exercise limit reached. Check your mapping and account.",
      );
    if (
      !response.ok ||
      (body && path === "workouts" && response.status !== 201)
    )
      fail("Hevy could not confirm the request.");
    return response.json() as Promise<unknown>;
  };
}
export type Api = ReturnType<typeof transport>;
export async function pages(api: Api, kind: "workouts" | "exercise_templates") {
  const limit = kind === "workouts" ? 10 : 100;
  const seen = new Set<string>(),
    all: unknown[] = [];
  let last = 1;
  for (let page = 1; page <= last; page++) {
    const data = z
      .object({
        page: z.number().optional(),
        page_count: z.int().min(0).max(100),
      })
      .passthrough()
      .parse(await api(kind + "?page=" + page + "&pageSize=" + limit));
    if (
      (data.page !== undefined && data.page !== page) ||
      (page > 1 && data.page_count !== last)
    )
      fail("List changed. Refresh and review again.");
    last = data.page_count;
    const items = z
      .array(z.object({ id }).passthrough())
      .max(limit)
      .parse(data[kind]);
    if ((page < last && items.length !== limit) || (last === 0 && items.length))
      fail("Incomplete page. Refresh and check again.");
    for (const item of items) {
      if (seen.has(item.id))
        fail("Repeated record on another page. Refresh before continuing.");
      seen.add(item.id);
      all.push(item);
    }
  }
  return all;
}
export async function catalog(api: Api) {
  const all = await pages(api, "exercise_templates");
  return all.flatMap((x) => {
    const r = template.safeParse(x);
    return r.success ? [r.data] : [];
  });
}
export async function matches(api: Api, ref: string) {
  const list = await pages(api, "workouts");
  return z
    .array(z.object({ id, description: z.string().nullish() }))
    .parse(list)
    .filter((w) => w.description?.endsWith("RT " + ref));
}
export async function verify(api: Api, w: Workout, remote: string) {
  const visibility = compare(
    w,
    await api("workouts/" + id.parse(remote)),
    remote,
  );
  if (visibility !== "unknown" && visibility !== "private")
    return { state: visibility, visibility: "unknown" };
  let pending = false;
  const window = new URLSearchParams({
    start_date: new Date(Date.parse(w.start_time) - 86400000).toISOString(),
    end_date: new Date(Date.parse(w.end_time) + 86400000).toISOString(),
  });
  for (const e of w.exercises) {
    const data = z
      .object({
        exercise_history: z.array(z.object({ workout_id: id }).passthrough()),
      })
      .parse(
        await api("exercise_history/" + e.exercise_template_id + "?" + window),
      );
    const rows = data.exercise_history.filter((x) => x.workout_id === remote);
    if (!rows.length) {
      pending = true;
      continue;
    }
    const reps = rows.map((s) =>
      s.exercise_template_id === e.exercise_template_id &&
      s.weight_kg === e.sets[0].weight_kg &&
      s.set_type === "normal"
        ? s.reps
        : -1,
    );
    if (
      JSON.stringify(reps.sort()) !==
      JSON.stringify(e.sets.map((s) => s.reps).sort())
    )
      return { state: "history", visibility };
  }
  return { state: pending ? "pending" : "matched", visibility };
}
