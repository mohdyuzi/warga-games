// Raja Ping Pong rules: the strokes and serves and what each does to the ball, how a swipe picks
// one, how incoming spin and timing spoil a shot, the umpire (which bounce ends a rally), the
// score (games to 11, win by 2; serve changes every 2 points, every point from 10–10), the bats
// and the points a match earns. Pure and seeded where random, so it is unit-tested
// (tests/rules.test.mjs) and shared by the live game and the bots (js/ai.js).
import { TABLE, planShot, planServe, perturb, spinOf, speedOf } from './physics.js';

export const PLAYER = 0;
export const BOT = 1;
/** Which half each plays from: the player's is +z (near the camera). */
export const SIDE = [1, -1];
export const other = (who) => 1 - who;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** A normal deviate from a uniform rng (Box–Muller). */
export function gauss(rng = Math.random) {
  const u = Math.max(1e-9, rng()), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ---------- strokes ----------

/**
 * Each stroke: speed (m/s, at power 0 and 1), spin (`top`, rad/s: > 0 topspin, < 0 backspin),
 * where it lands (`depth`, metres past the net), how much it strays (`err`, radians of launch
 * angle at an ordinary contact), and how well it deals with the incoming spin (`handle`, 0–1,
 * against topspin and against backspin): the rest of that spin tips the ball up (topspin) or
 * down (backspin) off the bat. So a push against a loop pops up, a drive against a chop dips into
 * the net, and a loop lifts a chop.
 */
export const STROKES = {
  blok: { name: 'Blok', label: 'BLOK', speed: [7, 9], top: [40, 110], depth: [0.85, 1.08], err: 0.034, arc: 0.04, handle: { top: 0.72, back: 0.12 } },
  tolak: { name: 'Tolak', label: 'TOLAK', speed: [5, 6.4], top: [-260, -170], depth: [0.45, 1.1], err: 0.017, arc: 0.05, handle: { top: 0.05, back: 0.86 } },
  potong: { name: 'Potong', label: 'POTONG!', speed: [6.8, 8.6], top: [-460, -330], depth: [0.85, 1.05], err: 0.023, arc: 0.06, handle: { top: 0.9, back: 0.6 } },
  topspin: { name: 'Topspin', label: 'TOPSPIN', speed: [9.5, 12.5], top: [200, 300], depth: [0.85, 1.08], err: 0.024, arc: 0.06, handle: { top: 0.72, back: 0.34 } },
  loop: { name: 'Loop', label: 'LOOP!', speed: [10, 13.5], top: [480, 660], depth: [0.9, 1.1], err: 0.03, arc: 0.08, handle: { top: 0.7, back: 0.82 } },
  smash: { name: 'Smash', label: 'SMASH!', speed: [14, 18], top: [40, 90], depth: [0.75, 1.0], err: 0.02, arc: 0.035, handle: { top: 0.5, back: 0.3 } },
};

/** Serves: spin, where the second bounce lands (depth past the net) and where the first one does (from the server's end). */
export const SERVES = {
  biasa: { name: 'Servis Biasa', label: 'SERVIS', top: 140, side: 0, depth: [0.85, 1.1], first: 0.45, err: 0.008 },
  potong: { name: 'Servis Potong', label: 'SERVIS POTONG', top: -340, side: 0, depth: [0.38, 0.55], first: 0.3, err: 0.009 },
  laju: { name: 'Servis Laju', label: 'SERVIS LAJU', top: 280, side: 0, depth: [1.08, 1.24], first: 0.2, err: 0.011 },
  sisi: { name: 'Servis Sisi', label: 'SERVIS SISI', top: -70, side: 400, depth: [0.75, 1.05], first: 0.35, err: 0.011 },
};

/**
 * How high over the table (m) a ball must be to smash it: 0.26 over the table, more the further
 * behind the end it is taken (from there it must come down steeply to land).
 */
export const SMASH_HEIGHT = 0.26;
export const smashHeight = (ball) => SMASH_HEIGHT + Math.max(0, Math.abs(ball.p.z) - TABLE.L + 0.2) * 0.6;
export const isHigh = (ball) => ball.p.y - TABLE.Y >= smashHeight(ball);

/**
 * Reads a swipe on the screen as a stroke. g: { dx, dy } in fractions of the screen's height
 * (dy < 0 is up the screen, towards the opponent) and `ms` its duration. Up brushes the ball:
 * topspin, or a loop when quick (a smash when the ball is high); down cuts under it: a push, or a
 * chop when long or quick; a tap, or a swipe sideways, blocks. The angle aims: straight up the
 * middle, 45° to a corner. Returns { stroke, power (0–1), aim (−1…1) }.
 */
export function classifyGesture(g, { high = false } = {}) {
  const len = Math.hypot(g.dx, g.dy);
  const speed = len / Math.max(0.06, g.ms / 1000); // screen heights a second
  const power = clamp((speed - 0.4) / 2.2, 0, 1);
  const vertical = Math.abs(g.dy) >= Math.abs(g.dx) * 0.55;
  const aimOf = () => clamp(Math.atan2(g.dx, Math.abs(g.dy)) / (Math.PI / 4), -1, 1);
  if (len < 0.035 || !vertical) {
    return { stroke: 'blok', power: 0.5, aim: len < 0.035 ? 0 : clamp(g.dx / 0.14, -1, 1) };
  }
  if (g.dy < 0) {
    if (high && speed >= 1.1) return { stroke: 'smash', power, aim: aimOf() };
    return { stroke: speed >= 1.35 ? 'loop' : 'topspin', power, aim: aimOf() };
  }
  return { stroke: len >= 0.15 || speed >= 1.25 ? 'potong' : 'tolak', power, aim: aimOf() };
}

/** Reads a swipe as a serve: up fast and long, down short with backspin, sideways sidespin, a tap a plain serve. */
export function classifyServe(g) {
  const len = Math.hypot(g.dx, g.dy);
  if (len < 0.035) return { serve: 'biasa', aim: 0, spinSide: 0 };
  const aim = clamp(Math.atan2(g.dx, Math.abs(g.dy)) / (Math.PI / 4), -1, 1);
  if (Math.abs(g.dx) > Math.abs(g.dy) * 1.2) return { serve: 'sisi', aim: clamp(g.dx / 0.3, -0.7, 0.7), spinSide: Math.sign(g.dx) };
  return { serve: g.dy < 0 ? 'laju' : 'potong', aim, spinSide: 0 };
}

// ---------- bats ----------

/**
 * Bats: trade-offs, not upgrades (the score a match earns doesn't depend on the bat). speed and
 * spin multiply the ball's; control multiplies the error (lower is steadier). stats: the 1–5
 * bars shown for Laju, Putaran, Kawalan. unlock: the bot whose defeat gives it.
 */
/**
 * The bats: trade-offs (speed, spin, control; stats for the bars) that never change the points.
 * Their look: blade and handle colours, the rubber's colour, the blade's shape (round · wide ·
 * long), the grip (straight · flared · shaped) and a mark on the rubber (plain · gloss · shield ·
 * carbon · pips · grain · star · crown), drawn by main.js (batSvg) and on your bat in 3D.
 */
export const BATS = [
  { id: 'sekolah', name: 'Bet Sekolah', desc: 'Seimbang. Bet pertama semua orang.', speed: 1, spin: 1, control: 1, stats: [3, 3, 3], unlock: null, blade: '#c99a5d', handle: '#8d5b2c', rubber: '#d32f2f', shape: 'round', grip: 'straight', mark: 'plain' },
  { id: 'lekit', name: 'Getah Lekit', desc: 'Getah melekit: putaran lebih berat, sedikit perlahan.', speed: 0.95, spin: 1.22, control: 1.02, stats: [2, 5, 3], unlock: 'amin', blade: '#d8b27a', handle: '#3d5a80', rubber: '#7b1235', shape: 'round', grip: 'flared', mark: 'gloss' },
  { id: 'benteng', name: 'Benteng', desc: 'Kawalan terbaik untuk blok dan tolak yang tenang.', speed: 0.93, spin: 0.97, control: 0.8, stats: [2, 3, 5], unlock: 'rosnah', blade: '#a77445', handle: '#2e7d32', rubber: '#1565c0', shape: 'wide', grip: 'straight', mark: 'shield' },
  { id: 'karbon', name: 'Karbon Kilat', desc: 'Lapisan karbon: sangat laju, tetapi liar.', speed: 1.12, spin: 0.95, control: 1.22, stats: [5, 2, 2], unlock: 'danial', blade: '#2b2d33', handle: '#e65100', rubber: '#212121', shape: 'round', grip: 'flared', mark: 'carbon' },
  { id: 'bintil', name: 'Getah Bintil', desc: 'Untuk pemotong: putaran berat, kawalan baik, kurang laju.', speed: 0.92, spin: 1.15, control: 0.88, stats: [2, 4, 4], unlock: 'kassim', blade: '#b98a52', handle: '#6a1b9a', rubber: '#2e7d32', shape: 'round', grip: 'straight', mark: 'pips' },
  { id: 'hinoki', name: 'Kayu Hinoki', desc: 'Kayu ringan yang hidup: laju dan berputar.', speed: 1.06, spin: 1.1, control: 1.05, stats: [4, 4, 3], unlock: 'meiling', blade: '#e9cf9e', handle: '#c62828', rubber: '#c2185b', shape: 'long', grip: 'shaped', mark: 'grain' },
  { id: 'emas', name: 'Seimbang Emas', desc: 'Serba boleh, tanpa kelemahan.', speed: 1.04, spin: 1.06, control: 0.92, stats: [4, 4, 4], unlock: 'arjun', blade: '#d4a017', handle: '#3e2723', rubber: '#e64a19', shape: 'round', grip: 'shaped', mark: 'star' },
  { id: 'raja', name: 'Pedang Raja', desc: 'Bet sang juara. Hanya untuk Raja Ping Pong.', speed: 1.08, spin: 1.12, control: 0.88, stats: [5, 5, 4], unlock: 'raja', blade: '#f4d35e', handle: '#4a148c', rubber: '#6a1b9a', shape: 'long', grip: 'shaped', mark: 'crown' },
];
export const batById = (id) => BATS.find((b) => b.id === id) ?? BATS[0];

// ---------- a bat's real shape (metres) ----------

/**
 * Blades as real ones are: about 150 × 158 mm (a little taller than wide), a softly squared oval,
 * widest a little above the middle and narrowing at the base into the throat where the handle
 * joins. Makers' "large" and "long" heads differ by only a few millimetres.
 */
export const BLADE_SIZE = { round: [0.15, 0.158], wide: [0.157, 0.157], long: [0.146, 0.164] };
/** The handle: 100 mm long, about 23 mm thick, set 12 mm into the blade's throat. */
export const HANDLE = { length: 0.1, thick: 0.023, into: 0.012 };

/** The blade's outline: [x, y] points round it (y up, the blade's middle at 0). */
export function bladePoints(shape = 'round', n = 64) {
  const [w, h] = BLADE_SIZE[shape] ?? BLADE_SIZE.round;
  const a = w / 2, b = h / 2, e = 2 / 2.35; // a superellipse a little squarer than an ellipse
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const c = Math.cos(t), sn = Math.sin(t);
    let x = a * Math.sign(c) * Math.abs(c) ** e;
    const y = b * Math.sign(sn) * Math.abs(sn) ** e;
    // Narrower towards the base (the shoulders run into the throat), widest above the middle.
    const low = Math.max(0, -y / b);
    x *= 1 - 0.2 * low ** 2.2;
    pts.push([x, y + b * 0.03]);
  }
  return pts;
}

