import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLevel, createAttempt, step, solidAt, levelPoints, H, CRACK_NEAR, CRACK_TIME, DT, SIZES } from '../js/road.js';
import { buildGround, rollTraps, pickTrick, sectionAt, family, groupOf, tricksOf, tricksFor, LEVEL_COUNT, CHECKPOINT_FROM } from '../js/gen.js';
import { mulberry32 } from '../../shared/rng.js';

const AIR = '....................';
const FLAT = {
  name: 'Ujian',
  map: [AIR, AIR, AIR, AIR, AIR, AIR, AIR, AIR, AIR, '.S................E.', '####################', '####################'],
};

const clone = (s) => ({
  ...s,
  grid: s.grid.map((r) => [...r]),
  exit: { ...s.exit },
  traps: s.traps.map((t) => ({ ...t })),
  cracks: s.cracks.map((c) => ({ ...c })),
  hazards: s.hazards.map((h) => ({ ...h })),
  debris: [],
  fallen: [],
});

/**
 * Searches for inputs that finish the level: every 0.1 s pick run left/right/stand and jump or
 * not, best-first toward the house. Returns the seconds it took, or null if it found no way.
 */
function solve(level, maxNodes = 250000) {
  const ACTIONS = [];
  for (const dir of [1, 0, -1]) for (const jump of [false, true]) ACTIONS.push({ dir, jump });
  const heap = [];
  // Head for the house, unless a key must be fetched or a closed gate's switch pressed first.
  const goal = (st) => {
    if (st.key) return st.key;
    const sw = st.traps.find((t) => t.def.type === 'suis' && !t.done && st.traps.some((o) => o.def.id === t.def.needs && o.done));
    if (sw) return { x: sw.def.x - 0.5, y: 9 };
    return st.exit;
  };
  const cost = (n) => {
    const g = goal(n.s);
    return Math.abs(n.s.x - g.x) + Math.abs(n.s.y - g.y) * 1.5 + n.s.t * 1.2 + (n.s.key ? 40 : 0);
  };
  const push = (n) => {
    n.c = cost(n);
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].c <= heap[i].c) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].c < heap[m].c) m = l;
        if (r < heap.length && heap[r].c < heap[m].c) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  push({ s: createAttempt(level), prevJump: false });
  const seen = new Set();
  let nodes = 0;
  while (heap.length && nodes < maxNodes) {
    const node = pop();
    nodes++;
    for (const a of ACTIONS) {
      const s = clone(node.s);
      let prev = node.prevJump;
      for (let k = 0; k < 6; k++) {
        step(s, { left: a.dir < 0, right: a.dir > 0, jump: a.jump, jumpPressed: a.jump && !prev });
        prev = a.jump;
        if (s.dead || s.won) break;
      }
      if (s.won) return s.t;
      if (s.dead || s.t > 150) continue;
      const flags = [...s.traps.map((t) => (t.done ? 2 : t.setAt != null ? 1 : 0)), ...s.cracks.map((c) => (c.fallen ? 2 : c.timer != null ? 1 : 0))].join('');
      // Only things that move or blink make the time matter (a sagging wire just stays put).
      const moving = s.hazards.some((h) => h.kind !== 'wayar') ? `|${Math.round(s.t * 5)}` : '';
      const key = `${Math.round(s.x * 6)},${Math.round(s.y * 6)},${Math.round(s.vy / 3)},${s.ground},${prev},${flags},${s.exit.x},${Math.ceil(s.dizzy * 5)},${s.locked}${moving}`;
      if (seen.has(key)) continue;
      seen.add(key);
      push({ s, prevJump: prev });
    }
  }
  return null;
}

test('running: the player stands on the road, runs, and stops at the ends', () => {
  const s = createAttempt(parseLevel(FLAT));
  for (let i = 0; i < 30; i++) step(s, {});
  assert.ok(s.ground);
  const y0 = s.y;
  for (let i = 0; i < 30; i++) step(s, { left: true });
  assert.ok(s.x >= 0 && s.x < 0.01, 'stopped at the left end');
  assert.equal(s.y, y0);
  for (let i = 0; i < 30; i++) step(s, { right: true });
  assert.ok(s.x > 2);
});

