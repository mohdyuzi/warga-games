// Jalan Pulang's levels, made up as you play. A level is a row of road sections; each section has its
// ground (flat road, an open drain, a raised step, a hill, a hill with a tunnel through it, or a
// river with a bridge) and one trick, and nothing else: even a fake patch of road is a trick of
// its own ('retak'). Level n has 2n tricks, so the road gets longer and nastier each level.
// The ground of a level stays put for the whole level; the tricks are rolled again after every
// death (rollTraps), so the road can't simply be learnt. From level 3 the house at the end may
// also run off or be locked. tests/road.test.mjs builds many levels
// and checks each one can be finished.
import { H } from './road.js';

export const LEVEL_COUNT = 10;
export const SECTION = 9; // tiles in a plain section
/** Tiles each kind of ground takes. */
const WIDTH = { datar: 9, longkang: 9, tangga: 9, bukit: 14, terowong: 15, sungai: 15 };
const START = 4; // tiles of safe road before the first section
const END = 9; // the last stretch, with the house
// Plain road after every section, so one trick has played out before the next is set off (at
// full speed, neighbouring tricks fire 1.2 s apart at least; tests check).
export const BREATHER = 5;

export const tricksFor = (level) => 2 * level;

/**
 * From this level on, a flag halfway along: once passed, a death starts the next try there
 * (tricks rolled again), so a long level doesn't throw away a minute for one late mistake.
 */
export const CHECKPOINT_FROM = 6;

// Names and hints, picked at random for each level of each game.
const NAMES = [
  'Jalan Pertama', 'Lorong Belakang', 'Jalan Kampung', 'Simpang Sibuk', 'Musim Durian', 'Jalan Taman',
  'Pasar Pagi', 'Jalan Bukit', 'Jalan Pantai', 'Jalan Pulang', 'Lorong Pening', 'Jalan Berliku',
  'Jalan Sungai', 'Jalan Terowong', 'Lorong Misteri', 'Jalan Pusing-Pusing', 'Lorong Kucing', 'Jalan Ke Hulu',
];
const HINTS = [
  'Jalan pulang yang mudah… kan?', 'Jalan pintas. Kononnya lagi cepat.', 'Tenang dan damai. Terlalu tenang.',
  'Semua orang nak cepat hari ni.', 'Bau harum di udara. Musim apa ya?', 'Banyak pokok, banyak burung.',
  'Ramai, bising, meriah.', 'Naik bukit, turun bukit. Penat!', 'Pokok kelapa sepanjang jalan.',
  'Jangan lupa bawa kunci rumah!', 'Pusing kiri, pusing kanan…', 'Kadang-kadang, kena patah balik.',
  'Ke depan belum tentu betul.', 'Ada sesuatu di belakang tadi…', 'Hati-hati. Jalan ni suka bergurau.',
];

/** The ground a section can have, and which tricks suit it. */
const GROUNDS = ['datar', 'datar', 'datar', 'datar', 'terowong', 'terowong', 'sungai', 'sungai', 'bukit', 'longkang', 'tangga'];
// The tricks each ground can have, by what they make you do. Most make you turn back (BALIK) or
// mess with your head (PENING); fewer can be beaten by just jumping (LOMPAT).
const TRICKS = {
  datar: {
    balik: ['pagar', 'jentolak', 'pagar'],
    pening: ['peningPaku', 'peningLubang'],
    jangan: ['wayar', 'burungTinggi', 'rumahPalsu', 'pancut'],
    // 'retak' (listed 3 times, so it comes up about as often as the turn-back tricks): a fake
    // patch of road over a drain that cracks and drops as you come near.
    lompat: ['runtuh', 'paku', 'tembok', 'bonggol', 'lori', 'motor', 'kucing', 'bola', 'burungRendah', 'durian', 'kelapa', 'papan', 'pokok', 'tiang', 'retak', 'retak', 'retak'],
  },
  longkang: { pening: ['pening'], lompat: ['pakuSeberang', 'runtuhSeberang', 'durianSeberang', 'burungRendah'] },
  tangga: { jangan: ['burungTinggi'], lompat: ['runtuhTangga', 'pakuTangga', 'kelapa'] },
  bukit: { balik: ['batuGolek', 'bukitRuntuh'], lompat: ['pakuBukit'] },
  terowong: { balik: ['terowongTutup', 'terowongKurung', 'terowongMotor'] },
  sungai: { balik: ['jambatanBalik', 'jambatanBalik', 'jambatanRuntuh', 'jambatanSemua'], pening: ['jambatanKejar'], jangan: ['buaya'] },
};
// How likely each trick is, by its kind. Weighed per trick (not per kind), so the long list of
// jump tricks (lori, motor, durian, …) turns up as often as the turn-back ones, not rarely.
const WEIGHT = { balik: 3, pening: 1.5, jangan: 1.5, lompat: 1 };

