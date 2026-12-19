// Rendering: a painter's-algorithm chase view over the archipelago.
//
// The terrain is a projected height-field grid sampled from the same
// analytic function the collision model uses, coloured by altitude —
// lagoon turquoise, sand, palm green, forest, volcanic rock, snow cap.
// On top of it sit the harbour city, the runway with its lights, the
// glowing courier rings, and the plane herself, with a lit instrument
// panel and HUD tapes for altitude, speed and heading.

import { VIEW_W, VIEW_H, RINGS, RUNWAY, MIN_SPEED_KT } from './config.js';
import { terrainHeight, nextRing, ringBearing, headingDeg, starsFor } from './world.js';
import { clamp, lerp, hash2, angleDelta } from './random.js';

const FOCAL = 780;
const CX = VIEW_W / 2;
const HORIZON = 330;

function makeCamera(state) {
  const back = state.camera === 'cockpit' ? 2 : 42;
  const up = state.camera === 'cockpit' ? 3.2 : 14;
  return {
    x: state.x - Math.sin(state.heading) * back,
    z: state.z - Math.cos(state.heading) * back,
    y: state.y + up,
    heading: state.heading,
    rollTilt: -state.roll * 0.55,
    pitchShift: state.pitch * 260,
  };
}

// Project a world point; returns null when behind the camera.
function project(cam, x, y, z) {
  const dx = x - cam.x;
  const dz = z - cam.z;
  const sin = Math.sin(cam.heading);
  const cos = Math.cos(cam.heading);
  const forward = dx * sin + dz * cos;
  if (forward < 8) return null;
  const right = dx * cos - dz * sin;
  const up = y - cam.y;
  let sx = CX + (right / forward) * FOCAL;
  let sy = HORIZON + cam.pitchShift - (up / forward) * FOCAL;
  // Bank tilts the whole world around the screen centre.
  const ox = sx - CX;
  const oy = sy - 360;
  const c = Math.cos(cam.rollTilt);
  const s = Math.sin(cam.rollTilt);
  sx = CX + ox * c - oy * s;
  sy = 360 + ox * s + oy * c;
  return { x: sx, y: sy, depth: forward, scale: FOCAL / forward };
}

function fogColour(r, g, b, depth) {
  const t = clamp((depth - 900) / 5200, 0, 0.82);
  return `rgb(${Math.round(lerp(r, 196, t))},${Math.round(lerp(g, 222, t))},${Math.round(lerp(b, 238, t))})`;
}

function groundColour(h, slope, jitter, depth) {
  let rgb;
  if (h < -3) rgb = [26, 110, 158];                    // open sea
  else if (h < 1.5) rgb = [64, 178, 190];              // lagoon shallows
  else if (h < 7) rgb = [238, 220, 170];               // sand
  else if (h < 70) rgb = [96, 176, 92];                // palm coast
  else if (h < 240) rgb = [52, 138, 74];               // forest
  else if (h < 520) rgb = [74, 116, 66];               // highland scrub
  else if (h < 820) rgb = [112, 96, 82];               // volcanic rock
  else if (h < 1010) rgb = [88, 76, 74];               // ash and cinder
  else rgb = [242, 246, 250];                          // snow cap
  const shade = clamp(1 - slope * 0.55 + (jitter - 0.5) * 0.13, 0.62, 1.12);
  return fogColour(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, depth);
}

