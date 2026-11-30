// Jalan Pulang's drawing on a 2D canvas: a sunny town behind, the road, the scenery, the
// tricks, the house and the little runner (a man in a songkok, or a woman in a tudung, as the
// player chose). The camera follows the runner.
import { H, PLAYER, exitBox, patchAt, CRACK_TIME } from './road.js';
import { mulberry32 } from '../../shared/rng.js';
import { drawIcon } from '../../shared/icons.js';

const TAU = Math.PI * 2;

const CLOUDS = (() => {
  const rng = mulberry32(3);
  return Array.from({ length: 5 }, () => ({ x: rng() * 1.2, y: 0.05 + rng() * 0.25, s: 0.6 + rng() * 0.8, v: 0.004 + rng() * 0.006 }));
})();

// Buildings far behind (they scroll slower than the road).
const TOWN = (() => {
  const rng = mulberry32(8);
  const out = [];
  for (let x = -2; x < 260; x += 1 + rng() * 1.6) out.push({ x, w: 1 + rng() * 1.4, h: 2 + rng() * 4.5, hue: Math.floor(rng() * 4) });
  return out;
})();

/**
 * Particle effects and words, kept by the page across frames, for one level: also where the
 * runner died on it (marks: { x, y } in tiles, kept through every try), and its halfway flag
 * (checkpoint: { x, reached } or null).
 */
export function createFx() {
  return { bits: [], words: [], shake: 0, lead: null, marks: [], checkpoint: null };
}

export function burst(fx, x, y, color, n = 18) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU;
    const v = 2 + Math.random() * 6;
    fx.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, life: 0, max: 0.6 + Math.random() * 0.4, color, size: 0.08 + Math.random() * 0.1 });
  }
}

export function say(fx, x, y, text, color = '#fff') {
  fx.words.push({ x, y, text, color, t: 0 });
}

// Where the runner sits across the view: well to the left going on (more road ahead to see),
// to the right when heading back (for a key or a switch).
const LEAD_ON = 0.32;
const LEAD_BACK = 0.62;

/**
 * The tile size and offset for `view` ({ w, h, top, bottom } CSS px): about 12 tiles across on a
 * phone, the camera on the runner (at `lead` of the width). The view fills the screen; `top` and
 * `bottom` are what the bar and the buttons cover, so the road sits just above the buttons.
 */
export function layout(view, s, lead = LEAD_ON) {
  const { top = 0, bottom = 0 } = view;
  const ts = Math.max(8, Math.floor(Math.min(view.w / 12, (view.h - top - bottom) / H)));
  const span = ts * s.w;
  let ox;
  if (span <= view.w) ox = Math.floor((view.w - span) / 2);
  else {
    const px = (s.x + PLAYER.w / 2) * ts;
    ox = Math.round(Math.min(0, Math.max(view.w - span, view.w * lead - px)));
  }
  return { ts, ox, oy: Math.floor(view.h - bottom - ts * H) };
}

const isRoad = (c) => c === '#' || c === '=';

/**
 * A tile; a fake patch of road ('=') is road with a faint hairline crack (a hint for sharp eyes),
 * and once set off it shakes, sinks a little and its cracks spread until it drops.
 */
function drawTile(ctx, s, x, y, ts, t) {
  if (s.grid[y][x] !== '=') return drawPlainTile(ctx, s, x, y, ts, t);
  const p = patchAt(s, x, y);
  const k = p?.timer != null ? 1 - Math.max(0, p.timer) / CRACK_TIME : 0; // 0 → 1 as it goes
  ctx.save();
  if (k > 0) ctx.translate((Math.random() - 0.5) * ts * 0.14 * (0.4 + k), k * ts * 0.1);
  drawPlainTile(ctx, s, x, y, ts, t);
  crack(ctx, x * ts, y * ts, ts, x, k);
  ctx.restore();
}

/** Crack lines on a fake tile: one faint hairline (k = 0), spreading and darkening as k → 1. */
function crack(ctx, px, py, ts, x, k) {
  const j = (n) => (((Math.sin(x * 12.9898 + n * 78.233) * 43758.5453) % 1) + 1) % 1; // steady per tile
  const line = (pts) => {
    ctx.beginPath();
    pts.forEach(([u, v], i) => (i ? ctx.lineTo(px + u * ts, py + v * ts) : ctx.moveTo(px + u * ts, py + v * ts)));
    ctx.stroke();
  };
  const main = [[0.18 + 0.25 * j(1), 0.2], [0.42 + 0.12 * j(2), 0.5], [0.3 + 0.25 * j(3), 0.8]];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // A light edge just below the dark line, so it reads on dark asphalt without shouting.
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = Math.max(1, ts * 0.03);
  ctx.save();
  ctx.translate(0, 1);
  line(main);
  ctx.restore();
  ctx.strokeStyle = `rgba(12,12,16,${0.45 + 0.5 * k})`;
  ctx.lineWidth = Math.max(1, ts * (0.03 + 0.07 * k));
  line(main);
  if (k > 0) {
    line([main[1], [0.75 + 0.2 * j(4), 0.32 + 0.2 * j(5)], [1, 0.25 + 0.3 * j(6)]]);
    if (k > 0.4) line([main[1], [0.15, 0.62 + 0.2 * j(7)], [0, 0.5 + 0.3 * j(8)]]);
  }
}

