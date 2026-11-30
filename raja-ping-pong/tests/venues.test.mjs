// The seven places (js/venues.js): each opponent has one, each builds without errors from its
// canvas textures and shapes, and each marks what hangs from the ceiling (hidden when the camera
// is above it) and its extras (dropped on slow phones). There's no browser here, so a stand-in
// canvas takes the drawing calls: what is tested is the building, not how it looks.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// A 2D context that accepts every call (venues.js only draws into it).
const gradient = () => ({ addColorStop() {} });
const ctx2d = new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return gradient;
    if (k === 'measureText') return () => ({ width: 10 });
    return () => {};
  },
  set(t, k, v) { t[k] = v; return true; },
});
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d }) };

const { buildVenue, VENUE_LIGHT } = await import('../js/venues.js');
const { BOTS } = await import('../js/ai.js');

/** A stand-in for scene.js's table (the club puts two more round the room). */
async function fakeTable() {
  const THREE = await import('../../shared/vendor/three.module.min.js');
  return () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.03, 1.525), new THREE.MeshBasicMaterial()));
    return g;
  };
}

test('every opponent has a place of its own, with its light', () => {
  const places = BOTS.map((b) => b.venue);
  assert.equal(new Set(places).size, BOTS.length, 'seven different places');
  for (const b of BOTS) {
    assert.ok(VENUE_LIGHT[b.venue], `${b.id}: ${b.venue} has a light`);
    assert.ok(b.place && b.place.length > 3, `${b.id}: the place's name`);
    const L = VENUE_LIGHT[b.venue];
    assert.equal(L.fog.length, 2);
    assert.ok(L.fog[0] < L.fog[1]);
    assert.ok(L.camera > 0.3 && L.camera < 1, 'the camera looks down, not straight down');
    assert.equal(L.env.length, 3);
  }
  assert.equal(VENUE_LIGHT[BOTS.at(-1).venue], VENUE_LIGHT.arena, 'the champion plays in the arena');
});

test('each place builds: meshes in sensible places, nothing NaN, and its moving parts run', async () => {
  const makeTable = await fakeTable();
  for (const id of Object.keys(VENUE_LIGHT)) {
    const g = buildVenue(id, { makeTable });
    let meshes = 0, bad = 0;
    g.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      const { x, y, z } = o.position;
      if (![x, y, z].every(Number.isFinite)) bad++;
      if (Math.abs(x) > 60 || y < -1 || y > 50 || Math.abs(z) > 60) bad++;
    });
    assert.ok(meshes >= 15, `${id}: ${meshes} meshes`);
    assert.equal(bad, 0, `${id}: meshes out of place`);
    // Its moving parts (a fan, camera flashes) step without errors.
    for (let i = 0; i < 30; i++) g.userData.tick?.(1 / 30);
  }
});

test('what hangs from a ceiling is marked, and so are the extras a slow phone drops', async () => {
  const makeTable = await fakeTable();
  const count = (g, key) => { let n = 0; g.traverse((o) => { if (o.userData[key]) n++; }); return n; };
  for (const id of ['sekolah', 'balai', 'kelab', 'dewan']) assert.ok(count(buildVenue(id, { makeTable }), 'overhead') > 0, `${id}: overhead fixtures`);
  for (const id of ['arena', 'balai', 'kelab', 'taman']) assert.ok(count(buildVenue(id, { makeTable }), 'extra') > 0, `${id}: extras`);
  // The extras never include the floor or the walls (what the place is).
  const arena = buildVenue('arena', { makeTable });
  arena.traverse((o) => { if (o.userData.extra && o.isMesh) assert.ok(o.geometry.type !== 'PlaneGeometry' || o.position.y > 0.001, 'the court stays'); });
});
