// Raja Ping Pong physics: a 40 mm ball over a real table, in metres and seconds. Pure functions on
// plain state ({ p, v, w }: position, velocity, spin in radians a second), stepped at a fixed
// 240 Hz, so the live game, the timing of every hit and the bots' planning all see the same
// flight (tests/physics.test.mjs).
//
// x runs across the table (+x to the player's right), y up from the floor, z along it: the player's
// end is +z, the bot's −z, the net at z = 0. A side is +1 (the player's half) or −1 (the bot's).
//
// In the air: gravity, drag (∝ v²) and the Magnus force (∝ ω × v), so topspin dips and backspin
// floats. On the table: a bounce with friction at the contact point, so topspin kicks on low and
// fast and backspin checks. The net is swept (a smash moves 6 cm a step), with a cord that lets a
// ball trickle over or drop back.

export const TABLE = { L: 1.37, W: 0.7625, Y: 0.76, thick: 0.03 };
export const NET = { top: TABLE.Y + 0.1525, half: TABLE.W + 0.1525 };
export const BALL_R = 0.02;
export const STEP = 1 / 240;
/** The game runs slower than life: real pace is too quick to read and answer on a phone. */
export const TIME_SCALE = 0.5;

const G = 9.81;
const DRAG = 0.11; // a = −DRAG |v| v
const MAGNUS = 0.0032; // a = MAGNUS (ω × v) / (1 + |ω| / MAGNUS_SAT): the lift levels off at high spin
const MAGNUS_SAT = 500;
const SPIN_DECAY = 0.12; // a second, in the air
const TABLE_E = 0.9;
const TABLE_MU = 0.24;
const FLOOR_E = 0.68;
const PLANE_Y = TABLE.Y + BALL_R; // the ball's centre when it touches the table

export const sideOf = (z) => (z >= 0 ? 1 : -1);
export const clone = (b) => ({ p: { ...b.p }, v: { ...b.v }, w: { ...b.w } });
export const speedOf = (v) => Math.hypot(v.x, v.y, v.z);

/**
 * The ball's spin read against its travel along the table: `top` > 0 is topspin, < 0 backspin
 * (rad/s, about the horizontal axis square to its path); `side` is spin about the vertical
 * (> 0 curves it to +x while it travels −z… see sideCurve).
 */
export function spinOf(b) {
  const h = Math.hypot(b.v.x, b.v.z) || 1;
  const dx = b.v.x / h, dz = b.v.z / h;
  // Topspin's axis is ŷ × d = (dz, 0, −dx).
  return { top: b.w.x * dz - b.w.z * dx, side: b.w.y };
}

/** The spin vector for `top` and `side` on a ball travelling along the horizontal direction (dx, dz). */
export function spinVector(dx, dz, top, side) {
  const h = Math.hypot(dx, dz) || 1;
  return { x: (top * dz) / h, y: side, z: (-top * dx) / h };
}

/** Free flight for dt: gravity, drag and Magnus (semi-implicit Euler). */
function fly(b, dt) {
  const { p, v, w } = b;
  const sp = Math.hypot(v.x, v.y, v.z);
  const m = MAGNUS / (1 + Math.hypot(w.x, w.y, w.z) / MAGNUS_SAT);
  v.x += (-DRAG * sp * v.x + m * (w.y * v.z - w.z * v.y)) * dt;
  v.y += (-G - DRAG * sp * v.y + m * (w.z * v.x - w.x * v.z)) * dt;
  v.z += (-DRAG * sp * v.z + m * (w.x * v.y - w.y * v.x)) * dt;
  p.x += v.x * dt;
  p.y += v.y * dt;
  p.z += v.z * dt;
  const k = 1 - SPIN_DECAY * dt;
  w.x *= k;
  w.y *= k;
  w.z *= k;
}

/**
 * A bounce off a horizontal surface: the normal speed comes back × e, and friction at the contact
 * point (a hollow ball: I = ⅔ m R²) trades speed and spin until it rolls, or slips at μ.
 */
export function bounce(b, e = TABLE_E, mu = TABLE_MU) {
  const { v, w } = b;
  const jn = -(1 + e) * v.y;
  // Contact point (0, −R, 0) from the centre: u = v + ω × r.
  const ux = v.x + w.z * BALL_R, uz = v.z - w.x * BALL_R;
  const ut = Math.hypot(ux, uz);
  let jx = -0.4 * ux, jz = -0.4 * uz; // the impulse that makes it roll (per unit mass)
  const cap = mu * jn;
  if (0.4 * ut > cap && ut > 0) { jx = (-cap * ux) / ut; jz = (-cap * uz) / ut; }
  v.y += jn;
  v.x += jx;
  v.z += jz;
  // Δω = (r × j) / I with r × j = (−R jz, 0, R jx).
  w.x += (-1.5 * jz) / BALL_R;
  w.z += (1.5 * jx) / BALL_R;
}

