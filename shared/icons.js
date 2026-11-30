// Small drawn pictures for the games, instead of emoji, so they look the same on every phone
// and can change colour. One set of path data (24 × 24 units) draws each on the page as SVG
// (icon, iconSvg) and on a canvas as Path2D (drawIcon). No imports: copy it with the kit.
//
//   heart, clock, person (a hand up), trophy, angry, dizzy, house, flag, key, dice,
//   laju (a bolt), teh (a cup of teh tarik), phone; and everyday objects, in colour:
//   kunci, jam, payung, gunting, buku, loceng, kamera, cawan, pensel, kasut, topi, botol;
//   crown, lock, bat (a table-tennis bat)
//
// On the page: <svg class="ico ico-<name>">, sized by base.css (`.ico`: 1.15em). A part's
// fill or stroke 'color' is the icon's own colour, given as the svg's presentation
// attribute, so any CSS rule beats it (a lost heart turns grey: `.ico-heart.lost`).
// On a canvas: drawIcon(ctx, name, cx, cy, size, color?), `color` replacing the icon's own.
// A part with evenodd: true keeps its holes (a key's ring, a scissor handle).

const HEART = 'M12 20.6C6.1 16.4 2.4 13 2.4 8.9 2.4 6 4.6 3.7 7.5 3.7c1.9 0 3.5 1 4.5 2.6 1-1.6 2.6-2.6 4.5-2.6 2.9 0 5.1 2.3 5.1 5.2 0 4.1-3.7 7.5-9.6 11.7z';
const SHINE = 'M5.75 9.59a2.1 1.3 -38 1 1 3.31 -2.59a2.1 1.3 -38 1 1 -3.31 2.59z';

