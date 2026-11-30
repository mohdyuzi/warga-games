// Uji Minda: screens, Cabaran Harian and Main Bebas, the 20-question test (memorise, then
// answer: choices, pictures, typed answers, squares, Simon and search), the result with the IQ
// estimate and radar chart, and the board.
import { TOTAL, SECONDS, MIN_ANSWER_S, makeTest, dailySeed, answerOf, score } from './rules.js';
import { DOMAINS, DOMAIN_SHORT, esc, range } from './bank.js';
import { setMuted, unlockSound, play as playSound } from './sound.js';
import { initAppsWarga, appsWargaHaptic, appsWargaShare, closeMiniApp, notifyAppReady } from '../../shared/appswarga.js';
import { initTouchButtons } from '../../shared/touch-buttons.js';
import { initFromArked, backToArked, shareUrl } from '../../shared/arked-link.js';
import { initProfile, loadProfile, withProfile } from '../../shared/profile.js';
import { gameKey, readShared, writeShared } from '../../shared/shared-store.js';
import { todayKL, randomSeed } from '../../shared/rng.js';
import { icon } from '../../shared/icons.js';
import * as lb from '../../shared/leaderboard.js';
import { createBoard } from '../../shared/board.js';
import { hardReload } from '../../shared/reload.js';

const GAME_ID = 'uji-minda';
const TITLE = 'Uji Minda';
const board = createBoard({ game: GAME_ID }); // Papan Markah (shared/board.js)
const PROGRESS_KEY = gameKey(GAME_ID);
const SCREENS = ['home', 'game', 'result', 'board'];
const K = { stats: 'uji-minda.stats', settings: 'uji-minda.settings', daily: 'uji-minda.daily', seenHelp: 'uji-minda.seenHelp' };
const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const $ = (sel) => document.querySelector(sel);
const number = (n) => Number(n).toLocaleString('ms-MY');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function storeGet(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function storeSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* unavailable */ } }

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

const settings = () => ({ sound: true, ...storeGet(K.settings, {}) });
const stats = () => ({ played: 0, best: 0, ...storeGet(K.stats, {}) });
const todaysDaily = () => { const d = storeGet(K.daily, null); return d?.date === todayKL() ? d : null; };

/**
 * session: { daily, date, questions, answers, index, phase: 'ready'|'memorise'|'answer'|'over',
 * startedAt, endsAt, clock, token, unlockAt, picks, leaving } — null when no test is open.
 */
let session = null;
let lastResult = null;

// ---------- routing (as in the other games: no game entry is left under home) ----------

