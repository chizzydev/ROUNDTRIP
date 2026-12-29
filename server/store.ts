import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHmac,
} from "node:crypto";
export function store(file: string, key: Buffer) {
  if (key.length !== 32) throw Error("Provide a 32 byte encryption key");
  const db = new DatabaseSync(file);
  if (Number(db.prepare("PRAGMA user_version").get()?.user_version) > 2)
    throw Error("Database is newer than this build");
  db.exec(`PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
 BEGIN IMMEDIATE;
 CREATE TABLE IF NOT EXISTS ledger(bucket TEXT, owner TEXT, name TEXT, data BLOB NOT NULL, expires INTEGER NOT NULL,PRIMARY KEY(bucket,owner,name));
 CREATE INDEX IF NOT EXISTS retention ON ledger(expires);
 DELETE FROM ledger WHERE bucket IN ('auth','state','review') AND (SELECT user_version FROM pragma_user_version)=1;
 UPDATE ledger SET expires = expires - 335 * 86400000
 WHERE bucket IN ('intent','map','creation') AND (SELECT user_version FROM pragma_user_version)=1;
 PRAGMA user_version=2; COMMIT;`);
  sweep();
  const hash = (v: string) => createHmac("sha256", key).update(v).digest("hex");
  const get = (bucket: string, owner: string, name = "") => {
    const row = db
      .prepare(
        "SELECT data FROM ledger WHERE bucket=? AND owner=? AND name=? AND expires>?",
      )
      .get(bucket, owner, name, Date.now());
    if (!row) return null;
    const raw = Buffer.from(row.data as Uint8Array);
    const dec = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    dec.setAAD(Buffer.from(JSON.stringify([bucket, owner, name])));
    dec.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([dec.update(raw.subarray(28)), dec.final()]).toString(),
    );
  };
  const put = (
    bucket: string,
    owner: string,
    name: string,
    data: unknown,
    ttl = 30 * 86400000,
  ) => {
    const iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(JSON.stringify([bucket, owner, name])));
    const buf = Buffer.concat([
      cipher.update(JSON.stringify(data)),
      cipher.final(),
    ]);
    db.prepare("INSERT OR REPLACE INTO ledger VALUES(?,?,?,?,?)").run(
      bucket,
      owner,
      name,
      Buffer.concat([iv, cipher.getAuthTag(), buf]),
      bucket === "intent" &&
        data &&
        typeof data === "object" &&
        "created" in data &&
        typeof data.created === "number"
        ? Math.min(Date.now(), data.created) + ttl
        : Date.now() + ttl,
    );
  };
  const list = (bucket: string, owner: string) =>
    db
      .prepare(
        "SELECT name FROM ledger WHERE bucket=? AND owner=? AND expires>?",
      )
      .all(bucket, owner, Date.now())
      .map((r) => get(bucket, owner, String(r.name)));
  const remove = (bucket: string, owner: string, name = "") =>
    db
      .prepare("DELETE FROM ledger WHERE bucket=? AND owner=? AND name=?")
      .run(bucket, owner, name);
  function tx<T>(fn: () => T) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      db.exec("COMMIT");
      return value;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function purge(owner: string) {
    for (const r of db
      .prepare("SELECT owner FROM ledger WHERE bucket='auth'")
      .all()) {
      const sid = String(r.owner);
      if (get("auth", sid)?.owner === owner) remove("auth", sid);
    }
    db.prepare("DELETE FROM ledger WHERE owner=?").run(owner);
  }
  function sweep() {
    db.prepare("DELETE FROM ledger WHERE expires<=?").run(Date.now());
  }
  return { db, hash, get, put, remove, list, tx, purge, sweep };
}
export type Store = ReturnType<typeof store>;
