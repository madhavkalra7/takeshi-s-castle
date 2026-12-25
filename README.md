# HEADLONG

A 3D obstacle game show for the browser. Up to 12 contestants race, dive and shove their way across thirty-four courses above a very cold lake. Play online with friends, against bots, or a mix of both.

![Boulder Gully](docs/gully.jpg)

## Run it

Needs Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. For a production build:

```sh
npm run build
npm start
```

## Playing

- **Warm-up:** a short course that teaches running, jumping, diving and shoving.
- **Play vs bots:** pick a course, difficulty and weather and start immediately.
- **Create room:** share the code or invite link. The host picks the course and the match options. Empty places fill with bots, up to 12 contestants.
- **Quick match:** joins an open public room, or starts one.
- **Daily challenge:** one race a day, the same for everyone, alone against the clock. The fastest times are on the day's leaderboard. A new one starts at midnight UTC.
- **Last Light:** six stages from morning to night. Twelve start; ten, eight, six, four and three go on, and the last three race to the lighthouse.
- **Knockout:** twelve start, eight go on, then five, then three. The last round leaves one champion. Whoever is out watches.
- **Time trial:** alone on a course that never changes, against the ghost of your best run, for bronze, silver and gold.
- **Full show:** five rounds with points: two races, a survival round, one special game (Egg Run, High Tide, Crown Chase, Tug of War, Lake Football, Kabaddi, Statue! or The Grinder) and the finale.
- **Ranked:** three rounds against whoever is there, with bots for the empty places. A rating goes up and down from Bronze to Champion; leaving early counts as last. A new season starts every month, half way down.
- **Teams:** Orange against Teal, 6 against 6. The points of a team are added up.
- **Weather:** clear, rain, night or storm. Wet boards are slippery.

Races against others have power-ups on the landings: orange for faster legs, green for higher jumps, blue for a shield that takes one hit. The host can turn them off.

There are three missions a day, the same for everybody. They count in any match against others and pay coins.

After a match there is a podium and a slow-motion replay of the best fall, then everyone votes for the next course.

| Action     | Keyboard and mouse    |
| ---------- | --------------------- |
| Move       | WASD or arrows, mouse |
| Jump       | Space                 |
| Dive       | Q or right click      |
| Shove      | F or left click       |
| Quick chat | C, then a number      |
| Wave       | T                     |

Touch controls appear on phones. Gamepads work too.

On a phone the game can be installed from its Install button (on iPhone: Share,
then Add to Home Screen). The Full screen button hides the browser bars and
turns the game sideways. `public/sw.js` keeps files on the device so the game
opens fast; playing still needs the server.

## Courses

| Course         | Type       | What happens                                                    |
| -------------- | ---------- | --------------------------------------------------------------- |
| Splinter Run   | Race       | Walls of doors: some burst open, some are solid                 |
| Log Drive      | Race       | Spinning logs over water                                        |
| Boulder Gully  | Race       | Uphill while boulders come down                                 |
| Barrel Bay     | Race       | Floating barrels, some of which sink                            |
| Broadside      | Race       | Narrow jetties under cannon fire                                |
| Wrecking Yard  | Race       | Swinging steel balls                                            |
| Turntables     | Race       | Rotating discs and sweeping arms                                |
| Slick Rise     | Race       | A slippery inflatable run                                       |
| Springboard    | Race       | Trampolines over open water                                     |
| Punch Line     | Race       | Conveyor belts and rams that punch from the side                |
| Big Blow       | Race       | Giant fans push from the side, updrafts carry over the gaps     |
| Lily Pads      | Race       | Only the pads in flower hold, the others go under               |
| Hedgerow       | Race       | A garden maze with blind alleys and runaway mowers              |
| Top Shelf      | Race       | Giant books that slip away after a moment                       |
| Rope Walk      | Race       | A swinging bridge between cannons                               |
| Tub Run        | Race       | Down a water slide in a bathtub, round the buoys                |
| The Lighthouse | Race       | The finale of Last Light, with something of everything          |
| Bomb Tag       | Survival   | Touch somebody to hand the bomb over before the fuse ends       |
| Egg Run        | Race       | Carry an egg: hard knocks, dives and long drops break it        |
| The Sweep      | Survival   | Jump the bar as it speeds up                                    |
| Fallthrough    | Survival   | Tiles drop once touched, over four floors                       |
| Crossfire      | Survival   | Cannons on every side of a shrinking deck                       |
| High Tide      | Climb      | Climb faster than the water; a flooded checkpoint is gone       |
| Crown Chase    | Crown      | Hold the crown the longest while everybody hunts you            |
| Midnight Fair  | Race       | Teacups that ride round and hammers that stamp, always at night |
| Snowball Pass  | Race       | Rolling snowballs, drifting ice, a run between pines            |
| Dune Run       | Race       | Sandstorms, crumbling pillars, fort gates that slide            |
| Statue!        | Race       | Run while the music plays, freeze when it stops                 |
| Pakdam-Pakdai  | Survival   | Whoever is caught catches too                                   |
| Kabaddi        | Kabaddi    | Cross the line, touch, and get home on one breath               |
| Tug of War     | Tug of war | Two teams on one rope: pull on the beat of the drum             |
| Lake Football  | Football   | Two teams, two goals: pass, lob, shoot, tackle head first       |
| The Long Haul  | Race       | The finale: a bit of everything                                 |

A dive tackles any rival it hits, solid doors knock you back, and crates and rocks give real cover.

Layouts are generated from a seed, so they vary between rounds.