test('jumping: about three tiles high when held, lower when tapped, and only from the ground', () => {
  const peak = (hold) => {
    const s = createAttempt(parseLevel(FLAT));
    step(s, {});
    const y0 = s.y;
    let top = y0;
    for (let i = 0; i < 60; i++) {
      step(s, { jump: hold || i === 0, jumpPressed: i === 0 });
      top = Math.min(top, s.y);
    }
    return y0 - top;
  };
  const held = peak(true);
  const tapped = peak(false);
  assert.ok(held > 2.7 && held < 3.3, `held ${held}`);
  assert.ok(tapped > 1.4 && tapped < held - 0.5, `tapped ${tapped}`);
});

test('traps: a hole opens, nails pop, a lorry comes, a tree falls into a log; the house wins', () => {
  const level = parseLevel({ ...FLAT, traps: [{ type: 'runtuh', at: [3, 4], tiles: [[6, 10], [6, 11]] }] });
  const s = createAttempt(level);
  let died = null;
  for (let i = 0; i < 300 && !died; i++) for (const e of step(s, { right: true })) if (e.type === 'die') died = e.cause;
  assert.equal(died, 'lubang');
  assert.equal(createAttempt(level).grid[10][6], '#', 'a new attempt has the road back');

  const tree = createAttempt(parseLevel({ ...FLAT, traps: [{ type: 'pokok', at: [0, 30], x: 10, row: 9 }] }));
  for (let i = 0; i < 40; i++) step(tree, {});
  assert.deepEqual([tree.grid[9][10], tree.grid[9][11], tree.grid[9][12]], ['L', 'L', 'L']);
  assert.ok(solidAt(tree, 11, 9));

  const lorry = createAttempt(parseLevel({ ...FLAT, traps: [{ type: 'lori', at: [0, 30], row: 9, from: 'right', speed: 14 }] }));
  let hitBy = null;
  for (let i = 0; i < 120 && !hitBy; i++) for (const e of step(lorry, {})) if (e.type === 'die') hitBy = e.cause;
  assert.equal(hitBy, 'lori', 'standing still, the lorry gets you');

  const w = createAttempt(parseLevel(FLAT));
  w.x = 17.6;
  assert.ok(step(w, {}).some((e) => e.type === 'win'));
});

test('level n has 2n tricks, gets longer, and every trap points inside the map', () => {
  let lastW = 0;
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const ground = buildGround(n, mulberry32(n));
    assert.equal(ground.sections.length, tricksFor(n));
    assert.ok(ground.w > lastW);
    lastW = ground.w;
    const level = parseLevel(rollTraps(ground, mulberry32(n * 31)));
    assert.equal(level.grid.length, H);
    const main = level.traps.filter((t) => t.type !== 'pintu').length;
    assert.ok(main >= tricksFor(n), `level ${n}: ${main} tricks`);
    for (const t of level.traps) for (const [x, y] of t.tiles ?? []) assert.ok(x >= 0 && x < level.w && y >= 0 && y < H);
  }
  assert.deepEqual([1, 2, 3, 10].map(tricksFor), [2, 4, 6, 20]);
});

test('after a death the tricks are rolled again: different ones, on the same ground', () => {
  const ground = buildGround(3, mulberry32(7));
  const rng = mulberry32(8);
  const first = rollTraps(ground, rng);
  const second = rollTraps(ground, rng);
  assert.deepEqual(first.map, second.map);
  assert.notDeepEqual(first.kinds, second.kinds);
  // Over many rolls, every kind of trick turns up.
  const kinds = new Set();
  for (let i = 0; i < 200; i++) for (const k of rollTraps(buildGround(5, mulberry32(i)), mulberry32(i + 99)).kinds) kinds.add(k);
  assert.ok(kinds.size >= 23, `${kinds.size} kinds`);
});

// A quick check that the early levels can be finished (the later ones are left to the players).
// The trip back for a locked house's key is left out of the search; its spot is checked instead.
for (let n = 1; n <= 2; n++) {
  test(`level ${n}: a random road and tricks can be finished, and a key lies where it can be reached`, () => {
    const def = rollTraps(buildGround(n, mulberry32(1000 * n)), mulberry32(77 * n));
    const level = parseLevel({ ...def, traps: def.traps.filter((t) => t.type !== 'kunci') });
    assert.ok(solve(level) != null, `no way through (${def.kinds.join(', ')})`);
  });
}

