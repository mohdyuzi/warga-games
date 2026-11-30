// Raja Ping Pong: screens, the ladder of bots and the bats they give, a match (the rally engine
// in js/engine.js, drawn by js/scene.js), swipes and keys, the scoreboard and labels, pause,
// results and the board.
import { PLAYER, BOT, STROKES, SERVES, BATS, batById, matchPoints, pointFor, TIMING, BLADE_SIZE, HANDLE, bladePoints, handleProfile } from './rules.js';
import { BOTS, botById, botIndex } from './ai.js';
import { TABLE, TIME_SCALE, STEP, spinOf } from './physics.js';
import { createEngine } from './engine.js';
import { setMuted, unlockSound, play as playSound } from './sound.js';
import { initAppsWarga, appsWargaHaptic, closeMiniApp, notifyAppReady } from '../../shared/appswarga.js';
import { initFromArked, backToArked } from '../../shared/arked-link.js';
import { initProfile, loadProfile, withProfile } from '../../shared/profile.js';
import { gameKey, readShared, writeShared } from '../../shared/shared-store.js';
import { todayKL, hashString } from '../../shared/rng.js';
import * as lb from '../../shared/leaderboard.js';
import { createBoard } from '../../shared/board.js';
import { hardReload } from '../../shared/reload.js';
import { initTouchButtons } from '../../shared/touch-buttons.js';
import { icon } from '../../shared/icons.js';

const GAME_ID = 'raja-ping-pong';
const board = createBoard({ game: GAME_ID }); // Papan Markah (shared/board.js)
const SCREENS = ['home', 'game', 'result', 'board'];
const K = {
  stats: 'raja-ping-pong.stats', settings: 'raja-ping-pong.settings', progress: 'raja-ping-pong.progress', seenHelp: 'raja-ping-pong.seenHelp',
  daily: 'raja-ping-pong.daily', // today's Cabaran Harian: { date, status ('playing' · 'done'), result }
  live: 'raja-ping-pong.live', // a match under way: { daily, date, bot, startedAt }, so one cut off counts as lost
};
const SPIN_HEX = { top: '#ff9100', back: '#18d8ff', side: '#d05cff', flat: '#ffffff', high: '#ffd54f' };
const PARAMS = new URLSearchParams(location.search);
const DEBUG = PARAMS.has('debug'); // ?debug: window.__pp, no pause on blur, and nothing is recorded
const AUTO = PARAMS.get('debug') === 'auto'; // ?debug=auto: a bot plays for you
const $ = (sel) => document.querySelector(sel);
const number = (n) => Number(n).toLocaleString('ms-MY');
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** A bot's face: the first two letters of their name, without Cikgu / Pak Cik / Sang. */
const faceLetters = (bot) => bot.name.replace(/^(Cikgu|Pak Cik|Sang) /, '').slice(0, 2);

