// Small pictures for the panels, drawn once into the page and used by name:
// icon("cap") is markup that shows the drawing `cap` wherever it is put.
import { item } from "../../shared/catalog.js";
const grad = (id, x1, y1, x2, y2, ...stops) =>
  `<linearGradient id="g-${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const fill = (id, d, more = "") =>
  `<path d="${d}" fill="url(#g-${id})" ${more}/>`;
const flat = (c, d) => `<path d="${d}" fill="${c}"/>`;
const line = (c, w, d, more = "") =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" ${more}/>`;
const clip = (id, d, inside) =>
  `<clipPath id="g-${id}"><path d="${d}"/></clipPath><g clip-path="url(#g-${id})">${inside}</g>`;
const spread = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const DARK = "rgba(0,0,0,.24)",
  LIGHT = "rgba(255,255,255,.3)";

// Hats, 64 x 48, lit from the upper left.
const HATS = {
  none:
    grad("none", 20, 8, 46, 46, [0, "#7d989c"], [1, "#4a656a"]) +
    fill(
      "none",
      "M32 6c6.2 0 9.6 4.4 9.4 10.6-.2 5-2 9.2-4.8 11.2l.3 3.6c1 2.4 13.6 4 15.1 14.6H12c1.5-10.6 14.1-12.2 15.1-14.6l.3-3.6c-2.8-2-4.6-6.2-4.8-11.2C22.4 10.4 25.8 6 32 6z",
    ),
  sweatband:
    grad(
      "sb",
      8,
      12,
      56,
      40,
      [0, "#ffffff"],
      [0.5, "#ece6da"],
      [1, "#a9a394"],
    ) +
    flat("#8b8577", "M8 21a24 9.5 0 0 1 48 0 24 9.5 0 0 1-48 0z") +
    flat(
      "#6c675c",
      "M11.5 21.5a20.5 7 0 0 1 41 0c-3-3-11-4.6-20.5-4.6s-17.5 1.6-20.5 4.6z",
    ) +
    fill(
      "sb",
      "M8 20.5c1.5 5.3 12 9 24 9s22.5-3.7 24-9V32c0 5.5-10.5 9.8-24 9.8S8 37.5 8 32z",
    ) +
    clip(
      "sbc",
      "M8 20.5c1.5 5.3 12 9 24 9s22.5-3.7 24-9V32c0 5.5-10.5 9.8-24 9.8S8 37.5 8 32z",
      line("#e8622a", 2.8, "M7 24c2 6.5 13 9.9 25 9.9S55 30.5 57 24") +
        line("#1f8a8c", 2.8, "M7 28.4c2 6.5 13 9.9 25 9.9s23-3.4 25-9.9") +
        spread(8, (i) =>
          line(
            "rgba(60,50,30,.2)",
            0.7,
            `M7 ${20.5 + i * 1.6}c2 6.5 13 9.9 25 9.9s23-3.4 25-9.9`,
            `stroke-dasharray=".9 .9" stroke-dashoffset="${i % 2 ? 0.9 : 0}"`,
          ),
        ),
    ),
  cap:
    grad(
      "cap",
      12,
      8,
      44,
      38,
      [0, "#ff9c62"],
      [0.45, "#e8622a"],
      [1, "#9c3810"],
    ) +
    grad("cap2", 26, 30, 60, 40, [0, "#f98048"], [1, "#b9480f"]) +
    flat(
      "#5d2008",
      "M23.5 37c3 3 8 3.9 14.5 3.3 8-.7 16-2.3 24.2-2.3-6-3.5-36-4-38.7-1z",
    ) +
    fill(
      "cap",
      "M8 32C7 17 16 8.5 28 8.5c11 0 18.5 7.5 19.3 21C40 33.5 30 35.5 20 35.5c-6 0-10-1.2-12-3.5z",
    ) +
    fill(
      "cap2",
      "M24 35.3c8-.6 17-2.9 23.2-6.6C54 29.4 60.8 33 62.2 38c-5-1.5-15-1.6-24.2-.1-7 1.2-13 1.1-14.5-.9-.5-.7-.2-1.5.5-1.7z",
    ) +
    line(DARK, 1, "M28 8.7C21.5 14 18.6 24 19 35.3M28 8.7c6.5 4 11 12 12 24") +
    line(
      LIGHT,
      0.7,
      "M26.7 9.4C20 15 17 25 17.5 35M26.5 37.4c9 .4 20-3 33-1.6",
      'stroke-dasharray="1.3 1.3"',
    ) +
    flat("#c2521f", "M25.2 8.6a2.8 1.5 0 0 1 5.6 0 2.8 1.2 0 0 1-5.6 0z") +
    `<path d="M9 25 13 7h4l-1.5 7h5L22 7h4l-4 18h-4l1.7-7.5h-5L13 25z" transform="translate(20.5 12.5) scale(.52)" fill="#f3efe6"/>`,
  safa:
    grad(
      "sf",
      14,
      6,
      52,
      40,
      [0, "#f0508f"],
      [0.5, "#c4145f"],
      [1, "#7a0a3a"],
    ) +
    fill("sf", "M9 32C6 17 16 5 32 5s26 12 23 27c-2 6-12 8-23 8S11 38 9 32z") +
    clip(
      "sfc",
      "M9 32C6 17 16 5 32 5s26 12 23 27c-2 6-12 8-23 8S11 38 9 32z",
      spread(7, (i) =>
        line(
          i % 2 ? "#f2b632" : "rgba(90,0,45,.5)",
          i % 2 ? 2.2 : 1.4,
          `M${2 + i * 8} 40C${8 + i * 8} 26 ${18 + i * 7} 14 ${26 + i * 7} 4`,
        ),
      ),
    ) +
    flat("#f2b632", "M32 24a5 5 0 1 0 .1 0z") +
    flat("#1b8f5a", "M32 26.4a2.6 2.6 0 1 0 .1 0z"),
  beanie:
    grad(
      "bn",
      16,
      6,
      50,
      36,
      [0, "#4cc4b9"],
      [0.45, "#1f8f8d"],
      [1, "#0c4a4f"],
    ) +
    grad(
      "bn2",
      10,
      26,
      54,
      42,
      [0, "#5bd0c4"],
      [0.5, "#249a97"],
      [1, "#0f5559"],
    ) +
    fill("bn", "M11.8 31C10.5 14.5 19.5 6 32 6s21.5 8.5 20.2 25z") +
    clip(
      "bnc",
      "M11.8 31C10.5 14.5 19.5 6 32 6s21.5 8.5 20.2 25z",
      spread(11, (i) => {
        const k = i - 5,
          d = `M${32 + k * 0.9} 6.6C${32 + k * 3.1} 11 ${32 + k * 4} 20 ${32 + k * 3.9} 30`;
        return (
          line("rgba(0,30,34,.38)", 1.3, d) +
          line(
            "rgba(255,255,255,.2)",
            1.2,
            d,
            'transform="translate(1.7 0)" stroke-dasharray="1.5 .8"',
          )
        );
      }),
    ) +
    flat(
      "rgba(0,25,30,.45)",
      "M10.5 28.5c8 2.6 35 2.6 43 0v2.5c-8 2.5-35 2.5-43 0z",
    ) +
    fill(
      "bn2",
      "M9 32.5c0-2.6 1.5-3.7 4-3.2 10 2 28 2 38 0 2.5-.5 4 .6 4 3.2v5c0 2.4-1.3 3.7-3.6 4.2-11.4 2.4-27.4 2.4-38.8 0C10.3 41.2 9 39.9 9 37.5z",
    ) +
    spread(14, (i) => {
      const x = 11.6 + i * 3.14;
      return (
        line("rgba(0,30,34,.36)", 1.2, `M${x} 31v10.3`) +
        line(
          "rgba(255,255,255,.22)",
          1.1,
          `M${x + 1.5} 31v10.5`,
          'stroke-dasharray="1.4 .7"',
        )
      );
    }),
  hardhat:
    grad(
      "hh",
      16,
      8,
      50,
      36,
      [0, "#fff0a6"],
      [0.4, "#f8c22b"],
      [1, "#a96c04"],
    ) +
    grad(
      "hh2",
      8,
      30,
      58,
      42,
      [0, "#ffe07a"],
      [0.5, "#eeb01c"],
      [1, "#a66a05"],
    ) +
    fill(
      "hh",
      "M12 33C10.5 16.5 20 7.5 32.5 7.5S54 16 53 32.5c-12 4-30 4-41 .5z",
    ) +
    line(
      DARK,
      1.1,
      "M19.5 12C16 18 15 26 15.6 34M46.5 12.5c3 5.5 4 13 3.5 21",
    ) +
    fill(
      "hh2",
      "M27 6.6c3-.9 7.5-.9 10.5 0C39 15 39.3 25 38.8 35.8l-13.2.1C25 25 25.5 15 27 6.6z",
    ) +
    line(
      "rgba(110,66,0,.45)",
      0.9,
      "M27 6.6C25.5 15 25 25 25.6 35.9M37.5 6.6c1.5 8.4 1.8 18.4 1.3 29.2",
    ) +
    line(
      "rgba(255,255,255,.75)",
      1.2,
      "M29.2 8.6c-1.2 7-1.7 15-1.5 24",
      'stroke-linecap="round"',
    ) +
    fill(
      "hh2",
      "M8 34.2c0-2 1.6-2.7 4-2 12 3.6 29 3.6 41 0 4.6 0 8.3 1.8 9 5C55 41.3 44 43 32 43s-20.5-2-24-5.6z",
    ) +
    line(
      "rgba(255,255,255,.6)",
      0.9,
      "M10 34.5c13 4.3 31 4.2 43.5.2 3 .1 5.3 1 6.8 2.3",
      'stroke-linecap="round"',
    ) +
    line(
      "rgba(90,52,0,.5)",
      1,
      "M8.6 38c3.9 3 12 4.5 23.4 4.5 12 0 22.5-1.7 29.5-5.4",
    ),
  straw:
    grad(
      "st",
      14,
      10,
      50,
      38,
      [0, "#fbe6a8"],
      [0.5, "#dcb35c"],
      [1, "#96692a"],
    ) +
    grad(
      "st2",
      4,
      28,
      60,
      44,
      [0, "#fdeab2"],
      [0.5, "#dfb865"],
      [1, "#a4742f"],
    ) +
    fill(
      "st2",
      "M2.5 34.5C3 29 15 26 32 26s29 3 29.5 8.5S48 44 32 44 2 40 2.5 34.5z",
    ) +
    spread(4, (i) =>
      line(
        "rgba(110,70,15,.4)",
        0.8,
        `M${4.5 + i * 3} ${35 - i * 0.2}C${6 + i * 3} ${39.9 - i * 0.9} 18 ${42.4 - i * 1.4} 32 ${42.4 - i * 1.4}s${26 - i * 3}-2.5 ${27.5 - i * 3}-${7.4 - i * 1.2}`,
        'stroke-dasharray="1.8 .9"',
      ),
    ) +
    flat(
      "rgba(70,42,5,.4)",
      "M15 34c4 4.3 30 4.3 34 0 2 2-4 5.5-17 5.5S13 36 15 34z",
    ) +
    fill(
      "st",
      "M16.5 34C15 19 18 8.5 32 8.5S49 19 47.5 34c-6 3.5-25 3.5-31 0z",
    ) +
    spread(5, (i) =>
      line(
        "rgba(110,70,15,.36)",
        0.8,
        `M${17.6 - i * 0.1 + (i > 2 ? (i - 2) * 1.8 : 0)} ${24.5 - i * 3.3}c7 2.6 ${21.8 - (i > 2 ? (i - 2) * 3.4 : 0)} 2.6 ${28.8 - (i > 2 ? (i - 2) * 3.6 : 0)} 0`,
        'stroke-dasharray="1.8 .9"',
      ),
    ) +
    flat(
      "#8f2430",
      "M16.3 28c7 3.6 24.4 3.6 31.4 0l-.1 6c-6 3.5-25.2 3.5-31.2 0z",
    ) +
    flat(
      "rgba(255,255,255,.2)",
      "M16.3 28c3 1.5 7 2.4 11 2.7v6c-4-.3-8-1.1-10.9-2.7z",
    ),
  party:
    grad(
      "pt",
      20,
      20,
      46,
      28,
      [0, "rgba(255,255,255,.28)"],
      [0.4, "rgba(255,255,255,0)"],
      [1, "rgba(8,20,24,.62)"],
    ) +
    line("rgba(243,239,230,.75)", 0.9, "M17 39.5c3 7.5 27 7.5 30 0") +
    clip(
      "ptc",
      "M32 6.5 47.5 39c-4 4.5-27 4.5-31 0z",
      flat("#e8622a", "M10 0h44v48H10z") +
        line(
          "#f3efe6",
          4.4,
          "M4 42c22 4 38-2 52-15M8 30c14 2 28-2 40-13M18 17c8 .5 14-2 22-8",
        ) +
        line(
          "#17a398",
          4.4,
          "M2 36c20 4 38-3 54-15M12 23.5c12 1.5 22-1.5 32-10M12 48c22 2 34-2 50-15",
        ) +
        fill("pt", "M10 0h44v48H10z"),
    ) +
    spread(16, (i) => {
      const a = (i / 16) * Math.PI * 2,
        r = i % 2 ? 5.4 : 4.3;
      return line(
        ["#f3efe6", "#f6b93a", "#e8622a"][i % 3],
        1.3,
        `M32 7L${(32 + Math.cos(a) * r).toFixed(1)} ${(7 + Math.sin(a) * r).toFixed(1)}`,
        'stroke-linecap="round"',
      );
    }),
  cowboy:
    grad(
      "cb",
      18,
      8,
      48,
      36,
      [0, "#c78a52"],
      [0.45, "#8f5628"],
      [1, "#4a2710"],
    ) +
    grad(
      "cb2",
      6,
      28,
      60,
      42,
      [0, "#d59a60"],
      [0.5, "#99602f"],
      [1, "#532d13"],
    ) +
    flat(
      "#3a1d0b",
      "M2.5 27.5C8 38 20 43.5 32 43.5S56 38 61.5 27.5c-3 5-10 9.5-29.5 9.5S6 33 2.5 27.5z",
    ) +
    fill(
      "cb",
      "M16.8 34C17 23 19.5 11 25 8.6c3-1.3 4.6 1.8 7 1.8s4-3.1 7-1.8C44.5 11 47 23 47.2 34c-8 5-22.4 5-30.4 0z",
    ) +
    line(
      "rgba(40,18,4,.4)",
      1.6,
      "M32 10.6c-1 4-1.4 8-1 12",
      'stroke-linecap="round"',
    ) +
    flat(
      "rgba(40,18,4,.28)",
      "M39 8.6C44.5 11 47 23 47.2 34c-2 1.2-4.5 2.2-7 2.8C41 26 41 16 37 9.2z",
    ) +
    fill(
      "cb2",
      "M2.5 27.5c3-1.6 7 .6 11.5 4.5 9 4 27 4 36 0 4.5-3.9 8.5-6.1 11.5-4.5C56 37.5 44 42 32 42S8 37.5 2.5 27.5z",
    ) +
    flat(
      "#2c1508",
      "M16.7 29.5c8 4.6 22.6 4.6 30.6 0l.2 5c-8 4.4-23 4.4-31 0z",
    ) +
    flat("#e3c27a", "M22.5 32.8l5 1.1v3.2l-5-1.1z") +
    line(
      "rgba(255,226,180,.5)",
      0.7,
      "M6 30.6c6 6.4 15 9.5 26 9.5s20-3.1 26-9.5",
      'stroke-dasharray="1.5 1.3"',
    ),
  chef:
    grad(
      "ch",
      12,
      4,
      50,
      36,
      [0, "#ffffff"],
      [0.55, "#eeebe4"],
      [1, "#a8a69f"],
    ) +
    grad(
      "ch2",
      16,
      28,
      48,
      42,
      [0, "#ffffff"],
      [0.5, "#e6e2d9"],
      [1, "#9e9b93"],
    ) +
    fill(
      "ch",
      "M17 31c-7-1-11.5-5.5-11-11.5C6.5 14 11 11 15 11.5 16.5 6 21 3.5 25.5 5 28 2 36 2 38.5 5c4.5-1.5 9 1 10.5 6.5 4-.5 8.5 2.5 9 8 .5 6-4 10.5-11 11.5-9 3-21 3-30 0z",
    ) +
    line(
      "rgba(70,72,74,.3)",
      1.2,
      "M15 11.5c-1 3.5 0 6.5 2.5 9M25.5 5c-2 3-2.3 6-1 9M38.5 5c2 3 2.3 6 1 9M49 11.5c1 3.5 0 6.5-2.5 9",
      'stroke-linecap="round"',
    ) +
    line(
      "rgba(70,72,74,.22)",
      1.1,
      "M21 30c-.8-4-2-7-4-9M27 30.5c-.3-5-.8-9-2-13M32 30.5V15M37 30.5c.3-5 .8-9 2-13M43 30c.8-4 2-7 4-9",
      'stroke-linecap="round"',
    ) +
    fill("ch2", "M16.5 29.5c8 2.6 23 2.6 31 0l-.8 11.6c-7 3-22.4 3-29.4 0z") +
    line(
      "rgba(60,62,64,.28)",
      0.9,
      "M16.5 29.7c8 2.6 23 2.6 31 0M17.2 38.7c7 3 22.6 3 29.6 0",
    ),
  tophat:
    grad(
      "th",
      17,
      0,
      47,
      0,
      [0, "#3f474d"],
      [0.2, "#6b757c"],
      [0.42, "#2b3136"],
      [1, "#0d1013"],
    ) +
    grad(
      "th2",
      6,
      30,
      58,
      42,
      [0, "#646e75"],
      [0.4, "#2f363b"],
      [1, "#0f1215"],
    ) +
    flat(
      "#07090b",
      "M5 33.5C8 41 19 44.5 32 44.5S56 41 59 33.5c-4 4-14 6.5-27 6.5S9 37.5 5 33.5z",
    ) +
    fill(
      "th",
      "M16.5 7C19 16 19 25 18.5 34c6 3.4 21 3.4 27 0C45 25 45 16 47.5 7z",
    ) +
    `<ellipse cx="32" cy="7" rx="15.5" ry="3.7" fill="#525c63"/><ellipse cx="32" cy="7.3" rx="13.6" ry="2.8" fill="#39424a"/>` +
    fill(
      "th2",
      "M5 33.5c1.5-3.6 7-4.4 12.5-1.9 8 3.6 21 3.6 29 0 5.5-2.5 11-1.7 12.5 1.9C55 39.5 44 42.5 32 42.5S9 39.5 5 33.5z",
    ) +
    flat(
      "#a32a35",
      "M18.9 25.5c6 3 20.2 3 26.2 0 .1 3 .3 5.5.4 8.3-6 3.5-21 3.5-27 0 .2-2.8.3-5.3.4-8.3z",
    ) +
    flat(
      "rgba(255,255,255,.22)",
      "M18.9 25.5c2 1 4.6 1.7 7.3 2v8.3c-3-.3-5.7-1-7.7-2z",
    ),
  horns:
    grad(
      "hn",
      18,
      10,
      48,
      38,
      [0, "#e4eaec"],
      [0.35, "#98a4a9"],
      [0.65, "#667277"],
      [1, "#30383c"],
    ) +
    grad(
      "hn2",
      0,
      4,
      0,
      30,
      [0, "#4b3a26"],
      [0.25, "#a98a5c"],
      [0.7, "#efe2c2"],
      [1, "#d9c59a"],
    ) +
    fill(
      "hn2",
      "M18 28.5C9 28.5 2.5 21 4.5 5c.3-1.6 1.3-1.5 1.7-.2C8 11.5 12 16 20.5 17.5z",
    ) +
    fill(
      "hn2",
      "M46 28.5C55 28.5 61.5 21 59.5 5c-.3-1.6-1.3-1.5-1.7-.2C56 11.5 52 16 43.5 17.5z",
    ) +
    line(
      "rgba(70,48,20,.35)",
      0.8,
      "M8.5 23c1.5-2.5 3.5-4.7 6.3-6.5M5.5 16.5c1-1.6 2-2.7 3.6-3.7M55.5 23c-1.5-2.5-3.5-4.7-6.3-6.5M58.5 16.5c-1-1.6-2-2.7-3.6-3.7",
    ) +
    fill("hn", "M14.5 34C13.5 18.5 21 9 32 9s18.5 9.5 17.5 25z") +
    fill(
      "hn",
      "M29.3 9.2c1.6-.5 3.8-.5 5.4 0 .9 8 1 16 .8 25h-7c-.2-9-.1-17 .8-25z",
      'style="filter:brightness(1.15)"',
    ) +
    line(
      "rgba(20,26,30,.45)",
      0.8,
      "M29.3 9.2c-.9 8-1 16-.8 25M34.7 9.2c.9 8 1 16 .8 25",
    ) +
    fill(
      "hn",
      "M12.8 33.5c0-2 1.2-2.9 3.2-2.5 10 2 22 2 32 0 2-.4 3.2.5 3.2 2.5v4c0 1.6-.8 2.5-2.4 2.8-10.6 2-23 2-33.6 0-1.6-.3-2.4-1.2-2.4-2.8z",
    ) +
    line(
      "rgba(255,255,255,.5)",
      0.8,
      "M14.5 33.3c11 2.2 24 2.2 35 0",
      'stroke-linecap="round"',
    ) +
    spread(6, (i) => {
      const x = 17 + i * 6,
        y = 36.9 - Math.abs(i - 2.5) * 0.28 + 0.4;
      return `<circle cx="${x}" cy="${y}" r="1.3" fill="#2d3539"/><circle cx="${x - 0.3}" cy="${y - 0.4}" r=".8" fill="#dfe6e8"/>`;
    }) +
    fill("hn", "M29.6 38.5h4.8l-.7 7.2c-.6 1-2.8 1-3.4 0z"),
  crown:
    grad(
      "cr",
      8,
      12,
      54,
      42,
      [0, "#fff3b0"],
      [0.35, "#f3c33c"],
      [0.7, "#c98f14"],
      [1, "#7a4f04"],
    ) +
    grad("cr2", 10, 16, 54, 24, [0, "#8a5c0a"], [1, "#4f3202"]) +
    fill("cr2", "M11 25c0-4 9.5-6.5 21-6.5S53 21 53 25l-2 9H13z") +
    fill("cr2", "M17.5 21.5 20 13.5l4 6zM46.5 21.5 44 13.5l-4 6z") +
    fill(
      "cr",
      "M12.5 40 7.5 16.5c3.5 4.5 7 7.5 10.5 9.5l3-10c1.5 5 3.5 9 6 11.5L32 8.5l5 19c2.5-2.5 4.5-6.5 6-11.5l3 10c3.5-2 7-5 10.5-9.5L51.5 40c-8 4.5-31 4.5-39 0z",
    ) +
    line(
      "rgba(255,250,215,.8)",
      0.8,
      "M8.2 18 12.6 38M21 17.5c1.5 4.5 3.5 8.5 6 11L32 10.5M43 17.5l3 9.5",
    ) +
    line(
      "rgba(90,55,0,.5)",
      1,
      "M11.8 35.3c9 4.2 31.4 4.2 40.4 0M12.8 39.4c9 4.2 29.4 4.2 38.4 0",
    ) +
    `<circle cx="7.5" cy="15.8" r="1.9" fill="#ffe48a"/><circle cx="21" cy="15" r="1.9" fill="#ffe48a"/><circle cx="32" cy="7.6" r="2.2" fill="#ffeaa0"/><circle cx="43" cy="15" r="1.9" fill="#f0c348"/><circle cx="56.5" cy="15.8" r="1.9" fill="#d9a42c"/>` +
    flat("#b3122b", "M32 34.5l3.2 3.3-3.2 3.3-3.2-3.3z") +
    flat("#ff7a8a", "M32 34.5l3.2 3.3-3.2-.6-3.2.6z") +
    `<ellipse cx="21.5" cy="36.9" rx="2.3" ry="1.8" fill="#12766f"/><ellipse cx="20.9" cy="36.3" rx="1" ry=".7" fill="#9ff0e6"/><ellipse cx="42.5" cy="36.9" rx="2.3" ry="1.8" fill="#12766f"/><ellipse cx="41.9" cy="36.3" rx="1" ry=".7" fill="#9ff0e6"/>`,
};

