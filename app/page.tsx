"use client";
import { useReducer, useState, useRef, useEffect } from "react";
import {
  Undo2,
  Redo2,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  X,
  Plus,
  Pencil,
  Clock3,
  LockKeyhole,
  List,
  Grid2X2,
  Check,
  Info,
  BookOpen,
  Menu,
  Download,
} from "lucide-react";
import {
  fresh,
  reducer,
  calculate,
  pattern,
  lifts as movements,
  local,
  timing,
  type Draft,
} from "../core";
import { Clock } from "./Clock";
import { AccountPanel, ExportPanel, useAccount } from "./connection";
import { Journal, vault } from "./journal";
import { caption } from "../contract";
import { Timer, Archive, ChartNoAxesCombined } from "lucide-react";
import { Tour, walkthrough } from "./Tour";
import { Bells } from "./Bells";
const seed = fresh(true, new Date(0), "sample");
const num = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const pad = (v: number) => String(v).padStart(2, "0");
const newDraft = (example: boolean) =>
  fresh(example, new Date(), crypto.randomUUID());
const titles = {
  menu: "ROUNDTRIP",
  help: "How it works",
  plan: "Your prescription",
  span: "Mark full rounds",
  time: "Session timing",
  reset: "Reset changes?",
  start: "Log my session",
  sample: "Return home?",
  round: "Round",
  sessions: "My sessions",
  clock: "Interval clock",
  connect: "Hevy connection",
  abc: "What’s ABC?",
};
type Sheet = keyof typeof titles;
function Field({
  name,
  value,
  min = 1,
  max,
  step = 1,
}: {
  name: string;
  value: number;
  min?: number;
  max: number;
  step?: number;
}) {
  return (
    <label>
      {name}
      <input
        name={name}
        type="number"
        inputMode={step === 1 ? "numeric" : "decimal"}
        defaultValue={value}
        min={min}
        max={max}
        step={step}
        required
      />
    </label>
  );
}
export default function Page() {
  const conn = useAccount();
  const space = conn.user.space || "guest";
  const mapKey = conn.user.mappingKey || "local";
  const [quick, auto] = useState("");
  const [bound, bind] = useState("guest");
  const [history, dispatch] = useReducer(reducer, {
    past: [],
    current: seed,
    future: [],
  });
  const [sheet, show] = useState<Sheet | null>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const [requested, view] = useState(false),
    [list, toggle] = useState(false),
    [index, select] = useState(19),
    [error, warn] = useState(""),
    [notice, say] = useState("");
  const [ending, stop] = useState(false);
  const [zone, setZone] = useState("");
  useEffect(() => {
    dispatch({ replace: newDraft(true) });
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, []);
  useEffect(() => {
    if (sheet) {
      warn("");
      stop(false);
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [sheet]);
  const [step, setStep] = useState<number | null>(null);
  const touring = step !== null;
  const d = touring ? walkthrough(step, history.current) : history.current,
    { plan: p, slots, example, mode } = d,
    counts = mode === "counts",
    blank = mode === "blank",
    i = Math.min(index, p.n - 1);
  function stage(n: number | null) {
    setStep(n);
    view(n === 3);
    toggle(false);
    select(n === 0 || n === 1 ? 9 : 19);
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() =>
      document
        .getElementById(n === null ? "start-tour" : "tour-next")
        ?.focus({ preventScroll: true }),
    );
  }
  function loadDraft(value: Draft) {
    setStep(null);
    bind(space);
    dispatch({ replace: value });
    select(0);
    show(null);
    view(value.confirmed);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  const recipe = pattern(p),
    { codes, labels, describe, short, full } = recipe,
    lifts = p.order,
    choices = [codes.length - 1, ...codes.slice(0, -1).map((_, j) => j)];
  const [latest, remember] = useState<Draft>();
  useEffect(() => {
    let live = true;
    if (!sheet) remember(undefined);
    if (!sheet)
      void vault(space, "read")
        .then((items) => {
          if (live)
            remember(items.find((x) => x.kind !== "draft")?.value.draft);
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [space, sheet]);

  const total = calculate(d),
    time = zone ? timing(d.end, d.seconds, Date.now()) : null;
  const weight = p.grams / 1000,
    proposals = slots.filter((c) => c === "?").length;
  const selected = slots[i],
    mapped =
      total?.series.map(
        (rows) => rows.findIndex((r) => r.round === i + 1) + 1,
      ) || [];
  const mapping = !mapped.some(Boolean)
    ? "No Hevy sets"
    : new Set(mapped).size === 1
      ? "Hevy set " + mapped[0] + " for each lift"
      : mapped.map((n, j) => short[j] + " " + (n || "–")).join(" · ");
  const remainder = p.n - d.counts.reduce((a, b) => a + b, 0) - d.unspecified;
  const orderNeeded = counts && total?.needsOrder && !d.unknown;
  const resolved = total && total.reps > 0 && !d.unknown && !total.needsOrder;
  const edit = (change: Partial<Draft>) => {
    if (touring) {
      dispatch({ edit: d });
      setStep(null);
    }
    dispatch({ edit: change });
    say("");
  };
  function close() {
    if (
      sheet === "clock" &&
      dialog.current?.querySelector('[data-active="true"]') &&
      !confirm("Stop this clock? Only opted-in checkpoints can be recovered.")
    )
      return;
    show(null);
  }
  function home() {
    // Only the example may be reset by navigation. Keep real drafts behind confirmation.
    if (!history.current.example) {
      show("sample");
      return;
    }
    if (history.past.length) {
      const { plan, end } = history.current;
      const original = { ...fresh(true, new Date(0), plan.id), end };
      if (JSON.stringify(history.current) !== JSON.stringify(original))
        dispatch({ edit: original });
    }
    close();
    setStep(null);
    toggle(false);
    select(19);
    view(false);
    say("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function switchView(next: boolean) {
    if (touring) {
      dispatch({ edit: d });
      setStep(null);
    }
    view(next);
    say("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function changeRound(c: string) {
    const next = slots.map((x, j) =>
      j === i ? c : ending && j > i ? "end" : j < i && x === "end" ? "?" : x,
    );
    view(false);
    edit({ slots: next, ...(ending ? { actual: false } : {}) });
    close();
  }
  function openRound(n: number) {
    select(n);
    show("round");
  }
  function confirmRounds() {
    edit({
      slots: counts ? slots : slots.map((c) => (c === "?" ? full : c)),
      confirmed: true,
    });
    switchView(true);
  }
  const review = !!(requested && !blank && resolved);
  const intro = example && !review;
  const previewFromHome = example && !history.past.length;
  const summary = total
    ? [
        total.miss
          ? total.miss +
            (total.miss === 1 ? " round skipped" : " rounds skipped")
          : "",
        total.partial
          ? total.partial +
            (total.partial === 1 ? " partial round" : " partial rounds")
          : "",
        total.tail
          ? total.tail +
            (total.tail === 1 ? " round unattempted" : " rounds unattempted")
          : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const title = recipe.title + " · " + p.n + " intervals";
  const description = caption(d);
  const text = [
    title,
    description,
    ...(time && d.actual
      ? [time.start + " — " + time.end]
      : ["Time unconfirmed"]),
    ...(total?.series.flatMap((rows, j) =>
      rows.length
        ? [
            "Double Kettlebell " + lifts[j] + " (Combined kg)",
            ...rows.map(
              (r, k) =>
                "Set " +
                (k + 1) +
                " · " +
                r.weight_kg +
                " kg × " +
                r.reps +
                (r.round ? " · Round " + r.round : ""),
            ),
          ]
        : [],
    ) || []),
  ].join("\n");
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        [
          (example ? "Guest example" : "Local session") +
            " · Hevy preview only\n" +
            text,
        ],
        { type: "text/plain" },
      ),
    );
    link.download =
      "roundtrip-" + (example ? "example" : d.end.slice(0, 10)) + ".txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  function addOutcome(c: string, all: boolean) {
    const left = d.counts.map(
      (n, j) => n - d.sequence.filter((v) => v === codes[j]).length,
    );
    const seq = [
      ...d.sequence,
      ...Array(all ? left[codes.findIndex((x) => x === c)] : 1).fill(c),
    ];
    const remaining = codes
      .slice(1)
      .flatMap((x, j) =>
        Array(d.counts[j + 1] - seq.filter((v) => v === x).length).fill(x),
      );
    edit({
      sequence: new Set(remaining).size === 1 ? [...seq, ...remaining] : seq,
    });
  }
  const timingButton = (
    <button
      type="button"
      className="link"
      aria-label="Edit session time"
      onClick={() => show("time")}
    >
      <Clock3 /> {Math.floor(d.seconds / 60)}m{" "}
      {d.seconds % 60 ? (d.seconds % 60) + "s " : ""}·{" "}
      {d.actual ? (example ? "Example time" : "Confirmed") : "Estimate"}{" "}
      <Pencil />
    </button>
  );
  return (
    <>
      <header>
        <div className="wrap bar">
          <button
            type="button"
            className="logo"
            aria-label="ROUNDTRIP home"
            title="Home"
            onClick={home}
          >
            <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
              <rect width="36" height="36" rx="10" fill="currentColor" />
              <path
                stroke="#d4f86b"
                strokeWidth="4"
                d="M7 10h10m2 0h10M7 18h22M7 26h6m2 0h6m2 0h6"
              />
            </svg>
            ROUNDTRIP
          </button>
          <nav aria-label="Main">
            <button type="button" onClick={home}>
              Home
            </button>
            <button type="button" onClick={() => show("help")}>
              How it works
            </button>
            <button type="button" onClick={() => show("sessions")}>
              My sessions
            </button>
            <button type="button" onClick={() => show("connect")}>
              {conn.user.username ? "My Hevy" : "Connect Hevy"}
            </button>
          </nav>
          <button
            type="button"
            className="menuTrigger"
            aria-haspopup="dialog"
            aria-label="Menu"
            onClick={() => show("menu")}
          >
            <Menu />
          </button>
          <button
            type="button"
            className="solid"
            onClick={() => show(example ? "start" : "sample")}
          >
            {example ? <Plus /> : <BookOpen />}
            {example ? "Log my session" : "Try the example"}
          </button>
        </div>
      </header>
      <main
        data-step={step ?? undefined}
        className={review ? "wrap reviewing" : "wrap"}
      >
        {conn.message && !sheet && (
          <p className="note" role="status">
            {conn.message}
          </p>
        )}
        {touring ? (
          <Tour step={step} stage={stage} draft={d} />
        ) : (
          <section className={intro ? "intro welcome" : "intro"}>
            <div>
              <div className="eyebrow">
                <span>{example ? "Guest example" : "Local draft"}</span>
                <button type="button" onClick={() => show("abc")}>
                  {recipe.title} <Info />
                </button>
              </div>
              <h1>
                {intro ? (
                  latest ? (
                    "Ready for another round"
                  ) : (
                    <>
                      Train in rounds<em>.</em> Keep every rep
                    </>
                  )
                ) : review ? (
                  "Hevy preview"
                ) : blank ? (
                  "How many rounds did you get?"
                ) : !total ? (
                  "Check your counts"
                ) : d.unknown ? (
                  "Incomplete draft"
                ) : !d.confirmed && !example ? (
                  counts ? (
                    "Your totals"
                  ) : (
                    "How did it go?"
                  )
                ) : (
                  total.full + " full round" + (total.full === 1 ? "" : "s")
                )}
                <em>
                  {blank || (!review && !example && !counts && !d.confirmed)
                    ? ""
                    : "."}
                </em>
              </h1>
              <p>
                {intro
                  ? latest
                    ? "Repeat your saved plan with fresh rounds, or explore the example below."
                    : "Log only what changed in your kettlebell workout. ROUNDTRIP turns your rounds into separate exercise histories in Hevy."
                  : review
                    ? "Check each lift before deciding what to send."
                    : blank
                      ? "Edit the plan below to customize your complex, then record only what changed."
                      : counts
                        ? "Positions unknown. Enter counts by the last rep completed."
                        : !d.confirmed && !example
                          ? "Select any round that changed, then confirm the rest."
                          : slots[9] === "000" &&
                              slots[19] === "211" &&
                              total?.full === 18 &&
                              p.n === 20
                            ? "You missed round 10 and stopped after one squat in round 20."
                            : proposals
                              ? proposals +
                                " rounds proposed as full. Check before confirming."
                              : summary || "Every round completed as planned."}
              </p>
            </div>
            <Bells weight={weight} />
          </section>
        )}
        {example && !review && !touring && (
          <div className="guide">
            {latest && (
              <button
                type="button"
                className="startTour"
                id="start-tour"
                onClick={() => stage(0)}
              >
                Walkthrough
              </button>
            )}
            {latest ? (
              <button
                type="button"
                onClick={() => {
                  const next = newDraft(false);
                  loadDraft({
                    ...next,
                    plan: { ...latest.plan, id: next.plan.id },
                    counts: pattern(latest.plan).codes.map(() => 0),
                    slots: Array(latest.plan.n).fill("?"),
                    seconds: latest.plan.n * latest.plan.interval,
                  });
                }}
              >
                Repeat last plan · {latest.plan.n} × {latest.plan.interval}s{" "}
                <ArrowRight />
              </button>
            ) : (
              <span>
                <button
                  type="button"
                  className="startTour"
                  id="start-tour"
                  onClick={() => stage(0)}
                >
                  <span aria-hidden="true">▶</span> Try the walkthrough
                </button>{" "}
                <span>
                  {total?.full} full {total?.full === 1 ? "round" : "rounds"}.{" "}
                  {slots[9] === "000" &&
                  slots[19] === "211" &&
                  p.n === 20 &&
                  total?.full === 18
                    ? "Round 10 was skipped. Round 20 ended after one squat."
                    : "Tap any round to change it."}
                </span>
              </span>
            )}
            <button
              className="customStart"
              type="button"
              onClick={() => {
                if (
                  (history.past.length || history.future.length) &&
                  !confirm(
                    "Start a custom complex and replace your example edits?",
                  )
                )
                  return;
                loadDraft(newDraft(false));
                show("plan");
              }}
            >
              <Plus /> Build a custom complex
            </button>
            <button type="button" onClick={() => show("sessions")}>
              <ChartNoAxesCombined />
              Compare sessions
            </button>
          </div>
        )}
        {!review && !counts && !blank && total && (
          <section
            className="transform"
            aria-label="How rounds become Hevy sets"
          >
            <div>
              <b>{p.n}</b> planned rounds
            </div>
            <ArrowRight />
            <button
              type="button"
              onClick={() => {
                const n = slots.findIndex(
                  (c, j) => j > i && c !== full && c !== "?",
                );
                openRound(
                  n >= 0
                    ? n
                    : Math.max(
                        0,
                        slots.findIndex((c) => c !== full && c !== "?"),
                      ),
                );
              }}
            >
              <b>{total.miss + total.partial + total.tail}</b>{" "}
              {total.miss + total.partial + total.tail === 1
                ? "exception"
                : "exceptions"}{" "}
              <Pencil />
            </button>
            <ArrowRight />
            <button
              type="button"
              disabled={!resolved}
              onClick={() => switchView(true)}
            >
              <b>{total.sets}</b> {proposals ? "proposed" : "Hevy"} sets
            </button>
            <div className="histories">
              <small>
                {total.series.filter((a) => a.length).length} movement histories
              </small>
              {total.series.map((rows, j) => (
                <button
                  type="button"
                  key={lifts[j]}
                  disabled={!resolved || !rows.length}
                  aria-label={
                    "Inspect " + short[j] + " history, " + rows.length + " sets"
                  }
                  onClick={() => {
                    switchView(true);
                    requestAnimationFrame(() =>
                      document.getElementById("history-" + j)?.focus(),
                    );
                  }}
                >
                  <span>
                    {short[j]} <b>{rows.length}</b>
                  </span>
                  <span className="spark" aria-hidden="true">
                    {slots.map((c, k) => (
                      <i
                        key={pad(k + 1)}
                        style={{
                          height:
                            ((c === "end" ? 0 : +(c === "?" ? full : c)[j]) /
                              p.prescribed[j]) *
                              100 +
                            "%",
                        }}
                      />
                    ))}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        {!touring && (
          <div className="tools">
            <button
              type="button"
              className="plan"
              aria-label="Edit plan"
              onClick={() => show("plan")}
            >
              <b>2 × {weight} kg</b> each <span> / </span>
              {p.n} × {p.interval}s <Pencil />
            </button>
            {blank && (
              <button
                type="button"
                className="outline"
                onClick={() => show("clock")}
              >
                <Timer />
                Guide intervals
              </button>
            )}
            {(!blank || history.future.length > 0) && (
              <div className="actions">
                {(["undo", "redo"] as const).map((a, j) => (
                  <button
                    type="button"
                    key={a}
                    aria-label={a}
                    title={a}
                    disabled={!(j ? history.future : history.past).length}
                    onClick={() => {
                      dispatch(a);
                      view(false);
                      say("");
                    }}
                  >
                    {j ? <Redo2 /> : <Undo2 />}
                  </button>
                ))}
                <button
                  type="button"
                  title="Reset"
                  aria-label="Reset"
                  onClick={() => show("reset")}
                >
                  <RotateCcw />
                </button>
              </div>
            )}
          </div>
        )}
        {blank ? (
          <article>
            <h2>How did it go?</h2>
            <p>{recipe.text}</p>
            {conn.user.map &&
              time &&
              (bound === "guest" || bound === space) && (
                <button
                  type="button"
                  className="solid"
                  disabled={conn.busy}
                  onClick={() => {
                    const next: Draft = {
                      ...d,
                      mode: "map",
                      confirmed: true,
                      actual: true,
                      slots: slots.map(() => full),
                    };
                    auto(JSON.stringify(next));
                    edit(next);
                    switchView(true);
                  }}
                >
                  Confirm all {p.n} rounds in {Math.floor(d.seconds / 60)}m{" "}
                  {d.seconds % 60}s ending {d.end.replace("T", " ")} & review
                </button>
              )}
            {[
              "All " + p.n + " complete",
              "A few changes",
              "I only know my totals",
            ].map((s, j) => (
              <button
                type="button"
                className="choice"
                key={s}
                onClick={() => {
                  edit({
                    mode: j === 2 ? "counts" : "map",
                    confirmed: j === 0,
                    slots: slots.map(() => (j === 0 ? full : "?")),
                  });
                  select(0);
                  switchView(!j);
                }}
              >
                {s}
                <ArrowRight />
              </button>
            ))}
          </article>
        ) : (
          <>
            {review && (
              <section className="receipt">
                <button
                  type="button"
                  className="link"
                  onClick={previewFromHome ? home : () => switchView(false)}
                >
                  <ArrowLeft />
                  Back to{" "}
                  {previewFromHome ? "home" : counts ? "totals" : "rounds"}
                </button>
                <h2>{title}</h2>
                <div className="seal">
                  {total?.sets} sets · {total?.reps} reps ·{" "}
                  {num(total?.volume || 0)} kg
                </div>
                <p>
                  {!d.confirmed && <b>Proposed · </b>}
                  {description}
                </p>
                <p>
                  {weight * 2} kg combined per simultaneous rep ·{" "}
                  {total?.series.filter((r) => r.length).length === 1
                    ? "Single lift"
                    : "Superset"}
                </p>
                {timingButton}
                <p>
                  {time
                    ? new Date(time.start).toLocaleString() +
                      " — " +
                      new Date(time.end).toLocaleString() +
                      " · " +
                      zone
                    : "Check your local finish time."}
                </p>
                {!d.confirmed && (
                  <button
                    type="button"
                    className="outline"
                    onClick={confirmRounds}
                  >
                    Confirm{" "}
                    {proposals
                      ? proposals + " proposed full rounds"
                      : "outcomes"}
                  </button>
                )}
                <p>
                  <LockKeyhole /> Private by request. Each lift keeps its own
                  history. Nothing is sent until you approve the exact workout.
                </p>
                <button
                  type="button"
                  className="solid"
                  disabled={!time || !d.actual || !d.confirmed}
                  onClick={download}
                >
                  <Download />
                  Download local preview
                </button>
                {bound !== "guest" && bound !== space ? (
                  <p role="alert">
                    Reconnect to the account that owns this draft before
                    exporting.
                  </p>
                ) : (
                  <ExportPanel
                    repeat={() => {
                      const x = newDraft(false);
                      loadDraft({
                        ...x,
                        plan: { ...p, id: x.plan.id },
                        counts: codes.map(() => 0),
                        slots: Array(p.n).fill("?"),
                        seconds: p.n * p.interval,
                      });
                    }}
                    quick={quick === JSON.stringify(d)}
                    key={JSON.stringify([d, conn.user.account, mapKey])}
                    d={d}
                    c={conn}
                    zone={zone}
                    connect={() => show("connect")}
                  />
                )}
                {(!time || !d.actual) && (
                  <p>Confirm your finish and duration to download.</p>
                )}
              </section>
            )}
            <article>
              <div className="bar top">
                <div className="tabs">
                  <button
                    type="button"
                    aria-pressed={!review}
                    onClick={() => switchView(false)}
                  >
                    {counts ? "Totals" : "Rounds"}
                  </button>
                  <button
                    type="button"
                    aria-pressed={review}
                    disabled={!resolved}
                    onClick={() => switchView(true)}
                  >
                    Hevy sets
                  </button>
                </div>
                <span className="key">{recipe.text}</span>
              </div>
              {review && total ? (
                <>
                  <div className="bar review">
                    <h2>{total.sets} normal sets</h2>
                    {!counts && (
                      <label>
                        Round{" "}
                        <select
                          value={i}
                          onChange={(e) => select(+e.target.value)}
                        >
                          {slots.map((_, j) => (
                            <option key={pad(j + 1)} value={j}>
                              {j + 1}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                  {!counts && (
                    <div className="readout">
                      <button type="button" onClick={() => openRound(i)}>
                        Round {i + 1} <Pencil />
                      </button>
                      {describe(selected)}
                      <b>{mapping}</b>
                    </div>
                  )}
                  {!counts && (
                    <div className="trace">
                      {total.series.map((rows, j) => {
                        const n = mapped[j];
                        return (
                          <div key={lifts[j]}>
                            <small>{short[j]}</small>
                            <strong>{n ? "Set " + n : "No set"}</strong>
                            {n
                              ? rows[n - 1].weight_kg +
                                " kg × " +
                                rows[n - 1].reps
                              : "—"}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="lifts">
                    {total.series.map((rows, j) =>
                      rows.length ? (
                        <details key={lifts[j]} open>
                          <summary id={"history-" + j}>
                            Double Kettlebell {lifts[j]} (Combined kg){" "}
                            <small>{rows.length} sets</small>
                          </summary>
                          {rows.map((r, k) => (
                            <div
                              className={
                                "row " + (r.round === i + 1 ? "hit" : "")
                              }
                              key={pad(k + 1)}
                            >
                              <span>Set {k + 1}</span>
                              <b>
                                {r.weight_kg} kg × {r.reps}
                              </b>
                              {r.round && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (r.round) select(r.round - 1);
                                    document
                                      .querySelector(".review")
                                      ?.scrollIntoView();
                                  }}
                                >
                                  Round {r.round}
                                </button>
                              )}
                            </div>
                          ))}
                        </details>
                      ) : null,
                    )}
                  </div>
                </>
              ) : counts ? (
                <>
                  <h2>Round totals</h2>
                  <div className="counts">
                    {choices.map((j) => (
                      <label key={j}>
                        {labels[j]}
                        <select
                          value={d.counts[j]}
                          onChange={(e) =>
                            edit({
                              counts: d.counts.map((v, k) =>
                                k === j ? +e.target.value : v,
                              ),
                              sequence: [],
                            })
                          }
                        >
                          {Array.from({ length: p.n + 1 }, (_, n) => (
                            <option key={pad(n)}>{n}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  <p>
                    {remainder < 0
                      ? "Over plan by " + -remainder + " rounds"
                      : remainder + " remaining · confirm as unattempted"}
                  </p>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={d.unknown}
                      onChange={(e) =>
                        edit({
                          unknown: e.target.checked,
                          unspecified: e.target.checked ? 1 : 0,
                        })
                      }
                    />
                    I don’t know the partial reps
                  </label>
                  {d.unknown && (
                    <>
                      <label>
                        Unknown partial rounds{" "}
                        <select
                          value={d.unspecified}
                          onChange={(e) =>
                            edit({ unspecified: +e.target.value })
                          }
                        >
                          {Array.from({ length: p.n }, (_, k) => (
                            <option key={pad(k + 1)}>{k + 1}</option>
                          ))}
                        </select>
                      </label>
                      <p>
                        Incomplete draft only. Exact sets require every partial
                        rep.
                      </p>
                    </>
                  )}
                  {!!d.sequence.length && !orderNeeded && (
                    <p>
                      Work order ·{" "}
                      {d.sequence
                        .map((c) => labels[codes.findIndex((v) => v === c)])
                        .join(" → ")}{" "}
                      <button
                        type="button"
                        onClick={() => edit({ sequence: [] })}
                      >
                        Change order
                      </button>
                    </p>
                  )}
                  {orderNeeded && (
                    <>
                      <h3>Which came first?</h3>
                      <p>
                        Different rep counts change set order. Choose the work
                        in sequence, leaving out misses. If unsure, keep a local
                        summary.
                      </p>
                      <p>
                        {d.sequence
                          .map((c) => labels[codes.findIndex((x) => x === c)])
                          .join(" → ")}
                      </p>
                      <div className="order">
                        {codes.map((c, j) =>
                          j &&
                          d.counts[j] >
                            d.sequence.filter((v) => v === c).length ? (
                            <span key={c}>
                              <button
                                type="button"
                                onClick={() => addOutcome(c, false)}
                              >
                                {labels[j]}
                              </button>
                              {d.counts[j] -
                                d.sequence.filter((v) => v === c).length >
                                1 && (
                                <button
                                  type="button"
                                  onClick={() => addOutcome(c, true)}
                                >
                                  All remaining · {labels[j]}
                                </button>
                              )}
                            </span>
                          ) : null,
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            edit({ sequence: [] });
                            say(
                              "Order unknown. Preview blocked until the order is resolved.",
                            );
                          }}
                        >
                          I don’t know
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <div className="bar maphead">
                    <h2>Round Map</h2>
                    <button type="button" onClick={() => toggle(!list)}>
                      {list ? <Grid2X2 /> : <List />}
                      {list ? "Grid" : "List"}
                    </button>
                  </div>
                  <div className={list ? "grid list" : "grid"}>
                    {slots.map((c, j) => (
                      <button
                        type="button"
                        aria-pressed={j === i}
                        key={pad(j + 1)}
                        className={
                          "cell " +
                          (j === i ? "active " : "") +
                          (c === "000"
                            ? "miss"
                            : c === "end"
                              ? "ended"
                              : c === "?"
                                ? "proposed"
                                : c === full
                                  ? ""
                                  : "partial")
                        }
                        aria-label={
                          "Round " +
                          (j + 1) +
                          ", " +
                          (c === full
                            ? "full "
                            : c !== "?" && c !== "end" && c !== "000"
                              ? "partial "
                              : "") +
                          describe(c)
                        }
                        onFocus={() => select(j)}
                        onClick={() => openRound(j)}
                        onKeyDown={(e) => {
                          const grid = e.currentTarget.parentElement;
                          if (!grid) return;
                          const step = list
                            ? 1
                            : getComputedStyle(grid).gridTemplateColumns.split(
                                " ",
                              ).length;
                          const delta: Record<string, number> = {
                            ArrowRight: 1,
                            ArrowLeft: -1,
                            ArrowUp: -step,
                            ArrowDown: step,
                          };
                          if (delta[e.key]) {
                            e.preventDefault();
                            (
                              grid.children[j + delta[e.key]] as HTMLElement
                            )?.focus();
                          }
                        }}
                      >
                        <b>{pad(j + 1)}</b>
                        {list ? (
                          <span>{describe(c)}</span>
                        ) : c === "end" ? (
                          <span>—</span>
                        ) : (
                          c !== "000" &&
                          p.prescribed.map((n, k) => (
                            <span key={lifts[k]}>
                              {Array.from({ length: n }, (_, x) => (
                                <i
                                  key={pad(x + 1)}
                                  className={
                                    x < +(c === "?" ? full : c)[k] ? "on" : ""
                                  }
                                />
                              ))}
                            </span>
                          ))
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="readout">
                    <button type="button" onClick={() => openRound(i)}>
                      Round {i + 1} <Pencil />
                    </button>
                    <span>{describe(selected)}</span>
                    <button
                      type="button"
                      className="mapping"
                      disabled={!resolved}
                      onClick={() => switchView(true)}
                    >
                      {mapping} <ArrowRight />
                    </button>
                  </div>
                </>
              )}
            </article>

            <section className={"stats " + (!review && resolved ? "dock" : "")}>
              <div role="status">
                {total &&
                  !d.unknown &&
                  [
                    ["Sets", total.sets],
                    ["Reps", total.reps],
                    ["Volume", total.volume],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <small>{k}</small>
                      <strong>
                        {num(+v)}
                        {k === "Volume" ? " kg" : ""}
                      </strong>
                    </div>
                  ))}
              </div>
              {review ? (
                <button
                  type="button"
                  className="solid"
                  onClick={() => switchView(false)}
                >
                  <ArrowLeft />
                  Edit rounds
                </button>
              ) : (
                <button
                  type="button"
                  className="solid"
                  disabled={!resolved}
                  onClick={() =>
                    d.confirmed ? switchView(true) : confirmRounds()
                  }
                >
                  {d.confirmed
                    ? "Review Hevy sets"
                    : counts
                      ? "Confirm totals & review"
                      : proposals
                        ? "Confirm " + proposals + " other rounds full"
                        : "Confirm rounds"}{" "}
                  <ArrowRight />
                </button>
              )}
            </section>
            {!review && !counts && (
              <div className="bar">
                <button
                  type="button"
                  className="link"
                  onClick={() => show("span")}
                >
                  Mark a completed span
                </button>
                {timingButton}
              </div>
            )}
            {!review && counts && timingButton}
            {total && !total.reps && !d.unknown && (
              <p>At least one rep is required for a set preview.</p>
            )}
            {!d.confirmed && !review && (
              <p className="muted">
                {counts
                  ? "Confirm the counts and remainder before review."
                  : proposals +
                    " proposed full · " +
                    (summary || "check the plan before confirming")}
              </p>
            )}
          </>
        )}
        <footer>
          <button type="button" onClick={() => show("sessions")}>
            <Archive />
            {example ? "Keep this plan" : "Save on device"}
          </button>
          <a href="/privacy" target="_blank" rel="noreferrer">
            Privacy
          </a>
          <span>
            {example ? "Guest example" : "Local draft"} · Save locally before
            reloading.
          </span>
          <button type="button" onClick={() => show("abc")}>
            {recipe.abc ? "What’s ABC?" : "About this complex"}
          </button>
        </footer>
        {notice && <p role="status">{notice}</p>}
      </main>
      <dialog
        ref={dialog}
        aria-labelledby="heading"
        className={sheet || ""}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget || e.button !== 0) return;
          // The dialog receives both backdrop and native scrollbar presses.
          const { left, right, top, bottom } =
            e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < left ||
            e.clientX >= right ||
            e.clientY < top ||
            e.clientY >= bottom
          )
            close();
        }}
      >
        <section>
          <div className="bar">
            <h2 id="heading">
              {sheet === "abc" && !recipe.abc
                ? "Your complex"
                : sheet && titles[sheet]}
              {sheet === "round" ? " " + (i + 1) : ""}
            </h2>
            <button type="button" aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
          {sheet === "menu" && (
            <>
              <button type="button" className="option" onClick={home}>
                Home <ArrowRight />
              </button>
              {(["help", "sessions", "connect"] as const).map((k) => (
                <button
                  type="button"
                  className="option"
                  key={k}
                  onClick={() => show(k)}
                >
                  {k === "connect"
                    ? conn.user.username
                      ? "My Hevy"
                      : "Connect Hevy"
                    : titles[k]}
                  <ArrowRight />
                </button>
              ))}
            </>
          )}
          {sheet === "round" && (
            <>
              <div className="exception">
                <small>{describe(selected)}</small>
                {short.map((name, k) => (
                  <div key={name}>
                    <b>{name}</b>
                    <span>
                      {selected === "end"
                        ? "Unattempted"
                        : selected === "?"
                          ? "Proposed"
                          : +selected[k]
                            ? selected[k] +
                              " of " +
                              p.prescribed[k] +
                              " · Set " +
                              mapped[k]
                            : "Omitted"}
                    </span>
                  </div>
                ))}
              </div>
              <p>
                Choose the last rep completed. Numbers follow{" "}
                {short.join(" / ")}.
              </p>
              {choices.map((j) => (
                <button
                  type="button"
                  key={j}
                  className="option"
                  aria-pressed={selected === codes[j]}
                  onClick={() => changeRound(codes[j])}
                >
                  {labels[j]} <small>{codes[j].split("").join(" / ")}</small>
                  {selected === codes[j] && <Check />}
                </button>
              ))}
              {i < p.n - 1 && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={ending}
                    onChange={(e) => stop(e.target.checked)}
                  />
                  Ended after this round
                </label>
              )}
              {ending && (
                <p>
                  Choosing an outcome replaces all later rounds with
                  unattempted. Update the finish time in review.
                </p>
              )}
            </>
          )}
          {sheet === "plan" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  n = Number(f.get("Intervals")),
                  interval = Number(f.get("Seconds")),
                  grams = Number(f.get("kg per bell")) * 1000;
                if (n < p.n && !blank && !f.has("cut"))
                  return warn(
                    "Shortening can remove rounds. Check the box below to continue.",
                  );
                if (counts && n < p.n - remainder)
                  return warn("Reduce your entered counts first.");
                const order =
                  blank && f.get("order") === "squat"
                    ? [movements[0], movements[2], movements[1]]
                    : blank
                      ? movements
                      : p.order;
                const prescribed = blank
                  ? (order.map((x) => Number(f.get(x))) as [
                      number,
                      number,
                      number,
                    ])
                  : p.prescribed;
                const nextPlan = {
                  ...p,
                  n,
                  interval,
                  grams,
                  revision: p.revision + 1,
                  order,
                  prescribed,
                };
                const next = slots.slice(0, n);
                while (next.length < n)
                  next.push(next.at(-1) === "end" ? "end" : "?");
                edit({
                  plan: nextPlan,
                  ...(blank
                    ? { counts: pattern(nextPlan).codes.map(() => 0) }
                    : {}),
                  slots: next,
                  seconds: n * interval,
                  actual: false,
                });
                close();
                switchView(false);
              }}
            >
              <p>
                Two equal bells. Each simultaneous lift counts as one rep at
                their combined weight.
              </p>
              {blank ? (
                <fieldset className="builder">
                  <legend>Double kettlebell complex</legend>
                  <label>
                    Movement order
                    <select
                      name="order"
                      defaultValue={
                        p.order[1] === movements[1] ? "press" : "squat"
                      }
                    >
                      <option value="press">Clean → Press → Squat</option>
                      <option value="squat">Clean → Squat → Press</option>
                    </select>
                  </label>
                  <div>
                    {movements.map((m, j) => (
                      <label key={m}>
                        {["Cleans", "Strict presses", "Front squats"][j]}
                        <select
                          name={m}
                          defaultValue={p.prescribed[p.order.indexOf(m)]}
                        >
                          {[1, 2, 3].map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  <small>
                    ABC starts at 2 cleans, 1 press and 3 squats. Keep your
                    version in My sessions before training.
                  </small>
                </fieldset>
              ) : (
                <p>
                  {recipe.text}. Start a blank session to change the complex.
                </p>
              )}
              <Field
                name="kg per bell"
                value={weight}
                min={0.5}
                max={999.5}
                step={0.5}
              />
              <div className="pair">
                <Field name="Intervals" value={p.n} max={30} />
                <Field name="Seconds" value={p.interval} max={2880} />
              </div>
              <div className="presets">
                Interval presets{" "}
                {[60, 75, 90].map((s) => (
                  <button
                    type="button"
                    key={s}
                    onClick={(e) => {
                      const field =
                        e.currentTarget.form?.elements.namedItem("Seconds");
                      if (field instanceof HTMLInputElement)
                        field.value = String(s);
                    }}
                  >
                    {s} s
                  </button>
                ))}
              </div>
              <p>
                One attempt per interval. This version supports up to 30
                intervals. Changes reset the duration estimate.
              </p>
              {!blank && (
                <label className="check">
                  <input type="checkbox" name="cut" />
                  Allow shortening and removing later rounds
                </label>
              )}
              <button type="submit" className="solid">
                Apply plan
              </button>
            </form>
          )}
          {sheet === "span" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  a = Number(f.get("From")),
                  b = Number(f.get("Through"));
                if (a > b) return warn("Start before the last round.");
                edit({
                  slots: slots.map((c, j) =>
                    j + 1 >= a && j + 1 <= b
                      ? full
                      : j < b && c === "end"
                        ? "?"
                        : c,
                  ),
                });
                close();
              }}
            >
              <p>Replace every outcome in this range with a full round.</p>
              <div className="pair">
                <Field name="From" value={1} max={p.n} />
                <Field name="Through" value={i + 1} max={p.n} />
              </div>
              <button type="submit" className="solid">
                Mark full
              </button>
            </form>
          )}
          {sheet === "time" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  end = String(f.get("end")),
                  seconds =
                    60 * Number(f.get("Minutes")) + Number(f.get("Seconds"));
                if (!timing(end, seconds, Date.now()))
                  return warn(
                    "Use a past, unambiguous local time and a duration above zero, up to 24 hours.",
                  );
                edit({ end, seconds, actual: true, confirmed: d.confirmed });
                close();
              }}
            >
              <label>
                Finished · {zone}
                <input
                  required
                  type="datetime-local"
                  name="end"
                  defaultValue={d.end}
                  max={local(new Date())}
                />
              </label>
              <p>Elapsed time including pauses</p>
              <div className="pair">
                <Field
                  name="Minutes"
                  min={0}
                  max={1440}
                  value={Math.floor(d.seconds / 60)}
                />
                <Field name="Seconds" min={0} max={59} value={d.seconds % 60} />
              </div>
              <button type="submit" className="solid">
                Confirm time
              </button>
            </form>
          )}
          {(sheet === "start" || sheet === "sample" || sheet === "reset") && (
            <>
              <p>
                {sheet === "reset"
                  ? "Restore the starting plan and outcomes. You can undo this."
                  : sheet === "sample"
                    ? "Going home opens the guest example and discards unsaved changes. Close this panel to keep editing or save your draft in My sessions."
                    : "Replace the current session? Save any changes in My sessions first."}
              </p>
              <button
                type="button"
                className="solid"
                onClick={() => {
                  const next = newDraft(
                    sheet === "reset" ? example : sheet === "sample",
                  );
                  setStep(null);
                  if (sheet === "reset") edit(next);
                  else {
                    bind(space);
                    dispatch({ replace: next });
                  }
                  toggle(false);
                  say("");
                  select(next.example ? 19 : 0);
                  close();
                  view(false);
                  window.scrollTo({ top: 0, behavior: "instant" });
                }}
              >
                {sheet === "start"
                  ? "Start blank"
                  : sheet === "reset"
                    ? "Reset draft"
                    : "Return home"}
              </button>
            </>
          )}
          {sheet === "abc" && !recipe.abc && (
            <p>
              Your plan uses {recipe.text} in that order. Each paired repetition
              counts once at the combined load.
            </p>
          )}
          {sheet === "abc" && recipe.abc && (
            <p>
              The Armor Building Complex uses two equal kettlebells. One round
              is two double cleans, one strict overhead press and three front
              squats, in order without setting the bells down. A pair lifted
              together counts once.
            </p>
          )}
          {sheet === "help" && (
            <>
              <p>
                Use the example or start a blank session. Adjust the bell weight
                and interval plan, then record only what changed.
              </p>
              <p>
                Each row of ticks represents a lift. Open ticks are unfinished
                reps. A slash means missed, a dash means unattempted. Dotted
                borders mark proposed rounds.
              </p>
              <p>
                Tap a round to edit it. Use arrow keys to explore, Enter to edit
                and Escape to cancel. Hevy numbers sets separately for each
                lift.
              </p>
            </>
          )}
          {sheet === "clock" && (
            <Clock d={d} finish={loadDraft} space={space} />
          )}
          {sheet === "sessions" &&
            (bound !== "guest" && bound !== space && !example ? (
              <p>
                Reconnect to the original account to open these sessions, or try
                the example.
              </p>
            ) : (
              <Journal
                key={space}
                d={d}
                mapping={mapKey}
                space={space}
                zone={zone}
                load={loadDraft}
              />
            ))}
          {sheet === "connect" && (
            <AccountPanel
              key={conn.user.account || "off"}
              c={conn}
              clearLocal={async () => {
                await vault(space, "clear");
                sessionStorage.removeItem("roundtrip-clock:" + space);
                if (bound === space) {
                  setStep(null);
                  bind("guest");
                  dispatch({ replace: newDraft(true) });
                  view(false);
                }
              }}
            />
          )}
          {error && <p role="alert">{error}</p>}
        </section>
      </dialog>
    </>
  );
}
