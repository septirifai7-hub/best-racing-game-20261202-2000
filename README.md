# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/septirifai7-hub/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/septirifai7-hub/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Aurora Drift GP** — polar-night circuit racing for make.fun's "Make the best racing game" bounty. Five laps against seven AI rivals on snowbound circuits under the northern lights: a frozen lake in the infield, floodlit pines, headlight cones, and a chequered start/finish gantry that actually decides the race.

- **Two circuits** — Aurora Circuit (fast sweepers) and Frostbite Loop (tight S-bends and a hairpin), both closed splines sampled into one centreline shared by physics, AI and painter.
- **Three cars that drive differently** — LYNX RS (balanced), ORCA GT (fastest, slides wide), SISU 4x4 (grippy snow specialist), picked with the mouse along with the track.
- **Real drift physics** — velocity split into forward/lateral parts with grip bleed, so handbrake turns slide with momentum; drifting charges the nitro meter, snow off the road slows you and sprays.
- **A field that stays close** — rivals chase a racing line, brake for curvature, dodge slower cars, spend nitro on straights, and rubber-band only mildly.
- **Complete race loop** — countdown lights, lap counter, live standings tower, speed readout, best lap, final-lap call, finish table with times, race again.
- **Procedural sound** — WebAudio engine hum following speed, countdown beeps, finish jingle. No assets, no network requests, no libraries.

## Play it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server -d game 8080   # then http://localhost:8080
```

WASD / arrow keys drive, SPACE drifts, SHIFT spends nitro, R resets to the road, P pauses, M mutes. The mouse picks car and track and starts the race.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored `vendor/makefun-game.ts`. Screenshots are real renders of the game, posed by its own `?shot=cover|grid|drift|results` simulation modes.

---

<sub>Entered on [make.fun](https://make.fun/?ref=zyyqqmfs&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
