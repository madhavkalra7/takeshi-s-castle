// The real server, with rounds of a few seconds, for tests that need to see
// one end.
import { COURSES } from "../shared/courses.js";
// The music of Statue! has to stop once, and the catchers need a moment.
for (const c of COURSES)
  c.time = c.statue || c.stools ? 40 : c.catch || c.type === "kabaddi" ? 15 : 8;
// The browsers of the test share one busy processor: time enough to vote.
process.env.VOTE_SECONDS = 90;
// A Google that believes everyone: the code it is given says who comes.
Object.assign(process.env, {
  GOOGLE_CLIENT_ID: "test",
  GOOGLE_CLIENT_SECRET: "test",
  AUTH_SECRET: "only for these tests",
});
const { fetch } = globalThis;
globalThis.fetch = (url, options) => {
  if (url !== "https://oauth2.googleapis.com/token") return fetch(url, options);
  const [sub, nonce] = options.body.get("code").split("."),
    claims = {
      iss: "https://accounts.google.com",
      aud: "test",
      exp: Date.now() / 1000 + 60,
      sub,
      nonce,
      email: sub + "@example.com",
    };
  return Promise.resolve(
    Response.json({
      id_token: `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`,
    }),
  );
};
await import("../server/index.js");
