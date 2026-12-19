// The archipelago and the flight model.
//
// Terrain is an analytic height field: each island is a smooth cone with
// hash-noise roughening, the sea sits at y=0, and the runway plateau is
// flattened into the home island. The renderer samples the same function
// the collision check uses, so what you see is what you hit.

import {
  RINGS, RUNWAY, ISLANDS, CITY, SCORE,
  MIN_SPEED_KT, MAX_SPEED_KT, KT_TO_MS, CEILING_M, START_ALT_M,
} from './config.js';
import { makeRng, hash2, clamp, angleDelta } from './random.js';

export function terrainHeight(x, z) {
  let h = -14; // sea floor, so the shore falls away cleanly
  for (const isle of ISLANDS) {
    const dx = x - isle.x;
    const dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isle.r;
    if (d >= 1.25) continue;
    // Smooth island profile: flat-ish top, steep shore.
    const t = clamp(1 - d, 0, 1);
    let lift = isle.h * Math.pow(t, isle.volcano ? 1.15 : 1.7);
    if (isle.volcano && d < 0.16) lift -= (0.16 - d) * 900; // crater dip
    const rough = (hash2(Math.floor(x / 180), Math.floor(z / 180)) - 0.5)
      * 46 * clamp(lift / 220, 0, 1);
    h = Math.max(h, lift + rough - 6);
  }
  // Flatten the airfield plateau around the runway.
  const rx = Math.abs(x - RUNWAY.x);
  const rz = Math.abs(z - RUNWAY.z);
  if (rx < 420 && rz < 1150) {
    const edge = clamp(Math.min((420 - rx) / 260, (1150 - rz) / 380), 0, 1);
    h = h * (1 - edge) + RUNWAY.elevM * edge;
  }
  return h;
}

export function isOverRunway(x, z) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 + 30
    && Math.abs(z - RUNWAY.z) < RUNWAY.length / 2;
}

export function buildScenery(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const city = [];
  for (let i = 0; i < CITY.blocks; i += 1) {
    const x = CITY.x + (rng() - 0.5) * CITY.spreadX;
    const z = CITY.z + (rng() - 0.5) * CITY.spreadZ;
    const ground = terrainHeight(x, z);
    if (ground < 4) continue;
    city.push({
      x, z, ground,
      w: 34 + rng() * 46, d: 34 + rng() * 46,
      h: 26 + rng() * rng() * 150,
      hue: rng(),
      lit: 0.35 + rng() * 0.6,
    });
  }
  const clouds = [];
  for (let i = 0; i < 46; i += 1) {
    clouds.push({
      x: (rng() - 0.5) * 15000,
      z: (rng() - 0.5) * 15000,
      y: 1050 + rng() * 850,
      s: 260 + rng() * 520,
      drift: 2 + rng() * 4,
    });
  }
  const palms = [];
  for (let i = 0; i < 260; i += 1) {
    const isle = ISLANDS[Math.floor(rng() * ISLANDS.length)];
    const a = rng() * Math.PI * 2;
    const d = isle.r * (0.55 + rng() * 0.4);
    const x = isle.x + Math.cos(a) * d;
    const z = isle.z + Math.sin(a) * d;
    const ground = terrainHeight(x, z);
    if (ground > 3 && ground < 130) palms.push({ x, z, ground, s: 0.8 + rng() * 0.7 });
  }
  return { city, clouds, palms };
}

export function newFlight(seed) {
  return {
    screen: 'title', // title | fly | landed | crashed
    seed,
    time: 0,
    elapsed: 0,
    // Plane state: position metres, heading radians (0 = north), speeds.
    x: 0, z: -2600, y: START_ALT_M,
    heading: 0,
    pitch: 0,       // radians, positive nose up
    roll: 0,        // radians, positive bank right
    speedKt: 118,
    throttle: 0.62,
    vsi: 0,         // vertical speed m/s
    ringIndex: 0,
    ringsHit: 0,
    centreHits: 0,
    score: 0,
    message: '',
    messageUntil: 0,
    stallWarnedAt: -9,
    touchdownVsi: 0,
    camera: 'chase', // chase | cockpit
    paused: false,
    scenery: buildScenery(seed),
    trail: [],
  };
}

export function startFlight(state) {
  const fresh = newFlight(state.seed);
  fresh.screen = 'fly';
  fresh.camera = state.camera;
  fresh.message = 'Fly the glowing rings, then land at Port Arunika';
  fresh.messageUntil = 5;
  return fresh;
}

export function nextRing(state) {
  return state.ringIndex < RINGS.length ? RINGS[state.ringIndex] : null;
}

export function ringBearing(state) {
  const ring = nextRing(state);
  const target = ring || { x: RUNWAY.x, z: RUNWAY.z - 400 };
  const dx = target.x - state.x;
  const dz = target.z - state.z;
  return {
    bearing: Math.atan2(dx, dz),
    distance: Math.sqrt(dx * dx + dz * dz),
    isRunway: !ring,
  };
}