/**
 * The handle's half-width down its length, from where it leaves the blade (0) to its end (1):
 * straight; flared (wider at the end, the most common); shaped (anatomic: a bulge for the palm).
 */
export function handleProfile(grip = 'straight', n = 12) {
  const half = {
    straight: (u) => 0.0125 + 0.0007 * u,
    flared: (u) => 0.0122 + 0.0052 * u ** 2.2,
    shaped: (u) => 0.0122 + 0.0036 * Math.sin(Math.PI * Math.min(1, u * 1.05)) + 0.0014 * u,
  }[grip] ?? ((u) => 0.0125);
  return Array.from({ length: n + 1 }, (_, i) => [half(i / n), i / n]);
}
const PLAIN_BAT = BATS[0];

// ---------- hitting ----------

/** All strokes' spread together: sets how long rallies run (about 5–8 shots between good players). */
export const ERR_SCALE = Number(globalThis.process?.env?.PP_ERR ?? 1.5);

/** How the incoming spin, read at the contact, tips the ball off a stroke (radians, up is +). */
export function spinTilt(stroke, top) {
  const s = STROKES[stroke];
  const handle = top >= 0 ? s.handle.top : s.handle.back;
  return 0.12 * clamp(top / 400, -1.6, 1.6) * (1 - handle);
}

