/* global __FILES__ */
// Where a file of the game lives. The fingerprint changes with its content, so
// browsers may keep it for good. Without one (tests) the plain name does.
const MARKS = typeof __FILES__ === "undefined" ? {} : __FILES__;
export const file = (path) =>
  `/game/${path}${MARKS[path] ? `?v=${MARKS[path]}` : ""}`;
// The half-size copy of a picture, where there is one (tools/smaller.py).
export const half = (path) => {
  const small = path.replace(/\.webp$/, ".small.webp");
  return MARKS[small] ? small : path;
};
export const known = (path) => !!MARKS[path];