// Dances, 64 x 48: one figure from a few joints, with strokes for the movement.
// Each limb is [first joint, end, toe]; the body leans from hips to neck.
function dancer({ head, neck, hip, arms, legs, move }) {
  const ax = neck[0] - hip[0],
    ay = neck[1] - hip[1],
    n = Math.hypot(ax, ay),
    side = (p, r) => [p[0] - (ay / n) * r, p[1] + (ax / n) * r],
    limb = (from, to, w) =>
      line(
        "url(#g-dn)",
        w,
        `M${from}L${to.join("L")}`,
        'stroke-linecap="round" stroke-linejoin="round"',
      ),
    top = [side(neck, -4), side(neck, 4)],
    low = [side(hip, -2.4), side(hip, 2.4)];
  return (
    line(
      "#f57a42",
      1.7,
      move,
      'stroke-linecap="round" stroke-linejoin="round"',
    ) +
    limb(low[0], legs[0], 4.6) +
    limb(low[1], legs[1], 4.6) +
    limb(top[0], arms[0], 3.5) +
    limb(top[1], arms[1], 3.5) +
    `<path d="M${[...top, low[1], low[0]].join("L")}z" fill="url(#g-dn)" stroke="url(#g-dn)" stroke-width="3.5" stroke-linejoin="round"/><circle cx="${head[0]}" cy="${head[1]}" r="4" fill="url(#g-dn)"/>`
  );
}
const DANCES = {
  cheer: dancer({
    head: [32, 10.5],
    neck: [32, 18],
    hip: [32, 28],
    arms: [
      [
        [23.5, 12],
        [21, 4],
      ],
      [
        [40.5, 12],
        [43, 4],
      ],
    ],
    legs: [
      [
        [27.5, 36.5],
        [25.5, 44.5],
        [22, 45],
      ],
      [
        [36.5, 36.5],
        [38.5, 44.5],
        [42, 45],
      ],
    ],
    move: "M14.5 8.5l-3-2M14 3.5l-3-.5M49.5 8.5l3-2M50 3.5l3-.5",
  }),
  clap: dancer({
    head: [27, 8.5],
    neck: [26, 16],
    hip: [25, 27],
    arms: [
      [
        [34, 21.5],
        [41.5, 17],
      ],
      [
        [32.5, 13.5],
        [40, 12],
      ],
    ],
    legs: [
      [
        [22.5, 35.5],
        [18.5, 44.5],
        [22, 45],
      ],
      [
        [29.5, 35.5],
        [30.5, 44.5],
        [34, 45],
      ],
    ],
    move: "M46.5 9.5l2.7-2.6M48.5 14.5h3.8M46.5 19.5l2.7 2.6",
  }),
  groove: dancer({
    head: [28.5, 9.5],
    neck: [30.5, 16.5],
    hip: [35, 27.5],
    arms: [
      [
        [20.5, 20],
        [17.5, 12],
      ],
      [
        [41, 15],
        [45.5, 21.5],
      ],
    ],
    legs: [
      [
        [30, 36],
        [23.5, 44.5],
        [20, 45],
      ],
      [
        [41, 35],
        [38, 44.5],
        [41.5, 45],
      ],
    ],
    move: "M44.5 27.5c2.2 2 2.8 4.5 2 7.5M49.5 25.5c3 3 3.9 6.8 2.7 11",
  }),
  cool: dancer({
    head: [33.5, 10],
    neck: [31.5, 17],
    hip: [29.5, 28],
    arms: [
      [
        [20.5, 22],
        [26, 28],
      ],
      [
        [42, 12.5],
        [49.5, 5],
      ],
    ],
    legs: [
      [
        [23, 35],
        [15, 43],
        [11.5, 42],
      ],
      [
        [34, 36.5],
        [34.5, 44.5],
        [38, 45],
      ],
    ],
    move: "M46 2.5l-1.5-1.5M54.5 9.5l2.2 1M55.5 3.5l2.5-1.5",
  }),
  silly: dancer({
    head: [34, 9],
    neck: [32, 16.5],
    hip: [32, 27.5],
    arms: [
      [
        [20, 17.5],
        [18, 8.5],
      ],
      [
        [44, 17.5],
        [46.5, 27],
      ],
    ],
    legs: [
      [
        [20.5, 32.5],
        [27, 44],
        [22.5, 45],
      ],
      [
        [43.5, 32.5],
        [37, 44],
        [41.5, 45],
      ],
    ],
    move: "M12.5 29c-1.5 2.5-1.5 5 0 7.5M51.5 32c1.5 2 1.5 4.5 0 7M12.5 6l-2.5 1.5M12 11.5l-2.8.4",
  }),
  fierce: dancer({
    head: [32, 11],
    neck: [30, 18],
    hip: [26, 28.5],
    arms: [
      [
        [19.5, 16.5],
        [23, 8.5],
      ],
      [
        [40.5, 17.5],
        [50.5, 13.5],
      ],
    ],
    legs: [
      [
        [18, 36.5],
        [8, 43.5],
        [5.5, 41.5],
      ],
      [
        [38, 33],
        [38.5, 44.5],
        [42.5, 45],
      ],
    ],
    move: "M56 9.5l2.7-1.9M57 14.5l3.3.6M54 5.5l1.2-2.8M12 22.5H5M11 28H2.5",
  }),
};

