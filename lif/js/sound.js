// Lif Fakulti's sounds, synthesised like the other games' (no files to download): a lift's
// two-tone ding at each floor, a soft whoosh for the doors, a blip as someone steps in, a
// rising chime as they get out (higher for each delivery in quick succession), a grumble when
// someone gives up for the stairs, a buzzer when the lift is full, and the class bell at 08:00.
let ctx = null;
let muted = false;
let noise = null;
let streak = 0;
let lastDeliver = 0;

export const setMuted = (m) => { muted = m; };

/** Creates or wakes the audio context; call from a tap or key press (browsers require one). */
export function unlockSound() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx?.state === 'suspended') ctx.resume();
}

function tone(wave, notes, gain, length, delay = 0) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = wave;
  for (const [t, f, how] of notes) {
    if (how === 'ramp') osc.frequency.exponentialRampToValueAtTime(f, now + t);
    else osc.frequency.setValueAtTime(f, now + t);
  }
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gain, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, now + length);
  osc.connect(g).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + length + 0.02);
}

function hiss(gain, length, freq, delay = 0) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const now = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + length * 0.4);
  g.gain.linearRampToValueAtTime(0.0001, now + length);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(now, Math.random() * 0.5);
  src.stop(now + length + 0.02);
}

/** A bell: a sine with a quieter, inharmonic overtone, ringing out. */
function bell(freq, gain, length, delay = 0) {
  tone('sine', [[0, freq]], gain, length, delay);
  tone('sine', [[0, freq * 2.76]], gain * 0.25, length * 0.5, delay);
}

/** tap · ding · doors · board · deliver · angry · full · item · power · powerEnd · go · rest · bell · over · cheer */
export function play(name) {
  if (muted || !ctx || ctx.state !== 'running') return;
  if (name === 'tap') tone('square', [[0, 1200]], 0.025, 0.04);
  if (name === 'cancel') tone('square', [[0, 700], [0.05, 500, 'ramp']], 0.025, 0.06);
  if (name === 'ding') {
    bell(1319, 0.08, 0.6);
    bell(1047, 0.08, 0.8, 0.16);
  }
  if (name === 'doors') hiss(0.05, 0.3, 900);
  if (name === 'board') tone('sine', [[0, 520], [0.05, 640, 'ramp']], 0.04, 0.07);
  if (name === 'deliver') {
    const now = ctx.currentTime;
    streak = now - lastDeliver < 0.6 ? Math.min(streak + 1, 10) : 0;
    lastDeliver = now;
    const f = 880 * 2 ** (streak / 12);
    tone('triangle', [[0, f]], 0.06, 0.12);
    tone('triangle', [[0, f * 1.5]], 0.05, 0.18, 0.06);
  }
  if (name === 'angry') {
    tone('sawtooth', [[0, 180], [0.3, 110, 'ramp']], 0.05, 0.35);
    tone('sawtooth', [[0, 150], [0.3, 95, 'ramp']], 0.04, 0.35, 0.05);
  }
  if (name === 'full') {
    tone('square', [[0, 220]], 0.04, 0.12);
    tone('square', [[0, 220]], 0.04, 0.12, 0.16);
  }
  if (name === 'item') [1568, 2093].forEach((f, i) => tone('sine', [[0, f]], 0.04, 0.12, i * 0.07));
  if (name === 'power') [659, 880, 1109, 1319, 1760].forEach((f, i) => tone('triangle', [[0, f]], 0.06, 0.16, i * 0.05));
  if (name === 'powerEnd') {
    tone('triangle', [[0, 880]], 0.05, 0.12);
    tone('triangle', [[0, 587]], 0.05, 0.2, 0.1);
  }
  if (name === 'go') [784, 1047].forEach((f, i) => bell(f, 0.07, 0.4, i * 0.1));
  if (name === 'rest') {
    tone('triangle', [[0, 520]], 0.08, 0.1);
    tone('triangle', [[0, 390]], 0.08, 0.14, 0.09);
  }
  if (name === 'bell') {
    // The class bell at 08:00: a quick ring.
    for (let i = 0; i < 10; i++) tone('square', [[0, i % 2 ? 1500 : 1700]], 0.025, 0.06, i * 0.06);
  }
  // Main Bebas: a milestone, or a new best: a short fanfare.
  if (name === 'cheer') [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', [[0, f]], 0.06, i === 3 ? 0.32 : 0.12, i * 0.09));
  if (name === 'over') [523, 440, 349, 262].forEach((f, i) => tone('triangle', [[0, f]], 0.07, i === 3 ? 0.5 : 0.18, i * 0.16));
}
