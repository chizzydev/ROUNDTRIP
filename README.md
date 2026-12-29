# ROUNDTRIP

**Train in rounds. Keep every rep.**

ROUNDTRIP is a double-kettlebell training companion for Hevy. Start with the workout you planned, record only what changed, then review and save one private workout with separate histories for cleans, presses and squats.

**[Open ROUNDTRIP](https://roundtrip-production-404b4ae8.up.railway.app/)** · **[Watch the 65-second demo on YouTube](https://www.youtube.com/watch?v=j7ehNWV5_WA)**

[Try the walkthrough](#try-the-walkthrough) · [See what reached Hevy](#what-reached-hevy) · [Compare sessions](#same-work-ten-minutes-faster) · [Run locally](#run-locally) · [Privacy](https://chizzydev.github.io/roundtrip-privacy/)

## Would you log 57 sets by hand?

You put down two 16 kg kettlebells after twenty minutes. You know exactly how the session went. You sat out round ten. In the last round, you managed one squat instead of three. Everything else went to plan.

Those two details are enough to reconstruct all 57 sets.

![ROUNDTRIP shows 20 planned rounds, a gap at round 10 and one squat in round 20. The workout totals 57 sets, 112 reps and 3,584 kg.](docs/map.jpg)

## Why kettlebell complexes are awkward to log

A *complex* links several lifts together without putting the bells down between movements. In the **Armor Building Complex**, you do two double cleans, one strict overhead press and three front squats. That's one round. Start a round every minute for twenty minutes and you've planned 60 sets across three lifts.

Log the whole complex as one exercise and you lose the history of each lift. Set it up as a superset and you can keep those histories, but now you have individual sets to check off between rounds or enter afterwards.

Hevy users have [described this trade-off](https://www.reddit.com/r/Hevy/comments/1ypacmj/tracking_complexes/) and [asked for a way to log a whole complex at once](https://www.reddit.com/r/Hevy/comments/1jv521p/).

ROUNDTRIP lets you put the phone down. When you're done, mark the exceptions and confirm the rest together. You can still inspect every set before it goes to Hevy.

## Try the walkthrough

[Start the app locally](#run-locally) and select **Try the walkthrough**. The guest example works without a Hevy account and sends nothing to Hevy.

| Step | Sets | Reps | Volume |
|---|---:|---:|---:|
| Complete all 20 rounds as planned | 60 | 120 | 3,840 kg |
| Skip round 10 | 57 | 114 | 3,648 kg |
| Also stop after one squat in round 20 | **57** | **112** | **3,584 kg** |

**Why does the set count stay at 57?** You still did a squat. Dropping the set would erase a rep you earned. Marking it complete would add two you didn't do.

Try changing round 20 to **Full round**. Volume rises by 64 kg while the set count stays at 57. Undo the edit and open **Hevy sets**.

### Follow the last squat

Round ten contributed no sets. That makes round twenty **set 19** in each exercise history.

| Lift | Work completed | Final set | Total reps |
|---|---|---:|---:|
| Double clean | 19 sets of two | 32 kg × 2 | 38 |
| Strict overhead press | 19 singles | 32 kg × 1 | 19 |
| Front squat | 18 sets of three and one single | 32 kg × 1 | 55 |

Each rep moves both bells together. With combined-weight tracking, one rep counts once at 32 kg. The total is **112 reps × 32 kg = 3,584 kg**.

![Round 20 maps to set 19 in each lift. The final squat is 32 kg for one rep.](docs/hevy-sets.png)

Set numbers can diverge, too. Suppose you finish round one, do only the cleans in round two, then finish round three. Round three now contains **clean set 3, press set 2 and squat set 2**. ROUNDTRIP counts each lift independently and keeps the round that produced each set.

## What reached Hevy

Three test workouts were saved through the connected application to one Hevy development account. The sessions used synthetic training data. The saves, API checks and Android inspections were real.

| Workout | Sets | Reps | Volume | Visibility in Hevy |
|---|---:|---:|---:|---|
| Three complete rounds | 9 | 18 | 576 kg | Only you |
| The interrupted session above | 57 | 112 | 3,584 kg | Only you |
| Custom order of clean, squat, press | 9 | 17 | 544 kg | Only you |

<img src="docs/hevy-android.png" width="480" alt="Hevy on Android showing the saved 3,584 kg workout with 19 sets for each of three lifts">

The workout readback checked the exercise order, grouping, timestamps, weights and reps. Separate queries checked the three exercise histories. All three workouts reached **History checked**. The Android app confirmed **Only you** visibility independently.

The workout annotation preserves context such as the missed tenth round. The exercise histories alone can't tell you when that break happened.

[Read the pilot record](docs/pilot.md) for the exact reps, verification method and recovery from an interrupted request. The pilot used three existing compatible exercise templates on one account. It predates the guest walkthrough and doesn't establish public OAuth access.

## Same work, ten minutes faster

You repeat the same complex with the same bells. Hevy shows the same number of sets, reps and kilograms. Did anything change?

Open **Compare sessions** to explore this example.

| Measure | First session | Second session |
|---|---:|---:|
| Bells | 2 × 16 kg | 2 × 16 kg |
| Full rounds | 20 | 20 |
| Reps | 120 | 120 |
| Volume | 3,840 kg | 3,840 kg |
| Elapsed time | 30 min | 20 min |
| **Training density** | **128 kg/min** | **192 kg/min** |

You moved the same weight in ten fewer minutes. That's **50% more work per minute**, including pauses. It tells you how closely you packed the work together. It doesn't establish a gain in strength.

![Illustrative comparison of two equal-volume sessions showing training density rising from 128 to 192 kilograms per minute.](docs/density.png)

For your own comparisons, match the load, lift order, prescribed reps and exercise histories. Read the Round Maps alongside the density chart to see where a missed interval or shorter set changed the session.

## Use it for your own training

- **Before training** — Save a prescription or repeat an earlier one with the results cleared. Use two equal bells, up to 30 intervals and one attempt per interval. Cleans come first. Choose which lift comes next and prescribe one to three reps per lift. That gives 54 combinations.
- **During training** — Use the optional interval clock with audible cues. Check the sound and keep the page visible. A timer cue never marks a rep complete.
- **After training** — Mark missed intervals, partial rounds or an early finish. Confirm the remaining full rounds together. If you only remember totals, unknown positions stay unknown. Resolve ambiguous reps or set order before export.
- **Away from a connection** — Keep editing a loaded session and explicitly save the draft on your device before reloading. ROUNDTRIP never queues offline writes to Hevy.

### Save a private workout

On a connected installation, choose **Connect Hevy**, review the permissions and authorize your account through Hevy. Guest mode needs no credentials.

1. Choose compatible exercise histories for the three lifts. Check whether your histories use the combined weight of both bells. Creating custom exercises may require available slots and starts new histories.
2. Review the account, session times, exercise order, weight and reps. A real save can affect personal records.
3. Select **Save private workout to Hevy**. Check the receipt and confirm **Only you** in Hevy if the API doesn't report visibility.

**If a save is interrupted**, open **My Hevy → Check receipts** before trying again. Check the workout in Hevy before rebuilding a draft, disconnecting or clearing records. Those actions can remove duplicate protection.

## How it works

```mermaid
flowchart TD
    A[Planned rounds] --> C[Round Map]
    B[Exceptions and confirmed rounds] --> C
    C --> D[Build one set per lift with completed reps]
    D --> E[Review sets and session details]
    E -->|Edit| C
    E -->|Approve private save| F[Reserve workout identity]
    F --> G[Create one Hevy workout]
    G --> H[Check saved workout and three histories]
    H --> I[Show verification receipt]
```

The browser builds the preview. The Node server handles OAuth and coordinates approved saves. It records the workout identity in SQLite before sending the request, so a lost response can be investigated without immediately sending another workout.

| To inspect | Start here |
|---|---|
| Round reconstruction and validation | [Core](core.ts) · [Contract](contract.ts) |
| Guest walkthrough and editing | [Walkthrough](app/Tour.tsx) · [Workspace](app/page.tsx) |
| Session comparisons and benchmarks | [Progression](app/Progress.tsx) |
| Account connection and API requests | [OAuth bridge](server/bridge.ts) · [Hevy transport](server/hevy.ts) |
| Save coordination and verification | [Engine](server/engine.ts) · [Storage](server/store.ts) · [Readback](server/export.ts) |

## Run locally

Use Node.js 24.13 or a compatible patched Node 24 release with npm. The server uses Node's built-in TypeScript and SQLite support.

```sh
git clone https://github.com/chizzydev/ROUNDTRIP.git
cd ROUNDTRIP
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:3527](http://127.0.0.1:3527/). The default build opens in guest mode. **Hevy sign-in is intentionally disabled until OAuth is configured.**

For connected use, follow the [operator guide](OPERATIONS.md). Use the supplied Node server with persistent storage. Serving the Next.js frontend alone omits the Hevy integration. Keep client secrets on the server.

### Verify the implementation

```sh
npm run lint
npm run typecheck
npm test
```

The tests cover 2,401 four-round histories and 378 paths across 54 prescriptions. Simulated Hevy responses exercise concurrent requests, lost replies and interrupted saves.

For the browser checks, install Microsoft Edge, build the app and run `npm run verify` with loopback ports 3537 and 3541 free. The browser suite uses simulated Hevy responses and requires no personal account.

## Privacy and account controls

Saved drafts live in your browser. Connected use adds server records such as exercise mappings and verification receipts, retained for up to 30 days. Resolve uncertain saves before clearing them. Removing ROUNDTRIP records does not delete workouts already saved in Hevy.

Read the [privacy notice](https://chizzydev.github.io/roundtrip-privacy/) and [Hevy developer terms](https://developers.hevy.com/terms) before connecting.

---

Built by [Chizaram Chukwuka](https://github.com/chizzydev). ROUNDTRIP is an independent companion for Hevy.
