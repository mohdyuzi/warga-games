// Raja Ping Pong in 3D (Three.js from shared/vendor): a sports hall with a blue table, its net and
// surrounds, the ball (its print turns with its spin, its trail coloured by the spin: orange
// topspin, cyan backspin, violet sidespin), its shadow on the table or the floor, a ring that
// closes on the ball where you should hit it, your bat, and the bot: a little player who shuffles
// across, swings, cheers and sulks. The game (js/main.js) feeds it the engine's state each frame.
import * as THREE from '../../shared/vendor/three.module.min.js';
import { TABLE, NET, BALL_R, HIT_Z } from './physics.js';
import { BLADE_SIZE, HANDLE, bladePoints, handleProfile } from './rules.js';
import { buildVenue, VENUE_LIGHT } from './venues.js';

const BALL_SCALE = 1.35; // drawn a little bigger than life, to be seen on a phone
export const SPIN_COLOURS = { top: '#ff9100', back: '#18d8ff', side: '#d05cff', flat: '#ffffff' };

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function texture(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- the hall ----------

/** The table's top: ITTF blue with the white edge lines and the centre line. */
function tableTexture() {
  const W = 512, H = 920; // 1.525 × 2.74
  const [c, g] = canvas(W, H);
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#1f4f95');
  grad.addColorStop(1, '#1a4688');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // A faint sheen and specks, so it doesn't look like plastic.
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
  }
  const line = Math.round((0.02 / 1.525) * W);
  g.fillStyle = '#f4f6fb';
  g.fillRect(0, 0, W, line);
  g.fillRect(0, H - line, W, line);
  g.fillRect(0, 0, line, H);
  g.fillRect(W - line, 0, line, H);
  g.fillRect(W / 2 - 2, 0, 4, H);
  return texture(c);
}

/** The ball: white with a printed band and star, so you can see it spin. */
function ballTexture() {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#fbfbf7';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#ff7a00';
  g.fillRect(0, 58, 256, 12);
  g.fillStyle = '#1b1b1b';
  g.font = '700 30px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('★', 64, 36);
  g.fillText('★', 192, 92);
  return texture(c);
}

/** Reflections for a place: a blurred sky of three tones (top, middle, ground), cached per place. */
const envCache = new Map();
function environment(renderer, [top, mid, low]) {
  const key = `${top}${mid}${low}`;
  if (envCache.has(key)) return envCache.get(key);
  const room = new THREE.Scene();
  const [c, g] = canvas(16, 256);
  const sky = g.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, top);
  sky.addColorStop(0.5, mid);
  sky.addColorStop(1, low);
  g.fillStyle = sky;
  g.fillRect(0, 0, 16, 256);
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ map: texture(c), side: THREE.BackSide })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.08).texture;
  pmrem.dispose();
  envCache.set(key, env);
  return env;
}

function makeTable() {
  const group = new THREE.Group();
  const top = new THREE.MeshStandardMaterial({ map: tableTexture(), roughness: 0.42, metalness: 0 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x173a70, roughness: 0.5 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W * 2, TABLE.thick, TABLE.L * 2), [edge, edge, top, edge, edge, edge]);
  slab.position.y = TABLE.Y - TABLE.thick / 2;
  slab.receiveShadow = true;
  slab.castShadow = true;
  group.add(slab);
  // Undercarriage: a dark apron and four legs on wheels.
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.45, metalness: 0.6 });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W * 2 - 0.12, 0.06, TABLE.L * 2 - 0.12), metal);
  apron.position.y = TABLE.Y - TABLE.thick - 0.03;
  group.add(apron);
  const legGeo = new THREE.BoxGeometry(0.05, TABLE.Y - TABLE.thick - 0.06, 0.05);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, metal);
    leg.position.set(sx * (TABLE.W - 0.12), (TABLE.Y - TABLE.thick - 0.06) / 2, sz * (TABLE.L - 0.25));
    leg.castShadow = true;
    group.add(leg);
  }
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W * 2 - 0.24, 0.04, 0.04), metal);
    bar.position.set(0, 0.18, sz * (TABLE.L - 0.25));
    group.add(bar);
  }
  // The net: posts, a see-through mesh and the white tape along the top.
  const [nc, ng] = canvas(256, 32);
  ng.clearRect(0, 0, 256, 32);
  ng.strokeStyle = 'rgba(20, 24, 36, 0.85)';
  ng.lineWidth = 1;
  for (let x = 0; x <= 256; x += 4) { ng.beginPath(); ng.moveTo(x + 0.5, 0); ng.lineTo(x + 0.5, 32); ng.stroke(); }
  for (let y = 0; y <= 32; y += 4) { ng.beginPath(); ng.moveTo(0, y + 0.5); ng.lineTo(256, y + 0.5); ng.stroke(); }
  const netTex = texture(nc, true);
  netTex.repeat.set(4, 1);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(NET.half * 2, NET.top - TABLE.Y - 0.012),
    new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  net.position.set(0, (TABLE.Y + NET.top - 0.012) / 2, 0);
  group.add(net);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(NET.half * 2, 0.014, 0.006), new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 0.6 }));
  tape.position.set(0, NET.top - 0.007, 0);
  group.add(tape);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, NET.top - TABLE.Y + 0.01, 10), metal);
    post.position.set(sx * NET.half, (TABLE.Y + NET.top) / 2, 0);
    group.add(post);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.06), metal);
    clamp.position.set(sx * (TABLE.W + 0.02), TABLE.Y - 0.005, 0);
    group.add(clamp);
  }
  return group;
}

// ---------- bats and the bot ----------

/**
 * A bat at its real size and shape (rules.js): a wooden blade 6 mm thick, red rubber on one face
 * and black on the other, and a straight, flared or shaped handle.
 * `redBack`: the red face on the back (towards the camera, for the player's bat).
 */