test('a locked house: its key sits on open road, bridge or hilltop, 14 to 35 tiles back', () => {
  let keys = 0;
  for (let i = 0; i < 200; i++) {
    const def = rollTraps(buildGround(3, mulberry32(i)), mulberry32(i + 500));
    const lock = def.traps.find((t) => t.type === 'kunci');
    if (!lock) continue;
    keys++;
    const [x, y] = lock.key;
    const level = parseLevel(def);
    assert.equal(level.grid[y][x], '.');
    assert.ok('#HB'.includes(level.grid[y + 1][x]), `the key at ${x},${y} rests on road`);
    assert.ok(level.w - 35 <= x && x <= level.w - 14);
  }
  assert.ok(keys > 60, `${keys} locked houses in 200 levels`);
  // Taking the key unlocks the house.
  const s = createAttempt(parseLevel({ ...FLAT, traps: [{ type: 'kunci', at: [16, 17.5], key: [3, 9] }] }));
  s.x = 16.5;
  step(s, {});
  assert.ok(s.locked);
  s.x = 17.6;
  assert.ok(!step(s, {}).some((e) => e.type === 'win'), 'locked: no way in');
  s.x = 3.2;
  assert.ok(step(s, {}).some((e) => e.type === 'kunciDapat'));
  s.x = 17.6;
  assert.ok(step(s, {}).some((e) => e.type === 'win'));
});

test('points: longer levels are worth more; quicker and fewer deaths score more', () => {
  assert.ok(levelPoints(10, 0, 100) > levelPoints(10, 0, 40));
  assert.ok(levelPoints(10, 0) > levelPoints(20, 0));
  assert.ok(levelPoints(10, 0) > levelPoints(10, 3));
  assert.equal(levelPoints(999, 99), 100);
});

test('levels 1 and 2 have only their counted tricks: the house never runs off or locks', () => {
  for (let i = 0; i < 200; i++) {
    for (const n of [1, 2]) {
      const def = rollTraps(buildGround(n, mulberry32(i)), mulberry32(i + 3));
      assert.ok(!def.traps.some((t) => t.type === 'pintu' || t.type === 'kunci'), `level ${n}, seed ${i}`);
    }
  }
});

test('each trick is weighed on its own: the jump tricks are not drowned out by the rest', () => {
  const count = {};
  const rng = mulberry32(5);
  for (let i = 0; i < 20000; i++) {
    const k = pickTrick('datar', rng);
    count[k] = (count[k] ?? 0) + 1;
  }
  // 'pagar' is listed twice and is a turn-back trick (weight 3): 6 of 29 on flat road.
  for (const k of ['lori', 'motor', 'paku', 'durian', 'pokok', 'bola']) assert.ok(count[k] > 500, `${k}: ${count[k]}`);
  assert.ok(count.pagar < 5000, `pagar: ${count.pagar}`);
});

test('sectionAt: which section a spot lies in, -1 before the first', () => {
  const ground = buildGround(3, mulberry32(4));
  const [a, b] = ground.sections;
  assert.equal(sectionAt(ground, 0), -1);
  assert.equal(sectionAt(ground, a.x), 0);
  assert.equal(sectionAt(ground, b.x - 0.1), 0);
  assert.equal(sectionAt(ground, b.x), 1);
  assert.equal(sectionAt(ground, ground.w), ground.sections.length - 1);
});

test('never the same trick twice in a row: neighbouring sections differ, variants included', () => {
  assert.equal(family('burungTinggi'), family('burungRendah'));
  assert.equal(family('peningPaku'), 'pening');
  assert.equal(family('pakuBukit'), 'paku');
  // Tricks that look alike count as one, whatever they're called.
  assert.equal(family('jambatanRuntuh'), family('jambatanBalik'));
  assert.equal(family('terowongTutup'), family('terowongKurung'));
  assert.equal(family('terowongMotor'), family('motor'));
  assert.notEqual(family('terowongMotor'), family('terowongTutup'));
  // Every ground has tricks of two groups at least, so a different one can always follow.
  for (const g of ['datar', 'longkang', 'tangga', 'bukit', 'terowong', 'sungai']) {
    assert.ok(new Set(tricksOf(g).map(family)).size >= 2, g);
  }
  for (let i = 0; i < 300; i++) {
    const { kinds } = rollTraps(buildGround(1 + (i % LEVEL_COUNT), mulberry32(i)), mulberry32(i + 41));
    for (let k = 1; k < kinds.length; k++) assert.notEqual(family(kinds[k]), family(kinds[k - 1]), `seed ${i}: ${kinds.join(', ')}`);
  }
});

