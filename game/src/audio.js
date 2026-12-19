// Synthesised sound: a propeller engine hum that follows the throttle,
// wind rush with airspeed, a chime for each ring, and a soft thump and
// fanfare for the landing. No audio files, everything is WebAudio.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let windGain = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  // Engine: two detuned saws through a lowpass, pitch tracks throttle.
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 62;
  const engineOsc2 = ctx.createOscillator();
  engineOsc2.type = 'square';
  engineOsc2.frequency.value = 31;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter);
  engineOsc2.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(master);
  engineOsc.start();
  engineOsc2.start();

  // Wind: filtered noise, level tracks airspeed.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 900;
  band.Q.value = 0.6;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  noise.connect(band);
  band.connect(windGain);
  windGain.connect(master);
  noise.start();
}

export function setEngine(throttle, speedKt, flying) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = flying ? 48 + throttle * 74 : 0;
  engineOsc.frequency.setTargetAtTime(Math.max(30, rpm), t, 0.12);
  engineGain.gain.setTargetAtTime(flying ? 0.05 + throttle * 0.075 : 0, t, 0.15);
  windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speedKt / 2400) : 0, t, 0.2);
}

function tone(freq, when, dur, type, gain) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(gain, when + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(when);
  osc.stop(when + dur + 0.05);
}

export function ringChime(centre) {
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(880, t, 0.35, 'sine', 0.16);
  tone(1318, t + 0.07, 0.4, 'sine', 0.14);
  if (centre) tone(1760, t + 0.14, 0.5, 'sine', 0.15);
}

export function stallBeep() {
  if (!ctx) return;
  tone(1175, ctx.currentTime, 0.12, 'square', 0.05);
}

export function touchdown(smooth) {
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(96, t, 0.3, 'sine', 0.22);
  tone(64, t + 0.02, 0.4, 'sine', 0.18);
  if (smooth) {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, t + 0.15 + i * 0.11, 0.45, 'triangle', 0.13));
  }
}

export function crashSound() {
  if (!ctx) return;
  const t = ctx.currentTime;
  tone(58, t, 0.7, 'sawtooth', 0.2);
  tone(41, t + 0.05, 0.9, 'square', 0.16);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}
