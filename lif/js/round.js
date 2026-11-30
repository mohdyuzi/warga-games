// Lif Fakulti: the round's small decisions, kept out of main.js (which has the DOM) so tests can
// check them. A round is { daily, phase: 'ready'|'running'|'paused'|'over', g } with g from
// rules.js; 'ready' means its start card is still showing.

/** Opening the doors from the start card uses today's one Cabaran Harian try. */
export const usesDailyTry = (round, from) => round.daily && from === 'ready';

/** Whether a Cabaran Harian try is under way, so leaving must ask first and then counts. */
export const dailyUnderWay = (round) => round.daily && !round.g.over && round.phase !== 'ready';

/**
 * Leaving the game screen records the round when it has ended, when it is a started Cabaran
 * Harian (one opened only to its card isn't), or when Main Bebas has points.
 */
export const recordsOnLeave = (round) =>
  round.g.over || (round.daily && round.phase !== 'ready') || round.g.score > 0;

/** Main Bebas cheers every this many people delivered. */
export const MILESTONE = 25;

/** The milestone just reached, going from `before` to `after` delivered (or 0 for none). */
export function milestone(before, after) {
  const m = Math.floor(after / MILESTONE) * MILESTONE;
  return m > before && m > 0 ? m : 0;
}

/** Whether this score has just passed the player's best (there must be a best to pass). */
export const passesBest = (best, before, after) => best > 0 && before <= best && after > best;

/** How many deliveries the first round's hints last. */
export const TEACH_UNTIL = 3;

/**
 * For a first-timer, the floor to tap next, or -1: where a rider wants to go, else where
 * the longest-waiting person stands. Nothing while a stop is already queued, or while
 * someone at the lift's own floor can walk straight in.
 */
export function teachHint(g) {
  if (g.over || g.stops.length) return -1;
  const riding = g.people.find((p) => p.state === 'riding');
  if (riding) return riding.to;
  const waiting = g.people.filter((p) => p.state === 'waiting');
  if (!waiting.length) return -1;
  const standing = g.lift.phase !== 'moving';
  if (standing && waiting.some((p) => p.from === g.lift.at)) return -1;
  return waiting.reduce((a, b) => (b.wait > a.wait ? b : a)).from;
}