function storeGet(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function storeSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* unavailable */ } }
function h(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

// ---------- saved state ----------

function settings() {
  const s = { bot: 'amin', bestOf: 1, bat: 'sekolah', ring: true, guide: true, sound: true, ...storeGet(K.settings, {}) };
  if (!BOTS.some((b) => b.id === s.bot) || !isUnlocked(s.bot)) s.bot = 'amin';
  if (s.bestOf !== 3) s.bestOf = 1;
  if (!batUnlocked(batById(s.bat))) s.bat = 'sekolah';
  return s;
}
const stats = () => ({ played: 0, won: 0, best: 0, longest: 0, ...storeGet(K.stats, {}) });
/** beaten: bot ids beaten at least once; raja: crowned (beat Sang Raja). */
const progress = () => ({ beaten: [], ...storeGet(K.progress, {}) });
const isBeaten = (id) => progress().beaten.includes(id);

// ---------- Cabaran Harian ----------
// The same opponent for everyone that day (one of the middle five: not the beginner, not the
// champion), one set, one try. The ladder doesn't gate it, and a win there unlocks nothing: the
// ladder is Main Bebas.

const DAILY_BOTS = ['rosnah', 'danial', 'kassim', 'meiling', 'arjun'];
const dailyBot = (date) => botById(DAILY_BOTS[hashString(`raja-ping-pong:${date}`) % DAILY_BOTS.length]);
const dailyFirstServer = (date) => (hashString(`raja-ping-pong:serve:${date}`) % 2 ? PLAYER : BOT);
const todaysDaily = () => { const d = storeGet(K.daily, null); return d?.date === todayKL() ? d : null; };

/** Tells Arked Warga what was played (arked.game.raja-ping-pong): when, and today's Cabaran Harian. */
function recordProgress(daily) {
  const prev = readShared(gameKey(GAME_ID));
  const keep = prev?.daily?.date === todayKL() ? prev.daily : null;
  writeShared(gameKey(GAME_ID), { ...prev, lastPlayedAt: Date.now(), daily: daily === undefined ? keep : daily });
}

function renderDaily() {
  const date = todayKL();
  $('#daily-date').textContent = new Intl.DateTimeFormat('ms-MY', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  const d = todaysDaily();
  const bot = dailyBot(date);
  if (d?.status === 'done') {
    const r = d.result;
    $('#daily-status').textContent = r.win
      ? `Selesai: anda menewaskan ${r.bot.name}, ${number(r.points)} markah. Cabaran baharu esok!`
      : `Selesai: ${r.bot.name} menang hari ini. Cabaran baharu esok!`;
    $('#btn-daily').textContent = 'Keputusan';
  } else {
    $('#daily-status').textContent = `Lawan hari ini: ${bot.name} (${bot.style}). Satu set, satu cubaan sehari.`;
    $('#btn-daily').textContent = 'Main';
  }
}

function startDaily() {
  const d = todaysDaily();
  if (d?.status === 'done') {
    lastResult = { ...d.result, submit: { status: 'saved' } };
    return go('tamat', { replace: true });
  }
  startGame(true);
}

/**
 * A match cut off (the app closed, the page reloaded) counts as lost, as leaving does: the stats
 * take the loss, and the round is sent (for Cabaran Harian, with the daily mark: today's try is
 * used).
 */
function settleCutOff() {
  const live = storeGet(K.live, null);
  if (!live) return;
  storeSet(K.live, null);
  const bot = botById(live.bot);
  if (!bot) return;
  const t = stats();
  t.played++;
  storeSet(K.stats, t);
  const r = {
    win: false, forfeit: true, points: 0, daily: live.daily, date: live.date, bot, bestOf: 1,
    seconds: Math.min(86400, Math.max(1, Math.round(((live.seenAt ?? live.startedAt) - live.startedAt) / 1000))),
    log: [], score: [0, 0], games: [0, 0], stats: { longest: 0, winners: 0, perfect: 0, smashes: 0 }, unlocks: [], next: null,
    submit: { status: 'pending' }, test: false,
  };
  if (live.daily) {
    storeSet(K.daily, { date: live.date, status: 'done', result: r });
    if (live.date === todayKL()) recordProgress({ date: live.date, status: 'done', won: false, score: 0 });
  }
  submitResult(r);
  toast(live.daily ? 'Cabaran Harian yang terhenti tadi dikira kalah.' : 'Perlawanan yang terhenti tadi dikira kalah.');
}

function isUnlocked(id) {
  const i = botIndex(id);
  return i === 0 || isBeaten(BOTS[i - 1].id);
}
const batUnlocked = (bat) => !bat.unlock || isBeaten(bat.unlock);

/**
 * session: { bot, engine, startedAt, phase ('loading' · 'intro' · 'play' · 'over'), paused,
 * leaving, wall (real seconds since the scene started), hitAt / hitStroke (per side, for the
 * follow-through), shots (this rally's), longest, pointer }. null when no match is open.
 */
let session = null;
let lastResult = null;
let scene = null;
let held = 0; // ← → held on a keyboard: −1, 0, 1

// ---------- routing (as in the other games: no game entry is left under home) ----------

function show(name) {
  for (const s of SCREENS) $(`#screen-${s}`).hidden = s !== name;
  document.body.dataset.screen = name;
  if (name === 'game') scene?.start();
  else scene?.stop();
}

function go(name, { replace = false } = {}) {
  const hash = `#/${name}`;
  if (!name) {
    if (history.state?.up) return history.back();
    if (location.hash !== hash) history.replaceState({ ...(history.state ?? {}), up: false }, '', hash);
    return route();
  }
  if (location.hash === hash) return route();
  if (replace) history.replaceState({ ...(history.state ?? {}), up: true }, '', hash);
  else history.pushState({ up: true }, '', hash);
  route();
}

function route() {
  const name = location.hash.replace(/^#\/?/, '');
  if (name === 'main' || name === 'harian') {
    if (session) return show('game');
    return withProfile(name === 'harian' ? startDaily : () => startGame(false));
  }
  // The phone's Back during a match under way: stay and ask first.
  if (mustAsk()) {
    history.pushState({ up: true }, '', session.daily ? '#/harian' : '#/main');
    return askLeave();
  }
  leaveMatch();
  if (name === 'tamat' && lastResult) return renderResult();
  if (name === 'papan') return openBoard();
  renderHome();
}

// ---------- home ----------

/**
 * A bat, drawn (SVG) to its real proportions (rules.js: about 150 × 158 mm blade, 100 mm
 * handle): the blade's outline and colour, the rubber with its mark, the grip.
 */
let batSvgs = 0;
function batSvg(bat) {
  const n = ++batSvgs;
  const [, bh] = BLADE_SIZE[bat.shape] ?? BLADE_SIZE.round;
  const total = bh + HANDLE.length - HANDLE.into;
  const k = 46 / total; // pixels a metre
  const cx = 24, cy = 1 + (bh / 2) * k;
  const P = (x, y) => `${(cx + x * k).toFixed(2)} ${(cy - y * k).toFixed(2)}`;
  const outline = bladePoints(bat.shape, 48);
  const bladePath = `M${outline.map(([x, y]) => P(x, y)).join('L')}Z`;
  // The rubber: the blade's outline, 0.8 mm in (the wood's edge shows as a thin rim).
  const inner = outline.map(([x, y]) => [x * 0.985, y * 0.985 + 0.0005]);
  const rubberPath = `M${inner.map(([x, y]) => P(x, y)).join('L')}Z`;
  const top = -bh / 2 + HANDLE.into;
  const prof = handleProfile(bat.grip, 10);
  const side = (sgn) => prof.map(([r, u]) => P(sgn * r, top - u * HANDLE.length));
  const gripPath = `M${side(-1).join('L')}L${side(1).reverse().join('L')}Z`;
  const clip = `bat-clip-${n}`;
  const r = (bh / 2) * k; // the blade's half-height in pixels, for placing the marks
  const at = (fx, fy) => [cx + fx * r, cy + fy * r];
  const [sx, sy] = at(0, -0.05);
  const marks = {
    plain: '',
    gloss: `<ellipse cx="${cx - r * 0.35}" cy="${cy - r * 0.42}" rx="${r * 0.5}" ry="${r * 0.26}" fill="#fff" opacity="0.38" transform="rotate(-30 ${cx - r * 0.35} ${cy - r * 0.42})"/>`,
    shield: `<path d="M${sx} ${sy - r * 0.55}l${r * 0.45} ${r * 0.2}v${r * 0.3}c0 ${r * 0.3}-${r * 0.2} ${r * 0.5}-${r * 0.45} ${r * 0.6}-${r * 0.25}-${r * 0.1}-${r * 0.45}-${r * 0.3}-${r * 0.45}-${r * 0.6}v-${r * 0.3}z" fill="none" stroke="#fff" stroke-width="1.6" opacity="0.8"/>`,
    carbon: Array.from({ length: 10 }, (_, i) => `<path d="M${i * 5 - 4} 0l22 34M${i * 5 + 16} 0l-22 34" stroke="#5f6670" stroke-width="1" opacity="0.7"/>`).join('')
      + `<path d="M${sx + r * 0.12} ${sy - r * 0.6}l-${r * 0.42} ${r * 0.62}h${r * 0.32}l-${r * 0.2} ${r * 0.6}l${r * 0.48}-${r * 0.75}h-${r * 0.32}z" fill="#ff9800"/>`,
    pips: Array.from({ length: 64 }, (_, i) => `<circle cx="${cx - r + (i % 8) * r * 0.27 + (Math.floor(i / 8) % 2) * r * 0.135}" cy="${cy - r + Math.floor(i / 8) * r * 0.27}" r="${r * 0.07}" fill="#a5d6a7" opacity="0.85"/>`).join(''),
    grain: Array.from({ length: 7 }, (_, i) => `<path d="M${cx - r * 1.2} ${cy - r * 0.8 + i * r * 0.27}q${r * 1.2}-${r * 0.25} ${r * 2.4} 0" fill="none" stroke="#f8bbd0" stroke-width="0.9" opacity="0.55"/>`).join(''),
    star: `<path d="M${sx} ${sy - r * 0.5}l${r * 0.15} ${r * 0.32} ${r * 0.35}.05-${r * 0.26} ${r * 0.24}.07 ${r * 0.35}-${r * 0.31}-${r * 0.17}-${r * 0.31} ${r * 0.17}.07-${r * 0.35}-${r * 0.26}-${r * 0.24} ${r * 0.35}-.05z" fill="#ffd54f"/>`,
    crown: `<path d="M${sx - r * 0.5} ${sy + r * 0.28}l-${r * 0.06}-${r * 0.58} ${r * 0.3} ${r * 0.26} ${r * 0.26}-${r * 0.45} ${r * 0.26} ${r * 0.45} ${r * 0.3}-${r * 0.26}-${r * 0.06} ${r * 0.58}z" fill="#ffd54f" stroke="#b8860b" stroke-width="0.7"/>`,
  }[bat.mark] ?? '';
  return `<svg viewBox="0 0 48 48" aria-hidden="true">
    <defs><clipPath id="${clip}"><path d="${rubberPath}"/></clipPath></defs>
    <path d="${gripPath}" fill="${bat.handle}" stroke="rgba(0,0,0,0.3)" stroke-width="0.6"/>
    <path d="M${P(-0.004, top - 0.01)}L${P(-0.004, top - HANDLE.length + 0.01)}M${P(0.004, top - 0.01)}L${P(0.004, top - HANDLE.length + 0.01)}" stroke="rgba(255,255,255,0.18)" stroke-width="0.6"/>
    <path d="${bladePath}" fill="${bat.blade}"/>
    <path d="${rubberPath}" fill="${bat.rubber}"/>
    <g clip-path="url(#${clip})">${marks}</g>
    <ellipse cx="${cx - r * 0.3}" cy="${cy - r * 0.5}" rx="${r * 0.35}" ry="${r * 0.17}" fill="#fff" opacity="0.18" transform="rotate(-25 ${cx - r * 0.3} ${cy - r * 0.5})"/>
  </svg>`;
}
function batIcon(el, bat) {
  el.innerHTML = batSvg(bat);
}

function renderSettings() {
  const s = settings();
  setMuted(!s.sound);
  for (const [id, key, on, off] of [
    ['#set-sound', 'sound', 'Kesan bunyi', 'Senyap'],
    ['#set-ring', 'ring', 'Gelang menunjukkan bila memukul', 'Tiada gelang'],
    ['#set-guide', 'guide', 'Butang di bawah skrin', 'Leret sahaja'],
  ]) {
    $(id).setAttribute('aria-checked', String(s[key]));
    $(`${id}-hint`).textContent = s[key] ? on : off;
  }
  document.body.classList.toggle('no-guide', !s.guide);
  for (const b of document.querySelectorAll('.rp-seg [data-best]')) b.setAttribute('aria-pressed', String(Number(b.dataset.best) === s.bestOf));
  $('#format-hint').textContent = s.bestOf === 3 ? 'Terbaik 3 set (markah × 1.5)' : 'Satu set hingga 11 mata';
  const bat = batById(s.bat);
  $('#set-bat-hint').textContent = bat.name;
  batIcon($('#bat-icon'), bat);
  renderLadder();
}

function renderLadder() {
  const s = settings();
  const p = progress();
  for (const b of document.querySelectorAll('#rp-ladder [data-bot]')) {
    const id = b.dataset.bot, bot = botById(id);
    const unlocked = isUnlocked(id);
    b.classList.toggle('locked', !unlocked);
    b.classList.toggle('beaten', p.beaten.includes(id));
    b.setAttribute('aria-checked', String(id === s.bot));
    b.setAttribute('aria-label', `${bot.name}, ${bot.style}${unlocked ? '' : ', berkunci'}${p.beaten.includes(id) ? ', ditewaskan' : ''}`);
  }
  $('#ladder-progress').textContent = `${p.beaten.length} / ${BOTS.length} ditewaskan`;
  showOpponent(s.bot);
  $('#rp-crowned').hidden = !p.raja;
}

/** The card under the ladder: a bot's name, style, blurb, points and reward (or how to unlock it). */
function showOpponent(id) {
  const bot = botById(id);
  const unlocked = isUnlocked(id);
  $('#opp-name').textContent = bot.name;
  $('#opp-style').textContent = bot.style;
  $('#opp-blurb').textContent = bot.blurb;
  const reward = BATS.find((b) => b.unlock === id);
  const prev = BOTS[botIndex(id) - 1];
  $('#opp-meta').textContent = unlocked
    ? `Di ${bot.place} · menang hingga ${number(bot.max)} markah${reward ? ` · ganjaran: bet ${reward.name}` : ''}`
    : `Berkunci: tewaskan ${prev.name} dahulu`;
  $('#rp-opp').classList.toggle('locked', !unlocked);
  $('#btn-play').disabled = !unlocked;
  $('#btn-play').textContent = unlocked ? `Main lawan ${bot.name}` : 'Berkunci';
}

function saveSetting(key, value) {
  storeSet(K.settings, { ...settings(), [key]: value });
  renderSettings();
  appsWargaHaptic('selection');
}

function renderHome() {
  show('home');
  renderSettings();
  renderDaily();
  const t = stats();
  $('#st-best').textContent = number(t.best);
  $('#st-won').textContent = number(t.won);
  $('#st-rally').textContent = number(t.longest);
}

// ---------- bats ----------

function openBats() {
  const list = $('#rp-bats');
  list.replaceChildren();
  const s = settings();
  for (const bat of BATS) {
    const ok = batUnlocked(bat);
    const b = h('button', 'rp-bat-opt');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(bat.id === s.bat));
    if (!ok) b.setAttribute('aria-disabled', 'true');
    const pic = h('span', 'rp-bat-icon');
    batIcon(pic, bat);
    pic.setAttribute('aria-hidden', 'true');
    const from = bat.unlock ? botById(bat.unlock).name : null;
    const name = h('strong', null, bat.name);
    if (!ok) name.prepend(icon('lock'), ' ');
    b.append(pic, name, h('small', null, ok ? bat.desc : `Tewaskan ${from} untuk membuka`));
    const bars = h('span', 'rp-bat-bars');
    ['Laju', 'Putaran', 'Kawalan'].forEach((label, i) => {
      const sp = h('span', null, label);
      const bar = h('i');
      bar.style.setProperty('--v', bat.stats[i]);
      sp.append(bar);
      bars.append(sp);
    });
    b.append(bars);
    b.addEventListener('click', () => {
      if (!ok) { toast(`Tewaskan ${from} untuk membuka bet ${bat.name}.`); appsWargaHaptic('notification', 'warning'); return; }
      saveSetting('bat', bat.id);
      for (const o of list.children) o.setAttribute('aria-checked', String(o === b));
    });
    list.append(b);
  }
  $('#dlg-bats').showModal();
}

// ---------- loading ----------

/** Three.js and the hall: fetched while the home screen shows, so Main starts at once. */
let modules = null;
function loadModules() {
  modules ??= import('./scene.js').catch((err) => { modules = null; throw err; });
  return modules;
}

async function loadScene() {
  const sceneModule = await loadModules();
  if (!scene) {
    scene = sceneModule.createScene($('#rp-stage'), {
      topInset: () => $('#game-status').getBoundingClientRect().bottom - $('#rp-stage').getBoundingClientRect().top,
      bottomInset: () => $('#rp-stage').getBoundingClientRect().bottom - $('#rp-hud').getBoundingClientRect().top + 6,
      onFrame,
    });
  }
}

// ---------- the match ----------

async function startGame(daily = false) {
  unlockSound();
  const s0 = settings();
  const date = todayKL();
  const bot = daily ? dailyBot(date) : botById(s0.bot);
  const bestOf = daily ? 1 : s0.bestOf;
  show('game');
  setStatus('Memuatkan dewan…');
  $('#rp-intro').hidden = true;
  $('#rp-pause').hidden = true;
  try {
    await loadScene();
  } catch (err) {
    console.error(err);
    toast('Peranti ini tidak dapat memaparkan permainan 3D.');
    return go('', { replace: true });
  }
  if (session || document.body.dataset.screen !== 'game' || location.hash !== (daily ? '#/harian' : '#/main')) return;
  const firstServer = daily ? dailyFirstServer(date) : crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? PLAYER : BOT;
  const auto = AUTO ? botById('arjun') : null;
  const engine = createEngine({ bot, bat: batById(s0.bat), bestOf, firstServer, autopilot: auto });
  session = {
    daily, date: daily ? date : null, bot, engine, bestOf, bat: s0.bat, ring: s0.ring, auto: Boolean(auto), test: DEBUG, startedAt: Date.now(), phase: 'intro', paused: false, leaving: false,
    wall: 0, hitAt: [-9, -9], hitStroke: ['blok', 'blok'], shots: 0, longest: 0, pointer: null, lastServe: null,
  };
  if (DEBUG) window.__pp = { get session() { return session; }, engine };
  if (!daily) recordProgress();
  scene.setVenue(bot.venue);
  scene.setBot(bot.look);
  scene.setBatDef(batById(s0.bat));
  scene.setMood(0);
  scene.clearTrail();
  scene.start();
  $('#sb-bot-name').textContent = bot.name.replace(/^(Cikgu|Pak Cik|Sang) /, '');
  fitName($('#sb-you-name'), loadProfile()?.nickname ?? 'Anda');
  renderScore();
  $('#rp-rally').hidden = true;
  $('#rp-spin').hidden = true;
  // Who you're up against.
  const av = $('#intro-av');
  av.style.setProperty('--shirt', bot.look.shirt);
  if (bot.id === 'raja') av.replaceChildren(icon('crown'));
  else av.textContent = faceLetters(bot);
  $('#intro-name').textContent = bot.name;
  $('#intro-place').textContent = bot.place;
  $('#intro-style').textContent = bot.style;
  $('#intro-blurb').textContent = bot.blurb;
  $('#intro-tip').textContent = bot.tip;
  $('#intro-first').textContent = `${daily ? 'Cabaran Harian: satu set, satu cubaan' : bestOf === 3 ? 'Terbaik 3 set' : 'Satu set hingga 11 mata'}. ${firstServer === PLAYER ? 'Anda servis dahulu.' : `${bot.name} servis dahulu.`}`;
  setStatus('');
  if (auto) return beginPlay();
  $('#rp-intro').hidden = false;
  $('#btn-start').focus({ preventScroll: true });
}

function beginPlay() {
  const s = session;
  if (!s || s.phase !== 'intro') return;
  unlockSound();
  $('#rp-intro').hidden = true;
  s.phase = 'play';
  s.startedAt = Date.now();
  if (!s.test) {
    storeSet(K.live, { daily: s.daily, date: s.date, bot: s.bot.id, startedAt: s.startedAt, seenAt: s.startedAt });
    if (s.daily) {
      storeSet(K.daily, { date: s.date, status: 'playing' });
      recordProgress({ date: s.date, status: 'playing' });
    }
  }
  announceServe(s.engine.state.match.server);
}

/** Whether leaving now ends a match under way (it then counts as a loss). */
const underWay = (s) => s.phase === 'play' && (s.daily || s.engine.state.match.totals.some((n) => n > 0));
const mustAsk = () => Boolean(session && !session.leaving && underWay(session));

function askLeave() {
  pause();
  const dlg = $('#dlg-leave');
  if (!dlg.open) dlg.showModal();
}

function confirmLeave() {
  $('#dlg-leave').close();
  if (!session) return;
  session.leaving = true;
  go('');
}

/** Leaving the game screen: a match with points played counts as a loss; otherwise it's dropped. */
function leaveMatch() {
  const s = session;
  if (!s) return;
  if (underWay(s)) finish({ forfeit: true, navigate: false });
  endSession();
}

function endSession() {
  if ($('#dlg-leave').open) $('#dlg-leave').close();
  $('#rp-pause').hidden = true;
  $('#rp-intro').hidden = true;
  if (scene) { scene.setTiming(null); scene.setBall(null, 'flat', false); }
  session = null;
}

// ---------- pause ----------

const PAUSE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';
const PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';

function pause() {
  const s = session;
  if (!s || s.phase !== 'play' || s.paused) return;
  s.paused = true;
  s.pointer = null;
  $('#rp-pause').hidden = false;
  $('#btn-pause').setAttribute('aria-label', 'Sambung');
  $('#btn-pause').innerHTML = PLAY_SVG;
}

function resume() {
  const s = session;
  if (!s) return;
  unlockSound();
  s.paused = false;
  $('#rp-pause').hidden = true;
  $('#btn-pause').setAttribute('aria-label', 'Jeda');
  $('#btn-pause').innerHTML = PAUSE_SVG;
}

const dialogOpen = () => Boolean(document.querySelector('dialog[open]'));

// ---------- each frame ----------

/** Called by the scene before it draws: runs the engine in game time and hands the scene its state. Returns game dt (null while paused). */
function onFrame(dt) {
  const s = session;
  if (!s) return 0;
  s.wall += dt;
  let dtGame = 0;
  if (s.phase === 'play' && !s.paused && !dialogOpen() && !document.hidden) {
    const speed = DEBUG ? Number(window.__ppSpeed ?? 1) || 1 : 1;
    if (speed !== 1) s.test = true; // a sped-up match is a test: it isn't recorded
    dtGame = dt * TIME_SCALE * speed;
    handle(s.engine.advance(dtGame));
  }
  if (session === s) sync(s);
  return s.paused || dialogOpen() ? null : dtGame;
}

function spinKind(ball) {
  const { top, side } = spinOf(ball);
  if (Math.abs(side) > 180 && Math.abs(side) > Math.abs(top)) return 'side';
  if (top > 120) return 'top';
  if (top < -120) return 'back';
  return 'flat';
}

const SERVE_SWING = { laju: 'topspin', potong: 'tolak', sisi: 'blok', biasa: 'blok' };

/** Hands the scene the ball, both bats (with their swings), the bot's place and the timing ring. */
function sync(s) {
  const st = s.engine.state;
  // A new serve: the ball has been put in the server's hand, so its trail starts afresh (or it
  // would streak from where the last rally ended to the hand: a white flash).
  if (st.phase !== s.lastPhase) {
    if (st.phase === 'serve' || st.phase === 'toss') scene.clearTrail();
    s.lastPhase = st.phase;
  }
  const toWall = (n) => ((n - st.n) * STEP) / TIME_SCALE; // real seconds until step n
  scene.setBall(st.ball, st.phase === 'flight' || st.phase === 'dead' ? spinKind(st.ball) : 'flat', true);
  scene.follow(st.phase === 'flight' && !reduceMotion() ? st.ball.p.x : 0);
  const positions = [], swings = [];
  for (const who of [PLAYER, BOT]) {
    const side = who === PLAYER ? 1 : -1;
    const rest = { x: st.pos[who], y: TABLE.Y + 0.2, z: side * (TABLE.L + 0.28) };
    let at = rest, swing = null;
    const c = st.contact;
    const since = s.wall - s.hitAt[who];
    if (st.phase === 'toss' && st.toss.who === who) {
      // Serving: the bat under the falling ball, swinging into it.
      const left = toWall(st.toss.n);
      at = { x: st.ball.p.x, y: TABLE.Y + 0.16, z: side * (TABLE.L + 0.12) };
      swing = { stroke: SERVE_SWING[st.toss.choice.serve] ?? 'blok', phase: -clamp(left / 0.3, 0, 1) };
    } else if (c && c.who === who && st.phase === 'flight') {
      const tau = toWall(c.n);
      const k = 1 - clamp((tau - 0.05) / 0.6, 0, 1);
      const p = c.ball.p;
      // Going to meet the ball only if it will be struck: the bot reaching it, or you having swung.
      // Otherwise (the bot can't reach it; you haven't swung) the bat stops 20 cm to the side of
      // its path and a little low, so the ball flies past it, not through it.
      const meets = who === BOT ? !c.reach?.miss : Boolean(st.swing);
      const off = meets ? 0 : (Math.sign(rest.x - p.x) || side) * 0.2;
      const to = { x: p.x + off, y: p.y - (meets ? 0 : 0.06), z: p.z + side * 0.035 };
      at = { x: rest.x + (to.x - rest.x) * k, y: rest.y + (to.y - rest.y) * k, z: rest.z + (to.z - rest.z) * k };
      const stroke = who === BOT ? c.choice?.stroke : st.swing?.choice.stroke;
      if (stroke) swing = { stroke, phase: tau > 0.22 ? -clamp((0.55 - tau) / 0.33, 0, 1) : -clamp(tau / 0.22, 0, 1) };
    } else if (since < 0.6) {
      // Follow-through, then back to the ready place.
      const k = clamp((since - 0.28) / 0.32, 0, 1);
      const from = s.hitPos?.[who] ?? rest;
      at = { x: from.x + (rest.x - from.x) * k, y: from.y + (rest.y - from.y) * k, z: from.z + (rest.z - from.z) * k };
      swing = { stroke: s.hitStroke[who], phase: clamp(since / 0.26, 0, 1) * (1 - k) };
    }
    positions.push(at);
    swings.push(swing);
  }
  scene.setBats(positions, swings);
  scene.setBotX(st.pos[BOT] + 0.32);
  // The timing ring round where you'll take the ball.
  const c = st.contact;
  if (c && c.who === PLAYER && st.phase === 'flight' && !st.swing && s.ring && !s.auto) {
    const tau = toWall(c.n);
    scene.setTiming(tau > -TIMING.late ? { p: c.ball.p, k: clamp(1 - tau / 0.9, 0, 1), perfect: Math.abs(tau) <= TIMING.perfect } : null);
  } else scene.setTiming(null);
}

// ---------- what happened ----------

/** The line under the bar (role=status, so it is read aloud); `spoken` is read but not shown. */
function setStatus(text, tone = '', spoken = '') {
  const el = $('#game-status');
  el.textContent = text;
  if (spoken) el.append(h('span', 'rp-sr', ` ${spoken}`));
  el.dataset.tone = tone;
}

/** A word that pops up over the hall at a point in it (or at stage coordinates with `at`). */
function label(text, { p = null, at = null, size = '', colour = '#ffffff', dy = 0 } = {}) {
  if (!scene || reduceMotion() && size === 'huge') return;
  const pos = at ?? (p ? scene.screenOf(p) : null);
  if (!pos) return;
  const el = h('span', `rp-label ${size}`, text);
  el.style.left = `${clamp(pos.x, 60, $('#rp-stage').clientWidth - 60)}px`;
  el.style.top = `${pos.y + dy}px`;
  el.style.color = colour;
  $('#rp-labels').append(el);
  setTimeout(() => el.remove(), 1500);
}

/**
 * A name on the scoreboard: in full if it fits, else just the first name ("Nurul", not
 * "Nurul …"); the full name stays in its title and in what's read aloud.
 */
function fitName(el, full) {
  el.dataset.full = full;
  el.title = full;
  el.textContent = full;
  if (el.scrollWidth > el.clientWidth + 1) el.textContent = full.split(/\s+/)[0];
}

function renderScore(bump = null) {
  const s = session;
  if (!s) return;
  const m = s.engine.state.match;
  $('#sb-you-pts').textContent = m.points[PLAYER];
  $('#sb-bot-pts').textContent = m.points[BOT];
  for (const [who, id] of [[PLAYER, '#sb-you-games'], [BOT, '#sb-bot-games']]) {
    const el = $(id);
    el.replaceChildren();
    if (m.bestOf > 1) for (let i = 0; i < m.need; i++) el.append(h('span', i < m.games[who] ? 'won' : ''));
  }
  $('#sb-you').classList.toggle('serving', !m.over && m.server === PLAYER);
  $('#sb-bot').classList.toggle('serving', !m.over && m.server === BOT);
  if (bump !== null && !reduceMotion()) {
    const el = $(bump === PLAYER ? '#sb-you-pts' : '#sb-bot-pts');
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }
  $('#rp-board').setAttribute('aria-label', `Anda ${m.points[PLAYER]}, ${s.bot.name} ${m.points[BOT]}`);
}

function announceServe(server) {
  const s = session;
  if (!s) return;
  const m = s.engine.state.match;
  const yours = server === PLAYER;
  $('#rp-guide').hidden = yours;
  $('#rp-guide-serve').hidden = !yours;
  const pressure = pointFor(m, PLAYER) ?? pointFor(m, BOT);
  const tag = pressure === 'match' ? ' · Mata perlawanan!' : pressure === 'game' ? ' · Mata set!' : '';
  if (yours) setStatus(`Servis anda: ${settings().guide ? 'tekan butang atau leret' : 'leret ke atas, ke bawah atau ke sisi'}${tag}`, pressure ? 'gold' : '');
  else setStatus(`${s.bot.name} membuat servis…${tag}`, pressure ? 'gold' : '');
}

/** The incoming ball's spin, and (with the guide on) what answers it. */
function showSpin(ball, high) {
  const chip = $('#rp-spin');
  const { top, side } = spinOf(ball);
  const guide = settings().guide;
  let kind, text;
  if (high) { kind = 'high'; text = 'Bola tinggi' + (guide ? ' · Smash!' : ''); }
  else if (Math.abs(side) > 180 && Math.abs(side) > Math.abs(top)) { kind = 'side'; text = 'Pusing sisi' + (guide ? ' · bola terpesong' : ''); }
  else if (top < -120) { kind = 'back'; text = `Pusing bawah${top < -320 ? ' kuat' : ''}${guide ? ' · Loop/Tolak' : ''}`; }
  else if (top > 160) { kind = 'top'; text = `Pusing atas${top > 380 ? ' kuat' : ''}${guide ? ' · Blok/Potong' : ''}`; }
  else { kind = 'flat'; text = 'Tanpa putaran' + (guide ? ' · Topspin' : ''); }
  chip.style.setProperty('--c', SPIN_HEX[kind]);
  $('#rp-spin-text').textContent = text;
  chip.hidden = false;
  // Light up the matching swipes in the guide.
  const good = { high: ['Topspin'], back: ['Loop', 'Tolak'], top: ['Blok', 'Potong'], side: [], flat: ['Topspin'] }[kind];
  for (const sp of document.querySelectorAll('#rp-guide .rp-pad')) sp.classList.toggle('on', guide && good.some((g) => sp.textContent.includes(g)));
}

const pan = (x) => clamp(x / TABLE.W, -1, 1) * 0.7;

/** Words for a point from the player's side of the table. */
function describePoint(ev, bot) {
  const mine = ev.winner === PLAYER;
  const lastByWinner = ev.lastHit?.who === ev.winner;
  const r = ev.reason;
  if (mine && lastByWinner) {
    if (/Terlepas|Tidak berbalas|Dua lantunan/.test(r)) return ev.rally === 0 ? 'Ace! Servis anda tidak berbalas' : `Pukulan pemenang! ${bot.name} tidak dapat membalas`;
    return `Mata anda: ${r.toLowerCase()}`;
  }
  if (mine) return `Mata anda: bola ${bot.name} ${r === 'Keluar' ? 'keluar' : r.toLowerCase()}`;
  if (lastByWinner) return /Terlepas/.test(r) ? `Mata ${bot.name}: anda terlepas bola` : `Mata ${bot.name}: anda tidak dapat membalas`;
  return `Mata ${bot.name}: bola anda ${r === 'Keluar' ? 'keluar' : r.toLowerCase()}`;
}

function handle(events) {
  const s = session;
  if (!s || !events) return;
  for (const ev of events) {
    if (session !== s) return;
    switch (ev.type) {
      case 'toss':
        playSound('toss');
        $('#rp-spin').hidden = true;
        if (ev.who === PLAYER) setStatus('');
        break;
      case 'hit': {
        const who = ev.who;
        const stroke = ev.stroke ?? SERVE_SWING[ev.serve];
        s.hitAt[who] = s.wall;
        s.hitStroke[who] = stroke;
        s.hitPos ??= [];
        s.hitPos[who] = { ...ev.ball.p };
        s.shots++;
        // The ball is in play: the stroke guide, not the serve one.
        $('#rp-guide').hidden = false;
        $('#rp-guide-serve').hidden = true;
        playSound('bat', ev.power, { stroke, pan: pan(ev.ball.p.x) });
        if (who === PLAYER) {
          $('#rp-spin').hidden = true;
          for (const sp of document.querySelectorAll('#rp-guide .rp-pad')) sp.classList.remove('on');
          const big = ev.stroke === 'smash' || ev.stroke === 'loop';
          label(ev.label, { p: ev.ball.p, size: big ? 'big' : '', dy: -70, colour: ev.stroke === 'smash' ? '#ffd54f' : '#ffffff' });
          if (ev.grade) label(ev.grade.label, { p: ev.ball.p, size: 'small', dy: -36, colour: ev.grade.grade === 'perfect' ? '#4ade80' : ev.grade.grade === 'good' ? '#e2e8f0' : '#fca5a5' });
          appsWargaHaptic('impact', ev.stroke === 'smash' ? 'heavy' : big ? 'medium' : 'light');
          if (ev.stroke === 'smash' && !reduceMotion()) scene.shake(1);
        } else {
          label(ev.serve ? SERVES[ev.serve].name : STROKES[ev.stroke].name, { p: { x: ev.ball.p.x, y: ev.ball.p.y + 0.3, z: ev.ball.p.z }, size: 'small', colour: '#ffd0c4' });
          if (ev.stroke === 'smash' && !reduceMotion()) scene.shake(0.6);
        }
        if (s.shots >= 3) {
          $('#rp-rally').hidden = false;
          $('#rp-rally-n').textContent = s.shots;
        }
        break;
      }
      case 'contact':
        if (ev.who === PLAYER) showSpin(ev.ball, ev.high);
        break;
      case 'table': {
        playSound('table', Math.min(1, Math.abs(s.engine.state.ball.v.y) / 4), { pan: pan(ev.x) });
        const lastBy = s.engine.state.lastHit?.who;
        scene.mark(ev.x, ev.z, ev.side === -1 && lastBy === PLAYER ? '#ffd54f' : ev.side === 1 && lastBy === BOT ? '#ff8a80' : '#ffffff');
        if (ev.edge && s.engine.state.phase === 'flight') label('Tepi!', { p: { x: ev.x, y: TABLE.Y + 0.1, z: ev.z }, size: 'small' });
        break;
      }
      case 'net':
        playSound('net');
        if (ev.over && s.engine.state.phase === 'flight') label('Jaring!', { p: { x: 0, y: TABLE.Y + 0.3, z: 0 }, size: 'small' });
        break;
      case 'floor':
        playSound('floor', Math.min(1, Math.abs(s.engine.state.ball.v.y) / 3));
        break;
      case 'whiff':
        if (ev.who === PLAYER) label('Terlepas!', { at: { x: $('#rp-stage').clientWidth / 2, y: $('#rp-stage').clientHeight * 0.7 }, colour: '#fca5a5' });
        else label('Tidak sempat!', { p: { x: s.engine.state.pos[BOT], y: 1.9, z: -(TABLE.L + 0.6) }, size: 'small', colour: '#ffd54f' });
        break;
      case 'point':
        onPoint(s, ev);
        break;
      case 'serve':
        scene.setMood(0);
        $('#rp-rally').hidden = true;
        s.shots = 0;
        announceServe(ev.who);
        break;
      case 'over':
        finish();
        return;
      default:
    }
  }
}

function onPoint(s, ev) {
  $('#rp-spin').hidden = true;
  for (const sp of document.querySelectorAll('#rp-guide .rp-pad')) sp.classList.remove('on');
  s.longest = Math.max(s.longest, s.shots);
  if (ev.let) {
    setStatus('Let: servis kena jaring, servis semula.');
    playSound('tick');
    return;
  }
  const mine = ev.winner === PLAYER;
  renderScore(ev.winner);
  const m0 = s.engine.state.match;
  setStatus(describePoint(ev, s.bot), mine ? 'good' : 'bad', `Anda ${m0.points[PLAYER]}, ${s.bot.name} ${m0.points[BOT]}.`);
  scene.setMood(mine ? -1 : 1);
  if (mine) {
    playSound('point');
    playSound('cheer', 0.5 + Math.min(1, s.shots / 10) + (s.hitStroke[PLAYER] === 'smash' ? 0.4 : 0));
    appsWargaHaptic('notification', 'success');
    if (ev.lastHit?.who === PLAYER && s.shots >= 1 && s.hitStroke[PLAYER] === 'smash') label('SMASH PEMENANG!', { at: { x: $('#rp-stage').clientWidth / 2, y: $('#rp-stage').clientHeight * 0.42 }, size: 'big', colour: '#ffd54f' });
  } else {
    playSound('lose');
    playSound('groan');
  }
  const m = s.engine.state.match;
  if (ev.game !== null && !ev.over) {
    playSound('game');
    const [a, b] = m.log[m.log.length - 1];
    label(ev.game === PLAYER ? 'SET ANDA!' : `SET ${s.bot.name.toUpperCase()}`, { at: { x: $('#rp-stage').clientWidth / 2, y: $('#rp-stage').clientHeight * 0.45 }, size: 'huge', colour: ev.game === PLAYER ? '#ffd54f' : '#ff8a80' });
    setStatus(`Set ${m.log.length}: ${a}–${b}. Set ${m.game + 1} bermula.`, 'gold');
  }
  if (ev.over) setStatus(m.winner === PLAYER ? 'Anda menang perlawanan!' : `${s.bot.name} menang perlawanan.`, m.winner === PLAYER ? 'gold' : 'bad');
}

// ---------- input: swipes and keys ----------

function stageSize() {
  const r = $('#rp-stage').getBoundingClientRect();
  return Math.max(320, r.height);
}

/** A swipe (or a tap) on the hall: a serve, or a swing at the coming ball. */
function play(input) {
  const s = session;
  if (!s || s.phase !== 'play' || s.paused) return;
  const e = s.engine;
  unlockSound();
  if (e.canServe) {
    const out = e.serve(input);
    if (out) handle(out);
    return;
  }
  const res = e.swing(input);
  if (res) handle(res.events);
  else if (e.state.phase === 'flight' && e.state.lastHit?.who === BOT && !e.state.contact) label('Biarkan, bola keluar!', { at: { x: $('#rp-stage').clientWidth / 2, y: $('#rp-stage').clientHeight * 0.6 }, size: 'small' });
}

function onPointerDown(e) {
  const s = session;
  if (!s || s.phase !== 'play' || s.paused || e.button > 0 || e.isPrimary === false || s.pointer) return;
  s.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), fired: false };
  try { e.target.setPointerCapture(e.pointerId); } catch { /* gone */ }
  e.preventDefault();
}
function firePointer(e) {
  const s = session;
  const p = s?.pointer;
  if (!p || p.id !== e.pointerId || p.fired) return;
  p.fired = true;
  const vh = stageSize();
  play({ dx: (e.clientX - p.x) / vh, dy: (e.clientY - p.y) / vh, ms: performance.now() - p.t });
}
function onPointerMove(e) {
  const p = session?.pointer;
  if (!p || p.id !== e.pointerId || p.fired) return;
  // A long swipe plays as soon as it's long enough, without waiting for the finger to lift.
  if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > stageSize() * 0.24) firePointer(e);
}
function onPointerUp(e) {
  firePointer(e);
  if (session?.pointer?.id === e.pointerId) session.pointer = null;
}

