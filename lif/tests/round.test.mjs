import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, tap, DT, WALK_IN } from '../js/rules.js';
import {
  usesDailyTry, dailyUnderWay, recordsOnLeave, milestone, passesBest, teachHint, MILESTONE,
} from '../js/round.js';

const round = (over = {}) => ({ daily: true, phase: 'ready', g: { over: false, score: 0 }, ...over });

test('Cabaran Harian: the try is used when the doors open, not on the start card', () => {
  assert.equal(usesDailyTry(round(), 'ready'), true);
  assert.equal(usesDailyTry(round(), 'paused'), false, 'Sambung after Rehat uses nothing new');
  assert.equal(usesDailyTry(round({ daily: false }), 'ready'), false);
});

test('Cabaran Harian: on its card, leaving is free; once started, it asks and counts', () => {
  const card = round();
  assert.equal(dailyUnderWay(card), false);
  assert.equal(recordsOnLeave(card), false);
  for (const phase of ['running', 'paused']) {
    assert.equal(dailyUnderWay(round({ phase })), true);
    assert.equal(recordsOnLeave(round({ phase })), true);
  }
  // Ended: nothing to ask, and the result is kept.
  const ended = round({ phase: 'over', g: { over: true, score: 40 } });
  assert.equal(dailyUnderWay(ended), false);
  assert.equal(recordsOnLeave(ended), true);
});

test('Main Bebas is recorded on leaving only with points', () => {
  assert.equal(recordsOnLeave(round({ daily: false, phase: 'running' })), false);
  assert.equal(recordsOnLeave(round({ daily: false, phase: 'paused', g: { over: false, score: 12 } })), true);
  assert.equal(dailyUnderWay(round({ daily: false, phase: 'running' })), false);
});

test('a cheer every 25 people delivered, once each', () => {
  assert.equal(milestone(0, 0), 0);
  assert.equal(milestone(23, 24), 0);
  assert.equal(milestone(24, MILESTONE), MILESTONE);
  assert.equal(milestone(25, 26), 0);
  assert.equal(milestone(48, 51), 50, 'two at once still reach 50');
});

test('passing the best score cheers once, and only if there is a best', () => {
  assert.equal(passesBest(0, 0, 50), false, 'first round: nothing to beat');
  assert.equal(passesBest(100, 90, 110), true);
  assert.equal(passesBest(100, 100, 101), true);
  assert.equal(passesBest(100, 110, 130), false, 'already past it');
  assert.equal(passesBest(100, 60, 100), false, 'level is not past');
});

test('the first-round hint points at a waiting person, then where the rider is going', () => {
  const g = createGame({ seed: 1 });
  g.spawner = { peek: () => Infinity, next: () => null };
  g.items = { peek: () => Infinity, next: () => null };
  assert.equal(teachHint(g), -1, 'nobody about: no hint');
  g.people.push({ id: 1, kind: 'pelajar', from: 3, to: 5, at: 0, wait: 2, ride: 0, state: 'waiting' });
  assert.equal(teachHint(g), 3);
  tap(g, 3);
  assert.equal(teachHint(g), -1, 'a stop is queued: no hint');
  for (let i = 0; i < 20 / DT && !g.people.some((p) => p.state === 'riding'); i++) step(g);
  assert.ok(g.people.some((p) => p.state === 'riding'), 'they got on');
  // Once the doors have done their part and no stop is queued, point where they go.
  g.stops = [];
  assert.equal(teachHint(g), 5);
});

test('no hint while someone at the lift\'s own floor can walk straight in', () => {
  const g = createGame({ seed: 1 });
  g.people.push({ id: 1, kind: 'pelajar', from: g.lift.at, to: 4, at: 0, wait: WALK_IN, ride: 0, state: 'waiting' });
  assert.equal(teachHint(g), -1);
});
