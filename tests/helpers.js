import { spawn } from "node:child_process";
import { io } from "socket.io-client";
export async function startServer(port, args = ["--production"], env = {}) {
  const child = spawn(process.execPath, ["server/index.js", ...args], {
    env: { ...process.env, PORT: String(port), ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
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
