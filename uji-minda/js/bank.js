// Uji Minda's questions: about 60 patterns over 8 domains, each making a fresh question from a
// seeded random source, so one seed gives everyone the same test (Cabaran Harian).
//
// A pattern is fn(t, level) → question, where t = tools(rng) and level is 1–4. A question:
//   { kind, text, why, answer, … }
//   kind 'choice':   options [{ key, html }], answer a key; pictures: true for a 2×2 grid
//   kind 'input':    a typed answer (digits or letters, compared without spaces, upper case);
//                    supported, but no pattern uses it: memory answers are picked from options
//   kind 'cells':    pick `limit` squares of an n×n grid (cells: n); answer '0,4,7'
//   kind 'sequence': press 1–4 in the order they flashed (sequence: [..]); answer '1423'
//   kind 'search':   tap the one left arrow in an n×n grid (search: n); answer its index
//   text: HTML; visual / seq: HTML shown above the answers; stim + seconds: shown first, to
//   memorise, then hidden. Every string here is made in this file (nothing typed by a player).
//
// Shapes are drawn (small SVGs), never text symbols, so they look the same on every phone.
import { shuffle as shuffleWith } from '../../shared/rng.js';
import { iconSvg } from '../../shared/icons.js';

export const DOMAINS = [
  'Abstrak', 'Visual & Spatial', 'Numerik', 'Memori Kerja', 'Logik', 'Kelajuan Pemprosesan', 'Verbal', 'Pemikiran Kritis',
];
/** Short names, for the radar chart. */
export const DOMAIN_SHORT = ['Abstrak', 'Spatial', 'Numerik', 'Memori', 'Logik', 'Kelajuan', 'Verbal', 'Kritis'];

/** Random helpers on a seeded source. */
export function tools(rng) {
  const R = (a, b) => a + Math.floor(rng() * (b - a + 1));
  return {
    R,
    pick: (list) => list[R(0, list.length - 1)],
    shuffle: (list) => shuffleWith([...list], rng),
  };
}

export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- drawing ----------

const SHAPE_PATHS = {
  bulat: '<circle cx="12" cy="12" r="8.5"/>',
  segitiga: '<path d="M12 3.2 21 19.6H3z"/>',
  segiempat: '<rect x="4" y="4" width="16" height="16" rx="1.5"/>',
  wajik: '<path d="M12 2.6 21.4 12 12 21.4 2.6 12z"/>',
  bintang: '<path d="m12 2.6 2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.8l-5.8 3.3 1.4-6.4-4.9-4.4 6.5-.7z"/>',
  tambah: '<path d="M9.2 3h5.6v6.2H21v5.6h-6.2V21H9.2v-6.2H3V9.2h6.2z"/>',
};
export const SHAPES = Object.keys(SHAPE_PATHS);
const SHAPE_NAMES = { bulat: 'bulatan', segitiga: 'segi tiga', segiempat: 'segi empat', wajik: 'wajik', bintang: 'bintang', tambah: 'tambah' };

/** A shape as a small inline SVG, in the text's colour. */
export const shapeSvg = (s) => `<svg class="um-shape" viewBox="0 0 24 24" aria-label="${SHAPE_NAMES[s]}" role="img"><g fill="currentColor">${SHAPE_PATHS[s]}</g></svg>`;
/**
 * `n` of shape `s`, as an answer: { key, html }. At most 3 to a row (CSS .stack), so 4 lie as
 * 3 + 1 wherever they show: in the matrix and among the answers alike.
 */
const rep = (s, n) => ({ key: `${s}×${n}`, html: `<span class="um-shapes stack">${shapeSvg(s).repeat(n)}</span>` });
/** A row of shapes (a list of names), as an answer. */
const row = (list) => ({ key: list.join(' '), html: `<span class="um-shapes">${list.map(shapeSvg).join('')}</span>` });
/** The "?" in a picture, in the theme colour. */
const Q = '<span class="um-q">?</span>';

/** An n×n grid of squares, `cells` filled (and one `mark`ed square), as an answer. */
function tile(cells, n = 3, { mark = -1, fold = false } = {}) {
  const set = [...new Set(cells)].sort((a, b) => a - b);
  const size = n * 24 + 10;
  const rects = range(n * n).map((i) => {
    const cls = i === mark ? 't-mark' : set.includes(i) ? 't-on' : 't-off';
    return `<rect class="${cls}" x="${5 + (i % n) * 24}" y="${5 + Math.floor(i / n) * 24}" width="22" height="22" rx="3"/>`;
  }).join('');
  const line = fold ? `<line class="t-fold" x1="${size / 2}" y1="1" x2="${size / 2}" y2="${size - 1}"/>` : '';
  return { key: `t${n}:${set.join(',')}:${mark}`, html: `<svg class="um-tile" viewBox="0 0 ${size} ${size}" role="img" aria-label="Grid">${rects}${line}</svg>` };
}

/**
 * Rows of "left → right" (or another `sign`, such as =) in columns, so the sides and the signs
 * line up: left sides to the right, signs in one column, right sides to the left.
 */
const mapping = (rows, sign = '→') => `<div class="um-map">${rows.map(([a, b]) => `<span>${a}</span><i>${sign}</i><span>${b}</span>`).join('')}</div>`;

/** A grid of boxes for a picture (n across). */
const matrix = (items, n = 3) => `<div class="um-matrix" style="--n:${n}">${items.map((x) => `<div>${x}</div>`).join('')}</div>`;

// ---------- questions ----------

/** A plain-text option (key and html the same text). */
const plain = (v) => (typeof v === 'object' ? v : { key: String(v), html: esc(v) });

/**
 * A multiple-choice question: the answer and up to 4 wrong ones (duplicates of the answer or of
 * each other dropped), shuffled.
 */
function choice(t, text, answer, wrong, why, extra = {}) {
  const a = plain(answer);
  const seen = new Set([a.key]);
  const others = [];
  for (const w of wrong.map(plain)) {
    if (seen.has(w.key)) continue;
    seen.add(w.key);
    others.push(w);
  }
  const options = t.shuffle([a, ...t.shuffle(others).slice(0, 4)]);
  return { kind: 'choice', text, answer: a.key, options, why, ...extra };
}

/**
 * A number question: wrong answers near the right one (never below 0). `unit` (say ' km') is
 * shown after each number.
 */
function num(t, text, answer, why, { unit = '', ...extra } = {}) {
  const near = t.shuffle([-1, 1, -2, 2, -3, 3, 5, -5]).map((d) => answer + d).filter((x) => x >= 0).slice(0, 4);
  const q = choice(t, text, answer, near, why, extra);
  if (unit) q.options = q.options.map((o) => ({ ...o, html: `${o.html}${esc(unit)}` }));
  return q;
}

/** Number options smallest first, as a list of numbers reads best. */
const byValue = (options) => [...options].sort((a, b) => Number(a.key) - Number(b.key));
const sorted = (q) => ({ ...q, options: byValue(q.options) });

/** Shown first to memorise, for `seconds` (fewer at higher levels). */
const memorise = (q, stim, level, seconds = Math.max(3, 6 - Math.floor(level / 2))) => ({ ...q, stim, seconds });

export const PATTERNS = [];
const add = (d, name, fn) => PATTERNS.push({ d, name, fn });

// ---------- 0 Abstrak ----------

add(0, 'Matriks Raven 3×3', (t) => {
  const s = t.shuffle(SHAPES).slice(0, 3);
  const k = t.R(1, 2);
  return choice(t, 'Lengkapkan matriks di bawah:', rep(s[2], k + 2),
    [rep(s[1], k + 2), rep(s[2], k + 1), rep(s[0], k + 2), rep(s[2], k)],
    'Jenis bentuk kekal pada setiap baris; bilangannya bertambah satu setiap lajur.',
    { visual: matrix(range(9).map((i) => (i === 8 ? Q : rep(s[Math.floor(i / 3)], k + (i % 3)).html))), pictures: true });
});

