// track.js — the two polar circuits: closed Catmull-Rom splines sampled into a
// centreline the physics, the AI and the painter all share.

export const TRACKS = [
  {
    id: 'aurora',
    name: 'Aurora Circuit',
    sub: 'Fast sweepers under the northern lights',
    width: 98,
    startNear: [560, 640],
    points: [
      [215, 525], [205, 360], [300, 232], [472, 168], [652, 208], [792, 138],
      [982, 162], [1092, 288], [1008, 422], [1088, 548], [932, 628], [722, 572],
      [560, 642], [382, 612],
    ],
  },
  {
    id: 'frostbite',
    name: 'Frostbite Loop',
    sub: 'Tight S-bends and a hairpin that bites',
    width: 88,
    startNear: [470, 650],
    points: [
      [242, 562], [188, 382], [332, 258], [522, 302], [612, 178], [802, 148],
      [902, 282], [818, 412], [982, 502], [902, 622], [652, 598], [470, 652],
      [322, 642],
    ],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline, rotated so sample 0 is the start/finish line.
export function buildTrack(def) {
  const pts = def.points, n = pts.length, per = 44, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j++) raw.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  let start = 0, best = Infinity;
  raw.forEach(([x, y], i) => {
    const d = (x - def.startNear[0]) ** 2 + (y - def.startNear[1]) ** 2;
    if (d < best) { best = d; start = i; }
  });
  const ordered = raw.slice(start).concat(raw.slice(0, start));
  const samples = ordered.map(([x, y], i) => {
    const [px, py] = ordered[(i - 1 + ordered.length) % ordered.length];
    const [qx, qy] = ordered[(i + 1) % ordered.length];
    const dx = qx - px, dy = qy - py, len = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / len, ty: dy / len, nx: -dy / len, ny: dx / len, curve: 0 };
  });
  let length = 0;
  samples.forEach((s, i) => {
    const a = samples[(i - 6 + samples.length) % samples.length];
    const b = samples[(i + 6) % samples.length];
    s.curve = Math.abs(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx));
    if (s.curve > Math.PI) s.curve = 2 * Math.PI - s.curve;
    const next = samples[(i + 1) % samples.length];
    length += Math.hypot(next.x - s.x, next.y - s.y);
  });
  return { ...def, samples, count: samples.length, length };
}

export function wrapIndex(track, i) {
  return ((Math.round(i) % track.count) + track.count) % track.count;
}

// A point on the road: centreline sample `index`, shifted `offset` px sideways.
export function pointAt(track, index, offset = 0) {
  const s = track.samples[wrapIndex(track, index)];
  return { x: s.x + s.nx * offset, y: s.y + s.ny * offset, angle: Math.atan2(s.ty, s.tx), sample: s };
}

// Nearest centreline sample to (x, y), searching a window around the last one
// so a car can never teleport its progress across the infield.
export function nearestIndex(track, x, y, hint = 0) {
  let bestI = wrapIndex(track, hint), bestD = Infinity;
  for (let k = -70; k <= 90; k++) {
    const i = wrapIndex(track, hint + k), s = track.samples[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; bestI = i; }
  }
  return bestI;
}

export function distanceToRoad(track, x, y, hint = 0) {
  const s = track.samples[nearestIndex(track, x, y, hint)];
  return Math.hypot(s.x - x, s.y - y);
}

// How sharp the road gets over the next stretch — the AI brakes for this.
export function curveAhead(track, index, span = 46) {
  let worst = 0;
  for (let k = 4; k < span; k += 4) {
    worst = Math.max(worst, track.samples[wrapIndex(track, index + k)].curve);
  }
  return worst;
}

// Deterministic scenery placement: pines, rocks and floodlights that keep
// clear of the road, from a seeded generator so screenshots are stable.
export function scatterDecor(track, rng) {
  const trees = [], rocks = [], lights = [], sparkles = [];
  const clearOfRoad = (x, y, margin) => {
    for (let i = 0; i < track.count; i += 6) {
      const s = track.samples[i];
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < (track.width / 2 + margin) ** 2) return false;
    }
    return true;
  };
  let guard = 0;
  while (trees.length < 88 && guard++ < 4000) {
    const x = 24 + rng() * 1232, y = 70 + rng() * 626;
    const onLake = ((x - 642) / 225) ** 2 + ((y - 398) / 118) ** 2 < 1;
    if (!onLake && clearOfRoad(x, y, 34)) trees.push({ x, y, s: 0.55 + rng() * 0.55, tone: rng() });
  }
  guard = 0;
  while (rocks.length < 26 && guard++ < 2000) {
    const x = 30 + rng() * 1220, y = 80 + rng() * 610;
    const onLake = ((x - 642) / 225) ** 2 + ((y - 398) / 118) ** 2 < 1;
    if (!onLake && clearOfRoad(x, y, 18)) rocks.push({ x, y, s: 0.5 + rng() * 0.8, rot: rng() * Math.PI });
  }
  for (let i = 0; i < track.count; i += 62) {
    const side = (i / 62) % 2 === 0 ? 1 : -1;
    const p = pointAt(track, i, side * (track.width / 2 + 30));
    lights.push({ x: p.x, y: p.y });
  }
  for (let i = 0; i < 260; i++) sparkles.push({ x: rng() * 1280, y: 60 + rng() * 660, r: rng() * 1.8 + 0.5, a: 0.25 + rng() * 0.6 });
  return { trees, rocks, lights, sparkles };
}
