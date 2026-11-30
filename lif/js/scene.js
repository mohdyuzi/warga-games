// Lif Fakulti: draws the building in cross-section on a 2D canvas. On the left, the lift's
// panel (one button a floor: gold where someone aboard wants to get off, numbered in the
// order the stops were tapped); then the shaft and the car, its doors sliding open; then each
// floor's corridor, where people queue with a bubble saying where they're going, green while
// they're patient and red when they're about to take the stairs.
// The scene keeps only where each person is drawn, so they walk instead of jumping.
import { FLOORS, TOP, CAPACITY, KINDS, WALK_IN, POWERS, load, patienceLeft, powered } from './rules.js';
import { drawIcon } from '../../shared/icons.js';

const SKIN = ['#f3cfac', '#e0ad84', '#c08458', '#8f5c3c'];
const SHIRT = ['#e85d75', '#3d8bfd', '#20a67a', '#f2a93b', '#8e6cef', '#ef6c33', '#16a3b8'];
const TUDUNG = ['#f7a8c4', '#9ec9ff', '#b8e3c3', '#f5d38a', '#cdb8ff', '#ffffff'];
const WALL = ['#f4e9d8', '#efe2f1', '#e2eef6', '#e9f1e2', '#f6e4dc', '#e6e4f4', '#f3ecd6'];
// The cloud in each floor's window drifts slowly, at its own pace and from its own place
// (chosen once a page load): ms to cross the window, where it starts, and how high it floats.
const WINDOW_CLOUDS = FLOORS.map(() => ({
  period: 9000 + Math.random() * 11000,
  phase: Math.random(),
  y: 0.28 + Math.random() * 0.3,
}));

/** The building is never wider than this; on a wide screen, sky and pavement either side. */
const BUILDING_MAX = 560;

/**
 * Where everything goes. The canvas fills the screen; the bar and counts float over its top
 * and the tip over its bottom, so the floors fit between view.top (the roof) and
 * view.bottom (the pavement). Building coordinates start at the building's left wall (L.ox).
 */
export function layout({ w: vw, h, top = 8, bottom = 0 }) {
  const n = FLOORS.length;
  const w = Math.min(vw, BUILDING_MAX);
  const ox = Math.round((vw - w) / 2);
  const base = h - bottom;
  const fh = (base - top) / n;
  const panelW = Math.round(Math.min(58, Math.max(44, w * 0.14)));
  const shaftW = Math.round(Math.min(156, Math.max(104, w * 0.33)));
  return {
    w, h, vw, ox, n, fh, top, base, panelW,
    shaftX: panelW,
    shaftW,
    hallX: panelW + shaftW,
    /** Where feet stand on floor f (f may be fractional, for the car). */
    feet: (f) => base - f * fh - 5,
    person: Math.min(fh * 0.6, 54),
  };
}

/** Which floor a point on the canvas belongs to: the pavement counts as G; the sky, nothing. */
export function floorAt(L, y) {
  if (y < L.top - 6) return -1;
  return Math.max(0, Math.min(TOP, Math.floor((L.base - y) / L.fh)));
}

export function createFx() {
  // hint: for a first-timer, the floor whose button to point at (main.js), or -1.
  return { pos: new Map(), leavers: [], float: [], ripples: [], hint: -1 };
}

export function say(fx, x, y, text, color = '#fff') {
  fx.float.push({ x, y, text, color, life: 1.3 });
}

export function ripple(fx, floor) {
  fx.ripples.push({ floor, life: 0.4 });
}

/** Someone leaves the game's list: keep drawing them as they walk off. */
export function leave(fx, L, p, { angry }) {
  const d = fx.pos.get(p.id);
  fx.pos.delete(p.id);
  const floor = angry ? p.from : p.to;
  fx.leavers.push({ p, x: d?.x ?? L.hallX + 10, y: L.feet(floor), angry, phase: d?.phase ?? 0, life: 4 });
}

// ---------- drawing ----------

