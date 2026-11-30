// Raja Ping Pong: the seven places, one for each opponent (ai.js: venue), from the beginner's
// college games room to the champion's arena. Each is built from canvas textures and simple
// shapes (no files to load), with its own light (VENUE_LIGHT); scene.js swaps them per match.
//
// The table stands at the middle (0, 0, 0), its length along z; the bot's end is −z, the
// camera +z. A venue: buildVenue(id, { makeTable }) → a group, with userData.tick(dt) if
// something in it moves (a fan, camera flashes).
import * as THREE from '../../shared/vendor/three.module.min.js';

// ---------- canvas helpers ----------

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
/** Speckle a rectangle with small dots of the given colours (paint, terrazzo, grit). */
function speckle(g, x, y, w, h, n, colours, alpha = 0.5, size = 3) {
  g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    g.fillStyle = colours[i % colours.length];
    g.fillRect(x + Math.random() * w, y + Math.random() * h, 1 + Math.random() * size, 1 + Math.random() * size);
  }
  g.globalAlpha = 1;
}
const FONT = (weight, px) => `${weight} ${px}px Lexend, system-ui, sans-serif`;

// ---------- textures: floors ----------

/** Terrazzo (Pemadam's floor): warm grey speckled tiles, one a metre. */
function terrazzo() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#a7a196';
  g.fillRect(0, 0, 256, 256);
  speckle(g, 0, 0, 256, 256, 1100, ['#88837a', '#c2bdb2', '#76716a', '#d6d1c6', '#9b8f7f']);
  g.globalAlpha = 0.45;
  g.strokeStyle = '#6a665f';
  g.lineWidth = 2;
  g.strokeRect(1, 1, 254, 254);
  g.globalAlpha = 1;
  return texture(c, true);
}

/** Wooden planks, a metre square: `n` boards across in a few close shades, with grain. */
function planks(shades, n = 8, gap = 'rgba(40,24,12,0.45)') {
  const [c, g] = canvas(256, 256);
  const w = 256 / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = shades[i % shades.length];
    g.fillRect(i * w, 0, w, 256);
    // Boards end at different places.
    const cut = ((i * 97) % 256);
    g.fillStyle = gap;
    g.fillRect(i * w, cut, w, 2);
  }
  g.strokeStyle = 'rgba(60,35,15,0.16)';
  g.lineWidth = 1;
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 256;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 4, 90, x - 4, 170, x + 2, 256); g.stroke();
  }
  g.fillStyle = gap;
  for (let i = 0; i <= n; i++) g.fillRect(i * w - 1, 0, 2, 256);
  return texture(c, true);
}

/** A sports floor: one colour with a fine grit (a metre square). */
function sportsFloor(base, grit = ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.07)']) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  speckle(g, 0, 0, 256, 256, 1500, grit, 1, 2);
  return texture(c, true);
}

/** Grass: green with blades of lighter and darker green. */
function grass() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#6aa84f';
  g.fillRect(0, 0, 256, 256);
  speckle(g, 0, 0, 256, 256, 2600, ['#5b9a43', '#7fbf5f', '#4f8a3a', '#8fcc6a'], 0.7, 3);
  return texture(c, true);
}

// ---------- textures: walls (2 m wide, 3.2 m tall unless said) ----------

/** Painted wall: `top` above, a `band` colour up to `bandH` metres, a dark skirting. */
function paintedWall(top, band, bandH, { h = 3.2, rail = null } = {}) {
  const H = 820, m = H / h;
  const [c, g] = canvas(512, H);
  g.fillStyle = top;
  g.fillRect(0, 0, 512, H);
  speckle(g, 0, 0, 512, H, 900, ['rgba(255,255,255,0.10)', 'rgba(90,70,50,0.05)'], 1, 2);
  if (band) {
    g.fillStyle = band;
    g.fillRect(0, H - bandH * m, 512, bandH * m);
    if (rail) { g.fillStyle = rail; g.fillRect(0, H - bandH * m - 8, 512, 10); }
  }
  g.fillStyle = 'rgba(40,30,20,0.75)';
  g.fillRect(0, H - 0.1 * m, 512, 0.1 * m);
  return texture(c, true);
}

/** The games room's wall: cream above, a varnished wood panel to 1.05 m, a rail, a skirting. */
function panelledWall() {
  const H = 820, m = H / 3.2;
  const [c, g] = canvas(512, H);
  g.fillStyle = '#efe5d3';
  g.fillRect(0, 0, 512, H);
  speckle(g, 0, 0, 512, H * 0.68, 700, ['rgba(255,255,255,0.08)', 'rgba(120,90,60,0.05)'], 1, 2);
  const top = H - 1.05 * m;
  const wood = g.createLinearGradient(0, top, 0, H);
  wood.addColorStop(0, '#b47e4f');
  wood.addColorStop(1, '#9a6538');
  g.fillStyle = wood;
  g.fillRect(0, top, 512, H - top);
  g.strokeStyle = 'rgba(70,40,20,0.35)';
  g.lineWidth = 3;
  for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, top); g.lineTo(x, H); g.stroke(); }
  g.fillStyle = '#7a4a26';
  g.fillRect(0, top - 10, 512, 14);
  g.fillStyle = '#4a2e1a';
  g.fillRect(0, H - 0.1 * m, 512, 0.1 * m);
  return texture(c, true);
}

/** Timber wall (a kampung balai): horizontal boards, overlapping, dark brown. */
function timberWall() {
  const H = 820;
  const [c, g] = canvas(512, H);
  const board = 40;
  for (let y = 0; y < H; y += board) {
    g.fillStyle = ['#7a4f2c', '#6e4526', '#835731', '#744b29'][(y / board) % 4];
    g.fillRect(0, y, 512, board);
    g.fillStyle = 'rgba(30,15,5,0.45)';
    g.fillRect(0, y + board - 4, 512, 4);
    g.fillStyle = 'rgba(255,220,170,0.08)';
    g.fillRect(0, y, 512, 3);
  }
  g.strokeStyle = 'rgba(40,20,8,0.18)';
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * H;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + 4, 340, y - 4, 512, y + 2); g.stroke();
  }
  g.fillStyle = 'rgba(30,15,5,0.5)'; // posts
  for (const x of [0, 256]) g.fillRect(x, 0, 14, H);
  return texture(c, true);
}

