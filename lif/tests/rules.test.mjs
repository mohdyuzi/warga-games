import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, createSpawner, step, tap, load, clockText,
  DT, CAPACITY, LIVES, KINDS, TOP, DAILY_SECONDS, MAX_POINTS_EACH, WALK_IN, POWERS, ITEM_SECONDS,
  createItemSpawner, powered, arrivalRate, RUSH_AT,
} from '../js/rules.js';

const run = (g, seconds, each = () => {}) => {
  const events = [];
  for (let i = 0; i < Math.round(seconds / DT) && !g.over; i++) {
    const ev = step(g);
    events.push(...ev);
    each(g, ev);
  }
  return events;
};

/** A game with nobody arriving, for testing the lift on its own. */
const empty = () => {
  const g = createGame({ seed: 1 });
  g.spawner = { peek: () => Infinity, next: () => null };
  g.items = { peek: () => Infinity, next: () => null };
  return g;
};
/** Puts a power-up at a floor. */
const item = (g, kind, floor) => (g.item = { kind, floor, at: g.t, until: g.t + ITEM_SECONDS });
/** Seconds the lift takes from where it stands to `floor` (doors open there). */
const trip = (g, floor) => {
  const t0 = g.t;
  tap(g, floor);
  while (!(g.lift.at === floor && g.lift.phase === 'open')) step(g);
  return g.t - t0;
};
const person = (g, over) => {
  const p = { id: g.people.length + 100, kind: 'pelajar', from: 0, to: 3, at: g.t, wait: 0, ride: 0, state: 'waiting', ...over };
  g.people.push(p);
  return p;
};

/**
 * A sensible player, sweeping like a real lift: one stop at a time, the nearest floor ahead
 * where someone wants off (or, with room, on); at the end of the line, turn round.
 */
function bot(g) {
  if (g.stops.length || g.lift.phase === 'moving') return;
  if (g.lift.phase === 'open' && g.lift.idle < 0.25) return; // let them finish getting on
  const want = new Set();
  for (const p of g.people) {
    if (p.state === 'riding') want.add(p.to);
    else if (load(g) < CAPACITY) want.add(p.from);
  }
  want.delete(g.lift.at);
  if (!want.size) return;
  g.botDir ??= 1;
  let ahead = [...want].filter((f) => (g.botDir > 0 ? f > g.lift.at : f < g.lift.at));
  if (!ahead.length) {
    g.botDir = -g.botDir;
    ahead = [...want];
  }
  const f = g.botDir > 0 ? Math.min(...ahead) : Math.max(...ahead);
  g.botDir = f > g.lift.at ? 1 : -1;
  tap(g, f);
}

test('arrivals are the same for the same seed and never go nowhere', () => {
  const a = createSpawner(42);
  const b = createSpawner(42);
  const c = createSpawner(43);
  let differs = false;
  for (let i = 0; i < 400; i++) {
    const p = a.next();
    assert.deepEqual(p, b.next());
    const q = c.next();
    if (q.from !== p.from || q.kind !== p.kind) differs = true;
    assert.notEqual(p.from, p.to);
    assert.ok(p.from >= 0 && p.from <= TOP && p.to >= 0 && p.to <= TOP);
    assert.ok(KINDS[p.kind]);
    if (p.kind === 'penghantar') assert.equal(p.from, 0);
  }
  assert.ok(differs);
});

test('the arrivals do not depend on how the lift is played', () => {
  const a = createGame({ seed: 7, daily: true });
  const b = createGame({ seed: 7, daily: true });
  const seen = (g) => run(g, 60, bot).filter((e) => e.type === 'arrive-person').map((e) => e.person.id);
  const idle = (g) => run(g, 60).filter((e) => e.type === 'arrive-person').map((e) => e.person.id);
  const sa = seen(a);
  const sb = idle(b);
  // b loses lives and may end early: compare what both saw.
  assert.deepEqual(sa.slice(0, sb.length), sb);
});

test('a tapped floor: the lift goes there, stops, and opens', () => {
  const g = empty();
  assert.equal(tap(g, 4), 'add');
  const ev = run(g, 6);
  assert.ok(ev.some((e) => e.type === 'arrive' && e.floor === 4));
  assert.equal(g.lift.at, 4);
  assert.equal(g.lift.pos, 4);
  assert.equal(g.lift.phase, 'open');
  assert.deepEqual(g.stops, []);
});

