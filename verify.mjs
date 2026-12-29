import { spawn } from "node:child_process";
import { once } from "node:events";
const child = spawn(process.execPath, ["server/start.ts"], {
  stdio: ["ignore", "pipe", "inherit"],
  env: {
    ...process.env,
    PORT: "3537",
    RT_ACCESS_APPROVED: "no",
    RT_ORIGIN: "http://127.0.0.1:3537",
    NEXT_TELEMETRY_DISABLED: "1",
  },
});
try {
  while (
    !(await once(child.stdout, "data"))[0].toString().includes("listening")
  ) {}
  process.argv[2] = "http://127.0.0.1:3537";
  await import("./metrics.mjs");
  await import("./inspect.mjs");
  await import("./browser.mjs");
  await import("./tests/scrollbar.mjs");
  await import("./tests/mobile.mjs");
  await import("./tests/tour.mjs");
} finally {
  child.kill();
}