/** A crowd in the stands: rows of seats, people in team colours (the arena's far wall). */
function crowdWall(w = 1024, h = 512) {
  const [c, g] = canvas(w, h);
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#070a16');
  grad.addColorStop(0.5, '#141b38');
  grad.addColorStop(1, '#221a36');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  for (let row = 0; row < 11; row++) {
    const y = 90 + row * 36;
    for (let x = 8 + (row % 2) * 12; x < w; x += 24) {
      g.fillStyle = `rgba(${70 + row * 8}, ${50 + row * 5}, ${100 + row * 6}, 0.55)`;
      g.fillRect(x, y, 18, 16);
      if (Math.random() < 0.62) {
        g.fillStyle = ['#e0a46a', '#7b4f2e', '#c98a5a', '#3a2a22', '#f0c49a'][Math.floor(Math.random() * 5)];
        g.beginPath(); g.arc(x + 9, y - 6, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#f5f5f5', '#ff7043'][Math.floor(Math.random() * 7)];
        g.fillRect(x + 2, y + 1, 14, 12);
      }
    }
  }
  return texture(c);
}

// ---------- textures: things on walls ----------

function dartboard() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#5a3a22';
  g.beginPath(); g.arc(128, 128, 127, 0, Math.PI * 2); g.fill();
  const seg = (r0, r1, colours) => {
    for (let i = 0; i < 20; i++) {
      const a0 = ((i - 0.5) / 20) * Math.PI * 2, a1 = ((i + 0.5) / 20) * Math.PI * 2;
      g.fillStyle = colours[i % 2];
      g.beginPath(); g.arc(128, 128, r1, a0, a1); g.arc(128, 128, r0, a1, a0, true); g.fill();
    }
  };
  seg(0, 108, ['#1d1d1d', '#efe6cf']);
  seg(98, 108, ['#c62828', '#2e7d32']);
  seg(58, 66, ['#c62828', '#2e7d32']);
  g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(128, 128, 12, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c62828'; g.beginPath(); g.arc(128, 128, 5, 0, Math.PI * 2); g.fill();
  return texture(c);
}

/** A poster: a colour field, a bat and ball, a title and a line, a white border. */
function poster(bg, title, sub, accent = '#ffd54f') {
  const [c, g] = canvas(256, 360);
  g.fillStyle = '#fbf7ee';
  g.fillRect(0, 0, 256, 360);
  g.fillStyle = bg;
  g.fillRect(12, 12, 232, 336);
  g.fillStyle = accent;
  g.beginPath(); g.arc(150, 130, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c62828';
  g.beginPath(); g.ellipse(112, 150, 46, 50, -0.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8d5b2c';
  g.save(); g.translate(140, 195); g.rotate(-0.5); g.fillRect(-10, 0, 20, 58); g.restore();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(186, 86, 13, 0, Math.PI * 2); g.fill();
  g.textAlign = 'center';
  g.font = FONT(800, 34);
  title.split('\n').forEach((line, i) => g.fillText(line, 128, 268 + i * 36));
  g.font = FONT(600, 16);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillText(sub, 128, 336);
  return texture(c);
}

/** A banner: words on a strip, an edge of another colour. */
function banner(text, bg = '#23305c', edge = '#ffd54f', ink = '#ffffff', w = 1024) {
  const [c, g] = canvas(w, 160);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, 160);
  g.fillStyle = edge;
  g.fillRect(0, 0, w, 8);
  g.fillRect(0, 152, w, 8);
  g.font = FONT(800, 78);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = ink;
  g.fillText(text, w / 2, 86);
  return texture(c);
}

/** Daylight through glass: bright sky fading to green (or a warm evening, `evening`). */
function daylight(evening = false) {
  const [c, g] = canvas(128, 192);
  const sky = g.createLinearGradient(0, 0, 0, 192);
  if (evening) {
    sky.addColorStop(0, '#ffe2a8');
    sky.addColorStop(0.6, '#ffb36b');
    sky.addColorStop(1, '#8a6a3a');
  } else {
    sky.addColorStop(0, '#fffdf4');
    sky.addColorStop(0.6, '#d9ecf5');
    sky.addColorStop(1, '#b9d9a8');
  }
  g.fillStyle = sky;
  g.fillRect(0, 0, 128, 192);
  return texture(c);
}

/** A louvre (nako) window: a frame and slanted glass slats with the light behind. */
function louvre(evening = false) {
  const [c, g] = canvas(128, 192);
  g.drawImage(daylight(evening).image, 0, 0);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (let y = 10; y < 192; y += 18) g.fillRect(6, y, 116, 6);
  g.strokeStyle = '#f5f1e8';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 184);
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(64, 4); g.lineTo(64, 188); g.stroke();
  return texture(c);
}

/** The Jalur Gemilang: 14 red and white stripes, a blue canton with the crescent and star. */
function jalurGemilang() {
  const [c, g] = canvas(280, 140);
  for (let i = 0; i < 14; i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#cc0001';
    g.fillRect(0, i * 10, 280, 10);
  }
  g.fillStyle = '#010066';
  g.fillRect(0, 0, 140, 80);
  g.fillStyle = '#ffcc00';
  g.beginPath(); g.arc(52, 40, 26, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#010066';
  g.beginPath(); g.arc(60, 40, 22, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffcc00';
  g.beginPath();
  for (let i = 0; i < 28; i++) {
    const r = i % 2 ? 9 : 22, a = (i / 28) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(100 + Math.cos(a) * r, 40 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  return texture(c);
}

/** Stage curtains: maroon velvet in folds. */
function curtain() {
  const [c, g] = canvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const k = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 12);
    g.fillStyle = `rgb(${90 + k * 60}, ${14 + k * 16}, ${24 + k * 18})`;
    g.fillRect(x, 0, 1, 256);
  }
  return texture(c, true);
}

/** A whiteboard with a lesson on it. */
function whiteboard() {
  const [c, g] = canvas(384, 192);
  g.fillStyle = '#9aa0a6';
  g.fillRect(0, 0, 384, 192);
  g.fillStyle = '#fbfbf8';
  g.fillRect(8, 8, 368, 176);
  g.fillStyle = '#1e5aa8';
  g.font = FONT(700, 22);
  g.fillText('Pendidikan Jasmani', 24, 44);
  g.font = FONT(500, 18);
  g.fillStyle = '#333';
  ['1. Servis: bola masuk dahulu', '2. Baca putaran bola', '3. Hormati lawan'].forEach((t, i) => g.fillText(t, 24, 84 + i * 30));
  return texture(c);
}

/** A flip scoreboard (the club's). */
function scoreboard() {
  const [c, g] = canvas(256, 160);
  g.fillStyle = '#1b1b1b';
  g.fillRect(0, 0, 256, 160);
  for (const [x, n, col] of [[16, '11', '#c62828'], [140, '09', '#1e88e5']]) {
    g.fillStyle = col;
    g.fillRect(x, 20, 100, 120);
    g.fillStyle = '#fff';
    g.font = FONT(800, 72);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n, x + 50, 84);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x, 78, 100, 3);
  }
  return texture(c);
}

/** Windows of a block of flats, seen from afar. */
function flats() {
  const [c, g] = canvas(128, 256);
  g.fillStyle = '#e8dccb';
  g.fillRect(0, 0, 128, 256);
  for (let y = 10; y < 256; y += 22) {
    for (let x = 8; x < 128; x += 24) {
      g.fillStyle = Math.random() < 0.2 ? '#f7e7b0' : '#7f9bb0';
      g.fillRect(x, y, 14, 12);
    }
  }
  return texture(c, true);
}

/** A chain-link fence: a diamond mesh, see-through. */
function chainLink() {
  const [c, g] = canvas(64, 64);
  g.strokeStyle = 'rgba(70,80,85,0.9)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath();
  g.stroke();
  return texture(c, true);
}

/** The arena's big screen. */
function bigScreen() {
  const [c, g] = canvas(512, 256);
  const grad = g.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#1a1f4d');
  grad.addColorStop(1, '#3a1450');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);
  g.textAlign = 'center';
  g.fillStyle = '#ffd54f';
  g.font = FONT(800, 30);
  g.fillText('PERLAWANAN AKHIR', 256, 70);
  g.fillStyle = '#ffffff';
  g.font = FONT(800, 58);
  g.fillText('RAJA PING PONG', 256, 140);
  g.font = FONT(600, 24);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillText('ARKED WARGA', 256, 196);
  return texture(c);
}

