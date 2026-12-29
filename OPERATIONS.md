# Operator guide

## Deployment and environment

Use one Node process and one persistent local filesystem. Do not deploy this SQLite build on ephemeral storage or run multiple replicas. Dockerfile is a preparation artifact. Build with docker build -t roundtrip-local . and bind the container only to loopback for local evaluation. Before any public use, pin an audited Node 24 image digest, terminate HTTPS at a trusted proxy, preserve the original Host header, restrict ingress, set HSTS, bound request rates and body sizes, suppress query, cookie, authorization and body logging and confirm no host analytics. Use a private writable /data volume owned by the node user. GET /health reports process and basic database availability plus whether credentials are configured. It does not contact Hevy.

|Variable|Meaning|
|---|---|
|PORT, RT_BIND|Defaults 3527 and 127.0.0.1 outside Docker.|
|RT_ORIGIN|Exact external origin without trailing slash. HTTPS required except the exact IPv4 loopback origin.|
|HEVY_REDIRECT|Registered origin plus /callback for HTTPS. Existing local registration uses http://127.0.0.1:4389/callback with the separate listener. Both ports must be free. Never share this listener with a research runner.|
|HEVY_CLIENT_ID, HEVY_CLIENT_SECRET|Existing approved registration, injected at runtime. No personal API key.|
|RT_KEY|32 cryptographically random bytes encoded as base64, injected by an operator-controlled secret store. Keep stable and separate from the database.|
|RT_DATABASE|Absolute persistent SQLite path outside source. Create the parent directory with owner-only access.|
|RT_NOTICE_URL|HTTPS address of the published privacy notice. Required for all live configurations. No query strings, credentials or fragments. Check independently that it is accessible.|
|RT_TEST_USERNAME|Exact designated account username. Required for loopback testing. On a separately approved judge host leave this unset to permit judge-owned accounts.|
|RT_CONTACT|Public operator identity and privacy contact. This is intentionally visible.|
|RT_ACCESS_APPROVED|Leave unset for guest operation. Set to yes only after notice, approvals, credentials, audience and redirect checks.|
|RT_CREATE|Off by default. Enable with yes only after approval of modify-exercise and verified grants. A missing explicit token scope still prevents creation.|
|NEXT_TELEMETRY_DISABLED|Set to 1 for builds and runtime.|

Never include real credentials in the repository, build args, command line, screenshots or shared logs. Use runtime environment injection. Never prefix sensitive configuration with NEXT_PUBLIC_. No secrets are needed for tests. Before enabling real access, complete the operator, processor, retention, rights, transfer and lawful basis review of /privacy, update the published local-only notice before changing the hosting arrangement, and confirm the registration status in the existing developer portal. Confirm any access cap and that judges can use their own accounts. Obtain separate permission before submitting for review. No shared login.

## Data and recovery

Startup runs the idempotent v2 migration under BEGIN IMMEDIATE, enables WAL and FULL synchronization and rejects unknown newer schema versions. Keep database, WAL and shared memory files together. Before an upgrade stop writes and take a consistent encrypted volume backup, test restore in isolation, restrict retention and reapply deletions. A stale restore can lose locks. Freeze dispatch until outstanding references are reconciled. Do not replace RT_KEY in place. Rotation requires a planned migration including keyed indexes and references. Current version has no automatic rotation.

Migration expires old consentless sessions and shortens legacy one-year mappings, creation locks and reservations by 335 days. Current mappings, consent records, creation locks and receipts last up to 30 days. Rechecking cannot renew a reservation. Check native history after expiry, especially with a new draft ID. Startup, request and minute sweeps remove expired records. A one-hour keyed revocation marker blocks older sessions. The two consent choices cover potentially sensitive training data and transfers to Hevy outside Nigeria. Obtain both before OAuth. Disconnect purges the account ledger. Provider-only revocation has no notification channel here, so honor operator requests promptly and reconcile before public access.

State lasts three minutes. Review lasts five minutes. The session is capped at one hour and reauthorization rotates the browser cookie. Return to the original tab and refresh the connection. Verify the account and mapping. Match only paired lifts recorded at combined load. Reusing a compatible exercise preserves its history. A new exercise uses a slot and starts separate history. If quota or scope prevents creation, use compatible existing lifts or continue locally. Never remove templates to free space.

Check date, elapsed time, exercise mappings, combined load, sets, annotation and privacy before submission. Server reservation precedes one outbound POST per retained account and workout identifier. No automatic retransmission. A timeout can leave an unsent intent locked. Use My Hevy → Check receipts → Check again. An ID allows direct inspection. Without an ID, reconcile the visible RT reference through bounded pagination. Zero or multiple matches require native inspection. Compare the workout and individual histories. Resolve public visibility in Hevy immediately. A missing flag requires checking Only you. Never create a second draft to retry a questionable write. Modified native data is never overwritten. Disconnect invalidates this account’s sessions and removes server receipts and mapping data, including duplicate protection. Expiry alone permits reauthorization. Full provider revocation is managed in Hevy. Account deletion removes server records and current device collection, including duplicate protection. Other browser collections and Hevy workouts need separate management.

## Approval and release checklist

1. Recheck [rules](https://www.hevyapp.com/labs/rules/), [developer terms](https://developers.hevy.com/terms), [authentication](https://developers.hevy.com/authentication), [limits](https://developers.hevy.com/rate-limits) and [schema](https://developers.hevy.com/openapi.json). Preserve the existing application and confirm modify-workout and read-exercise are sufficient for the actual test audience. Request no unnecessary scopes.
2. Run README checks from a fresh clone. Confirm no secrets, databases, real identifiers, research evidence, images or logs in Git history. Review dependencies and image, test migration and recovery, retain notices and settle source licensing.
3. With appropriate privacy configuration and access, use only an authorized isolated account. Verify existing records without editing. Use distinct dates for a full session, skipped middle and partial finish. Compare exact sets, combined kg, UTC times, readable descriptions, separate histories and native visibility. Refresh and reconnect without submitting again. Record sanitized results separately. Rehearse mobile background recovery, sound and accessibility with a physical device.
4. After separate authorization for deployment, smoke test HTTPS callback, cookies, origin rejection, deletion, rate limits and health on the actual host. Confirm judge access before invitation. Capture a short walkthrough following README with synthetic guest examples labelled. Show genuine connected activity only with approval and identifying details removed.

## Rights and notices

Original application and SVG artwork remain under owner control. No open-source grant is implied. Next and React use MIT, Lucide uses ISC with inherited icon notices, the packaged Inter and Barlow Condensed fonts use OFL 1.1, and the lockfile also includes Apache, BSD, 0BSD, CC BY (caniuse-lite) and LGPL components (Sharp native dependencies including libvips). Preserve package licenses, font notices, required attribution and applicable source and relinking rights before distributing binaries. Review trademarks and the owner’s source license before making a repository public. No Hevy logo or account data is bundled.


## Connected release checklist

For a judge-facing instance set RT_REQUIRE_HEVY=yes. This independently rejects startup when RT_ACCESS_APPROVED is missing or disabled. Keep both unset for a local guest demo. Never opt into live mode just to suppress the notice.

Set the service health path to /health, mount persistent storage at /data with write access for the node user, use one instance, and configure the external origin and callback exactly. The container follows PORT. Before opening access, check that /health reports both ok and configured as true. That response cannot establish provider availability. Confirm sign-in and private readback on the actual HTTPS origin after approval. Exercise recovery across a restart. A public sign-in failure is release blocking.
