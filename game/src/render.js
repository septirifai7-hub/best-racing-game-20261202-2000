// render.js — every pixel: polar-night scenery, the circuit, the cars, the
// HUD, the menu and the results. Pure drawing; it never mutates race state.

import { CAR_TYPES, speedKmh } from './cars.js';
import { pointAt } from './track.js';

export const MENU_LAYOUT = {
  carCards: [0, 1, 2].map((i) => ({ x: 238 + i * 272, y: 318, w: 252, h: 118 })),
  trackButtons: [0, 1].map((i) => ({ x: 338 + i * 322, y: 462, w: 302, h: 54 })),
  start: { x: 490, y: 542, w: 300, h: 62 },
};
export const RESULTS_LAYOUT = {
  again: { x: 408, y: 598, w: 214, h: 52 },
  menu: { x: 658, y: 598, w: 214, h: 52 },
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(6, 18, 40, ${alpha})`;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140, 220, 255, .45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#eaf6ff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function drawSkyAndSnow(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#071633');
  g.addColorStop(0.45, '#10294f');
  g.addColorStop(1, '#1b3a63');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1280, 720);

  // Stars, then two aurora ribbons breathing over the circuit.
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 173) % 1280, y = (i * 61) % 150;
    ctx.globalAlpha = 0.35 + ((i * 37) % 10) / 16;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  const t = state.time * 0.35;
  for (const [base, colour, amp] of [[46, 'rgba(64,255,190,.5)', 24], [88, 'rgba(168,110,255,.4)', 30]]) {
    ctx.beginPath();
    for (let x = -20; x <= 1300; x += 26) {
      const y = base + Math.sin(x / 190 + t) * amp + Math.sin(x / 71 - t * 1.4) * 9;
      x === -20 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    for (let x = 1300; x >= -20; x -= 26) {
      const y = base + 58 + Math.sin(x / 190 + t) * amp + Math.sin(x / 71 - t * 1.4) * 9;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  // Moon.
  ctx.beginPath(); ctx.arc(1186, 62, 25, 0, Math.PI * 2);
  ctx.fillStyle = '#f4f9ff'; ctx.fill();
  ctx.beginPath(); ctx.arc(1176, 54, 21, 0, Math.PI * 2);
  ctx.fillStyle = '#0a1d3d'; ctx.fill();

  // Snowfield with sparkle.
  const snow = ctx.createLinearGradient(0, 120, 0, 720);
  snow.addColorStop(0, 'rgba(196,226,250,.30)');
  snow.addColorStop(1, 'rgba(150,190,232,.42)');
  ctx.fillStyle = snow;
  ctx.fillRect(0, 118, 1280, 602);
  for (const s of state.decor.sparkles) {
    ctx.globalAlpha = s.a;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The frozen lake in the infield, cracked ice and all.
  ctx.save();
  ctx.translate(642, 398); ctx.rotate(-0.08);
  ctx.beginPath(); ctx.ellipse(0, 0, 212, 104, 0, 0, Math.PI * 2);
  const ice = ctx.createRadialGradient(-40, -30, 20, 0, 0, 230);
  ice.addColorStop(0, 'rgba(190,240,255,.92)');
  ice.addColorStop(1, 'rgba(92,168,224,.88)');
  ctx.fillStyle = ice; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(70,130,190,.55)'; ctx.lineWidth = 1.6;
  for (const [x1, y1, x2, y2] of [[-150, -30, -40, 6], [-40, 6, 60, -44], [60, -44, 150, 8], [-40, 6, 10, 66], [10, 66, 118, 52]]) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.restore();
}

function trackPath(ctx, track) {
  ctx.beginPath();
  track.samples.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
  ctx.closePath();
}

function drawTrack(ctx, state) {
  const { track } = state, w = track.width;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const layers = [
    [w + 42, 'rgba(4,14,34,.55)'],
    [w + 30, '#a9c8e8'],
    [w + 22, '#d7263d'],
  ];
  for (const [width, colour] of layers) {
    trackPath(ctx, track);
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke();
  }
  // Red/white kerbs, painted segment by segment along the centreline.
  ctx.lineWidth = w + 22;
  for (let i = 0; i < track.count; i += 9) {
    ctx.beginPath();
    for (let k = 0; k <= 9; k++) {
      const s = track.samples[(i + k) % track.count];
      k === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y);
    }
    ctx.strokeStyle = (i / 9) % 2 ? '#f7fbff' : '#d7263d';
    ctx.stroke();
  }
  // Asphalt, polished centre, edge lines, centre dashes.
  trackPath(ctx, track);
  ctx.strokeStyle = '#27324e'; ctx.lineWidth = w; ctx.stroke();
  trackPath(ctx, track);
  ctx.strokeStyle = '#33436a'; ctx.lineWidth = w * 0.74; ctx.stroke();
  trackPath(ctx, track);
  ctx.setLineDash([26, 30]);
  ctx.strokeStyle = 'rgba(220,240,255,.55)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish chequerboard across the full width of the road.
  const s0 = track.samples[0];
  const cols = 8, rows = 2, cell = w / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const off = -w / 2 + c * cell, along = (r - 0.5) * cell;
      const x = s0.x + s0.nx * off + s0.tx * along;
      const y = s0.y + s0.ny * off + s0.ty * along;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(s0.ty, s0.tx));
      ctx.fillStyle = (r + c) % 2 ? '#0c1220' : '#ffffff';
      ctx.fillRect(-cell / 2, 0, cell, cell);
      ctx.restore();
    }
  }
  // Start gantry with the race name — the finish line means something.
  const left = pointAt(track, 0, -w / 2 - 16), right = pointAt(track, 0, w / 2 + 16);
  ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(left.x, left.y); ctx.lineTo(right.x, right.y); ctx.stroke();
  // Banner sits on the infield side of the line so cars never hide under it.
  const side = s0.ny < 0 ? 1 : -1;
  const midX = s0.x + s0.nx * side * (w / 2 + 44);
  const midY = s0.y + s0.ny * side * (w / 2 + 44);
  panel(ctx, midX - 118, midY - 17, 236, 34, 0.88);
  text(ctx, 'AURORA DRIFT GP', midX, midY + 1, 19, '#aef2d2', 'center', 900);
}

function drawDecor(ctx, state) {
  for (const rock of state.decor.rocks) {
    ctx.save(); ctx.translate(rock.x, rock.y); ctx.rotate(rock.rot); ctx.scale(rock.s, rock.s);
    ctx.fillStyle = '#5d7191';
    ctx.beginPath(); ctx.moveTo(-11, 6); ctx.lineTo(-4, -9); ctx.lineTo(8, -6); ctx.lineTo(12, 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(8, -6); ctx.lineTo(2, -1); ctx.lineTo(-7, -2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const tree of state.decor.trees) {
    ctx.save(); ctx.translate(tree.x, tree.y); ctx.scale(tree.s, tree.s);
    ctx.fillStyle = 'rgba(3,16,30,.35)';
    ctx.beginPath(); ctx.ellipse(4, 12, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3220'; ctx.fillRect(-2.5, 4, 5, 10);
    const greens = ['#0d4d3a', '#12604a', '#17755a'];
    greens.forEach((colour, i) => {
      const y = 8 - i * 11, half = 16 - i * 4;
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.lineTo(0, y - 20); ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.beginPath(); ctx.moveTo(-5, -22); ctx.lineTo(5, -22); ctx.lineTo(0, -31); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const lamp of state.decor.lights) {
    const glow = ctx.createRadialGradient(lamp.x, lamp.y, 2, lamp.x, lamp.y, 74);
    glow.addColorStop(0, 'rgba(255,240,190,.42)');
    glow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 74, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 4, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawCar(ctx, car, scale = 1) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.scale(scale, scale);
  // Headlight cone.
  const beam = ctx.createLinearGradient(14, 0, 92, 0);
  beam.addColorStop(0, 'rgba(255,244,190,.34)');
  beam.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.moveTo(15, -7); ctx.lineTo(94, -30); ctx.lineTo(94, 30); ctx.lineTo(15, 7); ctx.closePath(); ctx.fill();
  if (car.boosting) {
    ctx.fillStyle = 'rgba(90,220,255,.85)';
    ctx.beginPath(); ctx.moveTo(-19, -5); ctx.lineTo(-44 - Math.random() * 12, 0); ctx.lineTo(-19, 5); ctx.closePath(); ctx.fill();
  }
  // Shadow, wheels, body with a tapered nose, cabin, stripes, spoiler.
  ctx.fillStyle = 'rgba(2,10,24,.45)';
  ctx.beginPath(); ctx.ellipse(2, 5, 21, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#10141f';
  for (const [wx, wy] of [[11, -11], [11, 8], [-13, -11], [-13, 8]]) ctx.fillRect(wx, wy, 9, 5);
  ctx.fillStyle = car.body;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(13, -9); ctx.lineTo(-8, -11); ctx.lineTo(-18, -8);
  ctx.lineTo(-19, 8); ctx.lineTo(-8, 11); ctx.lineTo(13, 9); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = car.trim;
  ctx.fillRect(-19, -11, 5, 22);
  ctx.fillRect(4, -2.6, 15, 5.2);
  ctx.fillStyle = car.glass;
  roundRect(ctx, -7, -7.5, 13, 15, 5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.beginPath(); ctx.arc(18, -5.5, 2.6, 0, Math.PI * 2); ctx.arc(18, 5.5, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff4040';
  ctx.fillRect(-19.5, -7, 2.4, 4); ctx.fillRect(-19.5, 3, 2.4, 4);
  ctx.restore();
  if (car.isPlayer) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.arc(car.x, car.y, 27, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 42); ctx.lineTo(car.x - 8, car.y - 54); ctx.lineTo(car.x + 8, car.y - 54);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.kind === 'snow' ? '#ffffff' : 'rgba(200,215,235,.8)';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, state) {
  const player = state.player;
  panel(ctx, 18, 16, 252, 86);
  text(ctx, `LAP ${Math.min(player.lap, state.totalLaps)}/${state.totalLaps}`, 36, 42, 34, '#ffffff');
  text(ctx, `TIME ${formatTime(state.raceTime)}`, 36, 74, 19, '#aef2d2');
  text(ctx, `BEST ${formatTime(state.bestLap)}`, 158, 74, 19, '#9fc6e8');

  panel(ctx, 1010, 16, 252, 86);
  text(ctx, `POS ${state.playerPosition}/8`, 1244, 42, 34, '#ffffff', 'right');
  text(ctx, state.track.name.toUpperCase(), 1244, 74, 17, '#aef2d2', 'right');

  // Live standings tower, kept off the road in the bottom-left corner.
  panel(ctx, 18, 486, 182, 216, 0.58);
  text(ctx, 'STANDINGS', 34, 506, 15, '#9fc6e8');
  state.standings.forEach((car, i) => {
    const y = 528 + i * 21.5;
    ctx.fillStyle = car.body;
    ctx.beginPath(); ctx.arc(40, y, 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}. ${car.name}`, 54, y, 16, car.isPlayer ? '#ffffff' : '#cfe6ff', 'left', car.isPlayer ? 900 : 700);
    if (car.finished) text(ctx, 'FIN', 196, y, 13, '#aef2d2', 'right');
  });

  // Speed readout and nitro meter, bottom-right.
  panel(ctx, 1032, 584, 230, 118, 0.66);
  text(ctx, `${speedKmh(player)}`, 1168, 628, 58, '#ffffff', 'right', 900);
  text(ctx, 'km/h', 1244, 642, 19, '#9fc6e8', 'right');
  text(ctx, player.drifting ? 'DRIFT!' : player.boosting ? 'NITRO!' : 'NITRO', 1050, 676, 15, player.drifting ? '#ffd166' : '#aef2d2');
  ctx.fillStyle = 'rgba(255,255,255,.18)';
  roundRect(ctx, 1114, 669, 128, 13, 7); ctx.fill();
  ctx.fillStyle = '#37e0ff';
  if (player.nitro > 0.01) { roundRect(ctx, 1114, 669, 128 * player.nitro, 13, 7); ctx.fill(); }

  if (state.message && state.messageUntil > state.time) {
    panel(ctx, 440, 118, 400, 58, 0.8);
    text(ctx, state.message, 640, 148, 32, '#ffd166', 'center', 900);
  }
  if (state.mode === 'countdown') {
    const lit = Math.min(3, Math.floor(state.countdown) + 1);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(580 + i * 60, 150, 24, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#ff4040' : 'rgba(255,255,255,.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.stroke();
    }
    text(ctx, 'GET READY', 640, 205, 30, '#ffffff', 'center', 900);
  }
  if (state.mode === 'paused') {
    panel(ctx, 440, 300, 400, 110, 0.88);
    text(ctx, 'PAUSED', 640, 340, 40, '#ffffff', 'center', 900);
    text(ctx, 'Press P to keep racing', 640, 382, 19, '#9fc6e8', 'center');
  }
}