/** A surround (the arena's): navy with a name along it, set towards `at`. */
function surround(text, at = 0.5) {
  const [c, g] = canvas(1024, 128);
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#1b2a5c');
  grad.addColorStop(1, '#10183a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#ffd54f';
  g.fillRect(0, 0, 1024, 6);
  g.font = FONT(800, 64);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffffff';
  g.fillText(text, 1024 * at, 70);
  return texture(c);
}

/** A soft round pool of light (for the floor under the arena's spotlights). */
function lightPool() {
  const [c, g] = canvas(256, 256);
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,248,225,0.55)');
  grad.addColorStop(0.6, 'rgba(255,240,210,0.18)');
  grad.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return texture(c);
}

// ---------- building blocks ----------

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });

/** A small builder: adds meshes to `group` with a position, a turn and shadows. */
function kit(group) {
  const add = (geo, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true, receive = false, overhead = false, extra = false } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = receive;
    // Hung from the ceiling: hidden when the camera is above it (scene.js), so it never hangs
    // between the camera and the table.
    if (overhead) m.userData.overhead = true;
    // Nice but not needed: dropped when a slow phone steps its quality right down (scene.js).
    if (extra) m.userData.extra = true;
    group.add(m);
    return m;
  };
  /** A picture flat on a wall (or anywhere): a plane with this map. */
  const flat = (map, w, h, pos, extra = {}) => add(new THREE.PlaneGeometry(w, h), std({ map, roughness: 0.8, ...extra }), { ...pos, cast: false });
  return { add, flat };
}

/**
 * A room: the floor (`floorMap`, one repeat a metre), the back and side walls (`wallMap()`, 2 m
 * a repeat), and a ceiling unless `open`. No wall behind the camera.
 */
function room(group, { x, back, front, h, floorMap, wallMap, ceiling = 0xf6f1e7, floorRough = 0.75 }) {
  const { add } = kit(group);
  const W = x * 2, D = front - back, cz = (back + front) / 2;
  floorMap.repeat.set(W, D);
  add(new THREE.PlaneGeometry(W, D), std({ map: floorMap, roughness: floorRough }), { z: cz, rx: -Math.PI / 2, cast: false, receive: true });
  const wall = (len, wx, wz, ry) => {
    const map = wallMap();
    map.repeat.set(len / 2, 1);
    add(new THREE.PlaneGeometry(len, h), std({ map, roughness: 0.9 }), { x: wx, y: h / 2, z: wz, ry, cast: false, receive: true });
  };
  wall(W, 0, back, 0);
  wall(D, -x, cz, Math.PI / 2);
  wall(D, x, cz, -Math.PI / 2);
  if (ceiling !== null) add(new THREE.PlaneGeometry(W, D), std({ color: ceiling, roughness: 1 }), { y: h, z: cz, rx: Math.PI / 2, cast: false });
}

/** A window on a wall: glowing glass (its own light) in a frame with a cross bar. */
function windowOn(group, map, { x, y, z, w, h, ry = 0, frame = 0xfaf7f0, glow = 0.9 }) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  const { add } = kit(g);
  add(new THREE.PlaneGeometry(w, h), std({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow }), { cast: false });
  const fm = std({ color: frame, roughness: 0.6 });
  for (const [fw, fh, fx, fy] of [[w + 0.12, 0.07, 0, h / 2], [w + 0.12, 0.09, 0, -h / 2], [0.07, h + 0.1, -w / 2, 0], [0.07, h + 0.1, w / 2, 0], [0.045, h, 0, 0], [w, 0.045, 0, 0]]) {
    add(new THREE.BoxGeometry(fw, fh, 0.05), fm, { x: fx, y: fy, z: 0.02, cast: false });
  }
  group.add(g);
}

/** A bar stool. */
function stool(add, x, z, seat = 0xc0392b) {
  const metal = std({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.7 });
  add(new THREE.CylinderGeometry(0.2, 0.18, 0.08, 20), std({ color: seat, roughness: 0.55 }), { x, y: 0.74, z });
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 10), metal, { x, y: 0.37, z });
  add(new THREE.TorusGeometry(0.15, 0.012, 6, 20), metal, { x, y: 0.28, z, rx: Math.PI / 2 });
  add(new THREE.CylinderGeometry(0.19, 0.21, 0.025, 20), metal, { x, y: 0.0125, z });
}

/** A plastic chair (school, balai). */
function chair(add, x, z, ry, colour) {
  const m = std({ color: colour, roughness: 0.5 });
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  const k = kit(g);
  k.add(new THREE.BoxGeometry(0.42, 0.04, 0.4), m, { y: 0.45 });
  k.add(new THREE.BoxGeometry(0.42, 0.42, 0.04), m, { y: 0.68, z: -0.19, rx: -0.08 });
  for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) k.add(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6), std({ color: 0x8a8f96, metalness: 0.6, roughness: 0.4 }), { x: lx, y: 0.225, z: lz });
  add.group.add(g);
  return g;
}

/** A low-poly tree: a trunk and a crown of faceted blobs. */
function tree(add, x, z, s = 1, leaf = 0x5c9e5a) {
  const trunk = std({ color: 0x7a5534, roughness: 0.9, flatShading: true });
  const leaves = std({ color: leaf, roughness: 0.85, flatShading: true });
  add(new THREE.CylinderGeometry(0.09 * s, 0.13 * s, 1.6 * s, 6), trunk, { x, y: 0.8 * s, z });
  for (const [dx, dy, dz, r] of [[0, 2.0, 0, 0.8], [-0.45, 1.7, 0.2, 0.55], [0.45, 1.75, -0.1, 0.6], [0.1, 2.5, 0.1, 0.5]]) {
    add(new THREE.IcosahedronGeometry(r * s, 0), leaves, { x: x + dx * s, y: dy * s, z: z + dz * s });
  }
}