/**
 * The ball after a stroke. `contact`: the ball where it's struck; `who`: PLAYER or BOT;
 * choice: { stroke, power (0–1), aim (−1…1) or target { x, depth }, spinMul, depth };
 * opts: { bat, errMul (timing, reach, the bot's steadiness) }. Returns { ball, plan, incoming,
 * tilt }: the planned shot is bent by the incoming spin (tilt) and by a random error.
 */
export function strokeBall(contact, who, choice, { bat = PLAIN_BAT, errMul = 1 } = {}, rng = Math.random) {
  const s = STROKES[choice.stroke];
  const incoming = { ...spinOf(contact), speed: speedOf(contact.v) };
  const power = clamp(choice.power ?? 0.5, 0, 1);
  let speed = lerp(s.speed[0], s.speed[1], power) * bat.speed;
  let top = lerp(s.top[0], s.top[1], power) * bat.spin * (choice.spinMul ?? 1);
  if (choice.stroke === 'blok') {
    // A block uses the incoming pace and sends back some of its topspin.
    speed = clamp(1.5 + incoming.speed * 0.5, 5.5, 9.5) * bat.speed;
    top = Math.max(0, incoming.top) * 0.35 + 30;
  }
  const depth = choice.target?.depth ?? choice.depth ?? lerp(s.depth[0], s.depth[1], choice.stroke === 'tolak' ? power : 0.4 + power * 0.6);
  const x = choice.target?.x ?? (choice.aim ?? 0) * 0.6;
  const target = { x: clamp(x, -(TABLE.W - 0.07), TABLE.W - 0.07), z: -SIDE[who] * clamp(depth, 0.3, TABLE.L - 0.08) };
  const plan = planShot(contact.p, {
    target, speed, top, netMargin: s.arc,
    minSpeed: Math.max(4.2, s.speed[0] * 0.75) * bat.speed,
    maxSpeed: s.speed[1] * 1.25 * bat.speed,
  });
  // Errors: the stroke's own spread, worse against a fast ball, a smash on a ball not high enough,
  // or a big swing at a short ball over the table.
  let sigma = s.err * ERR_SCALE * bat.control * errMul * (1 + Math.max(0, incoming.speed - 9) * 0.04);
  const height = contact.p.y - TABLE.Y;
  const need = smashHeight(contact);
  if (choice.stroke === 'smash' && height < need) sigma *= 1 + (need - height) * 12;
  if (choice.stroke === 'loop' && Math.abs(contact.p.z) < TABLE.L - 0.15) sigma *= 1.3;
  if (!plan.ok) sigma *= 1.2;
  const tilt = spinTilt(choice.stroke, incoming.top);
  // The same unhandled spin also kicks the ball off the rubber (topspin) or kills it (backspin).
  const kick = tilt * 0.6; // as a fraction of speed
  // Sidespin on the ball kicks it sideways off the bat (away from the way it curved).
  const sideKick = -0.09 * clamp(incoming.side / 400, -1.5, 1.5) * (1 - (incoming.top >= 0 ? s.handle.top : s.handle.back) * 0.5) * Math.sign(plan.ball.v.z || 1);
  const ball = perturb(plan.ball, {
    dTheta: tilt + gauss(rng) * sigma,
    dPhi: sideKick + gauss(rng) * sigma * 0.8,
    dSpeed: kick + gauss(rng) * sigma * 1.1,
  });
  return { ball, plan, incoming, tilt, sigma };
}