function drawPlainTile(ctx, s, x, y, ts, t) {
  const c = s.grid[y][x];
  const px = x * ts;
  const py = y * ts;
  if (isRoad(c)) {
    const above = y > 0 ? s.grid[y - 1][x] : '.';
    const top = !isRoad(above);
    if (y < 10) {
      // A raised concrete step.
      ctx.fillStyle = '#9aa3ad';
      ctx.fillRect(px, py, ts, ts);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      if (top) ctx.fillRect(px, py, ts, ts * 0.14);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(px, py + ts * 0.9, ts, ts * 0.1);
    } else if (top) {
      ctx.fillStyle = '#3d4148';
      ctx.fillRect(px, py, ts, ts);
      ctx.fillStyle = '#555a62';
      ctx.fillRect(px, py, ts, ts * 0.18);
      if (x % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(px + ts * 0.2, py + ts * 0.42, ts * 0.6, ts * 0.1);
      }
    } else {
      ctx.fillStyle = (x + y) % 2 ? '#7a5532' : '#6f4c2c';
      ctx.fillRect(px, py, ts, ts);
    }
    // A fake patch ('=') is drawn as road here; drawTile adds its crack.
  } else if (c === 'H') {
    // Hill: earth, with grass on top.
    const above = y > 0 ? s.grid[y - 1][x] : '.';
    ctx.fillStyle = (x + y) % 2 ? '#7d5a36' : '#74532f';
    ctx.fillRect(px, py, ts, ts);
    if (above !== 'H') {
      ctx.fillStyle = '#4caf50';
      ctx.fillRect(px, py, ts, ts * 0.28);
      ctx.fillStyle = '#66c56a';
      ctx.fillRect(px, py, ts, ts * 0.1);
    }
  } else if (c === 'B') {
    // Bridge planks with a rope rail.
    ctx.fillStyle = '#a8743d';
    ctx.fillRect(px, py, ts, ts * 0.35);
    ctx.fillStyle = '#7a5226';
    ctx.fillRect(px + ts * 0.46, py, ts * 0.08, ts * 0.35);
    ctx.strokeStyle = '#d9c39a';
    ctx.lineWidth = Math.max(1, ts * 0.05);
    ctx.beginPath();
    ctx.moveTo(px, py - ts * 0.55);
    ctx.quadraticCurveTo(px + ts / 2, py - ts * 0.4, px + ts, py - ts * 0.55);
    ctx.stroke();
    ctx.fillStyle = '#7a5226';
    if (x % 2 === 0) ctx.fillRect(px, py - ts * 0.6, ts * 0.08, ts * 0.6);
  } else if (c === '.' && y > 0 && s.grid[y - 1][x] === 'H') {
    // Inside a tunnel: dark, with a lamp.
    ctx.fillStyle = '#2a2320';
    ctx.fillRect(px, py, ts, ts);
    if (x % 3 === 0) {
      ctx.fillStyle = 'rgba(255,214,120,0.8)';
      ctx.beginPath();
      ctx.arc(px + ts / 2, py + ts * 0.15, ts * 0.08, 0, TAU);
      ctx.fill();
    }
  } else if (c === 'W') {
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(px + ts * 0.05, py, ts * 0.9, ts);
    ctx.fillStyle = '#fff';
    for (let k = 0; k < 2; k++) ctx.fillRect(px + ts * 0.05, py + ts * (0.15 + k * 0.45), ts * 0.9, ts * 0.18);
  } else if (c === 'L') {
    // A fallen trunk or post lying across the road.
    const post = s.fallen.some((f) => f.kind === 'tiang' && x >= f.x && x < f.x + 3);
    ctx.fillStyle = post ? '#8d99a6' : '#7a4a24';
    ctx.fillRect(px, py + ts * 0.25, ts, ts * 0.75);
    ctx.fillStyle = post ? '#b8c2cc' : '#a0662f';
    ctx.fillRect(px, py + ts * 0.3, ts, ts * 0.15);
  } else if (c === '^') {
    // Nails: dark steel with red tips and a dark edge, so they stand out against the pale sky.
    ctx.fillStyle = '#8a6a44';
    ctx.fillRect(px + ts * 0.05, py + ts * 0.82, ts * 0.9, ts * 0.18);
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, ts * 0.04);
    ctx.strokeStyle = '#1c1d22';
    for (let k = 0; k < 3; k++) {
      const bx = px + ts * (0.12 + k * 0.28);
      const tipX = bx + ts * 0.12;
      const tipY = py + ts * 0.46;
      ctx.beginPath();
      ctx.moveTo(bx, py + ts * 0.84);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(bx + ts * 0.24, py + ts * 0.84);
      ctx.closePath();
      ctx.fillStyle = '#4a4f58';
      ctx.fill();
      ctx.stroke();
      // A lit left face.
      ctx.beginPath();
      ctx.moveTo(bx + ts * 0.03, py + ts * 0.82);
      ctx.lineTo(tipX, tipY + ts * 0.04);
      ctx.lineTo(tipX, py + ts * 0.82);
      ctx.closePath();
      ctx.fillStyle = '#8b939e';
      ctx.fill();
      // A red tip.
      ctx.beginPath();
      ctx.moveTo(tipX - ts * 0.045, tipY + ts * 0.13);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tipX + ts * 0.045, tipY + ts * 0.13);
      ctx.closePath();
      ctx.fillStyle = '#e63946';
      ctx.fill();
    }
  } else if (c === '~' && y > 0 && s.grid[y - 1][x] === '=') {
    // Under a fake patch the drain looks like plain earth until the patch drops.
    ctx.fillStyle = (x + y) % 2 ? '#7a5532' : '#6f4c2c';
    ctx.fillRect(px, py, ts, ts);
  } else if (c === '~') {
    ctx.fillStyle = '#2f4f6f';
    ctx.fillRect(px, py, ts, ts);
    ctx.fillStyle = '#4f8fb8';
    ctx.fillRect(px, py + ts * (0.3 + Math.sin(t / 400 + x) * 0.04), ts, ts * 0.12);
  }
}

/** A tree, palm or lamp post standing at x (CSS px) on `base`. */
function tree(ctx, x, base, ts, kind, sway) {
  if (kind === 'kelapa') {
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = ts * 0.18;
    ctx.beginPath();
    ctx.moveTo(x, base);
    ctx.quadraticCurveTo(x + ts * 0.4, base - ts * 1.6, x + ts * 0.2 + sway, base - ts * 3);
    ctx.stroke();
    ctx.fillStyle = '#3fa34d';
    const tx = x + ts * 0.2 + sway;
    const ty = base - ts * 3;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.55;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(a) * ts * 0.9, ty + Math.sin(a) * ts * 0.9 - ts * 0.2, tx + Math.cos(a) * ts * 1.4, ty + Math.sin(a) * ts * 1.4 + ts * 0.5);
      ctx.quadraticCurveTo(tx + Math.cos(a) * ts * 0.7, ty + Math.sin(a) * ts * 0.7, tx, ty);
      ctx.fill();
    }
    ctx.fillStyle = '#7a5a2a';
    for (const dx of [-0.15, 0.12]) {
      ctx.beginPath();
      ctx.arc(tx + dx * ts, ty + ts * 0.18, ts * 0.15, 0, TAU);
      ctx.fill();
    }
  } else if (kind === 'lampu') {
    ctx.fillStyle = '#5b6570';
    ctx.fillRect(x - ts * 0.06, base - ts * 3, ts * 0.12, ts * 3);
    ctx.fillRect(x - ts * 0.06, base - ts * 3, ts * 0.6, ts * 0.1);
    ctx.fillStyle = '#ffe9a0';
    ctx.beginPath();
    ctx.arc(x + ts * 0.5, base - ts * 2.85, ts * 0.13, 0, TAU);
    ctx.fill();
  } else {
    ctx.fillStyle = '#7a4a24';
    ctx.fillRect(x - ts * 0.12, base - ts * 1.6, ts * 0.24, ts * 1.6);
    ctx.fillStyle = '#3f9a4a';
    for (const [dx, dy, r] of [[0, -2.2, 0.9], [-0.55, -1.7, 0.6], [0.55, -1.75, 0.65], [0.1, -2.8, 0.55]]) {
      ctx.beginPath();
      ctx.arc(x + dx * ts + (dy < -2.5 ? sway : 0), base + dy * ts, r * ts, 0, TAU);
      ctx.fill();
    }
  }
}