add(0, 'Visual XOR', (t, l) => {
  const a = t.shuffle(range(9)).slice(0, 3 + (l % 3));
  const b = t.shuffle(range(9)).slice(0, 4);
  const xor = range(9).filter((i) => a.includes(i) !== b.includes(i));
  return choice(t, 'Gabungkan dua grid (XOR): petak yang bertindih dibuang.', tile(xor),
    [tile(a), tile(b), tile(range(9).filter((i) => a.includes(i) || b.includes(i))), tile(range(9).filter((i) => a.includes(i) && b.includes(i)))],
    'XOR mengekalkan petak yang aktif pada satu grid sahaja.',
    { visual: matrix([tile(a).html, '<b>XOR</b>', tile(b).html]), pictures: true });
});

add(0, 'Visual AND / OR', (t) => {
  const a = t.shuffle(range(9)).slice(0, 4);
  const b = t.shuffle(range(9)).slice(0, 4);
  const and = t.R(0, 1) === 1;
  const c = range(9).filter((i) => (and ? a.includes(i) && b.includes(i) : a.includes(i) || b.includes(i)));
  return choice(t, and ? 'Pilih petak yang aktif dalam <b>kedua-dua</b> grid (AND):' : 'Pilih petak yang aktif dalam <b>sekurang-kurangnya satu</b> grid (OR):',
    tile(c), [tile(a), tile(b), tile(range(9).filter((i) => !c.includes(i)))],
    `Gunakan ${and ? 'persilangan (AND)' : 'kesatuan (OR)'} kedua-dua grid.`,
    { visual: matrix([tile(a).html, `<b>${and ? 'AND' : 'OR'}</b>`, tile(b).html]), pictures: true });
});

add(0, 'Siri Visual', (t) => {
  const s = t.shuffle(SHAPES);
  const k = t.R(0, 4);
  const answer = s[(k + 11) % 6];
  return choice(t, 'Apakah bentuk yang melengkapkan corak ini?', row([answer]),
    s.filter((x) => x !== answer).map((x) => row([x])),
    'Siri mengulang enam bentuk dalam kitaran yang sama.',
    { seq: `<span class="um-shapes">${range(11).map((i) => shapeSvg(s[(k + i) % 6])).join('')}</span> ${Q}`, pictures: true });
});

add(0, 'Visual Ganjil', (t) => {
  const s = t.pick(SHAPES);
  const a = t.pick(SHAPES.filter((x) => x !== s));
  const n = t.R(2, 4);
  const odd = { key: `ganjil:${s}:${n}:${a}`, html: `<span class="um-shapes stack">${shapeSvg(s).repeat(n - 1)}${shapeSvg(a)}</span>` };
  return choice(t, 'Pilih kumpulan yang berbeza daripada yang lain:', odd,
    range(4).map((i) => rep(s, i + 1)),
    'Hanya satu kumpulan mencampurkan dua jenis bentuk.', { pictures: true });
});

add(0, 'Analogi Visual', (t) => {
  const [a, b, c] = t.shuffle(SHAPES);
  return choice(t, 'Lengkapkan analogi ini:', rep(c, 3), [rep(c, 1), rep(c, 2), rep(b, 3), rep(a, 3)],
    'Satu bentuk menjadi tiga bentuk yang sama.',
    { visual: mapping([[shapeSvg(a), rep(a, 3).html], [shapeSvg(c), Q]]), pictures: true });
});

// ---------- 1 Visual & Spatial ----------

const rot = (x) => (x % 3) * 3 + 2 - Math.floor(x / 3); // 90° clockwise, on a 3×3 grid
const mirror = (x) => Math.floor(x / 3) * 3 + 2 - (x % 3); // left–right

add(1, 'Putaran Mental', (t) => {
  const a = [0, 3, 6, 7, 8, 5];
  const k = t.R(1, 3);
  let c = a;
  let m = 0;
  for (let i = 0; i < k; i++) {
    c = c.map(rot);
    m = rot(m);
  }
  const draw = (cells, mark) => tile(cells.filter((x) => x !== mark), 3, { mark });
  return choice(t, `Putar rajah ${k * 90}° mengikut arah jam:`, draw(c, m),
    [draw(a, 0), draw(c.map(mirror), mirror(m)), draw(c, c.find((x) => x !== m)), draw(a.map(mirror), mirror(0))],
    'Putar semua petak berserta penanda jingga mengikut arah jam.',
    { visual: draw(a, 0).html, pictures: true });
});

add(1, 'Pantulan Cermin', (t, l) => {
  // A shape that isn't its own mirror image (or the answer would also be the original).
  let a;
  do a = t.shuffle(range(9)).slice(0, 3 + (l % 3));
  while (tile(a).key === tile(a.map(mirror)).key);
  return choice(t, 'Pilih pantulan cermin (kiri ke kanan) bagi rajah ini:', tile(a.map(mirror)),
    [tile(a), tile(a.map((x) => 8 - x)), tile(a.map((x) => (x % 3) * 3 + Math.floor(x / 3)))],
    'Lajur kiri dan kanan bertukar tempat.', { visual: tile(a).html, pictures: true });
});

// ---------- paper folding ----------
// A square sheet with holes on a 4×4 layout (cell = row * 4 + col). It is folded in half (the
// flap laid over the other half), punched through, and opened: each hole and its mirror image
// across the fold.

/** How the sheet folds: which half stays (and gets punched), and the mirror across the crease. */
const FOLDS = {
  kanan: { stays: (c) => c % 4 >= 2, mirror: (c) => Math.floor(c / 4) * 4 + 3 - (c % 4), vertical: true, arrow: 'M20 30Q35 10 50 30M50 30l-6.6-2.2M50 30l-.2-7' },
  kiri: { stays: (c) => c % 4 <= 1, mirror: (c) => Math.floor(c / 4) * 4 + 3 - (c % 4), vertical: true, arrow: 'M50 30Q35 10 20 30M20 30l6.6-2.2M20 30l.2-7' },
  bawah: { stays: (c) => c >= 8, mirror: (c) => (3 - Math.floor(c / 4)) * 4 + (c % 4), vertical: false, arrow: 'M24 20Q8 35 24 50M24 50l-1.5-6.8M24 50l-6.9-1' },
  atas: { stays: (c) => c < 8, mirror: (c) => (3 - Math.floor(c / 4)) * 4 + (c % 4), vertical: false, arrow: 'M24 50Q8 35 24 20M24 20l-1.5 6.8M24 20l-6.9 1' },
};
const S = 60; // the sheet's side, in a 70-unit panel
const cellCentre = (c) => [5 + (S / 4) * (c % 4) + S / 8, 5 + (S / 4) * Math.floor(c / 4) + S / 8];
const holeDots = (cells) => cells.map((c) => { const [x, y] = cellCentre(c); return `<circle class="hole" cx="${x}" cy="${y}" r="4.2"/>`; }).join('');
const crease = (f) => (f.vertical ? '<line class="crease" x1="35" y1="5" x2="35" y2="65"/>' : '<line class="crease" x1="5" y1="35" x2="65" y2="35"/>');
/** The half that stays, as a rectangle. */
const halfRect = (key) => ({ kanan: [35, 5, 30, 60], kiri: [5, 5, 30, 60], bawah: [5, 35, 60, 30], atas: [5, 5, 60, 30] })[key];

/** The three steps: the sheet and how it folds → folded → punched. */
function foldSteps(key, punched) {
  const f = FOLDS[key];
  const [hx, hy, hw, hh] = halfRect(key);
  const panel = (dx, body) => `<g transform="translate(${dx} 0)">${body}</g>`;
  const step1 = `<rect class="paper" x="5" y="5" width="${S}" height="${S}" rx="2"/>${crease(f)}<path class="fold-arrow" d="${f.arrow}"/>`;
  const folded = `<rect class="ghost" x="5" y="5" width="${S}" height="${S}" rx="2"/><rect class="flap" x="${hx}" y="${hy}" width="${hw}" height="${hh}" rx="2"/>`;
  const next = (x) => `<path class="next" d="M${x} 35h14m-5-5 5 5-5 5"/>`;
  return `<svg class="um-paper" viewBox="0 0 262 70" role="img" aria-label="Kertas dilipat ke ${key}, kemudian ditebuk">${panel(0, step1)}${next(72)}${panel(96, folded)}${next(168)}${panel(192, folded + holeDots(punched))}</svg>`;
}

