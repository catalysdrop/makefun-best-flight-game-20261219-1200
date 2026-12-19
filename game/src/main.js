// Sunda Sky Courier — boot, game loop and screen flow.
//
// Fly the twelve sky-rings of the Port Arunika mail route over a volcanic
// archipelago, then land on runway 36. Keyboard and mouse, synthesised
// sound, no network requests, no libraries: plain canvas and ES modules.

import { newFlight, startFlight, stepFlight, headingDeg } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';
import {
  ensureAudio, setEngine, ringChime, stallBeep, touchdown, crashSound, toggleMute,
} from './audio.js';
import { MIN_SPEED_KT, RINGS, RUNWAY } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');

let state = newFlight(seed);
if (shot) stageShot(state, shot);
const input = createInput(canvas);

let lastTs = performance.now();
let accumulator = 0;
const STEP = 1 / 60;

function handleEvents() {
  for (const key of input.drainEvents()) {
    if (key === 'm') toggleMute();
    if (key === 'c' && state.screen === 'fly') {
      state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    }
    if ((key === 'p' || key === 'escape') && state.screen === 'fly') {
      state.paused = !state.paused;
    }
    if (state.screen === 'title' && (key === 'enter' || key === 'click' || key === ' ')) {
      ensureAudio();
      state = startFlight(state);
    } else if ((state.screen === 'landed' || state.screen === 'crashed')
      && (key === 'r' || key === 'enter' || key === 'click')) {
      ensureAudio();
      state = startFlight(state);
    } else if (key === 'r' && state.screen === 'fly') {
      state = startFlight(state);
    }
  }
}

function frame(ts) {
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  handleEvents();
  if (!shot) {
    accumulator += dt;
    while (accumulator >= STEP) {
      if (state.screen === 'fly') {
        stepFlight(state, input.axes(), STEP);
        if (state.justHitRing) {
          ringChime(state.justHitRing === 'centre');
          state.justHitRing = null;
        }
        if (state.justLanded) {
          touchdown(state.justLanded === 'smooth');
          state.justLanded = null;
        }
        if (state.justCrashed) {
          crashSound();
          state.justCrashed = null;
        }
        if (state.speedKt < MIN_SPEED_KT && state.time - state.stallWarnedAt > 0.9) {
          state.stallWarnedAt = state.time;
          stallBeep();
        }
      } else {
        state.time += STEP;
      }
      accumulator -= STEP;
    }
    setEngine(state.throttle, state.speedKt, state.screen === 'fly' && !state.paused);
  }
  render(ctx, state);
  if (shot) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small hooks for automated play-testing (headless screenshots and checks).
window.__sunda = {
  state: () => ({
    screen: state.screen,
    x: Math.round(state.x),
    z: Math.round(state.z),
    altM: Math.round(state.y),
    headingDeg: Math.round(headingDeg(state)),
    speedKt: Math.round(state.speedKt),
    throttle: Number(state.throttle.toFixed(2)),
    ringsHit: state.ringsHit,
    ringIndex: state.ringIndex,
    score: state.score,
    camera: state.camera,
    paused: state.paused,
  }),
  start: () => { state = startFlight(state); return window.__sunda.state(); },
  // Fly the whole route with a simple autopilot through the real flight
  // model: steer at each ring, then line up and land. Proves the game is
  // completable end to end.
  autoFly: () => {
    state = startFlight(state);
    let guard = 0;
    let finalLatched = false;
    while (state.screen === 'fly' && guard < 60 * 1200) {
      guard += 1;
      const ring = state.ringIndex < RINGS.length ? RINGS[state.ringIndex] : null;
      // After the last ring: fly to the approach gate south of the field,
      // then turn onto final. If she overshoots, go around to the gate.
      const hdg = Math.atan2(Math.sin(state.heading), Math.cos(state.heading));
      const gateDist = Math.hypot(state.x - RUNWAY.x, state.z - (RUNWAY.z - 2800));
      const atGate = !ring && state.z < RUNWAY.z - 1500 && gateDist < 1500
        && Math.abs(hdg) < 0.9;
      if (atGate) finalLatched = true;
      if (!ring && state.z > RUNWAY.z + 650) finalLatched = false;
      const onFinal = finalLatched;
      // On final, fly a glidepath: aim ahead of the nose at the altitude
      // the approach profile wants here, so she settles onto the strip
      // instead of chasing a fixed point she then overshoots.
      const glideAlt = RUNWAY.elevM - 24
        + Math.max(0, Math.min(2600, RUNWAY.z - 600 - state.z)) * 0.09;
      const aim = ring || (onFinal
        ? { x: RUNWAY.x, z: state.z + 650, y: glideAlt }
        : { x: RUNWAY.x, z: RUNWAY.z - 2800, y: 400 });
      const dx = aim.x - state.x;
      const dz = aim.z - state.z;
      const desired = Math.atan2(dx, dz);
      let turn = desired - state.heading;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      const rollIn = Math.max(-1, Math.min(1, turn * (onFinal ? 2.6 : 1.6)));
      const dist = Math.sqrt(dx * dx + dz * dz);
      const desiredPitch = Math.max(-0.3, Math.min(0.3,
        Math.atan2(aim.y - state.y, Math.max(120, dist)) * 1.15));
      const pitchIn = Math.max(-1, Math.min(1, desiredPitch / 0.34));
      const targetSpeed = onFinal ? 76 : 132;
      const throttleIn = state.speedKt < targetSpeed ? 1 : state.speedKt > targetSpeed + 10 ? -1 : 0;
      stepFlight(state, { rollIn, pitchIn, throttleIn, brake: onFinal && state.speedKt > 88 }, STEP);
    }
    return { ...window.__sunda.state(), steps: guard };
  },
};
