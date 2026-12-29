# ROUNDTRIP

**Train in rounds. Keep every rep.**

You put down two kettlebells after twenty minutes. You remember exactly two things about the session. You sat out round ten. On the last round, you managed one squat instead of three.

That's enough to log the workout.

Give ROUNDTRIP your plan and those two changes. It works out which sets belong in your clean, press and squat histories. Check them side by side, then choose whether to save a private workout to Hevy.

[Run the guest walkthrough](#run-it-locally) · [See what reached Hevy](docs/pilot.md) · [Connected setup](OPERATIONS.md) · [Privacy](https://chizzydev.github.io/roundtrip-privacy/)

![The actual guest walkthrough. The missing tenth round leaves a gap in all three histories. The last squat retains a single rep.](docs/map.jpg)

## Why the last squat matters

In the **Armor Building Complex**, one round is two double cleans, one strict overhead press and three front squats. Keep both hands on the bells. The phone can wait until the end.

Logging the whole complex as one exercise hides what happened to each lift. A superset preserves the separate lifts, but a twenty-round plan has sixty individual sets to account for. Hevy users have [described that trade-off](https://www.reddit.com/r/Hevy/comments/1ypacmj/tracking_complexes/) and [asked to log an entire complex at once](https://www.reddit.com/r/Hevy/comments/1jv521p/).

Here's the difference between missing a round and stopping partway through one.

| What happened | Sets | Reps | Volume |
|---|---:|---:|---:|
| All 20 rounds as planned | 60 | 120 | 3,840 kg |
| Skip round 10 | 57 | 114 | 3,648 kg |
| Stop after one squat in round 20 | **57** | **112** | **3,584 kg** |

The last squat still happened. Removing the set would lose that rep. Marking the round complete would invent two more.

### Follow round 20 into Hevy

Hevy numbers sets separately for each lift. Since round ten contributed no sets, the last round becomes **set 19** in each history.

| Lift | What the athlete did | Final set | Total reps |
|---|---|---|---:|
| Double clean | 19 pairs of cleans | 32 kg × 2 | 38 |
| Strict overhead press | 19 singles | 32 kg × 1 | 19 |
| Front squat | 18 triples and a single | 32 kg × 1 | 55 |

Each simultaneous rep moves two 16 kg bells. The example uses their combined weight once per rep. That gives 112 × 32 = **3,584 kg**.

If you stop after cleans in round two, round three can be clean set three and press set two. The Round Map keeps that distinction. Hevy's set numbers alone cannot recover it.

## Run it locally

Use Node.js 24.13 or a compatible patched Node 24 release and npm. The server uses built-in TypeScript support and SQLite.

~~~sh
git clone https://github.com/chizzydev/ROUNDTRIP.git
cd ROUNDTRIP
npm ci
npm run build
npm start
~~~

Open [127.0.0.1:3527](http://127.0.0.1:3527/). **Guest mode works without credentials.** Hevy sign-in stays off until an operator configures OAuth. Use the supplied server for connected use. Plain Next.js hosting omits the integration.

1. Select **Try the walkthrough**. Follow the missed interval, the partial squat and the final set.
2. Return to the example. Change round 20 to **Full round**. Volume rises by 64 kg and the set count stays at 57. Undo the edit.
3. Select **Hevy sets**. Follow the single squat back to round 20.
4. Choose **Compare sessions**. The illustrative sessions move the same 3,840 kg in 30 and 20 minutes. That's 128 versus 192 kg per minute, including pauses. This measures work density, not strength gain.

## What if your session looked different?

- **Everything went to plan.** Repeat a saved prescription and confirm all rounds in one go. Repeating clears the previous results.
- **You only remember totals.** Record what you know. Unknown positions stay unknown. If partial reps or set order are ambiguous, resolve them before export.
- **You changed the complex.** Start with cleans, then choose press or squat next. Pick one to three reps for each of the three movements. Two orders × 27 rep combinations give 54 prescriptions. Use two equal bells and one attempt per interval, up to 30 intervals.
- **You want a clock.** Start guided intervals, check audio and keep the page visible. A beep never counts as a completed rep.
- **You lost connectivity.** You can edit a loaded session locally. Save drafts explicitly on your device before reloading. Offline writes are never queued.

## What has actually been verified?

Three synthetic workouts went through the connected application on one development account. The operator checked the workout and individual movement histories through the API and confirmed private visibility on Android.

| Connected pilot | Sets | Reps | Volume |
|---|---:|---:|---:|
| Three full rounds | 9 | 18 | 576 kg |
| The interrupted example above | 57 | 112 | 3,584 kg |
| Clean → squat → press variation | 9 | 17 | 544 kg |

[Read the pilot record](docs/pilot.md), including how an interrupted request was investigated. The connected pilot predates the walkthrough in this release. Public OAuth availability and hosted operation remain unverified.

### Before you connect

Check [operator configuration](OPERATIONS.md) and [Hevy's developer terms](https://developers.hevy.com/terms). Match movements to compatible templates and confirm how weight is recorded. Custom templates may need free slots and begin separate histories. Real saves can affect personal records. Review the account, timestamps, sets and privacy request before approving.

If delivery is uncertain, use **My Hevy → Check receipts** before trying again. ROUNDTRIP reserves a workout identity before sending and compares the saved workout with its exercise histories. A newly created draft or cleared records can remove duplicate protection. Check visibility in Hevy when the API omits it.

## Inspect the implementation

| Question | Start here |
|---|---|
| How do exceptions become sets? | [Reconstruction](core.ts) and [validation](contract.ts) |
| How does the walkthrough use the app? | [Tour](app/Tour.tsx) and [workspace](app/page.tsx) |
| How are workouts compared? | [Progression](app/Progress.tsx) |
| What crosses the server boundary? | [OAuth bridge](server/bridge.ts) and [Hevy transport](server/hevy.ts) |
| How do saves survive interruptions? | [Export coordinator](server/engine.ts), [storage](server/store.ts) and [readback](server/export.ts) |

~~~sh
npm run lint
npm run typecheck
npm test
~~~

The suite checks 2,401 four-round histories, 378 paths across the 54 prescriptions, and simulated failures including lost replies and concurrent requests. To run the browser suite after building, install Microsoft Edge and run `npm run verify` with loopback ports 3537 and 3541 free. These tests use simulated Hevy responses.

ROUNDTRIP is an independent companion for Hevy. The guest walkthrough uses synthetic data.
