import { useState } from "react";
import { calculate, fresh, pattern, type Draft } from "../core";
import { progress } from "../contract";
import type { Entry } from "./journal";

const number = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const duration = (s: number) =>
  s < 60
    ? s + "s"
    : Math.floor(s / 60) + " min" + (s % 60 ? " " + (s % 60) + "s" : "");
function difference(delta: number, sameWork: boolean) {
  if (!delta) return "Same elapsed time";
  const n = Math.abs(delta);
  const parts = [
    [Math.floor(n / 3600), "hour"],
    [Math.floor((n % 3600) / 60), "minute"],
    [n % 60, "second"],
  ] as const;
  return (
    parts
      .filter(([v]) => v)
      .map(([v, label]) => v + " " + label + (v === 1 ? "" : "s"))
      .join(" ") +
    (sameWork
      ? delta < 0
        ? " faster"
        : " slower"
      : delta < 0
        ? " shorter"
        : " longer")
  );
}
function MiniMap({ d }: { d: Draft }) {
  const model = pattern(d.plan);
  return (
    <div>
      <small>{model.text}</small>
      {d.mode === "counts" ? (
        <p>Round positions unknown</p>
      ) : (
        <div className="miniMap">
          {d.slots.map((v, i) => (
            <span
              key={String(i + 1)}
              title={"Round " + (i + 1) + " · " + model.describe(v)}
              className={
                v === model.full
                  ? "whole"
                  : v === "000"
                    ? "skipped"
                    : v === "end"
                      ? "tail"
                      : "part"
              }
            >
              {v === "000" ? "╱" : v === "end" ? "–" : i + 1}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
export function Progress({
  d,
  items,
  mapping,
  zone,
}: {
  d: Draft;
  items: Entry[];
  mapping: string;
  zone: string;
}) {
  const [target, select] = useState(""),
    [prior, choose] = useState(""),
    [metric, plot] = useState("Density");
  const saved: { d: Draft; m: string }[] = items
    .filter(
      (e) =>
        e.kind === "session" &&
        e.value.zone === zone &&
        e.value.draft.confirmed &&
        e.value.draft.actual &&
        calculate(e.value.draft)?.reps,
    )
    .map((e) => ({ d: e.value.draft, m: e.mapping }));
  if (
    !d.example &&
    d.confirmed &&
    d.actual &&
    calculate(d)?.reps &&
    !saved.some((x) => x.d.plan.id === d.plan.id)
  )
    saved.push({ d, m: mapping });
  saved.sort((a, b) => b.d.end.localeCompare(a.d.end));
  const demo =
    target === "example" || (d.example && !target && saved.length < 2);
  const sample = fresh(true, new Date(0), "sample");
  sample.slots = Array(20).fill("213");
  const active = saved.find((x) => x.d.plan.id === target) || saved[0];
  const a = demo ? sample : active?.d;
  const options = a
    ? saved.filter((x) => x.d.end < a.end && x.d.plan.id !== a.plan.id)
    : [];
  const compatible = options.filter(
    (x) => progress(active.d, x.d, x.m === active.m)?.compatible,
  );
  const other =
    options.find((x) => x.d.plan.id === prior) || compatible[0] || options[0];
  const b = demo ? { ...sample, seconds: 1800 } : other?.d;
  const info = a && b && progress(a, b, demo || other.m === active.m);
  const display = (x: Draft) =>
    x.end.replace("T", " ") + " · " + x.plan.grams / 1000 + " kg";
  const modes = ["Volume", "Reps", "Full rounds", "Elapsed", "Per bell"];
  if (info?.compatible) modes.unshift("Density");
  const chosen = modes.includes(metric) ? metric : "Volume";
  const selector = (
    <div className="picker">
      <label>
        Session
        <select
          value={demo ? "example" : a?.plan.id || "personal"}
          onChange={(e) => {
            select(e.target.value);
            choose("");
          }}
        >
          {!active && <option value="personal">Your sessions</option>}
          {saved.map((x) => (
            <option key={x.d.plan.id} value={x.d.plan.id}>
              {display(x.d)}
            </option>
          ))}
          <option value="example">Illustration · two full sessions</option>
        </select>
      </label>
      {!demo && other && (
        <label>
          Compare with
          <select
            value={other.d.plan.id}
            onChange={(e) => choose(e.target.value)}
          >
            {options.map((x) => (
              <option key={x.d.plan.id} value={x.d.plan.id}>
                {display(x.d)} {compatible.includes(x) ? "· matched" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
  if (!a || !b || !info)
    return (
      <div>
        {selector}
        <p>
          Keep two confirmed sessions with different finish times in this time
          zone. Choose the later session to compare them. Match the load, lift
          order, reps and exercise histories to see density.
        </p>
        <button
          type="button"
          className="outline"
          onClick={() => select("example")}
        >
          See an illustrated comparison
        </button>
      </div>
    );
  const { current, prior: prev, rate, base, change } = info;
  const stats: Record<string, [number, number, string]> = {
    Density: [base, rate, "kg/min"],
    Volume: [prev.volume, current.volume, "kg"],
    Reps: [prev.reps, current.reps, "reps"],
    "Full rounds": [prev.full, current.full, "rounds"],
    Elapsed: [b.seconds, a.seconds, "s"],
    "Per bell": [b.plan.grams / 1000, a.plan.grams / 1000, "kg"],
  };
  const [left, right, unit] = stats[chosen];
  const best = demo
    ? null
    : Math.max(
        rate,
        ...compatible.map(
          (x) => ((calculate(x.d)?.volume || 0) * 60) / x.d.seconds,
        ),
      );
  const delta = right - left;
  return (
    <section className="progressView">
      {selector}
      <div className="compare">
        <small>
          {demo
            ? "Illustration only · 20 full rounds each"
            : "Your training · " +
              (info.compatible
                ? "matching sessions"
                : "different training conditions")}
        </small>
        <h3>
          {chosen === "Density" && change !== null
            ? change === 0
              ? "Same training density"
              : number(Math.abs(change)) +
                "% " +
                (change > 0 ? "higher" : "lower") +
                " session density"
            : chosen === "Elapsed"
              ? difference(
                  delta,
                  info.compatible &&
                    current.reps > 0 &&
                    JSON.stringify(
                      current.series.map((set) => set.map((x) => x.reps)),
                    ) ===
                      JSON.stringify(
                        prev.series.map((set) => set.map((x) => x.reps)),
                      ),
                )
              : chosen +
                " · " +
                (delta === 0
                  ? "unchanged"
                  : (delta > 0 ? "+" : "−") +
                    number(Math.abs(delta)) +
                    " " +
                    unit)}
        </h3>
        <div className="measures">
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={m === chosen}
              onClick={() => plot(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <div role="status">
          {[left, right].map((v, i) => (
            <div className="track" key={i ? "now" : "then"}>
              <span>{i ? "Later" : "Earlier"}</span>
              <div>
                <b
                  style={{ width: (100 * v) / Math.max(left, right, 1) + "%" }}
                />
              </div>
              <strong>
                {chosen === "Elapsed" ? duration(v) : number(v) + " " + unit}
              </strong>
            </div>
          ))}
        </div>
        <p>
          {!info.compatible
            ? "The load, movement order, prescription or linked histories differ. Compare totals separately."
            : current.volume === prev.volume && a.seconds !== b.seconds
              ? "The same " +
                number(current.volume) +
                " kg of work took " +
                duration(Math.abs(a.seconds - b.seconds)) +
                (a.seconds < b.seconds ? " less." : " longer.")
              : number(prev.volume) +
                " kg in " +
                duration(b.seconds) +
                " became " +
                number(current.volume) +
                " kg in " +
                duration(a.seconds) +
                "."}{" "}
          {info.compatible &&
            "Density is weight lifted per minute, including pauses."}
        </p>
        {best !== null && compatible.length > 0 && (
          <p>
            Highest density across these {compatible.length + 1} matching
            sessions through this date · {number(best)} kg/min
          </p>
        )}
        <div className="pair">
          {[b, a].map((x, i) => (
            <div key={i ? "later" : "earlier"}>
              <b>
                {i ? "Later" : "Earlier"} · {i ? current.full : prev.full}/
                {x.plan.n} full
              </b>
              <MiniMap d={x} />
            </div>
          ))}
        </div>
        <small>
          Green · full　 Amber · partial　 ╱ skipped　 – unattempted
        </small>
        <div className="compareGrid">
          <span>Measure</span>
          <span>Earlier</span>
          <span>Later</span>
          {[...modes, "Partial rounds"].map((m) => {
            const v = stats[m] || [prev.partial, current.partial, ""];
            return (
              <div key={m}>
                <span>{m}</span>
                {[0, 1].map((j) => (
                  <b key={j ? "later" : "earlier"}>
                    {m === "Elapsed"
                      ? duration(v[j] as number)
                      : number(v[j] as number) +
                        " " +
                        (m === "Reps" || m === "Full rounds" ? "" : v[2])}
                  </b>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