function drawSky(ctx, cam, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, HORIZON + 190);
  grad.addColorStop(0, '#2b63a8');
  grad.addColorStop(0.45, '#6db3e2');
  grad.addColorStop(0.8, '#c4e4f2');
  grad.addColorStop(1, '#ffe3b3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Morning sun fixed in the east-north-east; it slides across the sky
  // as the plane turns.
  const sunBearing = 1.15;
  const rel = angleDelta(cam.heading, sunBearing);
  if (Math.abs(rel) < 1.25) {
    const sx = CX + Math.tan(rel) * FOCAL;
    const sy = HORIZON - 150 + cam.pitchShift;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 240);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.18, 'rgba(255,214,130,0.55)');
    glow.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 240, sy - 240, 480, 480);
    ctx.fillStyle = '#fff7d6';
    ctx.beginPath();
    ctx.arc(sx, sy, 27, 0, Math.PI * 2);
    ctx.fill();
  }

  // Volcano smoke: a lazy plume over Mount Laras.
  const smoke = project(cam, -3300, 1240, 1700);
  if (smoke && smoke.depth < 9000) {
    for (let i = 0; i < 7; i += 1) {
      const drift = ((state.time * 9 + i * 47) % 330);
      const px = smoke.x + drift * smoke.scale * 0.55;
      const py = smoke.y - drift * smoke.scale * 0.34;
      const pr = (26 + drift * 0.32) * smoke.scale;
      ctx.fillStyle = `rgba(240,244,248,${0.34 - i * 0.035})`;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.5, pr * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawClouds(ctx, cam, state) {
  const items = [];
  for (const cloud of state.scenery.clouds) {
    const x = cloud.x + ((state.time * cloud.drift) % 400);
    const p = project(cam, x, cloud.y, cloud.z);
    if (p && p.depth > 260 && p.depth < 9500) items.push({ p, cloud });
  }
  items.sort((a, b) => b.p.depth - a.p.depth);
  for (const { p, cloud } of items) {
    const w = cloud.s * p.scale;
    if (w < 6) continue;
    const alpha = clamp(0.62 - p.depth / 14000, 0.16, 0.62);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    for (let i = 0; i < 5; i += 1) {
      const ox = (hash2(i * 7, cloud.s | 0) - 0.5) * w * 0.95;
      const oy = (hash2(i * 13, cloud.s | 0) - 0.5) * w * 0.16;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, w * (0.27 - i * 0.024), w * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTerrain(ctx, cam) {
  const sin = Math.sin(cam.heading);
  const cos = Math.cos(cam.heading);
  const rows = [];
  let depth = 90;
  while (depth < 7200) {
    rows.push(depth);
    depth *= 1.13;
  }
  const cols = 62;
  // Sample the grid once, then paint far rows first.
  const grid = rows.map((d) => {
    const halfWidth = d * 1.28 + 160;
    const pts = [];
    for (let c = 0; c <= cols; c += 1) {
      const lateral = -halfWidth + (2 * halfWidth * c) / cols;
      const wx = cam.x + sin * d + cos * lateral;
      const wz = cam.z + cos * d - sin * lateral;
      const h = terrainHeight(wx, wz);
      pts.push({ wx, wz, h, p: project(cam, wx, Math.max(h, 0), wz) });
    }
    return pts;
  });
  for (let r = grid.length - 2; r >= 0; r -= 1) {
    const near = grid[r];
    const far = grid[r + 1];
    for (let c = 0; c < cols; c += 1) {
      const a = near[c];
      const b = near[c + 1];
      const d = far[c + 1];
      const e = far[c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const hAvg = (a.h + b.h + d.h + e.h) / 4;
      const slope = clamp(Math.abs(e.h - a.h) / Math.max(40, rows[r] * 0.16), 0, 1);
      const jitter = hash2(Math.floor(a.wx / 240), Math.floor(a.wz / 240));
      ctx.fillStyle = groundColour(hAvg, slope, jitter, rows[r]);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y + 1.5);
      ctx.lineTo(b.p.x, b.p.y + 1.5);
      ctx.lineTo(d.p.x, d.p.y);
      ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawCity(ctx, cam, state) {
  const items = [];
  for (const block of state.scenery.city) {
    const base = project(cam, block.x, block.ground, block.z);
    if (base && base.depth < 5600) items.push({ block, base });
  }
  items.sort((a, b) => b.base.depth - a.base.depth);
  for (const { block, base } of items) {
    const top = project(cam, block.x, block.ground + block.h, block.z);
    if (!top) continue;
    const w = Math.max(2, block.w * base.scale);
    const tones = [[226, 214, 196], [196, 208, 222], [232, 198, 176], [206, 224, 210]];
    const tone = tones[Math.floor(block.hue * tones.length) % tones.length];
    ctx.fillStyle = fogColour(tone[0] * 0.82, tone[1] * 0.82, tone[2] * 0.82, base.depth);
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
    ctx.fillStyle = fogColour(tone[0], tone[1], tone[2], base.depth);
    ctx.fillRect(base.x - w / 2, top.y, w * 0.62, base.y - top.y);
    // Lit windows, stable per block.
    if (w > 9 && base.depth < 3400) {
      ctx.fillStyle = 'rgba(255,214,120,0.9)';
      const rowsW = Math.floor((base.y - top.y) / 9);
      const colsW = Math.floor(w / 8);
      for (let ry = 0; ry < rowsW; ry += 1) {
        for (let cx = 0; cx < colsW; cx += 1) {
          if (hash2((block.x | 0) + cx * 31, (block.z | 0) + ry * 57) < block.lit * 0.5) {
            ctx.fillRect(base.x - w / 2 + 3 + cx * 8, top.y + 4 + ry * 9, 3.4, 4.4);
          }
        }
      }
    }
  }
}

function drawPalms(ctx, cam, state) {
  const items = [];
  for (const palm of state.scenery.palms) {
    const p = project(cam, palm.x, palm.ground, palm.z);
    if (p && p.depth > 120 && p.depth < 2400) items.push({ palm, p });
  }
  items.sort((a, b) => b.p.depth - a.p.depth);
  for (const { palm, p } of items.slice(-110)) {
    const h = 17 * palm.s * p.scale;
    if (h < 3) continue;
    ctx.strokeStyle = 'rgba(96,72,44,0.9)';
    ctx.lineWidth = Math.max(1, h * 0.07);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo(p.x + h * 0.12, p.y - h * 0.6, p.x + h * 0.22, p.y - h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(34,120,58,0.95)';
    ctx.lineWidth = Math.max(1, h * 0.06);
    for (let i = 0; i < 5; i += 1) {
      const a = -0.4 - i * 0.52;
      ctx.beginPath();
      ctx.moveTo(p.x + h * 0.22, p.y - h);
      ctx.quadraticCurveTo(
        p.x + h * 0.22 + Math.cos(a) * h * 0.42,
        p.y - h + Math.sin(a) * h * 0.3 - h * 0.12,
        p.x + h * 0.22 + Math.cos(a) * h * 0.66,
        p.y - h + Math.sin(a) * h * 0.34 + h * 0.16,
      );
      ctx.stroke();
    }
  }
}

function drawRunway(ctx, cam, state) {
  const halfL = RUNWAY.length / 2;
  const halfW = RUNWAY.width / 2;
  const corners = [
    project(cam, RUNWAY.x - halfW, RUNWAY.elevM, RUNWAY.z - halfL),
    project(cam, RUNWAY.x + halfW, RUNWAY.elevM, RUNWAY.z - halfL),
    project(cam, RUNWAY.x + halfW, RUNWAY.elevM, RUNWAY.z + halfL),
    project(cam, RUNWAY.x - halfW, RUNWAY.elevM, RUNWAY.z + halfL),
  ];
  if (corners.some((p) => !p)) return;
  const depth = corners[0].depth;
  if (depth > 8000) return;
  ctx.fillStyle = fogColour(52, 56, 62, depth);
  ctx.beginPath();
  corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  // Edge lines, centreline dashes and threshold piano keys.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = Math.max(1, 3.2 * corners[0].scale);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  ctx.lineTo(corners[3].x, corners[3].y);
  ctx.moveTo(corners[1].x, corners[1].y);
  ctx.lineTo(corners[2].x, corners[2].y);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  for (let i = 0; i < 12; i += 1) {
    const z0 = -halfL + 90 + i * 118;
    const a = project(cam, RUNWAY.x - 3, RUNWAY.elevM, RUNWAY.z + z0);
    const b = project(cam, RUNWAY.x + 3, RUNWAY.elevM, RUNWAY.z + z0);
    const c = project(cam, RUNWAY.x + 3, RUNWAY.elevM, RUNWAY.z + z0 + 52);
    const d = project(cam, RUNWAY.x - 3, RUNWAY.elevM, RUNWAY.z + z0 + 52);
    if (!a || !b || !c || !d) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  for (let i = -3; i <= 3; i += 1) {
    if (i === 0) continue;
    const a = project(cam, RUNWAY.x + i * 11 - 3, RUNWAY.elevM, RUNWAY.z - halfL + 24);
    const b = project(cam, RUNWAY.x + i * 11 + 3, RUNWAY.elevM, RUNWAY.z - halfL + 24);
    const c = project(cam, RUNWAY.x + i * 11 + 3, RUNWAY.elevM, RUNWAY.z - halfL + 118);
    const d = project(cam, RUNWAY.x + i * 11 - 3, RUNWAY.elevM, RUNWAY.z - halfL + 118);
    if (!a || !b || !c || !d) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  // Runway edge lights and the green threshold bar.
  for (let i = 0; i <= 14; i += 1) {
    const z = -halfL + (RUNWAY.length * i) / 14;
    for (const side of [-1, 1]) {
      const p = project(cam, RUNWAY.x + side * (halfW + 7), RUNWAY.elevM + 1.4, RUNWAY.z + z);
      if (!p) continue;
      ctx.fillStyle = i === 0 ? '#39ff88' : '#ffd76a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(2.6 * p.scale, 1, 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Tower and hangars beside the strip.
  const towerBase = project(cam, RUNWAY.x + 190, RUNWAY.elevM, RUNWAY.z + 120);
  const towerTop = project(cam, RUNWAY.x + 190, RUNWAY.elevM + 62, RUNWAY.z + 120);
  if (towerBase && towerTop && towerBase.depth < 6000) {
    const w = Math.max(3, 26 * towerBase.scale);
    ctx.fillStyle = fogColour(232, 228, 218, towerBase.depth);
    ctx.fillRect(towerBase.x - w / 2, towerTop.y, w, towerBase.y - towerTop.y);
    ctx.fillStyle = '#1d3a52';
    ctx.fillRect(towerBase.x - w * 0.72, towerTop.y - w * 0.4, w * 1.44, w * 0.42);
    ctx.fillStyle = 'rgba(255,90,80,0.95)';
    ctx.beginPath();
    ctx.arc(towerBase.x, towerTop.y - w * 0.55, Math.max(1.6, w * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }
  void state;
}

function drawRings(ctx, cam, state) {
  const items = RINGS.map((ring, i) => ({ ring, i, p: project(cam, ring.x, ring.y, ring.z) }))
    .filter((it) => it.p && it.p.depth < 9000)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { ring, i, p } of items) {
    const r = ring.r * p.scale;
    if (r < 3) continue;
    const active = i === state.ringIndex;
    const done = i < state.ringIndex;
    if (active) {
      // Beacon beam so the next ring reads from kilometres away.
      const top = project(cam, ring.x, ring.y + 900, ring.z);
      if (top) {
        const grad = ctx.createLinearGradient(0, top.y, 0, p.y);
        grad.addColorStop(0, 'rgba(255,196,64,0)');
        grad.addColorStop(1, 'rgba(255,196,64,0.4)');
        ctx.fillStyle = grad;
        const bw = Math.max(3, r * 0.16);
        ctx.fillRect(p.x - bw / 2, top.y, bw, p.y - top.y);
      }
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(cam.rollTilt);
    const pulse = active ? 1 + Math.sin(state.time * 4.2) * 0.035 : 1;
    ctx.lineWidth = clamp(r * 0.085, 2.2, 15);
    ctx.strokeStyle = done
      ? 'rgba(120,200,170,0.4)'
      : active ? '#ffc440' : 'rgba(64,224,208,0.85)';
    ctx.shadowColor = active ? 'rgba(255,180,40,0.9)' : 'rgba(64,224,208,0.6)';
    ctx.shadowBlur = active ? 26 : 12;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * pulse, r * 0.94 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = clamp(r * 0.028, 1, 5);
    ctx.strokeStyle = done ? 'rgba(200,240,220,0.35)' : 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.9 * pulse, r * 0.85 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Ring number tab at the top of the hoop.
    if (r > 26) {
      ctx.fillStyle = active ? '#ffc440' : 'rgba(20,60,80,0.85)';
      const label = String(i + 1);
      ctx.font = `700 ${clamp(r * 0.3, 13, 30)}px system-ui, sans-serif`;
      const tw = ctx.measureText(label).width + 16;
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -r * 0.94 - 17, tw, 30, 8);
      ctx.fill();
      ctx.fillStyle = active ? '#402a00' : '#dff6ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -r * 0.94 - 1);
    }
    ctx.restore();
  }
}

function drawPlaneShadow(ctx, cam, state) {
  const ground = Math.max(terrainHeight(state.x, state.z), 0);
  const p = project(cam, state.x, ground + 0.5, state.z);
  if (!p) return;
  const heightAbove = state.y - ground;
  const size = clamp(15000 / (heightAbove + 130), 8, 74) * (p.scale * 42);
  ctx.fillStyle = `rgba(10,30,40,${clamp(0.34 - heightAbove / 2600, 0.05, 0.34)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, size * 1.7, size * 0.34, cam.rollTilt, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlane(ctx, state) {
  if (state.camera === 'cockpit') {
    // Engine cowling and spinner filling the lower centre.
    ctx.save();
    ctx.translate(CX, 648);
    ctx.rotate(-state.roll * 0.35);
    const grad = ctx.createLinearGradient(0, -70, 0, 60);
    grad.addColorStop(0, '#f4f7fa');
    grad.addColorStop(1, '#b9c9d6');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 26, 215, 86, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e4572e';
    ctx.fillRect(-215, -6, 430, 13);
    ctx.fillStyle = 'rgba(30,40,52,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, -34, 150, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const bobY = Math.sin(state.time * 2.1) * 2.4;
  ctx.save();
  ctx.translate(CX, 466 + bobY - state.pitch * 120);
  ctx.rotate(state.roll * 0.82);
  const s = 0.8;
  ctx.scale(s, s);

  // Main wing with courier-orange tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-265, 0, 265, 0);
  wingGrad.addColorStop(0, '#dfe9f2');
  wingGrad.addColorStop(0.5, '#ffffff');
  wingGrad.addColorStop(1, '#d5e2ee');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-268, 26);
  ctx.lineTo(-58, -16);
  ctx.lineTo(58, -16);
  ctx.lineTo(268, 26);
  ctx.lineTo(252, 48);
  ctx.lineTo(52, 26);
  ctx.lineTo(-52, 26);
  ctx.lineTo(-252, 48);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-268, 26); ctx.lineTo(-196, 12); ctx.lineTo(-188, 40); ctx.lineTo(-252, 48);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(268, 26); ctx.lineTo(196, 12); ctx.lineTo(188, 40); ctx.lineTo(252, 48);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,90,110,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-188, 40); ctx.lineTo(-70, 22);
  ctx.moveTo(188, 40); ctx.lineTo(70, 22);
  ctx.stroke();

  // Fuselage, tapering to the tail.
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, '#c8d8e6');
  bodyGrad.addColorStop(0.42, '#ffffff');
  bodyGrad.addColorStop(1, '#b7cadd');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(34, -104, 44, -52, 40, 6);
  ctx.bezierCurveTo(37, 58, 22, 104, 9, 128);
  ctx.lineTo(-9, 128);
  ctx.bezierCurveTo(-22, 104, -37, 58, -40, 6);
  ctx.bezierCurveTo(-44, -52, -34, -104, 0, -118);
  ctx.fill();
  // Courier cheatline.
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(-41, -8);
  ctx.quadraticCurveTo(0, 6, 41, -8);
  ctx.lineTo(39, 12);
  ctx.quadraticCurveTo(0, 26, -39, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#146b8a';
  ctx.beginPath();
  ctx.moveTo(-39, 14);
  ctx.quadraticCurveTo(0, 28, 39, 14);
  ctx.lineTo(38, 24);
  ctx.quadraticCurveTo(0, 38, -38, 24);
  ctx.closePath();
  ctx.fill();

  // Canopy glass with a sky reflection streak.
  const glass = ctx.createLinearGradient(0, -92, 0, -18);
  glass.addColorStop(0, '#bfe9ff');
  glass.addColorStop(0.55, '#3d7ea6');
  glass.addColorStop(1, '#17394f');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -54, 27, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-9, -72, 7, 20, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,50,70,0.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, -54, 27, 42, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Propeller blur disc and spinner at the nose.
  ctx.fillStyle = 'rgba(24,32,42,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, -122, 74, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,32,42,0.4)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -122, 74, 15, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.ellipse(0, -120, 12, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tailplane and fin with the courier mark.
  ctx.fillStyle = '#e8f0f7';
  ctx.beginPath();
  ctx.moveTo(-96, 118); ctx.lineTo(-14, 96); ctx.lineTo(14, 96); ctx.lineTo(96, 118);
  ctx.lineTo(88, 134); ctx.lineTo(-88, 134);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#146b8a';
  ctx.beginPath();
  ctx.moveTo(-7, 132); ctx.lineTo(0, 66); ctx.lineTo(10, 92); ctx.lineTo(9, 132);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffc440';
  ctx.beginPath();
  ctx.arc(1, 104, 7.5, 0, Math.PI * 2);
  ctx.fill();

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = Math.sin(state.time * 6) > 0.55;
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath(); ctx.arc(-262, 34, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2ee66b';
  ctx.beginPath(); ctx.arc(262, 34, 6, 0, Math.PI * 2); ctx.fill();
  if (blink) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(0, 132, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function panelBox(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function drawGauge(ctx, cx, cy, r, label, drawFace) {
  ctx.fillStyle = '#101c28';
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3d5a73';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#16283a';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  drawFace(cx, cy, r);
  ctx.restore();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r + 19);
}

function needle(ctx, cx, cy, r, angle, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(angle) * r * 0.18, cy - Math.sin(angle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(angle) * r * 0.82, cy + Math.sin(angle) * r * 0.82);
  ctx.stroke();
  ctx.fillStyle = '#e8f2fa';
  ctx.beginPath(); ctx.arc(cx, cy, 4.6, 0, Math.PI * 2); ctx.fill();
}

function drawPanel(ctx, state) {
  const top = VIEW_H - 128;
  const grad = ctx.createLinearGradient(0, top, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(16,30,44,0.94)');
  grad.addColorStop(1, 'rgba(8,17,27,0.98)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, top, VIEW_W, 128);
  ctx.fillStyle = '#e4572e';
  ctx.fillRect(0, top, VIEW_W, 3);

  const cy = top + 56;
  const r = 43;
  // Airspeed indicator.
  drawGauge(ctx, 330, cy, r, 'AIRSPEED KT', (cx, cyy, rr) => {
    for (let v = 0; v <= 200; v += 20) {
      const a = Math.PI * 0.75 + (v / 220) * Math.PI * 1.5;
      ctx.strokeStyle = v < MIN_SPEED_KT ? '#ff5a4e' : '#cfe6f5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rr * 0.78, cyy + Math.sin(a) * rr * 0.78);
      ctx.lineTo(cx + Math.cos(a) * rr * 0.94, cyy + Math.sin(a) * rr * 0.94);
      ctx.stroke();
      ctx.fillStyle = '#cfe6f5';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(v), cx + Math.cos(a) * rr * 0.6, cyy + Math.sin(a) * rr * 0.6 + 3);
    }
    needle(ctx, cx, cyy, rr, Math.PI * 0.75 + (clamp(state.speedKt, 0, 220) / 220) * Math.PI * 1.5, '#ffc440');
  });
  // Artificial horizon.
  drawGauge(ctx, 470, cy, r, 'HORIZON', (cx, cyy, rr) => {
    ctx.save();
    ctx.translate(cx, cyy);
    ctx.rotate(-state.roll);
    ctx.translate(0, state.pitch * rr * 1.5);
    ctx.fillStyle = '#3f8fd2';
    ctx.fillRect(-rr * 1.6, -rr * 1.6, rr * 3.2, rr * 1.6);
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-rr * 1.6, 0, rr * 3.2, rr * 1.6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-rr * 1.6, -1.4, rr * 3.2, 2.8);
    ctx.restore();
    ctx.strokeStyle = '#ffc440';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - rr * 0.62, cyy); ctx.lineTo(cx - rr * 0.2, cyy);
    ctx.lineTo(cx, cyy + 7); ctx.lineTo(cx + rr * 0.2, cyy);
    ctx.lineTo(cx + rr * 0.62, cyy);
    ctx.stroke();
  });
  // Altimeter (feet, thousands needle long, hundreds short).
  const altFt = state.y * 3.28084;
  drawGauge(ctx, 610, cy, r, 'ALTITUDE FT', (cx, cyy, rr) => {
    for (let v = 0; v < 10; v += 1) {
      const a = -Math.PI / 2 + (v / 10) * Math.PI * 2;
      ctx.fillStyle = '#cfe6f5';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(v), cx + Math.cos(a) * rr * 0.74, cyy + Math.sin(a) * rr * 0.74 + 4);
    }
    needle(ctx, cx, cyy, rr * 0.62, -Math.PI / 2 + (altFt / 10000) * Math.PI * 2, '#7fd4ff');
    needle(ctx, cx, cyy, rr, -Math.PI / 2 + ((altFt % 1000) / 1000) * Math.PI * 2, '#ffc440');
  });
  // Heading indicator with the ring bearing bug.
  const info = ringBearing(state);
  drawGauge(ctx, 750, cy, r, 'HEADING', (cx, cyy, rr) => {
    const labels = ['N', 'E', 'S', 'W'];
    for (let v = 0; v < 12; v += 1) {
      const a = -Math.PI / 2 + (v / 12) * Math.PI * 2 - state.heading;
      ctx.strokeStyle = '#cfe6f5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rr * 0.84, cyy + Math.sin(a) * rr * 0.84);
      ctx.lineTo(cx + Math.cos(a) * rr * 0.96, cyy + Math.sin(a) * rr * 0.96);
      ctx.stroke();
      if (v % 3 === 0) {
        ctx.fillStyle = v === 0 ? '#ff8a5c' : '#cfe6f5';
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(labels[v / 3], cx + Math.cos(a) * rr * 0.64, cyy + Math.sin(a) * rr * 0.64 + 4);
      }
    }
    const bug = -Math.PI / 2 + angleDelta(state.heading, info.bearing);
    ctx.fillStyle = info.isRunway ? '#39ff88' : '#ffc440';
    ctx.save();
    ctx.translate(cx + Math.cos(bug) * rr * 0.9, cyy + Math.sin(bug) * rr * 0.9);
    ctx.rotate(bug + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -7); ctx.lineTo(5.5, 5); ctx.lineTo(-5.5, 5);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffc440';
    ctx.beginPath();
    ctx.moveTo(cx, cyy - rr * 0.98); ctx.lineTo(cx - 6, cyy - rr * 0.8); ctx.lineTo(cx + 6, cyy - rr * 0.8);
    ctx.closePath(); ctx.fill();
  });
  // Vertical speed.
  drawGauge(ctx, 890, cy, r, 'VERT SPEED', (cx, cyy, rr) => {
    for (let v = -2; v <= 2; v += 1) {
      const a = Math.PI + (v / 2.6) * Math.PI * 0.72;
      ctx.fillStyle = '#cfe6f5';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(v === 0 ? '0' : `${v > 0 ? '+' : ''}${v}k`, cx + Math.cos(a) * rr * 0.68, cyy + Math.sin(a) * rr * 0.68 + 3);
    }
    const fpm = state.vsi * 196.85;
    needle(ctx, cx, cyy, rr, Math.PI + clamp(fpm / 2600, -1, 1) * Math.PI * 0.72, '#7fd4ff');
  });

  // Throttle quadrant on the left of the panel.
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THROTTLE', 120, top + 24);
  ctx.fillStyle = '#0c1826';
  panelBox(ctx, 62, top + 34, 116, 20, 6);
  const thrGrad = ctx.createLinearGradient(62, 0, 178, 0);
  thrGrad.addColorStop(0, '#2ee66b');
  thrGrad.addColorStop(0.75, '#ffc440');
  thrGrad.addColorStop(1, '#ff5a4e');
  ctx.fillStyle = thrGrad;
  panelBox(ctx, 64, top + 36, 112 * state.throttle, 16, 5);
  ctx.fillStyle = '#e8f2fa';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(`${Math.round(state.throttle * 100)}%`, 120, top + 76);
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3da';
  ctx.fillText('SHIFT / CTRL', 120, top + 96);

  // Route chart on the right of the panel: islands, rings, plane.
  const chartX = 1032;
  const chartY = top + 12;
  const chartS = 104;
  ctx.fillStyle = '#0d2233';
  panelBox(ctx, chartX, chartY, chartS + 118, chartS, 8);
  ctx.strokeStyle = '#3d5a73';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(chartX, chartY, chartS + 118, chartS, 8); ctx.stroke();
  const toChart = (x, z) => [
    chartX + 12 + ((x + 4600) / 9200) * (chartS + 94),
    chartY + chartS - 8 - ((z + 4200) / 9200) * (chartS - 16),
  ];
  ctx.fillStyle = '#2c7a4b';
  for (const [ix, iz, ir] of [[0, -600, 1500], [-3300, 1700, 1300], [-1500, 3600, 1000], [2600, 2400, 1100], [3300, -900, 950], [600, -3200, 1150], [-2600, -2400, 900]]) {
    const [px, py] = toChart(ix, iz);
    ctx.beginPath();
    ctx.ellipse(px, py, (ir / 9200) * (chartS + 94), (ir / 9200) * (chartS - 16), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  RINGS.forEach((ring, i) => {
    const [px, py] = toChart(ring.x, ring.z);
    ctx.fillStyle = i < state.ringIndex ? '#39ff88' : i === state.ringIndex ? '#ffc440' : '#40e0d0';
    ctx.beginPath(); ctx.arc(px, py, i === state.ringIndex ? 4.6 : 3.2, 0, Math.PI * 2); ctx.fill();
  });
  const [rx, ry] = toChart(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rx - 2, ry - 7, 4, 14);
  const [px, py] = toChart(state.x, state.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.heading);
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ROUTE CHART', chartX + 10, chartY + 15);
}

function drawHud(ctx, state) {
  // Compass tape across the top.
  const tapeW = 520;
  const tapeX = CX - tapeW / 2;
  ctx.fillStyle = 'rgba(10,24,38,0.72)';
  panelBox(ctx, tapeX, 14, tapeW, 40, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(tapeX, 14, tapeW, 40, 10); ctx.clip();
  const hdg = headingDeg(state);
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = CX + (d - (hdg - Math.round(hdg / 5) * 5)) * 3.6;
    if (deg % 30 === 0) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      ctx.fillStyle = deg === 0 ? '#ff8a5c' : '#e8f2fa';
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText(names[deg], x, 39);
    } else {
      ctx.fillStyle = 'rgba(207,230,245,0.8)';
      ctx.fillRect(x - 1, 36, 2, 9);
    }
  }
  // Next-ring bearing diamond on the tape.
  const info = ringBearing(state);
  const relDeg = angleDelta(state.heading, info.bearing) * 180 / Math.PI;
  if (Math.abs(relDeg) < 72) {
    ctx.fillStyle = info.isRunway ? '#39ff88' : '#ffc440';
    ctx.save();
    ctx.translate(CX + relDeg * 3.6, 22);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = '#ffc440';
  ctx.beginPath();
  ctx.moveTo(CX, 54); ctx.lineTo(CX - 8, 66); ctx.lineTo(CX + 8, 66);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(10,24,38,0.85)';
  panelBox(ctx, CX - 42, 68, 84, 28, 7);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(hdg)).padStart(3, '0')}°`, CX, 88);

  // Score and route progress, top corners.
  ctx.fillStyle = 'rgba(10,24,38,0.72)';
  panelBox(ctx, 16, 14, 218, 74, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc3da';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('SCORE', 32, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(state.score.toLocaleString('en-US'), 32, 72);
  ctx.fillStyle = 'rgba(10,24,38,0.72)';
  panelBox(ctx, VIEW_W - 234, 14, 218, 74, 12);
  ctx.fillStyle = '#9fc3da';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('SKY RINGS', VIEW_W - 218, 38);
  ctx.fillStyle = '#ffc440';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`${state.ringsHit} / ${RINGS.length}`, VIEW_W - 218, 72);
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  ctx.fillStyle = '#e8f2fa';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${mins}:${String(secs).padStart(2, '0')}`, VIEW_W - 32, 72);

  // Speed and altitude tapes flanking the view.
  drawTape(ctx, 34, 210, state.speedKt, 20, 'KT', state.speedKt < MIN_SPEED_KT);
  drawTape(ctx, VIEW_W - 96, 210, state.y * 3.28084, 200, 'FT', false);

  // Distance to the next ring or the runway.
  const label = info.isRunway ? 'PORT ARUNIKA' : `RING ${state.ringIndex + 1}`;
  ctx.fillStyle = 'rgba(10,24,38,0.72)';
  panelBox(ctx, CX - 118, 104, 236, 32, 9);
  ctx.fillStyle = info.isRunway ? '#39ff88' : '#ffd76a';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${label}  ${(info.distance / 1000).toFixed(1)} km`, CX, 126);

  if (state.message && state.time < state.messageUntil) {
    ctx.font = '700 20px system-ui, sans-serif';
    const w = Math.max(360, ctx.measureText(state.message).width + 70);
    ctx.fillStyle = 'rgba(10,24,38,0.78)';
    panelBox(ctx, CX - w / 2, 148, w, 42, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(state.message, CX, 176);
  }
  if (state.speedKt < MIN_SPEED_KT && state.screen === 'fly') {
    const flash = Math.sin(state.time * 9) > -0.2;
    if (flash) {
      ctx.fillStyle = 'rgba(160,24,16,0.9)';
      panelBox(ctx, CX - 130, 202, 260, 44, 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 26px system-ui, sans-serif';
      ctx.fillText('STALL — NOSE DOWN', CX, 232);
    }
  }
}

function drawTape(ctx, x, y, value, step, unit, danger) {
  const h = 250;
  ctx.fillStyle = 'rgba(10,24,38,0.66)';
  panelBox(ctx, x, y, 62, h, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, 62, h, 10); ctx.clip();
  ctx.textAlign = 'center';
  const base = Math.round(value / step) * step;
  for (let d = -6; d <= 6; d += 1) {
    const v = base + d * step;
    if (v < 0) continue;
    const yy = y + h / 2 - (v - value) * (h / (step * 7));
    ctx.fillStyle = 'rgba(207,230,245,0.9)';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(String(Math.round(v)), x + 31, yy + 4);
    ctx.fillRect(x + 6, yy, 9, 2);
    ctx.fillRect(x + 47, yy, 9, 2);
  }
  ctx.restore();
  ctx.fillStyle = danger ? '#c0271b' : '#146b8a';
  panelBox(ctx, x - 4, y + h / 2 - 17, 70, 34, 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x + 31, y + h / 2 + 7);
  ctx.fillStyle = '#9fc3da';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText(unit, x + 31, y - 8);
}

function drawTitle(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 760, 0);
  grad.addColorStop(0, 'rgba(7,20,34,0.88)');
  grad.addColorStop(0.72, 'rgba(7,20,34,0.62)');
  grad.addColorStop(1, 'rgba(7,20,34,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 820, VIEW_H - 128);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffc440';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('PORT ARUNIKA AIR MAIL · ROUTE 7', 54, 92);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 74px system-ui, sans-serif';
  ctx.fillText('SUNDA SKY', 50, 168);
  ctx.fillStyle = '#ff8a5c';
  ctx.fillText('COURIER', 50, 242);
  ctx.fillStyle = '#dff2fd';
  ctx.font = '600 20px system-ui, sans-serif';
  const lines = [
    'Thread twelve glowing sky-rings over a volcanic',
    'archipelago — lagoon, harbour city, the smoking',
    'cone of Mount Laras — then bring the mail plane',
    'home and land her gently on runway 36.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 54, 292 + i * 29));
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffd76a';
  const controls = [
    'Arrows / WASD or mouse — bank and pitch (pull back to climb)',
    'Shift / Ctrl — throttle      Space — airbrake',
    'C — chase / cockpit view     P — pause     M — mute',
  ];
  controls.forEach((line, i) => ctx.fillText(line, 54, 440 + i * 28));
  const pulse = 0.75 + Math.sin(state.time * 3.4) * 0.25;
  ctx.fillStyle = `rgba(228,87,46,${pulse})`;
  panelBox(ctx, 54, 540, 330, 52, 13);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRESS ENTER TO FLY', 219, 574);
}

function drawEnd(ctx, state) {
  ctx.fillStyle = 'rgba(7,20,34,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H - 128);
  const w = 560;
  const x = CX - w / 2;
  const y = 120;
  ctx.fillStyle = 'rgba(10,28,44,0.94)';
  panelBox(ctx, x, y, w, 380, 20);
  ctx.strokeStyle = state.screen === 'landed' ? '#ffc440' : '#ff5a4e';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x, y, w, 380, 20); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = state.screen === 'landed' ? '#39ff88' : '#ff8a5c';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText(state.screen === 'landed' ? 'MAIL DELIVERED' : 'ROUGH ARRIVAL', CX, y + 72);
  ctx.fillStyle = '#dff2fd';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText(
    state.screen === 'landed'
      ? (state.touchdownVsi > -2.6 ? 'A greaser of a landing — the mail never felt it.' : 'Firm, but she is down and the mail is safe.')
      : 'The archipelago wins this round. Shake off the sand and go again.',
    CX, y + 108,
  );
  if (state.screen === 'landed') {
    const stars = starsFor(state);
    ctx.font = '900 44px system-ui, sans-serif';
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i < stars ? '#ffc440' : 'rgba(159,195,218,0.35)';
      ctx.fillText('★', CX - 96 + i * 48, y + 166);
    }
  }
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  const rows = [
    ['Sky rings', `${state.ringsHit} / ${RINGS.length}`],
    ['Dead-centre rings', String(state.centreHits)],
    ['Flight time', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Final score', state.score.toLocaleString('en-US')],
  ];
  ctx.font = '700 20px system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fc3da';
    ctx.fillText(label, x + 70, y + 222 + i * 36);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, x + w - 70, y + 222 + i * 36);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('PRESS R OR ENTER TO FLY AGAIN', CX, y + 356);
}

export function render(ctx, state) {
  const cam = makeCamera(state);
  drawSky(ctx, cam, state);
  drawTerrain(ctx, cam);
  drawCity(ctx, cam, state);
  drawPalms(ctx, cam, state);
  drawRunway(ctx, cam, state);
  drawRings(ctx, cam, state);
  drawClouds(ctx, cam, state);
  drawPlaneShadow(ctx, cam, state);
  drawPlane(ctx, state);
  drawPanel(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state);
  else if (state.screen === 'landed' || state.screen === 'crashed') drawEnd(ctx, state);
  else drawHud(ctx, state);
  if (state.paused && state.screen === 'fly') {
    ctx.fillStyle = 'rgba(7,20,34,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H - 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', CX, 320);
  }
  void nextRing;
}
