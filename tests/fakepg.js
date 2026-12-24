import net from "node:net";
import { once } from "node:events";
// A pretend Postgres. The real driver talks to it over a real socket in the real
// protocol, and it runs the real statements, only on SQLite. Like the pooled
// address of a hosted database it refuses startup settings it does not know.
const KNOWN = ["user", "database", "client_encoding", "application_name"],
  // Column types, so that the driver turns the text into the same values.
  TYPES = { data: 3802, look: 3802, secs: 701, level: 23, place: 23, n: 23 };
const int = (n, size = 4) => {
  const b = Buffer.alloc(size);
  b.writeIntBE(n, 0, size);
  return b;
};
const message = (type, ...parts) => {
  const body = Buffer.concat(
    parts.map((p) => (typeof p === "string" ? Buffer.from(p + "\0") : p)),
  );
  return Buffer.concat([Buffer.from(type), int(body.length + 4), body]);
};
const failure = (severity, code, text) =>
  message("E", "S" + severity, "C" + code, "M" + text, Buffer.alloc(1));
const READY = message("Z", Buffer.from("I"));

export const sqlite = await import("node:sqlite").catch(() => null);
export async function fakePostgres() {
  const db = new sqlite.DatabaseSync(":memory:"),
    sockets = new Set();
  let clock = 0;
  db.function("now", () => ++clock);
  const fake = {
    sockets,
    slow: 0, // milliseconds to wake up for a new connection
    refuse: null, // [code, text] for every new connection
    // Called with each statement; may return "drop", "hang" or [code, text].
    fault: () => null,
    statements: [],
    drop(goodbye) {
      for (const s of sockets)
        if (goodbye)
          s.end(
            failure(
              "FATAL",
              "57P01",
              "terminating connection due to administrator command",
            ),
          );
        else s.destroy();
    },
    async stop() {
      server.close();
      this.drop();
      if (server.listening) await once(server, "close");
    },
    async start(port = 0) {
      server.listen(port, "127.0.0.1");
      await once(server, "listening");
      this.port = server.address().port;
      this.url = `postgres://player:s3cretword@127.0.0.1:${this.port}/headlong`;
    },
  };
  function run(socket, sql, args) {
    fake.statements.push(sql);
    const fault = fake.fault(sql, args);
    if (fault === "drop") return socket.destroy();
    if (fault === "hang") return;
    const out = args ? [message("1"), message("2")] : [];
    try {
      if (fault) throw Object.assign(Error(fault[1]), { state: fault[0] });
      if (!args) db.exec(sql);
      else if (!/^\s*select/i.test(sql)) {
        db.prepare(sql).run(named(args));
        out.push(message("n"));
      } else {
        const rows = db.prepare(sql).all(named(args)),
          names = Object.keys(rows[0] ?? {});
        out.push(
          message(
            "T",
            int(names.length, 2),
            ...names.flatMap((n) => [
              n,
              int(0),
              int(0, 2),
              int(TYPES[n] ?? 25),
              int(-1, 2),
              int(-1),
              int(0, 2),
            ]),
          ),
        );
        for (const row of rows)
          out.push(
            message(
              "D",
              int(names.length, 2),
              ...names.flatMap((n) => {
                const text = Buffer.from(String(row[n]));
                return [int(text.length), text];
              }),
            ),
          );
      }
      out.push(message("C", "OK"));
    } catch (e) {
      out.push(failure("ERROR", e.state ?? "42601", e.message));
    }
    socket.write(Buffer.concat([...out, READY]));
  }
  const named = (args) =>
    Object.fromEntries(args.map((a, i) => ["$" + (i + 1), a]));
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    let data = Buffer.alloc(0),
      started = false,
      sql,
      args;
    socket.on("data", (chunk) => {
      data = Buffer.concat([data, chunk]);
      for (;;) {
        const head = started ? 5 : 4;
        if (data.length < head) return;
        const end = data.readInt32BE(head - 4) + head - 4;
        if (data.length < end) return;
        const type = started ? String.fromCharCode(data[0]) : "start",
          body = data.subarray(head, end);
        data = data.subarray(end);
        if (type === "start") {
          // A question about encryption: no.
          if (body.readInt32BE(0) === 80877103) {
            socket.write("N");
            continue;
          }
          started = true;
          const odd = body
            .toString("utf8", 4)
            .split("\0")
            .find((k, i) => i % 2 === 0 && k && !KNOWN.includes(k));
          const no =
            fake.refuse ??
            (odd && ["08P01", "unsupported startup parameter: " + odd]);
          if (no) socket.end(failure("FATAL", ...no));
          else
            setTimeout(
              () =>
                socket.writable &&
                socket.write(Buffer.concat([message("R", int(0)), READY])),
              fake.slow,
            );
        } else if (type === "Q")
          run(socket, body.toString("utf8", 0, body.length - 1));
        else if (type === "P") sql = body.toString().split("\0")[1];
        else if (type === "B") args = bound(body);
        else if (type === "S") run(socket, sql, args);
        else if (type === "X") socket.end();
      }
    });
  });
  // The values of a Bind message, as text.
  function bound(body) {
    let at = body.indexOf(0) + 1;
    at = body.indexOf(0, at) + 1;
    at += 2 + 2 * body.readInt16BE(at);
    const values = [];
    for (let n = body.readInt16BE(at), i = ((at += 2), 0); i < n; i++) {
      const size = body.readInt32BE(at);
      at += 4;
      values.push(size < 0 ? null : body.toString("utf8", at, at + size));
      at += Math.max(0, size);
    }
    return values;
  }
  await fake.start();
  return fake;
}