/**
 * One fixed step. Pushes what happened onto `events`: { type: 'table', side, x, z, edge } ·
 * { type: 'net', over } (the cord: it trickles over, or drops back) · { type: 'net', solid } ·
 * { type: 'floor' }.
 */
export function step(b, events = []) {
  const { p, v } = b;
  const x0 = p.x, y0 = p.y, z0 = p.z;
  fly(b, STEP);
  // The net: crossing z = 0 over the table's width (and the posts' overhang), below the tape.
  if (z0 !== 0 && (z0 > 0) !== (p.z > 0)) {
    const f = z0 / (z0 - p.z);
    const xc = x0 + (p.x - x0) * f, yc = y0 + (p.y - y0) * f;
    if (Math.abs(xc) <= NET.half && yc - BALL_R < NET.top && yc + BALL_R > TABLE.Y) {
      const from = Math.sign(z0);
      p.x = xc;
      if (yc > NET.top) {
        // Clipped the tape with its lower half: it hops and trickles over, slowed.
        v.z *= 0.42;
        v.x *= 0.6;
        v.y = Math.abs(v.y) * 0.3 + 0.55;
        p.y = Math.max(yc, NET.top + BALL_R * 0.6);
        p.z = -from * 0.003;
        events.push({ type: 'net', over: true });
      } else if (yc > NET.top - BALL_R * 0.5) {
        // Caught the tape with its middle: it pops up and drops back.
        v.z = -v.z * 0.18;
        v.x *= 0.5;
        v.y = Math.abs(v.y) * 0.25 + 0.45;
        p.y = NET.top + BALL_R * 0.6;
        p.z = from * 0.003;
        events.push({ type: 'net', over: false });
      } else {
        // Into the mesh: it dies and falls on the hitter's side.
        v.z = -v.z * 0.1;
        v.x *= 0.35;
        v.y *= 0.3;
        p.y = yc;
        p.z = from * (BALL_R + 0.002);
        events.push({ type: 'net', over: false, solid: true });
      }
    }
  }
  // The table top (swept: the crossing of the contact plane, within the table's edges).
  if (y0 >= PLANE_Y && p.y < PLANE_Y && v.y < 0) {
    const f = (y0 - PLANE_Y) / (y0 - p.y);
    const xc = x0 + (p.x - x0) * f, zc = z0 + (p.z - z0) * f;
    const edgeX = TABLE.W + BALL_R * 0.4, edgeZ = TABLE.L + BALL_R * 0.4; // an edge ball still counts
    if (Math.abs(xc) <= edgeX && Math.abs(zc) <= edgeZ && Math.abs(zc) > 0.001) {
      p.x = xc;
      p.y = PLANE_Y;
      p.z = zc;
      bounce(b);
      events.push({ type: 'table', side: sideOf(zc), x: xc, z: zc, edge: Math.abs(xc) > TABLE.W - 0.01 || Math.abs(zc) > TABLE.L - 0.01 });
    }
  }
  if (p.y < BALL_R) {
    p.y = BALL_R;
    if (v.y < 0) {
      bounce(b, FLOOR_E, 0.4);
      events.push({ type: 'floor' });
    }
  }
  return events;
}

// ---------- prediction ----------

/** The hitting plane: about a hand behind the end line. */
export const HIT_Z = TABLE.L + 0.14;
/** A bounce that peaks this high over the table is taken at its peak. */
const HIGH_TOP = 0.3;

/**
 * When and where the receiver on `side` should take the ball: after its bounce on that side,
 * where it crosses the hitting plane, at the top of a high bounce, or (a short ball) once it falls
 * back near the table, or just before a second bounce. Bounces on the other side are skipped (a serve bounces there first).
 * Returns { t, ball, bounce: { t, x, z } } (t in seconds of game time from now), or null when it
 * won't come: it lands out, dies in the net, or hits the floor.
 */
export function findContact(ball, side, maxT = 3) {
  const b = clone(ball);
  const events = [];
  let t = 0, bounced = null;
  while (t < maxT) {
    const prev = bounced ? clone(b) : null;
    events.length = 0;
    step(b, events);
    t += STEP;
    for (const e of events) {
      if (e.type === 'floor') return null;
      if (e.type !== 'table' || e.side !== side) continue;
      if (!bounced) { bounced = { t, x: e.x, z: e.z }; continue; }
      // A second bounce on this side: take it just before.
      return { t: t - STEP, ball: prev, bounce: bounced };
    }
    if (!bounced || t - bounced.t < 0.05) continue;
    // A high ball is taken at the top of its bounce, over or near the end: the smash.
    if (b.v.y <= 0 && b.p.y > TABLE.Y + HIGH_TOP && side * b.p.z > TABLE.L - 0.55) return { t, ball: clone(b), bounce: bounced };
    if (side * b.p.z >= HIT_Z) return { t, ball: clone(b), bounce: bounced };
    if (b.v.y < 0 && b.p.y < TABLE.Y + 0.15) return { t, ball: clone(b), bounce: bounced };
    if (side * b.v.z < 0 && side * b.p.z < 0.25) return null; // backspin pulled it back over the net
  }
  return null;
}