export function drawScene(ctx, view, g, fx, t, dt) {
  const { w, h, dpr } = view;
  const L = layout(view);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawOutside(ctx, L, t);
  ctx.translate(L.ox, 0);
  drawRoof(ctx, L);
  // People walk in from past the right wall and leave the same way: on a screen wider than
  // the building, keep them inside it.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, L.w, L.base);
  ctx.clip();
  drawBuilding(ctx, L, g, t);
  drawPanel(ctx, L, g, fx, t, dt);
  drawShaft(ctx, L, g, t);
  const placed = place(L, g, fx, dt);
  drawCar(ctx, L, g, placed, t);
  const calm = powered(g, 'teh');
  for (const it of placed.hall) drawWaiting(ctx, L, it, t, 'body');
  for (const it of placed.hall) drawWaiting(ctx, L, it, t, 'bubble', calm);
  for (const { p, d } of placed.stepping) drawPerson(ctx, d.x, d.y, L.person, p, d.phase, {});
  drawLeavers(ctx, L, fx, dt);
  drawHint(ctx, L, fx, t);
  ctx.restore();
  drawFloat(ctx, fx, dt);
}

/** Behind the building, across the whole screen: the morning sky, and the pavement below. */
function drawOutside(ctx, L, t) {
  const { vw, h, base } = L;
  const sky = ctx.createLinearGradient(0, 0, 0, base);
  sky.addColorStop(0, '#7cc3f0');
  sky.addColorStop(1, '#d4eefc');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, vw, base);
  // A few clouds drifting past above the roof.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 3; i++) {
    const span = vw + 160;
    const x = ((t / (90 + i * 40) + i * span * 0.37) % span) - 80;
    const y = Math.max(14, L.top * (0.3 + i * 0.22));
    ctx.beginPath();
    ctx.ellipse(x, y, 26, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 18, y - 6, 16, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 16, y - 3, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The pavement in front of the faculty, under the tip.
  ctx.fillStyle = '#c9c0b2';
  ctx.fillRect(0, base, vw, h - base);
  ctx.fillStyle = '#8a7f70';
  ctx.fillRect(0, base, vw, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < vw; x += 34) ctx.fillRect(x, base + 3, 2, h - base - 3);
}

/** The roof slab (anything standing on it would hide behind the counts). */
function drawRoof(ctx, L) {
  ctx.fillStyle = '#8d8479';
  ctx.fillRect(-2, L.top - 6, L.w + 4, 6);
}