/** An opened sheet with `cells` holed, as an answer. */
const openSheet = (key, cells) => {
  const set = [...new Set(cells)].sort((a, b) => a - b);
  return { key: `lubang:${set.join(',')}`, html: `<svg class="um-paper opened" viewBox="0 0 70 70" role="img" aria-label="${set.length} lubang"><rect class="paper" x="5" y="5" width="${S}" height="${S}" rx="2"/>${crease(FOLDS[key])}${holeDots(set)}</svg>` };
};

add(1, 'Lipatan Kertas', (t, l) => {
  // Easier: folded left to right, one hole. Harder: any of the four folds, and two holes.
  const key = l <= 2 ? 'kanan' : t.pick(Object.keys(FOLDS));
  const f = FOLDS[key];
  const n = l <= 2 ? 1 : l === 3 ? t.R(1, 2) : 2;
  const punched = t.shuffle(range(16).filter(f.stays)).slice(0, n);
  const other = key === 'kanan' || key === 'kiri' ? FOLDS.bawah : FOLDS.kanan;
  // Copied across the crease instead of mirrored (the classic slip).
  const shift = (c) => (f.vertical ? c + (c % 4 >= 2 ? -2 : 2) : c + (c >= 8 ? -8 : 8));
  return choice(t, 'Kertas dilipat, kemudian ditebuk. Apakah kedudukan lubang apabila kertas dibuka semula?',
    openSheet(key, [...punched, ...punched.map(f.mirror)]),
    [
      openSheet(key, punched),
      openSheet(key, [...punched, ...punched.map(other.mirror)]),
      openSheet(key, [...punched, ...punched.map(shift)]),
      openSheet(key, [...punched, ...punched.map((c) => other.mirror(f.mirror(c)))]),
    ],
    'Setiap lubang menembusi dua lapisan, jadi ia muncul semula sebagai pantulan merentasi garis lipatan.',
    { visual: foldSteps(key, punched), pictures: true });
});

add(1, 'Bentangan Kubus', (t) => {
  const s = t.shuffle(['A', 'B', 'C', 'D', 'E', 'F']);
  const pairs = [3, 4, 5, 0, 1, 2];
  const i = t.R(0, 5);
  const pos = [[1, 0], [0, 1], [1, 1], [1, 2], [2, 1], [3, 1]];
  // The net (touching squares), an arrow, and the folded cube with a ? on top.
  const C = 34;
  const net = pos.map(([x, y], j) =>
    `<rect x="${4 + x * C}" y="${4 + y * C}" width="${C}" height="${C}"/><text x="${4 + x * C + C / 2}" y="${4 + y * C + C / 2 + 1}">${s[j]}</text>`).join('');
  const cube = '<path class="top" d="M246 14 286 36 246 58 206 36z"/><path class="left" d="M206 36 246 58V104L206 82z"/><path class="right" d="M246 58 286 36V82L246 104z"/><text class="q" x="246" y="37">?</text>';
  const svg = `<svg class="um-net" viewBox="0 0 292 114" role="img" aria-label="Bentangan kubus dilipat menjadi kubus">${net}<path class="arrow" d="M152 57h34m-7-6 7 6-7 6"/>${cube}</svg>`;
  const q = choice(t, `Jika bentangan ini dilipat menjadi kubus, permukaan manakah bertentangan dengan <b>${s[i]}</b>?`,
    s[pairs[i]], s.filter((_, j) => j !== i && j !== pairs[i]),
    'Pada bentangan salib, atas bertentangan dengan bawah, kiri dengan kanan, dan tengah dengan hujung.', { visual: svg, tiles: true });
  // The letters as a row of boxes, in order (A B D E F).
  return { ...q, options: [...q.options].sort((a, b) => a.key.localeCompare(b.key)) };
});

add(1, 'Kiraan Kubus', (t, l) => {
  const h = range(4).map(() => t.R(1, l + 2));
  return num(t, 'Setiap nombor ialah tinggi satu timbunan kubus. Berapakah jumlah kubus semuanya?',
    h.reduce((a, b) => a + b, 0), 'Jumlahkan tinggi keempat-empat timbunan.', { visual: matrix(h, 2) });
});

add(1, 'Cebisan Hilang', (t) => {
  const a = t.shuffle(range(9)).slice(0, 5);
  const missing = t.pick(a);
  return choice(t, 'Petak manakah yang hilang daripada grid kanan, berbanding grid kiri?', tile([missing]),
    t.shuffle(range(9).filter((i) => !a.includes(i))).slice(0, 4).map((i) => tile([i])),
    'Bandingkan kedua-dua grid untuk mencari petak yang hilang.',
    { visual: matrix([tile(a).html, tile(a.filter((x) => x !== missing)).html], 2), pictures: true });
});

add(1, 'Pandangan Hadapan', (t, l) => {
  const h = range(3).map(() => t.R(1, l + 2));
  const b = range(3).map(() => t.R(1, l + 2));
  return choice(t, 'Dua baris timbunan kubus (tinggi setiap timbunan). Dari hadapan, berapakah tinggi yang kelihatan bagi setiap lajur?',
    h.map((x, i) => Math.max(x, b[i])).join(' '),
    [h.join(' '), b.join(' '), h.map((x, i) => x + b[i]).join(' '), h.map((x, i) => Math.min(x, b[i])).join(' ')],
    'Dari hadapan, hanya timbunan yang paling tinggi dalam setiap lajur kelihatan.', { visual: matrix([...h, ...b]) });
});

add(1, 'Bentuk Tersembunyi', (t) => {
  const n = t.R(2, 4);
  return num(t, `Berapakah jumlah segi empat sama (semua saiz) dalam grid ${n}×${n}?`,
    range(n).reduce((s, i) => s + (i + 1) ** 2, 0), `Jumlahnya 1² + 2² + … + ${n}².`, { visual: tile([], n).html });
});

add(1, 'Padanan Siluet', (t) => {
  const a = t.shuffle(range(9)).slice(0, 4);
  return choice(t, 'Pilih siluet yang sepadan dengan kedudukan bentuk di bawah:', tile(a),
    t.shuffle(range(9).filter((x) => !a.includes(x))).slice(0, 4).map((x) => tile([...a.slice(1), x])),
    'Siluet mengikut kedudukan tepat setiap bentuk.',
    { visual: matrix(range(9).map((i) => (a.includes(i) ? shapeSvg(t.pick(SHAPES)) : '<span class="um-dot">·</span>'))), pictures: true });
});

// ---------- 2 Numerik ----------

add(2, 'Dua Jujukan Berselang', (t) => {
  const a = t.R(2, 9);
  const b = t.R(20, 40);
  const k = t.R(2, 5);
  return num(t, 'Apakah nombor seterusnya?', b - 3 * k,
    `Dua jujukan berselang: satu didarab 2, satu lagi ditolak ${k}.`,
    { seq: `${a}, ${b}, ${a * 2}, ${b - k}, ${a * 4}, ${b - 2 * k}, ${a * 8}, ${Q}` });
});

add(2, 'Piramid Nombor', (t) => {
  const [a, b, c] = [t.R(2, 9), t.R(2, 9), t.R(2, 9)];
  return num(t, 'Lengkapkan nombor di puncak piramid:', a + 2 * b + c,
    'Setiap petak ialah hasil tambah dua petak di bawahnya.',
    { visual: `<div class="um-pyramid" role="img" aria-label="Piramid: ? di puncak; ${a + b} dan ${b + c}; ${a}, ${b} dan ${c}"><div><b class="top">?</b></div><div><b>${a + b}</b><b>${b + c}</b></div><div><b>${a}</b><b>${b}</b><b>${c}</b></div></div>` });
});

add(2, 'Penimbang Logik', (t) => {
  const a = t.R(2, 5);
  const b = t.R(1, 4);
  const dot = shapeSvg('bulat');
  return num(t, 'Berapa bulatan yang mengimbangi baris kedua?', a + b,
    `Satu segi empat sama dengan ${a} bulatan.`,
    { visual: mapping([[`<span class="um-shapes">${dot.repeat(a)}</span>`, shapeSvg('segiempat')], [`${shapeSvg('segiempat')}<span class="um-shapes">${dot.repeat(b)}</span>`, Q]], '=') });
});