/** A potted plant. */
function plant(add, x, z) {
  add(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 10), std({ color: 0xc8693e, roughness: 0.8, flatShading: true }), { x, y: 0.18, z });
  const leaf = std({ color: 0x5c9e5a, roughness: 0.8, flatShading: true });
  for (const [dx, dy, s] of [[0, 0.62, 0.3], [-0.12, 0.48, 0.22], [0.13, 0.5, 0.2]]) add(new THREE.IcosahedronGeometry(s, 0), leaf, { x: x + dx, y: dy, z: z + dx * 0.4 });
}

/** A ceiling fan, turning (returns the blades, to spin in tick). */
function fan(add, x, y, z) {
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 6), std({ color: 0xdedede }), { x, y: y + 0.2, z, cast: false, overhead: true });
  const blades = new THREE.Group();
  blades.userData.overhead = true;
  blades.position.set(x, y, z);
  const k = kit(blades);
  const wood = std({ color: 0x8a5a33, roughness: 0.6 });
  k.add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12), std({ color: 0xeeeeee }), { cast: false });
  for (let i = 0; i < 4; i++) k.add(new THREE.BoxGeometry(0.55, 0.012, 0.12), wood, { x: Math.cos((i * Math.PI) / 2) * 0.33, z: Math.sin((i * Math.PI) / 2) * 0.33, ry: -(i * Math.PI) / 2, cast: false });
  add.group.add(blades);
  return blades;
}

/** A trophy: a gold cup on a base. */
function trophy(add, x, y, z, s = 1) {
  const gold = std({ color: 0xffcf40, roughness: 0.25, metalness: 0.85 });
  const pts = [[0, 0], [0.09, 0], [0.09, 0.03], [0.03, 0.05], [0.025, 0.14], [0.05, 0.16], [0.1, 0.22], [0.11, 0.32], [0.1, 0.33]].map(([px, py]) => new THREE.Vector2(px * s, py * s));
  add(new THREE.LatheGeometry(pts, 18), gold, { x, y, z });
  for (const sx of [-1, 1]) add(new THREE.TorusGeometry(0.045 * s, 0.01 * s, 6, 12, Math.PI), gold, { x: x + sx * 0.1 * s, y: y + 0.26 * s, z, rz: sx * Math.PI / 2 });
}

// ---------- the seven places ----------

/** Amin: the college games room (Bilik Rekreasi Kolej), in daylight. */
function bilik(group) {
  const R = { x: 3.6, back: -4.6, front: 5.5, h: 3.2 };
  room(group, { ...R, floorMap: terrazzo(), wallMap: panelledWall });
  const { add, flat } = kit(group);
  add.group = group;
  const B = R.back + 0.012;
  flat(banner('ARKED WARGA'), 2.6, 0.4, { y: 2.62, z: B });
  windowOn(group, daylight(), { x: -2.55, y: 1.85, z: B, w: 1.3, h: 1.25 });
  add(new THREE.BoxGeometry(0.78, 0.78, 0.03), std({ color: 0x2b2420, roughness: 0.9 }), { x: 2.35, y: 1.75, z: B + 0.015, cast: false });
  add(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 32), std({ map: dartboard(), roughness: 0.8 }), { x: 2.35, y: 1.75, z: B + 0.05, rx: Math.PI / 2, ry: Math.PI / 2 });
  flat(poster('#5b4bb5', 'RAJA\nPING PONG', 'Kejohanan Kampus'), 0.62, 0.87, { x: -1.05, y: 1.7, z: B });
  flat(poster('#e07a5f', 'LAWAN\nSANG RAJA', 'Tujuh lawan, satu takhta', '#f4d35e'), 0.62, 0.87, { x: 1.15, y: 1.7, z: B });
  flat(poster('#2a9d8f', 'MAIN\nBERSIH', 'Hormati lawan', '#e9c46a'), 0.62, 0.87, { x: -R.x + 0.012, y: 1.7, z: -1.5, ry: Math.PI / 2 });
  flat(poster('#3d5a80', 'SERVIS\nTEPAT', 'Bola masuk dahulu', '#ee6c4d'), 0.62, 0.87, { x: R.x - 0.012, y: 1.7, z: -2.2, ry: -Math.PI / 2 });
  for (const z of [-3.4, -2.2, -1.0]) stool(add, R.x - 0.55, z);
  add(new THREE.BoxGeometry(0.5, 0.8, 1.6), std({ color: 0x9b6a40, roughness: 0.6 }), { x: -R.x + 0.27, y: 0.4, z: -3.2, receive: true });
  add(new THREE.BoxGeometry(0.34, 0.16, 0.3), std({ color: 0xf2f2f2, roughness: 0.8 }), { x: -R.x + 0.3, y: 0.88, z: -3.5 });
  const ball = std({ color: 0xff9f43, roughness: 0.4 });
  for (let i = 0; i < 7; i++) add(new THREE.SphereGeometry(0.022, 10, 8), ball, { x: -R.x + 0.22 + (i % 4) * 0.05, y: 0.975, z: -3.58 + Math.floor(i / 4) * 0.06 + (i % 2) * 0.03, cast: false });
  plant(add, -R.x + 0.45, R.back + 0.45);
}