// Keys follow the buttons' layout (index.html data-key): Q over A S on the left (defence, the
// serves Biasa, Potong, Sisi kiri), O over K L on the right (attack, Laju, Sisi kanan). Space is
// also the top-left button (Blok, Biasa).

/** A stroke button: plays at once (the finger landing is the timing), as its key would. */
function pressPad(b) {
  const s = session;
  if (!s || s.phase !== 'play' || s.paused) return;
  b.classList.add('pressed');
  setTimeout(() => b.classList.remove('pressed'), 120);
  if (b.dataset.serve) {
    if (!s.engine.canServe) return;
    const side = Number(b.dataset.side || 0);
    return play({ serve: b.dataset.serve, ...(side ? { spinSide: side } : {}), aim: held * 0.8 });
  }
  if (b.dataset.stroke) play({ stroke: b.dataset.stroke, power: 0.6, aim: held * 0.85 });
}

function onKey(e) {
  if (document.body.dataset.screen !== 'game' || !session || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  const s = session;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  // Esc only: P sits next to O (Smash), and a slip mustn't pause a rally.
  if (key === 'Escape') { e.preventDefault(); return s.paused ? resume() : pause(); }
  if (s.phase === 'intro' && (key === 'Enter' || key === ' ')) { e.preventDefault(); return beginPlay(); }
  if (key === 'ArrowLeft') { held = -1; e.preventDefault(); return; }
  if (key === 'ArrowRight') { held = 1; e.preventDefault(); return; }
  if (s.phase !== 'play' || s.paused || e.repeat) return;
  // The button with this key in the set showing (the serves when you serve), as if tapped.
  const pads = s.engine.canServe ? '#rp-guide-serve' : '#rp-guide';
  const b = document.querySelector(`${pads} .rp-pad[data-key="${key === ' ' ? 'q' : key}"]`);
  if (b) {
    e.preventDefault();
    pressPad(b);
  }
}

// ---------- result ----------

function finish({ forfeit = false, navigate = true } = {}) {
  const s = session;
  if (!s || s.phase === 'over') return;
  s.phase = 'over';
  const m = s.engine.state.match;
  const win = !forfeit && m.winner === PLAYER;
  const points = win ? matchPoints(m, s.bot.max) : 0;
  const seconds = Math.min(86400, Math.max(1, Math.round((Date.now() - s.startedAt) / 1000)));
  const es = s.engine.state.stats;
  const longest = Math.max(s.longest, s.shots);
  // What this win opens up.
  const unlocks = [];
  const p = progress();
  storeSet(K.live, null);
  // A test match (any ?debug, or sped up) changes nothing: no unlocks, stats or board. Nor does
  // Cabaran Harian open the ladder.
  if (win && !s.test && !s.daily && !p.beaten.includes(s.bot.id)) {
    p.beaten.push(s.bot.id);
    const next = BOTS[botIndex(s.bot.id) + 1];
    const bat = BATS.find((b) => b.unlock === s.bot.id);
    if (next) unlocks.push(['person', `Lawan baharu: ${next.name} (${next.style})`]);
    if (bat) unlocks.push(['bat', `Bet baharu: ${bat.name}`]);
    if (s.bot.id === 'raja') { p.raja = true; unlocks.push(['crown', 'Anda kini Raja Ping Pong!']); }
    storeSet(K.progress, p);
  }
  lastResult = {
    win, forfeit, points, seconds, bot: s.bot, log: m.log.slice(), score: m.points.slice(), games: m.games.slice(), bestOf: m.bestOf,
    stats: { longest, winners: es.winners + es.aces, perfect: es.swings ? Math.round((100 * es.perfect) / es.swings) : 0, smashes: es.smashes },
    daily: s.daily, date: s.date,
    unlocks, next: win && !s.test && !s.daily ? BOTS[botIndex(s.bot.id) + 1] ?? null : null, submit: { status: s.test ? 'test' : 'pending' }, test: s.test,
  };
  if (!s.test) {
    const t = stats();
    t.played++;
    if (win) t.won++;
    t.best = Math.max(t.best, points);
    t.longest = Math.max(t.longest, longest);
    storeSet(K.stats, t);
  }
  if (!forfeit) {
    playSound(win ? 'win' : 'defeat');
    if (win) playSound('cheer', 1.5);
    appsWargaHaptic('notification', win ? 'success' : 'warning');
    scene?.setMood(win ? -1 : 1);
  }
  if (s.daily && !s.test) {
    storeSet(K.daily, { date: s.date, status: 'done', result: lastResult });
    recordProgress({ date: s.date, status: 'done', won: win, score: points });
  }
  if (!s.test) submitResult(lastResult);
  if (!navigate) return;
  setTimeout(() => {
    if (session === s && document.body.dataset.screen === 'game') {
      endSession();
      go('tamat', { replace: true });
    }
  }, 900);
}

function renderResult() {
  const r = lastResult;
  show('result');
  $('#res-title').textContent = r.forfeit ? 'Perlawanan Ditinggalkan' : r.win ? (r.bot.id === 'raja' ? 'Raja Ping Pong!' : 'Anda Menang!') : `${r.bot.name} Menang`;
  const sets = r.log.map(([a, b]) => `${a}–${b}`).join(', ');
  $('#res-detail').textContent = r.forfeit ? 'Dikira sebagai kalah.' : r.bestOf > 1 ? `Set ${r.games[PLAYER]}–${r.games[BOT]} (${sets})` : `Anda ${sets.replace('–', ' – ')} ${r.bot.name}`;
  $('#res-opp').textContent = `${r.daily ? `Cabaran Harian ${r.date} · ` : ''}Lawan: ${r.bot.name} · ${r.bot.style}`;
  $('#res-again').textContent = r.daily ? 'Main Bebas' : 'Main Lagi';
  $('#res-score').textContent = number(r.points);
  $('#res-time').textContent = `Masa ${lb.formatDuration(r.seconds)}`;
  const dl = $('#res-stats');
  dl.replaceChildren();
  for (const [dt, dd] of [
    ['Rali terpanjang', number(r.stats.longest)],
    ['Pukulan pemenang', number(r.stats.winners)],
    ['Tepat masa', `${r.stats.perfect}%`],
    ['Smash', number(r.stats.smashes)],
  ]) {
    const d = h('div');
    d.append(h('dt', null, dt), h('dd', null, dd));
    dl.append(d);
  }
  const un = $('#res-unlocks');
  un.replaceChildren();
  for (const [name, text] of r.unlocks) {
    const row = h('div', 'rp-unlock');
    const pic = h('span');
    pic.append(icon(name));
    row.append(pic, h('span', null, text));
    un.append(row);
  }
  $('#res-next').hidden = !r.next;
  if (r.next) $('#res-next').textContent = `Lawan ${r.next.name}`;
  renderSubmit();
}

function renderSubmit() {
  if (!lastResult || document.body.dataset.screen !== 'result') return;
  const r = lastResult, box = $('#res-submit');
  box.replaceChildren();
  box.className = 'res-submit';
  const st = r.submit.status;
  box.textContent = st === 'test' ? 'Mod ujian: markah tidak dihantar.'
    : st === 'saved' ? 'Cabaran Harian hari ini sudah dimainkan.'
    : st === 'dup' ? 'Cabaran Harian hari ini sudah direkodkan.'
    : st === 'offline' ? 'Papan markah belum dikonfigurasi. Markah disimpan dalam peranti ini sahaja.'
    : st === 'sending' || st === 'pending' ? 'Menghantar markah…'
      : st === 'done' ? (r.points ? 'Markah direkodkan.' : 'Perlawanan direkodkan. Menang untuk dapat markah!')
        : `Gagal menghantar: ${r.submit.message}`;
  if (st === 'done' || st === 'dup' || st === 'saved') box.classList.add('ok');
  if (st === 'error') {
    box.classList.add('err');
    const retry = h('button', 'btn btn-link', 'Cuba semula');
    retry.type = 'button';
    retry.addEventListener('click', () => submitResult(r));
    box.append(retry);
  }
}

async function submitResult(r) {
  if (r.sending || r.test) return;
  const profile = loadProfile();
  if (!profile || !lb.boardsConfigured()) { r.submit = { status: 'offline' }; renderSubmit(); return; }
  r.sending = true;
  r.submit = { status: 'sending' };
  renderSubmit();
  try {
    // Cabaran Harian goes with the daily mark and its own day, so the database takes only one a
    // player a day (game contract: arked_record's p_daily).
    await lb.recordRound({ game: GAME_ID, profile, points: r.points, seconds: r.seconds, daily: Boolean(r.daily), date: (r.daily && r.date) || todayKL() });
    r.submit = { status: 'done' };
  } catch (err) {
    r.submit = err.code === '23505' ? { status: 'dup' }
      : { status: 'error', message: err.code === '54000' ? 'Terlalu cepat. Tunggu sebentar.' : err.message };
  } finally {
    r.sending = false;
    if (lastResult === r) renderSubmit();
  }
}

// ---------- leaderboard ----------

function openBoard() { show('board'); board.open(); } // shared/board.js: always opens on Hari Ini

// ---------- wiring ----------

function init() {
  initTouchButtons();
  for (const el of document.querySelectorAll('[data-icon]')) el.replaceChildren(icon(el.dataset.icon));
  initFromArked();
  initAppsWarga();
  initProfile();
  const help = () => $('#dlg-help').showModal();
  $('#btn-help').addEventListener('click', help);
  $('#btn-pause-help').addEventListener('click', help);
  $('#help-close').addEventListener('click', () => $('#dlg-help').close());
  $('#btn-hub').addEventListener('click', backToArked);
  $('#btn-close-app').addEventListener('click', closeMiniApp);
  $('#btn-version').addEventListener('click', () => { $('#btn-version').disabled = true; toast('Memuat semula…'); hardReload(); });

  for (const b of document.querySelectorAll('#rp-ladder [data-bot]')) {
    b.addEventListener('click', () => {
      if (!isUnlocked(b.dataset.bot)) {
        showOpponent(b.dataset.bot);
        for (const o of document.querySelectorAll('#rp-ladder [data-bot]')) o.setAttribute('aria-checked', String(o === b));
        appsWargaHaptic('selection');
        return;
      }
      saveSetting('bot', b.dataset.bot);
    });
  }
  for (const b of document.querySelectorAll('.rp-seg [data-best]')) b.addEventListener('click', () => saveSetting('bestOf', Number(b.dataset.best)));
  $('#set-sound').addEventListener('click', () => { saveSetting('sound', !settings().sound); unlockSound(); playSound('bat', 0.6); });
  $('#set-ring').addEventListener('click', () => saveSetting('ring', !settings().ring));
  $('#set-guide').addEventListener('click', () => saveSetting('guide', !settings().guide));
  $('#set-bat').addEventListener('click', openBats);
  $('#bats-close').addEventListener('click', () => $('#dlg-bats').close());

  $('#btn-play').addEventListener('click', () => go('main'));
  $('#btn-daily').addEventListener('click', () => go('harian'));
  $('#btn-board').addEventListener('click', () => go('papan'));
  $('#btn-quit').addEventListener('click', () => (mustAsk() ? askLeave() : go('')));
  $('#btn-start').addEventListener('click', beginPlay);
  $('#btn-pause').addEventListener('click', () => (session?.paused ? resume() : pause()));
  $('#btn-resume').addEventListener('click', resume);
  $('#leave-stay').addEventListener('click', () => $('#dlg-leave').close());
  $('#leave-go').addEventListener('click', confirmLeave);

  $('#res-home').addEventListener('click', () => go(''));
  $('#res-again').addEventListener('click', () => go('main', { replace: true }));
  $('#res-next').addEventListener('click', () => {
    if (lastResult?.next) storeSet(K.settings, { ...settings(), bot: lastResult.next.id });
    go('main', { replace: true });
  });
  $('#res-board').addEventListener('click', () => go('papan'));
  $('#btn-board-back').addEventListener('click', () => go(''));

  for (const b of document.querySelectorAll('.rp-pad')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); unlockSound(); pressPad(b); });
    b.addEventListener('click', (e) => { if (e.detail === 0) pressPad(b); }); // Enter or Space on the button
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const stage = $('#rp-stage');
  stage.addEventListener('pointerdown', (e) => { if (e.target.tagName === 'CANVAS') onPointerDown(e); });
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerup', onPointerUp);
  stage.addEventListener('pointercancel', (e) => { if (session?.pointer?.id === e.pointerId) session.pointer = null; });
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') held = 0; });

  // Away from the game (another app, another tab, AppsWarga in the background): pause.
  document.addEventListener('visibilitychange', () => document.hidden && pause());
  // How long a match ran, in case it is cut off (settleCutOff sends that time).
  const seen = () => { const live = storeGet(K.live, null); if (live && session && !session.test) storeSet(K.live, { ...live, seenAt: Date.now() }); };
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('pagehide', seen);
  window.addEventListener('appswargaDeactivated', pause);
  window.addEventListener('blur', () => { if (!DEBUG) pause(); });
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => { const el = $('#sb-you-name'); if (el.dataset.full) fitName(el, el.dataset.full); });
  if (!storeGet(K.seenHelp, false)) {
    storeSet(K.seenHelp, true);
    help();
  }
  settleCutOff();
  route();
  requestAnimationFrame(() => notifyAppReady());
  setTimeout(() => loadModules().catch(() => {}), 800);
}

init();