export const ICONS = {
  heart: {
    color: '#ef3e5c',
    parts: [
      { d: HEART, fill: 'color', stroke: 'rgba(0,0,0,0.16)', width: 1.2 },
      { d: SHINE, fill: '#fff', shine: true },
    ],
  },
  laju: {
    color: '#ffcf33',
    parts: [{ d: 'M13.8 2 4.6 13.4h6.2L9.4 22l10-12.6h-6.3L13.8 2z', fill: 'color', stroke: '#8a5a00', width: 1.4 }],
  },
  teh: {
    color: '#c98247',
    parts: [
      { d: 'M16.6 11.2h1.1a2.5 2.5 0 0 1 0 5h-1.9', stroke: '#8a5a33', width: 2 },
      { d: 'M4.4 9.4h12.4v4.4a6.2 6.2 0 0 1-12.4 0z', fill: 'color', stroke: '#8a5a33', width: 1.4 },
      { d: 'M4.4 9.4h12.4v2.4H4.4z', fill: '#f4e3c8' },
      { d: 'M8.4 2.8c-1 1.1 1 2.1 0 3.4M12.6 2.8c-1 1.1 1 2.1 0 3.4', stroke: '#b8a99a', width: 1.6 },
    ],
  },
  // Someone delivered, a hand up (like 🙋): shirt in the theme colour, face and hand in skin.
  person: {
    parts: [
      { d: 'M14.4 14.6 17.9 7.2', stroke: 'color', width: 3.2 },
      { d: 'M3.6 21.4v-1.2c0-3.7 2.9-6.6 6.4-6.6s6.4 2.9 6.4 6.6v1.2z', fill: 'color', stroke: 'rgba(0,0,0,0.18)', width: 1 },
      { d: 'M10 3.4a3.6 3.6 0 1 1 0 7.2A3.6 3.6 0 1 1 10 3.4z', fill: '#f1c08f', stroke: '#b9835a', width: 1.1 },
      { d: 'M10 3.4a3.6 3.6 0 0 0-3.6 3.4c1.6.2 4.6-.3 6.5-1.6A3.6 3.6 0 0 0 10 3.4z', fill: '#3b2a22' },
      { d: 'M18.4 3.2a2 2 0 1 1 0 4A2 2 0 1 1 18.4 3.2z', fill: '#f1c08f', stroke: '#b9835a', width: 1.1 },
    ],
  },
  clock: {
    parts: [
      { d: 'M12 6a7.5 7.5 0 1 1 0 15 7.5 7.5 0 1 1 0-15z', stroke: 'color', width: 2.2 },
      { d: 'M12 9.5v4.2l2.6 1.6M10 3h4M12 3v3', stroke: 'color', width: 2.2 },
    ],
  },
  // The result screen's badges.
  trophy: {
    color: '#f5b82e',
    parts: [
      { d: 'M7 5.2H4.6v1.4a3 3 0 0 0 3 3M17 5.2h2.4v1.4a3 3 0 0 1-3 3', stroke: '#a86b00', width: 1.6 },
      { d: 'M10.6 13.4h2.8v3.8h-2.8z', fill: '#d99a1b', stroke: '#a86b00', width: 1 },
      { d: 'M7 3.4h10v5.4a5 5 0 0 1-10 0z', fill: 'color', stroke: '#a86b00', width: 1.2 },
      { d: 'M9.4 5.4v3.2', stroke: '#fff', width: 1.4, shine: true },
      { d: 'M7.8 17.2h8.4a1.2 1.2 0 0 1 1.2 1.2v2.4H6.6v-2.4a1.2 1.2 0 0 1 1.2-1.2z', fill: '#8a5a33', stroke: '#5e3b1e', width: 1 },
    ],
  },
  angry: {
    color: '#ef5350',
    parts: [
      { d: 'M12 2.8a9.2 9.2 0 1 1 0 18.4A9.2 9.2 0 1 1 12 2.8z', fill: 'color', stroke: '#b71c1c', width: 1.2 },
      { d: 'M6.9 8.4l3.3 1.7M17.1 8.4l-3.3 1.7M8.6 17.2c1.9-1.5 4.9-1.5 6.8 0', stroke: '#5d0f0f', width: 1.8 },
      { d: 'M8.7 11.7a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 1 1 0-2.4zM15.3 11.7a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 1 1 0-2.4z', fill: '#5d0f0f' },
    ],
  },
  // Jalan Pulang's result badges and road.
  dizzy: {
    color: '#ffd54a',
    parts: [
      { d: 'M12 2.8a9.2 9.2 0 1 1 0 18.4A9.2 9.2 0 1 1 12 2.8z', fill: 'color', stroke: '#a86b00', width: 1.2 },
      { d: 'M7.3 8.5l3 3M10.3 8.5l-3 3M13.7 8.5l3 3M16.7 8.5l-3 3', stroke: '#5d3a00', width: 1.7 },
      { d: 'M9.6 16.4a2.4 1.9 0 1 0 4.8 0a2.4 1.9 0 1 0-4.8 0z', fill: '#5d3a00' },
    ],
  },
  house: {
    color: '#e2553f',
    parts: [
      { d: 'M5 10.4h14V21H5z', fill: '#f6e6c8', stroke: '#8a5a33', width: 1.2 },
      { d: 'M10.2 14.4h3.6V21h-3.6z', fill: '#8a5a33' },
      { d: 'M14.9 12.6h2.6v2.4h-2.6z', fill: '#9fd6f5', stroke: '#8a5a33', width: 0.8 },
      { d: 'M2.4 11.6 12 3.4l9.6 8.2z', fill: 'color', stroke: '#8f2a1c', width: 1.2 },
    ],
  },
  flag: {
    color: '#e63946',
    parts: [
      { d: 'M6.8 4.2h11.4l-2.6 3.6 2.6 3.6H6.8z', fill: 'color', stroke: 'rgba(0,0,0,0.25)', width: 1 },
      { d: 'M6 3v18', stroke: '#5b6570', width: 2.2 },
    ],
  },
  key: {
    color: '#e0a800',
    parts: [
      { d: 'M8 8a4 4 0 1 1 0 8A4 4 0 1 1 8 8zM12 12h9M18 12v3M21 12v2.6', stroke: 'color', width: 2.6 },
    ],
  },
  // A die in smooth 3D: rounded edges, three softly shaded faces (1, 2 and 3 pips), round
  // shiny pips, and a soft shadow.
  dice: {
    color: '#e63946',
    parts: [
      { d: 'M5.2 22.3a6.8 1.3 0 1 0 13.6 0a6.8 1.3 0 1 0-13.6 0z', fill: 'rgba(40,20,60,0.14)' },
      { d: 'M10.49 3.39Q12 2.6 13.51 3.39L19.29 6.41Q20.8 7.2 19.29 7.99L12.01 11.8Q12 11.8 11.99 11.8L4.71 7.99Q3.2 7.2 4.71 6.41z', fill: { linear: [7, 3.5, 16, 11], stops: [[0, '#ffffff'], [1, '#eee8f6']] } },
      { d: 'M3.2 8.9Q3.2 7.2 4.71 7.99L11.99 11.8Q12 11.8 12 11.81L12 19.6Q12 21.3 10.5 20.5L4.7 17.4Q3.2 16.6 3.2 14.9z', fill: { linear: [3, 8, 11, 20], stops: [[0, '#f3eefa'], [1, '#d8cdea']] } },
      { d: 'M12 11.81Q12 11.8 12.01 11.8L19.29 7.99Q20.8 7.2 20.8 8.9L20.8 14.9Q20.8 16.6 19.3 17.4L13.5 20.5Q12 21.3 12 19.6z', fill: { linear: [12, 11, 21, 19], stops: [[0, '#d3c7e6'], [1, '#ad9bcb']] } },
      { d: 'M4.4 9.4v5', stroke: '#fff', width: 1.1, shine: true },
      { d: 'M9.8 7.2A2.2 1.15 0 1 0 14.2 7.2A2.2 1.15 0 1 0 9.8 7.2z', fill: { radial: [11.23, 6.74, 2.75], stops: [[0, '#ff8f99'], [0.45, '#e63946'], [1, '#a8182b']] } },
      { d: 'M4.47 10.39A1.35 1.5 28 1 0 6.86 11.66A1.35 1.5 28 1 0 4.47 10.39z', fill: { radial: [5.19, 10.43, 1.88], stops: [[0, '#ff8f99'], [0.45, '#e63946'], [1, '#a8182b']] } },
      { d: 'M8.34 16.74A1.35 1.5 28 1 0 10.73 18.01A1.35 1.5 28 1 0 8.34 16.74z', fill: { radial: [9.06, 16.77, 1.88], stops: [[0, '#ff8f99'], [0.45, '#e63946'], [1, '#a8182b']] } },
      { d: 'M12.88 13.25A1 1.2 -28 1 0 14.64 12.31A1 1.2 -28 1 0 12.88 13.25z', fill: { radial: [13.41, 12.3, 1.5], stops: [[0, '#f0707c'], [0.45, '#c4253a'], [1, '#8a1222']] } },
      { d: 'M15.52 14.72A1 1.2 -28 1 0 17.28 13.78A1 1.2 -28 1 0 15.52 14.72z', fill: { radial: [16.05, 13.77, 1.5], stops: [[0, '#f0707c'], [0.45, '#c4253a'], [1, '#8a1222']] } },
      { d: 'M18.16 16.19A1 1.2 -28 1 0 19.92 15.25A1 1.2 -28 1 0 18.16 16.19z', fill: { radial: [18.69, 15.24, 1.5], stops: [[0, '#f0707c'], [0.45, '#c4253a'], [1, '#8a1222']] } },
      { d: 'M4.73 8 12 11.8 19.27 8M12 11.8v7.8', stroke: 'rgba(90,62,128,0.35)', width: 0.7 },
      { d: 'M10.49 3.39Q12 2.6 13.51 3.39L19.29 6.41Q20.8 7.2 20.8 8.9L20.8 14.9Q20.8 16.6 19.3 17.4L13.5 20.5Q12 21.3 10.5 20.5L4.7 17.4Q3.2 16.6 3.2 14.9L3.2 8.9Q3.2 7.2 4.71 6.41z', stroke: '#5b3f73', width: 1.1 },
    ],
  },
  // Everyday objects, as small coloured illustrations (Uji Minda's memory questions).
  kunci: {
    parts: [
      { d: 'M11 10.9h10.6v2.6H11zM16.8 13.5h1.9v3h-1.9zM19.7 13.5h1.9v2.2h-1.9z', fill: '#f2b632', stroke: '#a8740c', width: 1 },
      { d: 'M7 7.199999999999999a5 5 0 1 1 0 10a5 5 0 1 1 0-10zM7 10.2a2 2 0 1 0 0 4a2 2 0 1 0 0-4z', fill: '#f2b632', stroke: '#a8740c', width: 1, evenodd: true },
      { d: 'M4.4 10.4c.4-1 1.2-1.7 2.2-2', stroke: '#fff3c4', width: 1.2 },
    ],
  },
  jam: {
    parts: [
      { d: 'M12 1.8a10.2 10.2 0 1 1 0 20.4 10.2 10.2 0 1 1 0-20.4z', fill: '#e4473b', stroke: '#9c2a22', width: 1 },
      { d: 'M12 4.4a7.6 7.6 0 1 1 0 15.2 7.6 7.6 0 1 1 0-15.2z', fill: '#ffffff', stroke: '#9c2a22', width: 0.8 },
      { d: 'M12 5.6v1.4M12 17v1.4M5.6 12h1.4M17 12h1.4', stroke: '#5b6470', width: 1.2 },
      { d: 'M12 12V7.8M12 12l3.4 2', stroke: '#24303c', width: 1.7 },
      { d: 'M12 10.9a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 1 1 0-2.2z', fill: '#24303c' },
    ],
  },
  payung: {
    parts: [
      { d: 'M12 12.6v6.6a2.1 2.1 0 0 1-4.2 0', stroke: '#6b4a32', width: 1.8 },
      { d: 'M2.4 12.8C2.9 7.2 6.9 3.4 12 3.4s9.1 3.8 9.6 9.4c-1.6-1.2-3.2-1.2-4.8 0-1.6-1.2-3.2-1.2-4.8 0-1.6-1.2-3.2-1.2-4.8 0-1.6-1.2-3.2-1.2-4.8 0z', fill: '#3f73e0', stroke: '#22479e', width: 1 },
      { d: 'M12 3.4c-2.6 2.1-3.6 5.3-3.6 8.4 1.2-.9 2.4-.9 3.6 0 1.2-.9 2.4-.9 3.6 0 0-3.1-1-6.3-3.6-8.4z', fill: '#8db1f2' },
      { d: 'M12 3.4V2', stroke: '#22479e', width: 1.4 },
    ],
  },
  gunting: {
    parts: [
      { d: 'M9.6 10.6 21 4.2l.7 1.2-10.9 7.3z', fill: '#d5dbe2', stroke: '#6b7785', width: 1 },
      { d: 'M9.6 13.4 21 19.8l.7-1.2-10.9-7.3z', fill: '#c2c9d2', stroke: '#6b7785', width: 1 },
      { d: 'M6 3.7a3.3 3.3 0 1 1 0 6.6a3.3 3.3 0 1 1 0-6.6zM6 5.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z', fill: '#e0453a', stroke: '#93241b', width: 1, evenodd: true },
      { d: 'M6 13.7a3.3 3.3 0 1 1 0 6.6a3.3 3.3 0 1 1 0-6.6zM6 15.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z', fill: '#e0453a', stroke: '#93241b', width: 1, evenodd: true },
      { d: 'M12 11a1 1 0 1 1 0 2 1 1 0 1 1 0-2z', fill: '#6b7785' },
    ],
  },
  buku: {
    parts: [
      { d: 'M5 17.2h14v3.3H6.6A1.6 1.6 0 0 1 5 18.9z', fill: '#fdf6e3', stroke: '#8a7a5c', width: 1 },
      { d: 'M5 3.5h12.6A1.4 1.4 0 0 1 19 4.9v12.3H5z', fill: '#2e9e8f', stroke: '#1d6b61', width: 1 },
      { d: 'M5 3.5h2.4v13.7H5z', fill: '#237d71' },
      { d: 'M10 7h6v2.6h-6z', fill: '#fdf6e3' },
      { d: 'M7 18.8h11', stroke: '#d8ccb0', width: 0.8 },
    ],
  },
  loceng: {
    parts: [
      { d: 'M12 2.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 1 1 0-2.8z', fill: '#d99a1b', stroke: '#9c6a0c', width: 1 },
      { d: 'M10 19.4a2 2 0 0 0 4 0z', fill: '#7a4b1c', stroke: '#4d2f12', width: 1 },
      { d: 'M5.8 16.6V11a6.2 6.2 0 0 1 12.4 0v5.6l1.7 2.4H4.1z', fill: '#f6c343', stroke: '#a8740c', width: 1 },
      { d: 'M8.4 9.6c.4-1.6 1.4-2.6 2.8-3', stroke: '#fff3c4', width: 1.2 },
    ],
  },
  kamera: {
    parts: [
      { d: 'M8.6 4.6h6.8l1.3 2.2H7.3z', fill: '#2c323c', stroke: '#1a1e24', width: 1 },
      { d: 'M4 6.8h16a1.6 1.6 0 0 1 1.6 1.6v9.4a1.6 1.6 0 0 1-1.6 1.6H4a1.6 1.6 0 0 1-1.6-1.6V8.4A1.6 1.6 0 0 1 4 6.8z', fill: '#3d4450', stroke: '#1a1e24', width: 1 },
      { d: 'M12 8.4a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 1 1 0-9.4z', fill: '#a9b2bd', stroke: '#1a1e24', width: 1 },
      { d: 'M12 10.2a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 1 1 0-5.8z', fill: '#1e3a5f' },
      { d: 'M11 11.2a.9.9 0 1 1 0 1.8.9.9 0 1 1 0-1.8z', fill: '#9fd3ff' },
      { d: 'M17.4 8.6h2v1.3h-2z', fill: '#ffd54a' },
      { d: 'M4.4 5.3h2.2v1.5H4.4z', fill: '#e0453a' },
    ],
  },
  cawan: {
    parts: [
      { d: 'M16.4 10.4h1.4a2.6 2.6 0 0 1 0 5.2h-1.6', stroke: '#c96f1c', width: 1.9 },
      { d: 'M4.6 8.4h12v6.2a5.2 5.2 0 0 1-5.2 5.2h-1.6a5.2 5.2 0 0 1-5.2-5.2z', fill: '#f2a03d', stroke: '#b4651a', width: 1 },
      { d: 'M5.2 8.4h10.8a5.4 1.4 0 0 1-10.8 0z', fill: '#6b3e1e' },
      { d: 'M8.4 2.8c-.9 1.1.9 2 0 3.2M12.4 2.8c-.9 1.1.9 2 0 3.2', stroke: '#aab2bd', width: 1.4 },
      { d: 'M3 20.2h15.6', fill: 'none', stroke: '#b4651a', width: 1.4 },
    ],
  },
  pensel: {
    parts: [
      { d: 'M6.2 15.3 15.6 5.9l2.5 2.5-9.4 9.4z', fill: '#f6c343', stroke: '#a8740c', width: 1 },
      { d: 'M6.2 15.3 8.7 17.8 3.6 20.4z', fill: '#f2d2a0', stroke: '#a07a4a', width: 1 },
      { d: 'M3.6 20.4l1.1-2.6 1.5 1.5z', fill: '#2c323c' },
      { d: 'M15.6 5.9l1.4-1.4 2.5 2.5-1.4 1.4z', fill: '#aab2bd', stroke: '#6b7785', width: 1 },
      { d: 'M17 4.5l1.1-1.1a1.3 1.3 0 0 1 1.8 0l.8.8a1.3 1.3 0 0 1 0 1.8L19.5 7z', fill: '#f48fb1', stroke: '#c2607f', width: 1 },
    ],
  },
  kasut: {
    parts: [
      { d: 'M3 16.4V9.9c0-.7.6-1.2 1.3-1l3 .9 1.5 2.1 2.8-.4 2.8 2.1 5.4 1.3c1.3.3 2.2 1.4 2.2 2.7v.8z', fill: '#3f73e0', stroke: '#22479e', width: 1 },
      { d: 'M2.6 17.2h19v1.6a1 1 0 0 1-1 1H3.6a1 1 0 0 1-1-1z', fill: '#ffffff', stroke: '#8a95a3', width: 1 },
      { d: 'M9.6 12.6l1.3-1M11.9 14.1l1.3-1', stroke: '#ffffff', width: 1.3 },
      { d: 'M14.6 15.6c2 .5 3.6.4 5.2-.4', stroke: '#ffd54a', width: 1.3 },
    ],
  },
  topi: {
    parts: [
      { d: 'M2.4 15.6c0-1.5 4.3-2.6 9.6-2.6s9.6 1.1 9.6 2.6-4.3 2.7-9.6 2.7-9.6-1.2-9.6-2.7z', fill: '#a5713b', stroke: '#5e3d1d', width: 1 },
      { d: 'M7 15.4v-5C7 7.3 9.2 5.4 12 5.4s5 1.9 5 5v5c-1.4.5-3.1.7-5 .7s-3.6-.2-5-.7z', fill: '#8b5a2b', stroke: '#5e3d1d', width: 1 },
      { d: 'M7 12.6c1.4.5 3.1.7 5 .7s3.6-.2 5-.7v2.2c-1.4.5-3.1.7-5 .7s-3.6-.2-5-.7z', fill: '#2e2219' },
    ],
  },
  botol: {
    parts: [
      { d: 'M9.6 2.4h4.8v2.8H9.6z', fill: '#3f73e0', stroke: '#22479e', width: 1 },
      { d: 'M10 5.2h4v1.6c2 1 3 2.6 3 4.6v8.2a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8.2c0-2 1-3.6 3-4.6z', fill: '#d9eefa', stroke: '#4a90b8', width: 1 },
      { d: 'M7 12.4h10v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z', fill: '#8fcdef' },
      { d: 'M7 14.2h10v3H7z', fill: '#ffffff' },
      { d: 'M9.4 8.6v2', stroke: '#ffffff', width: 1.2 },
    ],
  },
  crown: {
    color: '#ffc531',
    parts: [
      { d: 'M3 8.4l4.6 3.7L12 4.4l4.4 7.7L21 8.4l-1.9 9.4H4.9z', fill: 'color', stroke: '#a86d00', width: 1.4 },
      { d: 'M4.9 17.8h14.2v2.6H4.9z', fill: 'color', stroke: '#a86d00', width: 1.4 },
      { d: 'M10.6 14.2a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0z', fill: '#e53935' },
      { d: 'M2 8.4a1 1 0 1 0 2 0a1 1 0 1 0-2 0zM11 4.4a1 1 0 1 0 2 0a1 1 0 1 0-2 0zM20 8.4a1 1 0 1 0 2 0a1 1 0 1 0-2 0z', fill: 'color', stroke: '#a86d00', width: 0.8 },
    ],
  },
  lock: {
    color: '#8a8f99',
    parts: [
      { d: 'M7.6 10.6V8.2a4.4 4.4 0 0 1 8.8 0v2.4', stroke: 'color', width: 2.2 },
      { d: 'M6.6 10.6h10.8a1.6 1.6 0 0 1 1.6 1.6v7.2a1.6 1.6 0 0 1-1.6 1.6H6.6A1.6 1.6 0 0 1 5 19.4v-7.2a1.6 1.6 0 0 1 1.6-1.6z', fill: 'color' },
      { d: 'M12 13.4a1.4 1.4 0 0 0-.8 2.6v1.8h1.6V16a1.4 1.4 0 0 0-.8-2.6z', fill: '#fff' },
    ],
  },
  bat: {
    color: '#e53935',
    parts: [
      { d: 'M13.2 15.4l2.2-2.2 6 6a1.55 1.55 0 0 1-2.2 2.2z', fill: '#c98247', stroke: '#8a5a33', width: 1 },
      { d: 'M2.6 9.4a6.8 6.8 0 1 0 13.6 0a6.8 6.8 0 1 0-13.6 0z', fill: 'color', stroke: 'rgba(0,0,0,0.25)', width: 1.2 },
      { d: 'M17.4 4.6a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0-4.2 0z', fill: '#fff', stroke: '#c9c9c9', width: 0.9 },
    ],
  },
  phone: {
    parts: [
      { d: 'M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2z', stroke: 'color', width: 2 },
      { d: 'M10.5 18.5h3', stroke: 'color', width: 2 },
    ],
  },
};

