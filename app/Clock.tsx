import { useEffect, useEffectEvent, useRef, useState } from "react";
import { pattern, local, type Draft } from "../core";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
type Phase = "ready" | "running" | "paused" | "interrupted" | "finished";
export function Clock({
  d,
  finish,
  space,
}: {
  d: Draft;
  finish: (d: Draft) => void;
  space: string;
}) {
  const limit = d.plan.interval * d.plan.n * 1000;
  const [phase, set] = useState<Phase>("ready"),
    [ms, tick] = useState(0),
    [sound, mute] = useState(false),
    [message, say] = useState(""),
    [retain, keep] = useState(false);
  const audio = useRef<AudioContext | null>(null),
    start = useRef(0),
    anchor = useRef(0),
    offset = useRef(0),
    last = useRef(0),
    wall = useRef(0),
    end = useRef(0);
  const key = "roundtrip-clock:" + space;
  useEffect(() => {
    try {
      const r = JSON.parse(sessionStorage.getItem(key) || "null");
      if (
        (r?.recipe || "213:Clean,Strict Overhead Press,Front Squat") ===
          d.plan.prescribed.join("") + ":" + d.plan.order &&
        r?.plan === [d.plan.n, d.plan.grams, d.plan.interval].join() &&
        Number.isSafeInteger(r.start) &&
        r.start > 0 &&
        r.start <= Date.now() &&
        Number.isFinite(r.ms) &&
        r.ms >= 0 &&
        r.ms <= limit
      ) {
        start.current = r.start;
        offset.current = r.ms;
        tick(r.ms);
        set("interrupted");
        keep(true);
        say("Recovered the last checkpoint. Check the time before continuing.");
      }
    } catch {
      say("Tab recovery unavailable.");
    }
    return () => {
      void audio.current?.close();
    };
  }, [
    key,
    d.plan.order,
    d.plan.prescribed,
    d.plan.n,
    d.plan.grams,
    d.plan.interval,
    limit,
  ]);
  function checkpoint(value: number) {
    if (!retain) return;
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          start: start.current,
          ms: value,
          recipe: d.plan.prescribed.join("") + ":" + d.plan.order,
          plan: [d.plan.n, d.plan.grams, d.plan.interval].join(),
        }),
      );
    } catch {
      say("Tab recovery unavailable.");
    }
  }
  function beep(high = false) {
    const ctx = audio.current;
    if (ctx?.state !== "running") return;
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.value = high ? 880 : 520;
    o.connect(g).connect(ctx.destination);
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
    o.start();
    o.stop(ctx.currentTime + 0.2);
  }
  async function test() {
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      beep();
      mute(true);
      say("Sound on. Keep this tab visible and check device volume.");
    } catch {
      say("Audio unavailable. Use the visual countdown.");
    }
  }
  function run() {
    if (!start.current) start.current = Date.now();
    anchor.current = last.current = performance.now();
    wall.current = Date.now();
    end.current = 0;
    if (sound) beep(true);
    checkpoint(offset.current);
    set("running");
    say("");
  }
  function pause(why: Phase) {
    offset.current = Math.min(
      limit,
      offset.current + Math.max(0, last.current - anchor.current),
    );
    tick(offset.current);
    checkpoint(offset.current);
    set(why);
  }
  const stopClock = useEffectEvent(pause),
    persist = useEffectEvent(checkpoint),
    cue = useEffectEvent(beep);
  useEffect(() => {
    if (phase !== "running") return;
    let wake: WakeLockSentinel | undefined,
      done = false,
      old = Math.ceil((limit - offset.current) / 1000);
    navigator.wakeLock
      ?.request("screen")
      .then((w) => {
        if (done) void w.release();
        else wake = w;
      })
      .catch(() => say("Screen lock unavailable. Keep the display awake."));
    function interrupt() {
      if (done) return;
      done = true;
      stopClock("interrupted");
      say(
        "Clock interrupted. Adjust active time or resume from the last cue. Check elapsed time at review.",
      );
    }
    function visibility() {
      if (document.hidden) interrupt();
    }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", interrupt);
    const timer = setInterval(() => {
      if (done) return;
      const now = performance.now();
      if (
        now - last.current > 2000 ||
        Math.abs(Date.now() - wall.current - (now - anchor.current)) > 2000 ||
        (sound && audio.current?.state !== "running")
      ) {
        interrupt();
        return;
      }
      last.current = now;
      const elapsed = Math.min(limit, offset.current + now - anchor.current),
        left = Math.ceil((limit - elapsed) / 1000);
      tick(elapsed);
      if (left !== old) {
        persist(elapsed);
        old = left;
        if (sound && left % d.plan.interval <= 3)
          cue(left % d.plan.interval === 0);
      }
      if (elapsed >= limit) {
        end.current = Date.now();
        done = true;
        stopClock("finished");
      }
    }, 100);
    return () => {
      done = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", interrupt);
      void wake?.release();
    };
  }, [phase, sound, d.plan.interval, limit]);
  const left = Math.ceil((limit - ms) / 1000),
    remaining = left ? ((left - 1) % d.plan.interval) + 1 : 0;
  const round = Math.min(d.plan.n, Math.floor(ms / 1000 / d.plan.interval) + 1);
  return (
    <div className="clockPanel" data-active={phase !== "ready"}>
      <div
        className="dial"
        style={{
          background:
            "conic-gradient(#d4f86b " +
            (remaining / d.plan.interval) * 360 +
            "deg,#426258 0)",
        }}
      >
        <div>
          <small>
            {phase === "finished"
              ? "Time up"
              : "Interval " + round + " of " + d.plan.n}
          </small>
          <strong>
            {Math.floor(remaining / 60)}:
            {String(remaining % 60).padStart(2, "0")}
          </strong>
          <span>
            {phase === "running"
              ? round < d.plan.n
                ? "Next · round " + (round + 1)
                : "Last interval"
              : phase}
          </span>
        </div>
      </div>
      <p>
        {pattern(d.plan).text}. Keep the tab visible. Three short cues precede
        each change. Device mute and background limits apply.
      </p>
      {phase === "ready" && (
        <label className="check">
          <input
            type="checkbox"
            checked={retain}
            onChange={(e) => keep(e.target.checked)}
          />
          Keep a checkpoint in this tab for reloads
        </label>
      )}
      <button
        type="button"
        className="outline"
        onClick={() => (sound ? mute(false) : void test())}
      >
        {sound ? <VolumeX /> : <Volume2 />}
        {sound ? "Mute cues" : "Test & enable sound"}
      </button>
      {phase === "running" ? (
        <button type="button" className="solid" onClick={() => pause("paused")}>
          <Pause />
          Pause
        </button>
      ) : (
        phase !== "finished" && (
          <button type="button" className="solid" onClick={run}>
            <Play />
            {phase === "ready" ? "Start intervals" : "Resume"}
          </button>
        )
      )}
      {["interrupted", "paused"].includes(phase) && (
        <label>
          Active seconds{" "}
          <input
            type="number"
            min={0}
            max={limit / 1000 - 1}
            value={Math.floor(ms / 1000)}
            onChange={(e) => {
              offset.current = Math.max(
                0,
                Math.min(limit - 1000, Math.floor(+e.target.value) * 1000),
              );
              tick(offset.current);
              checkpoint(offset.current);
            }}
          />
        </label>
      )}
      <p role="status">{message}</p>
      {phase !== "ready" && (
        <button
          type="button"
          className="option"
          onClick={() => {
            if (
              phase !== "finished" &&
              !confirm("End the timer and record what you completed?")
            )
              return;
            const when = end.current || Date.now();
            try {
              sessionStorage.removeItem(key);
            } catch {}
            finish({
              ...d,
              actual: false,
              confirmed: false,
              end: local(new Date(when)),
              seconds: Math.max(1, Math.round((when - start.current) / 1000)),
            });
          }}
        >
          End & record outcomes
        </button>
      )}
      <p>
        Elapsed time includes pauses. You confirm every outcome after training.
        Closing stops the clock.
      </p>
    </div>
  );
}