/** Cikgu Rosnah: the school hall (Dewan Sekolah): a stage, louvre windows, stacked chairs. */
function sekolah(group) {
  const R = { x: 4.4, back: -5.2, front: 5.5, h: 3.6 };
  room(group, { ...R, floorMap: planks(['#c08a57', '#b57f4d', '#c99460', '#ba8452'], 10), wallMap: () => paintedWall('#dff0e2', '#5f9a72', 1.2, { h: 3.6, rail: '#3f6e4f' }), ceiling: 0xf4f4ef });
  const { add, flat } = kit(group);
  add.group = group;
  const B = R.back;
  // The stage across the back: a raised platform, maroon curtains drawn to the sides, the flag
  // and the school's name above.
  add(new THREE.BoxGeometry(R.x * 2, 0.8, 1.2), std({ color: 0x8a5a33, roughness: 0.6 }), { y: 0.4, z: B + 0.6, receive: true });
  const cur = curtain();
  cur.repeat.set(2, 1);
  for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(2.2, 2.6), std({ map: cur, roughness: 0.9, side: THREE.DoubleSide }), { x: sx * 2.9, y: 2.1, z: B + 0.25, cast: false });
  add(new THREE.PlaneGeometry(R.x * 2, 0.5), std({ map: cur, roughness: 0.9 }), { y: 3.3, z: B + 0.24, cast: false });
  flat(banner('SEKOLAH KEBANGSAAN ARKED', '#1f4e79', '#ffd54f', '#ffffff', 1536), 3.2, 0.36, { y: 2.85, z: B + 0.02 });
  flat(jalurGemilang(), 1.1, 0.55, { x: 0, y: 2.05, z: B + 0.02 });
  add(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 6), std({ color: 0xd8d8d8, metalness: 0.6, roughness: 0.3 }), { x: -0.6, y: 1.9, z: B + 0.03, cast: false });
  // Louvre windows along both side walls, and a clock.
  for (const z of [-3.6, -1.4, 0.8]) for (const sx of [-1, 1]) {
    flat(louvre(), 1.0, 1.4, { x: sx * (R.x - 0.012), y: 2.1, z, ry: -sx * Math.PI / 2 }, { emissive: 0xffffff, emissiveMap: louvre(), emissiveIntensity: 0.75 });
  }
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 24), std({ color: 0xfafafa }), { x: R.x - 0.03, y: 2.9, z: -2.5, rz: Math.PI / 2, cast: false });
  add(new THREE.TorusGeometry(0.2, 0.02, 6, 24), std({ color: 0x2b2b2b }), { x: R.x - 0.03, y: 2.9, z: -2.5, ry: Math.PI / 2, cast: false });
  // A whiteboard on the left wall, stacked blue chairs on the right, a teacher's table.
  flat(whiteboard(), 1.6, 0.8, { x: -R.x + 0.012, y: 1.55, z: -1.8, ry: Math.PI / 2 });
  for (let i = 0; i < 4; i++) chair(add, R.x - 0.6, -2.4 + i * 0.55, -Math.PI / 2, i % 2 ? 0x2f6db5 : 0xd9534f);
  add(new THREE.BoxGeometry(1.2, 0.76, 0.6), std({ color: 0x9b6a40, roughness: 0.6 }), { x: -R.x + 0.8, y: 0.38, z: -3.6, receive: true });
  // Fluorescent tubes on the ceiling.
  const tube = std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9 });
  for (const z of [-3, 0, 3]) for (const x of [-1.6, 1.6]) add(new THREE.BoxGeometry(1.2, 0.04, 0.08), tube, { x, y: R.h - 0.03, z, cast: false, overhead: true });
}

/** Danial: the park court (Gelanggang Taman): outdoors, a fence, trees, a wakaf, flats. */
function taman(group) {
  const { add, flat } = kit(group);
  add.group = group;
  // Grass all round, and the concrete court slab, painted green with white edges.
  const g = grass();
  g.repeat.set(30, 30);
  add(new THREE.PlaneGeometry(60, 60), std({ map: g, roughness: 1 }), { rx: -Math.PI / 2, y: -0.005, cast: false, receive: true });
  const slab = sportsFloor('#4f8f6e');
  slab.repeat.set(7, 10);
  add(new THREE.BoxGeometry(7, 0.06, 10), std({ map: slab, roughness: 0.8 }), { y: 0.0, z: -0.6, cast: false, receive: true });
  const line = std({ color: 0xf4f4f4, roughness: 0.6 });
  for (const [w, d, x, z] of [[7, 0.06, 0, -5.57], [7, 0.06, 0, 4.37], [0.06, 10, -3.47, -0.6], [0.06, 10, 3.47, -0.6]]) add(new THREE.BoxGeometry(w, 0.005, d), line, { x, y: 0.032, z, cast: false });
  // The fence behind and either side: posts and see-through chain link.
  const mesh = chainLink();
  const fence = (len, x, z, ry) => {
    const map = mesh.clone();
    map.needsUpdate = true;
    map.repeat.set(len * 3, 3 * 1.0);
    add(new THREE.PlaneGeometry(len, 2.2), std({ map, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6 }), { x, y: 1.1, z, ry, cast: false });
  };
  fence(7, 0, -5.6, 0);
  fence(9, -3.5, -1.1, Math.PI / 2);
  fence(9, 3.5, -1.1, Math.PI / 2);
  const post = std({ color: 0x5a6266, metalness: 0.5, roughness: 0.5 });
  for (const [x, z] of [[-3.5, -5.6], [3.5, -5.6], [-1.75, -5.6], [0, -5.6], [1.75, -5.6], [-3.5, -3.3], [3.5, -3.3], [-3.5, -1], [3.5, -1], [-3.5, 1.3], [3.5, 1.3], [-3.5, 3.4], [3.5, 3.4]]) {
    add(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 8), post, { x, y: 1.15, z });
  }
  // Trees beyond the fence, a wakaf (a shelter with a pointed roof), lamp posts, flats far off.
  for (const [x, z, s] of [[-5.2, -7, 1.3], [-2.5, -8.5, 1.1], [1.5, -7.8, 1.4], [5, -6.5, 1.2], [-6, -2, 1.1], [6.2, -1.5, 1.3], [-6.5, 2.5, 1.2], [6.5, 3, 1.1]]) tree(add, x, z, s, [0x5c9e5a, 0x4e8f4c, 0x6aaa58][Math.floor(Math.abs(x * z)) % 3]);
  const wood = std({ color: 0x8a5a33, roughness: 0.7 });
  for (const [x, z] of [[-6, -5.2], [-4.4, -5.2], [-6, -3.6], [-4.4, -3.6]]) add(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), wood, { x, y: 1.1, z });
  add(new THREE.ConeGeometry(1.4, 0.9, 4), std({ color: 0xb5462e, roughness: 0.7, flatShading: true }), { x: -5.2, y: 2.6, z: -4.4, ry: Math.PI / 4 });
  add(new THREE.BoxGeometry(1.4, 0.06, 1.4), wood, { x: -5.2, y: 0.5, z: -4.4 });
  for (const x of [-3.9, 3.9]) {
    add(new THREE.CylinderGeometry(0.05, 0.07, 4, 8), post, { x, y: 2, z: -5.9 });
    add(new THREE.BoxGeometry(0.5, 0.12, 0.25), std({ color: 0xfaf6e8, emissive: 0xfff2c0, emissiveIntensity: 0.4 }), { x: x * 0.93, y: 4, z: -5.9 });
  }
  const fm = flats();
  for (const [x, z, h] of [[-9, -16, 9], [-2, -18, 12], [6, -15, 10]]) {
    const map = fm.clone();
    map.needsUpdate = true;
    map.repeat.set(2, h / 3);
    add(new THREE.BoxGeometry(5, h, 3), std({ map, roughness: 0.9 }), { x, y: h / 2, z, cast: false, extra: true });
  }
  // The sky: a big dome, blue above to pale at the horizon.
  const [c, cg] = canvas(16, 256);
  const sky = cg.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#5aa6e6');
  sky.addColorStop(0.5, '#a8d4f0');
  sky.addColorStop(1, '#e8f4f8');
  cg.fillStyle = sky;
  cg.fillRect(0, 0, 16, 256);
  const dome = add(new THREE.SphereGeometry(40, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: texture(c), side: THREE.BackSide, fog: false }), { cast: false });
  dome.scale.y = 0.6;
  flat(banner('GELANGGANG TAMAN ARKED', '#2a6f4f', '#ffd54f', '#ffffff', 1536), 3.0, 0.32, { y: 1.9, z: -5.58 });
}