function drawBuilding(ctx, L, g, t) {
  const { w, fh, hallX, top, base } = L;
  const queued = new Set(g.people.filter((p) => p.state === 'waiting').map((p) => p.from));
  ctx.fillStyle = '#cfd6de';
  ctx.fillRect(0, top, w, base - top);
  for (let f = 0; f <= TOP; f++) {
    const y0 = L.base - (f + 1) * fh;
    ctx.fillStyle = WALL[f % WALL.length];
    ctx.fillRect(hallX, y0, w - hallX, fh);
    // A window with a bit of sky, and the floor's name on the wall.
    const ww = Math.min(54, (w - hallX) * 0.22);
    const wx = w - ww - 40;
    const wy = y0 + Math.max(24, fh * 0.3);
    const wh = fh * 0.34;
    if (wx > hallX + 90) {
      const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
      sky.addColorStop(0, '#8fcdf3');
      sky.addColorStop(1, '#d6efff');
      ctx.fillStyle = sky;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      const cloud = WINDOW_CLOUDS[f];
      const cx = wx + ((t / cloud.period + cloud.phase) % 1) * (ww + 20) - 10;
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh);
      ctx.clip();
      ctx.beginPath();
      ctx.ellipse(cx, wy + wh * cloud.y, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#8a7a66';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.stroke();
    }
    // The stairs, at the far end: where the impatient go.
    const sx = w - 30;
    // The floor's name on the wall, top right, clear of the queue's bubbles.
    // Fainter while people queue under it, so their bubbles read clearly.
    ctx.fillStyle = queued.has(f) ? 'rgba(60,40,70,0.36)' : 'rgba(60,40,70,0.55)';
    ctx.font = `600 ${Math.max(10, Math.min(13, fh * 0.17))}px Lexend, system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(FLOORS[f].name, w - 12, y0 + 6);
    ctx.strokeStyle = 'rgba(80,60,50,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const steps = 4;
    const base = L.feet(f);
    for (let i = 0; i < steps; i++) {
      const sxx = sx + i * 6;
      const syy = base - i * 6;
      ctx.moveTo(sxx, syy);
      ctx.lineTo(sxx, syy - 6);
      ctx.lineTo(sxx + 6, syy - 6);
    }
    ctx.stroke();
    // The floor slab.
    ctx.fillStyle = f === 0 ? '#7d6b5d' : '#9aa3ad';
    ctx.fillRect(hallX, L.base - f * fh - 5, w - hallX, 5);
  }
  // Lobby tiles.
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  for (let x = hallX; x < w; x += 22) ctx.fillRect(x, base - 5, 11, 5);
}

function drawPanel(ctx, L, g, fx, t, dt) {
  const { panelW, fh } = L;
  ctx.fillStyle = '#3b3346';
  ctx.fillRect(0, L.top, panelW, L.base - L.top);
  const wanted = new Set(g.people.filter((p) => p.state === 'riding').map((p) => p.to));
  const r = Math.min(panelW * 0.36, fh * 0.32);
  fx.ripples = fx.ripples.filter((rp) => (rp.life -= dt) > 0);
  for (let f = 0; f <= TOP; f++) {
    const cx = panelW / 2;
    const cy = L.base - f * fh - fh / 2;
    const order = g.stops.indexOf(f);
    const here = g.lift.phase !== 'moving' && g.lift.at === f;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = wanted.has(f) ? '#f6c54f' : '#5a5066';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = order === 0 ? `rgba(171,71,188,${0.7 + 0.3 * Math.sin(t / 120)})` : order > 0 ? '#ab47bc' : here ? '#9be3b5' : '#2a2433';
    ctx.stroke();
    ctx.fillStyle = wanted.has(f) ? '#2b1a00' : '#f3eaf7';
    ctx.font = `800 ${Math.round(r * 0.95)}px Lexend, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(FLOORS[f].label, cx, cy + 1);
    if (order >= 0) {
      const bx = cx + r * 0.78;
      const by = cy - r * 0.78;
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#ab47bc';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 10px Lexend, system-ui, sans-serif';
      ctx.fillText(String(order + 1), bx, by + 0.5);
    }
    for (const rp of fx.ripples) {
      if (rp.floor !== f) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, r + (1 - rp.life / 0.4) * 10, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${rp.life / 0.4})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

/** For a first-timer: a pulsing gold ring on the button to tap, and "Ketik" beside it. */
function drawHint(ctx, L, fx, t) {
  if (fx.hint < 0) return;
  const cx = L.panelW / 2;
  const cy = L.base - fx.hint * L.fh - L.fh / 2;
  const r = Math.min(L.panelW * 0.36, L.fh * 0.32);
  const pulse = (Math.sin(t / 180) + 1) / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5 + pulse * 5, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,213,74,${0.55 + 0.45 * pulse})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  // The word, on a gold tag in the shaft, nudging towards the button.
  const x = L.panelW + 8 - pulse * 3;
  ctx.font = '800 12px Lexend, system-ui, sans-serif';
  const tw = ctx.measureText('Ketik').width + 26;
  ctx.fillStyle = '#ffd54a';
  roundRect(ctx, x, cy - 11, tw, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#4a3300';
  ctx.beginPath(); // a small arrow pointing at the button
  ctx.moveTo(x + 7, cy);
  ctx.lineTo(x + 14, cy - 5);
  ctx.lineTo(x + 14, cy + 5);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Ketik', x + 18, cy + 1);
}

function carBox(L, g) {
  const pad = 7;
  const x = L.shaftX + pad;
  const w = L.shaftW - 2 * pad;
  const bottom = L.feet(g.lift.pos) + 2;
  const hgt = L.fh - 12;
  return { x, y: bottom - hgt, w, h: hgt, bottom };
}

function drawShaft(ctx, L, g, t) {
  const { shaftX, shaftW, fh } = L;
  ctx.fillStyle = '#2b2f36';
  const { top, base } = L;
  ctx.fillRect(shaftX, top, shaftW, base - top);
  ctx.fillStyle = '#3a3f48';
  ctx.fillRect(shaftX + 3, top, 3, base - top);
  ctx.fillRect(shaftX + shaftW - 6, top, 3, base - top);
  // Each landing: the frame where the doors meet the corridor.
  for (let f = 0; f <= TOP; f++) {
    ctx.fillStyle = '#4a505b';
    ctx.fillRect(shaftX, L.base - f * fh - 5, shaftW, 5);
  }
  if (g.item) drawItem(ctx, L, g, t);
  const car = carBox(L, g);
  ctx.strokeStyle = '#6b7280';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(car.x + car.w / 2, top);
  ctx.lineTo(car.x + car.w / 2, car.y - 14);
  ctx.stroke();
}

/** The power-up waiting at a landing: glowing, bobbing, its ring running down as it fades. */
function drawItem(ctx, L, g, t) {
  const { kind, floor, at, until } = g.item;
  const cx = L.shaftX + L.shaftW / 2;
  const cy = L.base - floor * L.fh - L.fh / 2 + Math.sin(t / 220) * 3;
  const r = Math.min(L.fh * 0.3, 22);
  const left = Math.max(0, (until - g.t) / (until - at));
  const glow = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.9);
  glow.addColorStop(0, 'rgba(255,220,90,0.55)');
  glow.addColorStop(1, 'rgba(255,220,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#3b3346';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
  ctx.strokeStyle = left < 0.3 ? '#ff8a80' : '#ffd54a';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Blinks in its last seconds.
  if (left < 0.25 && Math.floor(t / 150) % 2) return;
  drawIcon(ctx, POWERS[kind].icon, cx, cy + 1, r * 1.3, kind === 'nyawa' ? '#f5b82e' : undefined); // Lif's hearts are gold
}

/** Where everyone stands this frame: the queue on each floor and the places in the car. */
function place(L, g, fx, dt) {
  const s = L.person;
  const car = carBox(L, g);
  const hall = [];
  const inCar = [];
  const stepping = [];
  const queues = new Map();
  for (const p of g.people) {
    if (p.state === 'waiting') {
      if (!queues.has(p.from)) queues.set(p.from, []);
      queues.get(p.from).push(p);
    }
  }
  const targets = new Map();
  for (const [floor, list] of queues) {
    const room = L.w - L.hallX - 52;
    const units = list.reduce((n, p) => n + (p.kind === 'troli' ? 1.7 : 1), 0);
    const gap = Math.min(s * 0.62, room / Math.max(1, units));
    // Too tight for the bubbles side by side: every other one sits a row higher.
    const tight = gap < Math.max(18, s * 0.42) + 3;
    let x = L.hallX + 10 + s * 0.25;
    list.forEach((p, k) => {
      const wide = p.kind === 'troli' ? 1.7 : 1;
      targets.set(p.id, { x: x + (wide - 1) * gap * 0.2, y: L.feet(floor), floor, raise: tight && k % 2 === 1 });
      x += gap * wide;
    });
  }
  const slot = (car.w - 12) / CAPACITY;
  let used = 0;
  for (const p of g.people) {
    if (p.state !== 'riding') continue;
    const size = KINDS[p.kind].size;
    targets.set(p.id, { x: car.x + 6 + (used + size / 2) * slot, y: car.bottom - 2, riding: true });
    used += size;
  }
  // Fast enough that a newcomer reaches the lift within WALK_IN (rules.js), even on a wide screen.
  const speed = Math.max(s * 4.2, (L.w - L.hallX + 20) / (WALK_IN * 0.85));
  for (const p of g.people) {
    const tg = targets.get(p.id);
    let d = fx.pos.get(p.id);
    if (!d) {
      d = { x: L.w + 10, y: tg.y, phase: Math.random() * 6 };
      fx.pos.set(p.id, d);
    }
    const dx = tg.x - d.x;
    const stepX = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
    d.x += stepX;
    d.moving = Math.abs(dx) > 1;
    if (d.moving) d.phase += dt * 12;
    // In the car they ride with it; on a floor they stand on it.
    d.y = tg.y;
    // Someone who has just got on but is still outside the car is drawn stepping in, not hidden.
    if (tg.riding && d.x > car.x + car.w - 4) stepping.push({ p, d });
    else (tg.riding ? inCar : hall).push({ p, d, raise: tg.raise });
  }
  return { hall, inCar, stepping, car, s };
}

function drawCar(ctx, L, g, placed, t) {
  const { car, s } = placed;
  const open = g.lift.door;
  // Inside the car.
  ctx.fillStyle = '#e8e2d4';
  roundRect(ctx, car.x, car.y, car.w, car.h, 6);
  ctx.fill();
  ctx.fillStyle = '#c9c0ae';
  ctx.fillRect(car.x, car.bottom - 5, car.w, 5);
  ctx.save();
  roundRect(ctx, car.x, car.y, car.w, car.h, 6);
  ctx.clip();
  for (const { p, d } of placed.inCar) drawPerson(ctx, d.x, d.y, s * 0.92, p, d.moving ? d.phase : 0, { label: FLOORS[p.to].label });
  // The doors, sliding apart from the middle.
  const half = car.w / 2;
  const shut = half * (1 - open);
  const steel = ctx.createLinearGradient(car.x, 0, car.x + car.w, 0);
  steel.addColorStop(0, '#9aa3ad');
  steel.addColorStop(0.5, '#c7ced6');
  steel.addColorStop(1, '#9aa3ad');
  ctx.fillStyle = steel;
  if (shut > 0.5) {
    ctx.fillRect(car.x, car.y, shut, car.h);
    ctx.fillRect(car.x + car.w - shut, car.y, shut, car.h);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(car.x + shut - 1.5, car.y, 1.5, car.h);
    ctx.fillRect(car.x + car.w - shut, car.y, 1.5, car.h);
  }
  ctx.restore();
  const fast = powered(g, 'laju');
  if (fast) {
    // ⚡ Lif Laju: a gold glow, and streaks while it moves.
    ctx.save();
    ctx.shadowColor = '#ffd54a';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#ffd54a';
    ctx.lineWidth = 3;
    roundRect(ctx, car.x, car.y, car.w, car.h, 6);
    ctx.stroke();
    ctx.restore();
    if (Math.abs(g.lift.v) > 0.3) {
      ctx.strokeStyle = 'rgba(255,213,74,0.6)';
      ctx.lineWidth = 2;
      const dir = Math.sign(g.lift.v);
      for (let i = 0; i < 4; i++) {
        const x = car.x + car.w * (0.15 + i * 0.23);
        const y0 = dir > 0 ? car.bottom + 4 : car.y - 18;
        const len = 10 + ((t / 30 + i * 7) % 14);
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y0 + dir * len);
        ctx.stroke();
      }
    }
  }
  ctx.strokeStyle = fast ? '#ffd54a' : '#5b6470';
  ctx.lineWidth = 3;
  roundRect(ctx, car.x, car.y, car.w, car.h, 6);
  ctx.stroke();
  // The display above the doors: how full, and which way.
  const n = load(g);
  const full = n >= CAPACITY;
  const dw = 44;
  const dx = car.x + car.w / 2 - dw / 2;
  const dy = car.y - 15;
  ctx.fillStyle = '#111317';
  roundRect(ctx, dx, dy, dw, 13, 3);
  ctx.fill();
  ctx.fillStyle = full ? '#ff6b6b' : '#7dffa8';
  ctx.font = '700 9px Lexend, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const arrow = g.lift.v > 0.05 ? '▲' : g.lift.v < -0.05 ? '▼' : '';
  ctx.fillText(full ? `PENUH ${arrow}` : `${n}/${CAPACITY} ${arrow}`, dx + dw / 2, dy + 7);
}

function drawWaiting(ctx, L, { p, d, raise }, t, part, calm) {
  const s = L.person;
  const left = patienceLeft(p);
  // Shuffling feet when they're running out of patience.
  const jitter = left < 0.3 && !d.moving && !calm ? Math.sin(t / 40 + p.id) * 1.2 : 0;
  if (part === 'body') return drawPerson(ctx, d.x + jitter, d.y, s, p, d.moving ? d.phase : 0, {});
  if (d.moving && d.x > L.w - 30) return;
  // The bubble: where they're going, coloured by patience, with what's left as a bar.
  const bw = Math.max(18, s * 0.42);
  const bh = Math.max(14, s * 0.3);
  const bx = d.x - bw / 2;
  const by = d.y - s - bh - 4 - (raise ? bh + 3 : 0);
  // ☕ Teh Tarik: everyone sips and calms down (blue bubbles, patience on hold).
  ctx.fillStyle = calm ? '#2e8fd0' : `hsl(${Math.round(120 * left)}, 72%, ${left < 0.3 ? 48 : 42}%)`;
  roundRect(ctx, bx, by, bw, bh, 5);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(d.x - 3, by + bh);
  ctx.lineTo(d.x, by + bh + 4);
  ctx.lineTo(d.x + 3, by + bh);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `800 ${Math.round(bh * 0.72)}px Lexend, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const up = p.to > p.from;
  ctx.fillText(`${up ? '▲' : '▼'}${FLOORS[p.to].label}`, d.x, by + bh / 2 + 1);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(bx + 3, by + bh - 3, bw - 6, 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(bx + 3, by + bh - 3, (bw - 6) * left, 2);
}

function drawLeavers(ctx, L, fx, dt) {
  const s = L.person;
  fx.leavers = fx.leavers.filter((lv) => (lv.life -= dt) > 0 && lv.x < L.w + 30);
  for (const lv of fx.leavers) {
    lv.x += s * (lv.angry ? 5 : 3.4) * dt;
    lv.phase += dt * (lv.angry ? 18 : 12);
    if (lv.angry && lv.x > L.w - 30) lv.y -= s * 2 * dt; // up the stairs
    ctx.globalAlpha = Math.min(1, lv.life);
    drawPerson(ctx, lv.x, lv.y, s, lv.p, lv.phase, { angry: lv.angry, happy: !lv.angry });
    ctx.globalAlpha = 1;
  }
}

function drawFloat(ctx, fx, dt) {
  fx.float = fx.float.filter((f) => (f.life -= dt) > 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of fx.float) {
    const a = Math.min(1, f.life / 0.4);
    const y = f.y - (1.3 - f.life) * 26;
    ctx.globalAlpha = a;
    ctx.font = '800 14px Lexend, system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(30,20,40,0.75)';
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
}

// ---------- people ----------

function drawPerson(ctx, x, y, s, p, phase, { label, angry, happy } = {}) {
  const kind = p.kind;
  const legH = s * 0.3;
  const bodyH = s * 0.38;
  const bodyW = s * 0.32;
  const headR = s * 0.135;
  const swing = Math.sin(phase) * s * 0.07;
  const bodyY = y - legH - bodyH;
  const headY = bodyY - headR * 0.85;
  const skin = SKIN[p.id % SKIN.length];

  if (kind === 'troli') drawTrolley(ctx, x + bodyW * 0.55, y, s);
  if (kind === 'penghantar') {
    ctx.fillStyle = '#d4691a';
    roundRect(ctx, x - bodyW * 0.95, bodyY + bodyH * 0.05, bodyW * 0.6, bodyH * 0.7, 2);
    ctx.fill();
  }
  // Legs.
  ctx.lineCap = 'round';
  ctx.strokeStyle = kind === 'pensyarah' ? '#1d2233' : '#2f3547';
  ctx.lineWidth = Math.max(2, s * 0.085);
  ctx.beginPath();
  ctx.moveTo(x - bodyW * 0.2, y - legH);
  ctx.lineTo(x - bodyW * 0.2 + swing, y - 1);
  ctx.moveTo(x + bodyW * 0.2, y - legH);
  ctx.lineTo(x + bodyW * 0.2 - swing, y - 1);
  ctx.stroke();
  // Body.
  const shirt = kind === 'pensyarah' ? '#2d3a5a' : kind === 'penghantar' ? '#f08a24' : kind === 'troli' ? '#2f6fb3' : SHIRT[p.id % SHIRT.length];
  ctx.fillStyle = shirt;
  roundRect(ctx, x - bodyW / 2, bodyY, bodyW, bodyH, bodyW * 0.32);
  ctx.fill();
  if (kind === 'pensyarah') {
    ctx.fillStyle = '#f4f4f4';
    ctx.beginPath();
    ctx.moveTo(x - bodyW * 0.18, bodyY);
    ctx.lineTo(x, bodyY + bodyH * 0.45);
    ctx.lineTo(x + bodyW * 0.18, bodyY);
    ctx.fill();
    ctx.strokeStyle = '#c62828';
    ctx.lineWidth = Math.max(1.5, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(x, bodyY + 1);
    ctx.lineTo(x, bodyY + bodyH * 0.42);
    ctx.stroke();
    // A briefcase.
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(x + bodyW * 0.5, y - legH * 0.95, s * 0.16, s * 0.12);
  } else if (kind === 'pelajar') {
    // A backpack strap.
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = Math.max(1.5, s * 0.035);
    ctx.beginPath();
    ctx.moveTo(x - bodyW * 0.25, bodyY + 2);
    ctx.lineTo(x - bodyW * 0.25, bodyY + bodyH * 0.7);
    ctx.stroke();
  }
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = `800 ${Math.max(8, Math.round(bodyH * 0.5))}px Lexend, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, bodyY + bodyH * 0.55);
  }
  // Head.
  const tudung = kind === 'pelajar' && p.id % 3 === 0;
  if (tudung) {
    ctx.fillStyle = TUDUNG[p.id % TUDUNG.length];
    ctx.beginPath();
    ctx.moveTo(x - headR * 1.25, bodyY + bodyH * 0.35);
    ctx.quadraticCurveTo(x - headR * 1.35, headY - headR * 1.3, x, headY - headR * 1.2);
    ctx.quadraticCurveTo(x + headR * 1.35, headY - headR * 1.3, x + headR * 1.25, bodyY + bodyH * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(x, headY, headR * (tudung ? 0.82 : 1), 0, Math.PI * 2);
  ctx.fill();
  if (!tudung) {
    ctx.fillStyle = kind === 'troli' ? '#2f6fb3' : kind === 'penghantar' ? '#f08a24' : '#2a1d17';
    ctx.beginPath();
    ctx.arc(x, headY, headR * (kind === 'penghantar' ? 1.12 : 1.02), Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    if (kind === 'troli') ctx.fillRect(x, headY - headR * 0.5, headR * 1.2, headR * 0.35);
  }
  // Face: eyes, and a mood.
  ctx.fillStyle = '#1b1b1b';
  const er = Math.max(0.9, headR * 0.12);
  ctx.beginPath();
  ctx.arc(x - headR * 0.35, headY, er, 0, Math.PI * 2);
  ctx.arc(x + headR * 0.35, headY, er, 0, Math.PI * 2);
  ctx.fill();
  if (angry || happy) {
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = Math.max(1, headR * 0.13);
    ctx.beginPath();
    if (happy) ctx.arc(x, headY + headR * 0.25, headR * 0.35, 0.15 * Math.PI, 0.85 * Math.PI);
    else ctx.arc(x, headY + headR * 0.7, headR * 0.32, 1.2 * Math.PI, 1.8 * Math.PI);
    ctx.stroke();
  }
  if (angry) {
    ctx.fillStyle = '#e53935';
    ctx.font = `800 ${Math.round(s * 0.3)}px Lexend, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!!', x, headY - headR * 2.2);
  }
}

function drawTrolley(ctx, x, y, s) {
  const w = s * 0.42;
  const hgt = s * 0.36;
  const bx = x + s * 0.06;
  ctx.fillStyle = '#ffd23f';
  roundRect(ctx, bx, y - hgt - s * 0.07, w, hgt, 3);
  ctx.fill();
  ctx.fillStyle = '#3c8d5a';
  ctx.fillRect(bx + w * 0.15, y - hgt - s * 0.2, w * 0.3, s * 0.14); // a bucket
  ctx.strokeStyle = '#555';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(bx + w * 0.75, y - hgt - s * 0.07);
  ctx.lineTo(bx + w * 0.75, y - hgt - s * 0.3); // a mop
  ctx.stroke();
  ctx.fillStyle = '#333';
  ctx.beginPath();
  ctx.arc(bx + w * 0.2, y - s * 0.035, s * 0.035, 0, Math.PI * 2);
  ctx.arc(bx + w * 0.8, y - s * 0.035, s * 0.035, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}