function makeBat(def, redBack = false) {
  const group = new THREE.Group();
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
  const [front, back] = redBack ? [0x151515, 0xc62828] : [0xc62828, 0x151515];
  const blade = new THREE.Mesh(undefined, mat(def.blade, { roughness: 0.6 }));
  const red = new THREE.Mesh(undefined, mat(front));
  const black = new THREE.Mesh(undefined, mat(back, { side: THREE.BackSide }));
  const handle = new THREE.Mesh(undefined, mat(def.handle, { roughness: 0.5 }));
  blade.position.z = -0.003; // the blade 6 mm thick, the rubbers on its faces
  red.position.z = 0.0045;
  black.position.z = -0.0045;
  handle.scale.z = HANDLE.thick / 0.027; // flattish: about 23 mm thick, wider than thick
  group.add(blade, red, black, handle);
  for (const m of group.children) m.castShadow = true;
  // The face towards the camera (the player's bat shows its rubber colour there).
  const shown = redBack ? black : red;
  /** Builds the blade's outline and the handle for a shape and a grip (rules.js: real sizes). */
  function build(shapeName, grip) {
    const outline = new THREE.Shape(bladePoints(shapeName).map(([x, y]) => new THREE.Vector2(x, y)));
    for (const m of [blade, red, black, handle]) m.geometry?.dispose();
    blade.geometry = new THREE.ExtrudeGeometry(outline, { depth: 0.006, bevelEnabled: false, curveSegments: 4 });
    red.geometry = black.geometry = new THREE.ShapeGeometry(outline);
    // The handle, turned from its profile, top at the throat (12 mm into the blade), 100 mm long.
    const bottom = -(BLADE_SIZE[shapeName] ?? BLADE_SIZE.round)[1] / 2 + HANDLE.into;
    handle.geometry = new THREE.LatheGeometry(handleProfile(grip).map(([r, u]) => new THREE.Vector2(r, -u * HANDLE.length)).concat([new THREE.Vector2(0, -HANDLE.length)]), 14);
    handle.position.y = bottom;
  }
  build(def.shape ?? 'round', def.grip ?? 'flared');
  group.userData = {
    setDef(d) {
      blade.material.color.set(d.blade);
      handle.material.color.set(d.handle);
      if (d.rubber) shown.material.color.set(d.rubber);
      build(d.shape ?? 'round', d.grip ?? 'flared');
    },
  };
  return group;
}

/**
 * Pastel, as seen (in sRGB, not the renderer's linear space, which turns colours grey): the hue
 * kept, saturation softened, lightness lifted part of the way towards \`light\`.
 */
const hsl = { h: 0, s: 0, l: 0 };
function pastel(target, hex, { sat = 0.72, light = 0.74, k = 0.45 } = {}) {
  target.set(hex).getHSL(hsl, THREE.SRGBColorSpace);
  return target.setHSL(hsl.h, hsl.s * sat, hsl.l + (light - hsl.l) * k, THREE.SRGBColorSpace);
}

/**
 * A low-poly sphere from the top down to \`thetaLength\`, without the facets whose middle lies
 * in \`hole\` (a test on the unit direction from the centre): a hood with an opening for the face.
 */
function sphereWithHole(r, ws, hs, thetaLength, hole) {
  const src = new THREE.SphereGeometry(r, ws, hs, 0, Math.PI * 2, 0, thetaLength).toNonIndexed();
  const pos = src.getAttribute('position').array;
  const uv = src.getAttribute('uv').array;
  const keep = [];
  const c = new THREE.Vector3();
  // Whole facets (both triangles of a quad) stay or go together, judged at the quad's middle,
  // so the opening has a clean, stepped low-poly edge rather than a saw-tooth.
  for (let t = 0; t < pos.length / 9; t++) {
    const us = [uv[t * 6], uv[t * 6 + 2], uv[t * 6 + 4]];
    const vs = [uv[t * 6 + 1], uv[t * 6 + 3], uv[t * 6 + 5]];
    const ix = Math.min(ws - 1, Math.floor(Math.min(...us) * ws + 1e-6));
    const iy = Math.round((1 - Math.max(...vs)) * hs);
    const phi = ((ix + 0.5) / ws) * Math.PI * 2;
    const theta = ((iy + 0.5) / hs) * thetaLength;
    c.set(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
    if (!hole(c)) keep.push(...pos.slice(t * 9, t * 9 + 9));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A flat-shaded material: each facet one tone, so the figure reads as low-poly. */
const facet = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true });

/** A tapered limb hanging down from its joint: `len` long, `top` and `bottom` radii, 6 sides. */
function limb(top, bottom, len, mat, sides = 6) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, len, sides).translate(0, -len / 2, 0), mat);
  m.castShadow = true;
  return m;
}

const UPPER_ARM = 0.29;
const FOREARM = 0.27;

/**
 * An arm from the shoulder: a short sleeve, the upper arm, an elbow joint with the forearm and a
 * hand. Returns { shoulder, elbow, forearm } (rotate shoulder and elbow to pose it).
 */
function makeArm(mats) {
  const shoulder = new THREE.Group();
  const sleeve = limb(0.062, 0.056, 0.13, mats.shirt, 7);
  sleeve.position.y = 0.02;
  shoulder.add(sleeve, limb(0.042, 0.036, UPPER_ARM, mats.skin));
  const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.064, 0), mats.shirt);
  cap.castShadow = true;
  shoulder.add(cap);
  const elbow = new THREE.Group();
  elbow.position.y = -UPPER_ARM;
  const forearm = new THREE.Group();
  forearm.add(limb(0.037, 0.029, FOREARM, mats.skin));
  const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(0.036, 0), mats.skin);
  hand.scale.set(0.8, 1.15, 0.6);
  hand.position.y = -FOREARM - 0.02;
  hand.castShadow = true;
  forearm.add(hand);
  elbow.add(forearm);
  shoulder.add(elbow);
  return { shoulder, elbow, forearm };
}

