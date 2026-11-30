import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MUST_HAVE, RECALL, TOTAL, SECONDS, PER_DOMAIN, MIN_ANSWER_S, MAX_POINTS, BONUS_FROM, makeTest, dailySeed, answerOf, isRight, normalise,
  pointsFor, iqEstimate, rankFor, shareBelow, score, MEAN_CORRECT, IQ_MIN, IQ_MAX,
} from '../js/rules.js';

test('a test: 20 questions, 2-3-3-3-3-2-2-2 by domain, no pattern twice, the same for the same seed', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const t = makeTest(seed);
    assert.equal(t.length, TOTAL);
    const count = PER_DOMAIN.map(() => 0);
    for (const q of t) count[q.domain] += 1;
    assert.deepEqual(count, PER_DOMAIN);
    assert.equal(new Set(t.map((q) => q.pattern)).size, TOTAL, 'no pattern repeats');
  }
  assert.deepEqual(makeTest(dailySeed('2026-11-30')), makeTest(dailySeed('2026-11-30')));
  assert.notDeepEqual(makeTest(dailySeed('2026-11-30')).map((q) => q.pattern), makeTest(dailySeed('2026-12-01')).map((q) => q.pattern));
});

test('answers are checked for every kind of question', () => {
  const choice = { kind: 'choice', answer: 'Nenek' };
  assert.ok(isRight(choice, answerOf(choice, 'Nenek')));
  assert.ok(!isRight(choice, answerOf(choice, 'Ibu')));
  const input = { kind: 'input', answer: '4821' };
  assert.ok(isRight(input, answerOf(input, ' 48 21 ')));
  const letters = { kind: 'input', answer: 'UTSB' };
  assert.ok(isRight(letters, answerOf(letters, 'u t s b')));
  assert.equal(answerOf(input, '   '), null, 'blank is not an answer');
  const cells = { kind: 'cells', answer: '2,5,11' };
  assert.ok(isRight(cells, answerOf(cells, [11, 2, 5])), 'any order');
  const seq = { kind: 'sequence', answer: '1432' };
  assert.ok(isRight(seq, answerOf(seq, [1, 4, 3, 2])));
  assert.ok(!isRight(seq, answerOf(seq, [1, 4, 2, 3])));
  const search = { kind: 'search', answer: '17' };
  assert.ok(isRight(search, answerOf(search, 17)));
  assert.ok(!isRight(choice, null), 'skipped');
  assert.equal(normalise('a b\tc'), 'ABC');
});

test('points: 10 a correct answer, a time bonus only from 14 correct, never over 220 (arked.sql)', () => {
  assert.equal(pointsFor(0, SECONDS), 0);
  assert.equal(pointsFor(13, SECONDS), 130, 'no bonus below 14');
  assert.equal(pointsFor(BONUS_FROM, 300), 150);
  assert.equal(pointsFor(20, SECONDS), MAX_POINTS);
  assert.equal(MAX_POINTS, 220);
  for (let c = 0; c <= TOTAL; c++) for (let left = 0; left <= SECONDS; left += 7) assert.ok(pointsFor(c, left) <= MAX_POINTS);
});

test('points a second stay under 30 (arked.sql): every answer takes at least 0.6 s', () => {
  for (let c = 1; c <= TOTAL; c++) {
    const seconds = Math.max(1, Math.ceil(c * MIN_ANSWER_S));
    assert.ok(pointsFor(c, SECONDS - seconds) / seconds <= 30, `${c} correct in ${seconds} s`);
  }
});

test('the IQ estimate: 100 for a typical score, the usual scale, and its percentile agrees', () => {
  assert.equal(iqEstimate(MEAN_CORRECT, 0), 100, 'a typical score is 100');
  let last = 0;
  for (let c = 0; c <= TOTAL; c++) {
    const iq = iqEstimate(c, 0);
    assert.ok(iq >= IQ_MIN && iq <= IQ_MAX);
    assert.ok(iq >= last, 'more right, never lower');
    last = iq;
  }
  assert.equal(iqEstimate(0, SECONDS), IQ_MIN);
  assert.ok(iqEstimate(16, 0) > 115 && iqEstimate(16, 0) < 120, 'one SD above: about 117');
  assert.ok(iqEstimate(TOTAL, SECONDS) > iqEstimate(TOTAL, 0), 'time left counts a little at the top');
  assert.ok(iqEstimate(13, SECONDS) === iqEstimate(13, 0), 'but not below 14 right');
  // The normal curve: 100 is the middle, 115 about 84%, 130 about 98%.
  assert.ok(Math.abs(shareBelow(100) - 0.5) < 0.001);
  assert.ok(Math.abs(shareBelow(115) - 0.841) < 0.002);
  assert.ok(Math.abs(shareBelow(130) - 0.977) < 0.002);
  assert.equal(rankFor(115).percentile, 'Lebih tinggi daripada sekitar 84% orang');
  assert.equal(rankFor(100).rank, 'Penaakul Seimbang');
  assert.equal(rankFor(131).rank, 'Genius Kampus');
});

test('score: counts by domain, skips are wrong', () => {
  const t = makeTest(7);
  const answers = t.map((q, i) => (i % 2 ? null : q.kind === 'input' ? q.answer.toLowerCase() : q.answer));
  const s = score(t, answers, 120);
  assert.equal(s.correct, 10);
  assert.equal(s.answered, 10);
  assert.equal(s.byDomain.reduce((n, d) => n + d.total, 0), TOTAL);
  assert.equal(s.byDomain.reduce((n, d) => n + d.right, 0), 10);
  assert.equal(s.points, 100);
});

test('the third memory question is any of the other memory tasks, each about as often', () => {
  const count = {};
  const N = 3000;
  for (let seed = 1; seed <= N; seed++) {
    const memory = makeTest(seed).filter((q) => q.domain === 3).map((q) => q.pattern);
    assert.equal(memory.length, 3);
    assert.ok(memory.includes(RECALL) && memory.includes(MUST_HAVE));
    const other = memory.find((n) => n !== RECALL && n !== MUST_HAVE);
    count[other] = (count[other] ?? 0) + 1;
  }
  const kinds = Object.keys(count);
  assert.equal(kinds.length, 9, kinds.join(', '));
  for (const k of kinds) assert.ok(count[k] / N > 0.08 && count[k] / N < 0.15, `${k}: ${count[k]} of ${N}`);
});

test('every test asks for the digit at a position', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    assert.ok(makeTest(seed).some((q) => q.pattern === MUST_HAVE), `seed ${seed}`);
  }
});

test('every test has the word to remember, asked at question 19 or 20, and only there', () => {
  const at = new Set();
  for (let seed = 1; seed <= 2000; seed++) {
    const t = makeTest(seed);
    const i = t.findIndex((q) => q.pattern === RECALL);
    assert.ok(i === TOTAL - 2 || i === TOTAL - 1, `seed ${seed}: at ${i + 1}`);
    assert.equal(t.filter((q) => q.remember).length, 1);
    assert.equal(t[i].answer, t[i].remember);
    at.add(i);
  }
  assert.equal(at.size, 2, 'sometimes 19, sometimes 20');
});