test('stops are visited in the order tapped; a second tap takes one off', () => {
  const g = empty();
  tap(g, 5);
  tap(g, 2);
  tap(g, 6);
  assert.equal(tap(g, 6), 'cancel');
  const arrivals = run(g, 15).filter((e) => e.type === 'arrive').map((e) => e.floor);
  assert.deepEqual(arrivals, [5, 2]);
});

test('cancelling the only stop on the way: the lift stops at the next floor it can', () => {
  const g = empty();
  tap(g, 6);
  run(g, 1.6); // well on the way, up to speed
  const at = g.lift.pos;
  tap(g, 6);
  run(g, 4);
  assert.ok(Number.isInteger(g.lift.pos));
  assert.ok(g.lift.pos > at && g.lift.pos <= 6);
});

test('people get off at their floor and on at theirs, for points', () => {
  const g = empty();
  const a = person(g, { from: 0, to: 3 });
  run(g, WALK_IN + 0.5);
  assert.equal(a.state, 'riding');
  tap(g, 3);
  const ev = run(g, 5);
  const d = ev.find((e) => e.type === 'deliver');
  assert.equal(d.person.id, a.id);
  assert.ok(d.points >= KINDS.pelajar.points && d.points <= 2 * KINDS.pelajar.points);
  assert.equal(g.delivered, 1);
  assert.equal(g.score, d.points);
});

test('a newcomer walks up the corridor before getting on, even with the doors open', () => {
  const g = empty();
  const a = person(g, { from: 0, to: 4 });
  run(g, WALK_IN - 0.1);
  assert.equal(a.state, 'waiting');
  run(g, 0.4);
  assert.equal(a.state, 'riding');
});

test('the lift never takes more than it holds; a trolley needs two places', () => {
  const g = empty();
  for (let i = 0; i < 7; i++) person(g, { from: 0, to: 2 });
  const troli = person(g, { from: 0, to: 2, kind: 'troli' });
  const last = person(g, { from: 0, to: 2 });
  const ev = run(g, WALK_IN + 3);
  assert.equal(load(g), CAPACITY);
  assert.equal(troli.state, 'waiting'); // seven aboard, one place left: not enough for the trolley
  assert.equal(last.state, 'riding');
  assert.ok(ev.some((e) => e.type === 'full'));
});

test('waiting too long: they take the stairs, and five of those end the game', () => {
  const g = empty();
  g.lift.phase = 'idle';
  g.lift.door = 0;
  g.lift.pos = g.lift.at = 6;
  for (let i = 0; i < LIVES; i++) person(g, { from: 2, to: 0, kind: 'penghantar' });
  const ev = run(g, KINDS.penghantar.patience + 1);
  assert.equal(ev.filter((e) => e.type === 'angry').length, LIVES);
  assert.equal(g.lives, 0);
  assert.equal(g.over, true);
  assert.equal(g.reason, 'lives');
});

test('Cabaran Harian ends at 08:00', () => {
  const g = createGame({ seed: 3, daily: true });
  run(g, DAILY_SECONDS + 5, bot);
  assert.equal(g.over, true);
  assert.equal(g.reason, 'time');
  assert.ok(Math.abs(g.t - DAILY_SECONDS) < 0.05);
  assert.equal(clockText(0), '07:30');
  assert.equal(clockText(DAILY_SECONDS), '08:00');
});

test('a sensible player gets through most daily rushes; points a second stay well under the limit', () => {
  const rates = [];
  let survived = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const g = createGame({ seed: seed * 7919, daily: true });
    let peak = 0;
    run(g, DAILY_SECONDS + 1, (gg) => {
      bot(gg);
      if (gg.t > 1) peak = Math.max(peak, gg.score / Math.ceil(gg.t));
    });
    if (g.reason === 'time') survived++;
    rates.push(peak);
    assert.ok(g.score <= g.delivered * MAX_POINTS_EACH);
  }
  // A rush: a plain sweep loses lives most days, and some days all of them.
  assert.ok(survived >= 15 && survived <= 27, `bot reached 08:00 in ${survived}/30`);
  assert.ok(Math.max(...rates) < 100, `peak ${Math.max(...rates)} points a second`);
});

