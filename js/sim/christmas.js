// Christmas: presents to open, snowflakes to collect, and a winter visitor a day.
//
// December's event, built the way November's is (see sim/thanksgiving.js) out
// of the same parts as every event before it:
//
//   * Presents turn up on the farm like October's jack-o'-lanterns. The farmer
//     walks over and opens one, and inside is a holiday decoration — a snowman,
//     a wreath, a string of sleigh bells — that goes in the bag and can be set
//     out anywhere on the farm. Putting them down and picking them back up is
//     sim/holidaydecor.js; this file only decides what was in the box.
//   * Snowflakes settle on the grass like November's leaves: a dozen real
//     crystal forms, picked up as keepsakes. Nothing goes in the bag — the
//     collection in the Events journal is the reward.
//   * One winter animal wanders on each day of the month, to be won over like
//     any wild one. That half lives in sim/wildlife.js (see visitorOfTheDay),
//     because it is wildlife in every respect but when it arrives; this file
//     only says whether today's is still owed.
//
// The same two halves as the others:
//
//   * Whether it is the season is decided at boot, from the real date, because
//     sim/ may not read a clock. main.js calls noteChristmas with today's date.
//   * The spawning runs in the tick, off the flag that set. Catch-up puts out
//     presents and snowflakes for the time she was away exactly as if she'd
//     been watching.
//
// A present and a snowflake both sit *on* the ground, so each wants what a
// lantern wants: open grass with nothing on it that the farmer can walk to.
// And the things that turn up on open grass on their own check for both.
//
// Like the balloons, the lanterns and the leaves, anything still lying there
// when January comes stays. Nothing tidies it away.
//
// Hard rules, same as everything in sim/: no DOM, no Math.random(), no
// Date.now(). The date functions here take the date as an argument.

import { emitUnlessSuspended } from '../engine/events.js';
import { PLOT, plotCoords } from '../world/land.js';
import { canBalloonSpawn } from './balloons.js';
import { canSprout } from './mushrooms.js';
import { HOLIDAY_DECOR, HOLIDAY_DECOR_IDS, SNOWFLAKE_KINDS, SNOWFLAKE_IDS } from './holidaykinds.js';

// What comes out of a present, and the snowflakes: pure data, in a file that
// imports nothing, so the bag can read it without depending on this one.
export { HOLIDAY_DECOR, HOLIDAY_DECOR_IDS, SNOWFLAKE_KINDS, SNOWFLAKE_IDS };

/** How many wrapping papers are on assets/flora/presents.png. */
export const PRESENT_WRAPS = 8;

/** Ticks between tries at putting a present out — the balloons' pace. */
export const PRESENT_INTERVAL = 300;

/**
 * How many may be waiting at once, however long she has been away. Two more
 * than the balloons' four, so a day away is still worth coming back to.
 */
export const PRESENT_CAP = 6;

/** Ticks between tries at a snowflake — the leaves' pace, for the same reason. */
export const SNOWFLAKE_INTERVAL = 200;

/**
 * How many may be lying about at once. More than the leaves' six: there are a
 * hundred to find for the top of the ladder and five of each of twelve, and
 * what is waiting when she opens the game is most of a day's collecting.
 */
export const SNOWFLAKE_CAP = 10;

const TRIES = 8;

// --- the season ----------------------------------------------------------

/** The season: every day of December, inclusive. */
export const SEASON = { month: 12, from: 1, to: 31 };

const parts = (today) => String(today).split('-').map(Number);

/**
 * Is this date in the season?
 *
 * The whole month: the run-up is most of what Christmas is, and the week
 * after it is when there is time to play.
 */
export function isChristmasSeason(today) {
  const [, m, d] = parts(today);
  return m === SEASON.month && d >= SEASON.from && d <= SEASON.to;
}

/** The day itself. */
export function isChristmas(today) {
  const [, m, d] = parts(today);
  return m === 12 && d === 25;
}

/**
 * Told what day it is, once per boot. Turns the presents and the snow on or
 * off, and on the first look of each day in the season, says a visitor is owed.
 *
 * @param {string} today an ISO date, 'YYYY-MM-DD'
 * @returns {{on: boolean, fresh: boolean, christmas: boolean}} whether the
 *   event is running, whether this is the first look of the day, and whether
 *   it is Christmas Day
 */
export function noteChristmas(state, today) {
  if (!state.christmas) state.christmas = { on: false, day: null, visitorDue: false };
  const season = state.christmas;
  season.on = isChristmasSeason(today);
  const fresh = season.on && season.day !== today;
  if (fresh) {
    season.day = today;
    season.visitorDue = true;
  }
  // A visitor still owed when the month ends never comes.
  if (!season.on) season.visitorDue = false;
  return { on: season.on, fresh, christmas: isChristmas(today) };
}

// --- where either may land -----------------------------------------------

const keyOf = (x, y) => `${x},${y}`;

function listOf(layer) {
  return Object.entries(layer || {}).map(([key, v]) => {
    const comma = key.indexOf(',');
    return { x: +key.slice(0, comma), y: +key.slice(comma + 1), ...v };
  });
}

/**
 * Somewhere a present or a snowflake can land: the lanterns' own test,
 * borrowed whole. canSprout is "nothing is here" and canBalloonSpawn is "she
 * can reach it" — and between them they refuse a tile with a balloon, a
 * lantern, a leaf, a present, a snowflake or a decoration already on it.
 * Cheap one first: the route search is the dear part.
 */
