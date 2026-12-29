export const codes = ["000", "100", "200", "210", "211", "212", "213"] as const;
export const labels = [
  "Missed",
  "1 clean",
  "2 cleans",
  "Through the press",
  "1 squat",
  "2 squats",
  "Full round",
];
export const lifts = ["Clean", "Strict Overhead Press", "Front Squat"];
export const names = ["cleans", "presses", "squats"];
export const RULES = 1;
export type Pattern = Pick<Plan, "order" | "prescribed">;
export const standard: Pattern = { order: lifts, prescribed: [2, 1, 3] };
export function pattern(p: Pattern = standard) {
  const { order, prescribed } = p;
  if (
    order.length !== 3 ||
    order[0] !== lifts[0] ||
    new Set(order).size !== 3 ||
    order.some((m) => !lifts.includes(m)) ||
    prescribed.length !== 3 ||
    prescribed.some((n) => !Number.isInteger(n) || n < 1 || n > 3)
  )
    throw Error("Invalid complex");
  const short = order.map((m) => ["Clean", "Press", "Squat"][lifts.indexOf(m)]);
  const full = prescribed.join(""),
    abc = full === "213" && String(order) === String(lifts);
  const codes = ["000"],
    counts = [0, 0, 0],
    phrases: Record<string, string> = {};
  const words = (j: number, n: number) =>
    short[j].toLowerCase() + (n === 1 ? "" : short[j] === "Press" ? "es" : "s");
  const text = prescribed.map((n, j) => n + " " + words(j, n)).join(" · ");
  const stops = ["Missed"];
  prescribed.forEach((n, j) => {
    for (let k = 1; k <= n; k++) {
      counts[j] = k;
      const key = counts.join("");
      codes.push(key);
      phrases[key] =
        abc && key === "210"
          ? "the press"
          : ["zero", "one", "two", "three"][k] + " " + words(j, k);
      stops.push(k + " " + words(j, k));
    }
  });
  stops[stops.length - 1] = "Full round";
  const describe = (code: string) =>
    code === "end"
      ? "Unattempted"
      : code === "?"
        ? "Proposed full round"
        : code === "000"
          ? "Missed · no reps"
          : prescribed
              .flatMap((n, j) =>
                +code[j]
                  ? [
                      code[j] +
                        (+code[j] < n ? " of " + n : "") +
                        " " +
                        words(j, n),
                    ]
                  : [],
              )
              .join(", ");
  return {
    codes,
    labels: abc ? labels : stops,
    full,
    abc,
    text,
    phrases,
    describe,
    short,
    title: abc ? "Armor Building Complex" : "Double kettlebell complex",
  };
}
export const describe = pattern().describe;
export function project(
  slots: string[],
  grams: number,
  known = true,
  ordered = true,
  plan: Pattern = standard,
) {
  if (
    !Number.isSafeInteger(grams) ||
    grams <= 0 ||
    grams % 500 ||
    grams > 999500 ||
    slots.length < 1 ||
    slots.length > 30
  )
    throw Error("Invalid plan");
  const { codes, full: complete, phrases } = pattern(plan);
  let ended = false;
  for (const c of slots) {
    if (c === "end") ended = true;
    else if (ended || !codes.some((x) => x === c))
      throw Error("Invalid attempt");
  }
  const kg = grams / 500;
  const series = lifts.map((_, j) =>
    slots.flatMap((c, i) =>
      c !== "end" && +c[j]
        ? [
            {
              round: known ? i + 1 : null,
              reps: +c[j],
              weight_kg: kg,
              type: "normal" as const,
            },
          ]
        : [],
    ),
  );
  const needsOrder =
    !known &&
    !ordered &&
    series.some((rows) => new Set(rows.map((r) => r.reps)).size > 1);
  const all = series.flat(),
    reps = all.reduce((a, r) => a + r.reps, 0);
  const count = (c: string) => slots.filter((x) => x === c).length;
  const full = count(complete),
    miss = count("000"),
    tail = count("end"),
    partial = slots.length - full - miss - tail;

  const events = slots.flatMap((code, i) =>
    code === complete || code === "end"
      ? []
      : [
          code === "000"
            ? "skipped round " + (i + 1)
            : "stopped in round " + (i + 1) + " after " + phrases[code],
        ],
  );
  if (tail)
    events.push(
      "left " +
        (tail === 1
          ? "round " + slots.length
          : "rounds " + (slots.length - tail + 1) + "–" + slots.length) +
        " unattempted",
    );
  const story = [
    "completed " + full + " full " + (full === 1 ? "round" : "rounds"),
    ...events,
  ];
  const sentence =
    "You " +
    (story.length === 1
      ? story[0]
      : story.slice(0, -1).join(", ") +
        (story.length > 2 ? "," : "") +
        " and " +
        story.at(-1)) +
    ".";
  const grouped = codes
    .slice(1, -1)
    .flatMap((c) =>
      count(c) ? [count(c) + " stopped after " + phrases[c]] : [],
    );
  const unknownText =
    "Round positions unknown. " +
    [full + " full", ...grouped, miss + " skipped", tail + " unattempted"].join(
      ", ",
    ) +
    ".";
  return {
    full,
    miss,
    tail,
    partial,
    reps,
    sets: all.length,
    volume: kg * reps,
    needsOrder,
    series: needsOrder ? [] : series,
    description: known
      ? sentence + " Sets are numbered separately for each lift."
      : unknownText,
  };
}
export function timing(end: string, seconds: number, now: number) {
  const d = new Date(end);
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(end) ||
    !Number.isFinite(+d) ||
    local(d) !== end ||
    +d > now ||
    !Number.isSafeInteger(seconds) ||
    seconds < 1 ||
    seconds > 86400
  )
    return null;
  for (let n = 15; n <= 180; n += 15)
    if (local(new Date(+d + n * 60000)) === end) return null;
  return {
    start: new Date(+d - seconds * 1000).toISOString(),
    end: d.toISOString(),
    seconds,
  };
}
export function local(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export type Plan = {
  id: string;
  revision: number;
  grams: number;
  n: number;
  interval: number;
  unit: "kg";
  bells: 2;
  prescribed: readonly [number, number, number];
  order: typeof lifts;
};
export type Draft = {
  plan: Plan;
  example: boolean;
  mode: "blank" | "map" | "counts";
  slots: string[];
  counts: number[];
  sequence: string[];
  end: string;
  seconds: number;
  confirmed: boolean;
  actual: boolean;
  unknown: boolean;
  unspecified: number;
};
export function fresh(example: boolean, now: Date, id: string): Draft {
  const slots = Array<string>(20).fill(example ? "213" : "?");
  if (example) {
    slots[9] = "000";
    slots[19] = "211";
  }
  return {
    plan: {
      id,
      revision: 1,
      grams: 16000,
      n: 20,
      interval: 60,
      unit: "kg",
      bells: 2,
      order: lifts,
      prescribed: [2, 1, 3],
    },
    example,
    mode: example ? "map" : "blank",
    slots,
    counts: codes.map(() => 0),
    sequence: [],
    end: local(now),
    seconds: 1200,
    confirmed: example,
    actual: example,
    unknown: false,
    unspecified: 0,
  };
}
type History = { past: Draft[]; current: Draft; future: Draft[] };
export type Action =
  "undo" | "redo" | { replace: Draft } | { edit: Partial<Draft> };
export function reducer(h: History, a: Action): History {
  const { past, current, future } = h;
  if (a === "undo")
    return past.length
      ? {
          past: past.slice(0, -1),
          current: past[past.length - 1],
          future: [current, ...future],
        }
      : h;
  if (a === "redo")
    return future.length
      ? {
          past: [...past, current],
          current: future[0],
          future: future.slice(1),
        }
      : h;
  if ("replace" in a) return { past: [], future: [], current: a.replace };
  return {
    past: [...past.slice(-99), current],
    future: [],
    current: { ...current, confirmed: false, ...a.edit },
  };
}
export function calculate(d: Draft) {
  const counts = d.mode === "counts";
  const { codes, full } = pattern(d.plan);
  const bag = codes.flatMap((c, i) => Array<string>(d.counts[i]).fill(c));
  const remainder = d.plan.n - bag.length;
  if (counts && remainder < 0) return null;
  const positive = bag.filter((c) => c !== "000");
  const sorted =
    d.sequence.length === positive.length &&
    [...d.sequence].sort().join() === positive.join();
  const slots = counts
    ? [
        ...(sorted ? d.sequence : positive),
        ...Array(d.counts[0]).fill("000"),
        ...Array(remainder).fill("end"),
      ]
    : d.slots.map((c) => (c === "?" ? full : c));
  return project(slots, d.plan.grams, !counts, sorted, d.plan);
}
