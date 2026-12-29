import { DatabaseSync } from "node:sqlite";
import { mkdirSync, lstatSync } from "node:fs";

const mounted = process.env.RAILWAY_VOLUME_MOUNT_PATH === "/data";
const dir = "/data/roundtrip";
if (mounted && process.getuid() !== 1000) throw Error("Expected unprivileged node user");
if (process.env.RAILWAY_SERVICE_ID && !mounted) throw Error("Missing /data volume");
if (mounted) {

  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!lstatSync(dir).isDirectory()) throw Error("Invalid volume directory");
  const filename = dir + "/readiness.sqlite";
  const db = new DatabaseSync(filename);
  db.exec("CREATE TABLE IF NOT EXISTS probe (id INTEGER PRIMARY KEY, boots INTEGER NOT NULL)");
  const row = db.prepare("INSERT INTO probe VALUES(1,1) ON CONFLICT(id) DO UPDATE SET boots=boots+1 RETURNING boots").get();
  db.close();
  const reader = new DatabaseSync(filename, { readOnly: true });
  const saved = reader.prepare("SELECT boots FROM probe WHERE id=1").get();
  reader.close();
  if (!saved || saved.boots !== row.boots) throw Error("Readback failed");
  console.info("SQLite volume verified, uid", process.getuid(), "boot", saved.boots);

}
await import("./start.ts");
