// Raja Ping Pong's sounds, synthesised (no files): the dry "tok" of the ball on the table, the
// hollow "pok" off the bat (a crack for a smash, a soft brush for a push or chop), the net, the
// floor, the crowd's cheer and groan, and short cues for points, games and the match.
let ctx = null;
let muted = false;
let noise = null;
let master = null;
const lastAt = {};

export const setMuted = (m) => { muted = m; };

/** Creates or wakes the audio context; call from a tap (browsers require one). */
export function unlockSound() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function noiseBuffer() {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noise;
}

// Exponential ramps can't reach or start from 0: every level is kept just above it.
const level = (g) => Math.max(0.0002, g);

function tone(type, from, to, gain, length, delay = 0) {
  gain = level(gain);
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, now);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, now + length * 0.9);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gain, now + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, now + length);
  osc.connect(g).connect(master);
  osc.start(now);
  osc.stop(now + length + 0.02);
}

/** Filtered noise: the body of a knock, a brush or the crowd. */
function burst(freq, q, gain, length, { type = 'bandpass', attack = 0.002, delay = 0, pan = 0 } = {}) {
  gain = level(gain);
  const now = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer();
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gain, now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + length);
  let out = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    out = p;
  }
  src.connect(f).connect(g);
  out.connect(master);
  src.start(now, Math.random() * 0.5);
  src.stop(now + length + 0.05);
}

function throttle(name, ms) {
  const now = performance.now();
  if (now - (lastAt[name] ?? 0) < ms) return true;
  lastAt[name] = now;
  return false;
}

/**
 * table (n: 0–1 how hard, pan −1…1) · bat (n: power; stroke) · net · floor · toss · point · lose ·
 * cheer (n: how big) · groan · game · win · defeat · tick
 */
export function play(name, n = 1, { stroke = null, pan = 0 } = {}) {
  if (muted || !ctx || ctx.state !== 'running') return;
  if (name === 'table' && !throttle('table', 30)) {
    // Celluloid on wood: a short, bright knock with a little ring.
    const k = Math.min(1, n);
    burst(3200, 2.2, 0.35 + k * 0.4, 0.035, { pan });
    tone('sine', 1750 + k * 300, 1500, 0.12 + k * 0.12, 0.05);
  }
  if (name === 'bat' && !throttle('bat', 40)) {
    const k = Math.min(1, n);
    if (stroke === 'smash') {
      burst(2300, 1.2, 0.9, 0.05, { pan });
      tone('triangle', 900, 520, 0.4, 0.07);
      burst(600, 0.8, 0.25, 0.1, { pan });
    } else if (stroke === 'tolak' || stroke === 'potong') {
      // A soft, brushed contact.
      burst(1800, 0.9, 0.22 + k * 0.15, 0.07, { pan, attack: 0.008 });
      tone('sine', 1000, 820, 0.14, 0.05);
    } else {
      // The hollow "pok" off the rubber.
      burst(1500, 1.6, 0.35 + k * 0.35, 0.045, { pan });
      tone('sine', 1150 + k * 250, 900, 0.2 + k * 0.15, 0.06);
      if (stroke === 'loop') burst(4200, 1, 0.12, 0.08, { pan, attack: 0.01 });
    }
  }
  if (name === 'net' && !throttle('net', 80)) {
    burst(420, 0.8, 0.35, 0.12);
    tone('sine', 220, 160, 0.15, 0.1);
  }
  if (name === 'floor' && n > 0.05 && !throttle('floor', 70)) {
    burst(2400, 1.8, 0.12 * Math.min(1, n), 0.04);
    tone('sine', 1300, 1100, 0.05 * Math.min(1, n), 0.04);
  }
  if (name === 'toss') burst(900, 0.6, 0.05, 0.18, { attack: 0.05 });
  if (name === 'tick') tone('sine', 880, 880, 0.06, 0.06);
  if (name === 'point') [783.99, 1046.5].forEach((f, i) => tone('triangle', f, f, 0.2, 0.18, i * 0.08));
  if (name === 'lose') tone('triangle', 330, 247, 0.16, 0.22);
  if (name === 'cheer') {
    // A hall's applause: many soft claps on top of a rising hum of voices.
    const k = Math.min(1.5, n);
    burst(900, 0.5, 0.06 * k, 1.4, { type: 'bandpass', attack: 0.25 });
    for (let i = 0; i < 18 * k; i++) burst(1500 + Math.random() * 1500, 1.5, 0.05 + Math.random() * 0.06, 0.05, { delay: Math.random() * 1.1, pan: Math.random() * 1.6 - 0.8 });
  }
  if (name === 'groan') burst(380, 0.7, 0.07, 0.7, { type: 'lowpass', attack: 0.15 });
  if (name === 'game') [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => tone('triangle', f, f, 0.22, 0.28, i * 0.1));
  if (name === 'win') [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone('triangle', f, f, 0.26, 0.4, i * 0.12));
  if (name === 'defeat') [392, 349.23, 293.66, 261.63].forEach((f, i) => tone('triangle', f, f, 0.15, 0.3, i * 0.16));
}
