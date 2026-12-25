import test from "node:test";
import assert from "node:assert/strict";
import {
  many,
  number,
  offer,
  readCode,
  standing,
  streak,
  until,
} from "../src/ui/rules.js";
import { DRAWN, bust, icon, picture } from "../src/ui/icons.js";
import {
  BONUS,
  CATALOG,
  KINDS,
  PLAIN,
  item,
  levelOf,
  xpFor,
} from "../shared/catalog.js";
import { dayOf } from "../shared/daily.js";

const profile = (more) => ({
  coins: 200,
  xp: 250,
  level: levelOf(250),
  owned: { colour: ["royal"], hat: ["straw"], dance: [] },
  look: { ...PLAIN, hat: "straw" },
  ...more,
});

test("an item is worn, owned, locked, too dear or for sale", () => {
  const p = profile();
  assert.equal(p.level, 3);
  assert.deepEqual(offer(p, "hat", "straw"), { state: "worn" });
  assert.deepEqual(offer(p, "hat", "none"), { state: "own" });
  assert.deepEqual(offer(p, "colour", "royal"), { state: "own" });
  assert.deepEqual(offer(p, "hat", "sweatband"), { state: "buy", left: 120 });
  assert.deepEqual(offer(p, "hat", "beanie"), { state: "poor", need: 20 });
  // The level comes first: coins alone would not help.
  assert.deepEqual(offer(p, "hat", "crown"), { state: "level", need: 12 });
  assert.deepEqual(offer(null, "hat", "cap"), { state: "wait" });
  assert.deepEqual(offer(p, "hat", "halo"), { state: "wait" });
  assert.deepEqual(offer(p, "wings", "cap"), { state: "wait" });
});
test("exactly enough coins and exactly the right level are enough", () => {
  const cowboy = item("hat", "cowboy"),
    p = profile({ coins: cowboy.price, level: cowboy.level });
  assert.deepEqual(offer(p, "hat", "cowboy"), { state: "buy", left: 0 });
  assert.equal(offer({ ...p, level: 2 }, "hat", "cowboy").state, "level");
  assert.equal(offer({ ...p, coins: 649 }, "hat", "cowboy").state, "poor");
});
test("everything can be bought once the player is rich and seasoned", () => {
  const p = profile({ coins: 1e6, level: 99, look: { ...PLAIN } });
  for (const kind of KINDS)
    for (const i of CATALOG[kind])
      assert.equal(
        offer(p, kind, i.id).state,
        i.id === PLAIN[kind]
          ? "worn"
          : !i.price || p.owned[kind].includes(i.id)
            ? "own"
            : i.season
              ? "season"
              : "buy",
      );
});

test("the level bar follows the catalogue's levels", () => {
  assert.deepEqual(standing(0), { level: 1, have: 0, need: 100, part: 0 });
  for (let level = 1; level < 30; level++) {
    const from = xpFor(level),
      need = xpFor(level + 1) - from;
    assert.deepEqual(standing(from), { level, have: 0, need, part: 0 });
    const last = standing(from + need - 1);
    assert.equal(last.level, level);
    assert.ok(last.part > 0.98 && last.part < 1);
  }
  for (const odd of [undefined, null, NaN, -50, "x"])
    assert.deepEqual(standing(odd), standing(0));
});

test("a streak counts today, waits for today and ends after a missed day", () => {
  const today = "2026-03-01",
    next = (n) => BONUS.daily + BONUS.streak * n;
  assert.deepEqual(streak({ last: today, streak: 3 }, today), {
    days: 3,
    done: true,
    next: next(4),
  });
  // Across the end of February.
  assert.deepEqual(streak({ last: "2026-02-28", streak: 3 }, today), {
    days: 3,
    done: false,
    next: next(4),
  });
  assert.deepEqual(streak({ last: "2026-02-27", streak: 9 }, today), {
    days: 0,
    done: false,
    next: next(1),
  });
  assert.equal(streak({ last: today, streak: 40 }, today).next, next(5));
  for (const none of [undefined, null, { last: null, streak: 0 }])
    assert.deepEqual(streak(none, dayOf(0)), {
      days: 0,
      done: false,
      next: next(1),
    });
});

test("times, amounts and plurals read well", () => {
  const min = 6e4;
  assert.equal(until(-5), "less than a minute");
  assert.equal(until(59e3), "less than a minute");
  assert.equal(until(min), "1 min");
  assert.equal(until(59 * min), "59 min");
  assert.equal(until(312 * min + 5e3), "5 h 12 min");
  assert.equal(until(1440 * min), "24 h 0 min");
  assert.equal(number(98765), "98,765");
  assert.equal(many(1, "coin"), "1 coin");
  assert.equal(many(0, "coin"), "0 coins");
  assert.equal(many(1234, "coin"), "1,234 coins");
});

test("a code is found in whatever people type or paste", () => {
  const code = "K7QM-2XPD-9WRT-HB4N";
  for (const raw of [
    code,
    code.toLowerCase(),
    " k7qm 2xpd 9wrt hb4n ",
    "K7QM2XPD9WRTHB4N",
    "K7QM–2XPD–9WRT–HB4N",
    `My HEADLONG player code: ${code}`,
    `"${code}".\nSee you there!`,
  ])
    assert.deepEqual(readCode(raw), { text: code, ok: true, wrong: "" }, raw);
});
test("a code that cannot be right says why", () => {
  assert.deepEqual(readCode(""), { text: "", ok: false, wrong: "" });
  assert.deepEqual(readCode(null), readCode(""));
  assert.deepEqual(readCode("k7qm2"), {
    text: "K7QM-2",
    ok: false,
    wrong: "11 signs missing.",
  });
  assert.equal(readCode("K7QM-2XPD-9WRT-HB4").wrong, "1 sign missing.");
  const odd = readCode("K7QM-2XPD-9WRT-HO40");
  assert.equal(odd.ok, false);
  assert.match(odd.wrong, /never have O or 0/);
  const long = readCode("K7QM-2XPD-9WRT-HB4N7");
  assert.equal(long.ok, false);
  assert.match(long.wrong, /too long/);
});

test("every hat, dance and colour has its own picture", () => {
  for (const { id } of CATALOG.hat) assert.ok(DRAWN.hats[id], id);
  for (const { id } of CATALOG.dance) assert.ok(DRAWN.dances[id], id);
  for (const { id, hex } of CATALOG.colour)
    assert.match(
      picture("colour", id),
      hex === undefined
        ? /#i-hanger/
        : new RegExp(`background-color:#${hex.toString(16).padStart(6, "0")}`),
    );
  for (const sign of ["coin", "lock", "tick", "turn", "clear", "night", "rain"])
    assert.match(icon(sign), new RegExp(`#i-${sign}"`));
  // An item added later must not break the page before it is drawn.
  assert.match(icon("halo"), /#i-none/);
  assert.match(bust({ colour: "ice", hat: "crown" }), /#f1f4f5.*#i-crown/);
  assert.doesNotMatch(bust(PLAIN), /style=/);
});
