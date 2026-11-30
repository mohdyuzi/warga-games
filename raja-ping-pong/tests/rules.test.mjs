import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32 } from '../../shared/rng.js';
import { TABLE, HIT_Z, step, clone, spinVector, findContact } from '../js/physics.js';
import {
  PLAYER, BOT, STROKES, BATS, isHigh, classifyGesture, classifyServe, spinTilt, strokeBall, timingOf, reachOf,
  newRally, onHit, onBounce, onNet, onFloor, onMiss, newMatch, awardPoint, serverFor, pointFor, matchPoints,
} from '../js/rules.js';

// ---------- swipes ----------

test('a swipe up is topspin (a quick one a loop, a smash on a high ball); down a push or a chop; a tap a block', () => {
  assert.equal(classifyGesture({ dx: 0, dy: -0.12, ms: 220 }).stroke, 'topspin');
  assert.equal(classifyGesture({ dx: 0, dy: -0.25, ms: 120 }).stroke, 'loop');
  assert.equal(classifyGesture({ dx: 0, dy: -0.25, ms: 120 }, { high: true }).stroke, 'smash');
  assert.equal(classifyGesture({ dx: 0, dy: -0.12, ms: 260 }, { high: true }).stroke, 'topspin', 'a slow swing at a high ball is no smash');
  assert.equal(classifyGesture({ dx: 0, dy: 0.08, ms: 200 }).stroke, 'tolak');
  assert.equal(classifyGesture({ dx: 0, dy: 0.22, ms: 200 }).stroke, 'potong');
  assert.equal(classifyGesture({ dx: 0.01, dy: 0.01, ms: 80 }).stroke, 'blok');
  assert.equal(classifyGesture({ dx: 0.2, dy: 0.02, ms: 150 }).stroke, 'blok');
});

test('the swipe\'s angle aims: straight up the middle, 45° to a corner', () => {
  assert.equal(classifyGesture({ dx: 0, dy: -0.2, ms: 200 }).aim, 0);
  assert.ok(Math.abs(classifyGesture({ dx: 0.2, dy: -0.2, ms: 200 }).aim - 1) < 1e-9);
  assert.ok(classifyGesture({ dx: -0.08, dy: -0.2, ms: 200 }).aim < -0.4);
});

test('serves from swipes: up fast, down short backspin, sideways sidespin, a tap plain', () => {
  assert.equal(classifyServe({ dx: 0, dy: -0.2, ms: 150 }).serve, 'laju');
  assert.equal(classifyServe({ dx: 0, dy: 0.15, ms: 150 }).serve, 'potong');
  const side = classifyServe({ dx: -0.2, dy: 0.03, ms: 150 });
  assert.equal(side.serve, 'sisi');
  assert.equal(side.spinSide, -1);
  assert.equal(classifyServe({ dx: 0, dy: 0, ms: 90 }).serve, 'biasa');
});

// ---------- the counter matrix ----------

test('incoming spin tips each stroke as table tennis does', () => {
  const chop = -400, loop = 500;
  // Against a heavy chop: a drive or a block dips (into the net), a loop or a push lifts it.
  assert.ok(spinTilt('topspin', chop) < spinTilt('loop', chop));
  assert.ok(spinTilt('blok', chop) < -0.03);
  assert.ok(Math.abs(spinTilt('loop', chop)) < 0.025);
  assert.ok(Math.abs(spinTilt('tolak', chop)) < 0.02);
  // Against a heavy loop: a push pops up, a block or chop holds it down.
  assert.ok(spinTilt('tolak', loop) > 0.1);
  assert.ok(spinTilt('potong', loop) < spinTilt('tolak', loop) / 3);
  assert.ok(spinTilt('blok', loop) < spinTilt('tolak', loop) / 2);
});

