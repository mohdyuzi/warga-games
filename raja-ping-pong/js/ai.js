// Raja Ping Pong's opponents: seven bots with their own way of playing, not just faster versions of
// one. Each is a set of numbers (how steady, how quick across, how hard and how much spin, where it
// aims) and a stroke mix for each kind of ball it gets: a high ball, a short one, backspin,
// topspin, or anything else. The ladder runs from Amin (a beginner) to Sang Raja (the champion,
// who plays the right stroke for each ball, aims away from you and keeps changing the spin).
// Pure and seeded, so tests/ai.test.mjs can play bot against bot.
import { TABLE, spinOf, speedOf } from './physics.js';
import { isHigh } from './rules.js';

/**
 * err: × each stroke's spread (lower is steadier) · reach: m/s it can move across · react: s
 * before it moves · power: the range it hits within (0–1) · spin: × spin · width: how wide it
 * aims (0 the middle, 1 the sidelines) · smart: chance of aiming away from you, varying depth ·
 * vary: chance of a disguised ball (a chop with little spin, a softer loop) · mix: stroke weights
 * per kind of ball · serves: serve weights · max: points for beating it (only a win scores).
 */
export const BOTS = [
  {
    id: 'amin', name: 'Amin', style: 'Pemula', max: 100, venue: 'bilik', place: 'Bilik Rekreasi Kolej',
    blurb: 'Baru belajar. Bola perlahan dan tinggi, kerap tersasar.',
    tip: 'Pastikan bola masuk. Dia akan buat silap sendiri.',
    err: 2.4, reach: 1.45, react: 0.22, power: [0.05, 0.4], spin: 0.55, width: 0.3, smart: 0, vary: 0,
    mix: {
      high: { topspin: 5, blok: 3, smash: 1 }, short: { tolak: 5, blok: 2, topspin: 1 },
      back: { tolak: 4, topspin: 3, blok: 2 }, top: { blok: 5, tolak: 2, topspin: 1 }, any: { topspin: 3, tolak: 3, blok: 3 },
    },
    serves: { biasa: 6, potong: 1 },
    look: { shirt: '#43a047', shorts: '#263238', skin: '#c68e5a', hair: '#1b1b1b', band: null, build: [0.97, 0.95], stance: { lean: 0.05, spread: 0.04, near: 0 } },
  },
  {
    id: 'rosnah', name: 'Cikgu Rosnah', style: 'Penghadang', max: 200, venue: 'sekolah', place: 'Dewan Sekolah',
    blurb: 'Blok setiap bola dengan tenang. Jarang menyerang, jarang tersilap.',
    tip: 'Dia pulangkan kelajuan anda. Ubah arah ke sudut dan jangan tergesa-gesa.',
    err: 1.75, reach: 2.5, react: 0.14, power: [0.3, 0.6], spin: 0.8, width: 0.72, smart: 0.35, vary: 0,
    mix: {
      high: { blok: 6, topspin: 3 }, short: { tolak: 6, blok: 2 },
      back: { tolak: 7, blok: 1 }, top: { blok: 10 }, any: { blok: 8, tolak: 2 },
    },
    serves: { potong: 4, biasa: 3 },
    look: { shirt: '#1e88e5', shorts: '#1a237e', skin: '#d9a173', hair: null, band: null, tudung: '#5e35b1', tudungInner: '#f2b950', tudungWrap: '#c48b9f', build: [0.95, 1.06], stance: { lean: 0.12, spread: 0.07, near: 0.18 }, face: { glasses: true } },
  },
  {
    id: 'danial', name: 'Danial', style: 'Pemukul', max: 300, venue: 'taman', place: 'Gelanggang Taman',
    blurb: 'Pukulan rata yang laju. Bola tinggi pasti direjam.',
    tip: 'Beri bola rendah berputar bawah (Tolak, Potong). Bola tinggi akan dismash!',
    err: 0.85, reach: 2.4, react: 0.13, power: [0.65, 1], spin: 0.45, width: 0.6, smart: 0.2, vary: 0,
    mix: {
      high: { smash: 10 }, short: { topspin: 4, tolak: 3 },
      back: { topspin: 4, loop: 3, tolak: 3 }, top: { topspin: 7, blok: 2 }, any: { topspin: 8, smash: 1 },
    },
    serves: { laju: 5, biasa: 2 },
    look: { shirt: '#e53935', shorts: '#212121', skin: '#b97a4a', hair: '#2b1d14', band: '#ffffff', build: [1.08, 1.02], stance: { lean: 0.3, spread: 0.12, near: 0.08 } },
  },
  {
    id: 'kassim', name: 'Pak Cik Kassim', style: 'Pemotong', max: 400, venue: 'balai', place: 'Balai Raya Kampung',
    blurb: 'Berdiri jauh dan memotong dengan putaran bawah yang berat.',
    tip: 'Pukulan rata akan tersangkut di jaring. Loop bola potong dia, dan sabar. Awas potongan tanpa putaran!',
    err: 1.15, reach: 2.7, react: 0.12, power: [0.4, 0.8], spin: 1.15, width: 0.6, smart: 0.3, vary: 0.22,
    mix: {
      high: { potong: 4, smash: 3, topspin: 2 }, short: { tolak: 7, potong: 1 },
      back: { tolak: 5, potong: 5 }, top: { potong: 10 }, any: { potong: 7, tolak: 3 },
    },
    serves: { potong: 6, sisi: 2 },
    look: { shirt: '#fbc02d', shorts: '#3e2723', skin: '#c48a5c', hair: '#e0e0e0', band: null, songkok: true, build: [0.9, 1.18], stance: { lean: 0.4, spread: 0.2, near: -0.35 }, face: { moustache: true } },
  },
  {
    id: 'meiling', name: 'Mei Ling', style: 'Peloop', max: 550, venue: 'kelab', place: 'Kelab Ping Pong',
    blurb: 'Loop berputar atas yang berat dan menjunam.',
    tip: 'Blok atau potong loop dia. Tolak pendek supaya dia tidak dapat loop.',
    err: 0.95, reach: 2.8, react: 0.11, power: [0.55, 0.95], spin: 1.1, width: 0.62, smart: 0.4, vary: 0.1,
    mix: {
      high: { smash: 6, loop: 4 }, short: { tolak: 5, topspin: 3 },
      back: { loop: 9, tolak: 1 }, top: { loop: 5, topspin: 3, blok: 2 }, any: { loop: 6, topspin: 3 },
    },
    serves: { potong: 3, laju: 2, sisi: 2 },
    look: { shirt: '#8e24aa', shorts: '#212121', skin: '#e8b98f', hair: '#111111', band: null, ponytail: true, build: [0.95, 0.9], stance: { lean: 0.24, spread: 0.15, near: -0.2 } },
  },
  {
    id: 'arjun', name: 'Arjun', style: 'Serba Boleh', max: 750, venue: 'dewan', place: 'Dewan Sukan Universiti',
    blurb: 'Seimbang: menyerang dan bertahan sama baik.',
    tip: 'Ubah putaran dan arah. Cari bola tinggi untuk smash.',
    err: 0.85, reach: 3, react: 0.1, power: [0.45, 0.9], spin: 1, width: 0.7, smart: 0.55, vary: 0.15,
    mix: {
      high: { smash: 9, loop: 1 }, short: { tolak: 5, topspin: 3 },
      back: { loop: 6, tolak: 3, potong: 1 }, top: { topspin: 4, blok: 3, potong: 1, loop: 2 }, any: { topspin: 4, loop: 2, tolak: 2, blok: 2 },
    },
    serves: { potong: 3, laju: 2, sisi: 3, biasa: 1 },
    look: { shirt: '#00897b', shorts: '#263238', skin: '#8d5a3b', hair: '#1b1b1b', band: '#fdd835', build: [1.02, 1.0], stance: { lean: 0.2, spread: 0.1, near: 0 } },
  },
  {
    id: 'raja', name: 'Sang Raja', style: 'Juara', max: 1000, venue: 'arena', place: 'Arena Kejohanan',
    blurb: 'Juara bertahan. Meletak bola dengan bijak dan mengubah putaran setiap kali.',
    tip: 'Tiada kelemahan yang jelas. Hanya pukulan tepat masa ke sudut tajam yang menang.',
    err: 0.8, reach: 3.4, react: 0.08, power: [0.55, 1], spin: 1.12, width: 0.82, smart: 0.85, vary: 0.25,
    mix: {
      high: { smash: 10 }, short: { tolak: 5, topspin: 3, loop: 1 },
      back: { loop: 7, tolak: 3 }, top: { topspin: 4, blok: 3, loop: 3 }, any: { loop: 4, topspin: 3, tolak: 2, potong: 1 },
    },
    serves: { potong: 4, sisi: 3, laju: 3 },
    look: { shirt: '#212121', shorts: '#111111', skin: '#c08457', hair: '#1b1b1b', band: '#ffd54f', crown: true, build: [1.06, 1.08], stance: { lean: 0.18, spread: 0.1, near: -0.05 }, face: { beard: true, moustache: true } },
  },
];
export const botById = (id) => BOTS.find((b) => b.id === id) ?? BOTS[0];
/** Where a bot is on the ladder (0 = Amin). */
export const botIndex = (id) => Math.max(0, BOTS.findIndex((b) => b.id === id));