function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,30,.52)';
  ctx.fillRect(0, 0, 1280, 720);
  text(ctx, 'AURORA DRIFT GP', 640, 108, 72, '#ffffff', 'center', 900);
  text(ctx, 'Polar-night racing · 5 laps · 8 racers · drift to charge nitro', 640, 162, 24, '#aef2d2', 'center');
  text(ctx, 'CHOOSE YOUR CAR', 640, 216, 20, '#9fc6e8', 'center');
  MENU_LAYOUT.carCards.forEach((card, i) => {
    const type = CAR_TYPES[i], chosen = state.selectedCar === i;
    panel(ctx, card.x, card.y - 62, card.w, card.h + 62, chosen ? 0.92 : 0.7);
    if (chosen) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5; roundRect(ctx, card.x, card.y - 62, card.w, card.h + 62, 12); ctx.stroke(); }
    drawCar(ctx, { x: card.x + card.w / 2, y: card.y - 18, angle: -0.12, body: type.body, trim: type.trim, glass: type.glass }, 1.9);
    text(ctx, type.name, card.x + card.w / 2, card.y + 34, 26, '#ffffff', 'center', 900);
    text(ctx, type.desc, card.x + card.w / 2, card.y + 58, 16, '#9fc6e8', 'center');
    const bars = [['SPD', type.top / 500], ['ACC', type.accel / 320], ['GRP', type.grip / 10]];
    bars.forEach(([label, v], b) => {
      const y = card.y + 94; // single row of three mini-bars
      const x = card.x + 18 + b * 76;
      text(ctx, label, x, y - 12, 12, '#9fc6e8');
      ctx.fillStyle = 'rgba(255,255,255,.18)'; roundRect(ctx, x, y, 62, 8, 4); ctx.fill();
      ctx.fillStyle = '#37e0ff'; roundRect(ctx, x, y, 62 * Math.min(1, v), 8, 4); ctx.fill();
    });
  });
  MENU_LAYOUT.trackButtons.forEach((btn, i) => {
    const chosen = state.selectedTrack === i;
    panel(ctx, btn.x, btn.y, btn.w, btn.h, chosen ? 0.92 : 0.7);
    if (chosen) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5; roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12); ctx.stroke(); }
    text(ctx, state.trackNames[i], btn.x + btn.w / 2, btn.y + 27, 21, '#ffffff', 'center', 900);
  });
  const s = MENU_LAYOUT.start;
  ctx.fillStyle = '#ffb703';
  roundRect(ctx, s.x, s.y, s.w, s.h, 14); ctx.fill();
  text(ctx, 'START RACE', s.x + s.w / 2, s.y + s.h / 2 + 1, 30, '#231303', 'center', 900);
  text(ctx, 'WASD / arrows drive · SPACE drift · SHIFT nitro · mouse picks car & track', 640, 648, 18, '#cfe6ff', 'center');
}

