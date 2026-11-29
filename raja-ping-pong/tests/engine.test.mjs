// Bot against bot through the rally engine: the calibration that keeps the bots honest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../../shared/rng.js';
import { createEngine, wall, EARLIEST } from '../js/engine.js';
import { BOTS, botById, botServe, botShot } from '../js/ai.js';
import { PLAYER, BOT, STROKES, SERVES } from '../js/rules.js';
import { spinOf, TIME_SCALE, STEP } from '../js/physics.js';

function play(a, b, seed, opts = {}) {
  const e = createEngine({ bot: botById(b), autopilot: botById(a), rng: mulberry32(seed), firstServer: seed % 2, ...opts });
  const events = e.runUntil((s) => s.phase === 'over', 240 * 60 * 40);
  return { e, events, points: events.filter((ev) => ev.type === 'point' && !ev.let) };
}

test('bots are all different and well formed', () => {
  assert.equal(BOTS.length, 7);
  assert.deepEqual(BOTS.map((b) => b.max), [...BOTS.map((b) => b.max)].sort((x, y) => x - y), 'harder bots pay more');
  for (const bot of BOTS) {
    for (const kind of ['high', 'short', 'back', 'top', 'any']) {
      for (const stroke of Object.keys(bot.mix[kind])) assert.ok(STROKES[stroke], `${bot.id}.${kind}: ${stroke}`);
    }
    for (const serve of Object.keys(bot.serves)) assert.ok(SERVES[serve], `${bot.id}: ${serve}`);
  }
  assert.ok(botById('raja').err < botById('amin').err);
  assert.ok(botById('raja').reach > botById('amin').reach);
});

test('a match runs to a finish with a winner and a proper score', () => {
  const { e, points } = play('arjun', 'arjun', 1);
  const m = e.state.match;
  assert.ok(m.over);
  assert.ok(m.winner === PLAYER || m.winner === BOT);
  const [a, b] = m.log[0];
  assert.ok(Math.max(a, b) >= 11 && Math.abs(a - b) >= 2);
  assert.equal(points.length, a + b);
});

test('the champion beats the beginner every time', () => {
  for (let seed = 1; seed <= 4; seed++) assert.equal(play('raja', 'amin', seed).e.state.match.winner, PLAYER);
});

test('the champion beats the all-rounder most of the time', () => {
  let wins = 0;
  for (let seed = 1; seed <= 6; seed++) if (play('raja', 'arjun', seed).e.state.match.winner === PLAYER) wins++;
  assert.ok(wins >= 4, `${wins}/6`);
});

test('good players rally: several shots a point', () => {
  const { points } = play('raja', 'raja', 3);
  const avg = points.reduce((s, p) => s + p.rally, 0) / points.length;
  assert.ok(avg > 4 && avg < 16, `average rally ${avg}`);
});

test('the chopper\'s returns carry heavy backspin, and a flat hitter nets against it', () => {
  const { events, points } = play('danial', 'kassim', 2);
  const chops = events.filter((ev) => ev.type === 'hit' && ev.who === BOT && ev.stroke === 'potong');
  assert.ok(chops.length > 10);
  const avg = chops.reduce((s, ev) => s + spinOf(ev.ball).top, 0) / chops.length;
  assert.ok(avg < -250, `average spin ${avg}`);
  const nets = points.filter((p) => p.winner === BOT && /jaring/i.test(p.reason)).length;
  assert.ok(nets > points.length / 4, `${nets} of ${points.length} points lost in the net`);
});