let gradients = 0; // ids for gradients, unique on the page

/** A gradient fill as SVG: { linear: [x1, y1, x2, y2] } or { radial: [cx, cy, r] }, with stops. */
function svgGradient(g, id) {
  const stops = g.stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('');
  if (g.linear) {
    const [x1, y1, x2, y2] = g.linear;
    return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops}</linearGradient>`;
  }
  const [cx, cy, r] = g.radial;
  return `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops}</radialGradient>`;
}

/** The SVG markup for an icon (classes ico and ico-<name>, plus any `extra`). */
export function iconSvg(name, extra = '') {
  const defs = [];
  const parts = ICONS[name].parts.map((p) => {
    let fill = p.fill === 'color' ? 'currentColor' : p.fill ?? 'none';
    if (typeof p.fill === 'object') {
      const id = `ico-g${++gradients}`;
      defs.push(svgGradient(p.fill, id));
      fill = `url(#${id})`;
    }
    const stroke = p.stroke === 'color' ? 'currentColor' : p.stroke ?? 'none';
    const shine = p.shine ? ' style="opacity: var(--shine, 0.6)"' : '';
    const rule = p.evenodd ? ' fill-rule="evenodd"' : '';
    return `<path d="${p.d}" fill="${fill}"${rule} stroke="${stroke}" stroke-width="${p.width ?? 0}" stroke-linecap="round" stroke-linejoin="round"${shine}/>`;
  }).join('');
  // Its own colour as a presentation attribute: the default, which any CSS rule still beats
  // (a lost heart turns grey).
  const color = ICONS[name].color ? ` color="${ICONS[name].color}"` : '';
  const head = defs.length ? `<defs>${defs.join('')}</defs>` : '';
  return `<svg class="ico ico-${name}${extra ? ` ${extra}` : ''}" viewBox="0 0 24 24"${color} aria-hidden="true">${head}${parts}</svg>`;
}

