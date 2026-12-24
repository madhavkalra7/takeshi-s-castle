import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { io } from "socket.io-client";
// Accounts go into a folder of their own, never into a real database.
export async function startServer(port, entry = "server/index.js") {
  const data = mkdtempSync(join(tmpdir(), "headlong-")),
    child = spawn(process.execPath, [entry, "--production"], {
      env: {
        ...process.env,
        PORT: String(port),
        DATA_DIR: data,
        // Whoever runs this may have real settings.
        ENV_FILE: "",
        DATABASE_URL: "",
        MONGODB_URI: "",
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
  child.once("exit", () =>
    rmSync(data, { recursive: true, force: true, maxRetries: 5 }),
  );
  const s = {
    child,
    url: `http://127.0.0.1:${port}`,
    log: "",
    stop: () => child.kill(),
  };
  child.stdout.on("data", (d) => (s.log += d));
  child.stderr.on("data", (d) => (s.log += d));
  for (let i = 0; i < 200; i++) {
    if (child.exitCode !== null) throw new Error(s.log);
    try {
      if ((await fetch(s.url + "/health")).ok) return s;
    } catch {}
    await new Promise((r) => setTimeout(r, 50));
  }
  s.stop();
  throw new Error("server did not start: " + s.log);
}
export async function client(url) {
  const s = io(url, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
  });
  await new Promise(
    (ok, no) => (s.on("connect", ok), s.on("connect_error", no)),
  );
  s.ask = (e, d = {}) =>
    new Promise((r) =>
      s.timeout(5000).emit(e, d, (err, v) => r(err ? { error: "timeout" } : v)),
    );
  s.next = (e, ms = 15000) =>
    new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error("no " + e)), ms);
      s.once(e, (v) => (clearTimeout(t), ok(v)));
    });
  return s;
}