test('the player swings by swipe: on time it plays, too early it waits, past the window it misses', () => {
  const e = createEngine({ bot: botById('rosnah'), rng: mulberry32(9), firstServer: BOT });
  // The bot's serve is on its way: a swipe long before the contact is ignored…
  e.runUntil((s) => s.contact?.who === PLAYER);
  const ahead = () => ((e.state.contact.n - e.state.n) * STEP) / TIME_SCALE;
  if (ahead() > EARLIEST) assert.equal(e.swing({ dx: 0, dy: -0.15, ms: 200 }), null);
  // …one shortly before it waits for the ball.
  e.runUntil((s) => ((s.contact.n - s.n) * STEP) / TIME_SCALE < 0.3);
  assert.ok(e.swing({ dx: 0, dy: -0.15, ms: 200 }));
  const hit = e.runUntil((s) => s.lastHit?.who === PLAYER || s.phase !== 'flight');
  assert.ok(hit.some((ev) => ev.type === 'hit' && ev.who === PLAYER && ev.grade), 'the queued swing played at the contact');
  // No swing at all: the ball goes by.
  const e2 = createEngine({ bot: botById('rosnah'), rng: mulberry32(9), firstServer: BOT });
  const evs = e2.runUntil((s) => s.phase === 'dead');
  assert.ok(evs.some((ev) => ev.type === 'whiff' && ev.who === PLAYER));
  assert.equal(e2.state.match.points[BOT], 1);
});

test('the player serves with a swipe; the bot then returns it', () => {
  const e = createEngine({ bot: botById('amin'), rng: mulberry32(4), firstServer: PLAYER });
  assert.equal(e.canServe, true);
  assert.ok(e.serve({ dx: 0, dy: -0.2, ms: 150 }));
  const evs = e.runUntil((s) => s.contact?.who === BOT || s.phase === 'dead');
  assert.ok(evs.some((ev) => ev.type === 'hit' && ev.who === PLAYER && ev.serve === 'laju'));
});

test('a point takes at least a few seconds of real time (the score\'s per-second bound)', () => {
  // The quickest point: an ace. From one point's end to the next: the pause, the bot's wait or
  // the toss, and the flight.
  const { events } = play('raja', 'amin', 5);
  let last = 0, shortest = Infinity, n = 0;
  for (const ev of events) {
    n++;
    if (ev.type === 'point') {
      shortest = Math.min(shortest, ev.at - last);
      last = ev.at;
    }
  }
  assert.ok(n > 0);
  assert.ok(shortest / TIME_SCALE > 1.9 || !Number.isFinite(shortest), `shortest point ${shortest / TIME_SCALE}s`);
  assert.ok(wall(1) === TIME_SCALE);
});

test('bot shots and serves are reproducible from a seed', () => {
  const ball = { p: { x: 0.2, y: 0.95, z: -1.5 }, v: { x: 0, y: 0.5, z: -8 }, w: { x: 200, y: 0, z: 0 } };
  assert.deepEqual(botShot(botById('raja'), { ball, playerX: 0.3 }, mulberry32(1)), botShot(botById('raja'), { ball, playerX: 0.3 }, mulberry32(1)));
  assert.deepEqual(botServe(botById('kassim'), mulberry32(2)), botServe(botById('kassim'), mulberry32(2)));
});

test('for a human-like player (steady timing, picks the counter the guide shows), the ladder gets harder', () => {
  const human = {
    id: 'human', err: 1.15, reach: 3.2, react: 0.04, power: [0.35, 0.8], spin: 1, width: 0.6, smart: 0.3, vary: 0,
    mix: { high: { smash: 8, topspin: 2 }, short: { tolak: 6, topspin: 2 }, back: { loop: 5, tolak: 5 }, top: { blok: 6, potong: 3 }, any: { topspin: 7, tolak: 2 } },
    serves: { potong: 3, laju: 3, sisi: 2, biasa: 2 },
  };
  const wins = (id) => {
    let w = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const e = createEngine({ bot: botById(id), autopilot: human, rng: mulberry32(300 + seed), firstServer: seed % 2 });
      e.runUntil((s) => s.phase === 'over', 240 * 60 * 40);
      if (e.state.match.winner === PLAYER) w++;
    }
    return w;
  };
  assert.ok(wins('amin') >= 7, 'the beginner is beaten');
  const raja = wins('raja');
  assert.ok(raja >= 1 && raja <= 4, `the champion can be beaten, but rarely (${raja}/8)`);
});