/** Pak Cik Kassim: the kampung balai raya, in the warm evening: timber, a fan, a hanging lamp. */
function balai(group) {
  const R = { x: 4, back: -5, front: 5.5, h: 3.4 };
  room(group, { ...R, floorMap: planks(['#8a5a33', '#7d5130', '#94633a'], 6), wallMap: timberWall, ceiling: 0x6b4a2e, floorRough: 0.8 });
  const { add, flat } = kit(group);
  add.group = group;
  const B = R.back + 0.012;
  // Louvre windows with the evening sun, a notice board, the balai's name on a carved board.
  for (const x of [-2.6, 2.6]) windowOn(group, louvre(true), { x, y: 1.9, z: B, w: 1.0, h: 1.3, frame: 0x5a3a20, glow: 1.1 });
  for (const z of [-3.2, -0.8]) for (const sx of [-1, 1]) windowOn(group, louvre(true), { x: sx * (R.x - 0.012), y: 1.9, z, w: 1.0, h: 1.3, ry: -sx * Math.PI / 2, frame: 0x5a3a20, glow: 1.0 });
  flat(banner('BALAI RAYA KG. ARKED', '#5a3a20', '#e0b060', '#ffe8c0', 1280), 2.4, 0.34, { y: 2.85, z: B + 0.01 });
  add(new THREE.BoxGeometry(1.1, 0.75, 0.03), std({ color: 0xa47448, roughness: 0.9 }), { y: 1.7, z: B + 0.015, cast: false });
  flat(poster('#b5462e', 'GOTONG\nROYONG', 'Ahad ini, 8 pagi', '#f4d35e'), 0.4, 0.56, { x: -0.25, y: 1.7, z: B + 0.04 });
  flat(poster('#2a6f4f', 'KELAS\nPING PONG', 'Setiap Jumaat malam', '#e9c46a'), 0.4, 0.56, { x: 0.25, y: 1.7, z: B + 0.04 });
  // Benches along the walls, the fan overhead, a bare bulb on a cord over the table.
  const wood = std({ color: 0x6e4526, roughness: 0.7 });
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.4, 0.06, 2.6), wood, { x: sx * (R.x - 0.35), y: 0.45, z: -2 });
    for (const z of [-3.1, -0.9]) add(new THREE.BoxGeometry(0.36, 0.45, 0.06), wood, { x: sx * (R.x - 0.35), y: 0.225, z });
  }
  const blades = fan(add, 0, R.h - 0.45, -2.6);
  add(new THREE.CylinderGeometry(0.006, 0.006, 1.2, 4), std({ color: 0x222222 }), { y: R.h - 0.6, z: 0, cast: false, overhead: true });
  add(new THREE.SphereGeometry(0.06, 12, 8), std({ color: 0xfff2c8, emissive: 0xffd890, emissiveIntensity: 1.6 }), { y: R.h - 1.25, z: 0, cast: false, overhead: true });
  add(new THREE.ConeGeometry(0.16, 0.12, 12, 1, true), std({ color: 0x3a3a3a, side: THREE.DoubleSide }), { y: R.h - 1.17, z: 0, cast: false, overhead: true });
  const bulb = new THREE.PointLight(0xffc880, 3.2, 7, 1.6);
  bulb.position.set(0, R.h - 1.3, 0);
  bulb.userData.extra = true;
  group.add(bulb);
  plant(add, R.x - 0.5, R.back + 0.5);
  group.userData.tick = (dt) => { blades.rotation.y += dt * 4; };
}

/** Mei Ling: a ping pong club (Kelab Ping Pong): green walls, barriers, more tables, trophies. */
function kelab(group, { makeTable }) {
  const R = { x: 5, back: -5.4, front: 5.5, h: 3.6 };
  room(group, { ...R, floorMap: sportsFloor('#8c2f2a', ['rgba(255,220,200,0.05)', 'rgba(0,0,0,0.08)']), wallMap: () => paintedWall('#2f5a45', '#1f3f30', 1.0, { h: 3.6 }), ceiling: 0x2b3a33 });
  const { add, flat } = kit(group);
  add.group = group;
  const B = R.back + 0.012;
  flat(banner('KELAB PING PONG ARKED', '#1b2a5c', '#ffd54f', '#ffffff', 1536), 3.4, 0.38, { y: 2.95, z: B });
  // Low barriers round the court, as in a club or a tournament.
  const panelMat = std({ map: surround('KELAB PING PONG'), roughness: 0.6 });
  const back = std({ color: 0x1b2440 });
  const barrier = (x, z, ry) => add(new THREE.BoxGeometry(1.4, 0.7, 0.04), [back, back, back, back, panelMat, back], { x, y: 0.35, z, ry });
  for (let i = 0; i < 4; i++) barrier(-2.1 + i * 1.4, -3.6, 0);
  for (let i = 0; i < 3; i++) { barrier(-2.8, -2.9 + i * 1.4, Math.PI / 2); barrier(2.8, -2.9 + i * 1.4, -Math.PI / 2); }
  // Two more tables either side, beyond the barriers, and the scoreboard and trophy shelf.
  for (const sx of [-1, 1]) {
    const t = makeTable();
    t.position.set(sx * 4.1, 0, -1.2);
    t.rotation.y = Math.PI / 2;
    t.scale.setScalar(0.85);
    t.userData.extra = true;
    group.add(t);
  }
  flat(scoreboard(), 0.8, 0.5, { x: 1.9, y: 1.75, z: B });
  add(new THREE.BoxGeometry(1.4, 0.04, 0.3), std({ color: 0x8a5a33 }), { x: -1.9, y: 1.5, z: B + 0.15 });
  add(new THREE.BoxGeometry(1.4, 0.04, 0.3), std({ color: 0x8a5a33 }), { x: -1.9, y: 2.05, z: B + 0.15 });
  for (const [x, y, s] of [[-2.35, 1.52, 0.9], [-1.9, 1.52, 1.2], [-1.45, 1.52, 0.9], [-2.1, 2.07, 0.8], [-1.7, 2.07, 0.8]]) trophy(add, x, y, B + 0.15, s);
  flat(poster('#8e24aa', 'LATIHAN\nLOOP', 'Selasa & Khamis', '#ffd54f'), 0.62, 0.87, { x: -R.x + 0.012, y: 1.75, z: -2, ry: Math.PI / 2 });
  flat(poster('#c62828', 'LIGA\nKELAB', 'Daftar di kaunter', '#ffd54f'), 0.62, 0.87, { x: R.x - 0.012, y: 1.75, z: -2, ry: -Math.PI / 2 });
  // Hanging lamps over the table.
  const shade = std({ color: 0x1d1d1d, side: THREE.DoubleSide });
  const glow = std({ color: 0xffffff, emissive: 0xfff4d8, emissiveIntensity: 1.4 });
  for (const z of [-0.8, 0.8]) {
    add(new THREE.CylinderGeometry(0.006, 0.006, 1.0, 4), std({ color: 0x222222 }), { y: R.h - 0.5, z, cast: false, overhead: true });
    add(new THREE.ConeGeometry(0.28, 0.2, 16, 1, true), shade, { y: R.h - 1.05, z, cast: false, overhead: true });
    add(new THREE.CircleGeometry(0.26, 16), glow, { y: R.h - 1.14, z, rx: Math.PI / 2, cast: false, overhead: true });
  }
}

