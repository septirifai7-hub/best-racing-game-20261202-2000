// main.js — Aurora Drift GP: race state machine (menu → countdown → race →
// results), fixed-step simulation, lap/position bookkeeping, and the
// deterministic ?shot= poses the entry's screenshots are taken from.

import { aiInput, gridSlot } from './ai.js';
import { SoundEngine } from './audio.js';
import { CAR_TYPES, RIVAL_COLOURS, RIVAL_NAMES, createRacer, resolveContacts, stepCar } from './cars.js';
import { attachInput, inside, readDriveInput } from './input.js';
import { MENU_LAYOUT, RESULTS_LAYOUT, drawScene } from './render.js';
import { TRACKS, buildTrack, distanceToRoad, nearestIndex, pointAt, scatterDecor } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundEngine();
const TOTAL_LAPS = 5;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const state = {
  mode: 'menu',
  time: 0,
  raceTime: 0,
  countdown: 0,
  selectedCar: 0,
  selectedTrack: 0,
  trackNames: TRACKS.map((t) => t.name),
  track: null,
  decor: null,
  racers: [],
  player: null,
  standings: [],
  playerPosition: 8,
  totalLaps: TOTAL_LAPS,
  bestLap: Infinity,
  lapStartedAt: 0,
  message: '',
  messageUntil: 0,
  particles: [],
  beepedAt: -1,
};

function setupRace() {
  const rng = mulberry32(seed * 1000 + state.selectedTrack * 17 + 3);
  state.track = buildTrack(TRACKS[state.selectedTrack]);
  state.decor = scatterDecor(state.track, rng);
  const playerType = CAR_TYPES[state.selectedCar];
  state.player = createRacer({
    name: 'YOU', type: playerType, body: playerType.body, trim: playerType.trim,
    glass: playerType.glass, isPlayer: true,
  });
  const rivals = RIVAL_NAMES.map((name, i) => createRacer({
    name,
    type: CAR_TYPES[i % CAR_TYPES.length],
    body: RIVAL_COLOURS[i][0],
    trim: RIVAL_COLOURS[i][1],
    skill: 0.9 + rng() * 0.13,
  }));
  // Player starts mid-grid (slot 5 of 8): places to gain, rivals to chase.
  state.racers = [...rivals.slice(0, 5), state.player, ...rivals.slice(5)];
  state.racers.forEach((car, slot) => {
    const spot = gridSlot(state.track, slot);
    car.x = spot.x; car.y = spot.y; car.angle = spot.angle;
    car.vx = 0; car.vy = 0; car.speed = 0; car.nitro = 0.45;
    car.sample = nearestIndex(state.track, car.x, car.y, 0);
    car.progress = car.sample - state.track.count; // grid is behind the line
    car.lap = 1; car.finished = false; car.finishTime = 0;
    car.lane = slot * 0.7;
    car.wobble = slot * 1.37; // deterministic: seeded races replay identically
  });
  state.raceTime = 0;
  state.bestLap = Infinity;
  state.lapStartedAt = 0;
  state.particles = [];
  state.message = '';
  updateStandings();
}