/** Where a server stands to serve: behind their end, the ball tossed to about a hand over the table. */
export function servePoint(who, x = 0) {
  return { x, y: TABLE.Y + 0.17, z: SIDE[who] * (TABLE.L + 0.1) };
}

/**
 * The ball after a serve. choice: { serve, aim (−1…1) or x, spinSide (±1, for a sidespin serve),
 * depth }. opts: { bat, errMul }.
 */
export function serveBall(who, from, choice, { bat = PLAIN_BAT, errMul = 1 } = {}, rng = Math.random) {
  const sv = SERVES[choice.serve] ?? SERVES.biasa;
  const depth = choice.depth ?? lerp(sv.depth[0], sv.depth[1], rng());
  const x = clamp(choice.x ?? (choice.aim ?? 0) * 0.55, -0.6, 0.6);
  const side = sv.side * (choice.spinSide || 1) * bat.spin;
  const plan = planServe(from, { target: { x, z: -SIDE[who] * depth }, top: sv.top * bat.spin, side, first: sv.first });
  const sigma = sv.err * bat.control * errMul;
  const ball = perturb(plan.ball, { dTheta: gauss(rng) * sigma, dPhi: gauss(rng) * sigma, dSpeed: gauss(rng) * sigma * 0.8 });
  return { ball, plan };
}