const DANCER = grad(
  "dn",
  14,
  4,
  46,
  46,
  [0, "#ffffff"],
  [0.5, "#e9e4d8"],
  [1, "#aab4b3"],
);

// Everything else is 24 x 24; most of it takes the colour of the text.
const ink = (w, d) =>
  line("currentColor", w, d, 'stroke-linecap="round" stroke-linejoin="round"');
const cloud = (c) =>
  flat(
    c,
    "M7 16.5a4.3 4.3 0 0 1-.6-8.56A6 6 0 0 1 17.8 7a4.8 4.8 0 0 1-.6 9.5z",
  );
const SMALL = {
  coin:
    grad(
      "co",
      4,
      3,
      20,
      21,
      [0, "#ffe9a0"],
      [0.45, "#f2bd35"],
      [1, "#b97a0c"],
    ) +
    grad("co2", 6, 5, 18, 19, [0, "#d9981c"], [1, "#ffdf80"]) +
    `<circle cx="12" cy="12.7" r="10.3" fill="#7d5206"/><circle cx="12" cy="11.7" r="10.3" fill="url(#g-co)"/><circle cx="12" cy="11.7" r="7.9" fill="none" stroke="url(#g-co2)" stroke-width="1.3"/>` +
    `<path d="M9 25 13 7h4l-1.5 7h5L22 7h4l-4 18h-4l1.7-7.5h-5L13 25z" transform="translate(4.5 4.2) scale(.43 .47)" fill="#7d5206"/>`,
  bust:
    flat(
      "currentColor",
      "M12 13.5c5.6 0 9.5 3 10 10.5H2c.5-7.5 4.4-10.5 10-10.5z",
    ) +
    flat(
      "rgba(0,0,0,.22)",
      "M8.8 13.9c.6 2.3 5.8 2.3 6.4 0l3 1.3-1.2 2.8c-2.6 1.7-7.4 1.7-10 0l-1.2-2.8z",
    ) +
    flat(
      "#c9b8a4",
      "M12 2.6c3 0 4.8 2.1 4.7 5.2-.1 2.7-1.2 4.9-2.5 5.9l.1 1.3c-1.2 1.2-3.4 1.2-4.6 0l.1-1.3c-1.3-1-2.4-3.2-2.5-5.9-.1-3.1 1.7-5.2 4.7-5.2z",
    ),
  lock:
    ink(2.2, "M8 10.5V7.8a4 4 0 0 1 8 0v2.7") +
    flat(
      "currentColor",
      "M6.5 10h11c.8 0 1.5.7 1.5 1.5v7c0 .8-.7 1.5-1.5 1.5h-11c-.8 0-1.5-.7-1.5-1.5v-7c0-.8.7-1.5 1.5-1.5z",
    ),
  tick: ink(3.2, "M5 12.8l4.6 4.5L19 7"),
  turn: ink(2.2, "M19.5 12a7.5 7.5 0 1 1-2.4-5.5M17.5 2.5v4.3h-4.3"),
  clear:
    ink(
      2,
      "M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7",
    ) + '<circle cx="12" cy="12" r="4.4" fill="currentColor"/>',
  night: flat(
    "currentColor",
    "M19.8 14.6A8.3 8.3 0 0 1 9.4 4.2a.6.6 0 0 0-.8-.7 9 9 0 1 0 11.9 11.9.6.6 0 0 0-.7-.8zM16.5 4l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z",
  ),
  rain:
    cloud("currentColor") +
    ink(1.9, "M8 19l-1 2.3M12.5 19l-1 2.3M17 19l-1 2.3"),
  storm:
    cloud("currentColor") +
    flat("#ffc83d", "M13.3 12.5 9 18.6h3L10.7 23l5-6.3h-3.2l1.8-4.2z"),
  hanger:
    grad(
      "hg",
      10,
      14,
      54,
      46,
      [0, "#f4f1e9"],
      [0.5, "#cfcabd"],
      [1, "#88877f"],
    ) +
    line(
      "#c7a26a",
      2.2,
      "M32 14.5c0-3 3.8-3 3.8-6.3a3.8 3.8 0 0 0-7.6 0",
      'stroke-linecap="round"',
    ) +
    fill(
      "hg",
      "M24.5 13.5c2.5 3.8 12.5 3.8 15 0L52 18.5l5 10.5-8 3.5-2.5-4V45h-29V28.5l-2.5 4-8-3.5 5-10.5z",
    ) +
    line(
      "rgba(40,50,52,.35)",
      1,
      "M24.5 13.5c2.5 5.8 12.5 5.8 15 0M17.5 28.5v-6M46.5 28.5v-6",
    ) +
    line("rgba(31,138,140,.75)", 2.6, "M17.5 33.5h29") +
    line("rgba(232,98,42,.8)", 2.6, "M17.5 38h29"),
};

