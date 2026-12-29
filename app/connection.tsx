import { useState, useEffect, useRef, useEffectEvent } from "react";
import { expected } from "../contract";
import type { Draft } from "../core";
import type { Template, Workout } from "../server/export";
import { LockKeyhole, CheckCircle2, RefreshCw } from "lucide-react";
type Account = {
  ready: boolean;
  mappingKey?: string;
  account?: string;
  username?: string;
  space?: string;
  expires?: number;
  map?: Template[];
  create?: boolean;
};
type Payload = Account &
  Receipt & { options: Template[]; records: Receipt[]; url?: string };
type Receipt = {
  state: string;
  visibility?: string;
  workout: Workout;
  ref: string;
  key: string;
  ticket?: string;
  near?: boolean;
  map: Template[];
};
export type Connection = ReturnType<typeof useAccount>;
class NoDispatch extends Error {}
async function request(op: string, account?: string, params: object = {}) {
  const response = await fetch("/bridge", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Roundtrip": "1" },
    body: JSON.stringify({ op, account, ...params }),
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
  });
  if (response.status === 404 && op === "status") return { ready: false };
  const result = await response.json();
  if (result.ready === false && op !== "status") {
    throw Error(
      "The connection is unavailable. Check receipts after reconnecting.",
    );
  }
  if (!response.ok && result.unsent === true)
    throw new NoDispatch(result.error);
  if (!response.ok)
    throw Error(result.error || "Check the connection and try again.");
  return result;
}
export function useAccount() {
  const [user, set] = useState<Account>({ ready: false }),
    [message, tell] = useState(""),
    [busy, wait] = useState(false);
  const lock = useRef(false);
  async function run(
    op: string,
    body: object = {},
    done?: (r: Payload) => void,
  ) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    tell("");
    try {
      const r = await request(op, user.account, body);
      if (op === "connect") {
        if (!r.url) throw Error("Connection unavailable.");
      } else if (["status", "disconnect", "clear"].includes(op)) {
        set(r);
      } else if (op === "map")
        set({ ...user, map: r.map, mappingKey: r.mappingKey });
      done?.(r);
    } catch (e) {
      if (
        e instanceof Error &&
        /expired\. Reconnect|Reconnect to the same|Connection changed/.test(
          e.message,
        )
      )
        set({ ready: true });
      tell(
        (op === "save" && !(e instanceof NoDispatch)
          ? "Delivery uncertain. Check receipts before continuing. "
          : e instanceof NoDispatch
            ? "No workout sent in this attempt. "
            : "") +
          (e instanceof Error ? e.message : "Connection unavailable."),
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const init = useEffectEvent(() => run("status"));
  useEffect(() => {
    void init();
    const messages = new Map([
      ["declined", "Hevy reported that access was declined."],
      [
        "session",
        "The sign-in cookie was missing or the callback address changed. Use the same browser and allow cookies.",
      ],
      [
        "stale",
        "This sign-in link expired, was replaced or could not be verified. Use only the newest link within three minutes.",
      ],
      [
        "client",
        "Hevy rejected the app credentials. The operator needs to check the registered client ID and secret.",
      ],
      ["grant", "Hevy rejected the one-time code. Use a fresh link."],
      [
        "limited",
        "Hevy is limiting requests. Wait a few minutes before trying again.",
      ],
      ["provider", "Hevy could not complete authorization. Try again later."],
      [
        "network",
        "ROUNDTRIP could not reach Hevy to finish signing in. Check the server connection.",
      ],
      [
        "exchange",
        "Hevy rejected the sign-in exchange. If it happens again, ask the operator to check the app settings.",
      ],
      [
        "response",
        "ROUNDTRIP could not verify Hevy’s response. Contact the operator.",
      ],
      [
        "account",
        "This private build is restricted to the designated test account. Check which account is signed in on Hevy.",
      ],
      [
        "storage",
        "ROUNDTRIP could not store the session. Ask the operator to check local storage.",
      ],
    ]);
    const result = location.hash.slice(1);
    const failure = messages.get(result);
    if (failure || result === "connected") {
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
      tell(
        failure
          ? failure +
              " Return to the original tab and use Connect Hevy to start again."
          : "Authorization returned. Refresh the connection in the original tab.",
      );
    }
  }, []);
  return { user, message, busy, run, tell };
}
function Feedback({ c }: { c: Connection }) {
  return (
    <p role="status">{c.busy ? "Checking with the server…" : c.message}</p>
  );
}
function Result({
  r,
  c,
  update,
}: {
  r: Receipt;
  c: Connection;
  update: (v: Receipt) => void;
}) {
  const ok = ["matched", "pending", "verifying"].includes(r.state);
  const issues: Record<string, string> = {
    rejected:
      "Hevy rejected the workout. Nothing was saved. Check the plan and start a corrected session.",
    duplicate:
      "A workout already has this reference. No second copy was sent. Check again to compare the existing record.",
    public:
      "Hevy reports public visibility. Open the workout in Hevy and set visibility to Only you immediately.",
    history: "Movement history differs. Inspect the exercise histories.",
    sets: "The saved repetitions or weights differ.",
    details: "The title, description or time differs.",
    mapping: "Exercise order, grouping or notes differ.",
    multiple: "Multiple records match this reference. Check Hevy manually.",
    uncertain:
      "Delivery uncertain. Refresh Hevy and check again. This session is locked against repeat writes.",
  };
  const heading: Record<string, string> = {
    uncertain: "Did it reach Hevy?",
    rejected: "Workout not saved",
    duplicate: "Existing workout found",
    multiple: "Multiple matches found",
    public: "Visibility warning",
  };
  return (
    <div
      className={
        "result " +
        (ok ? (r.state === "matched" ? "verified" : "waiting") : "attention")
      }
      role="status"
    >
      <h3>
        {ok ? (
          <>
            <CheckCircle2 />{" "}
            {r.state === "matched"
              ? "Saved to Hevy"
              : "Saved · verification pending"}
          </>
        ) : (
          heading[r.state] || "Record differs from your preview"
        )}
      </h3>
      <p>
        {r.workout.title} · {new Date(r.workout.end_time).toLocaleString()} · RT{" "}
        {r.ref}
      </p>
      <p>
        {ok
          ? (r.state === "matched"
              ? "History checked"
              : r.state === "verifying"
                ? "Workout verification pending. Check again without resending"
                : "History pending. Check again without resending") +
            " · " +
            (r.visibility === "private"
              ? "Private verified"
              : "Private requested. Confirm Only you in Hevy.")
          : issues[r.state]}
      </p>
      {r.state !== "rejected" && (
        <>
          <p>
            Open Hevy → Profile → Workouts and find this date. Refresh if the
            workout is delayed.
          </p>
          <button
            type="button"
            className="outline"
            disabled={c.busy}
            onClick={() => c.run("check", { key: r.key }, update)}
          >
            <RefreshCw />
            Check again
          </button>
        </>
      )}
    </div>
  );
}
export function AccountPanel({
  c,
  clearLocal,
}: {
  c: Connection;
  clearLocal: () => Promise<void>;
}) {
  const { user, run, busy } = c;
  const [choices, choose] = useState<Template[]>(),
    [ids, pick] = useState(["", "", ""]),
    [records, list] = useState<Receipt[]>(),
    [agree, accept] = useState(false),
    [transfer, permit] = useState(false),
    [link, offer] = useState("");
  useEffect(() => {
    if (!link) return;
    const timer = window.setTimeout(() => offer(""), 180000);
    return () => window.clearTimeout(timer);
  }, [link]);
  function refresh(r: { options: Template[] }) {
    choose(r.options);
    pick(
      expected.map(
        (name, i) =>
          user.map?.[i]?.id ||
          r.options.find((x) => x.title === name && x.is_custom)?.id ||
          "",
      ),
    );
  }
  return (
    <div className="connection">
      {!user.account ? (
        <>
          <p>
            Use your own Hevy account to keep cleans, presses and squats in
            their individual histories. You decide when to send each workout.
          </p>
          <p>
            ROUNDTRIP needs exercise lookup and workout read and write access.
            Hevy’s workout permission also allows edits. ROUNDTRIP never edits
            existing workouts. If exercise creation is enabled, each new
            exercise requires separate confirmation.
          </p>
          <a href="/privacy" target="_blank" rel="noreferrer">
            Read the privacy notice ↗
          </a>
          {user.ready ? (
            <>
              <label className="consentChoice">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={agree}
                  onChange={(e) => {
                    offer("");
                    accept(e.target.checked);
                  }}
                />
                <span>
                  <strong>Training data</strong>I explicitly consent to
                  ROUNDTRIP processing my identity and potentially sensitive
                  training data to match exercises, send approved workouts,
                  verify histories and prevent duplicates. Mappings and receipts
                  stay for up to 30 days. I can withdraw in My Hevy → Disconnect
                  or by email.
                </span>
              </label>
              <label className="consentChoice">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={transfer}
                  onChange={(e) => {
                    offer("");
                    permit(e.target.checked);
                  }}
                />
                <span>
                  <strong>International transfers</strong>I consent to transfers
                  to Hevy outside Nigeria for this connection. Other countries
                  may have weaker protections, broader government access or
                  limited remedies. I can use the guest tools without agreeing.
                </span>
              </label>
              <p className="consentHint" role="status">
                {link
                  ? "Authorize within 3 minutes, then return here and refresh your connection."
                  : !agree && !transfer
                    ? "Select both boxes to connect. You can continue as a guest without agreeing."
                    : !agree
                      ? "Select Training data to continue."
                      : !transfer
                        ? "Select International transfers to continue."
                        : "Both selected. Continue to get your Hevy sign-in link."}
              </p>
              {link ? (
                <>
                  <a
                    className="solid"
                    target="_blank"
                    rel="noreferrer"
                    href={link}
                  >
                    Authorize on Hevy ↗
                  </a>
                  <button type="button" onClick={() => offer("")}>
                    Start over
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="solid"
                  disabled={busy || !agree || !transfer}
                  onClick={() =>
                    run(
                      "connect",
                      { consent: "local-v1", transfer: true },
                      (r) => offer(r.url || ""),
                    )
                  }
                >
                  Continue to Hevy ↗
                </button>
              )}
            </>
          ) : (
            <p className="note">
              Guest mode. Hevy sign-in is unavailable here. You can still
              inspect every set, download a summary and keep sessions on this
              device.
            </p>
          )}
        </>
      ) : (
        <>
          <h3>Connected as @{user.username}</h3>
          <p>
            Access expires at {new Date(user.expires || 0).toLocaleTimeString()}
            . Reconnect to the same account for existing receipts.
          </p>
          {user.map?.map((m) => (
            <p key={m.id}>✓ {m.title}</p>
          ))}
          <button
            type="button"
            className="solid"
            disabled={busy}
            onClick={() => run("catalog", {}, refresh)}
          >
            {user.map ? "Review mapping" : "Choose exercise histories"}
          </button>
          {choices && (
            <>
              <p>
                Reuse your own paired histories. Verify each exercise uses both
                bells together and combined kilograms. A new custom exercise
                starts an empty history. Free accounts allow seven custom
                exercises.
              </p>
              {expected.map((name, j) => (
                <div className="mappingField" key={name}>
                  <label>
                    {name}
                    <select
                      value={ids[j]}
                      onChange={(e) =>
                        pick(ids.map((v, k) => (j === k ? e.target.value : v)))
                      }
                    >
                      <option value="">Choose a matching exercise</option>
                      {choices.map((t) => (
                        <option value={t.id} key={t.id}>
                          {t.title} · {t.is_custom ? "custom" : "library"} ·{" "}
                          {t.id.slice(-5)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!ids[j] && user.create && (
                    <button
                      className="outline"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Create " +
                              name +
                              " in this account? This uses one custom exercise slot.",
                          )
                        )
                          run("create", { index: j, confirm: name }, refresh);
                      }}
                    >
                      Create this exercise
                    </button>
                  )}
                </div>
              ))}
              <p>
                Missing one? In Hevy, create a custom exercise with the matching
                name, Kettlebell equipment and Weight Reps type. Refresh your
                choices above.
              </p>
              <button
                className="solid"
                type="button"
                disabled={busy || ids.includes("") || new Set(ids).size < 3}
                onClick={() =>
                  run("map", { ids, confirm: true }, () => {
                    choose(undefined);
                    c.tell("Three histories confirmed.");
                  })
                }
              >
                Confirm these paired, combined-load lifts
              </button>
            </>
          )}
          <button
            className="outline"
            type="button"
            disabled={busy}
            onClick={() => run("receipts", {}, (r) => list(r.records))}
          >
            Check receipts
          </button>
          {records?.length === 0 && (
            <p>No saved or pending exports for this account.</p>
          )}
          {records?.map((r) => (
            <Result
              c={c}
              r={r}
              key={r.key}
              update={(x) =>
                list(records.map((y) => (y.key === x.key ? x : y)))
              }
            />
          ))}
          <p>
            Disconnect withdraws consent and removes this account’s server
            receipts and exercise links. Delete account data also removes this
            browser’s collection. Both leave Hevy workouts in place. Remove
            ROUNDTRIP under connected apps in Hevy to revoke provider access.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Disconnect and clear server receipts? Check uncertain saves first. Duplicate protection will be lost.",
                )
              )
                void run("disconnect");
            }}
          >
            Disconnect
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Delete this account’s ROUNDTRIP records? Resolve uncertain saves first. Clearing receipts removes duplicate protection.",
                )
              )
                void run("clear", {}, () => {
                  void clearLocal().catch(() =>
                    c.tell(
                      "Server data removed. Clear local site storage in this browser.",
                    ),
                  );
                });
            }}
          >
            Delete account data
          </button>
        </>
      )}
      <button
        type="button"
        className="outline"
        disabled={busy}
        onClick={() => run("status")}
      >
        Refresh connection
      </button>
      <Feedback c={c} />
    </div>
  );
}
export function ExportPanel({
  c,
  d,
  zone,
  connect,
  quick,
  repeat,
}: {
  repeat: () => void;
  quick: boolean;
  c: Connection;
  d: Draft;
  zone: string;
  connect: () => void;
}) {
  const [rec, set] = useState<Receipt>(),
    [ack, mark] = useState(false);
  const body = { key: d.plan.id, session: { draft: d, zone } };
  const startReview = useEffectEvent(() => {
    if (quick && c.user.map && !d.example && d.confirmed && d.actual)
      void c.run("review", body, set);
  });
  useEffect(() => {
    startReview();
  }, []);
  if (d.example)
    return (
      <p className="note">
        Example only. Start a blank log to send your own session.
      </p>
    );
  if (!c.user.map)
    return (
      <button type="button" className="solid" onClick={connect}>
        {c.user.account ? "Choose exercise histories" : "Connect Hevy"}
      </button>
    );
  return (
    <div className="export">
      <h3>
        <LockKeyhole /> Private workout for @{c.user.username}
      </h3>
      {!rec ? (
        <button
          className="solid"
          type="button"
          disabled={c.busy || !d.confirmed || !d.actual}
          onClick={() => c.run("review", body, set)}
        >
          Review exact request
        </button>
      ) : rec.state === "review" ? (
        <>
          <p>Workout reference · RT {rec.ref}</p>
          <p>
            This can affect your personal records and connected services. Check
            Only you in Hevy after saving.
          </p>
          {rec.workout.exercises.map((e) => (
            <p key={e.exercise_template_id}>
              {rec.map.find((m) => m.id === e.exercise_template_id)?.title} ·{" "}
              {e.sets.length} sets
            </p>
          ))}
          <details>
            <summary>Inspect exact private request</summary>
            <pre>{JSON.stringify({ workout: rec.workout }, null, 2)}</pre>
          </details>
          {rec.near && (
            <label className="check">
              <input type="checkbox" onChange={(e) => mark(e.target.checked)} />
              Another session ends near this time. I verified these are separate
              workouts.
            </label>
          )}
          <button
            className="solid"
            type="button"
            disabled={c.busy || (!!rec.near && !ack)}
            onClick={() =>
              c.run(
                "save",
                { ...body, ticket: rec.ticket, confirm: true, ack },
                set,
              )
            }
          >
            Save private workout to Hevy
          </button>
          <button
            type="button"
            disabled={c.busy}
            onClick={() => set(undefined)}
          >
            Cancel
          </button>
        </>
      ) : (
        <>
          <Result c={c} r={rec} update={set} />
          {["matched", "pending"].includes(rec.state) && (
            <button type="button" className="solid" onClick={repeat}>
              Use this plan again
            </button>
          )}
        </>
      )}
      <Feedback c={c} />
      <button type="button" onClick={connect}>
        Account & receipts
      </button>
    </div>
  );
}