function pick(weights, rng) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  let r = rng() * entries.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of entries) if ((r -= w) <= 0) return k;
  return entries[entries.length - 1][0];
}

/** What kind of ball this is for the receiver: high, short (taken over the table), backspin, topspin or any. */
export function ballKind(ball) {
  if (isHigh(ball)) return 'high';
  if (Math.abs(ball.p.z) < TABLE.L - 0.12) return 'short';
  const { top } = spinOf(ball);
  if (top < -120) return 'back';
  if (top > 160) return 'top';
  return 'any';
}

/**
 * The bot's stroke for a ball at contact. ctx: { ball, playerX (where your bat is across) }.
 * Returns { stroke, power, target: { x, depth }, spinMul, kind }.
 */
export function botShot(bot, ctx, rng = Math.random) {
  const kind = ballKind(ctx.ball);
  const stroke = pick(bot.mix[kind], rng);
  const power = bot.power[0] + (bot.power[1] - bot.power[0]) * rng();
  // Across: wide by its width, away from where you stand when it plays smart.
  let sign = rng() < 0.5 ? -1 : 1;
  if (rng() < bot.smart) sign = (ctx.playerX ?? 0) > 0 ? -1 : 1;
  const x = sign * bot.width * (0.55 + 0.45 * rng()) * (TABLE.W - 0.1);
  // Along: the stroke's usual length; a smart bot pushes short (no room to loop) or goes deep.
  let depth;
  if (stroke === 'tolak') depth = rng() < bot.smart ? 0.42 + rng() * 0.2 : 0.6 + rng() * 0.5;
  else depth = 0.82 + rng() * 0.26;
  let spinMul = bot.spin;
  if (rng() < bot.vary) spinMul *= stroke === 'potong' || stroke === 'tolak' ? 0.15 : 0.6; // the float: looks the same, no spin
  return { stroke, power, target: { x, depth }, spinMul, kind };
}

/** The bot's serve. Returns { serve, x, spinSide, depth }. */
export function botServe(bot, rng = Math.random) {
  const serve = pick(bot.serves, rng);
  const sign = rng() < 0.5 ? -1 : 1;
  return { serve, x: sign * bot.width * (0.4 + 0.5 * rng()) * 0.55, spinSide: rng() < 0.5 ? -1 : 1 };
}

/** How fast the incoming ball is, for a bot's late reaction to pace (slower bots struggle more with fast balls). */
export const paceOf = (ball) => speedOf(ball.v);
