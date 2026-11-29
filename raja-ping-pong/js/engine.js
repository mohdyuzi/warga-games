// Raja Ping Pong's rally engine: one match, stepped in game time. It serves, flies the ball
// (js/physics.js), tells the umpire every bounce (js/rules.js), knows when each side must take
// the ball, plays the bot's strokes (js/ai.js), and the player's from their swipes, judged on
// timing. The page draws it and plays its sounds from the events it returns; tests run it with
// the player on autopilot (bot against bot) to check the bots play as they should.
import { step, findContact, clone, spinOf, speedOf, TIME_SCALE, STEP } from './physics.js';
import {
  PLAYER, BOT, SIDE, other, newRally, onHit, onNet, onBounce, onFloor, onMiss, newMatch, awardPoint,
  strokeBall, serveBall, servePoint, timingOf, reachOf, classifyGesture, classifyServe, isHigh, BATS, TIMING, STROKES, SERVES,
} from './rules.js';
import { botShot, botServe } from './ai.js';

/** Seconds of real time → game time (the game runs at TIME_SCALE). */
export const wall = (s) => s * TIME_SCALE;
/** How fast the player's bat moves across on its own (m/s): it follows the ball, you swing. */
export const PLAYER_REACH = 3.2;
/** A swipe this long before the contact is still taken (the bat waits); earlier, it's ignored. */
export const EARLIEST = 0.95;
const DEAD = wall(1.3); // the ball keeps flying this long after a point, before the next serve
const SERVE_DELAY = wall(1.05); // a bot gets ready to serve
const TOSS = wall(0.42); // the toss, before the bat meets the ball

/**
 * opts: { bot (js/ai.js), bat (the player's), bestOf, firstServer, rng, autopilot (a bot that
 * plays for the player, for tests and ?debug) }.
 */