// Advance the flight by dt seconds under the pilot's inputs.
// input: { pitchIn, rollIn, throttleIn, brake } each roughly -1..1.
export function stepFlight(state, input, dt) {
  if (state.screen !== 'fly' || state.paused) return state;
  state.time += dt;
  state.elapsed += dt;

  // Controls: roll banks the wing, bank turns the nose; pitch trades
  // speed for height. Mouse and keys both feed the same two axes.
  const targetRoll = clamp(input.rollIn, -1, 1) * 0.92;
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * 3.2);
  const turnRate = Math.sin(state.roll) * 0.42 * (118 / Math.max(60, state.speedKt));
  state.heading += turnRate * dt;

  const targetPitch = clamp(input.pitchIn, -1, 1) * 0.34;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 2.6);

  state.throttle = clamp(state.throttle + input.throttleIn * dt * 0.45, 0, 1);
  const thrust = state.throttle * 26;
  const drag = 4.5 + Math.pow(state.speedKt / 62, 2) * 3.1;
  const gravityAlongPath = Math.sin(state.pitch) * 34;
  const brakeDrag = input.brake ? 15 : 0;
  state.speedKt += (thrust - drag - gravityAlongPath - brakeDrag) * dt;
  state.speedKt = clamp(state.speedKt, 24, MAX_SPEED_KT + 26);

  const stalled = state.speedKt < MIN_SPEED_KT;
  const speedMs = state.speedKt * KT_TO_MS;
  const climb = stalled
    ? -9 - (MIN_SPEED_KT - state.speedKt) * 0.35
    : Math.sin(state.pitch) * speedMs * 0.82 + (state.speedKt - 96) * 0.012;
  state.vsi = climb;
  state.y = clamp(state.y + climb * dt, 0, CEILING_M);
  state.x += Math.sin(state.heading) * speedMs * dt;
  state.z += Math.cos(state.heading) * speedMs * dt;
  // Keep the courier inside the charted archipelago.
  state.x = clamp(state.x, -8200, 8200);
  state.z = clamp(state.z, -8200, 8200);

  // Wingtip trail for the chase view.
  state.trail.push({ x: state.x, y: state.y, z: state.z });
  if (state.trail.length > 42) state.trail.shift();

  // Ring capture: pass within the hoop of the active ring.
  const ring = nextRing(state);
  if (ring) {
    const dx = state.x - ring.x;
    const dy = state.y - ring.y;
    const dz = state.z - ring.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < ring.r) {
      const centre = dist < ring.r * 0.38;
      state.ringsHit += 1;
      if (centre) state.centreHits += 1;
      state.score += SCORE.ring + (centre ? SCORE.ringCentreBonus : 0);
      state.ringIndex += 1;
      state.message = state.ringIndex >= RINGS.length
        ? 'Route complete — bring her home to Port Arunika'
        : centre
          ? `Dead centre! Ring ${state.ringsHit} of ${RINGS.length}`
          : `Ring ${state.ringsHit} of ${RINGS.length}`;
      state.messageUntil = state.time + 3.2;
      state.justHitRing = centre ? 'centre' : 'ring';
    }
  }

  // Ground contact: a gentle arrival on the strip is a landing, anything
  // else is a crash. Alignment and descent rate decide which.
  const ground = terrainHeight(state.x, state.z);
  if (state.y <= ground + 2.2) {
    const aligned = Math.abs(angleDelta(state.heading, 0)) < 0.5
      || Math.abs(angleDelta(state.heading, Math.PI)) < 0.5;
    if (isOverRunway(state.x, state.z) && aligned
      && state.vsi > -8 && state.speedKt < 148 && Math.abs(state.roll) < 0.5) {
      state.screen = 'landed';
      state.y = ground + 2.2;
      state.touchdownVsi = state.vsi;
      const smooth = state.vsi > -2.6;
      state.score += SCORE.landing + (smooth ? SCORE.smoothLanding : 0);
      const timeBonus = Math.max(0, SCORE.parSeconds - state.elapsed)
        * SCORE.timeBonusPerSecond;
      state.score += Math.round(timeBonus);
      state.justLanded = smooth ? 'smooth' : 'firm';
    } else {
      state.screen = 'crashed';
      state.y = Math.max(ground, 0) + 1;
      state.justCrashed = true;
    }
  }
  return state;
}

export function headingDeg(state) {
  const deg = (state.heading * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

export function starsFor(state) {
  if (state.screen !== 'landed') return 0;
  let stars = 1;
  if (state.ringsHit >= 8) stars += 1;
  if (state.ringsHit >= RINGS.length && state.touchdownVsi > -3.4) stars += 1;
  if (state.centreHits >= 5) stars += 1;
  if (state.elapsed < SCORE.parSeconds) stars += 1;
  return Math.min(5, stars);
}