/** Arjun: the university sports hall (Dewan Sukan Universiti): big, bright, court lines, stands. */
function dewan(group) {
  const R = { x: 7, back: -8, front: 6, h: 7 };
  const floor = sportsFloor('#3f78a8', ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.06)']);
  room(group, { ...R, floorMap: floor, wallMap: () => paintedWall('#e6e8ea', '#5b6c80', 2.0, { h: 7 }), ceiling: 0xd9dcdf, floorRough: 0.55 });
  const { add, flat } = kit(group);
  add.group = group;
  const B = R.back + 0.012;
  // Badminton lines on the floor round the table.
  const line = std({ color: 0xf3f3f3, roughness: 0.5 });
  for (const [w, d, x, z] of [[6.1, 0.05, 0, -6.7], [6.1, 0.05, 0, 6.7], [0.05, 13.4, -3.05, 0], [0.05, 13.4, 3.05, 0], [6.1, 0.05, 0, -1.98], [6.1, 0.05, 0, 1.98], [0.05, 13.4, -2.59, 0], [0.05, 13.4, 2.59, 0]]) {
    add(new THREE.BoxGeometry(w, 0.003, d), line, { x, y: 0.003, z, cast: false });
  }
  // A basketball board and hoop on the back wall, high windows, banners.
  add(new THREE.BoxGeometry(1.8, 1.05, 0.04), std({ color: 0xffffff, roughness: 0.4 }), { y: 3.6, z: B + 0.8, cast: false });
  add(new THREE.BoxGeometry(0.6, 0.45, 0.045), std({ color: 0xffffff, emissive: 0x000000 }), { y: 3.45, z: B + 0.82, cast: false });
  add(new THREE.TorusGeometry(0.23, 0.015, 6, 20), std({ color: 0xff6d00, roughness: 0.4 }), { y: 3.05, z: B + 1.1, rx: Math.PI / 2, cast: false });
  add(new THREE.BoxGeometry(0.1, 0.1, 0.8), std({ color: 0x555b62 }), { y: 3.6, z: B + 0.4, cast: false });
  for (const x of [-4.8, -2.4, 2.4, 4.8]) windowOn(group, daylight(), { x, y: 5.6, z: B, w: 1.8, h: 1.0, frame: 0xd8dde3, glow: 1.0 });
  for (const z of [-5.5, -2.5, 0.5]) for (const sx of [-1, 1]) windowOn(group, daylight(), { x: sx * (R.x - 0.012), y: 5.6, z, w: 1.8, h: 1.0, ry: -sx * Math.PI / 2, frame: 0xd8dde3, glow: 1.0 });
  flat(banner('DEWAN SUKAN UNIVERSITI', '#1f3a5f', '#ffd54f', '#ffffff', 1536), 4.4, 0.5, { y: 4.7, z: B });
  // Stands along the left: three steps of benches, blue seats.
  const step = std({ color: 0xa9b0b8, roughness: 0.8 });
  const seat = std({ color: 0x2f6db5, roughness: 0.5 });
  for (let i = 0; i < 4; i++) {
    const x = -R.x + 0.35 + (3 - i) * 0.7;
    add(new THREE.BoxGeometry(0.7, 0.4 + (3 - i) * 0.45, 9), step, { x, y: (0.4 + (3 - i) * 0.45) / 2, z: -2, receive: true });
    add(new THREE.BoxGeometry(0.4, 0.08, 9), seat, { x: x + 0.1, y: 0.44 + (3 - i) * 0.45, z: -2 });
  }
  // Ceiling lights in rows.
  const lamp = std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9 });
  for (const z of [-5, -1, 3]) for (const x of [-3, 0, 3]) add(new THREE.BoxGeometry(0.8, 0.05, 0.8), lamp, { x, y: R.h - 0.03, z, cast: false, overhead: true });
  stool(add, R.x - 0.7, -4, 0x2f6db5);
  add(new THREE.BoxGeometry(1.6, 0.75, 0.6), std({ color: 0x5b6c80 }), { x: R.x - 1.2, y: 0.375, z: -1.5, receive: true });
}

