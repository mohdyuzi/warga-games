import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TABLE, NET, STEP, step, bounce, clone, spinOf, spinVector, findContact, planShot, planServe, perturb, HIT_Z,
} from '../js/physics.js';

const ball = (p, v = { x: 0, y: 0, z: 0 }, w = { x: 0, y: 0, z: 0 }) => ({ p: { ...p }, v: { ...v }, w: { ...w } });

/** Flies a ball until the floor (or `maxT`), returning its events with their times. */
function flight(b0, maxT = 3) {
  const b = clone(b0), out = [];
  let t = 0;
  while (t < maxT) {
    const ev = step(b);
    t += STEP;
    for (const e of ev) out.push({ ...e, t });
    if (ev.some((e) => e.type === 'floor')) break;
  }
  return out;
}

test('a dropped ball bounces back to about three-quarters of its height', () => {
  const b = ball({ x: 0, y: TABLE.Y + 0.3, z: 0.6 });
  let bounced = 0, top = 0;
  for (let k = 0; k < 600 && bounced < 2; k++) {
    if (step(b).some((e) => e.type === 'table')) bounced++;
    if (bounced === 1) top = Math.max(top, b.p.y);
  }
  const ratio = (top - TABLE.Y - 0.02) / 0.28;
  assert.ok(ratio > 0.7 && ratio < 0.85, `rebound ${ratio}`);
});

test('topspin kicks forward and low off the table; backspin checks', () => {
  const v = { x: 0, y: -3, z: -8 };
  const plain = { p: { x: 0, y: TABLE.Y + 0.02, z: -0.5 }, v: { ...v }, w: { x: 0, y: 0, z: 0 } };
  const top = { ...clone(plain), w: spinVector(0, -1, 600, 0) };
  const back = { ...clone(plain), w: spinVector(0, -1, -600, 0) };
  for (const b of [plain, top, back]) bounce(b);
  assert.ok(top.v.z < plain.v.z, 'topspin leaves faster (more negative z)');
  assert.ok(back.v.z >= plain.v.z - 1e-9, 'backspin never leaves faster');
  // A shallow ball: backspin grips and checks it more than a plain one.
  const low = { p: { x: 0, y: TABLE.Y + 0.02, z: -0.5 }, v: { x: 0, y: -0.8, z: -5 }, w: { x: 0, y: 0, z: 0 } };
  const lowBack = { ...clone(low), w: spinVector(0, -1, -300, 0) };
  bounce(low);
  bounce(lowBack);
  assert.ok(lowBack.v.z >= low.v.z - 1e-9);
  assert.ok(spinOf(top).top < 600 && spinOf(back).top > -600, 'friction eats into the spin');
});

test('in the air topspin dips and backspin floats (Magnus)', () => {
  const from = { x: 0, y: TABLE.Y + 0.2, z: HIT_Z };
  const v = { x: 0, y: 1.2, z: -9 };
  const land = (top) => flight(ball(from, v, spinVector(0, -1, top, 0))).find((e) => e.type === 'table' || e.type === 'floor');
  const flat = land(0), dip = land(500), float = land(-400);
  assert.ok(dip.z > flat.z, 'topspin lands shorter');
  assert.ok(float.type === 'floor' || float.z < flat.z, 'backspin carries further');
});

test('the net stops a low ball, even a smash (no tunnelling), and lets a high one over', () => {
  const low = flight(ball({ x: 0, y: TABLE.Y + 0.08, z: 1.2 }, { x: 0, y: 0, z: -25 }));
  assert.equal(low[0].type, 'net');
  assert.ok(!low.some((e) => e.type === 'table' && e.side === -1), 'never reaches the far side');
  const high = flight(ball({ x: 0, y: TABLE.Y + 0.3, z: 1.2 }, { x: 0, y: 0.5, z: -8 }));
  assert.ok(!high.some((e) => e.type === 'net'));
  assert.ok(high.some((e) => e.type === 'table' && e.side === -1));
});

test('a ball skimming the tape trickles over or drops back', () => {
  const over = flight(ball({ x: 0, y: NET.top + 0.012, z: 0.03 }, { x: 0, y: 0, z: -4 }));
  assert.ok(over[0].type === 'net' && over[0].over);
  assert.ok(over.some((e) => e.type === 'table' && e.side === -1), 'lands on the far side');
  const back = flight(ball({ x: 0, y: NET.top - 0.004, z: 0.03 }, { x: 0, y: 0, z: -4 }));
  assert.ok(back[0].type === 'net' && !back[0].over);
  assert.ok(back.some((e) => e.type === 'table' && e.side === 1), 'drops on the hitter\'s side');
});

