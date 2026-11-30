// Lif Fakulti: screens, the game loop, tapping floors, the daily challenge, results and the board.
// The rules are in rules.js (pure, unit-tested); this file only drives them and draws.
import {
  createGame, step, tap, end, clockText, load, powered,
  DT, FLOORS, TOP, LIVES, CAPACITY, DAILY_SECONDS, POWERS,
} from './rules.js';
import { createFx, drawScene, layout, floorAt, say, ripple, leave } from './scene.js';
import { icon } from '../../shared/icons.js';
import { usesDailyTry, dailyUnderWay, recordsOnLeave, milestone, passesBest, teachHint, TEACH_UNTIL } from './round.js';
import { setMuted, unlockSound, play as playSound } from './sound.js';
import { hashString, randomSeed, todayKL } from '../../shared/rng.js';
import { initAppsWarga, appsWargaHaptic, appsWargaShare, closeMiniApp, notifyAppReady } from '../../shared/appswarga.js';
import { initTouchButtons } from '../../shared/touch-buttons.js';
import { initFromArked, backToArked, shareUrl } from '../../shared/arked-link.js';
import { initProfile, loadProfile, withProfile } from '../../shared/profile.js';
import { gameKey, readShared, writeShared } from '../../shared/shared-store.js';
import * as lb from '../../shared/leaderboard.js';
import { createBoard } from '../../shared/board.js';
import { hardReload } from '../../shared/reload.js';

const GAME_ID = 'lif';
const TITLE = 'Lif Fakulti';
const PROGRESS_KEY = gameKey(GAME_ID);
const board = createBoard({ game: GAME_ID }); // Papan Markah (shared/board.js)
const SCREENS = ['home', 'game', 'result', 'board'];
const K = { stats: 'lif.stats', settings: 'lif.settings', daily: 'lif.daily', taught: 'lif.taught' };
const $ = (sel) => document.querySelector(sel);

const THANKS = ['Terima kasih!', 'Sempat!', 'Fuh, tak lewat!', 'Laju!', 'Mantap!'];
const HUFF = ['Naik tangga!', 'Lambatnya!', 'Tak apa, jalan kaki!', 'Lewat dah ni!'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function storeGet(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function storeSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* unavailable */ } }

const dailySeed = (date) => hashString(`lif:${date}`);
const todaysDaily = () => { const d = storeGet(K.daily, null); return d?.date === todayKL() ? d : null; };
const settings = () => ({ sound: true, ...storeGet(K.settings, {}) });
const stats = () => ({ played: 0, best: 0, ...storeGet(K.stats, {}) });

/** session: { g, fx, daily, date, phase: 'ready'|'running'|'paused'|'over', acc, lastTs, leaving } */
let session = null;
let lastResult = null;
let rafId = 0;
let toastTimer = 0;
let saveTimer = 0;
let view = { w: 300, h: 300, dpr: 1 };

// ---------- helpers ----------