/** A trick for a section of ground `g`: each trick weighed by its kind's WEIGHT. */
export function pickTrick(g, rng, avoid = []) {
  // Leaving out the groups in `avoid`, most important first. Every ground has tricks of two
  // groups at least, so the first one can always be kept out; if keeping out both would leave
  // nothing (a river has only two), the second gives way.
  const each = Object.entries(TRICKS[g]).flatMap(([k, list]) => list.map((trick) => [trick, WEIGHT[k]]));
  const without = (groups) => each.filter(([trick]) => !groups.includes(family(trick)));
  const all = [without(avoid), without(avoid.slice(0, 1)), each].find((list) => list.length);
  let x = rng() * all.reduce((n, [, w]) => n + w, 0);
  for (const [trick, w] of all) {
    x -= w;
    if (x < 0) return trick;
  }
  return all[0][0];
}

/**
 * Tricks grouped by what the player sees: two of a group in a row feel like the same trick, even
 * where the details differ. Each ground has tricks of at least two groups (tests check), so one
 * can always follow another.
 */
const LOOKS = {
  terowong: ['terowongTutup', 'terowongKurung'], // a gate slams in the tunnel: climb over
  jambatan: ['jambatanBalik', 'jambatanRuntuh', 'jambatanSemua', 'jambatanKejar'], // the bridge goes
  motor: ['motor', 'terowongMotor'], // a motorbike, on the road or in a tunnel
  dinding: ['tembok', 'bonggol', 'pagar'], // a wall or a gate comes up
  lubang: ['runtuh', 'runtuhSeberang', 'runtuhTangga', 'bukitRuntuh', 'retak'], // the ground caves in
  paku: ['paku', 'pakuSeberang', 'pakuTangga', 'pakuBukit'], // nails pop up
  pening: ['pening', 'peningPaku', 'peningLubang'], // a dizzy spell
  burung: ['burungRendah', 'burungTinggi'], // a bird, low or high
  jatuh: ['durian', 'durianSeberang', 'kelapa', 'papan'], // something drops on your head
  tumbang: ['pokok', 'tiang'], // a tree or a lamp post crashes across
};
const FAMILY = Object.fromEntries(Object.entries(LOOKS).flatMap(([f, kinds]) => kinds.map((k) => [k, f])));

/** A trick's group (LOOKS); a trick in no group is its own. */
export const family = (kind) => FAMILY[kind] ?? kind;

/** Every trick a ground can have (for tests). */
export const tricksOf = (g) => Object.values(TRICKS[g]).flat();

/** What a trick asks of you: 'balik' (turn back), 'pening', 'jangan' (don't jump) or 'lompat'. */
export function groupOf(kind) {
  for (const byGroup of Object.values(TRICKS)) {
    for (const [group, kinds] of Object.entries(byGroup)) if (kinds.includes(kind)) return group;
  }
  return null;
}

/** Which section (index into ground.sections) x lies in, or -1 on the safe stretch at the start. */
export function sectionAt(ground, x) {
  let i = -1;
  ground.sections.forEach((sec, j) => {
    if (x >= sec.x) i = j;
  });
  return i;
}