test('planShot lands drives, loops, chops and smashes where aimed', () => {
  const from = { x: 0.2, y: TABLE.Y + 0.18, z: HIT_Z };
  const shots = [
    { speed: 11, top: 250, target: { x: -0.45, z: -1 } },
    { speed: 12, top: 600, target: { x: 0.4, z: -1.05 } },
    { speed: 7.5, top: -400, target: { x: 0, z: -1.05 } },
    { speed: 5.5, top: -200, target: { x: -0.3, z: -0.5 } },
  ];
  for (const s of shots) {
    const plan = planShot(from, { ...s, netMargin: 0.04 });
    assert.ok(plan.ok, JSON.stringify(s));
    const first = flight(plan.ball).find((e) => e.type === 'table' || e.type === 'net' || e.type === 'floor');
    assert.equal(first.type, 'table', JSON.stringify(s));
    assert.ok(Math.hypot(first.x - s.target.x, first.z - s.target.z) < 0.06, `${JSON.stringify(s)} landed ${first.x},${first.z}`);
  }
  const smash = planShot({ x: 0, y: TABLE.Y + 0.42, z: TABLE.L - 0.2 }, { speed: 18, top: 60, target: { x: 0.5, z: -0.9 }, netMargin: 0.03 });
  assert.ok(smash.ok);
  assert.ok(smash.ball.v.y < 0, 'a smash goes down');
});

test('planShot can\'t keep a hard hit on the table from a low ball: it goes long, not in', () => {
  const plan = planShot({ x: 0, y: TABLE.Y + 0.06, z: HIT_Z + 0.3 }, { speed: 24, top: 0, target: { x: 0, z: -0.5 }, minSpeed: 22, netMargin: 0.03 });
  assert.equal(plan.ok, false);
  const first = flight(plan.ball).find((e) => e.type !== 'net');
  assert.ok(first.type === 'floor' || (first.type === 'table' && first.z < -0.9));
});

test('serves bounce on the server\'s half first, then where aimed across the net', () => {
  for (const [top, side, depth] of [[140, 0, 1], [-340, 0, 0.45], [280, 0, 1.15], [-70, 400, 0.9]]) {
    const from = { x: 0.2, y: TABLE.Y + 0.17, z: TABLE.L + 0.1 };
    const { ball: b, ok } = planServe(from, { target: { x: -0.3, z: -depth }, top, side, first: 0.3 });
    assert.ok(ok, `${top}/${side}`);
    const tables = flight(b).filter((e) => e.type === 'table');
    assert.equal(tables[0].side, 1);
    assert.equal(tables[1].side, -1);
    assert.ok(Math.abs(-tables[1].z - depth) < 0.2, `depth ${tables[1].z}`);
  }
});

test('findContact: after the bounce on the receiver\'s side, never for a ball going out', () => {
  const plan = planShot({ x: 0, y: TABLE.Y + 0.2, z: -HIT_Z }, { speed: 10, top: 250, target: { x: 0.2, z: 1 } });
  const c = findContact(plan.ball, 1);
  assert.ok(c && c.bounce.z > 0, 'taken after it bounced on the player\'s half');
  assert.ok(c.t > c.bounce.t);
  const out = perturb(plan.ball, { dTheta: 0.2 }); // far too high: lands beyond the end
  assert.equal(findContact(out, 1), null);
  // A high bounce is taken at its top.
  const lob = planShot({ x: 0, y: TABLE.Y + 0.2, z: -HIT_Z }, { speed: 7, top: 100, target: { x: 0, z: 0.7 }, netMargin: 0.5 });
  const top = findContact(lob.ball, 1);
  assert.ok(top.ball.p.y - TABLE.Y > 0.3 && Math.abs(top.ball.v.y) < 0.2, 'at the peak');
});

test('perturb keeps the speed and turns the spin with the heading', () => {
  const b = ball({ x: 0, y: 1, z: 1 }, { x: 0, y: 1, z: -10 }, spinVector(0, -1, 300, 0));
  const turned = perturb(b, { dPhi: 0.2, dTheta: 0.05 });
  assert.ok(Math.abs(Math.hypot(turned.v.x, turned.v.y, turned.v.z) - Math.hypot(1, 10)) < 1e-9);
  assert.ok(Math.abs(spinOf(turned).top - 300) < 1, 'still pure topspin along its new path');
});
