// Uji Minda's sounds, synthesised (no files): a soft tap as you answer, a chime as a picture to
// memorise appears, a blip for each Simon flash, a low tick in the last minute, and a short
// fanfare at the end. No right or wrong sounds during the test: those wait for the result.
let ctx = null;
let muted = false;

export const setMuted = (m) => { muted = m; };

/** Creates or wakes the audio context; call from a tap (browsers require one). */
export function unlockSound() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx?.state === 'suspended') ctx.resume();
}

function tone(type, freq, gain, length, delay = 0) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + length);
  osc.connect(g).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + length + 0.02);
}

/** tap · show · flash (`n` = 1–4) · tick · done */
export function play(name, n = 1) {
  if (muted || !ctx || ctx.state !== 'running') return;
  if (name === 'tap') tone('triangle', 880, 0.06, 0.06);
  if (name === 'show') [660, 990].forEach((f, i) => tone('sine', f, 0.05, 0.18, i * 0.07));
  if (name === 'flash') tone('sine', [523, 659, 784, 988][n - 1] ?? 660, 0.08, 0.3);
  if (name === 'tick') tone('square', 1200, 0.02, 0.04);
  if (name === 'done') [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0.07, i === 3 ? 0.4 : 0.14, i * 0.1));
}
