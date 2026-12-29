import { ArrowRight, RotateCcw, X, ArrowLeft } from "lucide-react";
import { calculate, fresh, type Draft } from "../core";

export function walkthrough(step: number, source: Draft): Draft {
  const base = fresh(true, new Date(0), source.plan.id);
  base.end = source.end;
  if (step < 1) base.slots[9] = "213";
  if (step < 2) base.slots[19] = "213";
  return base;
}

const steps = [
  [
    "Start with 20 full rounds",
    "Two cleans, one press, three squats. Imagine you missed the tenth round.",
    "Skip round 10",
  ],
  [
    "Round 10 skipped",
    "Each lift lost one set. Now end round 20 after one squat.",
    "Stop after one squat",
  ],
  [
    "Two fewer reps, same sets",
    "Round 20 still counts as a squat set. Only the two missing squats come off.",
    "Trace round 20",
  ],
  [
    "Round 20 becomes set 19",
    "The missed round adds no sets. Change the round selector to trace any interval across all three lifts.",
    "Replay",
  ],
];
export function Tour({
  step,
  stage,
  draft,
}: {
  step: number;
  stage: (n: number | null) => void;
  draft: Draft;
}) {
  const [title, detail, next] = steps[step];
  const current = calculate(draft);
  const before = calculate(walkthrough(Math.max(0, step - 1), draft));
  if (!current || !before) return null;
  return (
    <section className="tour" aria-label="Interactive walkthrough">
      <div className="tourNav">
        <b>Walkthrough · {step + 1} of 4</b>
        <span className="meter" aria-hidden="true">
          {steps.map(([name], i) => (
            <i key={name} data-lit={i <= step} />
          ))}
        </span>
        <button
          type="button"
          aria-label="Replay walkthrough"
          onClick={() => stage(0)}
        >
          <RotateCcw />
        </button>
        <button type="button" onClick={() => stage(null)}>
          Exit <X />
        </button>
      </div>
      <div className="tourLead">
        <div aria-live="polite" aria-atomic="true">
          <h1>
            {title}
            <em>.</em>
          </h1>
          <p>{detail}</p>
        </div>
        <div className="tourButtons">
          <button
            type="button"
            aria-label="Previous step"
            disabled={!step}
            onClick={() => stage(step - 1)}
          >
            <ArrowLeft />
          </button>
          <button
            type="button"
            className="solid"
            id="tour-next"
            onClick={() => stage((step + 1) % 4)}
          >
            {next}
            {step === 3 ? <RotateCcw /> : <ArrowRight />}
          </button>
        </div>
      </div>
      <div className="tourTotals" role="status" aria-atomic="true">
        {(["sets", "reps", "volume"] as const).map((field) => {
          const delta = before[field] - current[field];
          return (
            <div key={field}>
              <span>{field === "volume" ? "Load moved" : field}</span>
              <strong key={current[field]}>
                {current[field].toLocaleString("en-US")}
                {field === "volume" ? " kg" : ""}
              </strong>
              {step > 0 && step < 3 && (
                <small key={step}>
                  {delta
                    ? "−" + delta + (field === "volume" ? " kg" : "")
                    : "Unchanged"}
                </small>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
