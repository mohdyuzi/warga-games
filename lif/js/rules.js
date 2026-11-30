// Lif Fakulti: the rules. Pure, no DOM. A faculty building (G to 6), one lift that goes where
// the player sends it, and the people who want it. Everyone who arrives has a floor to go to and
// a patience; wait too long and they take the stairs in a huff, which costs one of five lives.
//
// The arrivals come from their own seeded generator, never from what the player does, so a
// Cabaran Harian brings the same people at the same moments for everyone that day.
import { mulberry32 } from '../../shared/rng.js';

export const DT = 1 / 60;

export const FLOORS = [
  { label: 'G', name: 'Lobi' },
  { label: '1', name: 'Kafeteria' },
  { label: '2', name: 'Dewan Kuliah' },
  { label: '3', name: 'Makmal Komputer' },
  { label: '4', name: 'Perpustakaan' },
  { label: '5', name: 'Bilik Pensyarah' },
  { label: '6', name: 'Pejabat Dekan' },
];
export const TOP = FLOORS.length - 1;

/** Places in the lift; Pak Cik's trolley takes two. */
export const CAPACITY = 8;
export const LIVES = 5;

/** Cabaran Harian runs from 07:30 to 08:00 on the building's clock, a minute every 6 s. */
export const START_MINUTE = 7 * 60 + 30;
export const SECONDS_PER_MINUTE = 6;
export const DAILY_SECONDS = 30 * SECONDS_PER_MINUTE;

/** Who comes: places taken, seconds of patience, points for getting them there, how often. */
export const KINDS = {
  pelajar: { name: 'Pelajar', size: 1, patience: 36, points: 10, chance: 0.6 },
  pensyarah: { name: 'Pensyarah', size: 1, patience: 26, points: 25, chance: 0.15 },
  penghantar: { name: 'Penghantar makanan', size: 1, patience: 20, points: 20, chance: 0.13 },
  troli: { name: 'Pak Cik troli', size: 2, patience: 50, points: 15, chance: 0.12 },
};
/** The most one person can be worth: twice their points, for no waiting at all. */
export const MAX_POINTS_EACH = 2 * Math.max(...Object.values(KINDS).map((k) => k.points));

/** Seconds a newcomer takes to walk from the stairs end of the corridor to the lift. */
export const WALK_IN = 1.2;

/** The lift: top speed and acceleration in floors, and door and boarding times in seconds. */
export const LIFT = { vmax: 2.2, accel: 5, door: 0.3, perPerson: 0.2, hold: 0.3 };
/** The lift under ⚡ Lif Laju: faster to move, quicker doors, people hurry in and out. */
export const LIFT_FAST = { vmax: 4, accel: 9, door: 0.18, perPerson: 0.12, hold: 0.2 };

/**
 * Power-ups: one glows in the shaft at a floor for ITEM_SECONDS; stopping the lift there (doors
 * open) collects it. Lif Laju and Teh Tarik last `seconds`; Nyawa gives a life back, or
 * `bonus` points when all five are left.
 */
export const POWERS = {
  laju: { name: 'Lif Laju', icon: 'laju', seconds: 10, chance: 0.45 },
  teh: { name: 'Teh Tarik', icon: 'teh', seconds: 8, chance: 0.35 },
  nyawa: { name: 'Nyawa', icon: 'heart', bonus: 30, chance: 0.2 },
};
export const ITEM_SECONDS = 12;

/**
 * People a second arriving at time t: 0.35 at first, 0.85 by 08:00 (the end of Cabaran Harian),
 * 1.3 after 5¾ minutes. Main Bebas never stops getting busier: from then on, slower, another
 * 0.1 a second every 1½ minutes, so a long round always ends.
 */
export const RUSH_AT = 342;
export const arrivalRate = (t) => (t < RUSH_AT ? 0.35 + t / 360 : 1.3 + (t - RUSH_AT) / 900);