function updateStandings() {
  state.standings = [...state.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.playerPosition = state.standings.indexOf(state.player) + 1;
}

function announce(message, seconds = 2.4) {
  state.message = message;
  state.messageUntil = state.time + seconds;
}

function trackProgress(car) {
  const previous = car.sample;
  car.sample = nearestIndex(state.track, car.x, car.y, previous);
  let delta = car.sample - previous;
  if (delta > state.track.count / 2) delta -= state.track.count;
  if (delta < -state.track.count / 2) delta += state.track.count;
  const beforeLap = Math.floor(car.progress / state.track.count);
  car.progress += delta;
  const afterLap = Math.floor(car.progress / state.track.count);
  car.lap = Math.max(1, afterLap + 1);
  if (!car.finished && car.progress >= TOTAL_LAPS * state.track.count) {
    car.finished = true;
    car.finishTime = state.raceTime;
    if (car.isPlayer) finishRace();
  }
  if (car.isPlayer && afterLap > beforeLap && !car.finished) {
    const lapTime = state.raceTime - state.lapStartedAt;
    if (beforeLap >= 0 && lapTime > 5) state.bestLap = Math.min(state.bestLap, lapTime);
    state.lapStartedAt = state.raceTime;
    announce(car.lap >= TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${car.lap}`, 2.2);
  }
}

function spawnParticles(car, dt) {
  const rate = car.drifting ? 90 : car.offRoad && Math.abs(car.speed) > 90 ? 70 : 0;
  if (rate && Math.random() < rate * dt) {
    state.particles.push({
      x: car.x - Math.cos(car.angle) * 16 + (Math.random() - 0.5) * 12,
      y: car.y - Math.sin(car.angle) * 16 + (Math.random() - 0.5) * 12,
      vx: -car.vx * 0.18 + (Math.random() - 0.5) * 40,
      vy: -car.vy * 0.18 + (Math.random() - 0.5) * 40,
      life: 0.75, r: 2.5 + Math.random() * 4.5,
      kind: car.offRoad ? 'snow' : 'smoke',
    });
  }
}

function stepRace(dt, playerInput) {
  state.raceTime += dt;
  for (const car of state.racers) {
    const input = car.isPlayer
      ? playerInput
      : aiInput(car, state.track, state.racers, state.raceTime, state.player.progress);
    const onRoad = distanceToRoad(state.track, car.x, car.y, car.sample) <= state.track.width / 2 + 4;
    stepCar(car, input, dt, onRoad);
    // Marshal reset: a rival beached in the snow for over a second is put
    // back on the road, the same mercy the player's R key gives.
    if (!car.isPlayer && state.raceTime > 3 && Math.abs(car.speed) < 28) {
      car.stuckFor = (car.stuckFor || 0) + dt;
      if (car.stuckFor > 1.4) {
        const spot = pointAt(state.track, car.sample, 0);
        car.x = spot.x; car.y = spot.y; car.angle = spot.angle;
        car.vx = 0; car.vy = 0; car.stuckFor = 0;
      }
    } else car.stuckFor = 0;
    trackProgress(car);
    spawnParticles(car, dt);
  }
  resolveContacts(state.racers);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.15; p.r += dt * 7;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  updateStandings();
  if (state.player.finished) return;
  if (state.standings.every((car) => car.finished || car.isPlayer) && state.raceTime > 20) finishRace();
}

function finishRace() {
  if (state.mode === 'results') return;
  if (!state.player.finished) {
    state.player.finished = true;
    state.player.finishTime = state.raceTime;
  }
  // Remaining rivals get a projected time so the table is complete and honest
  // about the order they were running in when the flag fell.
  for (const car of state.racers) {
    if (!car.finished) {
      car.finished = true;
      car.finishTime = state.raceTime + Math.max(0.4, (TOTAL_LAPS * state.track.count - car.progress) / 9);
    }
  }
  updateStandings();
  state.mode = 'results';
  sound.jingle();
  sound.engine(0, false, false);
}

function startCountdown() {
  setupRace();
  state.mode = 'countdown';
  state.countdown = 0;
  state.beepedAt = -1;
  sound.ensure();
}

function resetPlayerToRoad() {
  const spot = pointAt(state.track, state.player.sample, 0);
  state.player.x = spot.x; state.player.y = spot.y; state.player.angle = spot.angle;
  state.player.vx = 0; state.player.vy = 0; state.player.speed = 0;
}

attachInput(canvas, (x, y) => {
  sound.ensure();
  if (state.mode === 'menu') {
    MENU_LAYOUT.carCards.forEach((card, i) => {
      if (inside({ x: card.x, y: card.y - 62, w: card.w, h: card.h + 62 }, x, y)) {
        state.selectedCar = i; setupRace();
      }
    });
    MENU_LAYOUT.trackButtons.forEach((btn, i) => {
      if (inside(btn, x, y)) { state.selectedTrack = i; setupRace(); }
    });
    if (inside(MENU_LAYOUT.start, x, y)) startCountdown();
  } else if (state.mode === 'results') {
    if (inside(RESULTS_LAYOUT.again, x, y)) startCountdown();
    if (inside(RESULTS_LAYOUT.menu, x, y)) { state.mode = 'menu'; setupRace(); }
  }
}, (code) => {
  if (code === 'KeyM') sound.toggleMute();
  if (code === 'KeyP' && (state.mode === 'race' || state.mode === 'paused')) {
    state.mode = state.mode === 'race' ? 'paused' : 'race';
  }
  if (code === 'KeyR' && state.mode === 'race') resetPlayerToRoad();
  if (code === 'Enter' && state.mode === 'menu') startCountdown();
  if (code === 'Enter' && state.mode === 'results') startCountdown();
});

// Screenshot poses: the real simulation, autopiloted, frozen at a chosen
// moment — cover (mid-race, lap 2), grid (countdown), drift (Frostbite,
// nitro lit), results (the flag has fallen). Same code a player runs.
function poseForScreenshot(shot) {
  // Fill the window with the canvas alone so the capture is the game itself.
  document.getElementById('hint').style.display = 'none';
  document.getElementById('stage').style.padding = '0';
  document.getElementById('stage').style.width = '1280px';
  canvas.style.borderRadius = '0';
  if (shot === 'menu') { state.mode = 'menu'; setupRace(); drawScene(ctx, state); return; }
  if (shot === 'drift') state.selectedTrack = 1;
  setupRace();
  const autopilot = () => aiInput(state.player, state.track, state.racers, state.raceTime, state.player.progress);
  const simulate = (seconds) => {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps && state.mode !== 'results'; i++) {
      state.time += 1 / 60;
      stepRace(1 / 60, autopilot());
    }
  };
  if (shot === 'grid') {
    state.mode = 'countdown';
    state.countdown = 1.4;
  } else if (shot === 'cover') {
    state.mode = 'race';
    simulate(20.8);
  } else if (shot === 'drift') {
    state.mode = 'race';
    simulate(12.5);
    state.player.nitro = 0.85;
    simulate(1.2);
  } else if (shot === 'results') {
    state.mode = 'race';
    simulate(240);
    if (state.mode !== 'results') finishRace();
  } else {
    state.mode = 'race';
    simulate(12);
  }
  updateStandings();
  drawScene(ctx, state);
  document.title = `shot-ready:${shot}`;
}

setupRace();
const shot = params.get('shot');
if (shot) {
  poseForScreenshot(shot);
} else {
  let last = performance.now(), accumulator = 0;
  const frame = (now) => {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    state.time += elapsed;
    if (state.mode === 'countdown') {
      state.countdown += elapsed;
      const whole = Math.floor(state.countdown);
      if (whole !== state.beepedAt && whole < 3) { state.beepedAt = whole; sound.beep(392, 0.18); }
      if (state.countdown >= 3) {
        state.mode = 'race';
        state.lapStartedAt = 0;
        announce('GO!', 1.4);
        sound.beep(784, 0.4, 0.14);
      }
    } else if (state.mode === 'race') {
      accumulator += elapsed;
      const input = readDriveInput();
      while (accumulator >= 1 / 60) {
        stepRace(1 / 60, input);
        accumulator -= 1 / 60;
        if (state.mode !== 'race') break;
      }
      sound.engine(Math.abs(state.player.speed) / state.player.type.top, state.player.drifting, true);
    }
    drawScene(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.__auroraDrift = { state, setupRace, startCountdown, stepRace };