function drawHouse(ctx, s, ts, t) {
  const e = exitBox(s);
  houseAt(ctx, (e.x + e.w / 2) * ts, (e.y + e.h) * ts, ts, t);
}

/** A little kampung house standing on `base` (CSS px), centred on cx. */
function houseAt(ctx, cx, base, ts, t) {
  const w = ts * 1.5;
  const h = ts * 1.1;
  ctx.save();
  ctx.translate(cx, base);
  ctx.fillStyle = '#6b4226';
  ctx.fillRect(-w / 2 + ts * 0.1, -ts * 0.2, ts * 0.1, ts * 0.2);
  ctx.fillRect(w / 2 - ts * 0.2, -ts * 0.2, ts * 0.1, ts * 0.2);
  ctx.fillStyle = '#c98b4a';
  ctx.fillRect(-w / 2, -h, w, h - ts * 0.2);
  ctx.fillStyle = '#a0522d';
  ctx.beginPath();
  ctx.moveTo(-w / 2 - ts * 0.15, -h + 1);
  ctx.lineTo(0, -h - ts * 0.6);
  ctx.lineTo(w / 2 + ts * 0.15, -h + 1);
  ctx.fill();
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(-ts * 0.2, -h * 0.72, ts * 0.4, h * 0.52);
  ctx.fillStyle = '#ffe08a';
  ctx.fillRect(w / 2 - ts * 0.42, -h * 0.75, ts * 0.25, ts * 0.25);
  const bob = Math.sin(t / 200) * ts * 0.12;
  ctx.fillStyle = '#ffd54a';
  ctx.beginPath();
  ctx.moveTo(0, -h - ts * 0.75 + bob);
  ctx.lineTo(-ts * 0.22, -h - ts * 1.05 + bob);
  ctx.lineTo(ts * 0.22, -h - ts * 1.05 + bob);
  ctx.fill();
  ctx.restore();
}

// The runner the player chose: 'lelaki' (a man in a songkok) or 'perempuan' (a woman in a tudung).
let runner = 'lelaki';
export const setRunner = (kind) => {
  runner = kind === 'perempuan' ? 'perempuan' : 'lelaki';
};

const LOOK = {
  lelaki: { baju: '#2f9e6a' }, // baju Melayu, green
  perempuan: { baju: '#2f7fc1', tudung: '#e85d8f', tudungEdge: '#c4436f' }, // a long pink tudung over a blue baju kurung
};

/** The colour the runner is seen in (for the burst when the runner is caught). */
export const runnerColor = () => LOOK[runner].tudung ?? LOOK[runner].baju;

