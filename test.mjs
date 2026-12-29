import assert from "node:assert/strict";
import vectors from "./vectors.json" with { type: "json" };
import { codes, project, calculate, fresh, timing } from "./core.ts";
const reference = ["000", "100", "200", "210", "211", "212", "213"];
function check(slots) {
  const result = project(slots, 16000);
  const series = [[], [], []],
    indices = [[], [], []];
  let reps = 0;
  slots.forEach((c, i) =>
    Array.from(c, Number).forEach((r, j) => {
      if (r) {
        series[j].push(r);
        indices[j].push(i + 1);
        reps += r;
      }
    }),
  );
  assert.deepEqual(
    series,
    result.series.map((rows) => rows.map((x) => x.reps)),
  );
  assert.deepEqual(
    indices,
    result.series.map((rows) => rows.map((x) => x.round)),
  );
  assert.equal(result.volume, 32 * reps);
  const decoded = Array(slots.length).fill("213");
  const map={'one clean':'100','two cleans':'200','the press':'210','one squat':'211','two squats':'212'}
 for(const [,n] of result.description.matchAll(/skipped round (\d+)/g)) decoded[n-1]='000'
 for(const [,n,v] of result.description.matchAll(/stopped in round (\d+) after (one clean|two cleans|the press|one squat|two squats)/g))decoded[n-1]=map[v]
 const tail=result.description.match(/left rounds? (\d+)/)
 if(tail) decoded.fill('end',Number(tail[1])-1)
  assert.deepEqual(decoded, slots);
  return { series, indices, reps, sets: series.flat().length };
}
for (const v of vectors.ordered) {
  const { series, indices, reps, sets } = check(v.slots);
  assert.deepEqual(
    [series, indices, reps, sets, reps * 32, reps > 0],
    [v.positiveRepsByLift, v.indices, v.reps, v.sets, v.kg, v.hasWork],
  );
}
for (const code of vectors.invalid) assert.throws(() => project([code], 16000));
for (const v of vectors.unknown) {
  const draft = {
    ...fresh(false, new Date(), "t"),
    mode: "counts",
    counts: codes.map((c) => v.counts[c] || 0),
  };
  const r = calculate(draft);
  assert.deepEqual(
    [r.reps, r.sets, r.needsOrder],
    [v.reps, v.sets, !!v.needsOrder],
  );
  assert.ok(r.series.flat().every((x) => x.round === null));
  assert.match(r.description, /positions unknown/);
  if (r.needsOrder) {
    assert.deepEqual(r.series, []);
    draft.sequence = ["211", ...Array(17).fill("213")];
    assert.equal(calculate(draft).series[2][0].reps, 1);
  }
}
let withFull = 0;
const distinct = new Set();
for (let k = 0; k < 2401; k++) {
  const slots = Array.from(
    { length: 4 },
    (_, j) => reference[Math.floor(k / 7 ** j) % 7],
  );
  const { series } = check(slots);
  if (slots.includes("213")) {
    withFull++;
    distinct.add(JSON.stringify(series));
  }
}
assert.deepEqual([withFull, distinct.size], [1105, 362]);
for (const g of [0, NaN, Infinity, 124, 1000000])
  assert.throws(() => project(["100"], g));
assert.equal(project(["100", "end"], 16500).volume, 33);
assert.throws(() => project(["end", "213"], 16000));
assert.throws(() => project(Array(31).fill("213"), 16000));
assert.equal(
  timing("2025-02-01T00:10", 1200, Infinity).start,
  "2025-02-01T04:50:00.000Z",
);
assert.equal(timing("2025-03-09T02:30", 60, Infinity), null);
assert.equal(timing("2025-11-02T01:30", 60, Infinity), null);
assert.equal(timing("2025-02-01T00:10", -1, Infinity), null);
assert.equal(timing("2025-02-01T00:10", 60, 0), null);
console.log(
  "All vectors, 2401 round trips, 1105 with full, 362 distinct, time and load guards passed",
);