add(2, 'Operator Hilang', (t) => {
  const a = t.R(3, 9);
  const b = t.R(2, 8);
  return choice(t, `Apakah operasi yang betul?<br>${a} ? ${b} = ${a * b}`, '×', ['+', '−', '÷'], `${a} × ${b} = ${a * b}.`);
});

add(2, 'Operator Rekaan', (t, l) => {
  const [a, b, k] = [t.R(2, 9), t.R(2, 9), t.R(2, l + 3)];
  const star = shapeSvg('bintang'); // drawn, as a made-up operator
  return num(t, `Jika x ${star} y = ${k}x + y, berapakah ${a} ${star} ${b}?`, k * a + b, `${k}(${a}) + ${b} = ${k * a + b}.`);
});

add(2, 'Pemetaan Nombor', (t) => {
  const a = t.R(4, 12);
  const k = t.R(1, 4);
  return num(t, 'Cari output yang melengkapkan pemetaan ini:', a * (a + k), `Peraturannya x × (x + ${k}).`,
    { visual: mapping([[1, 1 + k], [2, 2 * (2 + k)], [3, 3 * (3 + k)], [a, Q]]) });
});

add(2, 'Petak Ajaib', (t) => {
  const k = t.R(0, 12);
  const a = [8, 1, 6, 3, 5, 7, 4, 9, 2].map((x) => x + k);
  const i = t.R(0, 8);
  return num(t, 'Setiap baris, lajur dan pepenjuru mempunyai jumlah yang sama. Cari nilai ?', a[i],
    `Jumlah setiap baris ialah ${15 + 3 * k}.`, { visual: matrix(a.map((x, j) => (j === i ? Q : x))) });
});

/**
 * Sums of shapes, one per row (each row: shapes joined by +, then = and the total), a line, then
 * the shape asked for = ?.
 */
const equations = (rows, ask) => {
  const side = (list) => `<span class="l">${list.map(shapeSvg).join('<i class="op">+</i>')}</span>`;
  const row = ([list, total]) => `${side(list)}<i>=</i><span class="r">${total}</span>`;
  const label = rows.map(([list, total]) => `${list.map((s) => SHAPE_NAMES[s]).join(' tambah ')} sama dengan ${total}`).join('; ');
  return `<div class="um-eq" role="img" aria-label="${label}; ${SHAPE_NAMES[ask]} sama dengan berapa?">${rows.map(row).join('')}<hr>${side([ask])}<i>=</i><span class="r">${Q}</span></div>`;
};

add(2, 'Persamaan Bentuk', (t, l) => {
  // Not the plus shape: it would read as a sign.
  const [p, q, r] = t.shuffle(SHAPES.filter((s) => s !== 'tambah'));
  const [a, b, c] = [t.R(2, 6), t.R(1, 8), t.R(1, 9)];
  if (l <= 2) {
    const n = t.R(2, 3);
    return num(t, 'Berapakah nilai bentuk ini?', b, `${n} ${SHAPE_NAMES[p]} = ${n * a}, jadi satu = ${a}; ${a + b} − ${a} = ${b}.`,
      { visual: equations([[Array(n).fill(p), n * a], [[p, q], a + b]], q) });
  }
  return num(t, 'Berapakah nilai bentuk ini?', c,
    `${SHAPE_NAMES[p]} = ${a}, ${SHAPE_NAMES[q]} = ${b}, jadi ${SHAPE_NAMES[r]} = ${b + c} − ${b} = ${c}.`,
    { visual: equations([[[p, p], 2 * a], [[p, q], a + b], [[q, r], b + c]], r) });
});

add(2, 'Klasifikasi Nombor', (t) => {
  const k = t.R(3, 8);
  return choice(t, 'Nombor manakah yang bukan gandaan nombor yang sama seperti yang lain?', k * 6 + 1,
    range(4).map((i) => k * (i + 2)), `Yang lain ialah gandaan ${k}.`);
});

add(2, 'Mesin Fungsi', (t) => {
  const [k, b, x] = [t.R(2, 6), t.R(1, 8), t.R(5, 12)];
  return num(t, 'Apakah output mesin fungsi ini?', k * x + b, `Formulanya (${k} × input) + ${b}.`,
    { visual: mapping([[1, k + b], [2, 2 * k + b], [3, 3 * k + b], [x, Q]]) });
});

add(2, 'Pengesanan Ralat', (t) => {
  const [a, k, i] = [t.R(1, 9), t.R(3, 7), t.R(1, 4)];
  const s = range(6).map((j) => a + j * k);
  s[i] += 1;
  return choice(t, 'Nombor manakah yang merosakkan jujukan ini?', s[i], s.filter((_, j) => j !== i),
    `Bezanya sepatutnya +${k} setiap kali.`, { seq: s.join(', ') });
});

add(2, 'Siri Nombor', (t, l) => {
  const kinds = l <= 2 ? ['double', 'triple', 'add'] : ['squares', 'growing', 'fibonacci', 'double'];
  const kind = t.pick(kinds);
  let s;
  let why;
  if (kind === 'double' || kind === 'triple') {
    const k = kind === 'double' ? 2 : 3;
    const a = kind === 'double' ? t.R(1, 6) : t.R(1, 3);
    s = range(5).map((i) => a * k ** i);
    why = `Setiap nombor didarab ${k}.`;
  } else if (kind === 'add') {
    const [a, k] = [t.R(1, 20), t.R(3, 9)];
    s = range(5).map((i) => a + i * k);
    why = `Setiap nombor ditambah ${k}.`;
  } else if (kind === 'squares') {
    const a = t.R(1, 5);
    s = range(5).map((i) => (a + i) ** 2);
    why = `Nombor kuasa dua: ${a}², ${a + 1}², ${a + 2}², …`;
  } else if (kind === 'growing') {
    const [a, k] = [t.R(1, 10), t.R(1, 3)];
    s = [a];
    for (let i = 0; i < 4; i++) s.push(s[i] + k + i);
    why = `Bezanya bertambah satu setiap kali: +${k}, +${k + 1}, +${k + 2}, …`;
  } else {
    const [a, b] = [t.R(1, 4), t.R(2, 5)];
    s = [a, b];
    while (s.length < 6) s.push(s[s.length - 1] + s[s.length - 2]);
    why = 'Setiap nombor ialah hasil tambah dua nombor sebelumnya.';
  }
  const answer = s.pop();
  const [x, y] = s.slice(-2);
  const wrong = [y + (y - x), y * 2, y + 2 * (y - x), answer + 2, answer - 2, answer + 4].filter((v) => v > 0);
  return sorted(choice(t, 'Apakah nombor seterusnya dalam pola ini?', answer, wrong, why, { seq: `${s.join(', ')}, ${Q}` }));
});

/** Units: [the bigger unit, the smaller, how many of the smaller in one, the range of amounts]. */
const UNITS = [
  ['jam', 'minit', 60, [2, 12]], ['minit', 'saat', 60, [2, 10]], ['hari', 'jam', 24, [2, 7]],
  ['minggu', 'hari', 7, [3, 12]], ['tahun', 'bulan', 12, [2, 10]], ['meter', 'sentimeter', 100, [2, 9]],
  ['kilogram', 'gram', 1000, [2, 9]], ['kilometer', 'meter', 1000, [2, 9]], ['dekad', 'tahun', 10, [2, 9]],
];

add(2, 'Penukaran Unit', (t) => {
  const [big, small, f, [lo, hi]] = t.pick(UNITS);
  const n = t.R(lo, hi);
  const answer = n * f;
  // The usual slips: one unit only, one too few or many, or the wrong number in a unit.
  const slips = (f >= 100 ? [10, 100, 1000] : [10, 12, 24, 30, 60, 100]).filter((g) => g !== f).map((g) => n * g);
  const wrong = [f, (n - 1) * f, (n + 1) * f, ...t.shuffle(slips).slice(0, 2)];
  return sorted(choice(t, `Berapa ${small} dalam <b>${n} ${big}</b>?`, answer, wrong, `1 ${big} = ${f} ${small}, jadi ${n} × ${f} = ${answer}.`));
});

// ---------- 3 Memori Kerja ----------