test('a fake patch of road holds, cracks as the runner comes near, then drops into the drain', () => {
  const map = [...FLAT.map.slice(0, 10), '##########==########', '##########~~########'];
  const at = (x) => {
    const s = createAttempt(parseLevel({ ...FLAT, map }));
    s.x = x;
    return s;
  };
  // Solid while untouched: standing far from it is fine, and it is still there.
  const far = at(2);
  for (let i = 0; i < 30; i++) step(far, {});
  assert.ok(solidAt(far, 10, 10) && far.cracks[0].timer == null);
  // Come near: it cracks at once, holds for CRACK_TIME, then is gone.
  const near = at(10 - CRACK_NEAR - 0.2);
  const ev = step(near, {});
  assert.ok(ev.some((e) => e.trap === 'retak'));
  for (let i = 0; i < Math.floor(CRACK_TIME / DT) - 2; i++) step(near, {});
  assert.ok(solidAt(near, 10, 10), 'still holds while it cracks');
  for (let i = 0; i < 4; i++) step(near, {});
  assert.ok(!solidAt(near, 10, 10) && !solidAt(near, 11, 10));
  // Running on blindly: into the drain.
  const blind = at(3);
  let dead = null;
  for (let i = 0; i < 200 && !dead; i++) dead = step(blind, { right: true }).find((e) => e.type === 'die')?.cause;
  assert.equal(dead, 'longkang');
  // Jumping as it cracks clears it.
  const quick = at(3);
  let cracked = false;
  let prev = false;
  for (let i = 0; i < 200 && !quick.dead && quick.x < 14; i++) {
    const jump = cracked;
    if (step(quick, { right: true, jump, jumpPressed: jump && !prev }).some((e) => e.trap === 'retak')) cracked = true;
    prev = jump;
  }
  assert.ok(!quick.dead && quick.x >= 14, 'a jump on the crack clears the drain');
});

test('things from the side start just off the screen (s.view), never on it', () => {
  const fire = (trap, view) => {
    const s = createAttempt(parseLevel({ ...FLAT, traps: [trap] }));
    s.x = 4;
    s.view = view;
    step(s, {});
    return s.hazards[0];
  };
  const lorry = { type: 'lori', at: [4, 5], row: 9, from: 'right', speed: 8.5 };
  // A phone (8 tiles ahead on screen): past the right edge, not at the old 6 tiles.
  assert.ok(fire(lorry, { x0: 0.5, x1: 12.5, y0: -3 }).x > 12.5);
  // A wide screen: further off still; and it keeps moving while it crosses the screen.
  const far = fire({ ...lorry, from: 'left' }, { x0: -20, x1: 30, y0: -3 });
  assert.ok(far.x + far.w < -20);
  // Without a screen (as in the other tests), the old distances.
  // (It has already flown one step of 1/60 s.)
  assert.ok(Math.abs(fire({ type: 'burung', at: [4, 5], y: 9.35, speed: 5 }, undefined).x - (4 + 6)) < 0.1);
});

test('after a death in a section, its new trick looks different (the no-repeat rule comes first)', () => {
  for (let seed = 0; seed < 150; seed++) {
    const ground = buildGround(1 + (seed % LEVEL_COUNT), mulberry32(seed));
    const first = rollTraps(ground, mulberry32(seed + 7));
    ground.sections.forEach((sec, i) => {
      const again = rollTraps(ground, mulberry32(seed * 31 + i), { section: i, kind: first.kinds[i] });
      if (family(again.kinds[i]) !== family(first.kinds[i])) return;
      // Only where the ground has just two groups and the section before took the other.
      const groups = new Set(tricksOf(sec.ground).map(family));
      assert.equal(groups.size, 2, `${sec.ground}: ${first.kinds[i]} again`);
      assert.ok(i > 0 && groups.has(family(again.kinds[i - 1])) && family(again.kinds[i - 1]) !== family(first.kinds[i]));
    });
  }
});