/** An icon as an element, for building cards and counts. */
export function icon(name, extra) {
  const t = document.createElement('template');
  t.innerHTML = iconSvg(name, extra);
  return t.content.firstChild;
}

/** A gradient fill (see svgGradient) for a canvas, in the icon's 24-unit space. */
function canvasGradient(ctx, g) {
  const grad = g.linear ? ctx.createLinearGradient(...g.linear) : ctx.createRadialGradient(g.radial[0], g.radial[1], 0, ...g.radial);
  for (const [at, c] of g.stops) grad.addColorStop(at, c);
  return grad;
}

const paths = new Map();
const path2d = (d) => {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  return paths.get(d);
};

/** Draws an icon on the canvas, `size` wide, centred on (cx, cy); `color` replaces its own. */
export function drawIcon(ctx, name, cx, cy, size, color) {
  const ic = { ...ICONS[name], color: color ?? ICONS[name].color };
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const p of ic.parts) {
    const path = path2d(p.d);
    ctx.globalAlpha = p.shine ? 0.6 : 1;
    if (p.fill) {
      ctx.fillStyle = p.fill === 'color' ? ic.color : typeof p.fill === 'object' ? canvasGradient(ctx, p.fill) : p.fill;
      ctx.fill(path, p.evenodd ? 'evenodd' : 'nonzero');
    }
    if (p.stroke) {
      ctx.strokeStyle = p.stroke === 'color' ? ic.color : p.stroke;
      ctx.lineWidth = p.width ?? 2;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}