// Hats and dances share the shape 64 x 48, signs are square.
const WIDE = { ...HATS, ...DANCES, hanger: SMALL.hanger },
  ART = { ...SMALL, ...WIDE };
let page = null;
// Google's own mark, as its rules for a sign-in button ask.
export const GOOGLE =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
export function icon(name) {
  // Unknown to the artist but new in the catalogue: a plain placeholder.
  const id = Object.hasOwn(ART, name) ? name : "none";
  if (!page && typeof document !== "undefined") {
    page = document.createElement("div");
    page.className = "ink";
    page.innerHTML = `<svg width="0" height="0" aria-hidden="true">${DANCER}${Object.entries(
      ART,
    )
      .map(
        ([k, body]) =>
          `<symbol id="i-${k}" viewBox="0 0 ${Object.hasOwn(WIDE, k) ? "64 48" : "24 24"}">${body}</symbol>`,
      )
      .join("")}</svg>`;
    document.body.append(page);
  }
  return `<svg class="icon" viewBox="0 0 ${Object.hasOwn(WIDE, id) ? "64 48" : "24 24"}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
}
// What an item looks like: dyed cloth, a hat or a dancer.
export function picture(kind, id) {
  const hex = kind === "colour" ? item(kind, id)?.hex : undefined;
  return hex === undefined
    ? `<i class="pic">${icon(kind === "colour" ? "hanger" : id)}</i>`
    : `<i class="pic cloth" style="background-color:#${hex.toString(16).padStart(6, "0")}"></i>`;
}
// A bust in a player's colour and hat, for lists.
export function bust(look) {
  const hex = item("colour", look.colour)?.hex;
  return `<i class="bust"${hex === undefined ? "" : ` style="color:#${hex.toString(16).padStart(6, "0")}"`}>${icon("bust")}${look.hat === "none" ? "" : icon(look.hat)}</i>`;
}
export const DRAWN = { hats: HATS, dances: DANCES, small: SMALL, DANCER };
