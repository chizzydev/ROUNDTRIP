"use client";
import { useEffect, useState } from "react";
export default function Privacy() {
  const [notice, link] = useState("");
  const [contact, set] = useState("Local evaluation only");
  useEffect(() => {
    fetch("/contact")
      .then((r) => r.json())
      .then((r) => {
        set(r.contact);
        link(r.notice || "");
      })
      .catch(() => {});
  }, []);
  return (
    <main className="privacy">
      <a href="/">← ROUNDTRIP</a>
      <h1>Privacy notice</h1>
      <a href="/notice.html" target="_blank" rel="noreferrer">
        Read the full notice on this device ↗
      </a>
      <p>Operator and privacy contact · {contact}</p>
      {notice ? (
        <a href={notice} target="_blank" rel="noreferrer">
          Public copy on GitHub Pages ↗
        </a>
      ) : (
        <p>Local preview · Hevy access is disabled.</p>
      )}
      <h2>Local by default</h2>
      <p>
        Your example and edits stay in this tab until you choose to keep a plan,
        draft, or session in this browser. These stay in browser storage,
        separated by account or guest collection. A clock checkpoint uses
        session storage only when selected. Anyone with access to this browser
        profile may be able to read local records. Downloads remain on your
        device. We use no advertising or analytics.
      </p>
      <h2>Hosting</h2>
      <p>
        The public guest app runs on Railway in Amsterdam, Netherlands. The operator
        administers it from Nigeria. Railway processes technical request data to
        deliver and secure the site. Routing and support may involve other countries,
        including the United States. Guest workouts stay in this browser.
        See the full notice for providers, logs and your rights.
      </p>
      <h2>Connecting Hevy in the private test</h2>
      <p>
        With your explicit consent we use your account identity, exercise
        choices, training details and workout and exercise history to send the
        workout you approve and verify the result. Authorizing access alone
        never submits a workout. Hevy receives the approved data and applies its
        own privacy policy. Private visibility is requested. Check visibility in
        Hevy, including any connected services.
      </p>
      <p>
        Our server uses a necessary sign-in cookie, a three-minute connection
        challenge and encrypted access credentials for up to one hour. Mapping
        choices, exercise creation locks and encrypted export receipts including
        the planned request stay for up to 30 days from selection, creation
        attempt or initial reservation for matching and duplicate prevention. A
        review expires after five minutes. Expired records become inaccessible
        and are purged at startup and during service activity, including minute
        checks.
      </p>
      <h2>Your controls</h2>
      <p>
        Use My sessions to remove individual local copies or clear the current
        collection. Connect to the same account and use My Hevy to view
        receipts, disconnect or delete account data. Disconnect clears server
        records and ends access across sessions. Merely reaching sign-in expiry
        keeps the connection records available after reauthorization. Deletion
        removes this account’s server data and current browser collection. Other
        devices, guest data and workouts saved in Hevy are managed separately.
        Revoke access in Hevy’s connected apps. You may withdraw consent and
        request access, correction, portability or deletion from the operator,
        or contact your local data protection authority.
      </p>
      <p>
        ROUNDTRIP is an independent companion. You can use the guest experience
        without granting access. We only create exercises if separately
        permitted and expressly requested. We do not sell your data, use it for
        training models or compare you to other people. Local evaluation uses
        the operator’s machine. Hevy may process data abroad. GitHub Pages hosts
        only the public notice. The public guest app has Hevy sign-in disabled.
      </p>
    </main>
  );
}
