Object.assign(process.env, { NODE_ENV: "production" });
import { createServer } from "node:http";
import next from "next";
import { resolve } from "node:path";
import { store } from "./store.ts";
import { bridge } from "./bridge.ts";
const env = process.env;
const port = Number(env.PORT || 3527),
  hostname = env.RT_BIND || "127.0.0.1";
const origin = env.RT_ORIGIN || "http://127.0.0.1:" + port;
const redirect = env.HEVY_REDIRECT || "http://127.0.0.1:4389/callback";
const enabled = env.RT_ACCESS_APPROVED === "yes";
if (env.RT_REQUIRE_HEVY === "yes" && !enabled)
  throw Error("Connected release requires approved Hevy configuration");
if (
  new URL(origin).origin !== origin ||
  (!origin.startsWith("https://") && origin !== "http://127.0.0.1:" + port)
)
  throw Error("Invalid public origin");
if (
  enabled &&
  (!env.HEVY_CLIENT_ID ||
    !env.HEVY_CLIENT_SECRET ||
    !env.RT_KEY ||
    !env.RT_DATABASE ||
    !env.RT_CONTACT ||
    (origin.startsWith("http:") && !env.RT_TEST_USERNAME) ||
    !env.RT_NOTICE_URL ||
    !/^https:\/\/[^/?#@]+(?:\/[^?#]*)?$/.test(env.RT_NOTICE_URL) ||
    !(
      redirect === origin + "/callback" ||
      (origin.startsWith("http://127.0.0.1:") &&
        redirect === "http://127.0.0.1:4389/callback")
    ))
)
  throw Error("Missing approved integration configuration");
const db = enabled
  ? store(
      resolve(env.RT_DATABASE || ""),
      Buffer.from(env.RT_KEY || "", "base64"),
    )
  : null;
const api = bridge(db, {
  origin,
  redirect,
  client: env.HEVY_CLIENT_ID || "",
  secret: env.HEVY_CLIENT_SECRET || "",
  testUsername: env.RT_TEST_USERNAME,
  allowCreate: env.RT_CREATE === "yes",
});
const app = next({ dev: false, hostname, port });
await app.prepare();
const handle = app.getRequestHandler();
if (db && new URL(redirect).origin !== origin)
  createServer((req, res) => {
    if (req.url?.startsWith("/callback?")) void api(req, res);
    else {
      res.writeHead(404);
      res.end();
    }
  }).listen(4389, "127.0.0.1");
createServer((req, res) => {
  const path = req.url?.split("?")[0];
  if (path === "/health") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      db?.db.prepare("SELECT 1").get();
      res.end(JSON.stringify({ ok: true, configured: !!db }));
    } catch {
      res.writeHead(503);
      res.end();
    }
    return;
  }
  if (path === "/contact") {
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        contact: env.RT_CONTACT || "Local evaluation only",
        notice: env.RT_NOTICE_URL,
      }),
    );
    return;
  }
  if (path === "/bridge" || path === "/callback") {
    void api(req, res);
    return;
  }
  void handle(req, res);
}).listen(port, hostname, () =>
  console.log("ROUNDTRIP listening at " + origin),
);