/** Samples a flight from `ball` (for drawing the path): positions every `every` seconds until `maxT` or the floor. */
export function trace(ball, maxT = 1.5, every = 1 / 60) {
  const b = clone(ball);
  const out = [{ ...b.p }];
  const events = [];
  let t = 0, next = every;
  while (t < maxT) {
    events.length = 0;
    step(b, events);
    t += STEP;
    if (t >= next) { out.push({ ...b.p }); next += every; }
    if (events.some((e) => e.type === 'floor')) break;
  }
  return out;
}

// ---------- shot planning ----------

/**
 * Free flight (no table) from a ball until its centre comes down through the table's plane: where
 * it would land, continuous in the launch angle (so a bisection can aim it). `net`: it hit the
 * net on the way (or came down before reaching it). Returns { x, z, t, net, clear } where `clear`
 * is the height over the tape at the net, if it crossed.
 */
function flyToPlane(b0, maxT = 2.5) {
  const b = clone(b0);
  let t = 0, clear = null;
  while (t < maxT) {
    const x0 = b.p.x, y0 = b.p.y, z0 = b.p.z;
    fly(b, STEP);
    t += STEP;
    if (z0 !== 0 && (z0 > 0) !== (b.p.z > 0)) {
      const f = z0 / (z0 - b.p.z);
      const xc = x0 + (b.p.x - x0) * f, yc = y0 + (b.p.y - y0) * f;
      clear = yc - BALL_R - NET.top;
      if (Math.abs(xc) <= NET.half && clear < 0) return { x: xc, z: 0, t, net: true, clear };
    }
    if (y0 >= PLANE_Y && b.p.y < PLANE_Y && b.v.y < 0) {
      const f = (y0 - PLANE_Y) / (y0 - b.p.y);
      return { x: x0 + (b.p.x - x0) * f, z: z0 + (b.p.z - z0) * f, t, net: false, clear, ball: b };
    }
  }
  return { x: b.p.x, z: b.p.z, t, net: false, clear, ball: b };
}

function launch(from, speed, theta, dx, dz, top, side) {
  const c = Math.cos(theta);
  return {
    p: { ...from },
    v: { x: speed * c * dx, y: speed * Math.sin(theta), z: speed * c * dz },
    w: spinVector(dx, dz, top, side),
  };
}

/**
 * The launch that sends a ball from `from` to land at `target` ({ x, z }, on the other half) at
 * about `speed` (m/s) with `top` and `side` spin. The angle is found by bisection on where it
 * lands; the heading is corrected for sidespin's curve. If the shot can't land there at that pace
 * (too fast for the distance, or too slow to reach), the speed is eased between `minSpeed` and
 * `maxSpeed`. Returns { ball, land, ok }: `ok` false when even the best try won't land on target
 * (it then goes long, or into the net).
 */
