// Records the commentator with ElevenLabs: every line of src/lines.js becomes
// public/game/audio/voice/<id><number>.mp3.
//
//   ELEVENLABS_API_KEY=... node tools/voice.mjs
//
// VOICE_ID chooses a voice, or two with a comma between. Without it the newest one made with Voice Design in
// the account is used; if there is none, a popular Hindi voice is taken from the
// library, or designed when the account may not use the library, or is one of the
// standard ones.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LINES } from "../src/lines.js";

const KEY = (process.env.ELEVENLABS_API_KEY || "").trim(),
  API = process.env.ELEVENLABS_URL || "https://api.elevenlabs.io",
  MODEL = process.env.MODEL || "eleven_v4",
  OUT =
    process.env.OUT ||
    fileURLToPath(new URL("../public/game/audio/voice", import.meta.url)),
  NAME = "Headlong commentator",
  WANTED =
    "A real young Indian woman in her late twenties, native Hindi speaker from Delhi. Warm, smooth and slightly husky voice, close to the microphone. Playful, confident, flirty and full of energy, like a popular live show host who is laughing with her audience. Natural and conversational, never like an announcement. Studio quality.",
  SAMPLE =
    "[excited] चलो शुरू! गिर मत जाना! [laughing] अरे, एक साथ इतने लोग पानी में? पूल पार्टी चल रही है क्या? [flirty] उफ़, दिल जीत लिया तुमने! [playful] ठंडा पानी, गरम दिमाग, फिर से!",
  TRY =
    "[excited] चलो शुरू! गिर मत जाना! [flirty] उफ़! दिल जीत लिया तुमने! [laughing] भीग गए? फिर भी अच्छे लग रहे हो!",
  SMOOTH =
    /^\[(flirty|teasing|playful|sympathetic|warm|sigh|dramatic|impressed|proud|amused)\]/;
if (!KEY) {
  console.error("ELEVENLABS_API_KEY is missing.");
  process.exit(1);
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
class Refused extends Error {}
let free = false;
async function call(path, body, raw) {
  for (let n = 0; ; n++) {
    const r = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: {
        "xi-api-key": KEY,
        ...(body && { "content-type": "application/json" }),
      },
      body: body && JSON.stringify(body),
    }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
    if (r.ok) return raw ? Buffer.from(await r.arrayBuffer()) : r.json();
    const why = (await r.text()).slice(0, 400);
    if (n < 4 && (r.status === 429 || r.status === 0 || r.status >= 500)) {
      await wait(1500 * 2 ** n);
      continue;
    }
    throw new Refused(`${path.split("?")[0]}: ${r.status} ${why}`);
  }
}
const say = (voice, text) =>
  call(
    `/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`,
    {
      text,
      model_id: MODEL,
      language_code: "hi",
      // Lively rather than even.
      voice_settings: { stability: 0.35, similarity_boost: 0.75 },
    },
    true,
  );
