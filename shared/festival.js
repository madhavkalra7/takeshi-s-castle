// Days with something to celebrate: colours, fireworks and a few extra coins.
// First and last day of each, in UTC; the moon moves some of them every year.
import { tidyPlan } from "./plans.js";
export const COUNTDOWN = tidyPlan({
  name: "New Year Countdown",
  by: "HEADLONG",
  sky: "shudu_lake",
  seed: 2027,
  list: [
    ["bridge", 0],
    ["turntables", 1],
    ["lilies", 1],
    ["cannons", 1],
    ["springs", 1],
    ["books", 1],
  ],
});
const LIST = [
  {
    id: "newyear",
    name: "New Year party",
    text: "Fireworks, and a course that is only here until the 5th of January.",
    colours: [0xffd257, 0xf4efe2, 0x4bc3ff, 0xff6b9d, 0x9d7bff],
    fireworks: true,
    plan: COUNTDOWN,
    days: [2026, 2027, 2028, 2029, 2030].map((y) => [
      `${y}-12-20`,
      `${y + 1}-01-05`,
    ]),
  },
  {
    id: "holi",
    name: "Holi",
    text: "Colour everywhere. Every splash paints the lake.",
    colours: [0xff3d8b, 0xffc21a, 0x27c26c, 0x2f8cff, 0xa445ff],
    powder: true,
    days: [
      ["2027-03-19", "2027-03-24"],
      ["2028-03-08", "2028-03-13"],
      ["2029-02-26", "2029-03-03"],
      ["2030-03-17", "2030-03-22"],
    ],
  },
  {
    id: "diwali",
    name: "Diwali",
    text: "Fireworks over the lake, and more for every winner.",
    colours: [0xffb52e, 0xff7a1f, 0xffe08a, 0xff4d6d, 0xc77dff],
    fireworks: true,
    days: [
      ["2027-10-26", "2027-10-31"],
      ["2028-10-14", "2028-10-19"],
      ["2029-11-02", "2029-11-07"],
      ["2030-10-23", "2030-10-28"],
    ],
  },
];
export const FESTIVE = 0.25; // a quarter more coins for every match
export const festivalOn = (date) =>
  LIST.find((f) => f.days.some(([a, b]) => date >= a && date <= b)) ?? null;
