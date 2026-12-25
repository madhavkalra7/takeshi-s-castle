// A snapshot of the race as bytes. Sent twenty times a second to everyone, it
// is most of what the game costs on mobile data.
//
//   u8 how many people, then 18 bytes for each: id, x y z yaw vx vy vz, flags
//   and for whoever is in the race, all about their own body: two u32 saying
//   which fields follow, then a float32 for each.
const ROW = 18,
  // Centimetres reach 327 metres either way; a turn is cut finer.
  CM = 100,
  TURN = 10000,
  FULL = 2 * Math.PI;
// Always there, and left out while zero.
const PLAIN = [
  "x",
  "y",
  "z",
  "vx",
  "vy",
  "vz",
  "yaw",
  "ground",
  "air",
  "stun",
  "safe",
  "dive",
  "diveCd",
  "jumpBuf",
  "jumped",
  "down",
  "cp",
  "done",
  "out",
  "slip",
  "gx",
  "gy",
  "gz",
  "slot",
  "egg",
  "lost",
  "rope",
  "boon",
  "boonFor",
];
// Only in some games. Whether they are there at all matters to the physics.
const SOME = [
  "ball",
  "charge",
  "shot",
  "wind",
  "tired",
  "pace",
  "bomb",
  "crown",
  "team",
  "guard",
  "raid",
  "sit",
];
export const BODY = [...PLAIN, ...SOME];
const whole = (v, k) =>
  Math.max(-32767, Math.min(32767, Math.round((v || 0) * k)));

// `rows` as Room.snapshot() makes them, `me` the body of the one it goes to.
export function pack(rows, me) {
  const sent = me
      ? BODY.map((k, i) => {
          const v = me[k];
          return i < PLAIN.length ? !!v : v !== undefined;
        })
      : [],
    size =
      1 + rows.length * ROW + (me ? 8 + sent.filter(Boolean).length * 4 : 0),
    out = new Uint8Array(size),
    d = new DataView(out.buffer);
  let o = 1;
  out[0] = rows.length;
  for (const a of rows) {
    d.setUint16(o, a[0]);
    for (const i of [1, 2, 3, 5, 6, 7]) d.setInt16(o + i * 2, whole(a[i], CM));
    d.setInt16(o + 8, whole(a[4] - FULL * Math.round(a[4] / FULL), TURN));
    d.setUint16(o + 16, a[8]);
    o += ROW;
  }
  if (!me) return out;
  const at = o;
  o += 8;
  const bits = [0, 0];
  BODY.forEach((k, i) => {
    if (!sent[i]) return;
    bits[i >> 5] |= 1 << (i & 31);
    d.setFloat32(o, me[k]);
    o += 4;
  });
  d.setUint32(at, bits[0] >>> 0);
  d.setUint32(at + 4, bits[1] >>> 0);
  return out;
}
// `bytes` is an ArrayBuffer in a browser and a Buffer in Node.
export function unpack(bytes) {
  const d = bytes.buffer
      ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : new DataView(bytes),
    p = [];
  let o = 1;
  for (let n = d.getUint8(0); n > 0; n--, o += ROW) {
    const cm = (i) => d.getInt16(o + i * 2) / CM;
    p.push([
      d.getUint16(o),
      cm(1),
      cm(2),
      cm(3),
      d.getInt16(o + 8) / TURN,
      cm(5),
      cm(6),
      cm(7),
      d.getUint16(o + 16),
    ]);
  }
  if (o >= d.byteLength) return { p };
  const bits = [d.getUint32(o), d.getUint32(o + 4)],
    me = {};
  o += 8;
  BODY.forEach((k, i) => {
    if (bits[i >> 5] & (1 << (i & 31))) {
      me[k] = d.getFloat32(o);
      o += 4;
    } else if (i < PLAIN.length) me[k] = 0;
  });
  return { p, me };
}
