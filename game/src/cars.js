// cars.js — three rally cars that genuinely drive differently, and the
// arcade physics every racer (player and AI alike) is stepped with.

export const CAR_TYPES = [
  {
    id: 'lynx', name: 'LYNX RS', desc: 'Balanced all-rounder',
    top: 428, accel: 262, grip: 7.2, turn: 2.55,
    body: '#ffcf3f', trim: '#173a6e', glass: '#bfe9ff',
  },
  {
    id: 'orca', name: 'ORCA GT', desc: 'Fastest, slides wide',
    top: 472, accel: 288, grip: 5.4, turn: 2.3,
    body: '#ff5a3c', trim: '#2b0f2e', glass: '#ffd9c9',
  },
  {
    id: 'sisu', name: 'SISU 4x4', desc: 'Grippy snow specialist',
    top: 398, accel: 246, grip: 9.4, turn: 2.8,
    body: '#2fd6a3', trim: '#07332a', glass: '#d8fff2',
  },
];

export const RIVAL_NAMES = ['YUKI', 'SOREN', 'AILA', 'MIKO', 'INGA', 'TOIVO', 'FREYA'];
export const RIVAL_COLOURS = [
  ['#4da3ff', '#0d2b52'], ['#c77dff', '#33104d'], ['#ff7eb6', '#571233'],
  ['#f4f6ff', '#3a4a6b'], ['#ffb03a', '#5c2e04'], ['#57e6ff', '#06384a'],
  ['#9dff57', '#244d05'],
];

export function createRacer({ name, type, body, trim, glass, isPlayer = false, skill = 1 }) {
  return {
    name, type, body, trim, glass: glass || '#cfeaff', isPlayer, skill,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0,
    sample: 0, progress: 0, lap: 1, finished: false, finishTime: 0,
    nitro: 0.45, drifting: false, offRoad: false, lane: 0, wobble: Math.random() * 9,
  };
}

// One physics step. `input` is { throttle, brake, steer, handbrake, nitro }
// with steer in [-1, 1]. Velocity is split into forward / lateral parts; the
// lateral part is bled off by grip, so a handbrake turn becomes a real drift
// that keeps its momentum sideways instead of a scripted slide.
export function stepCar(car, input, dt, onRoad) {
  const t = car.type;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  let lateral = -car.vx * fy + car.vy * fx;

  const boosting = input.nitro && car.nitro > 0.01 && forward > 40;
  if (boosting) car.nitro = Math.max(0, car.nitro - dt * 0.42);
  const topSpeed = t.top * (boosting ? 1.24 : 1) * (onRoad ? 1 : 0.52);

  if (input.throttle) forward += t.accel * (boosting ? 1.55 : 1) * dt * Math.max(0, 1 - forward / (topSpeed * 1.12));
  if (input.brake) forward -= (forward > 12 ? 380 : 150) * dt;
  forward -= forward * (onRoad ? 0.32 : 1.15) * dt;
  if (!input.throttle && !input.brake) forward -= forward * 0.55 * dt;
  forward = Math.max(-95, Math.min(topSpeed, forward));

  const speedRatio = Math.min(1, Math.abs(forward) / 190);
  const steerAuthority = t.turn * speedRatio * (forward < 0 ? -1 : 1);
  car.angle += input.steer * steerAuthority * dt * (input.handbrake ? 1.45 : 1);

  const grip = input.handbrake ? t.grip * 0.22 : t.grip * (onRoad ? 1 : 0.55);
  lateral *= Math.exp(-grip * dt);
  car.drifting = Math.abs(lateral) > 62 && Math.abs(forward) > 130;
  if (car.drifting) car.nitro = Math.min(1, car.nitro + dt * 0.16);

  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  car.vx = nfx * forward - nfy * lateral;
  car.vy = nfy * forward + nfx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.x = Math.max(18, Math.min(1262, car.x));
  car.y = Math.max(66, Math.min(702, car.y));
  car.speed = forward;
  car.offRoad = !onRoad;
  car.boosting = boosting;
  return car;
}

// Soft body contact: overlapping cars push apart and trade a little speed,
// so a nudge in a corner costs both drivers instead of ghosting through.
export function resolveContacts(racers) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = 34;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2 + 0.6, ux = dx / d, uy = dy / d;
      // Separate sideways as well as apart, so two cars side by side in a
      // hairpin slide past each other instead of wedging nose to door.
      a.x -= ux * push - uy * 0.8; a.y -= uy * push + ux * 0.8;
      b.x += ux * push - uy * 0.8; b.y += uy * push + ux * 0.8;
      const damp = 0.94;
      a.vx *= damp; a.vy *= damp; b.vx *= damp; b.vy *= damp;
    }
  }
}

export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * 0.56);
}