/**
 * Ledges up both sides of a tunnel's hill (section at a), for climbing over it whichever way
 * you're going: the front for going on, the back for coming back (say, for a key).
 */
const CLIMB = (a) => [[a + 1, 8], [a + 2, 8], [a + 3, 6], [a + 4, 6], [a + 12, 6], [a + 13, 6], [a + 14, 8]];

/** Hill heights (tiles above the road) at each offset into a 'bukit' section. */
const HILL = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 8: 4, 9: 3, 10: 2, 11: 1 };

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

/**
 * The ground of level `n` (1-based): the sections, the map rows, and the scenery. The tricks
 * come separately from rollTraps().
 */
export function buildGround(n, rng = Math.random) {
  const count = tricksFor(n);
  const sections = [];
  let at = START;
  for (let i = 0; i < count; i++) {
    const ground = pick(rng, GROUNDS);
    sections.push({ x: at, ground });
    at += WIDTH[ground] + BREATHER;
  }
  const w = at + END;
  const map = Array.from({ length: H }, () => Array(w).fill('.'));
  for (let x = 0; x < w; x++) map[10][x] = map[11][x] = '#';
  for (const { x, ground } of sections) {
    if (ground === 'longkang') {
      for (const dx of [4, 5]) [map[10][x + dx], map[11][x + dx]] = ['.', '~'];
    } else if (ground === 'tangga') {
      for (const dx of [3, 4, 5]) map[8][x + dx] = map[9][x + dx] = '#';
    } else if (ground === 'bukit') {
      for (const [dx, hgt] of Object.entries(HILL)) for (let y = 10 - hgt; y <= 9; y++) map[y][x + Number(dx)] = 'H';
    } else if (ground === 'terowong') {
      // A hill 6 high with a tunnel through its foot. (Ledges to climb it only appear when a
      // trick makes them needed.)
      for (let dx = 5; dx <= 11; dx++) for (let y = 4; y <= 8; y++) map[y][x + dx] = 'H';
    } else if (ground === 'sungai') {
      // A river under a bridge. (Ledges over it only appear when a trick springs.)
      for (let dx = 3; dx <= 10; dx++) [map[10][x + dx], map[11][x + dx]] = ['B', '~'];
    }
  }
  map[9][1] = 'S';
  map[9][w - 3] = 'E';
  // Scenery: trees, palms and lamp posts behind the road.
  const decor = [];
  for (let x = 2; x < w - 2; x += 3 + Math.floor(rng() * 4)) decor.push({ kind: pick(rng, ['pokok', 'kelapa', 'lampu', 'pokok']), x: x + rng() });
  // The flag: on the plain road (BREATHER) just before the middle section, clear of any trick.
  const checkpoint = n >= CHECKPOINT_FROM ? sections[Math.floor(count / 2)].x - 3 : null;
  return { n, name: pick(rng, NAMES), hint: pick(rng, HINTS), w, sections, map: map.map((r) => r.join('')), decor, checkpoint };
}

