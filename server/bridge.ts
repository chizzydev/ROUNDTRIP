import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import type { Store } from "./store.ts";
import { operate } from "./engine.ts";
import { transport, Problem, fail } from "./hevy.ts";
const nonce = () => randomBytes(32).toString("hex");
export type Settings = {
  origin: string;
  redirect: string;
  client: string;
  secret: string;
  allowCreate: boolean;
  testUsername?: string;
};
export function bridge(
  db: Store | null,
  c: Settings,
  send: typeof fetch = fetch,
) {
  const cookie = c.origin.startsWith("https:") ? "__Host-rt" : "rt_local";
  const options =
    "; HttpOnly; SameSite=Lax; Path=/" +
    (cookie === "rt_local" ? "" : "; Secure");
  const target = new URL(c.redirect);
  const cache = new Map<
    string,
    { api: ReturnType<typeof transport>; until: number }
  >();
  if (db) {
    const cleanup = setInterval(() => {
      if (!db.db.isOpen) return clearInterval(cleanup);
      for (const [k, x] of cache) if (x.until <= Date.now()) cache.delete(k);
      try {
        db.sweep();
      } catch {
        console.warn("Retention sweep deferred. Check database availability.");
      }
    }, 60000);
    cleanup.unref();
  }
  return async (req: IncomingMessage, res: ServerResponse) => {
    const reply = (data: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'",
    );
    const url = new URL(c.origin);
    url.pathname = req.url?.split("?")[0] || "/";
    url.search = (req.url || "").split("?").slice(1).join("?");
    const sid =
      req.headers.cookie
        ?.split("; ")
        .find((v) => v.startsWith(cookie + "="))
        ?.slice(cookie.length + 1) || "";
    const callback = url.pathname === target.pathname;
    let stage = "callback";
    let reason = "session";
    const finish = (ok: boolean) => {
      if (!ok && c.testUsername && c.origin.startsWith("http://127.0.0.1:"))
        console.warn(
          "Private connection stopped at " + stage + ". No workout sent.",
        );
      res.writeHead(303, {
        Location: c.origin + "/#" + (ok ? "connected" : reason),
      });
      res.end();
    };
    let saveRequest = false;
    try {
      if (!db) return reply({ ready: false });
      db.sweep();
      for (const [k, x] of cache) if (x.until <= Date.now()) cache.delete(k);
      const hash = db.hash(sid);
      if (callback) {
        if (req.method !== "GET" || req.headers.host !== target.host || !sid)
          return finish(false);
        stage = "one-use challenge or provider consent";
        reason = "stale";
        const q = url.searchParams;
        const state = db.tx(() => {
          const s = db.get("state", hash);
          if (!s || q.getAll("state").length !== 1 || q.get("state") !== s)
            return false;
          db.remove("state", hash);
          return true;
        });
        if (!state) return finish(false);
        if (q.has("error") || q.getAll("code").length !== 1 || !q.get("code")) {
          const error = q.get("error");
          reason =
            error === "access_denied"
              ? "declined"
              : error === "invalid_client"
                ? "client"
                : "provider";
          return finish(false);
        }
        reason = "network";
        stage = "token exchange";
        const token = await send("https://hevy.com/api/token", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(12000),
          body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: c.client,
            client_secret: c.secret,
            code: q.get("code") || "",
          }),
        });
        if (!token.ok) {
          stage += " (HTTP " + token.status + ")";
          const body = await token.json().catch(() => null);
          reason =
            body?.error === "invalid_client"
              ? "client"
              : body?.error === "invalid_grant"
                ? "grant"
                : token.status === 429
                  ? "limited"
                  : token.status >= 500
                    ? "provider"
                    : "exchange";
          return finish(false);
        }
        reason = "response";
        stage = "token response validation";
        const t = z
          .object({
            access_token: z.string().min(1),
            user_id: z.union([z.string().min(1), z.number()]),
            username: z.string().min(1),
            token_type: z.literal("Bearer"),
            expires_in: z.number().positive(),
            scope: z.string().optional(),
          })
          .parse(await token.json());
        reason = "account";
        stage = "test account match";
        if (c.testUsername && t.username !== c.testUsername)
          return finish(false);
        reason = "storage";
        stage = "local session storage";
        const fresh = nonce(),
          ttl = Math.min(3600, t.expires_in) * 1000;
        db.remove("auth", hash);
        cache.delete(hash);
        db.put("consent", db.hash(String(t.user_id)), "", {
          version: "local-v1",
          training: true,
          transfer: true,
          authorized: Date.now(),
        });
        db.put(
          "auth",
          db.hash(fresh),
          "",
          {
            token: t.access_token,
            owner: db.hash(String(t.user_id)),
            username: t.username,
            consent: "local-v1",
            created: Date.now(),
            expires: Date.now() + ttl,
            create:
              c.allowCreate &&
              !!t.scope?.split(/[ ,]+/).includes("modify-exercise"),
          },
          ttl,
        );
        res.setHeader("Set-Cookie", cookie + "=" + fresh + options);
        return finish(true);
      }
      if (
        req.method !== "POST" ||
        req.headers.origin !== c.origin ||
        req.headers.host !== new URL(c.origin).host ||
        req.headers["content-type"] !== "application/json" ||
        req.headers["x-roundtrip"] !== "1"
      )
        return reply(
          { error: "Reopen the application at its configured address." },
          403,
        );
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 32768)
          return reply({ error: "Request too large." }, 413);
      }
      const body = JSON.parse(raw);
      saveRequest = body.op === "save";
      if (body.op === "connect") {
        if (body.consent !== "local-v1" || body.transfer !== true)
          return reply(
            { error: "Review both consent choices before connecting." },
            400,
          );
        const state = nonce(),
          browser = nonce();
        db.remove("state", hash);
        db.remove("auth", hash);
        cache.delete(hash);
        db.put("state", db.hash(browser), "", state, 180000);
        res.setHeader("Set-Cookie", cookie + "=" + browser + options);
        return reply({
          url:
            "https://hevy.com/oauth/authorize?" +
            new URLSearchParams({
              client_id: c.client,
              redirect_uri: c.redirect,
              state,
            }),
        });
      }
      const session = db.get("auth", hash);
      const valid = () =>
        session?.consent === "local-v1" &&
        !!db.get("auth", hash) &&
        session.created > (db.get("revoked", session.owner) || 0);
      if (!valid()) {
        if (body.op === "status") return reply({ ready: true });
        return reply(
          {
            error: "Reconnect to the same Hevy account to continue.",
            unsent: saveRequest,
          },
          401,
        );
      }
      const { owner, username, expires, create } = session;
      const account = db.hash(owner + hash);
      const mappingKey = () => {
        const map = db.get("map", owner);
        return map
          ? db.hash(JSON.stringify(map.map((t: { id: string }) => t.id)))
          : undefined;
      };
      if (body.op === "status")
        return reply({
          ready: true,
          username,
          account,
          space: db.hash("space" + owner),
          mappingKey: mappingKey(),
          map: db.get("map", owner),
          expires,
          create,
        });
      if (body.account !== account)
        fail("Connection changed. Check the account again.");
      if (!cache.has(hash))
        cache.set(hash, {
          api: transport(session.token, send),
          until: expires,
        });
      if (body.op === "disconnect") body.op = "clear";
      {
        const result = await operate(
          db,
          {
            api: cache.get(hash)?.api ?? fail("Reconnect to continue."),
            valid,
            owner,
            account,
            create,
            synthetic: !!c.testUsername,
          },
          body,
        );
        if (body.op !== "clear")
          return reply(
            body.op === "map"
              ? { ...result, mappingKey: mappingKey() }
              : result,
          );
        for (const k of cache.keys()) if (!db.get("auth", k)) cache.delete(k);
      }
      db.remove("auth", hash);
      cache.delete(hash);
      res.setHeader("Set-Cookie", cookie + "=; Max-Age=0" + options);
      return reply({ ready: true });
    } catch (e) {
      if (callback) return finish(false);
      if (
        db &&
        e instanceof Problem &&
        e.message.startsWith("Connection expired")
      ) {
        db.remove("auth", db.hash(sid));
        cache.delete(db.hash(sid));
        return reply({ error: e.message, unsent: saveRequest }, 401);
      }
      return reply(
        {
          unsent:
            saveRequest && (e instanceof Problem || e instanceof z.ZodError),
          error:
            e instanceof Problem
              ? e.message
              : e instanceof z.ZodError
                ? "Unexpected or incomplete data. Review your plan and check existing receipts."
                : "Could not verify this request. Check your receipt before continuing.",
        },
        400,
      );
    }
  };
}