/** The bot: a low-poly player in their colours, facing the camera (+z). */
function makeBot() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mats = {
    shirt: facet(0x43a047),
    shorts: facet(0x263238),
    skin: facet(0xc68e5a),
    hair: facet(0x1b1b1b),
    shoe: facet(0xf2f2f2),
    sole: facet(0x6d6d6d),
    lips: facet(0x9c4f4a),
    inner: facet(0xf2b950), // the tudung's inner cap
    wrap: facet(0xc48b9f), // the tudung's wrap round the neck
    extra: new THREE.MeshStandardMaterial({ color: 0xffd54f, roughness: 0.6, flatShading: true, side: THREE.DoubleSide }),
    eye: new THREE.MeshBasicMaterial({ color: 0x23252e }),
  };
  const mesh = (geo, mat, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    return m;
  };

  // Legs: hip, thigh (shorts), shin, shoe. The hip is 0.82 above the sole.
  const HIP = 0.86;
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.085, HIP, 0);
    const thigh = limb(0.078, 0.06, 0.42, mats.shorts, 7);
    const shin = limb(0.05, 0.038, 0.38, mats.skin);
    shin.position.y = -0.42;
    const shoe = mesh(new THREE.BoxGeometry(0.095, 0.065, 0.2), mats.shoe);
    shoe.position.set(0, -0.8 + 0.0325 - 0.02, 0.035);
    const sole = mesh(new THREE.BoxGeometry(0.1, 0.018, 0.21), mats.sole);
    sole.position.set(0, -0.82 + 0.009, 0.035);
    hip.add(thigh, shin, shoe, sole);
    body.add(hip);
    return hip;
  });

  // Above the hips, in one group pivoting at the hips (a stance leans it forward).
  const upper = new THREE.Group();
  upper.position.y = HIP;
  body.add(upper);
  const pelvis = mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.16, 7), mats.shorts);
  pelvis.position.y = 0;
  pelvis.scale.z = 0.7;
  upper.add(pelvis);
  // The chest: wider at the shoulders, flattened front to back, 7 facets round.
  const torso = mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.46, 7), mats.shirt);
  torso.position.y = 0.3;
  torso.scale.z = 0.6;
  upper.add(torso);
  const neck = mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.11, 6), mats.skin);
  neck.position.y = 0.57;
  upper.add(neck);

  // The head: a faceted egg, with eyes, brows, a nose and a mouth.
  const head = new THREE.Group();
  head.position.y = 0.72;
  const skull = mesh(new THREE.IcosahedronGeometry(0.105, 1), mats.skin);
  skull.scale.set(0.86, 1.12, 0.94);
  head.add(skull);
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.012, 6, 4), mats.eye, false);
    eye.scale.set(1, 1.35, 0.5);
    eye.position.set(s * 0.036, 0.008, 0.093);
    const brow = mesh(new THREE.BoxGeometry(0.03, 0.007, 0.008), mats.hair, false);
    brow.position.set(s * 0.037, 0.036, 0.094);
    brow.rotation.z = s * -0.12;
    head.add(eye, brow);
  }
  const nose = mesh(new THREE.ConeGeometry(0.016, 0.04, 4), mats.skin, false);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.018, 0.1);
  const mouth = mesh(new THREE.BoxGeometry(0.03, 0.007, 0.008), mats.lips, false);
  mouth.position.set(0, -0.055, 0.09);
  head.add(nose, mouth);
  // Hair: a faceted cap swept to one side, with a fringe.
  const hair = new THREE.Group();
  // The cap sits back on the head (the forehead shows), down over the back of the skull.
  const cap = mesh(new THREE.SphereGeometry(0.113, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.52), mats.hair);
  cap.scale.set(0.94, 1.12, 1.02);
  cap.rotation.x = -0.55;
  cap.position.set(0, 0.03, -0.006);
  const fringe = mesh(new THREE.ConeGeometry(0.045, 0.1, 4), mats.hair);
  fringe.position.set(0.045, 0.072, 0.07);
  fringe.rotation.set(1.05, 0, 1.0);
  hair.add(cap, fringe);
  head.add(hair);
  // Long hair: down the back past the shoulders (a faceted half-shell behind the head, widening
  // as it falls) and a lock either side of the face to the jaw.
  const longHair = new THREE.Group();
  // (A cylinder's front, +z, is theta 0: the opening, 2 radians wide, is left there for the face.)
  const fall = mesh(new THREE.CylinderGeometry(0.108, 0.135, 0.34, 9, 2, true, 1.0, Math.PI * 2 - 2.0), mats.hair);
  fall.material.side = THREE.DoubleSide;
  fall.position.set(0, -0.11, -0.012);
  fall.scale.z = 0.9;
  longHair.add(fall);
  for (const sx of [-1, 1]) {
    const lock = mesh(new THREE.BoxGeometry(0.035, 0.17, 0.05), mats.hair);
    lock.position.set(sx * 0.092, -0.04, 0.035);
    lock.rotation.z = sx * 0.08;
    longHair.add(lock);
  }
  head.add(longHair);
  // Two ponytails (pigtails): one each side behind the ears, hanging down and a little out,
  // each with a coloured hair tie.
  const pigtails = new THREE.Group();
  const tieMat = facet(0xf06292);
  for (const sx of [-1, 1]) {
    const tie = mesh(new THREE.TorusGeometry(0.022, 0.009, 4, 8), tieMat, false);
    tie.position.set(sx * 0.098, 0.015, -0.05);
    tie.rotation.set(Math.PI / 2, 0, sx * 0.5);
    const tail = mesh(new THREE.ConeGeometry(0.042, 0.21, 6), mats.hair);
    tail.position.set(sx * 0.13, -0.085, -0.06);
    tail.rotation.set(Math.PI - 0.12, 0, -sx * 0.32); // the wide end at the tie, the tip below
    pigtails.add(tie, tail);
  }
  head.add(pigtails);
  const pony = mesh(new THREE.ConeGeometry(0.045, 0.2, 5), mats.hair);
  pony.position.set(0, -0.02, -0.12);
  pony.rotation.x = Math.PI - 0.35;
  head.add(pony);
  const band = mesh(new THREE.TorusGeometry(0.104, 0.013, 4, 12), mats.extra);
  band.rotation.x = Math.PI / 2 - 0.2;
  band.position.y = 0.045;
  head.add(band);
  // The tudung, as Malaysians wear it: a roomy hood round the head with an oval opening for
  // the face, the inner cap (anak tudung) showing across the forehead in its own colour, and
  // the cloth wrapped round the neck in two soft rolls.
  const tudung = new THREE.Group();
  // The opening: from the inner cap at the top of the forehead down to just under the chin.
  // It falls past the jaw to the shoulders, like the reference's hood.
  const hood = mesh(sphereWithHole(0.146, 30, 20, Math.PI * 0.86, (d) => d.z > 0.15 && (d.x / 0.56) ** 2 + ((d.y - 0.03) / 0.66) ** 2 < 1), mats.extra);
  hood.scale.set(0.97, 1.16, 1);
  hood.position.set(0, -0.004, -0.01);
  const innerCap = mesh(new THREE.SphereGeometry(0.113, 14, 4, Math.PI / 2 - 1.1, 2.2, Math.PI * 0.2, Math.PI * 0.13), mats.inner);
  innerCap.scale.set(0.9, 1.12, 0.98);
  // One soft roll of scarf under the chin, flattened, its front dipping a little.
  const wrap1 = mesh(new THREE.TorusGeometry(0.1, 0.04, 5, 14), mats.wrap);
  wrap1.rotation.x = Math.PI / 2 - 0.28;
  wrap1.scale.set(1, 1, 0.7);
  wrap1.position.set(0, -0.155, 0.01);
  tudung.add(hood, innerCap, wrap1);
  head.add(tudung);
  const songkok = mesh(new THREE.CylinderGeometry(0.098, 0.104, 0.085, 8), facet(0x161616));
  songkok.position.y = 0.1;
  head.add(songkok);
  const crown = new THREE.Group();
  crown.add(mesh(new THREE.CylinderGeometry(0.092, 0.097, 0.05, 8, 1, true), mats.extra));
  for (let i = 0; i < 6; i++) {
    const spike = mesh(new THREE.ConeGeometry(0.02, 0.06, 4), mats.extra);
    const a = (i / 6) * Math.PI * 2;
    spike.position.set(Math.sin(a) * 0.092, 0.05, Math.cos(a) * 0.092);
    crown.add(spike);
  }
  crown.position.y = 0.135;
  head.add(crown);
  // Face details: glasses, a moustache, a beard (each bot shows its own; setLook).
  const frameMat = new THREE.MeshBasicMaterial({ color: 0x1d1d22 });
  const glasses = new THREE.Group();
  for (const s of [-1, 1]) {
    const lens = mesh(new THREE.TorusGeometry(0.024, 0.005, 4, 10), frameMat, false);
    lens.position.set(s * 0.037, 0.008, 0.1);
    glasses.add(lens);
  }
  const bridge = mesh(new THREE.BoxGeometry(0.026, 0.005, 0.005), frameMat, false);
  bridge.position.set(0, 0.012, 0.104);
  glasses.add(bridge);
  head.add(glasses);
  const moustache = mesh(new THREE.BoxGeometry(0.058, 0.014, 0.014), mats.hair, false);
  moustache.position.set(0, -0.04, 0.097);
  head.add(moustache);
  const beard = mesh(new THREE.IcosahedronGeometry(0.07, 0), mats.hair);
  beard.scale.set(1.2, 0.85, 0.75);
  beard.position.set(0, -0.075, 0.045);
  head.add(beard);
  upper.add(head);

  // Arms: the bat arm reaches for the bat, bending at the elbow (drawBot); the other hangs
  // loosely, a little bent, for balance. The bot's right hand is on our left.
  const armR = makeArm(mats);
  armR.shoulder.position.set(-0.215, 0.49, 0);
  const armL = makeArm(mats);
  armL.shoulder.position.set(0.215, 0.49, 0);
  armL.shoulder.rotation.z = 0.3;
  armL.elbow.rotation.x = -0.5;
  upper.add(armR.shoulder, armL.shoulder);

  // A soft shadow under the feet.
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.003;
  root.add(blob);
  root.userData = {
    body, head, legs, upper, armR, shoulderL: armL.shoulder, lean: 0, drop: 0, near: 0,
    setLook(look) {
      // Build: taller or shorter, broader or slimmer; the head keeps its (slightly large) size.
      const [tall, wide] = look.build ?? [1, 1];
      body.scale.set(wide, tall, wide);
      const HEAD = 1.18; // a little large, as in a low-poly illustration
      head.scale.set(HEAD / wide, HEAD / tall, HEAD / wide);
      blob.scale.setScalar(wide);
      root.userData.tall = tall;
      // Stance: lean in from the hips, feet apart (the body drops so they stay on the floor),
      // and how close to the table they stand.
      const st = { lean: 0, spread: 0, near: 0, ...look.stance };
      upper.rotation.x = st.lean;
      for (const [i, s] of [[0, -1], [1, 1]]) legs[i].rotation.z = s * st.spread;
      root.userData.lean = st.lean;
      root.userData.drop = 0.82 * (1 - Math.cos(st.spread)) * tall;
      root.userData.near = st.near;
      const face = look.face ?? {};
      glasses.visible = Boolean(face.glasses);
      moustache.visible = Boolean(face.moustache);
      beard.visible = Boolean(face.beard);
      pastel(mats.shirt.color, look.shirt);
      pastel(mats.shorts.color, look.shorts, { sat: 0.6, light: 0.5, k: 0.35 });
      pastel(mats.skin.color, look.skin, { sat: 0.85, light: 0.78, k: 0.3 });
      // Dark hair: a soft slate, as in a low-poly illustration (a blue hue if it has none).
      if (look.hair) {
        pastel(mats.hair.color, look.hair, { sat: 1, light: 0.4, k: 0.45 });
        mats.hair.color.lerp(new THREE.Color(0x4a5566), 0.35);
      }
      hair.visible = Boolean(look.hair) && !look.tudung && !look.songkok;
      pony.visible = Boolean(look.ponytail);
      pigtails.visible = Boolean(look.pigtails) && hair.visible;
      if (look.ties) pastel(tieMat.color, look.ties, { k: 0.2 });
      longHair.visible = Boolean(look.longHair) && hair.visible;
      band.visible = Boolean(look.band) && !look.crown;
      tudung.visible = Boolean(look.tudung);
      songkok.visible = Boolean(look.songkok);
      crown.visible = Boolean(look.crown);
      if (look.band) pastel(mats.extra.color, look.band, { k: 0.3 });
      if (look.tudung) {
        pastel(mats.extra.color, look.tudung);
        pastel(mats.inner.color, look.tudungInner ?? '#f2b950', { sat: 0.95, light: 0.62, k: 0.15 });
        pastel(mats.wrap.color, look.tudungWrap ?? look.tudung, { sat: 0.6, light: 0.66, k: 0.35 });
      }
      // Soft light of their own (a fifth of each colour): the shaded facets stay pastel, not
      // dark, as under the even light of an illustration; the facets still show.
      for (const m of [mats.shirt, mats.shorts, mats.skin, mats.hair, mats.extra, mats.shoe, mats.inner, mats.wrap]) m.emissive.copy(m.color).multiplyScalar(0.22);
      if (look.crown) mats.extra.color.set('#ffcf40');
      mats.extra.metalness = look.crown ? 0.6 : 0;
      mats.extra.roughness = look.crown ? 0.35 : 0.8;
    },
  };
  return root;
}

