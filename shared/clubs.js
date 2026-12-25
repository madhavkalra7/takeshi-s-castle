// Clubs: a name, three or four letters and a flag, for up to thirty people.
export const CLUB_SIZE = 30,
  PRIZES = [500, 300, 200], // coins for everybody who helped, last week's top three
  PATTERNS = ["plain", "halves", "stripes", "cross", "sun", "chevron"],
  INKS = [
    "#d8342b",
    "#e8622a",
    "#f2b632",
    "#3f8f4f",
    "#1f8a8c",
    "#2f6fb5",
    "#6a4fa3",
    "#c2417c",
    "#f4efe4",
    "#1b2a30",
  ];
export function cleanFlag(f) {
  const n = (v, most, other) =>
    Number.isInteger(v) && v >= 0 && v < most ? v : other;
  return {
    a: n(f?.a, INKS.length, 1),
    b: n(f?.b, INKS.length, 8),
    p: n(f?.p, PATTERNS.length, 1),
  };
}
// The flag as a small picture. Takes only cleaned flags.
export function flagSvg(raw) {
  const f = cleanFlag(raw),
    a = INKS[f.a],
    b = INKS[f.b],
    on = {
      plain: "",
      halves: `<path fill="${b}" d="M0 12h36v12H0z"/>`,
      stripes: `<path fill="${b}" d="M0 5h36v5H0zM0 14h36v5H0z"/>`,
      cross: `<path fill="${b}" d="M10 0h5v24h-5zM0 9.5h36v5H0z"/>`,
      sun: `<circle fill="${b}" cx="18" cy="12" r="6.5"/>`,
      chevron: `<path fill="${b}" d="M0 0l16 12L0 24z"/>`,
    }[PATTERNS[f.p]];
  return `<svg class="flag" viewBox="0 0 36 24" width="36" height="24" aria-hidden="true"><path fill="${a}" d="M0 0h36v24H0z"/>${on}</svg>`;
}