function drawResults(ctx, state) {
  ctx.fillStyle = 'rgba(4,12,30,.55)';
  ctx.fillRect(0, 0, 1280, 720);
  panel(ctx, 340, 84, 600, 556, 0.9);
  text(ctx, 'FINISH!', 640, 132, 52, '#ffd166', 'center', 900);
  text(ctx, `You placed ${state.playerPosition} of 8 · best lap ${formatTime(state.bestLap)}`, 640, 176, 21, '#aef2d2', 'center');
  state.standings.forEach((car, i) => {
    const y = 222 + i * 42;
    if (car.isPlayer) { ctx.fillStyle = 'rgba(255,209,102,.22)'; roundRect(ctx, 384, y - 18, 512, 36, 9); ctx.fill(); }
    ctx.fillStyle = car.body;
    ctx.beginPath(); ctx.arc(420, y, 10, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}.`, 452, y, 24, i < 3 ? '#ffd166' : '#ffffff');
    text(ctx, car.name, 500, y, 24, car.isPlayer ? '#ffffff' : '#cfe6ff', 'left', car.isPlayer ? 900 : 700);
    text(ctx, car.finished ? formatTime(car.finishTime) : 'DNF', 856, y, 22, '#9fc6e8', 'right');
  });
  for (const [zone, label] of [[RESULTS_LAYOUT.again, 'RACE AGAIN'], [RESULTS_LAYOUT.menu, 'MENU']]) {
    ctx.fillStyle = label === 'RACE AGAIN' ? '#ffb703' : 'rgba(20,48,86,.95)';
    roundRect(ctx, zone.x, zone.y, zone.w, zone.h, 12); ctx.fill();
    text(ctx, label, zone.x + zone.w / 2, zone.y + zone.h / 2 + 1, 22, label === 'RACE AGAIN' ? '#231303' : '#eaf6ff', 'center', 900);
  }
}

export function drawScene(ctx, state) {
  drawSkyAndSnow(ctx, state);
  drawDecor(ctx, state);
  drawTrack(ctx, state);
  drawParticles(ctx, state);
  for (const car of state.racers) if (!car.isPlayer) drawCar(ctx, car, 1.18);
  drawCar(ctx, state.player, 1.18);
  if (state.mode === 'menu') drawMenu(ctx, state);
  else if (state.mode === 'results') { drawHud(ctx, state); drawResults(ctx, state); }
  else drawHud(ctx, state);
}