/** The trap(s) for one section starting at `a`, trick `kind`, on level `n`. */
function trapsFor(kind, a, n, rng) {
  const fast = (base, step) => base + step * (n - 1);
  const side = () => (rng() < 0.5 ? 'right' : 'left');
  switch (kind) {
    case 'runtuh':
      return [{ type: 'runtuh', at: [a + 3.6, a + 4.2], tiles: [[a + 5, 10], [a + 6, 10], [a + 5, 11], [a + 6, 11]] }];
    case 'paku':
      return [{ type: 'paku', at: [a + 3.6, a + 4.2], tiles: [[a + 5, 9], [a + 6, 9]] }];
    // A fake patch of road over a drain (a+4, a+5): it is in the map ('=' over '~', see
    // rollTraps), and road.js cracks and drops it as the runner comes near.
    case 'retak':
      return [];
    case 'tembok':
      return [{ type: 'tembok', at: [a + 4.6, a + 5.1], tiles: [[a + 6, 8], [a + 6, 9]] }];
    case 'bonggol':
      return [{ type: 'tembok', at: [a + 3.7, a + 4.2], tiles: [[a + 5, 9]] }];
    case 'lori':
      // Mostly from ahead; from behind, a little faster than the runner, so it catches up.
      return [{ type: 'lori', at: [a + 2, a + 3], row: 9, from: rng() < 0.75 ? 'right' : 'left', speed: fast(8.5, 0.3) }];
    case 'motor':
      // From ahead or from behind (then a little faster than the runner, so it catches up).
      return [{ type: 'motor', at: [a + 2, a + 3], row: 9, from: side(), speed: fast(9, 0.3) }];
    // The cat runs up from behind, a little faster than the runner (7.5), so it catches up.
    case 'kucing':
      return [{ type: 'kucing', at: [a + 1.5, a + 2.5], row: 9, from: 'left', speed: fast(10, 0.3) }];
    case 'bola':
      return [{ type: 'bola', at: [a + 2, a + 3], row: 9, speed: fast(6, 0.3) }];
    // A bird flies at the runner from ahead: slow enough to see it coming and choose (jump a low
    // one, stay down for a high one).
    case 'burungRendah':
      return [{ type: 'burung', at: [a + 1.5, a + 2.5], y: 9.35, speed: fast(5, 0.3) }];
    case 'burungTinggi':
      return [{ type: 'burung', at: [a + 1.5, a + 2.5], y: 8.02, speed: fast(5, 0.3) }];
    // Fruit and signboards drop from the top of the screen, set off when a runner at full speed
    // would meet them as they land (road.js), but never before `from`. (`at`/`y0` are for when
    // there's no screen.)
    case 'durian':
    case 'kelapa':
      return [{ type: kind, at: [a + 4.1, a + 4.6], x: a + 5.8 + rng() * 0.4, y0: 5.5, speed: 8, top: { from: a + 1.5 } }];
    case 'papan':
      return [{ type: 'papan', at: [a + 4, a + 4.6], x: a + 5.2, y0: 5.5, speed: 8, top: { from: a + 1.5 } }];
    case 'pokok':
    case 'tiang':
      return [{ type: kind, at: [a + 3.6, a + 4.1], x: a + 5, row: 9 }];
    case 'jentolak':
      return [{ type: 'jentolak', at: [a + 3.4, a + 4], row: 9, speed: fast(5, 0.2), time: 1.3 }];
    case 'pancut':
      // Water pours from the top of the screen, set off (like a drop) to meet a runner at full speed.
      return [{ type: 'pancut', at: [a + 3.6, a + 4.2], x: a + 5, row: 9, on: 0.8, off: 0.9, bursts: 3, top: { from: a + 1.5 } }];
    case 'wayar':
      return [{ type: 'wayar', at: [a + 3.2, a + 3.8], x: a + 4, w: 4.5, row: 9 }];
    // The fake house sits over 2 tiles of road (a+5, a+6), which drop when the runner reaches it.
    case 'rumahPalsu':
      return [{ type: 'rumahPalsu', at: [a + 5, a + 5.6], house: a + 6, tiles: [[a + 5, 10], [a + 6, 10], [a + 5, 11], [a + 6, 11]] }];
    case 'pening':
      return [{ type: 'pening', at: [a + 2.8, a + 3.4], time: 3 }];
    // Dizzy on the open road, with something nasty just ahead: left is right, right is left.
    case 'peningPaku':
      return [{ type: 'pening', at: [a + 1.5, a + 2.1], time: 3 }, { type: 'paku', at: [a + 3.2, a + 3.8], tiles: [[a + 5, 9], [a + 6, 9]] }];
    case 'peningLubang':
      return [{ type: 'pening', at: [a + 1.5, a + 2.1], time: 3 }, { type: 'runtuh', at: [a + 3.2, a + 3.8], tiles: [[a + 5, 10], [a + 6, 10], [a + 5, 11], [a + 6, 11]] }];
    case 'pagar': {
      // A gate too tall to jump comes down ahead; the switch to open it is just behind you.
      const gate = [[a + 6, 6], [a + 6, 7], [a + 6, 8], [a + 6, 9]];
      const id = `pagar${a}`;
      return [
        { type: 'tembok', id, at: [a + 4.2, a + 4.8], tiles: gate },
        { type: 'suis', needs: id, at: [a + 0.6, a + 1.6], x: a + 1.1, tiles: gate },
      ];
    }
    // In a tunnel (a+5..a+11). The ledges up the hill's front only appear with the trick.
    case 'terowongTutup':
      return [
        { type: 'tembok', at: [a + 3.9, a + 4.4], rows: [8.5, 10], tiles: [[a + 5, 9]] },
        { type: 'muncul', at: [a + 3.9, a + 4.4], rows: [8.5, 10], tiles: CLIMB(a) },
      ];
    case 'terowongKurung':
      return [
        { type: 'tembok', at: [a + 9.8, a + 10.4], rows: [8.5, 10], tiles: [[a + 11, 9]] },
        { type: 'muncul', at: [a + 9.8, a + 10.4], rows: [8.5, 10], tiles: CLIMB(a) },
      ];
    case 'terowongMotor':
      // A motorbike roars through the tunnel at you: get back out, then jump it.
      return [{ type: 'motor', at: [a + 6.5, a + 7.2], rows: [8.5, 10], row: 9, from: 'right', speed: fast(7, 0.3) }];
    // At a river (bridge a+3..a+10). Ledges over it only pop up as the bridge goes.
    case 'jambatanRuntuh':
      // The far half drops: jump up to ledges that appear above.
      return [
        { type: 'runtuh', at: [a + 5.6, a + 6.2], rows: [8.5, 10], tiles: [7, 8, 9, 10].map((dx) => [a + dx, 10]) },
        { type: 'muncul', at: [a + 5.6, a + 6.2], rows: [8.5, 10], tiles: [6, 7, 10, 11].map((dx) => [a + dx, 8]) },
      ];
    case 'jambatanBalik':
      // It drops just ahead of you, and the only way across starts back on the bank: run back.
      return [
        { type: 'runtuh', at: [a + 5.3, a + 5.8], rows: [8.5, 10], tiles: [6, 7, 8, 9, 10].map((dx) => [a + dx, 10]) },
        { type: 'muncul', at: [a + 5.3, a + 5.8], rows: [8.5, 10], tiles: [2, 3, 6, 7, 10, 11].map((dx) => [a + dx, 8]) },
      ];
    case 'jambatanSemua':
      // The whole bridge goes a moment after you're on it: leap for the ledges that pop up.
      return [
        { type: 'runtuh', at: [a + 3.8, a + 4.4], rows: [8.5, 10], delay: 0.35, tiles: [3, 4, 5, 6, 7, 8, 9, 10].map((dx) => [a + dx, 10]) },
        { type: 'muncul', at: [a + 3.8, a + 4.4], rows: [8.5, 10], delay: 0.35, tiles: [5, 6, 9, 10].map((dx) => [a + dx, 8]) },
      ];
    case 'jambatanKejar':
      // The planks drop one by one behind you: don't stop!
      return [3, 4, 5, 6, 7, 8, 9, 10].map((dx, i) => ({ type: 'runtuh', at: [a + 3.6, a + 4.3], rows: [8.5, 10], delay: 0.1 + i * 0.16, tiles: [[a + dx, 10]] }));
    case 'buaya':
      return [{ type: 'buaya', at: [a + 2.6, a + 3.4], x: a + 6, row: 10, on: 0.7, off: 1.1, bursts: 4 }];
    // On a hill (top at a+5..a+8, 4 up).
    case 'batuGolek':
      return [{ type: 'batu', at: [a + 1.5, a + 2.5], x: a + 9, y: 4.7, speed: fast(3.5, 0.15) }];
    case 'bukitRuntuh':
      return [{ type: 'runtuh', at: [a + 5.3, a + 6], rows: [3, 6.5], delay: 0.1, tiles: [7, 8].flatMap((dx) => [6, 7, 8, 9, 10, 11].map((y) => [a + dx, y])) }];
    case 'pakuBukit':
      return [{ type: 'paku', at: [a + 5, a + 5.8], rows: [3, 6.5], tiles: [[a + 7, 5]] }];
    // On an open (or fake) drain at a+4..a+5: something waits on the far side.
    case 'pakuSeberang':
      return [{ type: 'paku', at: [a + 3.7, a + 4.5], tiles: [[a + 6, 9]] }];
    case 'runtuhSeberang':
      return [{ type: 'runtuh', at: [a + 6, a + 7.5], delay: 0.12, tiles: [[a + 6, 10], [a + 7, 10], [a + 6, 11], [a + 7, 11]] }];
    case 'durianSeberang':
      return [{ type: 'durian', at: [a + 3.9, a + 4.7], x: a + 6.2, y0: 5.5, speed: 8, top: { from: a + 1.5 } }];
    // On a raised step at a+3..a+5: the far side caves in, or nails wait on top.
    case 'runtuhTangga':
      return [{ type: 'runtuh', at: [a + 3, a + 5.5], rows: [7, 8.5], tiles: [[a + 6, 10], [a + 7, 10], [a + 6, 11], [a + 7, 11]] }];
    case 'pakuTangga':
      return [{ type: 'paku', at: [a + 3.8, a + 4.4], rows: [6.5, 8.5], tiles: [[a + 5, 7]] }];
    default:
      return [];
  }
}