export function createEngine({ bot, bat = BATS[0], bestOf = 1, firstServer = PLAYER, rng = Math.random, autopilot = null }) {
  const s = {
    match: newMatch({ bestOf, firstServer }),
    rally: null,
    ball: { p: { ...servePoint(firstServer) }, v: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 } },
    phase: 'serve', // serve · toss · flight · dead · over
    n: 0, // steps taken
    contact: null, // { who, n (the step it's due), ball, reach }
    swing: null, // the player's swing waiting for the ball: { choice, dt }
    toss: null, // { who, n, choice }
    pos: [0, 0], // each bat's place across the table
    want: [0, 0],
    serveAt: firstServer === PLAYER && !autopilot ? Infinity : Math.round(SERVE_DELAY / STEP),
    deadUntil: 0,
    lastHit: null, // { who, stroke }
    stats: { rally: 0, longest: 0, strokes: {}, perfect: 0, swings: 0, winners: 0, smashes: 0, aces: 0, errors: 0 },
  };
  const t = () => s.n * STEP;
  let out = [];
  const emit = (e) => { out.push(e); };

  function control(who) { return who === BOT ? bot : autopilot; }

  // ---------- serving ----------

  /** `stand`: where across the server tosses from (bots like their backhand corner). */
  function startToss(who, choice, stand = 0) {
    s.phase = 'toss';
    s.toss = { who, n: s.n + Math.round(TOSS / STEP), choice, stand };
    s.ball = { p: { ...servePoint(who, stand) }, v: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 } };
    s.pos[who] = s.want[who] = stand;
    emit({ type: 'toss', who, choice });
  }

  function doServe() {
    const { who, choice, stand } = s.toss;
    s.toss = null;
    const from = servePoint(who, stand);
    const errMul = who === BOT ? bot.err * 0.8 : autopilot ? autopilot.err * 0.8 : 1;
    const res = serveBall(who, from, choice, { bat: who === PLAYER ? bat : BATS[0], errMul }, rng);
    s.ball = res.ball;
    s.rally = newRally(who);
    onHit(s.rally, who);
    s.phase = 'flight';
    s.lastHit = { who, stroke: null, serve: choice.serve };
    s.stats.rally = 0;
    emit({ type: 'hit', who, serve: choice.serve, label: SERVES[choice.serve].label, ball: clone(s.ball), power: 0.5 });
    plan(other(who));
  }

  // ---------- receiving ----------

  /** Works out when and where `who` takes the ball next, and starts their bat moving. */
  function plan(who) {
    s.contact = null;
    s.swing = null;
    const c = findContact(s.ball, SIDE[who]);
    s.want[other(who)] = s.pos[other(who)] * 0.4; // the hitter drifts back towards the middle
    if (!c) return;
    const steps = Math.max(1, Math.round(c.t / STEP));
    const ctl = control(who);
    const reach = ctl
      ? reachOf(c.ball.p.x - s.pos[who], c.t, ctl.reach, ctl.react, true)
      : reachOf(c.ball.p.x - s.pos[who], c.t, PLAYER_REACH, 0.04, false);
    // A bot reads the ball as it comes off your bat, and chooses its stroke then (so its backswing shows it).
    const choice = ctl ? botShot(ctl, { ball: c.ball, playerX: s.pos[other(who)] }, rng) : null;
    s.contact = { who, n: s.n + steps, ball: c.ball, reach, bounce: c.bounce, choice };
    s.want[who] = c.ball.p.x;
    emit({ type: 'contact', who, t: c.t, ball: c.ball, high: isHigh(c.ball) });
  }

  function strike(who, choice, ball, errMul, grade = null) {
    const res = strokeBall(ball, who, choice, { bat: who === PLAYER ? bat : BATS[0], errMul }, rng);
    s.ball = res.ball;
    s.contact = null;
    s.swing = null;
    onHit(s.rally, who);
    s.stats.rally++;
    s.lastHit = { who, stroke: choice.stroke };
    if (who === PLAYER) {
      s.stats.strokes[choice.stroke] = (s.stats.strokes[choice.stroke] ?? 0) + 1;
      if (choice.stroke === 'smash') s.stats.smashes++;
    }
    emit({
      type: 'hit', who, stroke: choice.stroke, label: STROKES[choice.stroke].label, grade, power: choice.power ?? 0.5,
      ball: clone(s.ball), incoming: res.incoming, tilt: res.tilt,
    });
    plan(other(who));
  }

  /** The contact step has come: the bot (or autopilot) plays; the player's queued swing goes. */
  function dueContact() {
    const c = s.contact;
    const ctl = control(c.who);
    if (ctl) {
      if (c.reach.miss) {
        s.contact = null;
        emit({ type: 'whiff', who: c.who, reason: 'Tak sempat' });
        return endRally(onMiss(s.rally));
      }
      return strike(c.who, c.choice, clone(s.ball), ctl.err * c.reach.errMul, null);
    }
    if (s.swing) {
      const { choice, dt } = s.swing;
      const timing = timingOf(dt);
      if (timing.grade === 'perfect') s.stats.perfect++;
      return strike(PLAYER, choice, clone(s.ball), timing.errMul * c.reach.errMul, timing);
    }
  }

  // ---------- the rally ----------

  function endRally(r) {
    if (!r.over || s.phase === 'dead') return;
    s.phase = 'dead';
    s.contact = null;
    s.swing = null;
    s.deadUntil = s.n + Math.round(DEAD / STEP);
    s.stats.longest = Math.max(s.stats.longest, s.stats.rally);
    if (r.let) { emit({ type: 'point', let: true, reason: r.reason, at: t() }); return; }
    const winner = r.winner;
    if (winner === PLAYER && s.lastHit?.who === PLAYER) {
      if (s.stats.rally === 0) s.stats.aces++;
      else s.stats.winners++;
    }
    if (winner === BOT && s.lastHit?.who === PLAYER) s.stats.errors++;
    const { game } = awardPoint(s.match, winner);
    emit({ type: 'point', winner, reason: r.reason, game, over: s.match.over, rally: s.stats.rally, lastHit: s.lastHit, at: t() });
  }

  function advanceStep() {
    if (s.phase === 'serve') {
      const server = s.match.server;
      if (s.n >= s.serveAt) {
        const ctl = control(server);
        if (ctl) startToss(server, botServe(ctl, rng), (rng() < 0.6 ? -1 : 1) * 0.22 * SIDE[server]);
      }
      s.n++;
      return;
    }
    if (s.phase === 'toss') {
      // The ball goes up from the hand and comes down to the bat.
      const k = Math.min(1, (s.n - (s.toss.n - Math.round(TOSS / STEP))) / Math.round(TOSS / STEP));
      s.ball.p.y = servePoint(s.toss.who).y + 0.32 * 4 * k * (1 - k);
      s.n++;
      if (s.n >= s.toss.n) doServe();
      return;
    }
    if (s.phase === 'over') return;
    const events = step(s.ball);
    s.n++;
    for (const who of [PLAYER, BOT]) {
      const d = s.want[who] - s.pos[who], maxD = (who === BOT ? bot.reach : PLAYER_REACH) * STEP * 1.2;
      s.pos[who] += Math.max(-maxD, Math.min(maxD, d));
    }
    for (const e of events) {
      emit({ ...e });
      if (s.phase !== 'flight') continue;
      if (e.type === 'table') endRally(onBounce(s.rally, e.side));
      else if (e.type === 'net') onNet(s.rally);
      else if (e.type === 'floor') endRally(onFloor(s.rally));
    }
    if (s.phase === 'flight' && s.contact && s.n >= s.contact.n) {
      if (s.n === s.contact.n) dueContact();
      // The player's late window: past it, the ball has gone by.
      else if (!control(s.contact.who) && s.n * STEP > s.contact.n * STEP + wall(TIMING.late)) {
        s.contact = null;
        emit({ type: 'whiff', who: PLAYER, reason: 'Terlepas' });
        endRally(onMiss(s.rally));
      }
    }
    if (s.phase === 'dead' && s.n >= s.deadUntil) {
      if (s.match.over) { s.phase = 'over'; emit({ type: 'over', winner: s.match.winner }); return; }
      const server = s.match.server;
      s.phase = 'serve';
      s.serveAt = control(server) ? s.n + Math.round(SERVE_DELAY / STEP) : Infinity;
      s.ball = { p: { ...servePoint(server) }, v: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 } };
      s.pos[server] = 0;
      s.want = [0, 0];
      emit({ type: 'serve', who: server });
    }
  }

  return {
    state: s,
    get t() { return t(); },
    /** Runs `dt` seconds of game time; returns the events, in order. */
    advance(dt) {
      out = [];
      s.acc = (s.acc ?? 0) + dt;
      while (s.acc >= STEP) { s.acc -= STEP; advanceStep(); }
      return out;
    },
    /** Steps until `until(state)` or `maxSteps`, collecting events (tests). */
    runUntil(until, maxSteps = 240 * 60) {
      const all = [];
      for (let k = 0; k < maxSteps && !until(s); k++) { out = []; advanceStep(); all.push(...out); }
      return all;
    },
    /** The player serves: a swipe ({ dx, dy, ms }) or a choice ({ serve, aim, spinSide }). */
    serve(input) {
      if (s.phase !== 'serve' || s.match.server !== PLAYER || autopilot) return false;
      const choice = 'dx' in input ? classifyServe(input) : input;
      out = [];
      startToss(PLAYER, choice, 0);
      return out;
    },
    /**
     * The player swings: a swipe ({ dx, dy, ms }) or a choice ({ stroke, power, aim }). Taken when
     * the ball is on its way to you (up to EARLIEST seconds early: the bat waits for it) or just
     * after the contact (late). Returns { choice, dt } or null when there's no ball to take.
     */
    swing(input) {
      const c = s.contact;
      if (s.phase !== 'flight' || !c || c.who !== PLAYER || autopilot || s.swing) return null;
      const dt = (s.n - c.n) * STEP / TIME_SCALE;
      if (dt < -EARLIEST) return null;
      const choice = 'dx' in input ? classifyGesture(input, { high: isHigh(dt > 0 ? s.ball : c.ball) }) : input;
      s.swing = { choice, dt };
      out = [];
      if (dt >= 0) {
        const timing = timingOf(dt);
        if (timing.grade === 'perfect') s.stats.perfect++;
        s.stats.swings++;
        strike(PLAYER, choice, clone(s.ball), timing.errMul * c.reach.errMul, timing);
      } else s.stats.swings++;
      return { choice, dt, events: out };
    },
    /** Where each side's bat is heading and whether the player may serve now. */
    get canServe() { return s.phase === 'serve' && s.match.server === PLAYER && !autopilot; },
    spinOf: () => spinOf(s.ball),
    speed: () => speedOf(s.ball.v),
  };
}