export function canSnowSettle(state, x, y) {
  if (!state.grid.inBounds(x, y)) return false;
  if (!canSprout(state, x, y)) return false;
  return canBalloonSpawn(state, x, y);
}

/** A random tile on land she owns that passes canSnowSettle, or null. */
function findSpot(state) {
  const plots = Array.from(state.grid.owned);
  if (plots.length === 0) return null;
  for (let i = 0; i < TRIES; i++) {
    const { px, py } = plotCoords(plots[state.rng.int(plots.length)], state.grid.w);
    const x = px * PLOT + state.rng.int(PLOT);
    const y = py * PLOT + state.rng.int(PLOT);
    if (canSnowSettle(state, x, y)) return { x, y };
  }
  return null;
}

/** Drops whatever in a layer is on land no longer owned, or fails `known`. */
function reconcileLayer(state, name, known) {
  state[name] = state[name] || {};
  let dropped = 0;
  for (const key of Object.keys(state[name])) {
    const comma = key.indexOf(',');
    const x = +key.slice(0, comma);
    const y = +key.slice(comma + 1);
    if (known(state[name][key]) && state.grid.inBounds(x, y) && state.grid.isOwned(x, y)) continue;
    delete state[name][key];
    dropped++;
  }
  return { dropped };
}

// --- the presents --------------------------------------------------------

export function presentAt(state, x, y) {
  return (state.presents || {})[keyOf(x, y)] || null;
}

export function presentList(state) { return listOf(state.presents); }

/** Puts one down. `wrap` is its column on the sheet: which paper it is in. */
export function spawnPresent(state, x, y, wrap) {
  state.presents = state.presents || {};
  state.presents[keyOf(x, y)] = { wrap };
  emitUnlessSuspended('present:appeared', { x, y });
  return true;
}

export function updatePresents(state) {
  if (!state.christmas?.on) return;
  if (state.tickCount % PRESENT_INTERVAL !== 0) return;
  if (Object.keys(state.presents || {}).length >= PRESENT_CAP) return;
  const spot = findSpot(state);
  if (spot) spawnPresent(state, spot.x, spot.y, state.rng.int(PRESENT_WRAPS));
}

/** Drops presents on land no longer owned. */
export function reconcilePresents(state) {
  return reconcileLayer(state, 'presents', () => true);
}

/**
 * Opens one: a single decoration.
 *
 * Decided here rather than when the present appeared, like a balloon's, so
 * the paper says nothing about what is inside. One she hasn't unwrapped yet
 * comes first while there is one — a dozen things at an even draw would leave
 * the last of them to luck, and a decoration she is one short of is a gap on
 * the farm, not only in the journal. Once she has had them all they repeat at
 * random, which is how she comes by a row of candy canes.
 *
 * `had` is what she has unwrapped before, by id — the Events journal's own
 * record, handed in so this file need not import it.
 *
 * @returns {Record<string, number>|null} what goes in the bag, or null if
 *   there was no present there
 */
export function openPresent(state, x, y, had = {}) {
  if (!presentAt(state, x, y)) return null;
  delete state.presents[keyOf(x, y)];

  const fresh = HOLIDAY_DECOR_IDS.filter((id) => !(had[id] > 0));
  const pool = fresh.length ? fresh : HOLIDAY_DECOR_IDS;
  const gained = { [pool[state.rng.int(pool.length)]]: 1 };
  emitUnlessSuspended('present:unwrapped', { x, y, gained });
  return gained;
}

// --- the snowflakes ------------------------------------------------------

export function snowflakeAt(state, x, y) {
  return (state.snowflakes || {})[keyOf(x, y)] || null;
}

export function snowflakeList(state) { return listOf(state.snowflakes); }

/** What to call one: "stellar dendrite snowflake". */
export function snowflakeName(kind) {
  const def = SNOWFLAKE_KINDS[kind];
  return def ? `${def.name.toLowerCase()} snowflake` : 'snowflake';
}

export function dropSnowflake(state, x, y, kind) {
  if (!SNOWFLAKE_KINDS[kind]) return false;
  state.snowflakes = state.snowflakes || {};
  state.snowflakes[keyOf(x, y)] = { kind };
  emitUnlessSuspended('snowflake:fell', { x, y, kind });
  return true;
}

export function updateSnowflakes(state) {
  if (!state.christmas?.on) return;
  if (state.tickCount % SNOWFLAKE_INTERVAL !== 0) return;
  if (Object.keys(state.snowflakes || {}).length >= SNOWFLAKE_CAP) return;
  const spot = findSpot(state);
  // Every form equally likely, so there is no one flake she never finds.
  if (spot) dropSnowflake(state, spot.x, spot.y, SNOWFLAKE_IDS[state.rng.int(SNOWFLAKE_IDS.length)]);
}

/** Drops snowflakes on land no longer owned, and any of a form that no longer exists. */
export function reconcileSnowflakes(state) {
  return reconcileLayer(state, 'snowflakes', (f) => !!SNOWFLAKE_KINDS[f?.kind]);
}

/**
 * Picks one up.
 *
 * @returns {string|null} which form it was, or null if there was no snowflake
 */
export function collectSnowflake(state, x, y) {
  const flake = snowflakeAt(state, x, y);
  if (!flake) return null;
  delete state.snowflakes[keyOf(x, y)];
  return flake.kind;
}