function show(name) {
  for (const s of SCREENS) $(`#screen-${s}`).hidden = s !== name;
  document.body.dataset.screen = name;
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

/** A test under way: leaving it ends it (and records it), so ask first. */
const underWay = () => Boolean(session && session.phase !== 'ready' && session.phase !== 'over');

function route() {
  const name = location.hash.replace(/^#\/?/, '');
  if (name === 'harian' || name === 'bebas') {
    if (session) return show('game');
    return withProfile(name === 'harian' ? startDaily : startFree);
  }
  // The phone's Back during a test: stay, and ask first.
  if (underWay() && !session.leaving) {
    history.pushState({ up: true }, '', session.daily ? '#/harian' : '#/bebas');
    return askLeave();
  }
  dropTest();
  if (name === 'tamat' && lastResult) return renderResult();
  if (name === 'papan') return openBoard();
  renderHome();
}

// ---------- home ----------

function renderSettings() {
  const s = settings();
  setMuted(!s.sound);
  $('#set-sound').setAttribute('aria-checked', String(s.sound));
  $('#set-sound-hint').textContent = s.sound ? 'Kesan bunyi' : 'Senyap';
}

function renderHome() {
  show('home');
  renderSettings();
  $('#daily-date').textContent = new Intl.DateTimeFormat('ms-MY', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  const d = todaysDaily();
  const done = d?.status === 'done';
  $('#daily-status').textContent = done
    ? `Selesai: IQ ${d.result.iq}, ${d.result.correct}/${TOTAL} betul. Cabaran baharu esok!`
    : 'Soalan sama untuk semua pemain. Satu cubaan sehari.';
  $('#btn-daily').textContent = done ? 'Keputusan' : 'Main';
}

/** Tells Arked Warga what was played (arked.game.uji-minda): when, and today's Cabaran Harian. */
function recordProgress(daily) {
  const prev = readShared(PROGRESS_KEY);
  const keep = prev?.daily?.date === todayKL() ? prev.daily : null;
  writeShared(PROGRESS_KEY, { lastPlayedAt: Date.now(), daily: daily === undefined ? keep : daily });
}

// ---------- the test ----------

function startDaily() {
  const d = todaysDaily();
  if (d?.status === 'done') {
    lastResult = { ...d.result, submit: { status: 'saved' } };
    return go('tamat', { replace: true });
  }
  const date = todayKL();
  openTest({ daily: true, date, seed: dailySeed(date) });
}

function startFree() {
  recordProgress();
  openTest({ daily: false, date: null, seed: randomSeed() });
}

/** The test's start card: nothing is used or timed until Mula. */
function openTest({ daily, date, seed }) {
  dropTest();
  session = {
    daily, date, questions: makeTest(seed), answers: Array(TOTAL).fill(null), index: 0, phase: 'ready',
    startedAt: 0, endsAt: 0, clock: 0, token: 0, unlockAt: 0, picks: [], leaving: false,
  };
  show('game');
  $('#game-title').textContent = daily ? 'Cabaran Harian' : TITLE;
  $('#game-domain').textContent = daily ? 'Satu cubaan hari ini' : 'Main Bebas';
  $('#timer-text').textContent = clock(SECONDS);
  $('#timer').classList.remove('warn');
  $('#progress').style.width = '0%';
  $('#q-foot').hidden = true;
  const body = $('#q-body');
  body.innerHTML = `
    <div class="um-start">
      <span class="tag ${daily ? 'tag-gold' : ''}">${daily ? 'Cabaran Harian' : 'Main Bebas'}</span>
      <h2>Sedia?</h2>
      <p>${TOTAL} soalan, ${SECONDS / 60} minit. Masa bermula sebaik anda tekan <b>Mula</b>.${daily ? ' Satu cubaan sahaja hari ini.' : ''}</p>
      <ul class="um-start-tips">
        <li>Soalan memori hilang selepas beberapa saat: hafal dahulu.</li>
        <li>Markah dan anggaran IQ ditunjukkan di hujung.</li>
      </ul>
      <button type="button" class="btn btn-primary btn-wide" id="btn-begin">Mula</button>
    </div>`;
  $('#btn-begin').addEventListener('click', begin);
  $('#btn-begin').focus();
}

function begin() {
  const s = session;
  if (!s || s.phase !== 'ready') return;
  unlockSound();
  s.startedAt = Date.now();
  s.endsAt = s.startedAt + SECONDS * 1000;
  s.phase = 'answer';
  // Cabaran Harian: Mula uses today's one try.
  if (s.daily) {
    recordProgress({ date: s.date, status: 'playing' });
    saveDaily();
  }
  $('#q-foot').hidden = false;
  s.clock = setInterval(tick, 250);
  tick();
  // A word to remember first, if the test asks for it near the end.
  const recall = s.questions.find((q) => q.remember);
  if (recall) showRemember(recall.remember);
  else showQuestion(0);
}

const secondsLeft = (s = session) => Math.max(0, (s.endsAt - Date.now()) / 1000);

let lastWarn = -1;
function tick() {
  const s = session;
  if (!s || s.phase === 'ready' || s.phase === 'over') return;
  const left = Math.ceil(secondsLeft(s));
  $('#timer-text').textContent = clock(left);
  $('#timer').classList.toggle('warn', left <= 60);
  if (left <= 60 && left % 15 === 0 && left !== lastWarn && left > 0) {
    lastWarn = left;
    playSound('tick');
  }
  if (left <= 0) finish('time');
}

const REMEMBER_SECONDS = 5;

/** Before the first question: a word to keep in mind until question 19 or 20. */
function showRemember(word) {
  const s = session;
  s.phase = 'remember';
  const token = ++s.token;
  let left = REMEMBER_SECONDS;
  $('#q-body').innerHTML = `
    <h2 class="um-question">Ingat perkataan ini</h2>
    <div class="um-card um-memo"><div class="um-remember">${esc(word)}</div></div>
    <p class="um-countdown" id="stim-left">Anda akan ditanya sebelum ujian tamat · <b>${left} saat</b></p>`;
  announce(`Ingat perkataan ini: ${word}. Anda akan ditanya sebelum ujian tamat.`);
  playSound('show');
  const timer = setInterval(() => {
    if (session !== s || s.token !== token) return clearInterval(timer);
    left -= 1;
    const el = $('#stim-left');
    if (el && left > 0) el.innerHTML = `Anda akan ditanya sebelum ujian tamat · <b>${left} saat</b>`;
  }, 1000);
  setTimeout(() => {
    clearInterval(timer);
    if (session === s && s.token === token && s.phase === 'remember') showQuestion(0);
  }, REMEMBER_SECONDS * 1000);
}

function showQuestion(i) {
  const s = session;
  s.index = i;
  s.picks = [];
  const token = ++s.token;
  const q = s.questions[i];
  $('#q-now').textContent = String(i + 1);
  $('#game-domain').textContent = q.domainName;
  $('#progress').style.width = `${((i + 1) / TOTAL) * 100}%`;
  $('#q-body').scrollTop = 0;
  if (q.stim === undefined) return answerPhase();
  // Memorise first: the picture (or Simon's flashes), then it's gone.
  s.phase = 'memorise';
  let left = Math.ceil(q.seconds);
  $('#q-body').innerHTML = `
    <h2 class="um-question">Hafal paparan ini</h2>
    <div class="um-card um-memo" id="stim">${q.sequence ? simonPad(-1) : q.stim}</div>
    <p class="um-countdown" id="stim-left">Hilang dalam <b>${left} saat</b></p>`;
  announce(`Soalan ${i + 1}: hafal paparan ini.`);
  playSound('show');
  if (q.sequence) flashSimon(q.sequence, token);
  const timer = setInterval(() => {
    if (session !== s || s.token !== token) return clearInterval(timer);
    left -= 1;
    const el = $('#stim-left');
    if (el && left > 0) el.innerHTML = `Hilang dalam <b>${left} saat</b>`;
  }, 1000);
  setTimeout(() => {
    clearInterval(timer);
    if (session === s && s.token === token && s.phase === 'memorise') answerPhase();
  }, q.seconds * 1000);
}

/** Simon's 2×2 pad of 1–4, with `lit` (1–4) lit up. */
const simonPad = (lit) => `<div class="um-simon">${range(4).map((j) => `<span class="${lit === j + 1 ? 'lit' : ''}">${j + 1}</span>`).join('')}</div>`;

function flashSimon(seq, token) {
  const s = session;
  seq.forEach((n, k) => {
    setTimeout(() => {
      if (session !== s || s.token !== token) return;
      const box = $('#stim');
      if (!box) return;
      box.innerHTML = simonPad(n);
      playSound('flash', n);
      setTimeout(() => { if (session === s && s.token === token && $('#stim')) $('#stim').innerHTML = simonPad(-1); }, 520);
    }, 500 + k * 800);
  });
}

/** The question and its way of answering. Answers unlock after MIN_ANSWER_S. */
function answerPhase() {
  const s = session;
  const q = s.questions[s.index];
  s.phase = 'answer';
  s.picks = [];
  s.unlockAt = performance.now() + MIN_ANSWER_S * 1000;
  // The domain is in the bar above, so no tag here.
  let html = `<h2 class="um-question">${q.text}</h2>`;
  if (q.seq) html += `<div class="um-seq">${q.seq}</div>`;
  if (q.visual) html += `<div class="um-card">${q.visual}</div>`;
  if (q.kind === 'choice') {
    // Pictures in a 2×2 grid; short words or numbers in two columns too; anything longer (or a
    // row of shapes) one a line.
    // Tiles (say, a cube's faces A–F): one row of boxes, without the A–E badges.
    const short = !q.pictures && q.options.every((o) => !o.html.includes('<svg') && o.html.replace(/<[^>]+>/g, '').length <= 12);
    const layout = q.tiles ? 'tiles' : q.pictures ? 'pics' : short ? 'two' : '';
    html += `<div class="um-opts ${layout}" role="group" aria-label="Pilihan jawapan">${q.options.map((o, k) =>
      `<button type="button" class="um-opt" data-pick="${k}" aria-label="${q.tiles ? o.key : `Pilihan ${LETTERS[k]}`}">${q.tiles ? '' : `<span class="um-letter" aria-hidden="true">${LETTERS[k]}</span>`}<span class="um-opt-body">${o.html}</span></button>`).join('')}</div>`;
  } else if (q.kind === 'input') {
    html += `<form class="um-input" id="input-form">
      <input id="input-answer" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="${q.inputMode ?? 'text'}" enterkeyhint="done" placeholder="Taip di sini" aria-label="Jawapan">
      <button type="submit" class="btn btn-primary">Sahkan</button></form>`;
  } else if (q.kind === 'search') {
    html += `<div class="um-cells search" style="--n:${q.search}">${range(q.search * q.search).map((i) =>
      `<button type="button" class="um-cell" data-cell="${i}" aria-label="${i === q.target ? q.look.targetLabel : q.look.otherLabel}">${i === q.target ? q.look.target : q.look.other}</button>`).join('')}</div>`;
  } else {
    const n = q.kind === 'cells' ? q.cells : 2;
    html += `<div class="um-cells ${q.kind}" style="--n:${n}">${range(n * n).map((i) =>
      `<button type="button" class="um-cell" data-cell="${i}" aria-pressed="false" aria-label="${q.kind === 'sequence' ? i + 1 : `Petak ${i + 1}`}">${q.kind === 'sequence' ? i + 1 : ''}</button>`).join('')}</div>
      <p class="um-picks" id="picks">${q.kind === 'sequence' ? 'Urutan: —' : `0 / ${q.limit} dipilih`}</p>
      <div class="um-cell-actions"><button type="button" class="btn btn-ghost" id="picks-reset">Semula</button><button type="button" class="btn btn-primary" id="picks-ok" disabled>Sahkan</button></div>`;
  }
  $('#q-body').innerHTML = html;
  announce(`Soalan ${s.index + 1} daripada ${TOTAL}, ${q.domainName}. ${$('#q-body .um-question').textContent}`);
  $('#input-answer')?.focus();
}

/** Clicks inside the question: choices, squares, and the input form. */
function onBodyClick(e) {
  const s = session;
  if (!s || s.phase !== 'answer') return;
  const q = s.questions[s.index];
  const opt = e.target.closest('[data-pick]');
  if (opt) return choose(Number(opt.dataset.pick));
  const cell = e.target.closest('[data-cell]');
  if (cell) return pressCell(Number(cell.dataset.cell));
  if (e.target.closest('#picks-reset')) return answerPhase();
  if (e.target.closest('#picks-ok')) {
    const need = q.kind === 'sequence' ? q.sequence.length : q.limit;
    if (s.picks.length === need) submit(q.kind === 'sequence' ? s.picks : s.picks);
  }
}

function choose(k) {
  const s = session;
  const q = s.questions[s.index];
  if (q.kind !== 'choice' || !q.options[k] || performance.now() < s.unlockAt) return;
  for (const b of document.querySelectorAll('.um-opt')) b.classList.toggle('selected', Number(b.dataset.pick) === k);
  submit(q.options[k].key, 180);
}

function pressCell(i) {
  const s = session;
  const q = s.questions[s.index];
  if (performance.now() < s.unlockAt) return;
  if (q.kind === 'search') return submit(i);
  const btn = document.querySelector(`[data-cell="${i}"]`);
  if (q.kind === 'sequence') {
    if (s.picks.length >= q.sequence.length) return;
    s.picks.push(i + 1);
    btn.classList.add('flash');
    setTimeout(() => btn.classList.remove('flash'), 180);
    playSound('flash', i + 1);
    $('#picks').textContent = `Urutan: ${s.picks.join(' → ')}`;
    $('#picks-ok').disabled = s.picks.length !== q.sequence.length;
    return;
  }
  if (s.picks.includes(i)) s.picks = s.picks.filter((x) => x !== i);
  else if (s.picks.length < q.limit) s.picks.push(i);
  btn.setAttribute('aria-pressed', String(s.picks.includes(i)));
  $('#picks').textContent = `${s.picks.length} / ${q.limit} dipilih`;
  $('#picks-ok').disabled = s.picks.length !== q.limit;
  playSound('tap');
}

function onInputSubmit(e) {
  if (e.target.id !== 'input-form') return;
  e.preventDefault();
  const s = session;
  const value = $('#input-answer')?.value ?? '';
  if (!s || s.phase !== 'answer' || !value.trim() || performance.now() < s.unlockAt) return;
  submit(value);
}

/** Keeps the answer and moves on (after `delay` ms, to show the choice). */
function submit(given, delay = 0) {
  const s = session;
  if (!s || s.phase !== 'answer') return;
  const q = s.questions[s.index];
  s.answers[s.index] = answerOf(q, given);
  s.phase = 'next';
  unlockSound();
  playSound('tap');
  appsWargaHaptic('selection');
  saveDaily();
  setTimeout(() => session === s && next(), delay);
}

function next() {
  const s = session;
  if (s.index < TOTAL - 1) showQuestion(s.index + 1);
  else finish('all');
}

function skip() {
  const s = session;
  if (!underWay()) return;
  // Langkau on the word to remember: on to the first question (the word stays to be asked).
  if (s.phase === 'remember') return showQuestion(0);
  s.answers[s.index] = null;
  s.phase = 'next';
  next();
}

function announce(text) {
  $('#sr').textContent = text;
}

// ---------- leaving, ending ----------

function askLeave() {
  const s = session;
  const answered = s.answers.filter((a) => a != null).length;
  $('#leave-title').textContent = s.daily ? 'Tamatkan Cabaran Harian?' : 'Tamatkan ujian?';
  $('#leave-text').textContent = s.daily
    ? `Anda hanya ada satu cubaan hari ini. Jika tamat sekarang, cubaan ini dikira dengan ${answered} jawapan setakat ini.`
    : `Anda telah menjawab ${answered} daripada ${TOTAL} soalan. Tamatkan dan kira markah sekarang?`;
  const dlg = $('#dlg-leave');
  if (!dlg.open) dlg.showModal();
}

/** ‹ during a test: on its start card, just go; under way, ask first. */
function quitTest() {
  if (underWay()) return askLeave();
  go('');
}

function dropTest() {
  if (!session) return;
  clearInterval(session.clock);
  session.token += 1;
  session = null;
}

/** Cabaran Harian so far, kept on the phone in case the app is closed mid-test (then it counts). */
function saveDaily() {
  const s = session;
  if (!s?.daily || !underWay()) return;
  storeSet(K.daily, { date: s.date, status: 'playing', result: resultOf(s, 'closed') });
}

/**
 * Opening the game with today's Cabaran Harian still marked as playing means it was cut off
 * (the app closed, the page reloaded): it counts as today's try, with the answers it had.
 */
function settleClosedDaily() {
  const d = todaysDaily();
  if (d?.status !== 'playing' || session) return;
  record({ ...d.result, reason: 'closed' });
  toast('Cabaran Harian yang terhenti tadi telah direkodkan.');
}

const REASON = {
  all: 'Semua soalan dijawab.',
  time: 'Masa tamat!',
  quit: 'Anda menamatkan ujian lebih awal.',
  closed: 'Ujian ditutup sebelum tamat. Cubaan hari ini dikira dengan jawapan setakat itu.',
};

/** What the result screen, the board and the phone keep from a test. */
function resultOf(s, reason) {
  const left = s.endsAt ? secondsLeft(s) : SECONDS;
  const sc = score(s.questions, s.answers, left);
  const seconds = Math.min(SECONDS, Math.max(1, Math.ceil((Date.now() - s.startedAt) / 1000)));
  return {
    ...sc,
    daily: s.daily,
    date: s.date,
    reason,
    seconds,
  };
}

/** Keeps a finished test: stats, today's Cabaran Harian, Arked Warga's progress, the board. */
function record(result) {
  lastResult = { ...result, submit: { status: 'pending' } };
  const t = stats();
  const best = result.points > t.best;
  t.played += 1;
  t.best = Math.max(t.best, result.points);
  storeSet(K.stats, t);
  lastResult.best = best && t.played > 1;
  if (result.daily) {
    storeSet(K.daily, { date: result.date, status: 'done', result });
    recordProgress({ date: result.date, status: 'done', won: result.reason === 'all', score: result.points });
  }
  submitResult(lastResult);
}

function finish(reason) {
  const s = session;
  if (!s || s.phase === 'over') return;
  clearInterval(s.clock);
  s.phase = 'over';
  s.leaving = true;
  if ($('#dlg-leave').open) $('#dlg-leave').close();
  record(resultOf(s, reason));
  playSound('done');
  appsWargaHaptic('notification', 'success');
  dropTest();
  go('tamat', { replace: true });
}

// ---------- result ----------

/** The 8-domain radar chart, drawn in the theme's colours (CSS classes in uji-minda.css). */
function radar(byDomain) {
  const pt = (i, r) => [150 + 82 * r * Math.sin((i * Math.PI) / 4), 115 - 82 * r * Math.cos((i * Math.PI) / 4)].map((v) => v.toFixed(1)).join(',');
  const probs = byDomain.map((d) => (d.total ? d.right / d.total : 0));
  return `<svg viewBox="0 0 300 230" role="img" aria-label="Carta radar 8 domain">
    ${[0.25, 0.5, 0.75, 1].map((k) => `<polygon class="r-grid" points="${range(8).map((i) => pt(i, k)).join(' ')}"/>`).join('')}
    ${range(8).map((i) => `<line class="r-grid" x1="150" y1="115" x2="${pt(i, 1).split(',')[0]}" y2="${pt(i, 1).split(',')[1]}"/>`).join('')}
    <polygon class="r-area" points="${probs.map((p, i) => pt(i, Math.max(0.06, p))).join(' ')}"/>
    ${range(8).map((i) => { const [x, y] = pt(i, 1.24).split(','); return `<text class="r-label" x="${x}" y="${y}">${DOMAIN_SHORT[i]}</text>`; }).join('')}
  </svg>`;
}

function renderResult() {
  const r = lastResult;
  show('result');
  const profile = loadProfile();
  $('#res-mode').textContent = r.daily ? 'Cabaran Harian' : 'Main Bebas';
  $('#res-name').textContent = profile?.nickname ?? 'Pemain';
  $('#res-campus').textContent = profile?.campus ?? '';
  $('#res-iq').textContent = String(r.iq);
  $('#res-rank').textContent = r.rank;
  $('#res-pct').textContent = r.percentile;
  $('#res-correct').textContent = `${r.correct}/${TOTAL}`;
  $('#res-points').textContent = number(r.points);
  $('#res-time').textContent = clock(r.seconds);
  $('#res-reason').textContent = `${REASON[r.reason] ?? ''}${r.best ? ' Markah terbaik anda!' : ''}`;
  $('#res-radar').innerHTML = radar(r.byDomain);
  $('#res-bars').innerHTML = DOMAINS.map((name, i) => {
    const d = r.byDomain[i];
    const pct = d.total ? Math.round((d.right / d.total) * 100) : 0;
    return `<div class="um-bar"><div><span>${esc(name)}</span><b>${d.right}/${d.total}</b></div><i><u style="width:${pct}%"></u></i></div>`;
  }).join('');
  $('#res-again').textContent = r.daily ? 'Main Bebas' : 'Main Lagi';
  for (const el of document.querySelectorAll('#screen-result i[data-icon]')) el.replaceWith(icon(el.dataset.icon));
  renderSubmit();
}


function renderSubmit() {
  if (!lastResult || document.body.dataset.screen !== 'result') return;
  const r = lastResult;
  const box = $('#res-submit');
  box.replaceChildren();
  box.className = 'res-submit';
  const st = r.submit?.status ?? 'done';
  box.textContent = st === 'offline' ? 'Papan markah belum dikonfigurasi. Markah disimpan dalam peranti ini sahaja.'
    : st === 'sending' || st === 'pending' ? 'Menghantar markah…'
      : st === 'done' ? 'Markah direkodkan.'
        : st === 'dup' ? 'Markah Cabaran Harian anda sudah direkodkan hari ini.'
          : st === 'saved' ? 'Keputusan Cabaran Harian anda hari ini.'
            : `Gagal menghantar: ${r.submit.message}`;
  if (st === 'done' || st === 'dup') box.classList.add('ok');
  if (st === 'error') {
    box.classList.add('err');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-link';
    retry.textContent = 'Cuba semula';
    retry.addEventListener('click', () => submitResult(r));
    box.append(retry);
  }
}

async function submitResult(r) {
  if (r.sending) return;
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
    // Already recorded today (another phone, or a lost record on this one): that counts as sent.
    r.submit = err.code === '23505' ? { status: 'dup' }
      : { status: 'error', message: err.code === '54000' ? 'Terlalu cepat. Tunggu sebentar.' : err.message };
  } finally {
    r.sending = false;
    if (lastResult === r) renderSubmit();
  }
}

async function shareResult() {
  const r = lastResult;
  const head = r.daily ? `${TITLE} · Cabaran Harian ${r.date ?? ''}`.trim() : TITLE;
  const text = `${head}\nAnggaran IQ ${r.iq} (${r.rank})\n${r.correct}/${TOTAL} betul · ${number(r.points)} mata · ${clock(r.seconds)}`;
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

function openBoard() { show('board'); board.open(); } // shared/board.js: always opens on Hari Ini

// ---------- wiring ----------

function init() {
  initFromArked();
  initTouchButtons();
  initAppsWarga();
  initProfile();
  for (const el of document.querySelectorAll('i[data-icon]')) el.replaceWith(icon(el.dataset.icon));
  const help = () => $('#dlg-help').showModal();
  $('#btn-help').addEventListener('click', help);
  $('#help-close').addEventListener('click', () => $('#dlg-help').close());
  $('#btn-hub').addEventListener('click', backToArked);
  $('#btn-close-app').addEventListener('click', closeMiniApp);
  $('#btn-version').addEventListener('click', () => { $('#btn-version').disabled = true; toast('Memuat semula…'); hardReload(); });
  $('#set-sound').addEventListener('click', () => {
    storeSet(K.settings, { ...settings(), sound: !settings().sound });
    renderSettings();
    appsWargaHaptic('selection');
    unlockSound();
    playSound('tap');
  });
  $('#btn-daily').addEventListener('click', () => go('harian'));
  $('#btn-free').addEventListener('click', () => go('bebas'));
  $('#btn-board').addEventListener('click', () => go('papan'));
  $('#btn-quit').addEventListener('click', quitTest);
  $('#btn-skip').addEventListener('click', skip);
  $('#btn-finish').addEventListener('click', () => underWay() && askLeave());
  $('#leave-stay').addEventListener('click', () => $('#dlg-leave').close());
  $('#leave-go').addEventListener('click', () => finish('quit'));
  $('#q-body').addEventListener('click', onBodyClick);
  $('#q-body').addEventListener('submit', onInputSubmit);
  $('#res-home').addEventListener('click', () => go(''));
  $('#res-again').addEventListener('click', () => go('bebas', { replace: true }));
  $('#res-share').addEventListener('click', shareResult);
  $('#res-board').addEventListener('click', () => go('papan'));
  $('#btn-board-back').addEventListener('click', () => go(''));
  // 1–5 or A–E pick a choice.
  document.addEventListener('keydown', (e) => {
    if (document.body.dataset.screen !== 'game' || !session || document.querySelector('dialog[open]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return;
    const k = ['1', '2', '3', '4', '5'].includes(e.key) ? Number(e.key) - 1 : LETTERS.indexOf(e.key.toUpperCase());
    if (k >= 0 && session.phase === 'answer') {
      e.preventDefault();
      choose(k);
    }
  });
  window.addEventListener('pagehide', saveDaily);
  window.addEventListener('hashchange', route);
  settleClosedDaily();
  if (!storeGet(K.seenHelp, false)) {
    storeSet(K.seenHelp, true);
    help();
  }
  route();
  if (new URLSearchParams(location.search).has('debug')) {
    window.__um = { get session() { return session; }, get result() { return lastResult; } };
  }
  requestAnimationFrame(() => notifyAppReady());
}

init();