/**
 * Rolls the tricks for `ground` (from buildGround): one per section, picked at random from what
 * suits its ground, plus sometimes the house running off at the end. `change` ({ section, kind })
 * asks for a trick unlike `kind` at that section (after a death there). Returns a level
 * definition for parseLevel().
 */
export function rollTraps(ground, rng = Math.random, change = null) {
  const traps = [];
  const kinds = [];
  const map = ground.map.map((row) => [...row]); // this try's map: the ground, plus any fake patches
  const patches = [];
  for (const [i, { x, ground: g }] of ground.sections.entries()) {
    // Never the same trick, or one that looks like it (LOOKS), twice in a row; and after a death,
    // not again where it happened.
    const avoid = [kinds.at(-1), i === change?.section ? change.kind : null].filter(Boolean).map(family);
    const kind = pickTrick(g, rng, avoid);
    kinds.push(kind);
    traps.push(...trapsFor(kind, x, ground.n, rng));
    if (kind === 'retak') {
      for (const dx of [4, 5]) [map[10][x + dx], map[11][x + dx], patches[patches.length]] = ['=', '~', x + dx];
    }
  }
  // At the end: the house may run off, at the very last moment, to the other end of the last
  // stretch. Not on levels 1 and 2, which have only the tricks their card counts.
  const end = ground.w - END;
  const last = ground.n <= 2 ? 1 : rng();
  if (last < 0.3) traps.push({ type: 'pintu', at: [ground.w - 4.2, ground.w - 3.6], to: [end + 1, 9] });
  else if (last < 0.8) {
    // The house is locked, and the key lies far back down the road: on the road, a bridge or a
    // hilltop, somewhere no trick changes.
    const touched = new Set([...traps.flatMap((t) => (t.tiles ?? []).map(([x]) => x)), ...patches]);
    const spots = [];
    for (let x = Math.max(2, ground.w - 35); x <= ground.w - 14; x++) {
      if (touched.has(x)) continue;
      let y = 0;
      while (y < 12 && !'#HB'.includes(ground.map[y][x])) y++;
      // Only where you can always get to: the road, a bridge, a step or a plain hill; never the
      // top of a tunnel's hill (y 4), which may have no way up.
      if (y >= 6 && y < 12 && ground.map[y - 1][x] === '.') spots.push([x, y - 1]);
    }
    if (spots.length) traps.push({ type: 'kunci', at: [ground.w - 4.2, ground.w - 3.6], key: pick(rng, spots) });
  }
  return { name: ground.name, hint: ground.hint, map: map.map((row) => row.join('')), traps, decor: ground.decor, kinds };
}