/** Sang Raja: the championship arena (Arena Kejohanan): dark stands, spotlights on the table. */
function arena(group) {
  const { add, flat } = kit(group);
  add.group = group;
  // The court: red-brown sports flooring, the arena floor dark beyond.
  const court = sportsFloor('#7a2f24', ['rgba(255,220,200,0.04)', 'rgba(0,0,0,0.07)']);
  court.repeat.set(9, 14);
  add(new THREE.PlaneGeometry(9, 14), std({ map: court, roughness: 0.85 }), { rx: -Math.PI / 2, cast: false, receive: true });
  add(new THREE.PlaneGeometry(60, 60), std({ color: 0x1a1c24, roughness: 0.9 }), { rx: -Math.PI / 2, y: -0.002, cast: false });
  // A pool of light round the table.
  add(new THREE.PlaneGeometry(7, 9), new THREE.MeshBasicMaterial({ map: lightPool(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), { rx: -Math.PI / 2, y: 0.004, cast: false, extra: true });
  // Surrounds round the court, the names towards their outer ends on the two behind the table.
  const panelMat = [surround('RAJA PING PONG'), surround('ARKED WARGA')].map((map) => std({ map, roughness: 0.6 }));
  const farMat = [surround('ARKED WARGA', 0.36), surround('RAJA PING PONG', 0.64)].map((map) => std({ map, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.25 }));
  const back = std({ color: 0x0d1430 });
  const panel = (x, z, ry, mat) => add(new THREE.BoxGeometry(2.2, 0.72, 0.04), [back, back, back, back, mat, back], { x, y: 0.36, z, ry });
  for (let i = 0; i < 4; i++) panel(-3.3 + i * 2.2, -7, 0, i === 1 ? farMat[0] : i === 2 ? farMat[1] : panelMat[i % 2]);
  for (let i = 0; i < 4; i++) { panel(-4.5, -5.9 + i * 2.2, Math.PI / 2, panelMat[(i + 1) % 2]); panel(4.5, -5.9 + i * 2.2, -Math.PI / 2, panelMat[i % 2]); }
  // The stands: the crowd on the far wall and both sides, rising into the dark.
  const crowd = new THREE.MeshBasicMaterial({ map: crowdWall() });
  add(new THREE.PlaneGeometry(18, 9), crowd, { y: 4.5, z: -10, cast: false });
  for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(22, 9), new THREE.MeshBasicMaterial({ map: crowdWall() }), { x: sx * 8.5, y: 4.5, z: -1, ry: -sx * Math.PI / 2, cast: false });
  // The big screen over the far end, and a trophy on a lit plinth beside the court.
  add(new THREE.BoxGeometry(4.2, 2.2, 0.15), std({ color: 0x111111 }), { y: 6.6, z: -9.6, cast: false });
  flat(bigScreen(), 4, 2, { y: 6.6, z: -9.5 }, { emissive: 0xffffff, emissiveMap: bigScreen(), emissiveIntensity: 0.9 });
  add(new THREE.BoxGeometry(0.6, 0.9, 0.6), std({ color: 0x23305c, roughness: 0.5 }), { x: 3.6, y: 0.45, z: -5.4 });
  trophy(add, 3.6, 0.9, -5.4, 2.4);
  // Spotlight beams from the roof down onto the table (soft see-through cones).
  const beam = new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const UP = new THREE.Vector3(0, 1, 0);
  for (const [x, z] of [[-2.4, -1.6], [2.4, -1.6], [-2.4, 1.6], [2.4, 1.6]]) {
    const from = new THREE.Vector3(x, 7, z), to = new THREE.Vector3(x * 0.15, 0.8, z * 0.15);
    const len = from.distanceTo(to);
    // Narrow at the lamp (the cylinder's top), wide where it meets the table.
    const cone = add(new THREE.CylinderGeometry(0.12, 1.2, len, 20, 1, true), beam, { cast: false, extra: true });
    cone.position.copy(from).add(to).multiplyScalar(0.5);
    cone.quaternion.setFromUnitVectors(UP, from.clone().sub(to).normalize());
    add(new THREE.CylinderGeometry(0.22, 0.28, 0.3, 12), std({ color: 0x222222, emissive: 0xfff2d0, emissiveIntensity: 0.4 }), { x, y: 7.1, z, cast: false });
  }
  // Camera flashes in the crowd.
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const flashes = [];
  for (let i = 0; i < 6; i++) {
    const f = add(new THREE.CircleGeometry(0.12, 10), flashMat.clone(), { cast: false, extra: true });
    flashes.push({ m: f, t: Math.random() * 3 });
  }
  const place = (f) => {
    const side = Math.floor(Math.random() * 3);
    if (side === 0) f.m.position.set((Math.random() - 0.5) * 16, 1.5 + Math.random() * 6, -9.95);
    else f.m.position.set((side === 1 ? -1 : 1) * 8.45, 1.5 + Math.random() * 6, -9 + Math.random() * 14);
    f.m.rotation.set(0, side === 0 ? 0 : side === 1 ? Math.PI / 2 : -Math.PI / 2, 0);
  };
  flashes.forEach(place);
  group.userData.tick = (dt) => {
    for (const f of flashes) {
      f.t -= dt;
      if (f.t < 0) { place(f); f.t = 0.8 + Math.random() * 3; }
      f.m.material.opacity = f.t > 0.12 ? 0 : (f.t / 0.12) * 0.9;
    }
  };
}

const BUILD = { bilik, sekolah, taman, balai, kelab, dewan, arena };

/**
 * Each place's light: the sky (background and fog), the hemisphere's sky and ground colours, the
 * key light (the sun, a window, the spotlights) and the fill, the reflections' tones (env), and
 * how high the camera looks down (camera: the up part of the camera's direction; 0.47 is a
 * player's eye, 0.68 about 34° from above).
 */
export const VENUE_LIGHT = {
  bilik: { bg: 0xe9e0d0, fog: [14, 30], hemi: [0xfff4e2, 0x6a5848, 0.95], key: [0xfff0da, 2.4, [-3.5, 7, -2.5]], fill: [0xd5e4ff, 0.45, [5, 5, 4]], env: ['#fffaf0', '#d4c4ae', '#5a4c40'], camera: 0.68 },
  sekolah: { bg: 0xe4eee6, fog: [16, 34], hemi: [0xf4f8ff, 0x7a7468, 1.05], key: [0xffffff, 2.0, [3.5, 7, -1]], fill: [0xfff2dc, 0.45, [-5, 5, 4]], env: ['#ffffff', '#dfe8e0', '#6a6458'], camera: 0.68 },
  taman: { bg: 0xcfe6f5, fog: [22, 60], hemi: [0xbfe3ff, 0x6b8f4a, 1.15], key: [0xfff2d6, 2.9, [-4, 9, 3]], fill: [0xd5e4ff, 0.3, [5, 4, -4]], env: ['#bfe3ff', '#dfeef5', '#6b8f4a'], camera: 0.62 },
  balai: { bg: 0x3a2a1c, fog: [10, 24], hemi: [0xffd9a8, 0x5a4030, 0.95], key: [0xffc88a, 2.3, [3, 5, -4]], fill: [0xffe0b0, 0.3, [-4, 4, 3]], env: ['#ffd9a8', '#a67a50', '#3a2a1c'], camera: 0.66 },
  kelab: { bg: 0x1f3a2c, fog: [14, 30], hemi: [0xffffff, 0x3a4a3a, 0.85], key: [0xffffff, 2.3, [0.5, 7, 1]], fill: [0xdfe8ff, 0.4, [-3, 4, 5]], env: ['#ffffff', '#7a9a88', '#1f3a2c'], camera: 0.62 },
  dewan: { bg: 0xd8dde3, fog: [22, 48], hemi: [0xf2f6ff, 0x807a70, 1.0], key: [0xffffff, 2.2, [4, 9, 1]], fill: [0xfff2dc, 0.4, [-5, 6, 4]], env: ['#ffffff', '#cfd6de', '#5b6c80'], camera: 0.62 },
  arena: { bg: 0x0b0f1e, fog: [9, 26], hemi: [0xc8d4ff, 0x2a2030, 0.45], key: [0xfff3df, 2.9, [0.8, 7, 1.2]], fill: [0xbcd2ff, 0.6, [-3, 4, -6]], env: ['#ffffff', '#8a94b8', '#2a2030'], camera: 0.47 },
};

/** Builds a place (see BUILD) as a new group. */
export function buildVenue(id, extras = {}) {
  const group = new THREE.Group();
  group.name = `venue-${id}`;
  (BUILD[id] ?? BUILD.bilik)(group, extras);
  return group;
}