/**
 * Timing: how far the swing was from the ideal contact, in seconds of real time (− early,
 * + late), and what it does to the error. A swing far too early still plays (the bat waits), badly.
 */
export const TIMING = { perfect: 0.085, perfectLate: 0.055, good: 0.19, early: 0.42, late: 0.13 };
export function timingOf(dt) {
  if (dt > TIMING.late) return { grade: 'miss', label: 'Terlepas!', errMul: 0 };
  if (dt > TIMING.perfectLate) return { grade: 'late', label: 'Lewat', errMul: 1.7 };
  const a = Math.abs(dt);
  if (a <= TIMING.perfect) return { grade: 'perfect', label: 'Tepat!', errMul: 0.55 };
  if (a <= TIMING.good) return { grade: 'good', label: 'Baik', errMul: 1 };
  if (a <= TIMING.early) return { grade: 'early', label: 'Awal', errMul: 1.5 };
  return { grade: 'early', label: 'Terlalu awal', errMul: 2.3 };
}

/**
 * Reaching the ball: the bat (or the bot) moves at most `reach` m/s across, after reacting.
 * Being stretched spoils the shot; far out of reach (`canMiss`) misses it altogether.
 */
export function reachOf(dx, time, reach, react = 0, canMiss = false) {
  const need = Math.abs(dx) / Math.max(0.06, time - react);
  const ratio = need / reach;
  if (canMiss && ratio > 2.2) return { miss: true, errMul: 3 };
  return { miss: false, errMul: 1 + Math.max(0, ratio - 1) * 1.4 };
}

// ---------- the umpire ----------

/**
 * One rally from a serve. Feed it the hits and the ball's events; it ends the rally with a
 * winner and a reason (as words for the status line), or as a let (`let`: serve again).
 */
export function newRally(server) {
  return { server, hitter: server, hits: 0, bounces: 0, serve: true, netTouch: false, lastNet: false, over: false, winner: null, reason: '', let: false };
}

function end(r, winner, reason) {
  r.over = true;
  r.winner = winner;
  r.reason = reason;
  return r;
}

export function onHit(r, who) {
  if (r.over) return r;
  r.hitter = who;
  r.hits++;
  r.bounces = 0;
  r.lastNet = false;
  if (r.hits > 1) r.serve = false;
  return r;
}