/**
 * Where the bat is relative to the contact point for a stroke at `phase`: −1 the backswing's end,
 * 0 the contact, 1 the follow-through. dir is +1 for the player (swinging towards −z), −1 for
 * the bot. Returns { x, y, z, tilt } (tilt: + opens the face, − closes it).
 */
const SWINGS = {
  topspin: [{ x: 0.1, y: -0.16, z: 0.2, tilt: -0.3 }, { x: 0, y: 0, z: 0, tilt: -0.45 }, { x: -0.22, y: 0.3, z: -0.32, tilt: -0.8 }],
  loop: [{ x: 0.12, y: -0.26, z: 0.26, tilt: -0.2 }, { x: 0, y: 0, z: 0, tilt: -0.55 }, { x: -0.25, y: 0.45, z: -0.3, tilt: -1 }],
  smash: [{ x: 0.12, y: 0.25, z: 0.32, tilt: 0.1 }, { x: 0, y: 0, z: 0, tilt: -0.2 }, { x: -0.25, y: -0.2, z: -0.45, tilt: -0.5 }],
  tolak: [{ x: 0.02, y: 0.05, z: 0.12, tilt: 0.95 }, { x: 0, y: 0, z: 0, tilt: 0.9 }, { x: -0.04, y: -0.02, z: -0.2, tilt: 0.95 }],
  potong: [{ x: 0.06, y: 0.32, z: 0.15, tilt: 0.7 }, { x: 0, y: 0, z: 0, tilt: 0.85 }, { x: -0.06, y: -0.32, z: -0.25, tilt: 1 }],
  blok: [{ x: 0, y: 0, z: 0.06, tilt: -0.15 }, { x: 0, y: 0, z: 0, tilt: -0.2 }, { x: 0, y: 0.02, z: -0.1, tilt: -0.25 }],
};
function swingPose(stroke, phase) {
  const k = SWINGS[stroke] ?? SWINGS.blok;
  const [a, b] = phase < 0 ? [k[1], k[0]] : [k[1], k[2]];
  const t = Math.min(1, Math.abs(phase));
  const e = phase < 0 ? t : 1 - (1 - t) ** 2;
  return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, z: a.z + (b.z - a.z) * e, tilt: a.tilt + (b.tilt - a.tilt) * e };
}

