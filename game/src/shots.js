// Screenshot staging: ?shot=play|title|volcano|landing&seed=1 puts the
// plane at a hand-picked moment of the route and renders one frozen,
// fully-dressed frame — real renders of the game's own code, exactly as
// a player would see them, with the HUD and instruments live.

import { RINGS } from './config.js';

export function stageShot(state, shot) {
  state.time = 14.25;
  state.paused = false;
  if (shot === 'title') {
    state.screen = 'title';
    state.x = -420;
    state.z = -1500;
    state.y = 560;
    state.heading = 0.32;
    state.roll = -0.18;
    state.pitch = 0.03;
    state.speedKt = 122;
    state.throttle = 0.66;
    state.ringIndex = 0;
    return state;
  }
  if (shot === 'volcano') {
    // Banking around Mount Laras toward ring 5, city and lagoon behind.
    state.screen = 'fly';
    state.x = -2180;
    state.z = 2580;
    state.y = 1120;
    state.heading = -2.18;
    state.roll = -0.42;
    state.pitch = 0.05;
    state.speedKt = 134;
    state.throttle = 0.74;
    state.vsi = 3.4;
    state.ringIndex = 4;
    state.ringsHit = 4;
    state.centreHits = 2;
    state.score = 5400;
    state.elapsed = 96;
    state.message = 'Ring 4 of 12 — Mount Laras ahead';
    state.messageUntil = state.time + 9;
    return state;
  }
  if (shot === 'landing') {
    // Short final for runway 36, all rings flown, threshold lights ahead.
    state.screen = 'fly';
    state.x = 235;
    state.z = -1980;
    state.y = 178;
    state.heading = -0.07;
    state.roll = -0.08;
    state.pitch = -0.045;
    state.speedKt = 84;
    state.throttle = 0.34;
    state.vsi = -3.1;
    state.ringIndex = RINGS.length;
    state.ringsHit = RINGS.length;
    state.centreHits = 6;
    state.score = 17100;
    state.elapsed = 258;
    state.message = 'Route complete — bring her home to Port Arunika';
    state.messageUntil = state.time + 9;
    return state;
  }
  // Default cover shot: chasing ring 2 over the lagoon, home island,
  // harbour city and the volcano all in frame.
  state.screen = 'fly';
  state.x = -405;
  state.z = 1680;
  state.y = 695;
  state.heading = -0.27;
  state.roll = -0.3;
  state.pitch = 0.04;
  state.speedKt = 126;
  state.throttle = 0.68;
  state.vsi = 2.2;
  state.ringIndex = 1;
  state.ringsHit = 1;
  state.centreHits = 1;
  state.score = 1500;
  state.elapsed = 41;
  state.message = 'Dead centre! Ring 1 of 12';
  state.messageUntil = state.time + 9;
  return state;
}