const OBJECTS = ['Kunci', 'Jam', 'Payung', 'Gunting', 'Buku', 'Loceng', 'Kamera', 'Cawan', 'Pensel', 'Kasut', 'Topi', 'Botol'];
const digitsBox = (list) => `<div class="um-digits">${list.join(' ')}</div>`;
const wordsBox = (list) => `<div class="um-words">${list.map(esc).join(' · ')}</div>`;
/** An object as a drawing (shared/icons.js), with its name for screen readers. */
const objectSvg = (name) => iconSvg(name.toLowerCase()).replace('aria-hidden="true"', `role="img" aria-label="${name}"`);
const objectOption = (name) => ({ key: name, html: objectSvg(name) });
const objectsBox = (list) => `<div class="um-objects">${list.map(objectSvg).join('')}</div>`;

/** At most this many digits (or steps) to memorise. */
export const MAX_DIGITS = 8;
/** 4 digits at level 1, up to 7 at level 4 (never more than MAX_DIGITS). */
const digitCount = (l) => Math.min(MAX_DIGITS, l + 3);

/** A sequence as an option: its items spaced out (key: the items joined). */
const seqOption = (list, sep = ' ') => ({ key: list.join(''), html: `<span class="um-nowrap">${list.join(sep)}</span>` });

/**
 * Near misses of a sequence, as wrong options: two neighbours swapped, one item changed, the
 * order shifted by one, and `extra` (say, the sequence the other way round).
 */
function nearMisses(t, list, change, extra = []) {
  const out = [...extra];
  for (let n = 0; n < 3; n++) {
    const i = t.R(0, list.length - 2);
    const b = [...list];
    [b[i], b[i + 1]] = [b[i + 1], b[i]];
    out.push(b);
  }
  for (let n = 0; n < 2; n++) {
    const i = t.R(0, list.length - 1);
    const b = [...list];
    b[i] = change(b[i]);
    out.push(b);
  }
  out.push([...list.slice(1), list[0]]);
  return out;
}

const nextDigit = (t) => (d) => (d + t.R(1, 9)) % 10;

const digitsBackward = (t, l) => {
  const a = range(digitCount(l)).map(() => t.R(0, 9));
  const back = [...a].reverse();
  return memorise(choice(t, 'Pilih digit tadi dalam urutan <b>songsang</b>:', seqOption(back),
    nearMisses(t, back, nextDigit(t), [a]).map((x) => seqOption(x)), `Urutan asal: ${a.join(' ')}.`), digitsBox(a), l);
};

const digitsForward = (t, l) => {
  const a = range(digitCount(l)).map(() => t.R(0, 9));
  return memorise(choice(t, 'Pilih digit tadi mengikut urutan asal:', seqOption(a),
    nearMisses(t, a, nextDigit(t), [[...a].reverse()]).map((x) => seqOption(x)), `Urutan asal: ${a.join(' ')}.`), digitsBox(a), l);
};

/** The digit at one position (as Memori Perkataan does for words). */
const digitAt = (t, l) => {
  const a = range(digitCount(l)).map(() => t.R(0, 9));
  const i = t.R(0, a.length - 1);
  // The neighbours' digits make the best wrong answers; then any other digit.
  const near = [a[i - 1], a[i + 1]].filter((d) => d !== undefined && d !== a[i]);
  const others = t.shuffle(range(10).filter((d) => d !== a[i] && !near.includes(d)));
  const q = choice(t, `Apakah digit di kedudukan <b>ke-${i + 1}</b> tadi?`, a[i], [...near, ...others].slice(0, 4),
    `Urutan asal: ${a.join(' ')}. Kedudukan ke-${i + 1} ialah ${a[i]}.`);
  return memorise(q, digitsBox(a), l);
};

add(3, 'Memori Spatial', (t, l) => {
  const n = l > 3 ? 5 : 4;
  const a = t.shuffle(range(n * n)).slice(0, l + 2).sort((x, y) => x - y);
  return memorise({ kind: 'cells', text: 'Pilih semula semua petak berwarna tadi:', answer: a.join(','), cells: n, limit: a.length,
    why: `Petak asal: ${a.map((x) => x + 1).join(', ')}.` }, tile(a, n).html, l);
});

add(3, 'Simon Says', (t, l) => {
  const a = range(l + 2).map(() => t.R(1, 4));
  return memorise({ kind: 'sequence', text: 'Tekan nombor mengikut urutan kilatan tadi:', answer: a.join(''), sequence: a,
    why: `Urutan kilatan: ${a.join(' → ')}.` }, '', l, a.length * 0.8 + 1);
});

const objectMissing = (t, l) => {
  const a = t.shuffle(OBJECTS);
  const n = l + 3;
  return memorise(choice(t, 'Objek manakah yang <b>tidak</b> dipaparkan tadi?', objectOption(a[n]), a.slice(0, n).map(objectOption),
    `Objek tadi: ${a.slice(0, n).join(', ')}. Yang tiada: ${a[n]}.`, { tiles: true }), objectsBox(a.slice(0, n)), l);
};

add(3, 'N-Back Bentuk', (t, l) => {
  const a = range(l + 4).map(() => t.pick(SHAPES));
  const b = a[a.length - 3];
  return memorise(choice(t, 'Apakah bentuk <b>dua langkah</b> sebelum bentuk terakhir tadi?', row([b]),
    SHAPES.filter((x) => x !== b).map((x) => row([x])), `Urutan asal ditunjukkan semula di sini.`,
  { pictures: true, whyHtml: row(a).html }), `<div class="um-big">${row(a).html}</div>`, l);
});

add(3, 'Pasangan Bentuk', (t, l) => {
  const a = t.shuffle(SHAPES).slice(0, Math.min(5, l + 2));
  const b = t.shuffle(range(9)).slice(0, a.length);
  const i = t.R(0, a.length - 1);
  return memorise(choice(t, `Apakah nombor pasangan bagi ${shapeSvg(a[i])} tadi?`, b[i], t.shuffle(range(9).filter((x) => x !== b[i])),
    `Pasangan asal: ${a.map((x, j) => `${SHAPE_NAMES[x]} = ${b[j]}`).join(', ')}.`),
  `<div class="um-pairs">${a.map((x, j) => `<span>${shapeSvg(x)} = ${b[j]}</span>`).join('')}</div>`, l);
});

const objectChanged = (t, l) => {
  const a = t.shuffle(OBJECTS).slice(0, l + 3);
  const i = t.R(0, a.length - 1);
  const b = [...a];
  b[i] = t.pick(OBJECTS.filter((x) => !a.includes(x)));
  return memorise(choice(t, 'Ini paparan baharu. Objek manakah yang baharu?', objectOption(b[i]),
    a.filter((_, j) => j !== i).map(objectOption), `${a[i]} diganti dengan ${b[i]}.`, { tiles: true, visual: objectsBox(b) }), objectsBox(a), l);
};

// Two kinds each, as one pattern, so they share a slot and the other memory tasks come up more.
add(3, 'Memori Digit', (t, l) => (t.R(0, 1) ? digitsForward(t, l) : digitsBackward(t, l)));
// In every test (rules.js MUST_HAVE).
add(3, 'Kedudukan Digit', digitAt);

/**
 * Words to remember for the whole test, in two groups: UiTM's values (i-DART: Ilmu, Disiplin,
 * Amanah, Rajin, Tanggungjawab; ESI: Excellence, Synergy, Integrity), and mental health. The
 * wrong answers come from the same group, so the right one can't be told apart by its topic.
 */
const RECALL_WORDS = [
  ['Ilmu', 'Disiplin', 'Amanah', 'Rajin', 'Tanggungjawab', 'Kecemerlangan', 'Sinergi', 'Integriti'],
  ['Ketenangan', 'Kesejahteraan', 'Empati', 'Daya Tahan', 'Kesedaran', 'Motivasi', 'Syukur', 'Keyakinan',
    'Emosi', 'Harapan', 'Sokongan', 'Meditasi'],
];