/** The building's clock at time t, as HH:MM. */
export function clockText(t) {
  const m = START_MINUTE + Math.floor(t / SECONDS_PER_MINUTE);
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

// ---------- arrivals ----------

/** The arrivals for one seed: call next() for each person in turn. */
export function createSpawner(seed) {
  const rng = mulberry32(seed);
  const kinds = Object.keys(KINDS);
  let t = 0.6;
  let id = 0;
  const pickKind = () => {
    let u = rng();
    for (const k of kinds) {
      u -= KINDS[k].chance;
      if (u < 0) return k;
    }
    return kinds[0];
  };
  return {
    peek: () => t,
    next() {
      const kind = pickKind();
      // Early on most people come in at the lobby; later they move between floors too.
      const fromLobby = kind === 'penghantar' || rng() < Math.max(0.3, 0.7 - t / 300);
      const from = fromLobby ? 0 : 1 + Math.floor(rng() * TOP);
      let to;
      if (from === 0) to = 1 + Math.floor(rng() * TOP);
      else if (rng() < 0.45) to = 0;
      else {
        to = 1 + Math.floor(rng() * (TOP - 1));
        if (to >= from) to += 1;
      }
      const person = { id: ++id, kind, from, to, at: t };
      t += -Math.log(1 - rng()) / arrivalRate(t);
      return person;
    },
  };
}

/**
 * The power-ups for one seed, from their own stream (so they never shift the arrivals): the
 * first after 20–30 s, then one every 18–30 s, each at a floor and of a kind.
 */
export function createItemSpawner(seed) {
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const kinds = Object.keys(POWERS);
  let t = 20 + rng() * 10;
  return {
    peek: () => t,
    next() {
      let u = rng();
      let kind = kinds[0];
      for (const k of kinds) {
        u -= POWERS[k].chance;
        if (u < 0) { kind = k; break; }
      }
      const item = { kind, floor: Math.floor(rng() * (TOP + 1)), at: t, until: t + ITEM_SECONDS };
      t += 18 + rng() * 12;
      return item;
    },
  };
}

// ---------- the game ----------

export function createGame({ seed, daily = false }) {
  return {
    t: 0,
    daily,
    over: false,
    reason: null, // 'time' | 'lives' | 'quit'
    lives: LIVES,
    score: 0,
    delivered: 0,
    angry: 0,
    stops: [], // floors to visit, in the order tapped
    lift: { pos: 0, v: 0, at: 0, phase: 'open', door: 1, timer: 0, idle: 0, fullWarned: false },
    people: [], // { id, kind, from, to, at, wait, ride, state: 'waiting'|'riding' }
    spawner: createSpawner(seed),
    items: createItemSpawner(seed),
    item: null, // the power-up waiting in the shaft: { kind, floor, at, until }
    power: { laju: 0, teh: 0 }, // when each running power-up ends (game seconds)
  };
}

export const load = (g) => g.people.reduce((n, p) => n + (p.state === 'riding' ? KINDS[p.kind].size : 0), 0);

/** Is a power-up running? */
export const powered = (g, kind) => g.power[kind] > g.t;
const spec = (g) => (powered(g, 'laju') ? LIFT_FAST : LIFT);

/** Is the lift standing at a floor (doors in any state)? */
const standing = (lift) => lift.phase !== 'moving';

/**
 * The player taps a floor. At the floor the lift stands at, it opens the doors; a floor already
 * in the list is taken off it; any other is added to the end. Returns what happened.
 */
export function tap(g, floor) {
  if (g.over || floor < 0 || floor > TOP) return 'none';
  const { lift } = g;
  if (standing(lift) && lift.at === floor && !(lift.phase === 'idle' && g.stops.length)) {
    g.stops = g.stops.filter((f) => f !== floor);
    if (lift.phase === 'closing' || lift.phase === 'idle') lift.phase = 'opening';
    lift.idle = 0;
    return 'open';
  }
  if (g.stops.includes(floor)) {
    g.stops = g.stops.filter((f) => f !== floor);
    return 'cancel';
  }
  g.stops.push(floor);
  return 'add';
}

/** Where a moving lift with no stops left comes to rest: the next floor it can stop at. */
function restFloor(lift, L) {
  const brake = (lift.v * lift.v) / (2 * L.accel);
  const f = lift.v >= 0 ? Math.ceil(lift.pos + brake - 1e-6) : Math.floor(lift.pos - brake + 1e-6);
  return Math.max(0, Math.min(TOP, f));
}

function moveLift(g, events) {
  const { lift } = g;
  const L = spec(g);
  const target = g.stops.length ? g.stops[0] : restFloor(lift, L);
  const dist = target - lift.pos;
  const want = Math.sign(dist) * Math.min(L.vmax, Math.sqrt(2 * L.accel * Math.abs(dist)));
  const dv = L.accel * DT;
  lift.v = lift.v < want ? Math.min(want, lift.v + dv) : Math.max(want, lift.v - dv);
  const before = lift.pos;
  lift.pos += lift.v * DT;
  const crossed = (before - target) * (lift.pos - target) <= 0;
  if ((crossed && Math.abs(lift.v) < 1.2) || (Math.abs(target - lift.pos) < 0.002 && Math.abs(lift.v) < 0.1)) {
    lift.pos = target;
    lift.v = 0;
    lift.at = target;
    if (g.stops[0] === target) g.stops.shift();
    lift.phase = 'opening';
    lift.idle = 0;
    lift.fullWarned = false;
    events.push({ type: 'arrive', floor: target });
  }
}

function pointsFor(p) {
  const k = KINDS[p.kind];
  const left = Math.max(0, 1 - (p.wait + 0.5 * p.ride) / k.patience);
  return Math.round(k.points * (1 + left));
}

/** One person moves through the open doors: off first, then on. Returns whether anyone did. */
function transfer(g, events) {
  const { lift } = g;
  const off = g.people.find((p) => p.state === 'riding' && p.to === lift.at);
  if (off) {
    const points = pointsFor(off);
    g.people = g.people.filter((p) => p !== off);
    g.score += points;
    g.delivered += 1;
    events.push({ type: 'deliver', person: off, points });
    return true;
  }
  const room = CAPACITY - load(g);
  // Only those who have reached the lift doors: a newcomer is still walking up the corridor.
  const waiting = g.people.filter((p) => p.state === 'waiting' && p.from === lift.at && p.wait >= WALK_IN);
  const on = waiting.find((p) => KINDS[p.kind].size <= room);
  if (on) {
    on.state = 'riding';
    events.push({ type: 'board', person: on });
    return true;
  }
  if (waiting.length && !lift.fullWarned) {
    lift.fullWarned = true;
    events.push({ type: 'full', floor: lift.at });
  }
  return false;
}

function runLift(g, events) {
  const { lift } = g;
  const L = spec(g);
  switch (lift.phase) {
    case 'idle':
      if (g.stops[0] === lift.at) {
        g.stops.shift();
        lift.phase = 'opening';
      } else if (g.stops.length) lift.phase = 'moving';
      else if (g.people.some((p) => p.state === 'waiting' && p.from === lift.at)) lift.phase = 'opening';
      break;
    case 'opening':
      lift.door = Math.min(1, lift.door + DT / L.door);
      if (lift.door >= 1) {
        lift.phase = 'open';
        lift.timer = 0;
        lift.idle = 0;
        events.push({ type: 'doors', open: true });
        if (g.item?.floor === lift.at) collect(g, events);
      }
      break;
    case 'open':
      lift.timer += DT;
      if (lift.timer >= L.perPerson) {
        lift.timer -= L.perPerson;
        if (transfer(g, events)) lift.idle = 0;
        else lift.idle += L.perPerson;
      }
      // The doors stay open while there's nowhere to go, so newcomers here can get on.
      if (g.stops.length && lift.idle >= L.hold) lift.phase = 'closing';
      break;
    case 'closing':
      lift.door = Math.max(0, lift.door - DT / L.door);
      if (lift.door <= 0) {
        events.push({ type: 'doors', open: false });
        lift.phase = g.stops.length ? 'moving' : 'idle';
        if (g.stops[0] === lift.at) {
          g.stops.shift();
          lift.phase = 'opening';
        }
      }
      break;
    case 'moving':
      moveLift(g, events);
      break;
  }
}

/** The lift stopped where a power-up was: it starts now. */
function collect(g, events) {
  const { kind } = g.item;
  g.item = null;
  let bonus = 0;
  if (kind === 'nyawa') {
    if (g.lives < LIVES) g.lives += 1;
    else {
      bonus = POWERS.nyawa.bonus;
      g.score += bonus;
    }
  } else g.power[kind] = g.t + POWERS[kind].seconds;
  events.push({ type: 'power', kind, bonus, floor: g.lift.at });
}

/** Advances the game by DT. Returns what happened, for sounds and effects. */
export function step(g) {
  const events = [];
  if (g.over) return events;
  g.t += DT;
  while (g.spawner.peek() <= g.t) {
    const p = g.spawner.next();
    g.people.push({ ...p, wait: 0, ride: 0, state: 'waiting' });
    events.push({ type: 'arrive-person', person: g.people.at(-1) });
  }
  // Power-ups: one at a time; one not collected in time fades.
  while (g.items.peek() <= g.t) {
    const it = g.items.next();
    if (!g.item) {
      g.item = it;
      events.push({ type: 'item', item: it });
    }
  }
  if (g.item && g.item.until <= g.t) {
    events.push({ type: 'item-gone', item: g.item });
    g.item = null;
  }
  for (const k of ['laju', 'teh']) {
    if (g.power[k] && g.power[k] <= g.t) {
      g.power[k] = 0;
      events.push({ type: 'power-end', kind: k });
    }
  }
  runLift(g, events);
  // Teh Tarik: nobody waiting loses patience while it lasts (newcomers still walk up).
  const calm = powered(g, 'teh');
  for (const p of [...g.people]) {
    if (p.state === 'riding') {
      p.ride += DT;
      continue;
    }
    if (calm && p.wait >= WALK_IN) continue;
    p.wait += DT;
    if (p.wait >= KINDS[p.kind].patience) {
      g.people = g.people.filter((q) => q !== p);
      g.lives -= 1;
      g.angry += 1;
      events.push({ type: 'angry', person: p });
      if (g.lives <= 0) end(g, 'lives');
    }
  }
  if (!g.over && g.daily && g.t >= DAILY_SECONDS) end(g, 'time');
  if (g.over) events.push({ type: 'over', reason: g.reason });
  return events;
}

export function end(g, reason) {
  if (g.over) return;
  g.over = true;
  g.reason = reason;
}

/** Patience left for someone waiting, from 1 (just came) to 0 (off to the stairs). */
export const patienceLeft = (p) => Math.max(0, 1 - p.wait / KINDS[p.kind].patience);
