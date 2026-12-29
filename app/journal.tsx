import { useEffect, useEffectEvent, useState } from "react";
import { z } from "zod";
import { pattern, fresh, calculate, local, type Draft } from "../core";
import { Progress } from "./Progress";
import { stampSchema } from "../contract";
import { ArrowRight, Trash2 } from "lucide-react";
const record = z.object({
  v: z.literal(1),
  kind: z.enum(["draft", "session", "plan"]),
  mapping: z.string(),
  saved: z.number(),
  value: stampSchema,
});
export type Entry = z.infer<typeof record>;
export async function vault(
  space: string,
  action: "read" | "put" | "remove" | "clear",
  key = "",
  entry?: Entry,
): Promise<Entry[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("roundtrip-local", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("journal");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  try {
    return await new Promise<Entry[]>((resolve, reject) => {
      const tx = db.transaction(
          "journal",
          action === "read" ? "readonly" : "readwrite",
        ),
        table = tx.objectStore("journal");
      const prefix = space + ":",
        range = IDBKeyRange.bound(prefix, prefix + "\uffff");
      if (action === "clear") table.delete(range);
      if (action === "remove") table.delete(prefix + key);
      if (action === "put") table.put(record.parse(entry), prefix + key);
      const req = table.getAll(range);
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        const out = req.result.map((x) => record.safeParse(x));
        if (out.some((r) => !r.success))
          return reject(Error("Unreadable local record"));
        resolve(
          out
            .flatMap((x) => (x.success ? [x.data] : []))
            .sort((a, b) => b.saved - a.saved),
        );
      };
    });
  } finally {
    db.close();
  }
}
export function Journal({
  space,
  mapping,
  d,
  load,
  zone,
}: {
  space: string;
  mapping: string;
  d: Draft;
  load: (draft: Draft) => void;
  zone: string;
}) {
  const [progressOpen, expand] = useState(d.example);
  const [entries, set] = useState<Entry[]>([]),
    [message, say] = useState("Loading device records…");
  const key = (x: Entry) => x.kind + ":" + x.value.draft.plan.id;
  async function sync(
    action: "read" | "put" | "remove" | "clear",
    entry?: Entry,
  ) {
    try {
      const items = await vault(space, action, entry ? key(entry) : "", entry);
      set(items);
      say(
        action === "put"
          ? "Kept on this device."
          : items.length
            ? ""
            : "No records saved here yet. Keep a plan to repeat it with blank rounds.",
      );
    } catch {
      say(
        "Storage is unavailable or a record is invalid. Check browser storage or clear this collection.",
      );
    }
  }
  const [resume, offer] = useState<Draft>();
  const initial = useEffectEvent(() => {
    try {
      const info = JSON.parse(
        sessionStorage.getItem("roundtrip-clock:" + space) || "null",
      );
      if (info) {
        const [n, grams, interval] = info.plan.split(",").map(Number);
        const x = fresh(false, new Date(), crypto.randomUUID());
        if (n > 0 && n <= 30 && Number.isInteger(n)) {
          const [digits, names] = info.recipe?.split(":") || [
            "213",
            x.plan.order.join(","),
          ];
          const plan = {
            ...x.plan,
            n,
            grams,
            interval,
            order: names.split(","),
            prescribed: digits.split("").map(Number),
          };
          const result = stampSchema.safeParse({
            zone,
            draft: {
              ...x,
              seconds: n * interval,
              plan,
              counts: pattern(plan).codes.map(() => 0),
              slots: Array(n).fill("?"),
            },
          });
          if (result.success) offer(result.data.draft);
        }
      }
    } catch {}
    return sync("read");
  });
  useEffect(() => {
    void initial();
  }, []);
  const keep = (kind: Entry["kind"]) => {
    let draft = d;
    if (kind === "plan")
      draft = {
        ...fresh(false, new Date(), d.plan.id),
        plan: d.plan,
        counts: pattern(d.plan).codes.map(() => 0),
        slots: Array(d.plan.n).fill("?"),
        seconds: d.plan.interval * d.plan.n,
      };
    if (
      kind === "session" &&
      entries.some(
        (e) => e.kind === "session" && e.value.draft.plan.id === draft.plan.id,
      ) &&
      !confirm("Replace this device copy with the current corrections?")
    )
      return;
    const parsed = stampSchema.safeParse({
      zone,
      draft: { ...draft, example: false },
    });
    if (!parsed.success) {
      say("Check the plan and time before saving.");
      return;
    }
    void sync("put", {
      v: 1,
      kind,
      mapping,
      saved: Date.now(),
      value: parsed.data,
    });
  };
  return (
    <div className="journal">
      <p>
        {space === "guest"
          ? "Guest collection"
          : "Connected account collection"}{" "}
        · Stored only in this browser until removed. Anyone with browser access
        could read it. Closing without saving loses changes.
      </p>
      {resume && (
        <div className="note">
          <p>
            Interrupted clock · {resume.plan.n} intervals. Restore the plan,
            then select Guide intervals.
          </p>
          <button
            className="outline"
            type="button"
            onClick={() => {
              if (
                d.example ||
                confirm("Replace this draft with the clock plan?")
              )
                load(resume);
            }}
          >
            Restore clock plan
          </button>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem("roundtrip-clock:" + space);
              offer(undefined);
            }}
          >
            Discard checkpoint
          </button>
        </div>
      )}
      <div className="bar">
        <button
          type="button"
          aria-expanded={progressOpen}
          className="solid"
          onClick={() => expand(!progressOpen)}
        >
          {progressOpen ? "Hide progression" : "Explore progression"}
        </button>
        <button type="button" className="outline" onClick={() => keep("plan")}>
          Keep plan
        </button>
        {!d.example && (
          <button
            type="button"
            className="outline"
            onClick={() => keep("draft")}
          >
            Save draft
          </button>
        )}
        {!d.example && d.actual && d.confirmed && !!calculate(d)?.reps && (
          <button
            type="button"
            className="solid"
            onClick={() => keep("session")}
          >
            Keep session locally
          </button>
        )}
      </div>
      <p role="status">{message}</p>
      {progressOpen && (
        <Progress d={d} items={entries} mapping={mapping} zone={zone} />
      )}
      {entries.map((e) => {
        const x = e.value.draft;
        return (
          <div key={key(e)} className="journalRow">
            <small>
              {e.kind} ·{" "}
              {e.kind === "plan"
                ? x.plan.interval + " s"
                : x.end.replace("T", " ")}
            </small>
            <h3>
              {x.plan.n} rounds · 2 × {x.plan.grams / 1000} kg
            </h3>
            <p>{pattern(x.plan).text}</p>
            {e.kind !== "plan" && (
              <button
                type="button"
                className="outline"
                onClick={() => {
                  if (
                    confirm(
                      "Open this local copy in place of the current draft?",
                    )
                  )
                    load({ ...x, actual: x.actual && e.value.zone === zone });
                }}
              >
                Open
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (
                  !d.example &&
                  !confirm(
                    "Start this plan with blank outcomes instead of the current draft?",
                  )
                )
                  return;
                const blank = fresh(false, new Date(), crypto.randomUUID());
                load({
                  ...blank,
                  plan: { ...x.plan, id: blank.plan.id },
                  counts: pattern(x.plan).codes.map(() => 0),
                  slots: Array(x.plan.n).fill("?"),
                  seconds: x.plan.interval * x.plan.n,
                  end: local(new Date()),
                });
              }}
            >
              Repeat <ArrowRight />
            </button>
            <button
              type="button"
              aria-label={"Remove " + e.kind + " " + x.end}
              onClick={() => {
                if (confirm("Remove this device copy?")) void sync("remove", e);
              }}
            >
              <Trash2 />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => {
          if (
            confirm(
              "Clear all plans, sessions and drafts in this local collection?",
            )
          ) {
            sessionStorage.removeItem("roundtrip-clock:" + space);
            offer(undefined);
            void sync("clear");
          }
        }}
      >
        Clear this collection
      </button>
    </div>
  );
}
