# HEADLONG

A 3D obstacle game show for the browser. Up to 12 contestants race, dive and shove their way across fourteen courses above a very cold lake. Play online with friends, against bots, or a mix of both.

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

- **Play vs bots:** pick a course and difficulty and start immediately.
- **Create room:** share the code or invite link. The host picks the course, bot count and difficulty. Empty places fill with bots, up to 12 contestants.
- **Quick match:** joins an open public room, or starts one.
- **Full show:** five rounds with points: three races, a survival round and the finale.

| Action | Keyboard and mouse    |
| ------ | --------------------- |
| Move   | WASD or arrows, mouse |
| Jump   | Space                 |
| Dive   | Q or right click      |
| Shove  | F or left click       |
| Wave   | T                     |

Touch controls appear on phones. Gamepads work too.

On a phone the game can be installed from its Install button (on iPhone: Share,
then Add to Home Screen). The Full screen button hides the browser bars and
turns the game sideways. `public/sw.js` keeps files on the device so the game
opens fast; playing still needs the server.

## Courses

| Course        | Type     | What happens                                     |
| ------------- | -------- | ------------------------------------------------ |
| Splinter Run  | Race     | Walls of doors: some burst open, some are solid  |
| Log Drive     | Race     | Spinning logs over water                         |
| Boulder Gully | Race     | Uphill while boulders come down                  |
| Barrel Bay    | Race     | Floating barrels, some of which sink             |
| Broadside     | Race     | Narrow jetties under cannon fire                 |
| Wrecking Yard | Race     | Swinging steel balls                             |
| Turntables    | Race     | Rotating discs and sweeping arms                 |
| Slick Rise    | Race     | A slippery inflatable run                        |
| Springboard   | Race     | Trampolines over open water                      |
| Punch Line    | Race     | Conveyor belts and rams that punch from the side |
| The Sweep     | Survival | Jump the bar as it speeds up                     |
| Fallthrough   | Survival | Tiles drop once touched, over four floors        |
| Crossfire     | Survival | Cannons on every side of a shrinking deck        |
| The Long Haul | Race     | The finale: a bit of everything                  |

A dive tackles any rival it hits, solid doors knock you back, and crates and rocks give real cover. Your best time on each race is kept in the browser.

Layouts are generated from a seed, so they vary between rounds.

## Graphics settings

Low, Medium, High and Ultra are chosen from the graphics chip and can be changed in Settings. The frame rate is capped at 60, and internal resolution drops when a device cannot keep up.

## Hosting

The Node process serves the site and the multiplayer connection on `PORT` (default 3000). Use a host that keeps the process running and supports WebSockets, behind HTTPS. `GET /health` reports status, and `MAX_ROOMS` limits rooms (default 60).

```sh
docker build -t headlong .
docker run --rm -p 3000:3000 headlong
```

Run a single instance: rooms live in memory, and a restart ends running matches. A dropped player can return to the same place within 20 seconds.

## How it works

- `shared/sim.js` is the 60 Hz physics used by server, client and bots. Hazards are functions of the round clock, so every machine agrees on where they are.
- `shared/courses.js` builds the courses.
- `server/` owns the rooms, the authoritative simulation and the bots.
- `src/` predicts your own contestant, rolls rivals forward to the same moment and draws everything with Three.js.

## Tests

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Asset sources and licences are in [CREDITS.md](CREDITS.md).