/** A contact ball arriving with `top` spin, low behind the player's end. */
function incoming(top) {
  return { p: { x: 0, y: TABLE.Y + 0.16, z: HIT_Z }, v: { x: 0, y: 0.5, z: 8 }, w: spinVector(0, 1, top, 0) };
}
/** Where a struck ball first lands: 'in', 'high' (in, but sitting up to be smashed), 'net', 'long' (or wide), 'own'. */
function result(b0) {
  const b = clone(b0);
  for (let k = 0; k < 900; k++) {
    for (const e of step(b)) {
      if (e.type === 'table') {
        if (e.side !== -1) return 'own';
        const c = findContact(b0, -1);
        return c && isHigh(c.ball) ? 'high' : 'in';
      }
      if (e.type === 'net' && !e.over) return 'net';
      if (e.type === 'floor') return 'long';
    }
  }
  return 'long';
}
function rate(stroke, top, n = 60) {
  const rng = mulberry32(7);
  let good = 0;
  const outs = { net: 0, long: 0, high: 0 };
  for (let i = 0; i < n; i++) {
    const r = result(strokeBall(incoming(top), PLAYER, { stroke, power: 0.5, aim: 0 }, {}, rng).ball);
    if (r === 'in') good++; else outs[r === 'own' ? 'net' : r]++;
  }
  return { good: good / n, ...outs };
}

test('a drive into a heavy chop finds the net; a loop or push gets it back', () => {
  const drive = rate('topspin', -450), loop = rate('loop', -450), push = rate('tolak', -450);
  assert.ok(drive.good < 0.5, `drive ${JSON.stringify(drive)}`);
  assert.ok(drive.net > drive.long, 'its misses are in the net');
  assert.ok(loop.good > 0.8, `loop ${JSON.stringify(loop)}`);
  assert.ok(push.good > 0.85, `push ${JSON.stringify(push)}`);
});

test('a push against a heavy loop flies long or sits up to be smashed; a block or chop keeps it down', () => {
  const push = rate('tolak', 650), block = rate('blok', 650), chop = rate('potong', 650);
  assert.ok(push.good < 0.5 && push.long + push.high > push.net, `push ${JSON.stringify(push)}`);
  assert.ok(block.good > 0.65, `block ${JSON.stringify(block)}`);
  assert.ok(chop.good > 0.65, `chop ${JSON.stringify(chop)}`);
});

test('a smash needs a high ball', () => {
  const rng = mulberry32(3);
  let high = 0, low = 0;
  for (let i = 0; i < 60; i++) {
    const h = { p: { x: 0, y: TABLE.Y + 0.45, z: TABLE.L - 0.2 }, v: { x: 0, y: 0, z: 2 }, w: { x: 0, y: 0, z: 0 } };
    if (result(strokeBall(h, PLAYER, { stroke: 'smash', power: 0.6 }, {}, rng).ball) === 'in') high++;
    if (result(strokeBall(incoming(0), PLAYER, { stroke: 'smash', power: 0.6 }, {}, rng).ball) === 'in') low++;
  }
  assert.ok(high > 45, `high ${high}`);
  assert.ok(low < high / 2, `low ${low}`);
});

test('good timing and steady bats miss less', () => {
  const spread = (opts) => {
    const rng = mulberry32(11);
    let s = 0;
    for (let i = 0; i < 40; i++) s += strokeBall(incoming(200), PLAYER, { stroke: 'topspin', power: 0.5 }, opts, rng).sigma;
    return s / 40;
  };
  assert.ok(spread({ errMul: timingOf(0).errMul }) < spread({ errMul: timingOf(-0.3).errMul }));
  assert.ok(spread({ bat: BATS.find((b) => b.id === 'benteng') }) < spread({ bat: BATS.find((b) => b.id === 'karbon') }));
});

test('timing grades and reach', () => {
  assert.equal(timingOf(0.02).grade, 'perfect');
  assert.equal(timingOf(-0.15).grade, 'good');
  assert.equal(timingOf(-0.3).grade, 'early');
  assert.equal(timingOf(0.04).grade, 'perfect');
  assert.equal(timingOf(0.11).grade, 'late');
  assert.equal(timingOf(-0.6).label, 'Terlalu awal');
  assert.equal(timingOf(0.2).grade, 'miss');
  assert.equal(reachOf(0.2, 0.5, 2).errMul, 1);
  assert.ok(reachOf(1.2, 0.3, 2).errMul > 1.5);
  assert.equal(reachOf(1.4, 0.25, 1.5, 0.1, true).miss, true);
});

