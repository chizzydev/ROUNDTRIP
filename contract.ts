import { z } from "zod";
import { calculate, lifts, pattern, type Draft } from "./core.ts";
export const expected = lifts.map(
  (name) => "Double Kettlebell " + name + " (Combined kg)",
);
const positive = z.int().positive();
export const draftSchema = z
  .strictObject({
    plan: z.strictObject({
      id: z.uuid(),
      revision: positive,
      grams: positive.max(999500).multipleOf(500),
      n: positive.max(30),
      interval: positive.max(2880),
      unit: z.literal("kg"),
      bells: z.literal(2),
      prescribed: z.tuple([positive.max(3), positive.max(3), positive.max(3)]),
      order: z
        .array(z.string())
        .refine(
          (v) =>
            v.length === 3 &&
            v[0] === lifts[0] &&
            new Set(v).size === 3 &&
            v.every((m) => lifts.includes(m)),
        ),
    }),
    example: z.literal(false),
    mode: z.enum(["blank", "map", "counts"]),
    slots: z.array(z.string().max(3)).max(30),
    counts: z.array(z.int().min(0).max(30)).min(4).max(10),
    sequence: z.array(z.string().length(3)).max(30),
    end: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/),
    seconds: positive.max(86400),
    confirmed: z.boolean(),
    actual: z.boolean(),
    unknown: z.boolean(),
    unspecified: z.int().min(0).max(30),
  })
  .refine(
    (d) =>
      d.slots.length === d.plan.n &&
      d.plan.order.length === 3 &&
      d.plan.order[0] === lifts[0] &&
      new Set(d.plan.order).size === 3 &&
      d.plan.order.every((m) => lifts.includes(m)) &&
      d.plan.prescribed.every((n) => Number.isInteger(n) && n > 0 && n <= 3) &&
      (() => {
        const { codes } = pattern(d.plan);
        return (
          d.counts.length === codes.length &&
          d.slots.every((c) => c === "?" || c === "end" || codes.includes(c)) &&
          d.sequence.every(
            (c) =>
              codes.indexOf(c) > 0 &&
              d.sequence.filter((v) => c === v).length <=
                d.counts[codes.indexOf(c)],
          )
        );
      })() &&
      !d.slots.join(" ").match(/end .*?[0-9?]/) &&
      (d.mode === "counts" ||
        (!d.unknown && !d.sequence.length && !d.counts.some(Boolean))) &&
      d.unknown === d.unspecified > 0 &&
      d.counts.reduce((a, b) => a + b, 0) + d.unspecified <= d.plan.n &&
      (d.mode !== "blank" || d.slots.every((c) => c === "?")) &&
      (d.mode !== "counts" || d.slots.every((c) => c === "?")) &&
      (!d.confirmed ||
        (d.mode !== "blank" &&
          !d.unknown &&
          (d.mode !== "map" || !d.slots.includes("?")))),
  );
export const stampSchema = z.strictObject({
  zone: z.string().min(1).max(100),
  draft: draftSchema,
});
export function caption(d: Draft) {
  return (
    (pattern(d.plan).abc ? "ABC" : pattern(d.plan).text) +
    " · 2 × " +
    d.plan.grams / 1000 +
    " kg · " +
    d.plan.n +
    " intervals at " +
    d.plan.interval +
    " s. " +
    (calculate(d)?.description ?? "Check your counts.")
  );
}
export function progress(d: Draft, prev: Draft, sameMapping: boolean) {
  const current = calculate(d),
    prior = calculate(prev);
  if (
    !current ||
    !prior ||
    ![d, prev].every(
      (x) => x.confirmed && x.actual && x.seconds > 0 && !x.unknown,
    )
  )
    return null;
  const compatible =
    sameMapping &&
    d.plan.grams === prev.plan.grams &&
    prev.plan.unit === d.plan.unit &&
    prev.plan.bells === d.plan.bells &&
    String(d.plan.order) === String(prev.plan.order) &&
    String(d.plan.prescribed) === String(prev.plan.prescribed);
  const rate = (current.volume * 60) / d.seconds,
    base = (prior.volume * 60) / prev.seconds;
  return {
    current,
    prior,
    compatible,
    rate,
    base,
    change: compatible && base > 0 ? (rate / base - 1) * 100 : null,
  };
}