export function onNet(r) {
  if (r.over) return r;
  if (r.serve) r.netTouch = true;
  r.lastNet = true;
  return r;
}

/** A bounce on the table's half `side` (+1 the player's, −1 the bot's). */
export function onBounce(r, side) {
  if (r.over) return r;
  const own = SIDE[r.hitter], them = other(r.hitter);
  if (r.serve) {
    if (r.bounces === 0 && side !== own) return end(r, them, 'Servis mesti melantun di meja sendiri dahulu');
    if (r.bounces === 1 && side === own) return end(r, them, r.lastNet ? 'Servis kena jaring' : 'Servis tidak melepasi jaring');
    if (r.bounces === 1 && r.netTouch) { r.let = true; r.over = true; r.reason = 'Let: servis kena jaring'; return r; }
    if (r.bounces >= 2) return end(r, r.hitter, 'Tidak berbalas');
  } else {
    if (r.bounces === 0 && side === own) return end(r, them, r.lastNet ? 'Kena jaring' : 'Tidak melepasi jaring');
    if (r.bounces >= 1) return end(r, r.hitter, 'Dua lantunan');
  }
  r.bounces++;
  r.lastNet = false;
  return r;
}

/** The ball reached the floor: out (no good bounce yet), or the receiver didn't return it. */
export function onFloor(r) {
  if (r.over) return r;
  const landed = r.serve ? r.bounces >= 2 : r.bounces >= 1;
  if (landed) return end(r, r.hitter, 'Tidak berbalas');
  return end(r, other(r.hitter), r.lastNet ? 'Kena jaring' : 'Keluar');
}

/** The receiver swung and missed, or let a good ball past. */
export const onMiss = (r) => (r.over ? r : end(r, r.hitter, 'Terlepas'));

// ---------- the match ----------

export const GAME_TO = 11;

/** bestOf: 1 (one game to 11) or 3 (first to two games). */
export function newMatch({ bestOf = 1, firstServer = PLAYER } = {}) {
  return {
    bestOf, need: Math.ceil(bestOf / 2), firstServer, game: 0,
    points: [0, 0], games: [0, 0], totals: [0, 0], log: [],
    server: firstServer, over: false, winner: null,
  };
}

/** Who serves now: two each, then one each from 10–10; the first server swaps every game. */
export function serverFor(m) {
  const first = m.game % 2 === 0 ? m.firstServer : other(m.firstServer);
  const n = m.points[0] + m.points[1];
  const turn = n < 2 * (GAME_TO - 1) ? Math.floor(n / 2) : n - (GAME_TO - 1);
  return turn % 2 === 0 ? first : other(first);
}

/** A point to `who`. Returns { game: winner of a game that just ended, or null }. */
export function awardPoint(m, who) {
  if (m.over) return { game: null };
  m.points[who]++;
  m.totals[who]++;
  const [a, b] = m.points;
  let game = null;
  if ((a >= GAME_TO || b >= GAME_TO) && Math.abs(a - b) >= 2) {
    game = a > b ? PLAYER : BOT;
    m.games[game]++;
    m.log.push([a, b]);
    if (m.games[game] >= m.need) { m.over = true; m.winner = game; } else { m.game++; m.points = [0, 0]; }
  }
  if (!m.over) m.server = serverFor(m);
  return { game };
}

/** 'match' or 'game' when `who` would win the match or the game with the next point, else null. */
export function pointFor(m, who) {
  const mine = m.points[who], theirs = m.points[other(who)];
  if (mine < GAME_TO - 1 || mine <= theirs) return null;
  return m.games[who] + 1 >= m.need ? 'match' : 'game';
}

/**
 * The points a match earns (only a win scores): the bot's maximum (× 1.5 for a best of three),
 * less up to half for the points the bot took along the way.
 */
export function matchPoints(m, botMax) {
  if (m.winner !== PLAYER) return 0;
  const [me, them] = m.totals;
  const margin = clamp(1 - (0.5 * them) / Math.max(1, me), 0.5, 1);
  return Math.round(botMax * (m.bestOf === 3 ? 1.5 : 1) * margin);
}