// A voice counts once it has really said something: plans differ in what they allow.
async function works(voice, name) {
  try {
    await say(voice, "[happy] नमस्ते!");
    console.log(`Voice: ${name} (${voice})`);
    return true;
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    if (/: 401 /.test(e.message) && !/voice|subscription|plan/i.test(e.message))
      throw e;
    free ||= /paid_plan_required/.test(e.message);
    console.log(`Not ${name}: ${e.message}`);
    return false;
  }
}
async function fromLibrary() {
  if (free) return null;
  const q = new URLSearchParams({
      language: "hi",
      gender: "female",
      age: "young",
      sort: "usage_character_count_1y",
      page_size: "30",
    }),
    { voices = [] } = await call("/v1/shared-voices?" + q),
    lively = /social|conversation|character|entertain|animat/i,
    rank = (v) =>
      +lively.test(`${v.use_case} ${v.descriptive}`) +
      +/sensual|sassy|playful|warm|expressive|energetic|bubbly/i.test(
        `${v.descriptive} ${v.description}`,
      );
  for (const v of voices
    .map((x, i) => [rank(x), i, x])
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .slice(0, 4)
    .map((x) => x[2])) {
    let id = v.voice_id;
    try {
      id =
        (
          await call(`/v1/voices/add/${v.public_owner_id}/${v.voice_id}`, {
            new_name: `${NAME}: ${v.name}`.slice(0, 90),
          })
        ).voice_id || id;
    } catch (e) {
      console.log(`Could not add ${v.name}: ${e.message}`);
    }
    if (await works(id, v.name)) return id;
    if (free) return null;
  }
  return null;
}
async function designed() {
  const { previews = [] } = await call("/v1/text-to-voice/design", {
      voice_description: WANTED,
      model_id: "eleven_ttv_v4",
      text: SAMPLE,
    }),
    [first] = previews;
  if (!first) return null;
  const { voice_id: id } = await call("/v1/text-to-voice", {
    voice_name: NAME,
    voice_description: WANTED,
    generated_voice_id: first.generated_voice_id,
  });
  return (await works(id, "designed for the game")) ? id : null;
}
async function choose() {
  const given = (process.env.VOICE_ID || "").trim();
  if (given) {
    if (await works(given, "as chosen")) return given;
    // A free plan may not use the library here, but may well use the ways below.
    if (!free) throw new Refused("The chosen voice cannot be used, see above.");
    console.log("The library needs a paid plan: finding another voice.");
  }
  // One made for this account: on the website with Voice Design, or here last time.
  const { voices = [] } = await call("/v1/voices"),
    own = voices
      .filter((v) => v.category === "generated" || v.name?.startsWith(NAME))
      .sort((a, b) => (b.created_at_unix || 0) - (a.created_at_unix || 0));
  for (const v of own.slice(0, 3))
    if (await works(v.voice_id, v.name)) return v.voice_id;
  // The voices every account has, which speak Hindi too.
  const standard = async () => {
    const lively = (v) =>
      /playful|sassy|bright|warm|expressive|enthusias/i.test(
        `${v.name} ${v.description} ${Object.values(v.labels || {})}`,
      );
    for (const v of voices
      .filter((v) => v.category === "premade" && v.labels?.gender === "female")
      .sort(
        (a, b) =>
          lively(b) - lively(a) ||
          (b.labels.age === "young") - (a.labels.age === "young"),
      )
      .slice(0, 4))
      if (await works(v.voice_id, v.name)) return v.voice_id;
    return null;
  };
  for (const way of [fromLibrary, designed, standard])
    try {
      const id = await way();
      if (id) return id;
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      console.log(e.message);
    }
  throw new Refused("No voice could be used with this account.");
}
// AUDITION=<folder>: a few lines from every female voice the account may use, to
// choose from. The game keeps the recordings it has.
if (process.env.AUDITION) {
  const { voices = [] } = await call("/v1/voices"),
    dir = process.env.AUDITION;
  mkdirSync(dir, { recursive: true });
  for (const v of voices.filter(
    (v) => v.category === "generated" || v.labels?.gender === "female",
  )) {
    console.log(
      `Audition: ${v.name} (${v.voice_id}) ${v.category} ${JSON.stringify(v.labels)}`,
    );
    try {
      writeFileSync(
        join(dir, `${v.name.replace(/[^\w]+/g, "-")}.${v.voice_id}.mp3`),
        await say(v.voice_id, TRY),
      );
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      console.log(`Not ${v.name}: ${e.message}`);
    }
  }
  process.exit(0);
}
// Cuts the silence, and brings every line to the same loudness.
const STUDIO =
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse,loudnorm=I=-16:TP=-2:LRA=9";
try {
  // Two voices, "VOICE_ID=lively,smooth", share the lines by how they are said.
  const pair = (process.env.VOICE_ID || "").split(",").map((v) => v.trim()),
    two = pair.length === 2 && pair[0] && pair[1];
  if (two)
    for (const v of pair)
      if (!(await works(v, "of the pair")))
        throw new Refused("The chosen voices cannot be used, see above.");
  const voice = two ? pair[0] : await choose(),
    of = (text) => (two && SMOOTH.test(text) ? pair[1] : voice),
    dir = mkdtempSync(join(tmpdir(), "voice-")),
    jobs = Object.entries(LINES).flatMap(([id, list]) =>
      list.map(([, spoken], i) => [`${id}${i + 1}`, spoken]),
    );
  await Promise.all(
    [0, 1].map(async () => {
      while (jobs.length) {
        const [id, text] = jobs.shift(),
          a = join(dir, id + ".in.mp3"),
          b = join(dir, id + ".mp3");
        writeFileSync(a, await say(of(text), text));
        const r = spawnSync(
          "ffmpeg",
          `-y -loglevel error -i ${a} -af ${STUDIO} -ar 44100 -ac 1 -b:a 80k ${b}`.split(
            " ",
          ),
          { encoding: "utf8" },
        );
        if (r.status !== 0) throw Error(`ffmpeg: ${r.stderr || r.error}`);
        console.log("Recorded", id, of(text));
      }
    }),
  );
  // Only when all of them are there do they take the place of the old ones.
  const all = readdirSync(dir).filter((f) => !f.endsWith(".in.mp3"));
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  for (const f of all) copyFileSync(join(dir, f), join(OUT, f));
  rmSync(dir, { recursive: true });
  console.log(`${all.length} lines are in the game.`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