// ---------- the scene ----------

/**
 * opts: topInset() / bottomInset(): px of the stage covered by the bar and HUD · onFrame(dt):
 * called before each frame is drawn, with dt in real seconds; returns the game's dt, or null
 * while paused (then the hall is drawn only now and then).
 */
export function createScene(stage, opts) {
  const { topInset = () => 0, bottomInset = () => 0, onFrame = () => {} } = opts;
  // Sharp phones skip antialiasing (their pixels hide the edges); at most 1.5 pixels a CSS pixel.
  const renderer = new THREE.WebGLRenderer({ antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
  const SHARP = Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(SHARP);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.className = 'rp-canvas';
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9e0d0);
  scene.environmentIntensity = 0.7;
  scene.fog = new THREE.Fog(0xe9e0d0, 14, 30); // set per place (setVenue)
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 60);
  // Pemadam's light: warm sky and floor, and daylight from the window at the upper left.
  const hemi = new THREE.HemisphereLight(0xfff4e2, 0x6a5848, 0.95);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0da, 2.4);
  key.position.set(-3.5, 7, -2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -5, near: 1, far: 18 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd5e4ff, 0.45); // a soft fill from the other side
  rim.position.set(5, 5, 4);
  scene.add(rim);
  scene.add(makeTable());

  // The place: one for each opponent (venues.js), swapped with its light at the start of a match.
  let venue = null, venueId = '';
  function setVenue(id) {
    if (id === venueId) return;
    venueId = id;
    if (venue) {
      scene.remove(venue);
      venue.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }
      });
    }
    venue = buildVenue(id, { makeTable });
    scene.add(venue);
    applyExtras();
    const L = VENUE_LIGHT[id] ?? VENUE_LIGHT.bilik;
    scene.background.set(L.bg);
    scene.fog.color.set(L.bg);
    [scene.fog.near, scene.fog.far] = L.fog;
    hemi.color.set(L.hemi[0]);
    hemi.groundColor.set(L.hemi[1]);
    hemi.intensity = L.hemi[2];
    key.color.set(L.key[0]);
    key.intensity = L.key[1];
    key.position.set(...L.key[2]);
    rim.color.set(L.fill[0]);
    rim.intensity = L.fill[1];
    rim.position.set(...L.fill[2]);
    scene.environment = environment(renderer, L.env);
    DIR.set(0, L.camera, 1).normalize();
    fitView();
    aim(1);
  }

  // The ball, its shadow and its trail.
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * BALL_SCALE, 24, 16),
    new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.35, emissive: 0x222222 }));
  ballMesh.castShadow = false;
  scene.add(ballMesh);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_R * 1.5, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  scene.add(shadow);
  const TRAIL = 16;
  const trailPts = [];
  const trailGeo = new THREE.BufferGeometry();
  const trailPos = new Float32Array(TRAIL * 2 * 3), trailCol = new Float32Array(TRAIL * 2 * 4);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 4));
  const idx = [];
  for (let i = 0; i < TRAIL - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  trailGeo.setIndex(idx);
  const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  trail.frustumCulled = false;
  scene.add(trail);
  const trailColour = new THREE.Color(SPIN_COLOURS.flat);

  // Rings where the ball bounces.
  const marks = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.045, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    scene.add(m);
    return { m, t: 1 };
  });
  let nextMark = 0;

  // The timing ring: a circle round the contact point that closes on the ball.
  const [rc, rg] = canvas(128, 128);
  rg.strokeStyle = '#ffffff';
  rg.lineWidth = 7;
  rg.beginPath();
  rg.arc(64, 64, 56, 0, Math.PI * 2);
  rg.stroke();
  const ringMat = new THREE.SpriteMaterial({ map: texture(rc), transparent: true, depthTest: false, depthWrite: false });
  const ring = new THREE.Sprite(ringMat);
  ring.renderOrder = 5;
  ring.visible = false;
  scene.add(ring);
  const [dc, dg] = canvas(64, 64);
  dg.strokeStyle = 'rgba(255,255,255,0.9)';
  dg.lineWidth = 4;
  dg.setLineDash([6, 5]);
  dg.beginPath();
  dg.arc(32, 32, 26, 0, Math.PI * 2);
  dg.stroke();
  const spotMat = new THREE.SpriteMaterial({ map: texture(dc), transparent: true, depthTest: false, depthWrite: false, opacity: 0.7 });
  const spot = new THREE.Sprite(spotMat);
  spot.renderOrder = 5;
  spot.visible = false;
  scene.add(spot);

  // Bats and the bot.
  const bats = [makeBat({ blade: '#c99a5d', handle: '#8d5b2c' }, true), makeBat({ blade: '#c99a5d', handle: '#3e2723' })];
  scene.add(...bats);
  const bot = makeBot();
  const BOT_Z = -(TABLE.L + 0.75);
  bot.position.set(0, 0, BOT_Z);
  scene.add(bot);

  // ---------- camera ----------
  let width = 1, height = 1;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  const fit = { pos: new THREE.Vector3(0, 1.7, 3.6), look: new THREE.Vector3(0, TABLE.Y, -0.6) };
  const probe = new THREE.PerspectiveCamera();
  const v = new THREE.Vector3();
  // From the table's middle back towards the camera: how high it looks down is the place's
  // (VENUE_LIGHT camera: 0.47 a player's eye, 0.68 about 34° from above).
  const DIR = new THREE.Vector3(0, 0.68, 1).normalize();
  const outline = [
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.Vector3(sx * TABLE.W, TABLE.Y, sz * TABLE.L))),
    new THREE.Vector3(0, 1.75, -(TABLE.L + 0.75)), // the bot's head
    new THREE.Vector3(-0.55, TABLE.Y + 0.05, HIT_Z + 0.15), new THREE.Vector3(0.55, TABLE.Y + 0.05, HIT_Z + 0.15),
  ];
  function extent(look, dist) {
    probe.copy(camera);
    probe.position.copy(look).addScaledVector(DIR, dist);
    probe.lookAt(look);
    probe.updateMatrixWorld();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of outline) {
      v.copy(p).project(probe);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    return { x0, x1, y0, y1 };
  }
  /** Back the camera off along DIR until the table, the bot and your bat fit between the HUD bars. */
  function fitView() {
    const yTop = 1 - (2 * Math.max(0, topInset())) / height;
    const yBot = -1 + (2 * Math.max(0, bottomInset())) / height;
    const ty = (yTop + yBot) / 2, halfY = ((yTop - yBot) / 2) * 0.97;
    const look = new THREE.Vector3(0, TABLE.Y, -0.2);
    let dist = 4;
    for (let pass = 0; pass < 3; pass++) {
      let lo = 1.5, hi = 20;
      for (let k = 0; k < 22; k++) {
        const mid = (lo + hi) / 2, e = extent(look, mid);
        if ((e.x1 - e.x0) / 2 < 0.97 && (e.y1 - e.y0) / 2 < halfY) hi = mid; else lo = mid;
      }
      dist = hi;
      const e = extent(look, dist);
      const cy = (e.y0 + e.y1) / 2;
      const vt = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const up = new THREE.Vector3().setFromMatrixColumn(probe.matrixWorld, 1);
      look.addScaledVector(up, (cy - ty) * vt * dist);
    }
    fit.look.copy(look);
    fit.pos.copy(look).addScaledVector(DIR, dist);
    // What hangs from the ceiling below the camera would hang between it and the table: hide it.
    venue?.traverse((o) => {
      if (!o.userData.overhead) return;
      o.getWorldPosition(v);
      o.visible = v.y > fit.pos.y + 0.2;
    });
  }
  let follow = 0, shake = 0;
  const shakeOff = new THREE.Vector3();
  function aim(dt) {
    const want = fit.pos.clone();
    want.x += follow * 0.18;
    const k = dt >= 1 ? 1 : 1 - Math.exp(-dt * 4);
    camPos.lerp(want, k);
    camLook.lerp(fit.look, k);
    shake = Math.max(0, shake - dt * 2.5);
    shakeOff.set((Math.random() - 0.5) * shake * 0.05, (Math.random() - 0.5) * shake * 0.05, 0);
    camera.position.copy(camPos).add(shakeOff);
    camera.lookAt(camLook);
  }
  function resize() {
    const r = stage.getBoundingClientRect();
    width = Math.max(1, r.width);
    height = Math.max(1, r.height);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width / height < 0.75 ? 50 : 40;
    camera.updateProjectionMatrix();
    fitView();
    if (!running) { aim(1); draw(); }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  // ---------- state from the game ----------
  const state = {
    ball: null, spinKind: 'flat', visible: false,
    bats: [{ x: 0, y: TABLE.Y + 0.15, z: TABLE.L + 0.3 }, { x: 0, y: TABLE.Y + 0.15, z: -(TABLE.L + 0.3) }],
    swing: [null, null], // { stroke, phase }
    timing: null, // { p, k (0 far → 1 at the contact), perfect }
    botX: 0, mood: 0, moodT: 0,
  };
  const spinQ = new THREE.Quaternion(), axis = new THREE.Vector3();
  let tSince = 0;

  function drawBall(dtGame) {
    const b = state.ball;
    ballMesh.visible = shadow.visible = state.visible && !!b;
    if (!b || !state.visible) { trail.visible = false; return; }
    ballMesh.position.set(b.p.x, b.p.y, b.p.z);
    // Its print turns with the spin, slowed right down so the direction reads.
    const w = Math.hypot(b.w.x, b.w.y, b.w.z);
    if (w > 1 && dtGame > 0) {
      axis.set(b.w.x / w, b.w.y / w, b.w.z / w);
      spinQ.setFromAxisAngle(axis, Math.min(w * 0.08, 40) * dtGame * 2);
      ballMesh.quaternion.premultiply(spinQ);
    }
    // Shadow: on the table under it, or on the floor.
    const over = Math.abs(b.p.x) <= TABLE.W && Math.abs(b.p.z) <= TABLE.L && b.p.y >= TABLE.Y;
    const ground = over ? TABLE.Y + 0.002 : 0.003;
    const h = Math.max(0, b.p.y - ground);
    shadow.position.set(b.p.x, ground, b.p.z);
    shadow.scale.setScalar(1 + h * 1.5);
    shadow.material.opacity = Math.max(0.08, 0.45 - h * 0.35);
    // Trail.
    trailPts.unshift(ballMesh.position.clone());
    if (trailPts.length > TRAIL) trailPts.length = TRAIL;
    trail.visible = trailPts.length > 2;
    trailColour.set(SPIN_COLOURS[state.spinKind] ?? SPIN_COLOURS.flat);
    const camDir = new THREE.Vector3();
    for (let i = 0; i < TRAIL; i++) {
      const p = trailPts[Math.min(i, trailPts.length - 1)];
      const q = trailPts[Math.min(i + 1, trailPts.length - 1)];
      camDir.subVectors(camera.position, p);
      const along = new THREE.Vector3().subVectors(p, q);
      const side = new THREE.Vector3().crossVectors(along, camDir).normalize();
      const f = 1 - i / TRAIL;
      const wdt = BALL_R * BALL_SCALE * 0.9 * f;
      if (!Number.isFinite(side.x) || along.lengthSq() < 1e-8) side.set(0, 0, 0);
      trailPos.set([p.x + side.x * wdt, p.y + side.y * wdt, p.z + side.z * wdt, p.x - side.x * wdt, p.y - side.y * wdt, p.z - side.z * wdt], i * 6);
      const a = i < trailPts.length - 1 ? 0.75 * f * f : 0;
      trailCol.set([trailColour.r, trailColour.g, trailColour.b, a, trailColour.r, trailColour.g, trailColour.b, a], i * 8);
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }

  function drawBats() {
    for (const who of [0, 1]) {
      const bat = bats[who], at = state.bats[who], sw = state.swing[who];
      const dir = who === 0 ? 1 : -1;
      const pose = sw ? swingPose(sw.stroke, sw.phase) : { x: 0, y: 0, z: 0, tilt: -0.2 };
      bat.position.set(at.x + pose.x * dir, at.y + pose.y, at.z + pose.z * dir);
      // Face towards the other end; the handle down and a little out, tilted by the stroke.
      bat.rotation.set(0, who === 0 ? Math.PI : 0, 0);
      bat.rotateX(-pose.tilt * dir * (who === 0 ? -1 : 1));
      bat.rotateZ(who === 0 ? -0.5 : 0.5);
    }
  }

  // The bat arm: two bones, shoulder to elbow to the bat's handle, the elbow bending down, out
  // and back (law of cosines); the forearm stretches only if the bat is out of reach.
  const ik = { s: new THREE.Vector3(), t: new THREE.Vector3(), e: new THREE.Vector3(), d: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Quaternion(), qp: new THREE.Quaternion(), qs: new THREE.Quaternion() };
  const DOWN = new THREE.Vector3(0, -1, 0);
  const POLE = new THREE.Vector3(-0.6, -1, -0.45).normalize();
  function reachFor(arm, bat, tall) {
    const { s, t, e, d, p, q, qp, qs } = ik;
    if (state.mood > 0) { // cheering: the bat arm up
      arm.shoulder.quaternion.setFromEuler(new THREE.Euler(0, 0, -2.4));
      arm.elbow.quaternion.identity();
      arm.forearm.scale.y = 1;
      return;
    }
    arm.shoulder.getWorldPosition(s);
    t.set(0, -0.12, 0);
    bat.localToWorld(t);
    const a = UPPER_ARM * tall, b = FOREARM * tall;
    d.subVectors(t, s);
    const dist = Math.max(1e-4, d.length());
    d.divideScalar(dist);
    const reach = Math.min(dist, a + b - 1e-3);
    const cosA = Math.min(1, Math.max(-1, (a * a + reach * reach - b * b) / (2 * a * reach)));
    p.copy(POLE).addScaledVector(d, -POLE.dot(d)).normalize();
    e.copy(s).addScaledVector(d, a * cosA).addScaledVector(p, a * Math.sqrt(1 - cosA * cosA));
    // Shoulder: point the upper arm at the elbow (in the parent's frame).
    const upperDir = p.subVectors(e, s).normalize();
    qs.setFromUnitVectors(DOWN, upperDir);
    arm.shoulder.parent.getWorldQuaternion(qp);
    arm.shoulder.quaternion.copy(qp.clone().invert().multiply(qs));
    // Elbow: the forearm at the bat's handle, relative to the upper arm.
    const foreDir = d.subVectors(t, e);
    const foreLen = foreDir.length();
    foreDir.normalize();
    q.setFromUnitVectors(DOWN, foreDir);
    arm.elbow.quaternion.copy(qs.clone().invert().multiply(q));
    arm.forearm.scale.y = Math.max(1, foreLen / b);
  }

  function drawBot(dt) {
    const u = bot.userData;
    const x = state.botX;
    bot.position.x += (x - bot.position.x) * Math.min(1, dt * 12);
    tSince += dt;
    const moving = Math.abs(x - bot.position.x) > 0.02;
    // Ready stance: a little bounce; legs shuffle when moving.
    const bob = Math.sin(tSince * 7) * 0.012;
    let jump = 0, lean = 0;
    if (state.mood > 0) jump = Math.max(0, Math.sin(state.moodT * 9)) * 0.12; // cheering
    if (state.mood < 0) lean = 0.25; // head down
    state.moodT += dt;
    u.body.position.y = bob + jump - 0.04 - u.drop; // the soles on the floor
    u.head.rotation.x = lean - u.lean * 0.7; // a leaning bot still looks at the ball
    u.legs[0].rotation.x = moving ? Math.sin(tSince * 18) * 0.35 : 0.12;
    u.legs[1].rotation.x = moving ? -Math.sin(tSince * 18) * 0.35 : -0.12;
    u.shoulderL.rotation.z = state.mood > 0 ? 2.6 : 0.35 + Math.sin(tSince * 3) * 0.05;
    reachFor(u.armR, bats[1], u.tall ?? 1);
  }

  function drawTiming() {
    const tm = state.timing;
    ring.visible = spot.visible = !!tm;
    if (!tm) return;
    spot.position.set(tm.p.x, tm.p.y, tm.p.z);
    ring.position.copy(spot.position);
    const base = BALL_R * BALL_SCALE * 2.6;
    spot.scale.setScalar(base);
    ring.scale.setScalar(base * (1 + 5 * (1 - tm.k)));
    ringMat.color.set(tm.perfect ? '#4ade80' : tm.k > 0.55 ? '#ffd54f' : '#ffffff');
    ringMat.opacity = 0.35 + 0.6 * tm.k;
  }

  function drawMarks(dt) {
    for (const mk of marks) {
      if (mk.t >= 1) { mk.m.visible = false; continue; }
      mk.t = Math.min(1, mk.t + dt * 1.6);
      mk.m.visible = true;
      mk.m.scale.setScalar(1 + mk.t * 3);
      mk.m.material.opacity = 0.9 * (1 - mk.t);
    }
  }

  function draw() { renderer.render(scene, camera); }

  // Adaptive quality, as in Kejar Lapan: if play runs slow (over ~22 ms a frame), step down,
  // first to 1 pixel a CSS pixel, then without shadows (the ball keeps its own); never back up.
  let quality = 0;
  const frameTimes = [];
  /** At the lowest quality, the place's extras (beams, flashes, a lamp's light, spare tables) go. */
  function applyExtras() {
    venue?.traverse((o) => { if (o.userData.extra) o.visible = quality < 2; });
  }
  function setQuality(level) {
    quality = level;
    renderer.setPixelRatio(level >= 1 ? 1 : SHARP);
    renderer.shadowMap.enabled = level < 2;
    key.castShadow = level < 2;
    applyExtras();
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    resize();
  }

  let running = false, raf = 0, last = 0, idle = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    const dtGame = onFrame(dt);
    // Paused (onFrame gives null): nothing moves, so draw only now and then.
    if (dtGame === null) {
      if (idle++ % 10) return;
    } else idle = 0;
    if (dtGame > 0 && quality < 2) {
      frameTimes.push(dt);
      if (frameTimes.length >= 90) {
        const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
        frameTimes.length = 0;
        if (avg > 0.022) setQuality(quality + 1);
      }
    }
    drawBall(dtGame ?? 0);
    drawBats();
    drawBot(dt);
    drawTiming();
    drawMarks(dt);
    venue?.userData.tick?.(dt);
    aim(dt);
    draw();
  }

  setVenue('bilik'); // until a match picks its own place

  const proj = new THREE.Vector3();
  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      resize();
      aim(1);
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    /** The ball ({ p, w }), what spin it carries ('top' · 'back' · 'side' · 'flat') and whether it shows. */
    setBall(ball, spinKind, visible = true) {
      state.ball = ball;
      state.spinKind = spinKind;
      state.visible = visible;
      if (!visible) trailPts.length = 0;
    },
    clearTrail() { trailPts.length = 0; },
    /** Where each bat is ({ x, y, z }) and its swing ({ stroke, phase −1…1 } or null). */
    setBats(positions, swings) {
      state.bats[0] = positions[0];
      state.bats[1] = positions[1];
      state.swing = swings;
    },
    setBatDef(def) { bats[0].userData.setDef(def); },
    /** The place for this match (venues.js: bilik · sekolah · taman · balai · kelab · dewan · arena). */
    setVenue,
    setBot(look) {
      bot.userData.setLook(look);
      bot.position.z = BOT_Z + bot.userData.near;
    },
    setBotX(x) { state.botX = x; },
    /** +1 cheering, −1 sulking, 0 ready. */
    setMood(m) { state.mood = m; state.moodT = 0; },
    setTiming(t) { state.timing = t; },
    mark(x, z, colour = '#ffffff') {
      const mk = marks[nextMark++ % marks.length];
      mk.m.position.set(x, TABLE.Y + 0.003, z);
      mk.m.material.color.set(colour);
      mk.t = 0;
    },
    follow(x) { follow = x; },
    shake(amount) { shake = Math.max(shake, amount); },
    /** A point in the hall, on the stage, in CSS pixels. */
    screenOf(p) {
      proj.set(p.x, p.y, p.z).project(camera);
      return { x: ((proj.x + 1) / 2) * width, y: ((1 - proj.y) / 2) * height };
    },
    refit() { fitView(); },
  };
}
