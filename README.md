# LAST EMBER — a survival game

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/ban10ultra-ui/survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/ban10ultra-ui/survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

Survive three days and three nights on a wild island. Gather wood, stone and
berries by day, build a campfire and a shelter, and when night falls the wolves
come — firelight holds them back and your axe drives them off. Eat to stay
fed, stay warm, and see the dawn of day 4.

## How to play

- **WASD / arrow keys** — move
- **E (hold)** — gather: chop a tree, mine a rock, pick a berry bush
- **Click / Space** — swing the axe at wolves (aim with the mouse)
- **1** — build a campfire (5 wood, 3 stone): light and warmth, wolves keep away
- **2** — build a shelter (8 wood, 2 stone): rest here at night to heal
- **3** — cook berries into a meal at a campfire (2 berries)
- **4 / Q** — eat (a cooked meal first, then berries)
- **P** — pause

Health falls when hunger or warmth hits zero. Night drains warmth unless you
are by the fire or in a shelter. Wolves spawn each night — one more every
night — and flee at dawn.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no libraries, no network requests: plain static files under
`game/`, all art and sound drawn and synthesised in code.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — seeded random (same seed, same island)
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised WebAudio sounds, no files
- `game/src/world.js` — the simulation: gathering, crafting, day/night, wolves
- `game/src/render.js` — canvas drawing, lighting, HUD, screens
- `game/src/shots.js` — the four deterministic screenshot scenes
- `game/src/main.js` — the fixed-step loop and `?shot=` scenes
- `screenshots/` — the four screenshots the judge sees
- `main.ts` — hands the game in (copies `game/` and `screenshots/`, writes the dossier)