// In every test (rules.js RECALL): one word shown before the first question, asked at question
// 19 or 20. `remember` is the word the page shows first.
add(3, 'Ingatan Tertunda', (t) => {
  const group = t.pick(RECALL_WORDS);
  const word = t.pick(group);
  // Wrong answers from the same group: one with the same first letter if there is one, then any.
  const same = group.filter((w) => w !== word && w[0] === word[0]);
  const rest = t.shuffle(group.filter((w) => w !== word && !same.includes(w)));
  return { ...choice(t, 'Apakah perkataan yang anda hafal di <b>awal ujian</b>?', word, [...same, ...rest].slice(0, 4),
    `Perkataan di awal ujian ialah ${word}.`), remember: word };
});
add(3, 'Memori Objek', (t, l) => (t.R(0, 1) ? objectMissing(t, l) : objectChanged(t, l)));

add(3, 'Memori Perkataan', (t, l) => {
  const a = t.shuffle(OBJECTS).slice(0, l + 3);
  const i = t.R(0, a.length - 1);
  return memorise(choice(t, `Apakah perkataan di kedudukan ke-${i + 1} tadi?`, a[i], t.shuffle(OBJECTS.filter((x) => x !== a[i])),
    `Urutan asal: ${a.join(', ')}.`), wordsBox(a), l);
});

add(3, 'Memori Laluan', (t, l) => {
  const DIRS = ['U', 'S', 'T', 'B'];
  const a = range(Math.min(MAX_DIGITS, l + 2)).map(() => t.pick(DIRS));
  const other = (d) => t.pick(DIRS.filter((x) => x !== d));
  return memorise(choice(t, 'Pilih urutan arah (U, S, T, B) tadi:', seqOption(a, ' → '),
    nearMisses(t, a, other, [[...a].reverse()]).map((x) => seqOption(x, ' → ')), `Laluan asal: ${a.join(' → ')}.`),
  `<div class="um-digits">${a.join(' → ')}</div>`, l);
});

add(3, 'Pertukaran Kedudukan', (t, l) => {
  const a = t.shuffle(SHAPES);
  const i = t.R(0, 4);
  const b = [...a];
  [b[i], b[i + 1]] = [b[i + 1], b[i]];
  return memorise(choice(t, `Susunan baharu: ${row(b).html}<br>Bentuk manakah yang bertukar tempat dengan ${shapeSvg(a[i])}?`,
    row([a[i + 1]]), a.filter((_, j) => j !== i && j !== i + 1).map((x) => row([x])),
    'Bandingkan dengan susunan asal.', { pictures: true, whyHtml: row(a).html }), `<div class="um-big">${row(a).html}</div>`, l);
});

// ---------- 4 Logik ----------

const MEN = ['Amir', 'Rosman', 'Chong', 'Farid', 'Hafiz', 'Imran'];
const WOMEN = ['Devi', 'Ema', 'Siti', 'Aina', 'Mei Ling', 'Nurul'];
const PEOPLE = [...MEN.slice(0, 3), ...WOMEN.slice(0, 3)];

add(4, 'Grid Logik', (t) => {
  const [a, b, c] = t.shuffle(PEOPLE);
  return choice(t, `${a} bukan pemilik Apple. ${b} bukan pemilik Dell. ${c} memiliki Lenovo. Setiap orang memiliki jenama berbeza. Siapakah pemilik Apple?`,
    b, [a, c, 'Tiada siapa'], `${c} memiliki Lenovo; ${a} bukan Apple maka Dell; jadi ${b} memiliki Apple.`);
});

add(4, 'Arah Navigasi', (t) => {
  const north = t.R(0, 1) === 1;
  const east = t.R(0, 1) === 1;
  const a = t.R(3, 8);
  const b = t.R(1, 6);
  const c = t.R(1, a - 1);
  const answer = `${north ? (east ? 'Timur laut' : 'Barat laut') : east ? 'Tenggara' : 'Barat daya'}`;
  const [go1, go2, go3] = [north ? 'utara' : 'selatan', east ? 'timur' : 'barat', north ? 'selatan' : 'utara'];
  return choice(t, `Anda berjalan ${a} km ke ${go1}, ${b} km ke ${go2}, kemudian ${c} km ke ${go3}. Di arah manakah anda dari titik mula?`,
    answer, ['Timur laut', 'Barat laut', 'Tenggara', 'Barat daya'], `Bakinya ${a - c} km ${go1} dan ${b} km ${go2}.`);
});

add(4, 'Carta Alir', (t) => {
  const a = t.R(2, 12);
  const k = t.R(2, 5);
  const b = a * k;
  return num(t, 'Ikut carta alir ini. Apakah outputnya?', b % 2 === 0 ? b / 2 : b + 5,
    `${a} × ${k} = ${b}, nombor ${b % 2 === 0 ? 'genap, maka ÷ 2' : 'ganjil, maka + 5'}.`,
    { visual: `<div class="um-flow"><span>Input: <b>${a}</b></span><i>↓</i><span>Darab ${k}</span><i>↓</i><span>Genap? Ya: ÷ 2 / Tidak: + 5</span><i>↓</i><span>Output: ${Q}</span></div>` });
});

add(4, 'Susunan Bersyarat', (t) => {
  const [a, b, c, d] = t.shuffle(PEOPLE);
  return choice(t, `${a} tiba sebelum ${b}. ${c} tiba selepas ${b}. ${d} tiba sebelum ${a}. Siapakah yang tiba kedua?`,
    a, [b, c, d], `Urutannya: ${d}, ${a}, ${b}, ${c}.`);
});

add(4, 'Tempat Duduk Bulat', (t) => {
  const a = t.shuffle(PEOPLE).slice(0, 4);
  return choice(t, `${a.join(', ')} duduk mengikut arah jam di meja bulat empat kerusi. Siapakah yang bertentangan dengan ${a[0]}?`,
    a[2], [a[1], a[3]], 'Kerusi bertentangan berjarak dua tempat.');
});

add(4, 'Salasilah Keluarga', (t) => {
  const a = t.pick(WOMEN);
  const b = t.pick(MEN);
  const c = t.pick([...MEN, ...WOMEN].filter((x) => x !== a && x !== b));
  return choice(t, `${a} ialah ibu kepada ${b}. ${b} ialah bapa kepada ${c}. Apakah hubungan ${a} dengan ${c}?`,
    'Nenek', ['Ibu', 'Kakak', 'Ibu saudara'], 'Ibu kepada bapa ialah nenek.');
});

add(4, 'Gambar Rajah Venn', (t) => {
  const [a, b, c] = [t.R(12, 25), t.R(12, 25), t.R(2, 10)];
  return num(t, `${a} pelajar menyertai Kelab A, ${b} menyertai Kelab B, dan ${c} menyertai kedua-duanya. Berapa pelajar menyertai sekurang-kurangnya satu kelab?`,
    a + b - c, `${a} + ${b} − ${c} = ${a + b - c}.`);
});

add(4, 'Pergerakan Minimum', (t) => {
  const [a, b] = [t.R(2, 8), t.R(2, 8)];
  return num(t, `Pada grid, dari (0,0) ke (${a},${b}), setiap langkah ke atas atau ke kanan sahaja. Berapakah bilangan langkah minimum?`,
    a + b, `${a} langkah mendatar + ${b} langkah menegak.`);
});

add(4, 'Jadual Tugasan', (t) => {
  const [a, b, c] = [t.R(2, 7), t.R(2, 7), t.R(2, 7)];
  return num(t, `Tugasan A mengambil ${a} minit. Selepas A siap, B (${b} minit) dan C (${c} minit) boleh dibuat serentak. Berapakah masa minimum keseluruhan?`,
    a + Math.max(b, c), `${a} + yang paling lama antara B dan C (${Math.max(b, c)}).`);
});

add(4, 'Pokok Keputusan', (t) => {
  const [a, b] = [t.R(1, 20), t.R(1, 20)];
  return choice(t, `Jika x > 10: A bila y genap, B bila y ganjil. Jika x ≤ 10: C bila y genap, D bila y ganjil. Diberi x = ${a}, y = ${b}.`,
    a > 10 ? (b % 2 ? 'B' : 'A') : b % 2 ? 'D' : 'C', ['A', 'B', 'C', 'D'],
    `x = ${a} (${a > 10 ? '> 10' : '≤ 10'}), y = ${b} (${b % 2 ? 'ganjil' : 'genap'}).`);
});