function drawPlayer(ctx, s, ts, t) {
  const x = (s.x + PLAYER.w / 2) * ts;
  const y = (s.y + PLAYER.h) * ts;
  const running = Math.abs(s.vx) > 0.5 && s.ground;
  const squash = s.ground ? 1 : s.vy < 0 ? 1.12 : 0.95;
  const r = PLAYER.w * ts * 0.55;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#1f2a44';
  ctx.lineWidth = Math.max(2, ts * 0.1);
  ctx.lineCap = 'round';
  const stride = running ? Math.sin(t / 60) * ts * 0.15 : 0;
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(k * r * 0.35, -r * 0.55);
    ctx.lineTo(k * r * 0.35 + stride * k, 0);
    ctx.stroke();
  }
  ctx.scale(1 / squash, squash);
  const style = LOOK[runner];
  ctx.fillStyle = style.tudung ?? style.baju; // the long tudung covers her baju completely
  ctx.beginPath();
  ctx.ellipse(0, -r * 1.25, r, r * 0.95, 0, 0, TAU);
  ctx.fill();
  const look = s.facing * r * 0.18;
  if (runner === 'perempuan') {
    // A long tudung: over the head and down over the whole body, framing the face; only the
    // legs show below it. It sways a little as she runs.
    const sway = running ? Math.sin(t / 60) * r * 0.06 : 0;
    ctx.fillStyle = style.tudung;
    ctx.beginPath();
    ctx.moveTo(0, -r * 2.33);
    ctx.bezierCurveTo(r * 0.78, -r * 2.33, r * 0.95, -r * 1.75, r * 0.9, -r * 1.4);
    ctx.bezierCurveTo(r * 1.0, -r * 1.1, r * 1.08, -r * 0.62, r * 0.86 + sway, -r * 0.38);
    ctx.quadraticCurveTo(sway, -r * 0.16, -r * 0.86 + sway, -r * 0.38);
    ctx.bezierCurveTo(-r * 1.08, -r * 0.62, -r * 1.0, -r * 1.1, -r * 0.9, -r * 1.4);
    ctx.bezierCurveTo(-r * 0.95, -r * 1.75, -r * 0.78, -r * 2.33, 0, -r * 2.33);
    ctx.fill();
    // Soft folds in the cloth below the face.
    ctx.strokeStyle = style.tudungEdge;
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.lineCap = 'round';
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(k * r * 0.32, -r * 0.98);
      ctx.quadraticCurveTo(k * r * 0.5, -r * 0.65, k * r * 0.42 + sway, -r * 0.36);
      ctx.stroke();
    }
    // The face, turned a little the way she runs, with the tudung's edge around it.
    ctx.fillStyle = '#f4c89a';
    ctx.strokeStyle = style.tudungEdge;
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.beginPath();
    ctx.ellipse(look * 0.4, -r * 1.55, r * 0.5, r * 0.56, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
  } else {
    // A songkok, black with a gold band.
    ctx.fillStyle = '#f4c89a';
    ctx.beginPath();
    ctx.arc(0, -r * 1.55, r * 0.62, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.fillRect(-r * 0.6, -r * 2.25, r * 1.2, r * 0.42);
    ctx.fillStyle = '#ffd54a';
    ctx.fillRect(-r * 0.6, -r * 1.88, r * 1.2, r * 0.06);
  }
  if (s.dead) {
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = Math.max(1.5, ts * 0.05);
    for (const k of [-1, 1]) {
      const ex = look + k * r * 0.22;
      ctx.beginPath();
      ctx.moveTo(ex - r * 0.1, -r * 1.65);
      ctx.lineTo(ex + r * 0.1, -r * 1.45);
      ctx.moveTo(ex + r * 0.1, -r * 1.65);
      ctx.lineTo(ex - r * 0.1, -r * 1.45);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#141414';
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(look + k * r * 0.22, -r * 1.55, r * 0.09, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function lorry(ctx, h, ts) {
  const x = h.x * ts;
  const y = h.y * ts;
  const w = h.w * ts;
  const hh = h.h * ts;
  const right = h.vx > 0;
  ctx.save();
  ctx.translate(x + w / 2, y);
  if (!right) ctx.scale(-1, 1);
  ctx.fillStyle = '#d62828';
  ctx.fillRect(-w / 2, hh * 0.05, w * 0.66, hh * 0.7);
  ctx.fillStyle = '#ffb703';
  ctx.fillRect(w * 0.18, hh * 0.22, w * 0.32, hh * 0.53);
  ctx.fillStyle = '#9ad1ff';
  ctx.fillRect(w * 0.3, hh * 0.28, w * 0.16, hh * 0.2);
  ctx.fillStyle = '#222';
  for (const wx of [-w * 0.32, w * 0.05, w * 0.36]) {
    ctx.beginPath();
    ctx.arc(wx, hh * 0.82, hh * 0.17, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.moveTo(-w / 2 - ts * (0.3 + k * 0.15), hh * (0.2 + k * 0.2));
    ctx.lineTo(-w / 2 - ts * (0.9 + k * 0.2), hh * (0.2 + k * 0.2));
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.font = `800 ${Math.round(hh * 0.28)}px Lexend, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('LORI', x + w / 2 + (right ? -1 : 1) * w * 0.17, y + hh * 0.5);
}

/**
 * The crocodile under the bridge. Up: it leaps side-on out of the river, leaning at the runner,
 * jaws snapping, tail curling down into a splash. Down: just its eyes, nostrils and the ridges of
 * its back above the water. (Drawn in tiles from the bridge's surface; its hit box is the same.)
 */
function crocodile(ctx, h, ts, t, cx) {
  const base = (h.y + h.h) * ts; // the bridge's surface
  const water = base + ts * 1.3; // the river's surface, a tile and a bit below
  const DARK = '#2f5a20';
  const BODY = '#4f8a2f';
  const BELLY = '#c3d68a';
  const p = (x, y) => [x * ts, y * ts];
  const shape = (pts, fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(...p(x, y)) : ctx.moveTo(...p(x, y))));
    ctx.closePath();
    ctx.fill();
  };
  const eye = (x, y) => {
    ctx.fillStyle = DARK;
    ctx.beginPath();
    ctx.arc(x, y, ts * 0.11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffe14a';
    ctx.beginPath();
    ctx.arc(x, y, ts * 0.075, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#141414';
    ctx.fillRect(x - ts * 0.012, y - ts * 0.06, ts * 0.024, ts * 0.12); // a slit pupil
  };

  if (!h.on) {
    // Waiting: eyes and nostrils above the water, and the ridges of its back behind.
    ctx.save();
    ctx.translate(cx, water);
    ctx.fillStyle = BODY;
    ctx.beginPath();
    ctx.ellipse(0, 0, ts * 0.42, ts * 0.13, 0, Math.PI, TAU);
    ctx.fill();
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = DARK;
      ctx.beginPath();
      ctx.moveTo(ts * (0.5 + k * 0.22), 0);
      ctx.lineTo(ts * (0.58 + k * 0.22), -ts * 0.1);
      ctx.lineTo(ts * (0.66 + k * 0.22), 0);
      ctx.fill();
    }
    ctx.fillStyle = DARK; // nostrils at the snout's end
    ctx.fillRect(-ts * 0.42, -ts * 0.08, ts * 0.06, ts * 0.05);
    eye(-ts * 0.08, -ts * 0.13);
    eye(ts * 0.14, -ts * 0.13);
    ctx.strokeStyle = 'rgba(220,240,255,0.7)'; // ripples
    ctx.lineWidth = Math.max(1, ts * 0.03);
    const rip = (t / 700) % 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, ts * (0.5 + rip * 0.4), ts * (0.06 + rip * 0.04), 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Leaping: a splash where it left the water.
  ctx.fillStyle = 'rgba(210,238,255,0.9)';
  for (let k = 0; k < 7; k++) {
    const a = t / 110 + k * 0.9;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * ts * 0.6, water - Math.abs(Math.sin(a)) * ts * 0.45, ts * 0.07, 0, TAU);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(cx, base);
  ctx.rotate(-0.22); // leaning at the runner, who comes from the left
  // The tail, curling down into the water.
  ctx.fillStyle = DARK;
  ctx.beginPath();
  ctx.moveTo(...p(-0.22, 0.55));
  ctx.quadraticCurveTo(...p(-0.1, 1.15), ...p(0.3, 1.38));
  ctx.quadraticCurveTo(...p(0.1, 0.95), ...p(0.24, 0.5));
  ctx.closePath();
  ctx.fill();
  // The body, its pale belly on the front, and ridges down its back.
  ctx.fillStyle = BODY;
  ctx.beginPath();
  ctx.ellipse(0, ts * 0.05, ts * 0.34, ts * 0.74, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = BELLY;
  ctx.beginPath();
  ctx.ellipse(-ts * 0.13, ts * 0.1, ts * 0.15, ts * 0.56, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,110,40,0.55)'; // belly scales
  ctx.lineWidth = Math.max(1, ts * 0.025);
  for (let k = -3; k <= 3; k++) {
    ctx.beginPath();
    ctx.moveTo(...p(-0.26, 0.1 + k * 0.14));
    ctx.lineTo(...p(-0.01, 0.1 + k * 0.14));
    ctx.stroke();
  }
  for (let k = 0; k < 6; k++) {
    const y = -0.5 + k * 0.2;
    shape([[0.28, y], [0.44, y + 0.07], [0.3, y + 0.15]], DARK);
  }
  // The head: jaws hinged at the top of the body, snapping open and shut.
  const open = 0.18 + Math.abs(Math.sin(t / 110)) * 0.32;
  ctx.save();
  ctx.translate(...p(0, -0.6));
  shape([[0, 0], [-0.32, -0.9], [0.1, -0.75]], '#d9536f'); // the inside of the mouth
  // The lower jaw, on the belly side, opening forward.
  ctx.save();
  ctx.rotate(-open);
  shape([[-0.2, 0.06], [0.12, 0.06], [0.02, -0.55], [-0.1, -0.82], [-0.2, -0.78]], BELLY);
  for (let k = 0; k < 3; k++) shape([[0.06 - k * 0.04, -0.2 - k * 0.2], [0.17 - k * 0.04, -0.27 - k * 0.2], [0.04 - k * 0.04, -0.33 - k * 0.2]], '#fff');
  ctx.restore();
  // The upper jaw, with the eye, nostrils and teeth.
  ctx.save();
  ctx.rotate(open * 0.35);
  shape([[-0.24, 0.08], [0.3, 0.08], [0.26, -0.3], [0.1, -0.72], [-0.02, -0.96], [-0.14, -0.9], [-0.2, -0.45]], BODY);
  for (let k = 0; k < 4; k++) shape([[-0.18 + k * 0.035, -0.32 - k * 0.15], [-0.3 + k * 0.035, -0.37 - k * 0.15], [-0.17 + k * 0.035, -0.43 - k * 0.15]], '#fff');
  ctx.fillStyle = DARK;
  ctx.fillRect(...p(-0.08, -0.93), ts * 0.06, ts * 0.06);
  eye(ts * 0.17, -ts * 0.12);
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

/**
 * A football, in the game's flat cartoon style: white with a thick dark outline, a few rounded
 * black patches that spin as it rolls, a flat crescent of shade, a little squash and stretch as it
 * bounces, and a shadow on the road that shrinks as it goes up (so you can tell when it lands).
 */
function football(ctx, h, ts, t, cx, cy) {
  const r = (h.w / 2) * ts;
  const INK = '#1f2430';
  if (h.floor != null && h.y + h.h <= h.floor + 0.05) {
    // (No shadow once it has dropped below the road, into a hole.)
    const up = Math.max(0, h.floor - (h.y + h.h)); // tiles above the road
    const k = Math.max(0.25, 1 - up / 3);
    ctx.fillStyle = `rgba(0,0,0,${0.25 * k})`;
    ctx.beginPath();
    ctx.ellipse(cx, h.floor * ts - ts * 0.03, r * 1.05 * k, r * 0.28 * k, 0, 0, TAU);
    ctx.fill();
  }
  // Stretched tall while it flies fast up or down, squashed a little as it meets the road.
  const fly = Math.min(0.14, Math.abs(h.vy) / 70);
  const sy = h.vy < -9 && h.floor != null && h.floor - (h.y + h.h) < 0.15 ? 0.86 : 1 + fly;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1 / sy, sy);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.save();
  ctx.clip();
  // A flat crescent of shade, low and to the right.
  ctx.fillStyle = '#d6dbe6';
  ctx.beginPath();
  ctx.arc(r * 0.22, r * 0.22, r, 0, TAU);
  ctx.arc(-r * 0.05, -r * 0.08, r * 0.9, 0, TAU, true);
  ctx.fill();
  // Rounded patches, spinning as it rolls: one in the middle, three round the edge.
  ctx.rotate(-h.x * 2.2);
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k / 5) * TAU;
    ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.27, Math.sin(a) * r * 0.27);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  for (let k = 0; k < 3; k++) {
    const a = 0.4 + (k / 3) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, r * 0.3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // A thick outline, and a small shine.
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(-r * 0.42, -r * 0.45, r * 0.16, r * 0.1, -0.7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** A falling drop of water: round below, pointed above. */
function waterDrop(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(120,195,250,0.95)';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 2.2);
  ctx.quadraticCurveTo(x + r * 1.05, y - r * 0.4, x + r, y);
  ctx.arc(x, y, r, 0, Math.PI);
  ctx.quadraticCurveTo(x - r * 1.05, y - r * 0.4, x, y - r * 2.2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y - r * 0.1, r * 0.28, 0, TAU);
  ctx.fill();
}

function drawHazard(ctx, h, ts, t) {
  const cx = (h.x + h.w / 2) * ts;
  const cy = (h.y + h.h / 2) * ts;
  const dir = h.vx > 0 ? 1 : -1;
  switch (h.kind) {
    case 'lori':
      return lorry(ctx, h, ts);
    case 'jentolak': {
      // A big yellow bulldozer, blade first, a light flashing on the roof.
      const x = h.x * ts;
      const y = h.y * ts;
      const w = h.w * ts;
      const hh = h.h * ts;
      ctx.fillStyle = '#2b2b2b';
      ctx.fillRect(x + w * 0.1, y + hh * 0.78, w * 0.85, hh * 0.22);
      ctx.fillStyle = '#555';
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.arc(x + w * (0.2 + k * 0.16), y + hh * 0.89, hh * 0.07, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#f2b705';
      ctx.fillRect(x + w * 0.2, y + hh * 0.42, w * 0.75, hh * 0.38);
      ctx.fillRect(x + w * 0.45, y + hh * 0.08, w * 0.42, hh * 0.36);
      ctx.fillStyle = '#9ad1ff';
      ctx.fillRect(x + w * 0.52, y + hh * 0.14, w * 0.28, hh * 0.2);
      // The blade.
      ctx.fillStyle = '#8a8f96';
      ctx.fillRect(x, y + hh * 0.45, w * 0.14, hh * 0.55);
      ctx.fillRect(x + w * 0.1, y + hh * 0.6, w * 0.12, hh * 0.08);
      ctx.fillStyle = Math.floor(t / 150) % 2 ? '#ff7a1a' : '#ffd27a';
      ctx.beginPath();
      ctx.arc(x + w * 0.66, y + hh * 0.05, hh * 0.06, 0, TAU);
      ctx.fill();
      if (h.vx > 0) {
        ctx.fillStyle = '#fff';
        ctx.font = `800 ${Math.round(hh * 0.16)}px Lexend, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('UNDUR', x + w * 0.58, y + hh * 0.66);
      }
      return;
    }
    case 'pancut': {
      // A jet of water pouring down from the top of the screen. It comes in with a few drops,
      // the stream behind them, and splashes where it lands; off, it drains away from the top,
      // and just before it comes again a few drips fall along its line.
      const bw = h.w * ts;
      const x0 = h.x * ts;
      const base = h.base * ts;
      const landed = h.h > 0 && h.front >= h.base - 0.01;
      ctx.fillStyle = landed ? 'rgba(110,180,235,0.75)' : 'rgba(110,180,235,0.4)'; // the wet patch
      ctx.beginPath();
      ctx.ellipse(cx, base - ts * 0.03, bw * (landed ? 1.1 : 0.7), ts * 0.08, 0, 0, TAU);
      ctx.fill();
      if (h.h > 0) {
        const wob = Math.sin(t / 50) * ts * 0.04;
        const g = ctx.createLinearGradient(x0, 0, x0 + bw, 0);
        g.addColorStop(0, 'rgba(90,170,240,0.8)');
        g.addColorStop(0.5, 'rgba(235,248,255,0.95)');
        g.addColorStop(1, 'rgba(90,170,240,0.8)');
        ctx.fillStyle = g;
        ctx.fillRect(x0 + wob, h.y * ts, bw, h.h * ts);
        // Its front, still falling: rounded, with drops leading the way.
        if (h.on && !landed) {
          ctx.beginPath();
          ctx.arc(cx + wob, h.front * ts, bw / 2, 0, Math.PI);
          ctx.fill();
          for (let k = 0; k < 3; k++) {
            const dy = h.front + 0.7 + k * 0.75;
            if (dy < h.base) waterDrop(ctx, cx + (k % 2 ? 0.14 : -0.12) * ts, dy * ts, ts * (0.24 - k * 0.04));
          }
        }
        if (landed) {
          // The splash.
          ctx.fillStyle = 'rgba(200,235,255,0.9)';
          for (let k = 0; k < 6; k++) {
            const a = t / 120 + k;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(a) * ts * 0.7, base - Math.abs(Math.sin(a)) * ts * 0.6, ts * 0.08, 0, TAU);
            ctx.fill();
          }
        }
      } else if (h.bursts > 0 && h.timer < 0.45) {
        // About to pour again: drips along its line.
        for (let k = 0; k < 3; k++) {
          const span = h.base - h.top;
          const dy = h.top + ((t / 1000) * 22 + k * span / 3) % span;
          waterDrop(ctx, cx, dy * ts, ts * 0.18);
        }
      }
      return;
    }
    case 'buaya':
      return crocodile(ctx, h, ts, t, cx);
    case 'batu': {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t / 150);
      ctx.fillStyle = '#7d7f86';
      ctx.beginPath();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * TAU;
        const rr = (h.w / 2) * ts * (0.85 + (k % 3) * 0.07);
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath();
      ctx.arc(-h.w * ts * 0.15, -h.w * ts * 0.15, h.w * ts * 0.15, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }
    case 'wayar': {
      // Two poles and a sagging live wire, sparking.
      const x0 = h.x * ts;
      const x1 = (h.x + h.w) * ts;
      const top = (h.y - 1.2) * ts;
      const ground = (h.y + 2.65) * ts;
      ctx.fillStyle = '#6b5b45';
      ctx.fillRect(x0 - ts * 0.08, top, ts * 0.16, ground - top);
      ctx.fillRect(x1 - ts * 0.08, top, ts * 0.16, ground - top);
      ctx.strokeStyle = '#1b1b1b';
      ctx.lineWidth = Math.max(2, ts * 0.07);
      ctx.beginPath();
      ctx.moveTo(x0, top + ts * 0.1);
      ctx.quadraticCurveTo((x0 + x1) / 2, (h.y + h.h) * ts + ts * 0.5, x1, top + ts * 0.1);
      ctx.stroke();
      ctx.strokeStyle = '#ffe14a';
      ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const sx = x0 + ((t / 7 + k * 53) % (x1 - x0));
        const u = (sx - x0) / (x1 - x0);
        const sy = top + ts * 0.1 + (1 - (2 * u - 1) ** 2) * ((h.y + h.h) * ts + ts * 0.5 - top - ts * 0.1) * 0.5;
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy - 5);
        ctx.lineTo(sx + 2, sy);
        ctx.lineTo(sx - 2, sy + 2);
        ctx.lineTo(sx + 5, sy + 6);
        ctx.stroke();
      }
      return;
    }
    case 'motor': {
      ctx.save();
      ctx.translate(cx, (h.y + h.h) * ts);
      ctx.scale(dir, 1);
      ctx.fillStyle = '#222';
      for (const wx of [-0.55, 0.55]) {
        ctx.beginPath();
        ctx.arc(wx * ts, -0.22 * ts, 0.22 * ts, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#1d6fd6';
      ctx.fillRect(-0.6 * ts, -0.55 * ts, 1.2 * ts, 0.25 * ts);
      ctx.fillStyle = '#333';
      ctx.fillRect(-0.15 * ts, -0.8 * ts, 0.3 * ts, 0.3 * ts);
      ctx.fillStyle = '#ffd54a';
      ctx.beginPath();
      ctx.arc(0.05 * ts, -0.92 * ts, 0.2 * ts, 0, TAU); // the rider's yellow helmet
      ctx.fill();
      ctx.restore();
      return;
    }
    case 'kucing': {
      ctx.save();
      ctx.translate(cx, (h.y + h.h) * ts);
      ctx.scale(dir, 1);
      const leg = Math.sin(t / 40) * 0.08 * ts;
      ctx.fillStyle = '#f08c2a';
      ctx.beginPath();
      ctx.ellipse(0, -0.3 * ts, 0.4 * ts, 0.2 * ts, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0.38 * ts, -0.42 * ts, 0.16 * ts, 0, TAU);
      ctx.fill();
      for (const ex of [0.3, 0.44]) {
        ctx.beginPath();
        ctx.moveTo(ex * ts, -0.52 * ts);
        ctx.lineTo((ex + 0.04) * ts, -0.68 * ts);
        ctx.lineTo((ex + 0.1) * ts, -0.54 * ts);
        ctx.fill();
      }
      ctx.strokeStyle = '#f08c2a';
      ctx.lineWidth = 0.06 * ts;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-0.38 * ts, -0.35 * ts);
      ctx.quadraticCurveTo(-0.6 * ts, -0.6 * ts, -0.5 * ts, -0.75 * ts);
      ctx.stroke();
      for (const lx of [-0.25, 0.2]) {
        ctx.beginPath();
        ctx.moveTo(lx * ts, -0.15 * ts);
        ctx.lineTo(lx * ts + leg, 0);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    case 'bola':
      return football(ctx, h, ts, t, cx, cy);
    case 'burung': {
      const flap = Math.sin(t / 60) * 0.25 * ts;
      ctx.fillStyle = '#3a3a48';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 0.35 * ts, 0.18 * ts, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 0.1 * ts, cy);
      ctx.lineTo(cx + 0.05 * ts, cy - 0.35 * ts - flap);
      ctx.lineTo(cx + 0.25 * ts, cy);
      ctx.fill();
      ctx.fillStyle = '#ffb703';
      const bx = cx + dir * 0.35 * ts;
      ctx.beginPath();
      ctx.moveTo(bx, cy - 0.04 * ts);
      ctx.lineTo(bx + dir * 0.18 * ts, cy + 0.02 * ts);
      ctx.lineTo(bx, cy + 0.07 * ts);
      ctx.fill();
      return;
    }
    case 'durian':
    case 'kelapa': {
      const r = (h.w / 2) * ts;
      if (h.kind === 'durian') {
        ctx.fillStyle = '#5d7d2a';
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * TAU;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a - 0.2) * r * 0.85, cy + Math.sin(a - 0.2) * r * 0.85);
          ctx.lineTo(cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 1.3);
          ctx.lineTo(cx + Math.cos(a + 0.2) * r * 0.85, cy + Math.sin(a + 0.2) * r * 0.85);
          ctx.fill();
        }
      }
      ctx.fillStyle = h.kind === 'durian' ? '#7fa33a' : '#7a5a2a';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.95, 0, TAU);
      ctx.fill();
      return;
    }
    case 'papan':
      ctx.fillStyle = '#1f7a4d';
      ctx.fillRect(h.x * ts, h.y * ts, h.w * ts, h.h * ts);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x * ts + 2, h.y * ts + 2, h.w * ts - 4, h.h * ts - 4);
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${Math.round(h.h * ts * 0.5)}px Lexend, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('RUMAH →', cx, cy + h.h * ts * 0.18);
      return;
    case 'pokok':
    case 'tiang': {
      // Toppling over toward the road.
      const k = 1 - Math.max(0, h.life) / 0.3;
      ctx.save();
      ctx.translate(h.x * ts, (h.y + h.h) * ts);
      ctx.rotate((Math.PI / 2) * k);
      tree(ctx, 0, 0, ts, h.kind === 'tiang' ? 'lampu' : 'pokok', 0);
      ctx.restore();
    }
  }
}