function h(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

/** Appends text and drawn icons (names from shared/icons.js) to an element, in order. */
function withIcons(el, ...bits) {
  for (const b of bits) el.append(ICON_NAMES.has(b) ? icon(b) : b);
  return el;
}
const ICON_NAMES = new Set(['heart', 'laju', 'teh', 'person', 'clock', 'phone']);

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

const fmt = (n) => Number(n).toLocaleString('ms-MY');
const formatTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- routing (as in the other games: no game entry is left under home) ----------

function show(name) {
  for (const s of SCREENS) $(`#screen-${s}`).hidden = s !== name;
  document.body.dataset.screen = name;
}

function go(path, replace = false) {
  const target = `#/${path}`;
  if (!path) {
    if (history.state?.up) return history.back();
    if (location.hash !== target) history.replaceState({ ...(history.state ?? {}), up: false }, '', target);
    return route();
  }
  if (location.hash === target) return route();
  if (replace) history.replaceState({ ...(history.state ?? {}), up: true }, '', target);
  else history.pushState({ up: true }, '', target);
  route();
}

function route() {
  const path = location.hash.replace(/^#\/?/, '');
  if (path === 'harian' || path === 'bebas') {
    if (session) return show('game');
    return withProfile(path === 'harian' ? startDaily : startFree);
  }
  // The phone's Back during a started Cabaran Harian: stay, and ask first (one try a day).
  // Still on its card, nothing is used yet: just go.
  if (session && dailyUnderWay(session) && !session.leaving) {
    history.pushState({ up: true }, '', '#/harian');
    pause();
    return askLeaveDaily();
  }
  leaveRound();
  if (path === 'tamat' && lastResult) return renderResult();
  if (path === 'papan') return openBoard();
  renderHome();
}

// ---------- home ----------

function renderSound() {
  const on = settings().sound;
  $('#set-sound').setAttribute('aria-checked', String(on));
  $('#set-sound-hint').textContent = on ? 'Kesan bunyi' : 'Senyap';
  setMuted(!on);
}

function renderHome() {
  show('home');
  renderSound();
  $('#daily-date').textContent = new Intl.DateTimeFormat('ms-MY', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  const d = todaysDaily();
  if (d?.status === 'done') {
    $('#daily-status').textContent = `Selesai: ${fmt(d.result.points)} mata, ${fmt(d.result.delivered)} orang dihantar. Cabaran baharu esok!`;
    $('#btn-daily').textContent = 'Keputusan';
  } else {
    $('#daily-status').textContent = 'Sama untuk semua pemain. Satu cubaan sehari.';
    $('#btn-daily').textContent = 'Main';
  }
}

/** Tells Arked Warga what was played (arked.game.lif): when, and today's Cabaran Harian. */
function recordProgress(daily) {
  const prev = readShared(PROGRESS_KEY);
  const keep = prev?.daily?.date === todayKL() ? prev.daily : null;
  writeShared(PROGRESS_KEY, { lastPlayedAt: Date.now(), daily: daily === undefined ? keep : daily });
}

// ---------- the round ----------

function startDaily() {
  const d = todaysDaily();
  if (d?.status === 'done') {
    lastResult = { ...d.result, submit: { status: 'saved' } };
    return go('tamat', true);
  }
  // Only the card so far: today's try is used once the doors open (resume), not here.
  const date = todayKL();
  startRound({ daily: true, date, seed: dailySeed(date) });
}

function startFree() {
  recordProgress();
  startRound({ daily: false, date: null, seed: randomSeed() });
}

function startRound({ daily, date, seed }) {
  stopLoop();
  session = {
    g: createGame({ seed, daily }), fx: createFx(), daily, date, phase: 'ready', acc: 0, lastTs: 0, leaving: false,
    // First round on this phone: point at the floor to tap until a few people are delivered.
    teach: !storeGet(K.taught, false),
    // For the cheers: the best so far, and what was last seen.
    best: stats().best, seen: { delivered: 0, score: 0 },
  };
  show('game');
  $('#game-title').textContent = daily ? 'Cabaran Harian' : 'Main Bebas';
  $('#tip').classList.remove('off');
  fitCanvas();
  renderHud();
  draw(0);
  const card = h('div');
  card.append(
    daily ? h('p', 'lf-level', 'Cabaran Harian · 07:30 → 08:00') : h('p', 'lf-level', 'Main Bebas'),
    h('h2', null, daily ? 'Kelas pukul 8!' : 'Pagi sibuk'),
    h('p', null, daily
      ? 'Semua orang nak sampai sebelum kelas mula. Satu cubaan sahaja, dan ia bermula bila pintu dibuka.'
      : 'Orang makin ramai setiap minit. Berapa lama anda boleh bertahan?'),
  );
  const btn = h('button', 'btn btn-gold', 'Buka pintu');
  btn.type = 'button';
  btn.addEventListener('click', resume);
  card.append(btn);
  overlay(card);
  btn.focus();
}

/** Cabaran Harian: the score so far is kept on the phone, so a try cut off by closing the app still counts. */
function saveDailyProgress() {
  const s = session;
  if (!s?.daily || s.g.over || s.phase === 'ready') return;
  storeSet(K.daily, { date: s.date, status: 'playing', result: resultOf(s, 'closed') });
}

/**
 * Opening the game with today's Cabaran Harian still marked as playing means it was cut off
 * (the app closed, the page reloaded): it counts as today's try, with the score it had.
 */
function settleClosedDaily() {
  const d = todaysDaily();
  if (d?.status !== 'playing' || session) return;
  record({ ...d.result, date: d.date, daily: true, reason: 'closed' });
  toast('Cabaran Harian yang terhenti tadi telah direkodkan.');
}

function resume() {
  const s = session;
  if (!s || !['ready', 'paused'].includes(s.phase)) return;
  unlockSound();
  const from = s.phase;
  if (from === 'ready') playSound('go');
  s.phase = 'running';
  // Cabaran Harian: opening the doors uses today's one try.
  if (usesDailyTry(s, from)) {
    recordProgress({ date: s.date, status: 'playing' });
    saveDailyProgress();
  }
  s.lastTs = 0;
  s.acc = 0;
  overlay(null);
  clearInterval(saveTimer);
  if (s.daily) saveTimer = setInterval(saveDailyProgress, 2000);
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(loop);
}

function pause() {
  const s = session;
  if (s?.phase !== 'running') return;
  s.phase = 'paused';
  saveDailyProgress();
  playSound('rest');
  const card = h('div');
  // The time and the score are in the bar above: the card has just its title and buttons.
  card.append(h('h2', 'lf-pause-title', 'Rehat'));
  const btn = h('button', 'btn btn-gold', 'Sambung');
  btn.type = 'button';
  btn.addEventListener('click', resume);
  const endBtn = h('button', 'btn btn-ghost', 'Tamatkan & rekod markah');
  endBtn.type = 'button';
  endBtn.addEventListener('click', () => finish('quit'));
  const row = h('div', 'lf-dialog-actions');
  row.append(btn, endBtn);
  card.append(row);
  overlay(card);
}

function overlay(card) {
  $('#overlay').hidden = !card;
  $('#floor-btns').inert = Boolean(card); // a card on top: only its buttons count
  $('#overlay-card').replaceChildren(...(card ? [card] : []));
}

function stopLoop() {
  cancelAnimationFrame(rafId);
  clearInterval(saveTimer);
}

/**
 * Leaving the game screen: a started Cabaran Harian counts as played (one only opened to its
 * card doesn't); Main Bebas is recorded if it has points.
 */
function leaveRound() {
  const s = session;
  if (!s) return;
  // A round that just ended (its result still to show) is kept too.
  if (!s.finished && recordsOnLeave(s)) finish(s.g.over ? s.g.reason : 'quit', { navigate: false });
  stopLoop();
  session = null;
}

/** ‹ during a round: a started Cabaran Harian asks first. */
function quitRound() {
  if (session && dailyUnderWay(session)) {
    pause();
    return askLeaveDaily();
  }
  go('');
}

function askLeaveDaily() {
  const dlg = $('#dlg-leave');
  if (!dlg.open) dlg.showModal();
}

/** Fixed-step loop: the rules always move in steps of DT, whatever the frame rate. */
function loop(ts) {
  const s = session;
  if (!s) return;
  const dt = s.lastTs ? Math.min(ts - s.lastTs, 100) / 1000 : 0;
  s.lastTs = ts;
  if (s.phase === 'running') {
    s.acc += dt;
    while (s.acc >= DT && s.phase === 'running') {
      s.acc -= DT;
      for (const e of step(s.g)) onEvent(e);
    }
    cheer(s);
  }
  renderHud();
  draw(dt);
  if (session === s && s.phase === 'running') rafId = requestAnimationFrame(loop);
}

/**
 * The round's little celebrations: every 25 people delivered in Main Bebas, passing the best
 * score on this phone, and the end of a first-timer's hints.
 */
function cheer(s) {
  const g = s.g;
  const { delivered, score } = s.seen;
  if (g.delivered === delivered && g.score === score) return;
  s.seen = { delivered: g.delivered, score: g.score };
  const L = layout(view);
  const mid = (L.top + L.base) / 2;
  const m = s.daily ? 0 : milestone(delivered, g.delivered);
  if (m) {
    say(s.fx, L.w / 2, mid, `${m} orang!`, '#ffd54a');
    playSound('cheer');
    const chip = $('.lf-count');
    chip.classList.remove('pop');
    void chip.offsetWidth;
    chip.classList.add('pop');
  }
  if (!s.daily && passesBest(s.best, score, g.score)) {
    say(s.fx, L.w / 2, mid + (m ? 30 : 0), 'Rekod baharu!', '#ffd54a');
    if (!m) playSound('cheer');
    appsWargaHaptic('notification', 'success');
  }
  if (s.teach && g.delivered >= TEACH_UNTIL) {
    s.teach = false;
    storeSet(K.taught, true);
  }
}

function onEvent(e) {
  const s = session;
  const L = layout(view);
  const at = (p) => s.fx.pos.get(p.id) ?? { x: L.hallX + 20, y: L.feet(p.from) };
  switch (e.type) {
    case 'arrive':
      playSound('ding');
      break;
    case 'doors':
      playSound('doors');
      break;
    case 'board':
      playSound('board');
      $('#tip').classList.add('off');
      break;
    case 'deliver': {
      const d = at(e.person);
      say(s.fx, d.x, d.y - L.person - 6, `+${e.points}`, '#ffd54a');
      if (Math.random() < 0.25) say(s.fx, d.x + 30, d.y - L.person - 24, pick(THANKS), '#fff');
      leave(s.fx, L, e.person, { angry: false });
      playSound('deliver');
      break;
    }
    case 'angry': {
      const d = at(e.person);
      say(s.fx, Math.min(L.w - 50, d.x + 20), d.y - L.person - 8, pick(HUFF), '#ff8a80');
      leave(s.fx, L, e.person, { angry: true });
      playSound('angry');
      appsWargaHaptic('notification', 'error');
      const lives = $('#lives');
      lives.classList.remove('shake');
      void lives.offsetWidth;
      lives.classList.add('shake');
      break;
    }
    case 'full': {
      const car = layout(view);
      say(s.fx, car.shaftX + car.shaftW / 2, car.feet(s.g.lift.pos) - car.fh, 'Penuh!', '#ff8a80');
      playSound('full');
      break;
    }
    case 'item':
      playSound('item');
      break;
    case 'power': {
      const P = POWERS[e.kind];
      const text = e.kind === 'nyawa' ? (e.bonus ? `Sabar penuh! +${e.bonus}` : '+1 nyawa') : `${P.name}!`;
      say(s.fx, L.shaftX + L.shaftW / 2, L.feet(e.floor) - L.fh - 4, text, '#ffd54a');
      playSound('power');
      appsWargaHaptic('notification', 'success');
      break;
    }
    case 'power-end':
      playSound('powerEnd');
      break;
    case 'over':
      s.phase = 'over';
      if (e.reason === 'time') {
        playSound('bell');
        say(s.fx, L.w / 2, (L.top + L.base) / 2, '08:00 · Kelas mula!', '#ffd54a');
      } else {
        playSound('over');
        say(s.fx, L.w / 2, (L.top + L.base) / 2, 'Semua dah naik tangga…', '#ff8a80');
      }
      appsWargaHaptic('notification', e.reason === 'time' ? 'success' : 'warning');
      // Let the last moment show, then the result.
      setTimeout(() => session === s && finish(e.reason), 1400);
      // Keep drawing the walk-offs until then.
      (function tail(ts0) {
        const tick = (ts) => {
          if (session !== s) return;
          const dt = Math.min(ts - ts0, 100) / 1000;
          ts0 = ts;
          draw(dt);
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      })(performance.now());
      break;
  }
}

/** What the result screen and the board need from a round. */
function resultOf(s, reason) {
  const g = s.g;
  return {
    daily: s.daily,
    date: s.date,
    points: g.score,
    delivered: g.delivered,
    angry: g.angry,
    seconds: Math.max(1, Math.ceil(g.t)),
    clock: clockText(g.t),
    reason,
  };
}

/** Keeps a finished round: stats, today's Cabaran Harian, Arked Warga's progress, the board. */
function record(result) {
  const t = stats();
  const best = result.points > t.best;
  t.played += 1;
  t.best = Math.max(t.best, result.points);
  storeSet(K.stats, t);
  if (result.daily) {
    storeSet(K.daily, { date: result.date, status: 'done', result });
    recordProgress({ date: result.date, status: 'done', won: result.reason === 'time', score: result.points });
  }
  const send = result.daily || result.points > 0;
  lastResult = { ...result, best: best && result.points > 0, submit: { status: send ? 'pending' : 'skipped' } };
  if (send) submitResult(lastResult);
}

function finish(reason, { navigate = true } = {}) {
  const s = session;
  if (!s || s.finished) return;
  s.finished = true;
  if (!s.g.over) end(s.g, reason);
  stopLoop();
  if ($('#dlg-leave').open) $('#dlg-leave').close();
  record(resultOf(s, reason));
  if (navigate) {
    session = null;
    go('tamat', true);
  }
}

// ---------- drawing ----------

function fitCanvas() {
  const stage = $('#stage');
  const w = stage.clientWidth;
  const hgt = stage.clientHeight;
  if (!w || !hgt) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = $('#building');
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(hgt * dpr);
  // The stage fills the screen; the bar and counts above, and the tip below, float over it, so
  // the building fits between them. The tip only turns invisible (.off), so it still measures.
  const box = stage.getBoundingClientRect();
  // Below the counts: room for the powers chip (.lf-power, 30 px), then the roof.
  const top = $('.lf-status').getBoundingClientRect().bottom - box.top + 6 + 30 + 10;
  const bottom = box.bottom - $('#tip').getBoundingClientRect().top + 4;
  view = { w, h: hgt, dpr, top, bottom };
  placeFloorButtons();
}

/** The panel's real buttons go over the drawn ones (scene.js), one a floor. */
function placeFloorButtons() {
  const L = layout(view);
  for (const b of $('#floor-btns').children) {
    const f = Number(b.dataset.floor);
    Object.assign(b.style, {
      left: `${L.ox}px`,
      top: `${L.base - (f + 1) * L.fh}px`,
      width: `${L.panelW}px`,
      height: `${L.fh}px`,
    });
  }
}

/** What a screen reader hears on each floor's button: the floor, who waits, the lift. */
function renderFloorButtons(g) {
  const riding = new Set(g.people.filter((p) => p.state === 'riding').map((p) => p.to));
  const here = g.lift.phase !== 'moving' ? g.lift.at : -1;
  for (const b of $('#floor-btns').children) {
    const f = Number(b.dataset.floor);
    const waiting = g.people.filter((p) => p.state === 'waiting' && p.from === f).length;
    const label = [
      `${FLOORS[f].label}, ${FLOORS[f].name}`,
      waiting ? `${waiting} menunggu` : null,
      riding.has(f) ? 'penumpang nak keluar di sini' : null,
      here === f ? 'lif di sini' : null,
    ].filter(Boolean).join('. ');
    if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
    const pressed = String(g.stops.includes(f));
    if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed);
  }
}

function draw(dt) {
  if (!session) return;
  session.fx.hint = session.teach && session.phase === 'running' ? teachHint(session.g) : -1;
  drawScene($('#building').getContext('2d'), view, session.g, session.fx, performance.now(), dt);
}

function renderHud() {
  const s = session;
  if (!s) return;
  const g = s.g;
  $('#game-sub').textContent = `${fmt(g.score)} mata`;
  $('#delivered').textContent = fmt(g.delivered);
  $('#clock').textContent = clockText(g.t);
  $('#clock-wrap').classList.toggle('soon', s.daily && g.t > DAILY_SECONDS - 30 && !g.over);
  const running = ['laju', 'teh'].filter((k) => powered(g, k)).map((k) => [k, Math.ceil(g.power[k] - g.t)]);
  const chip = $('#power');
  chip.hidden = !running.length;
  const key = running.join(';');
  if (chip.dataset.key !== key) {
    chip.dataset.key = key;
    chip.replaceChildren(...running.map(([k, n]) => withIcons(h('span'), POWERS[k].icon, ` ${n}`)));
    chip.setAttribute('aria-label', running.map(([k, n]) => `${POWERS[k].name} ${n} saat`).join(', '));
  }
  renderFloorButtons(g);
  const lives = $('#lives');
  if (lives.dataset.n !== String(g.lives)) {
    lives.dataset.n = String(g.lives);
    if (lives.children.length !== LIVES) lives.replaceChildren(...Array.from({ length: LIVES }, () => icon('heart')));
    [...lives.children].forEach((el, i) => el.classList.toggle('lost', i >= g.lives));
    lives.setAttribute('aria-label', `Kesabaran: ${g.lives} daripada ${LIVES}`);
  }
}

// ---------- controls ----------

function tapFloor(floor) {
  const s = session;
  if (!s || s.g.over) return;
  unlockSound();
  if (s.phase === 'ready') resume();
  if (s.phase !== 'running') return;
  const what = tap(s.g, floor);
  if (what === 'none') return;
  ripple(s.fx, floor);
  playSound(what === 'cancel' ? 'cancel' : 'tap');
  appsWargaHaptic('selection');
}

function initStage() {
  // Real buttons for the drawn panel, top floor first as on screen, for screen readers and
  // keyboards. Taps pass through them (pointer-events: none) to the stage below.
  $('#floor-btns').replaceChildren(...FLOORS.map((_, f) => TOP - f).map((f) => {
    const b = h('button', null);
    b.type = 'button';
    b.dataset.floor = String(f);
    b.setAttribute('aria-label', `${FLOORS[f].label}, ${FLOORS[f].name}`);
    b.addEventListener('click', () => tapFloor(f));
    return b;
  }));
  $('#stage').addEventListener('pointerdown', (e) => {
    if (e.target.closest('.lf-overlay')) return;
    e.preventDefault();
    const rect = $('#building').getBoundingClientRect();
    const floor = floorAt(layout(view), e.clientY - rect.top);
    if (floor >= 0) tapFloor(floor);
  });
}

function onKey(e) {
  if (document.body.dataset.screen !== 'game' || !session || document.querySelector('dialog[open]')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toUpperCase();
  const floor = k === 'G' ? 0 : /^[0-9]$/.test(k) ? Number(k) : -1;
  if (floor >= 0 && floor <= TOP) {
    e.preventDefault();
    tapFloor(floor);
  } else if (k === 'P' || k === 'ESCAPE') {
    e.preventDefault();
    if (session.phase === 'running') pause();
    else if (session.phase === 'paused') resume();
  }
}

// ---------- result ----------

const REASON = {
  time: 'Pukul 8:00, kelas bermula!',
  lives: 'Lima orang dah naik tangga. Kesabaran habis!',
  quit: 'Anda berhenti sebelum tamat.',
  closed: 'Permainan ditutup sebelum tamat. Cubaan hari ini dikira dengan markah setakat itu.',
};

function renderResult() {
  const r = lastResult;
  show('result');
  const good = r.reason === 'time';
  // Drawn, not emoji: a trophy for a perfect morning, a red face when patience ran out, else
  // the game's own lift.
  const badge = good && r.angry === 0 ? icon('trophy') : r.reason === 'lives' ? icon('angry') : h('img', 'res-lift');
  if (badge.tagName === 'IMG') Object.assign(badge, { src: 'icon.svg', alt: '', width: 64, height: 64 });
  $('#res-badge').replaceChildren(badge);
  $('#res-title').textContent = r.daily ? (good ? 'Sempat ke Kelas!' : 'Cabaran Harian') : r.reason === 'lives' ? 'Kesabaran Habis!' : 'Tamat!';
  $('#res-mode').textContent = `${r.daily ? 'Cabaran Harian' : 'Main Bebas'} · ${REASON[r.reason] ?? ''}`;
  $('#res-delivered').textContent = fmt(r.delivered);
  $('#res-angry').textContent = fmt(r.angry);
  $('#res-score').textContent = fmt(r.points);
  // A new record on a gold tag of its own; how long it lasted on the line under it.
  const extra = [];
  if (r.best) extra.push(h('span', 'res-best', 'Rekod peribadi baharu!'));
  if (!r.daily) extra.push(h('span', null, `Bertahan hingga ${r.clock} (${formatTime(r.seconds)})`));
  else if (good && r.angry === 0) extra.push(h('span', null, 'Tiada siapa naik tangga. Hebat!'));
  $('#res-extra').replaceChildren(...extra);
  $('#res-again').textContent = r.daily ? 'Main Bebas' : 'Main Lagi';
  renderSubmit();
}

function renderSubmit() {
  if (document.body.dataset.screen !== 'result' || !lastResult) return;
  const r = lastResult;
  const box = $('#res-submit');
  box.replaceChildren();
  box.className = 'res-submit';
  const msg = (text, cls) => {
    box.append(h('span', null, text));
    if (cls) box.classList.add(cls);
  };
  switch (r.submit.status) {
    case 'saved':
      return msg('Cubaan hari ini sudah direkodkan. Cabaran baharu esok!');
    case 'skipped':
      return msg('Hantar sekurang-kurangnya seorang untuk direkodkan.');
    case 'offline':
      return msg('Papan markah belum dikonfigurasi.');
    case 'pending':
    case 'sending':
      return msg('Menghantar markah…', 'busy');
    case 'done':
      return msg('Markah direkodkan.', 'ok');
    case 'dup':
      return msg('Markah Cabaran Harian anda sudah direkodkan hari ini.', 'ok');
    case 'error': {
      msg(`Gagal menghantar: ${r.submit.msg}`, 'err');
      const retry = h('button', 'btn btn-link', 'Cuba semula');
      retry.type = 'button';
      retry.addEventListener('click', () => submitResult(r));
      box.append(retry);
    }
  }
}

async function submitResult(r) {
  const profile = loadProfile();
  if (!lb.boardsConfigured() || !profile) {
    r.submit = { status: 'offline' };
    return renderSubmit();
  }
  r.submit = { status: 'sending' };
  renderSubmit();
  try {
    // Cabaran Harian goes with the daily mark and its own day, so the database takes only one a
    // player a day (game contract: arked_record's p_daily).
    await lb.recordRound({ game: GAME_ID, profile, points: r.points, seconds: r.seconds, daily: Boolean(r.daily), date: (r.daily && r.date) || todayKL() });
    r.submit = { status: 'done' };
  } catch (err) {
    // Already recorded today (another phone, or a lost record on this one): that counts as sent.
    r.submit = err.code === '23505' ? { status: 'dup' } : { status: 'error', msg: err.message };
  }
  renderSubmit();
}

async function shareResult() {
  const r = lastResult;
  const head = r.daily ? `${TITLE} · Cabaran Harian ${r.date ?? ''}`.trim() : `${TITLE} · Main Bebas`;
  const text = `${head}\n🛗 ${fmt(r.delivered)} orang dihantar · 😤 ${fmt(r.angry)} naik tangga\n${fmt(r.points)} mata`;
  const url = shareUrl();
  const viaApp = await appsWargaShare({ text, url, title: TITLE });
  if (viaApp) return;
  try {
    if (navigator.share) return await navigator.share({ text, url, title: TITLE });
  } catch (e) {
    if (e?.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast('Disalin ke papan klip');
  } catch {
    toast('Tidak dapat berkongsi');
  }
}

// ---------- leaderboard ----------

function openBoard() {
  show('board');
  board.open(); // shared/board.js: always opens on Hari Ini
}

// ---------- wiring ----------

function init() {
  initFromArked();
  initTouchButtons();
  initAppsWarga();
  initProfile();
  settleClosedDaily();

  $('#btn-help').addEventListener('click', () => $('#dlg-help').showModal());
  $('#help-close').addEventListener('click', () => $('#dlg-help').close());
  $('#btn-close-app').addEventListener('click', closeMiniApp);
  $('#btn-hub').addEventListener('click', backToArked);
  $('#btn-version').addEventListener('click', () => {
    $('#btn-version').disabled = true;
    toast('Memuat semula…');
    hardReload();
  });
  $('#set-sound').addEventListener('click', () => {
    storeSet(K.settings, { ...settings(), sound: !settings().sound });
    renderSound();
    appsWargaHaptic('selection');
    unlockSound();
    playSound('ding');
  });
  $('#btn-daily').addEventListener('click', () => go('harian'));
  $('#btn-free').addEventListener('click', () => go('bebas'));
  $('#btn-board').addEventListener('click', () => go('papan'));

  $('#btn-quit').addEventListener('click', quitRound);
  $('#btn-pause').addEventListener('click', () => (session?.phase === 'running' ? pause() : resume()));
  $('#leave-stay').addEventListener('click', () => $('#dlg-leave').close());
  $('#leave-go').addEventListener('click', () => {
    $('#dlg-leave').close();
    if (!session) return;
    session.leaving = true;
    go('');
  });
  // The drawn icons in the page (<i data-icon="…">), instead of emoji.
  for (const el of document.querySelectorAll('i[data-icon]')) el.replaceWith(icon(el.dataset.icon));
  initStage();
  document.addEventListener('keydown', onKey);

  $('#res-again').addEventListener('click', () => go('bebas', true));
  $('#res-share').addEventListener('click', shareResult);
  $('#res-board').addEventListener('click', () => go('papan'));
  $('#res-home').addEventListener('click', () => go(''));
  $('#btn-board-back').addEventListener('click', () => go(''));

  // Pause when the player looks away: the page is hidden, or AppsWarga goes to the background.
  document.addEventListener('visibilitychange', () => document.hidden && pause());
  window.addEventListener('appswargaDeactivated', pause);
  window.addEventListener('blur', pause);
  // A phone turned sideways: lif.css covers the game with "Pusing telefon", so stop the clock.
  const sideways = matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
  sideways.addEventListener('change', () => sideways.matches && pause());
  window.addEventListener('pagehide', saveDailyProgress);
  new ResizeObserver(() => {
    if (document.body.dataset.screen === 'game' && session) {
      fitCanvas();
      draw(0);
    }
  }).observe($('#stage'));

  if (new URLSearchParams(location.search).has('debug')) {
    window.__lf = { get session() { return session; }, tap: tapFloor, FLOORS, CAPACITY, load };
  }

  window.addEventListener('hashchange', route);
  route();
  requestAnimationFrame(() => notifyAppReady());
}

init();