test('a breather between tricks: at full speed, neighbouring tricks fire 1.2 s apart at least', () => {
  for (let i = 0; i < 1500; i++) {
    const ground = buildGround(1 + (i % LEVEL_COUNT), mulberry32(i));
    const def = rollTraps(ground, mulberry32(i + 9));
    // Where each trap can go off: from `at`, or for a drop from the top of the screen anywhere
    // from `top.from` up to 2 tiles before the spot it lands on. (The screen always shows the
    // whole road world, so a drop takes 0.32 s at least: 2.4 tiles at full speed.)
    const spans = ground.sections.map((sec, k) => {
      const end = ground.sections[k + 1]?.x ?? ground.w;
      return def.traps
        .filter((t) => t.type !== 'suis' && t.at[0] >= sec.x - 1 && t.at[0] < end)
        .map((t) => (t.top ? [t.top.from, t.x + SIZES[t.type].w / 2 - 2] : [t.at[0], t.at[0]]));
    });
    for (let k = 1; k < spans.length; k++) {
      if (!spans[k].length || !spans[k - 1].length) continue;
      const gap = (Math.min(...spans[k].map(([a]) => a)) - Math.max(...spans[k - 1].map(([, b]) => b))) / 7.5;
      assert.ok(gap >= 1.2, `level ${ground.n}: ${def.kinds[k - 1]} → ${def.kinds[k]} only ${gap.toFixed(2)} s apart`);
    }
  }
});

test('fruit drops from the top of the screen, timed to meet a runner who keeps running', () => {
  const AIR = '.'.repeat(30);
  const map = [...Array(9).fill(AIR), `.S${'.'.repeat(26)}E.`, '#'.repeat(30), '#'.repeat(30)];
  const run = (stop) => {
    const s = createAttempt(parseLevel({ name: 't', map, traps: [{ type: 'durian', at: [12.1, 12.6], x: 14, y0: 5.5, speed: 8, top: { from: 9.5 } }] }));
    s.view = { x0: 0, x1: 12, y0: -10.3 };
    s.x = 4;
    let seen = null;
    for (let i = 0; i < 400 && !s.dead && !s.won; i++) {
      const ev = step(s, { right: !(stop && seen != null && s.t - seen > 0.25) });
      if (seen == null && ev.some((e) => e.type === 'trap')) {
        seen = s.t;
        assert.ok(s.hazards[0].y < -10, 'it starts above the top of the screen');
      }
    }
    return s.dead;
  };
  assert.equal(run(false), 'durian');
  assert.equal(run(true), null, 'stopping on seeing it is safe');
});

test('a drop from the top is set off 2 tiles ahead at least, even on a screen showing no sky', () => {
  for (const type of ['durian', 'kelapa', 'papan']) {
    const s = createAttempt(parseLevel({ ...FLAT, traps: [{ type, at: [0, 0], x: 14, y0: 5.5, speed: 8, top: { from: 2 } }] }));
    s.view = { x0: 0, x1: 20, y0: 0 }; // the top of the screen at the top of the road world
    s.x = 3;
    for (let i = 0; i < 200 && s.traps[0].setAt == null; i++) step(s, { right: true });
    assert.ok(14 + SIZES[type].w / 2 - (s.x + 0.35) >= 2, `${type} set off at ${s.x.toFixed(2)}`);
  }
});

test('a fake patch is a trick of its own: in the map for that try only, and never with another', () => {
  let seen = 0;
  for (let i = 0; i < 400; i++) {
    const ground = buildGround(1 + (i % LEVEL_COUNT), mulberry32(i));
    const def = rollTraps(ground, mulberry32(i + 5));
    ground.sections.forEach((sec, k) => {
      const patch = def.map[10].slice(sec.x, sec.x + 9).includes('=');
      assert.equal(patch, def.kinds[k] === 'retak', `section ${k}: ${def.kinds[k]}`);
      if (!patch) return;
      seen++;
      assert.equal(sec.ground, 'datar');
      assert.equal(def.map[11][sec.x + 4], '~');
      // No trap of any other trick in that section.
      assert.ok(!def.traps.some((t) => t.at[0] >= sec.x - 1 && t.at[0] < sec.x + 9 + 5), `a trap with the patch: ${def.kinds[k]}`);
    });
    assert.ok(!ground.map[10].includes('='), 'the ground itself has no patch');
  }
  assert.ok(seen > 40, `${seen} patches`);
});

test('something that caught the runner up from behind speeds off once past', () => {
  const s = createAttempt(parseLevel({ ...FLAT, traps: [{ type: 'kucing', at: [3, 4], row: 9, from: 'left', speed: 10 }] }));
  s.x = 3;
  step(s, {});
  const cat = s.hazards[0];
  // Still behind: it keeps its own pace.
  for (let i = 0; i < 5; i++) step(s, {});
  assert.equal(cat.vx, 10);
  // Past the runner: it races away.
  cat.x = s.x + 1.5;
  for (let i = 0; i < 30; i++) step(s, {});
  assert.ok(!s.dead && cat.vx >= 19, `cat at ${cat.vx}`);
});