/** Draws a frame. `view`: { w, h, dpr }; `fx` effects; `dt` seconds since the last frame. */
/** The halfway flag (from level 6): grey until passed, then green. */
function drawCheckpoint(ctx, fx, ts, near) {
  const cp = fx.checkpoint;
  if (!cp || !near(cp.x)) return;
  const size = ts * 1.3;
  drawIcon(ctx, 'flag', (cp.x + 0.5) * ts, 10 * ts - size / 2, size, cp.reached ? '#2fbf71' : '#9aa3ad');
}

/** A small cross on the road wherever the runner died on this level, every try. */
function drawMarks(ctx, fx, ts, near) {
  const r = ts * 0.16;
  ctx.lineCap = 'round';
  for (const m of fx.marks) {
    if (!near(m.x)) continue;
    const x = m.x * ts;
    const y = m.y * ts - r - ts * 0.06;
    for (const [color, width] of [['rgba(255,255,255,0.85)', ts * 0.13], ['#d62839', ts * 0.07]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r);
      ctx.lineTo(x - r, y + r);
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}

export function drawScene(ctx, view, s, fx, t, dt) {
  const { w, h, dpr } = view;
  // The camera glides to the other side when the runner turns round (about half a second).
  const want = s.facing < 0 ? LEAD_BACK : LEAD_ON;
  fx.lead = fx.lead == null ? want : fx.lead + (want - fx.lead) * Math.min(1, dt * 4);
  const { ts, ox, oy } = layout(view, s, fx.lead);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Dizzy: the whole world sways.
  if (s.dizzy > 0) {
    const k = Math.min(1, s.dizzy);
    ctx.translate(w / 2, h * 0.75);
    ctx.rotate(Math.sin(t / 160) * 0.07 * k);
    ctx.scale(1 + Math.sin(t / 230) * 0.03 * k, 1);
    ctx.translate(-w / 2, -h * 0.75);
  }

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#7cc6f2');
  sky.addColorStop(1, '#d9f1ff');
  ctx.fillStyle = sky;
  ctx.fillRect(-w * 0.2, -h * 0.2, w * 1.4, h * 1.4);
  for (const c of CLOUDS) {
    const cx = ((((c.x + (t / 1000) * c.v + ox / w / 20) % 1.3) + 1.3) % 1.3 - 0.15) * w;
    const cy = c.y * h;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [dx, dy, r] of [[0, 0, 22], [20, -8, 18], [38, 2, 16], [-18, 4, 14]]) {
      ctx.beginPath();
      ctx.arc(cx + dx * c.s, cy + dy * c.s, r * c.s, 0, TAU);
      ctx.fill();
    }
  }

  const shake = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake * ts * 0.5 : 0;
  fx.shake = Math.max(0, fx.shake - dt * 3);

  // The town behind, half as fast as the road.
  ctx.save();
  ctx.translate(ox * 0.5, oy);
  const colors = ['#b8c4d6', '#c9b8d6', '#d6c4b8', '#b8d6c9'];
  const from = (-ox * 0.5) / ts - 2;
  const to = from + w / ts + 4;
  for (const b of TOWN) {
    if (b.x + b.w < from || b.x > to) continue;
    ctx.fillStyle = colors[b.hue];
    ctx.fillRect(b.x * ts, (10 - b.h) * ts, b.w * ts, b.h * ts);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let wy = 10 - b.h + 0.4; wy < 9.6; wy += 0.8) {
      for (let wx = b.x + 0.2; wx < b.x + b.w - 0.3; wx += 0.5) ctx.fillRect(wx * ts, wy * ts, ts * 0.2, ts * 0.3);
    }
  }
  ctx.restore();

  ctx.save();
  ctx.translate(ox + shake, oy);
  const x0 = Math.max(0, Math.floor(-ox / ts) - 1);
  const x1 = Math.min(s.w - 1, Math.ceil((w - ox) / ts) + 1);
  const near = (x) => x >= x0 - 3 && x <= x1 + 3;

  // Scenery behind the road, then trees and posts that are about to fall.
  for (const d of s.level.decor) if (near(d.x)) tree(ctx, d.x * ts, 10 * ts, ts, d.kind, Math.sin(t / 900 + d.x) * ts * 0.05);
  for (const trap of s.traps) {
    const def = trap.def;
    if ((def.type === 'pokok' || def.type === 'tiang') && !trap.done && near(def.x)) {
      tree(ctx, (def.x + 0.3) * ts, (def.row + 1) * ts, ts, def.type === 'tiang' ? 'lampu' : 'pokok', 0);
    }
  }

  for (const trap of s.traps) {
    // The switch only shows once its gate has come down.
    if (trap.def.type !== 'suis' || !near(trap.def.x)) continue;
    if (!s.traps.some((o) => o.def.id === trap.def.needs && o.done)) continue;
    const bx = trap.def.x * ts;
    const by = 10 * ts;
    ctx.fillStyle = '#5b6570';
    ctx.fillRect(bx - ts * 0.35, by - ts * 0.1, ts * 0.7, ts * 0.1);
    ctx.fillStyle = trap.done ? '#2fbf71' : '#e63946';
    ctx.fillRect(bx - ts * 0.22, by - (trap.done ? ts * 0.14 : ts * 0.26), ts * 0.44, trap.done ? ts * 0.06 : ts * 0.16);
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.round(ts * 0.26)}px Lexend, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('SUIS', bx, by - ts * 0.45);
  }
  for (const trap of s.traps) {
    if (trap.def.type === 'rumahPalsu' && !trap.done && near(trap.def.house)) houseAt(ctx, trap.def.house * ts, 10 * ts, ts, t);
  }
  for (let y = 0; y < H; y++) for (let x = x0; x <= x1; x++) drawTile(ctx, s, x, y, ts, t);
  // The road carries on past the level's ends.
  for (let y = 10; y < H; y++) {
    for (let x = -3; x < 0; x++) {
      ctx.save();
      ctx.translate(x * ts, 0);
      drawTile(ctx, s, 0, y, ts, t);
      ctx.restore();
    }
    for (let x = 1; x <= 3; x++) {
      ctx.save();
      ctx.translate(x * ts, 0);
      drawTile(ctx, s, s.w - 1, y, ts, t);
      ctx.restore();
    }
  }
  for (const d of s.debris) {
    ctx.fillStyle = '#3d4148';
    ctx.save();
    ctx.translate((d.x + 0.5) * ts, (d.y + 0.5) * ts);
    ctx.rotate(d.vy * 0.05);
    ctx.fillRect(-ts * 0.45, -ts * 0.45, ts * 0.9, ts * 0.9);
    ctx.restore();
  }
  drawCheckpoint(ctx, fx, ts, near);
  drawHouse(ctx, s, ts, t);
  if (s.locked) {
    // A padlock on the door.
    const e = exitBox(s);
    const lx = (e.x + e.w / 2) * ts;
    const ly = (e.y + e.h) * ts - ts * 0.55;
    ctx.strokeStyle = '#ffd54a';
    ctx.lineWidth = Math.max(2, ts * 0.07);
    ctx.beginPath();
    ctx.arc(lx, ly - ts * 0.12, ts * 0.13, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#ffd54a';
    ctx.fillRect(lx - ts * 0.18, ly - ts * 0.12, ts * 0.36, ts * 0.3);
  }
  if (s.key) {
    // The key, glowing and bobbing.
    const kx = (s.key.x + 0.5) * ts;
    const ky = (s.key.y + 0.5) * ts + Math.sin(t / 220) * ts * 0.1;
    const glow = ctx.createRadialGradient(kx, ky, 0, kx, ky, ts * 0.9);
    glow.addColorStop(0, 'rgba(255,230,120,0.7)');
    glow.addColorStop(1, 'rgba(255,230,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(kx - ts, ky - ts, ts * 2, ts * 2);
    ctx.strokeStyle = '#e0a800';
    ctx.lineWidth = Math.max(2, ts * 0.09);
    ctx.beginPath();
    ctx.arc(kx - ts * 0.18, ky, ts * 0.16, 0, TAU);
    ctx.moveTo(kx - ts * 0.02, ky);
    ctx.lineTo(kx + ts * 0.32, ky);
    ctx.moveTo(kx + ts * 0.2, ky);
    ctx.lineTo(kx + ts * 0.2, ky + ts * 0.12);
    ctx.moveTo(kx + ts * 0.3, ky);
    ctx.lineTo(kx + ts * 0.3, ky + ts * 0.1);
    ctx.stroke();
  }
  for (const hz of s.hazards) drawHazard(ctx, hz, ts, t);
  drawMarks(ctx, fx, ts, near); // over the tricks, so a wall or a lorry never hides one
  drawPlayer(ctx, s, ts, t);
  if (s.dizzy > 0) {
    ctx.fillStyle = '#ffe14a';
    ctx.font = `700 ${Math.round(ts * 0.4)}px Lexend, sans-serif`;
    ctx.textAlign = 'center';
    for (let k = 0; k < 3; k++) {
      const a = t / 180 + (k / 3) * TAU;
      ctx.fillText('★', (s.x + PLAYER.w / 2) * ts + Math.cos(a) * ts * 0.45, (s.y - 0.35) * ts + Math.sin(a) * ts * 0.12);
    }
  }
  // Earth below the road, down to the bottom of the screen (behind the buttons). Drawn last, so
  // a runner falling down a hole drops out of sight into it; under a hole it is a dark pit.
  const below = h - oy - H * ts + ts;
  if (below > ts) {
    const left = -ox - w * 0.2;
    const right = w * 1.4 - ox;
    ctx.fillStyle = '#5e4128';
    ctx.fillRect(left, H * ts, right - left, below);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(left, H * ts, right - left, ts * 0.12);
    ctx.fillStyle = '#1d140c';
    for (let x = x0; x <= x1; x++) if (s.grid[H - 1][x] === '.') ctx.fillRect(x * ts, H * ts, ts, ts * 0.6);
  }

  fx.bits = fx.bits.filter((b) => {
    b.life += dt;
    b.vy += 30 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    ctx.globalAlpha = Math.max(0, 1 - b.life / b.max);
    ctx.fillStyle = b.color;
    ctx.fillRect((b.x - b.size / 2) * ts, (b.y - b.size / 2) * ts, b.size * ts, b.size * ts);
    ctx.globalAlpha = 1;
    return b.life < b.max;
  });
  fx.words = fx.words.filter((m) => {
    m.t += dt;
    const k = m.t / 1.4;
    if (k >= 1) return false;
    ctx.globalAlpha = Math.min(1, 3 * (1 - k));
    ctx.font = `800 ${Math.max(14, Math.round(ts * 0.6))}px Lexend, sans-serif`;
    ctx.textAlign = 'center';
    // Kept on screen.
    const px = Math.min(w - ox - 100, Math.max(-ox + 100, m.x * ts));
    const py = (m.y - 0.6 - k * 0.8) * ts;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,20,30,0.75)';
    ctx.strokeText(m.text, px, py);
    ctx.fillStyle = m.color;
    ctx.fillText(m.text, px, py);
    ctx.globalAlpha = 1;
    return true;
  });
  ctx.restore();

  // An arrow at the screen's edge pointing back to the key, when it's off screen.
  if (s.key) {
    const sx = s.key.x * ts + ox;
    if (sx < 0 || sx > w) {
      const left = sx < 0;
      const ax = left ? 28 : w - 28;
      const ay = oy + (s.key.y + 0.5) * ts;
      ctx.fillStyle = '#ffd54a';
      ctx.strokeStyle = 'rgba(40,30,0,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax + (left ? -16 : 16), ay);
      ctx.lineTo(ax + (left ? 6 : -6), ay - 13);
      ctx.lineTo(ax + (left ? 6 : -6), ay + 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawIcon(ctx, 'key', ax + (left ? 18 : -18), ay, 20);
    }
  }
  // What the screen shows, in tiles: things that come in from the side start just past its edges.
  return { x0: -ox / ts, x1: (w - ox) / ts, y0: -oy / ts };
}
