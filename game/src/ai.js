// ai.js — rival drivers: they chase a point up the centreline, brake for the
// curvature ahead, pick a lane, dodge slower cars and spend nitro on straights.

import { curveAhead, pointAt, wrapIndex } from './track.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// Rubber-banding is deliberately mild: the field stays in sight for a whole
// race (criterion: a close field) without the leader being reeled in by magic.
export function aiInput(car, track, racers, raceTime, playerProgress) {
  const lookahead = 26 + Math.abs(car.speed) * 0.11;
  car.wobble += 0.016;
  let lane = Math.sin(car.wobble * 0.35 + car.lane * 7) * track.width * 0.2;

  // Dodge whoever is just ahead in the same lane.
  for (const other of racers) {
    if (other === car) continue;
    const ahead = other.progress - car.progress;
    if (ahead > 0 && ahead < 26) {
      const side = (other.x - car.x) * -Math.sin(car.angle) + (other.y - car.y) * Math.cos(car.angle);
      lane += (side > 0 ? -1 : 1) * track.width * 0.26;
    }
  }
  lane = Math.max(-track.width * 0.34, Math.min(track.width * 0.34, lane));

  const target = pointAt(track, car.sample + lookahead, lane);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(desired, car.angle) * 2.4));

  const curve = curveAhead(track, car.sample, 52);
  const gap = (playerProgress - car.progress) / track.count; // laps behind/ahead
  const pace = car.skill * (1 + Math.max(-0.045, Math.min(0.11, gap * 0.16)));
  const cornerSpeed = (car.type.top * pace) / (1 + curve * 2.6);
  const throttle = car.speed < cornerSpeed;
  const brake = car.speed > cornerSpeed * 1.14 && curve > 0.16;
  const nitro = curve < 0.05 && car.nitro > 0.55 && Math.abs(steer) < 0.25 && raceTime > 4;

  return { throttle, brake, steer, handbrake: curve > 0.42 && car.speed > 300, nitro };
}

export function gridSlot(track, slot) {
  // Two columns behind the start line, staggered like a real grid.
  const row = Math.floor(slot / 2), col = slot % 2;
  const back = 34 + row * 30;
  const samplesBack = back / (track.length / track.count);
  return pointAt(track, wrapIndex(track, -samplesBack), col === 0 ? -track.width * 0.22 : track.width * 0.22);
}
