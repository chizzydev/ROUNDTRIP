import assert from "node:assert/strict";
import { fresh, lifts, pattern, calculate, project } from "../core.ts";
import { prepare } from "../server/export.ts";
import { progress, stampSchema } from "../contract.ts";
import { randomUUID } from "node:crypto";
const map = lifts.map((title, j) => ({ id: "lift" + j, title }));
let plans = 0,
  paths = 0;
for (const order of [lifts, [lifts[0], lifts[2], lifts[1]]]) {
  for (let a = 1; a <= 3; a++)
    for (let b = 1; b <= 3; b++)
      for (let c = 1; c <= 3; c++) {
        const d = fresh(false, new Date(1700000000000), randomUUID());
        Object.assign(d.plan, { n: 3, order, prescribed: [a, b, c] });
        const stage = [
          ...Array(a).fill(0),
          ...Array(b).fill(1),
          ...Array(c).fill(2),
        ];
        const tuples = Array.from({ length: stage.length + 1 }, (_, i) =>
          [0, 1, 2]
            .map((j) => stage.slice(0, i).filter((k) => j === k).length)
            .join(""),
        );
        const recipe = pattern(d.plan);
        assert.deepEqual(recipe.codes, tuples);
        plans++;
        for (const [i, t] of tuples.entries()) {
          const slots = [tuples.at(-1), "000", t];
          Object.assign(d, {
            mode: "map",
            confirmed: true,
            actual: true,
            slots,
            counts: tuples.map(() => 0),
          });
          const w = prepare({ draft: d, zone: "UTC" }, map, "fixture");
          assert.deepEqual(
            w.exercises.map((x) => x.exercise_template_id),
            order.map((m) => "lift" + lifts.indexOf(m)),
          );
          assert.equal(calculate(d).volume, (a + b + c + i) * 32);
          for (let j = 0; j < 3; j++)
            assert.deepEqual(
              w.exercises[j].sets.map((s) => s.reps),
              [d.plan.prescribed[j], +t[j]].filter(Boolean),
            );
          const totals = {
            ...d,
            mode: "counts",
            slots: ["?", "?", "?"],
            counts: tuples.map((v) => slots.filter((k) => k === v).length),
            sequence: slots.filter((k) => k !== "000"),
          };
          assert.deepEqual(
            prepare({ draft: totals, zone: "UTC" }, map, "fixture").exercises,
            w.exercises,
          );
          assert.match(
            prepare({ draft: totals, zone: "UTC" }, map, "fixture").description,
            /positions unknown/,
          );
          paths++;
        }
        for (let i = 0; i <= 333; i++) {
          const t = String(i).padStart(3, "0");
          if (!tuples.includes(t))
            assert.throws(() => project([t], 16000, true, true, d.plan));
        }
        const bad = structuredClone(d);
        bad.plan.order = [lifts[0], lifts[0], lifts[2]];
        assert.equal(
          stampSchema.safeParse({ draft: bad, zone: "UTC" }).success,
          false,
        );
        const other = structuredClone(d);
        other.plan.order = [order[0], order[2], order[1]];
        assert.equal(progress(d, other, true).compatible, false);
      }
}
console.log(
  plans,
  "prescriptions,",
  paths,
  "partial and full paths plus totals, order and invalid attempt checks passed",
);