test('bats are trade-offs: none is better in every way, except the prizes for the last two bots', () => {
  const prize = ['emas', 'raja'];
  for (const a of BATS) {
    for (const b of BATS) {
      if (a === b || prize.includes(b.id)) continue;
      const better = b.speed >= a.speed && b.spin >= a.spin && b.control <= a.control;
      assert.ok(!better || (b.speed === a.speed && b.spin === a.spin && b.control === a.control), `${b.id} beats ${a.id} everywhere`);
    }
  }
  assert.equal(new Set(BATS.map((b) => b.id)).size, BATS.length);
});

// ---------- the umpire ----------

test('a serve must bounce on the server\'s half, then the receiver\'s', () => {
  let r = onHit(newRally(PLAYER), PLAYER);
  onBounce(r, 1);
  onBounce(r, -1);
  assert.equal(r.over, false);
  onBounce(r, -1); // not returned
  assert.deepEqual([r.over, r.winner], [true, PLAYER]);
  r = onHit(newRally(PLAYER), PLAYER);
  onBounce(r, -1); // straight over: fault
  assert.equal(r.winner, BOT);
  r = onHit(newRally(BOT), BOT);
  onBounce(r, -1);
  onNet(r);
  onBounce(r, 1); // touched the net, landed good: a let
  assert.ok(r.over && r.let && r.winner === null);
});

test('in a rally: one bounce on the far side, then the other must hit; double bounce or own side loses', () => {
  let r = onHit(newRally(PLAYER), PLAYER);
  onBounce(r, 1); onBounce(r, -1);
  onHit(r, BOT);
  onBounce(r, -1); // the bot's return lands on its own half
  assert.equal(r.winner, PLAYER);
  r = onHit(newRally(PLAYER), PLAYER);
  onBounce(r, 1); onBounce(r, -1); onHit(r, BOT); onBounce(r, 1); onHit(r, PLAYER);
  onFloor(r); // the player's shot went out
  assert.equal(r.winner, BOT);
  r = onHit(newRally(BOT), BOT);
  onBounce(r, -1); onBounce(r, 1);
  onMiss(r);
  assert.equal(r.winner, BOT);
});

// ---------- the score ----------

test('games to 11 by two, serve every two points and every point from 10–10', () => {
  const m = newMatch({ bestOf: 1, firstServer: PLAYER });
  const servers = [];
  for (let i = 0; i < 20; i++) { servers.push(m.server); awardPoint(m, i % 2 ? BOT : PLAYER); }
  assert.deepEqual(servers.slice(0, 6), [PLAYER, PLAYER, BOT, BOT, PLAYER, PLAYER]);
  assert.deepEqual(m.points, [10, 10]);
  assert.equal(pointFor(m, PLAYER), null);
  const deuce = [];
  for (const w of [PLAYER, BOT, PLAYER]) { deuce.push(m.server); awardPoint(m, w); }
  assert.deepEqual(deuce, [PLAYER, BOT, PLAYER]);
  assert.equal(pointFor(m, PLAYER), 'match');
  awardPoint(m, PLAYER);
  assert.ok(m.over);
  assert.equal(m.winner, PLAYER);
  assert.deepEqual(m.log, [[13, 11]]);
});

test('a best of three: two games, the first server swaps each game', () => {
  const m = newMatch({ bestOf: 3, firstServer: BOT });
  for (let i = 0; i < 11; i++) awardPoint(m, PLAYER);
  assert.deepEqual(m.games, [1, 0]);
  assert.equal(m.over, false);
  assert.equal(serverFor(m), PLAYER, 'game 2 opens with the other server');
  assert.equal(pointFor(m, PLAYER), null);
  for (let i = 0; i < 10; i++) awardPoint(m, PLAYER);
  assert.equal(pointFor(m, PLAYER), 'match');
  awardPoint(m, PLAYER);
  assert.ok(m.over);
});