add(4, 'Pecah Kod', (t) => {
  const [a, b] = [t.R(1, 6), t.R(1, 6)];
  return num(t, `Kod dua digit bermula dengan ${a}, dan jumlah kedua-dua digitnya ${a + b}. Apakah kod itu?`,
    10 * a + b, `Digit kedua = ${a + b} − ${a} = ${b}.`);
});

add(4, 'Kecukupan Data', (t) => {
  const a = t.R(2, 9);
  return choice(t, `Cari nilai x.<br>Kenyataan I: x + y = ${a + 5}<br>Kenyataan II: y = 5<br>Maklumat manakah yang mencukupi?`,
    'Kenyataan I dan II bersama', ['Kenyataan I sahaja', 'Kenyataan II sahaja', 'Kedua-duanya tidak mencukupi'],
    'Kedua-dua kenyataan diperlukan untuk satu nilai x.');
});

/**
 * A little map: the places as dots (A bottom left, B at the top, C bottom right) and the roads
 * between them, each with its distance on a pill (CSS: .um-route in uji-minda.css).
 */
function routeMap(ab, bc, ac) {
  const P = { A: [48, 122], B: [150, 34], C: [252, 122] };
  const road = (x, y, km) => {
    const [x1, y1] = P[x];
    const [x2, y2] = P[y];
    const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><g class="km"><rect x="${mx - 24}" y="${my - 12}" width="48" height="24" rx="12"/><text x="${mx}" y="${my + 1}">${km} km</text></g>`;
  };
  const place = (n) => `<g class="place"><circle cx="${P[n][0]}" cy="${P[n][1]}" r="17"/><text x="${P[n][0]}" y="${P[n][1] + 1}">${n}</text></g>`;
  return `<svg class="um-route" viewBox="0 0 300 156" role="img" aria-label="Peta: A ke B ${ab} km, B ke C ${bc} km, A ke C ${ac} km">${road('A', 'B', ab)}${road('B', 'C', bc)}${road('A', 'C', ac)}${place('A')}${place('B')}${place('C')}</svg>`;
}

add(4, 'Laluan Rangkaian', (t) => {
  const [a, b, c] = [t.R(2, 8), t.R(2, 8), t.R(2, 8)];
  return num(t, 'Jarak terpendek dari <b>A</b> ke <b>C</b>?', Math.min(a + b, c),
    `Bandingkan melalui B (${a} + ${b} = ${a + b} km) dengan terus (${c} km).`, { visual: routeMap(a, b, c), unit: ' km' });
});

// ---------- 5 Kelajuan Pemprosesan ----------

add(5, 'Padanan Digit Bentuk', (t, l) => {
  const s = t.shuffle(SHAPES);
  const a = range(l + 2).map(() => t.R(0, 5));
  const answer = a.map((i) => s[i]);
  return choice(t, `Tukar kod ini kepada bentuk: <b class="um-nowrap">${a.map((i) => i + 1).join(' ')}</b>`, row(answer),
    [...range(4).map(() => row(t.shuffle(answer))), row(a.map((i) => s[(i + 1) % 6]))],
    'Padankan setiap nombor dengan bentuknya dalam jadual.',
    // A row of up to 6 shapes: options as full-width rows, not the 2×2 grid.
    { visual: matrix(s.map((x, i) => `${i + 1} = ${shapeSvg(x)}`)) });
});

/** A drawn arrow (chevron) pointing kiri, kanan, atas or bawah. */
const chevron = (dir) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${{ kiri: 'M15 5l-7 7 7 7', kanan: 'M9 5l7 7-7 7', atas: 'M5 15l7-7 7 7', bawah: 'M5 9l7 7 7-7' }[dir]}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const glyph = (ch) => `<span class="um-glyph">${ch}</span>`;
const tri = (up) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${up ? 'M12 4.5 20.5 19h-17z' : 'M12 19.5 3.5 5h17z'}" fill="currentColor"/></svg>`;
const dot = (hollow) => `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5" ${hollow ? 'fill="none" stroke="currentColor" stroke-width="3"' : 'fill="currentColor"'}/></svg>`;
/** What to find among what: { text, target, other (html), targetLabel, otherLabel }. */
const SEARCHES = [
  { text: 'anak panah yang menghala ke <b>kiri</b>', target: chevron('kiri'), other: chevron('kanan'), targetLabel: 'Kiri', otherLabel: 'Kanan' },
  { text: 'anak panah yang menghala ke <b>atas</b>', target: chevron('atas'), other: chevron('bawah'), targetLabel: 'Atas', otherLabel: 'Bawah' },
  { text: 'segi tiga yang <b>terbalik</b>', target: tri(false), other: tri(true), targetLabel: 'Terbalik', otherLabel: 'Segi tiga' },
  { text: 'huruf <b>Q</b>', target: glyph('Q'), other: glyph('O'), targetLabel: 'Q', otherLabel: 'O' },
  { text: 'nombor <b>6</b>', target: glyph('6'), other: glyph('9'), targetLabel: '6', otherLabel: '9' },
  { text: 'huruf <b>b</b>', target: glyph('b'), other: glyph('d'), targetLabel: 'b', otherLabel: 'd' },
  { text: 'bulatan yang <b>berlubang</b>', target: dot(true), other: dot(false), targetLabel: 'Berlubang', otherLabel: 'Bulatan' },
];

add(5, 'Carian Visual', (t, l) => {
  const n = l > 3 ? 6 : 5;
  const i = t.R(0, n * n - 1);
  const look = t.pick(SEARCHES);
  return { kind: 'search', text: `Ketik ${look.text} secepat mungkin:`, answer: String(i), search: n, target: i, look,
    why: `Hanya satu daripada ${n * n} petak itu: ${look.targetLabel}.` };
});

const COLOURS = [['Merah', '#dc2626'], ['Biru', '#2563eb'], ['Hijau', '#16a34a'], ['Ungu', '#9333ea']];

add(5, 'Ujian Stroop', (t) => {
  const a = t.R(0, 3);
  const b = t.R(0, 3);
  return choice(t, 'Pilih <b>warna</b> tulisan di bawah, bukan maksud perkataannya:', COLOURS[b][0], COLOURS.map((c) => c[0]),
    `Perkataan itu ditulis dengan warna ${COLOURS[b][0].toLowerCase()}.`,
    { visual: `<strong class="um-stroop" style="color:${COLOURS[b][1]}">${COLOURS[a][0].toUpperCase()}</strong>` });
});

add(5, 'Perbandingan Pantas', (t, l) => {
  const a = range(l + 5).map(() => t.R(0, 9)).join('');
  const b = t.R(0, 1) ? a : a.slice(0, -1) + ((Number(a.at(-1)) + 1) % 10);
  return choice(t, 'Adakah kedua-dua kod ini sama atau berbeza?', a === b ? 'Sama' : 'Berbeza', ['Sama', 'Berbeza'],
    'Bandingkan setiap digit dari kiri ke kanan.', { visual: `<div class="um-digits">${a}<br>${b}</div>` });
});

add(5, 'Kiraan Bentuk Pantas', (t, l) => {
  const pool = SHAPES.slice(0, 3);
  const a = range(10 + l * 2).map(() => t.pick(pool));
  const s = t.pick(pool);
  return num(t, `Kira bilangan ${shapeSvg(s)} di bawah:`, a.filter((x) => x === s).length, `Kira ${SHAPE_NAMES[s]} sahaja.`,
    { visual: `<div class="um-count">${row(a).html}</div>` });
});

// ---------- 6 Verbal ----------

add(6, 'Bahasa Rekaan', (t) => {
  const a = t.shuffle(['mika', 'tora', 'sela', 'nara', 'beko', 'lumi']);
  return choice(t, `"${a[0]} ${a[1]}" = rumah besar<br>"${a[0]} ${a[2]}" = rumah kecil<br>"${a[3]} ${a[1]}" = kereta besar<br>Apakah maksud "${a[3]} ${a[2]}"?`,
    'Kereta kecil', ['Rumah kecil', 'Kereta besar', 'Rumah besar'], `"${a[3]}" bermaksud kereta, "${a[2]}" bermaksud kecil.`);
});

add(6, 'Jujukan Abjad', (t) => {
  const a = t.R(0, 5);
  const k = t.R(2, 4);
  const s = range(5).map((i) => String.fromCharCode(65 + a + i * k));
  return choice(t, 'Apakah huruf seterusnya?', s[4], [-2, -1, 1, 2].map((x) => String.fromCharCode(s[4].charCodeAt(0) + x)),
    `Langkau ${k - 1} huruf setiap kali.`, { seq: `${s.slice(0, 4).join(' ')} ${Q}` });
});

add(6, 'Transformasi Perkataan', (t) => {
  const a = t.pick(['KAPAL', 'BUKU', 'LAMPU', 'KERUSI', 'MEJA', 'PINTU']);
  return choice(t, 'Ikut corak yang sama:', [...a].reverse().join(''), [a, a.slice(1) + a[0], a.at(-1) + a.slice(0, -1)],
    'Susunan huruf diterbalikkan.', { visual: mapping([['ABC', 'CBA'], [a, Q]]) });
});

add(6, 'Klasifikasi', (t) => {
  const a = t.pick([
    ['Kucing', 'Harimau', 'Singa', 'Harimau Bintang', 'Helang'],
    ['Meter', 'Sentimeter', 'Kilometer', 'Milimeter', 'Kilogram'],
    ['Segi tiga', 'Segi empat', 'Pentagon', 'Heksagon', 'Bulatan'],
    ['Pisang', 'Durian', 'Rambutan', 'Manggis', 'Bayam'],
  ]);
  return choice(t, 'Pilih perkataan yang <b>tidak</b> sekumpulan dengan yang lain:', a[4], a.slice(0, 4),
    'Empat yang lain berkongsi kategori yang sama.');
});

add(6, 'Analogi Verbal', (t) => {
  // [first pair, second word, answer, wrong answers…]: shown as two lines, "Buku → membaca",
  // "Radio → ?", lined up like the number mappings.
  const [a, b, c, answer, ...wrong] = t.pick([
    ['Buku', 'membaca', 'Radio', 'mendengar', 'melihat', 'menulis', 'mengira'],
    ['Pisau', 'memotong', 'Pen', 'menulis', 'mengukur', 'memasak', 'membaca'],
    ['Mata', 'melihat', 'Telinga', 'mendengar', 'merasa', 'menghidu', 'menyentuh'],
    ['Panas', 'sejuk', 'Tinggi', 'rendah', 'besar', 'jauh', 'cepat'],
    ['Doktor', 'hospital', 'Guru', 'sekolah', 'pasar', 'pejabat', 'masjid'],
  ]);
  return choice(t, 'Lengkapkan analogi ini:', answer, wrong, `${a} kepada ${b} sama seperti ${c} kepada ${answer}.`,
    { visual: mapping([[a, b], [c, Q]]) });
});

// ---------- 7 Pemikiran Kritis ----------

add(7, 'Andaian Tersembunyi', (t) => {
  const a = t.pick(['bas', 'tren', 'van kampus']);
  return choice(t, `Ali berkata menaiki ${a} pasti lebih cepat daripada berjalan kaki. Apakah andaian di sebalik kenyataan ini?`,
    `${a[0].toUpperCase()}${a.slice(1)} tersedia, dan masa menunggu serta perjalanan lebih singkat`,
    ['Ali suka berjalan kaki', 'Semua pelajar memiliki kenderaan', 'Tambangnya percuma'],
    'Kesimpulannya hanya sah jika masa menunggu tidak melebihi masa berjalan.');
});

add(7, 'Hujah Terkuat', (t) => {
  const a = t.pick(['lampu LED', 'komputer baharu', 'pendingin hawa cekap tenaga']);
  return choice(t, `Apakah bukti terbaik bahawa ${a} mengurangkan penggunaan elektrik kolej?`,
    'Bacaan meter sebelum dan selepas pemasangan, dalam keadaan setara',
    ['Brosur pengeluar', 'Pendapat seorang penghuni', 'Reka bentuknya yang moden'],
    'Perbandingan terkawal yang diukur ialah bukti paling kukuh.');
});

add(7, 'Percanggahan Logik', (t) => {
  const a = t.pick(['kuliah', 'mesyuarat', 'bengkel']);
  return choice(t, `Kenyataan: "Semua peserta ${a} hadir hari ini." Kenyataan manakah yang bercanggah dengannya?`,
    'Sekurang-kurangnya seorang peserta tidak hadir', ['Ada peserta yang hadir', 'Tiada peserta yang lewat', 'Semua peserta telah berdaftar'],
    'Lawan bagi "semua hadir" ialah "sekurang-kurangnya seorang tidak hadir".');
});

add(7, 'Penilaian Bukti', (t) => {
  const a = t.pick(['aplikasi belajar', 'kaedah latihan', 'modul ulang kaji']);
  return choice(t, `Apakah cara paling saintifik untuk menguji keberkesanan ${a}?`,
    'Bandingkan kumpulan rawak yang menggunakannya dengan kumpulan kawalan',
    ['Tanya pendapat seorang rakan', 'Kira jumlah muat turun', 'Lihat reka bentuknya'],
    'Kumpulan kawalan rawak mengasingkan kesannya daripada faktor lain.');
});

add(7, 'Inferens Deduktif', (t) => {
  const a = t.pick(['Robotik', 'Debat', 'Fotografi']);
  return choice(t, `Semua ahli Kelab ${a} memiliki kad keahlian. Siti ialah ahli Kelab ${a}. Apakah kesimpulan yang pasti benar?`,
    'Siti memiliki kad keahlian', ['Siti ialah presiden kelab', 'Semua pemilik kad ialah ahli kelab', 'Siti tidak hadir mesyuarat'],
    'Syarat keahlian menjamin pemilikan kad.');
});

add(7, 'Kecukupan Kenyataan', (t) => {
  const a = t.R(55, 78);
  return choice(t, `Purata markah kuiz satu kelas ialah ${a}%. Bolehkah kita tahu markah tertinggi dalam kelas itu?`,
    'Tidak, markah setiap pelajar diperlukan', ['Ya, sama dengan purata', 'Ya, dua kali purata', 'Ya, pasti 100%'],
    'Purata sahaja tidak menentukan markah tertinggi.');
});

add(7, 'Soalan Helah', (t) => {
  const kind = t.R(0, 3);
  if (kind === 0) {
    const n = t.R(2, 6);
    const place = (k) => `Ke-${k}`;
    return choice(t, `Dalam satu larian, anda memotong peserta di <b>tempat ke-${n}</b>. Di tempat ke berapakah anda sekarang?`,
      place(n), [place(n - 1), place(n + 1), n > 2 ? place(1) : place(n + 2), place(n + 2)],
      `Anda mengambil tempatnya, jadi anda di tempat ke-${n}; dia di belakang anda.`);
  }
  if (kind === 1) {
    const b = t.R(4, 9);
    const a = b + t.R(5, 11);
    const animal = t.pick(['kambing', 'lembu', 'ayam', 'itik']);
    return choice(t, `Seorang penternak ada ${a} ekor ${animal}. <b>Semua kecuali ${b}</b> ekor mati. Berapa ekor yang tinggal?`,
      b, [a - b, a, 0, a + b], `"Semua kecuali ${b}" bermaksud ${b} ekor masih hidup.`);
  }
  if (kind === 2) {
    const n = t.R(3, 5);
    const m = t.pick([15, 20, 30]);
    const q = choice(t, `Doktor memberi anda ${n} biji ubat: makan sebiji sekarang, kemudian sebiji setiap ${m} minit. Berapa minit sehingga semuanya dimakan?`,
      (n - 1) * m, [n * m, (n + 1) * m, m, (n - 2) * m], `Biji pertama pada minit 0, jadi ${n - 1} selang × ${m} = ${(n - 1) * m} minit.`);
    return { ...q, options: byValue(q.options).map((o) => ({ ...o, html: `${o.html} minit` })) };
  }
  return choice(t, 'Berapa bulan dalam setahun yang mempunyai <b>28 hari</b>?', 12, [1, 2, 4, 6],
    'Setiap bulan mempunyai sekurang-kurangnya 28 hari, jadi kesemua 12.');
});