## Coins, outfits and accounts

Every round pays coins, and coins are also experience. They buy shirt colours, hats and dances; some of those need a level first.

Nobody has to sign up. A device makes its own random player code on the first visit, and coins, outfits and the daily streak are kept on the server under that code. Typing it in on another phone (Account, on the home screen) brings everything along. The server stores only a hash of the code. Accounts can be deleted from the same screen.

With "Sign in with Google" the same account opens on every device without typing a code, and a guest's progress comes along the first time. The server asks Google only for the account's id and email address. It stores neither: the id becomes a player code, and the address is only shown on the player's own device.

Set `MONGODB_URI` to a MongoDB database, or `DATABASE_URL` to a Postgres one, to keep accounts and leaderboards for good. The two collections or tables are created on the first start. For local use, copy `.env.example` to `.env` and fill it in.

Without it they go to a file in `DATA_DIR` (default `data/`). Hosts with a temporary disk, such as Render's free plan, forget that file on every restart. The game then takes back what the player's own device remembers, up to 3000 coins and level 12, but the day's leaderboard starts again.

## Clubs and notifications

A club has a name, two to four letters, a flag and up to thirty members. Coins its members win in matches are points in a weekly table; on Monday the best three clubs are paid.

Players can ask for a notification when a friend invites them while the game is closed (on iPhone only from the home screen). The server makes its own pair of keys and keeps it in the store. To use your own, set `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` to a `mailto:` or `https:` address.

Ratings, clubs and the addresses of phones live in the same store as the profiles: without a database they are forgotten when the server restarts.

## Graphics settings

Low, Medium, High and Ultra are chosen from the graphics chip and can be changed in Settings. The frame rate can be 30, 60, 90 or 120, up to what the screen shows. Internal resolution drops when a device cannot keep up, and above 60 the game goes to a lower rate before the picture gets blurry.

Low and Medium load lighter skies and rocks. `tools/smaller.py` and `tools/lite.mjs` make those copies; run them again after changing an original.

## How it is played

Set `STATS_KEY` to a long secret of your own and open `/stats?key=<that secret>`: rounds started, finished and left per course, frame rates and loading times, for the last 14 days (`&days=60` for more). These are counts per day; no names and no accounts. Friends, races to beat, published courses and these counts live in the same store as the profiles, so without a database they are forgotten when the server restarts.

## The commentator

Lines are in `src/lines.js`, with stage directions for the voice. The recordings come from ElevenLabs (Eleven v4):

1. On GitHub, under Settings, Secrets and variables, Actions, add the secret `ELEVENLABS_API_KEY`. The key needs access to Text to Speech and Voices.
2. Under Actions, choose "Record the commentator" and Run workflow. A voice ID is optional, and two with a comma between share the lines, the lively ones first and the teasing ones second: without one, the newest voice made with Voice Design in the account is used, or else a popular young female Hindi voice.

It records every line and commits the files. Run it again after changing lines or for another voice.

## Loading

The build gives every file under `/game/` a fingerprint in its address and stores compressed copies of text files (`tools/files.js`). The server lets browsers keep fingerprinted files for a year, so an update only sends what changed.

## Hosting

The Node process serves the site and the multiplayer connection on one port. Use a host that keeps the process running and supports WebSockets, behind HTTPS. `GET /health` reports status and where accounts are kept.

| Variable                                   | Default | Meaning                                                                          |
| ------------------------------------------ | ------- | -------------------------------------------------------------------------------- |
| `PORT`                                     | 3000    | Port to listen on                                                                |
| `MONGODB_URI`                              | none    | MongoDB address for accounts and leaderboards                                    |
| `DATABASE_URL`                             | none    | The same, for Postgres                                                           |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | none    | OAuth client for "Sign in with Google"                                           |
| `AUTH_SECRET`                              | none    | At least 16 random characters; needed for Google sign-in and never to be changed |
| `DATA_DIR`                                 | `data`  | Folder for accounts when there is no database                                    |
| `MAX_ROOMS`                                | 60      | Most rooms at the same time                                                      |

On Render, as a Web Service: build command `npm ci --include=dev && npm run build`, start command `npm start`, and the settings above under Environment. In Atlas, Network Access has to allow every address (`0.0.0.0/0`), because Render's changes. In Google Cloud, the OAuth client needs `https://<your site>/auth/google/callback` as a redirect URI, and `http://localhost:3000/auth/google/callback` for development.

```sh
docker build -t headlong .
docker run --rm -p 3000:3000 -v headlong:/app/data headlong
```

Run a single instance: rooms live in memory, and a restart ends running matches. A dropped player can return to the same place within 20 seconds.

## How it works

- `shared/sim.js` is the 60 Hz physics used by server, client and bots. Hazards are functions of the round clock, so every machine agrees on where they are.
- `shared/courses.js` builds the courses, `shared/tug.js` holds the rules of the rope, `shared/football.js` those of the ball (`server/footbots.js` plays it), `shared/bomb.js` those of the bombs and `shared/crown.js` those of the crown (`server/bombbots.js`), `shared/missions.js` the missions of the day and `shared/catalog.js` the shop and what a round pays.
- `server/` owns the rooms, the authoritative simulation, the bots (`bots.js`) and the accounts (`profiles.js`, `store.js`, `google.js`).
- `src/` predicts your own contestant, rolls rivals forward to the same moment and draws everything with Three.js.

## Tests

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The MongoDB tests run when `MONGODB_TEST_URI` points to a server they may use.

Asset sources and licences are in [CREDITS.md](CREDITS.md).