test('a lift left alone loses the game in Main Bebas', () => {
  const g = createGame({ seed: 11 });
  run(g, 600);
  assert.equal(g.over, true);
  assert.equal(g.reason, 'lives');
});

test('power-ups come from their own stream: the same for a seed, whatever arrives', () => {
  const a = createItemSpawner(5);
  const b = createItemSpawner(5);
  let last = 0;
  for (let i = 0; i < 50; i++) {
    const it = a.next();
    assert.deepEqual(it, b.next());
    assert.ok(POWERS[it.kind]);
    assert.ok(it.floor >= 0 && it.floor <= TOP);
    assert.ok(it.at - last >= (i ? 18 : 20));
    last = it.at;
  }
});

test('stopping where a power-up glows collects it; one not collected fades', () => {
  const g = empty();
  item(g, 'laju', 3);
  const ev = run(g, 0.5);
  assert.equal(g.item.kind, 'laju'); // the lift is at G: not collected
  tap(g, 3);
  const got = run(g, 5).find((e) => e.type === 'power');
  assert.equal(got.kind, 'laju');
  assert.equal(g.item, null);
  assert.ok(!ev.some((e) => e.type === 'power'));
  item(g, 'teh', 6);
  assert.ok(run(g, ITEM_SECONDS + 1).some((e) => e.type === 'item-gone'));
  assert.equal(g.item, null);
});

test('Lif Laju: the lift is quicker for a while, then back to normal', () => {
  const slow = empty();
  const normal = trip(slow, 6);
  const g = empty();
  g.power.laju = g.t + POWERS.laju.seconds;
  assert.ok(powered(g, 'laju'));
  const fast = trip(g, 6);
  assert.ok(fast < normal * 0.7, `${fast} vs ${normal}`);
  const ev = run(g, POWERS.laju.seconds);
  assert.ok(ev.some((e) => e.type === 'power-end' && e.kind === 'laju'));
  assert.ok(!powered(g, 'laju'));
  // Back to normal: the same trip down as a lift that never had it, both after standing a while.
  run(slow, POWERS.laju.seconds);
  assert.ok(Math.abs(trip(g, 0) - trip(slow, 0)) < 0.02);
});

test('Teh Tarik: nobody waiting loses patience while it lasts', () => {
  const g = empty();
  g.lift.phase = 'idle';
  g.lift.door = 0;
  g.lift.pos = g.lift.at = 6;
  const p = person(g, { from: 2, to: 0, wait: 5 });
  g.power.teh = g.t + POWERS.teh.seconds;
  run(g, POWERS.teh.seconds - 0.1);
  assert.equal(p.wait, 5);
  run(g, 1);
  assert.ok(p.wait > 5);
});

test('Nyawa: a life back, or bonus points with all five', () => {
  const g = empty();
  g.lives = 3;
  item(g, 'nyawa', 2);
  tap(g, 2);
  run(g, 4);
  assert.equal(g.lives, 4);
  const h = empty();
  item(h, 'nyawa', 1);
  tap(h, 1);
  run(h, 4);
  assert.equal(h.lives, LIVES);
  assert.equal(h.score, POWERS.nyawa.bonus);
});

test('Main Bebas keeps getting busier after 5¾ minutes, with no jump', () => {
  // Cabaran Harian is as before: 0.35 a second at first, 0.85 at 08:00.
  assert.equal(arrivalRate(0), 0.35);
  assert.ok(Math.abs(arrivalRate(DAILY_SECONDS) - 0.85) < 1e-9);
  assert.ok(Math.abs(arrivalRate(RUSH_AT - 1e-9) - arrivalRate(RUSH_AT)) < 1e-6);
  for (let t = 0; t < 1800; t += 30) assert.ok(arrivalRate(t + 30) > arrivalRate(t), `busier at ${t + 30} s`);
  // Counted from a real spawner: many more people in minutes 15–17 than in minutes 6–8.
  const sp = createSpawner(42);
  let early = 0;
  let late = 0;
  for (let p = sp.next(); p.at < 18 * 60; p = sp.next()) {
    if (p.at >= 6 * 60 && p.at < 9 * 60) early += 1;
    if (p.at >= 15 * 60) late += 1;
  }
  assert.ok(late > early * 1.25, `minutes 6–8: ${early}, minutes 15–17: ${late}`);
});