test('the water jet pours from the top of the screen, deadly only where the water is, then drains', () => {
  const AIR = '.'.repeat(30);
  const map = [...Array(9).fill(AIR), `.S${'.'.repeat(26)}E.`, '#'.repeat(30), '#'.repeat(30)];
  const jet = { type: 'pancut', at: [9, 9.6], x: 14, row: 9, on: 0.8, off: 0.9, bursts: 3, top: { from: 9.5 } };
  const attempt = () => {
    const s = createAttempt(parseLevel({ name: 't', map, traps: [jet] }));
    s.view = { x0: 0, x1: 12, y0: -10.3 };
    s.x = 4;
    return s;
  };
  // Running on: it is set off in time for the water to meet the runner.
  const blind = attempt();
  for (let i = 0; i < 300 && !blind.dead; i++) step(blind, { right: true });
  assert.equal(blind.dead, 'pancut');
  // Its stream: from above the screen's top, the front falling; harmless until there's water.
  const s = attempt();
  s.x = 11; // within reach of the water as it lands (the jet is at 14)
  step(s, {});
  const h = s.hazards[0];
  assert.ok(h.top < -10.3 && h.y + h.h < -10, 'it starts above the top of the screen');
  for (let i = 0; i < 10; i++) step(s, {});
  assert.ok(!h.harmless && h.y < -10 && h.y + h.h < 5, 'the front is on its way down');
  for (let i = 0; i < 40; i++) step(s, {});
  assert.ok(h.y + h.h === 10, 'it reaches the road');
  // Off (after 0.8 s): it drains from the top, then is gone from the road, before the next burst.
  for (let i = 0; i < 12; i++) step(s, {});
  assert.ok(!h.on && !h.harmless && h.y > -5, 'draining from the top');
  for (let i = 0; i < 25; i++) step(s, {});
  assert.ok(!h.on && h.harmless, 'drained');
});

test('from level 6, a halfway flag on plain road, clear of every trick; a try from it stays alive', () => {
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = mulberry32(seed * 101 + n);
      const ground = buildGround(n, rng);
      const cp = ground.checkpoint;
      if (n < CHECKPOINT_FROM) {
        assert.equal(cp, null, `level ${n} has no flag`);
        continue;
      }
      const mid = Math.floor(ground.sections.length / 2);
      assert.ok(cp < ground.sections[mid].x && cp > ground.sections[mid - 1].x, `level ${n}: the flag is just before the middle section`);
      assert.equal(ground.map[10][cp], '#', 'road under the flag');
      for (const y of [7, 8, 9]) assert.equal(ground.map[y][cp], '.', 'room to stand at the flag');
      const def = rollTraps(ground, rng);
      const cx = cp + 0.5;
      for (const t of def.traps) {
        if (t.at) assert.ok(cx < t.at[0] || cx > t.at[1], `level ${n}: ${t.type} would fire at the flag`);
      }
      const s = createAttempt(parseLevel(def), cp);
      assert.ok(Math.abs(s.x + 0.5 - cx) < 0.6, 'the try starts at the flag');
      for (let i = 0; i < 2 / DT; i++) step(s, {});
      assert.equal(s.dead, null, `level ${n} seed ${seed}: standing at the flag for 2 s is safe`);
    }
  }
});

test('Cabaran Harian: the same seed gives the same road and the same first tricks', () => {
  const make = () => {
    const rng = mulberry32(20261130);
    const ground = buildGround(7, rng);
    return { ground, def: rollTraps(ground, rng) };
  };
  const a = make();
  const b = make();
  assert.deepEqual(a.ground.map, b.ground.map);
  assert.deepEqual(a.def.kinds, b.def.kinds);
  assert.equal(a.ground.name, b.ground.name);
});

test('each trick belongs to one group: turn back, dizzy, don\'t jump or jump', () => {
  assert.equal(groupOf('pagar'), 'balik');
  assert.equal(groupOf('lori'), 'lompat');
  assert.equal(groupOf('wayar'), 'jangan');
  assert.equal(groupOf('pening'), 'pening');
  assert.equal(groupOf('tiada'), null);
});
