import { Temporal } from "@js-temporal/polyfill";
import { stampSchema, caption } from "../contract.ts";
import { calculate, pattern, lifts } from "../core.ts";
import { z } from "zod";
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
export const template = z.object({
  id,
  title: z.string().min(1).max(250),
  equipment: z.literal("kettlebell"),
  type: z.literal("weight_reps"),
  is_custom: z.boolean(),
});
export type Template = z.infer<typeof template>;
export function prepare(
  value: unknown,
  map: Template[],
  ref: string,
  now = Date.now(),
) {
  const { zone, draft: d } = stampSchema.parse(value);
  const r = calculate(d);
  if (
    !r?.reps ||
    !d.actual ||
    !d.confirmed ||
    d.unknown ||
    r.needsOrder ||
    map.length !== 3 ||
    new Set(map.map((t) => t.id)).size !== 3
  )
    throw Error("Unresolved");
  const end = Temporal.PlainDateTime.from(d.end).toZonedDateTime(zone, {
    disambiguation: "reject",
  }).epochMilliseconds;
  if (end > now) throw Error("Future workout");
  const grouped = r.series.filter((a) => a.length).length > 1;
  return {
    title: pattern(d.plan).title + " · " + d.plan.n + " intervals",
    description: caption(d) + " RT " + ref,
    start_time: new Date(end - d.seconds * 1000).toISOString(),
    end_time: new Date(end).toISOString(),
    is_private: true,
    exercises: r.series.flatMap((rows, j) =>
      rows.length
        ? [
            {
              exercise_template_id: map[lifts.indexOf(d.plan.order[j])].id,
              ...(grouped ? { superset_id: 1 } : {}),
              sets: rows.map(({ reps, type, weight_kg }) => ({
                reps,
                type,
                weight_kg,
              })),
            },
          ]
        : [],
    ),
  };
}
export type Workout = ReturnType<typeof prepare>;
export function compare(w: Workout, raw: unknown, remote: string) {
  const a = z
    .object({
      id,
      title: z.string(),
      description: z.string(),
      start_time: z.string(),
      end_time: z.string(),
      is_private: z.boolean().optional(),
      exercises: z.array(
        z.object({
          exercise_template_id: id,
          index: z.number().optional(),
          notes: z.string().nullish(),
          pinned_notes: z.array(z.unknown()).nullish(),
          superset_id: z.number().nullish(),
          sets: z.array(
            z.object({
              index: z.number().optional(),
              type: z.string(),
              weight_kg: z.number(),
              reps: z.number(),
            }),
          ),
        }),
      ),
    })
    .parse(raw);
  if (a.is_private === false) return "public";
  if (
    a.id !== remote ||
    a.title !== w.title ||
    a.description !== w.description ||
    Date.parse(a.start_time) !== Date.parse(w.start_time) ||
    Date.parse(a.end_time) !== Date.parse(w.end_time) ||
    a.exercises.length !== w.exercises.length
  )
    return "details";
  const group = a.exercises[0].superset_id;
  for (const [i, x] of a.exercises.entries()) {
    const e = w.exercises[i];
    if (
      x.exercise_template_id !== e.exercise_template_id ||
      (x.index !== undefined && x.index !== i) ||
      x.notes ||
      x.pinned_notes?.length ||
      (a.exercises.length > 1
        ? group == null || group !== x.superset_id
        : group != null)
    )
      return "mapping";
    if (
      x.sets.length !== e.sets.length ||
      x.sets.some(
        (s, k) =>
          (s.index !== undefined && s.index !== k) ||
          s.reps !== e.sets[k].reps ||
          s.type !== "normal" ||
          s.weight_kg !== e.sets[k].weight_kg,
      )
    )
      return "sets";
  }
  return a.is_private ? "private" : "unknown";
}