test('only a win scores: the bot\'s maximum, less up to half for the points it took', () => {
  const m = newMatch();
  for (let i = 0; i < 11; i++) awardPoint(m, PLAYER);
  assert.equal(matchPoints(m, 1000), 1000);
  const close = newMatch();
  for (let i = 0; i < 10; i++) { awardPoint(close, PLAYER); awardPoint(close, BOT); }
  awardPoint(close, PLAYER); awardPoint(close, PLAYER);
  assert.equal(matchPoints(close, 400), Math.round(400 * (1 - 0.5 * 10 / 12)));
  const lost = newMatch();
  for (let i = 0; i < 11; i++) awardPoint(lost, BOT);
  assert.equal(matchPoints(lost, 1000), 0);
  const three = newMatch({ bestOf: 3 });
  for (let i = 0; i < 22; i++) awardPoint(three, PLAYER);
  assert.equal(matchPoints(three, 1000), 1500, 'the most a match can earn');
});

test('a stroke from the player always aims at the bot\'s half', () => {
  const rng = mulberry32(5);
  for (const stroke of Object.keys(STROKES)) {
    const contact = stroke === 'smash' ? { p: { x: 0, y: TABLE.Y + 0.45, z: TABLE.L - 0.2 }, v: { x: 0, y: 0, z: 2 }, w: { x: 0, y: 0, z: 0 } } : incoming(0);
    const { plan } = strokeBall(contact, PLAYER, { stroke, power: 0.5, aim: 0.5 }, {}, rng);
    assert.ok(plan.land.z < 0 && plan.land.z > -TABLE.L, `${stroke} lands at ${plan.land.z}`);
  }
  const { plan } = strokeBall({ p: { x: 0, y: TABLE.Y + 0.16, z: -HIT_Z }, v: { x: 0, y: 0.5, z: -8 }, w: { x: 0, y: 0, z: 0 } }, BOT, { stroke: 'topspin', power: 0.5, target: { x: 0.3, depth: 1 } }, {}, rng);
  assert.ok(Math.abs(plan.land.z - 1) < 0.08);
  assert.ok(findContact(plan.ball, 1));
});

test('bats are drawn at their real size and shape: blade about 150 × 158 mm, handle 100 mm, 24–35 mm wide', async () => {
  const { BATS, BLADE_SIZE, HANDLE, bladePoints, handleProfile } = await import('../js/rules.js');
  for (const shape of Object.keys(BLADE_SIZE)) {
    const pts = bladePoints(shape);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    assert.ok(w > 0.144 && w < 0.16, `${shape} width ${w}`);
    assert.ok(h > 0.153 && h < 0.167, `${shape} height ${h}`);
    assert.ok(h > w - 0.001, `${shape}: a blade is a little taller than wide (or square)`);
    // Narrower at the base than at its widest (the throat).
    const low = Math.max(...pts.filter((p) => p[1] < -h * 0.4).map((p) => Math.abs(p[0])));
    assert.ok(low < w / 2 * 0.9, `${shape}: narrows towards the handle`);
  }
  assert.equal(HANDLE.length, 0.1);
  for (const grip of ['straight', 'flared', 'shaped']) {
    const prof = handleProfile(grip);
    for (const [r] of prof) assert.ok(r * 2 >= 0.024 && r * 2 <= 0.035, `${grip}: ${r * 2}`);
    if (grip === 'flared') assert.ok(prof.at(-1)[0] > prof[0][0] + 0.004, 'a flared handle widens to its end');
  }
  // Variants stay close to the standard: a few millimetres, not a different object.
  for (const [w, h] of Object.values(BLADE_SIZE)) assert.ok(Math.abs(w - 0.15) <= 0.008 && Math.abs(h - 0.158) <= 0.008);
  for (const b of BATS) assert.ok(BLADE_SIZE[b.shape] && ['straight', 'flared', 'shaped'].includes(b.grip), b.id);
});