export function planShot(from, { target, speed, top = 0, side = 0, minSpeed = speed * 0.7, maxSpeed = speed * 1.4, netMargin = 0.012 }) {
  const dir = sideOf(target.z);
  const want = dir * target.z; // depth past the net
  let heading = Math.atan2(target.x - from.x, target.z - from.z);
  const depthAt = (s, th) => {
    const r = flyToPlane(launch(from, s, th, Math.sin(heading), Math.cos(heading), top, side));
    if (r.net || dir * r.z <= 0 || r.clear === null || r.clear < netMargin) return { d: -1 + (r.clear ?? -1), r };
    return { d: dir * r.z, r };
  };
  const solve = (s) => {
    let lo = -0.75, hi = 0.78;
    if (depthAt(s, hi).d < want) return { th: hi, fit: 'short' };
    if (depthAt(s, lo).d > want) return { th: lo, fit: 'long' };
    for (let k = 0; k < 26; k++) {
      const mid = (lo + hi) / 2;
      if (depthAt(s, mid).d < want) lo = mid; else hi = mid;
    }
    // Just over the net it already lands past the target: too fast (backspin floats it).
    if (depthAt(s, hi).d - want > 0.05) return { th: hi, fit: 'long' };
    return { th: hi, fit: 'ok' };
  };
  let s = speed, sol = null;
  for (let pass = 0; pass < 3; pass++) {
    sol = solve(s);
    // Too slow to get there: hit a little harder. Too fast (or the net in the way): ease off.
    for (let k = 0; sol.fit === 'short' && s < maxSpeed && k < 12; k++) { s = Math.min(maxSpeed, s * 1.07); sol = solve(s); }
    for (let k = 0; sol.fit === 'long' && s > minSpeed && k < 12; k++) { s = Math.max(minSpeed, s * 0.93); sol = solve(s); }
    // Steer: sidespin curves the ball, so aim off by the miss.
    const land = flyToPlane(launch(from, s, sol.th, Math.sin(heading), Math.cos(heading), top, side));
    const reach = Math.hypot(target.x - from.x, target.z - from.z) || 1;
    heading += Math.atan2(target.x - land.x, reach) * Math.sign(target.z - from.z);
    if (Math.abs(target.x - land.x) < 0.01) break;
  }
  if (sol.fit === 'long') {
    // Can't keep it on the table at this pace: the lowest angle that still clears the net.
    let lo = -0.75, hi = 0.78;
    for (let k = 0; k < 26; k++) {
      const mid = (lo + hi) / 2;
      if (depthAt(s, mid).d < 0) lo = mid; else hi = mid;
    }
    sol = { th: hi, fit: 'long' };
  }
  const ball = launch(from, s, sol.th, Math.sin(heading), Math.cos(heading), top, side);
  const land = flyToPlane(ball);
  return { ball, land, ok: sol.fit === 'ok', speed: s };
}

/**
 * Bends a planned launch by small errors: `dTheta` (radians, up is +), `dPhi` (radians, turning
 * the heading towards +x when travelling −z…: positive turns it anticlockwise seen from above),
 * and `dSpeed` (a fraction). The spin turns with the heading.
 */
export function perturb(ball, { dTheta = 0, dPhi = 0, dSpeed = 0 }) {
  const { v, w } = ball;
  const h = Math.hypot(v.x, v.z);
  const s = speedOf(v) * (1 + dSpeed);
  const theta = Math.atan2(v.y, h) + dTheta;
  const phi = Math.atan2(v.x, v.z) + dPhi;
  const c = Math.cos(theta);
  const out = clone(ball);
  out.v = { x: s * c * Math.sin(phi), y: s * Math.sin(theta), z: s * c * Math.cos(phi) };
  const cp = Math.cos(dPhi), sp = Math.sin(dPhi);
  out.w = { x: w.x * cp + w.z * sp, y: w.y, z: -w.x * sp + w.z * cp };
  return out;
}

/**
 * A serve from `from` (behind the server's end line): it must bounce first on the server's own
 * half at depth `first` from the end (m), then land at `target` ({ x, z }) across the net. Speed
 * and angle are found by nested bisection. Returns { ball, ok }.
 */
export function planServe(from, { target, top = 0, side = 0, first = 0.35 }) {
  const own = sideOf(from.z);
  const z1 = own * (TABLE.L - first);
  let heading = Math.atan2(target.x - from.x, target.z - from.z);
  let dx = Math.sin(heading), dz = Math.cos(heading);
  const want = -own * target.z;
  const firstAt = (s) => {
    // The downward angle that makes the first bounce at z1.
    let lo = -1.2, hi = 0.2;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      const r = flyToPlane(launch(from, s, mid, dx, dz, top, side));
      if (own * r.z > own * z1) lo = mid; else hi = mid; // landed short of z1 (nearer the end): aim higher
    }
    return lo;
  };
  const secondAt = (s) => {
    const th = firstAt(s);
    const b = launch(from, s, th, dx, dz, top, side);
    const r1 = flyToPlane(b);
    if (!r1.ball) return { d: -1, b };
    const after = r1.ball;
    after.p.y = PLANE_Y;
    after.p.x = r1.x;
    after.p.z = r1.z;
    bounce(after);
    const r2 = flyToPlane(after);
    if (r2.net || -own * r2.z <= 0 || (r2.clear ?? -1) < 0.008) return { d: -1 + (r2.clear ?? -1), b };
    return { d: -own * r2.z, b, x: r2.x };
  };
  let best = null;
  for (let pass = 0; pass < 3; pass++) {
    let lo = 2.5, hi = 16;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (secondAt(mid).d < want) lo = mid; else hi = mid;
    }
    best = secondAt(hi);
    // Sidespin curves it: aim off by the miss.
    if (best.x === undefined || Math.abs(best.x - target.x) < 0.01) break;
    heading += Math.atan2(target.x - best.x, Math.abs(target.z - from.z)) * Math.sign(target.z - from.z);
    dx = Math.sin(heading);
    dz = Math.cos(heading);
  }
  return { ball: best.b, ok: best.d > 0 && Math.abs(best.d - want) < 0.2 };
}
