// Memory Floor: pictures light up on the tiles, then go dark. One picture is
// called, and a moment later every tile without it drops into the lake. All of
// it follows from the seed, so nothing has to be sent.
export const ROW = 5,
  PITCH = 3.2,
  SIGNS = ["mango", "star", "moon", "drop", "heart", "leaf"];
const SAFE = [6, 5, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1];
export const tilePos = (i) => [
  ((i % ROW) - (ROW - 1) / 2) * PITCH,
  (Math.floor(i / ROW) - (ROW - 1) / 2) * PITCH,
];
// r: a random generator of the course. Times are seconds after GO.
export function score(r) {
  const list = [];
  let t = 1;
  SAFE.forEach((n, k) => {
    const show = Math.max(2.6, 5.2 - k * 0.3),
      think = Math.max(2.5, 4.4 - k * 0.2),
      ask = Math.floor(r() * SIGNS.length),
      order = Array.from({ length: ROW * ROW }, (_, i) => [r(), i])
        .sort((a, b) => a[0] - b[0])
        .map((x) => x[1]),
      signs = new Array(ROW * ROW),
      rest = SIGNS.map((_, i) => i).filter((i) => i !== ask);
    order.forEach(
      (tile, i) => (signs[tile] = i < n ? ask : rest[i % rest.length]),
    );
    list.push({
      at: t,
      dark: t + show,
      drop: t + show + think,
      back: t + show + think + 2.4,
      ask,
      signs,
    });
    t += show + think + 3;
  });
  return list;
}
// The turn that is on, t seconds after GO, and what part of it.
export function turnAt(quiz, t) {
  const k = quiz.findLastIndex((q) => t >= q.at);
  if (k < 0) return { k: -1, q: quiz[0], part: "wait" };
  const q = quiz[k];
  return {
    k,
    q,
    part:
      t < q.dark ? "show" : t < q.drop ? "call" : t < q.back ? "drop" : "wait",
  };
}
