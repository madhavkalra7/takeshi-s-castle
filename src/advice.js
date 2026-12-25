// What to do next, in a few words.
export function advice(course, me, mate) {
  if (!me || me.done || !mate)
    return me?.done && !mate?.done ? "Your partner is still on the way" : "";
  const near = (p, q) => Math.hypot(p.x - q[0], p.z - q[2]) < 1;
  for (const s of course.stations) {
    const before = me.z > s.near - 0.2,
      waits = !mate.done && mate.z > s.near - 0.2;
    if (!before && !waits) continue;
    if (before && me.z > s.a[2] + 7) return "";
    if (before && waits)
      return near(mate, s.a)
        ? "Your partner holds it. Go!"
        : near(me, s.a)
          ? "Stay here until your partner is through"
          : "One of you stands on the plate, the other goes";
    if (before)
      return near(mate, s.b)
        ? "Now you. Go!"
        : "Wait for your partner to hold it";
    return near(me, s.b)
      ? "Stay here, your partner is coming"
      : "Stand on the plate for your partner";
  }
  return "";
}
