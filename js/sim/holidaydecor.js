// Holiday decorations set out on the farm: a snowman by the barn door.
//
// What comes out of December's presents (see sim/christmas.js). Each is an
// item in the bag that can be put down anywhere on the farm and left there,
// the way a harvested gourd can (see sim/gourddecor.js) — and built the same
// way: a tile-keyed layer of its own that never touches the object grid, so it
// blocks nobody and nothing else has to learn about it beyond "something is
// sitting here".
//
// The one difference from a gourd is what picking it up does. A gourd is
// broken open for its seed; a decoration simply goes back in the bag, whole,
// to be put somewhere else or kept for next year. They can't be bought or
// sold, so the only way to have one is to have unwrapped it.
//
// MORE THAN ONE TILE
//
// Most are one tile. The grand Christmas tree stands on two, side by side
// (`w` in sim/holidaykinds.js). The layer still has an entry for every tile
// one stands on, because "is something sitting here" is asked of this layer a
// tile at a time by everything that lands on open ground, and none of that
// should have to know how wide a tree is. The left-hand tile holds the
// decoration's id; each tile to its right holds a pointer back to it, `>x,y`.
// Everything in this file that hands a decoration back follows the pointer, so
// a tap on either half of the tree is a tap on the tree.
//
// How *tall* one is drawn (`rise`) is nothing to do with this file: it stands
// on its bottom row and the art goes up from there, like a tree's canopy.
//
// They stay out all year. Nothing packs them away in January.
//
// Hard rules, same as everything in sim/: no DOM, no Math.random(), no
// Date.now().

import { emitUnlessSuspended } from '../engine/events.js';
import { OBJ, isWater } from '../world/tiledefs.js';
import { cropAt } from './crops.js';
import { countItem, removeItem, addItem } from './inventory.js';
import { potAt } from './pots.js';
import { isReserved } from './build.js';
import { HOLIDAY_DECOR, holidayDecorWidth } from './holidaykinds.js';

export function isHolidayDecor(id) { return typeof id === 'string' && !!HOLIDAY_DECOR[id]; }

const keyOf = (x, y) => `${x},${y}`;

function coords(key) {
  const comma = key.indexOf(',');
  return { x: +key.slice(0, comma), y: +key.slice(comma + 1) };
}

/** Where the decoration covering this tile is anchored, and what it is. */
function anchorAt(state, x, y) {
  const layer = state.holidayDecor || {};
  let key = keyOf(x, y);
  let value = layer[key];
  if (typeof value === 'string' && value[0] === '>') {
    key = value.slice(1);
    value = layer[key];
  }
  return isHolidayDecor(value) ? { ...coords(key), type: value } : null;
}

/** Which decoration is set out on this tile, if any — whichever of its tiles this is. */
export function holidayDecorAt(state, x, y) {
  return anchorAt(state, x, y)?.type || null;
}

/** Every decoration set out, once each, at its left-hand tile. */
export function holidayDecorList(state) {
  return Object.entries(state.holidayDecor || {})
    .filter(([, type]) => isHolidayDecor(type))
    .map(([key, type]) => ({ ...coords(key), type }));
}

/** One tile's worth of the rule below. */
function tileFree(state, x, y) {
  const grid = state.grid;
  if (!grid.inBounds(x, y) || !grid.isOwned(x, y)) return false;
  if (isWater(grid.getGround(x, y))) return false;
  if (grid.getObject(x, y) !== OBJ.NONE) return false;
  if (cropAt(state, x, y)) return false;
  if (isReserved(state, x, y)) return false;
  if (potAt(state, x, y)) return false;
  const key = keyOf(x, y);
  for (const layer of ['holidayDecor', 'gourdDecor', 'lanterns', 'balloons', 'leaves', 'presents', 'snowflakes']) {
    if ((state[layer] || {})[key]) return false;
  }
  return true;
}

/**
 * Somewhere one may be set down: a gourd's own rule, on every tile it stands
 * on. Any dry ground you own with nothing else on it, roads and paths
 * included — not on a bed with a crop in it, not on a build site, and never
 * on top of a pot, a gourd, a balloon, a lantern, a leaf, a present, a
 * snowflake or another decoration.
 *
 * `x,y` is its left-hand tile. Without a `type` the question is asked of that
 * one tile, which is the answer for everything but the grand tree.
 */
export function canPlaceHolidayDecor(state, x, y, type = null) {
  for (let dx = 0; dx < holidayDecorWidth(type); dx++) {
    if (!tileFree(state, x + dx, y)) return false;
  }
  return true;
}

/** Takes one from the bag and sets it out, its left-hand tile at x,y. */
export function placeHolidayDecor(state, type, x, y) {
  if (!isHolidayDecor(type)) return { ok: false, reason: "that isn't a decoration" };
  if (countItem(state, type) < 1) return { ok: false, reason: 'none in the bag' };
  if (!canPlaceHolidayDecor(state, x, y, type)) return { ok: false, reason: "it won't go there" };

  removeItem(state, type, 1);
  state.holidayDecor = state.holidayDecor || {};
  state.holidayDecor[keyOf(x, y)] = type;
  for (let dx = 1; dx < holidayDecorWidth(type); dx++) {
    state.holidayDecor[keyOf(x + dx, y)] = `>${keyOf(x, y)}`;
  }
  emitUnlessSuspended('world:changed', { x, y });
  return { ok: true };
}

/**
 * Picks one back up, from whichever of its tiles was tapped. It goes in the
 * bag as it was.
 *
 * @returns {Record<string, number>|null} what went in the bag
 */
export function liftHolidayDecor(state, x, y) {
  const found = anchorAt(state, x, y);
  if (!found) return null;
  for (let dx = 0; dx < holidayDecorWidth(found.type); dx++) {
    delete state.holidayDecor[keyOf(found.x + dx, found.y)];
  }
  addItem(state, found.type, 1);
  emitUnlessSuspended('world:changed', { x: found.x, y: found.y });
  return { [found.type]: 1 };
}

/**
 * Drops what no longer makes sense: a decoration that no longer exists, one
 * with any of its tiles on land no longer owned, and any pointer left without
 * the decoration it pointed at. Counted per decoration, not per tile.
 */
export function reconcileHolidayDecor(state) {
  state.holidayDecor = state.holidayDecor || {};
  const layer = state.holidayDecor;
  const onLand = (x, y) => state.grid.inBounds(x, y) && state.grid.isOwned(x, y);
  let dropped = 0;

  // The decorations themselves first, each with the tiles it stands on.
  const kept = new Set();
  for (const [key, type] of Object.entries(layer)) {
    if (typeof type === 'string' && type[0] === '>') continue;
    const { x, y } = coords(key);
    const wide = isHolidayDecor(type) ? holidayDecorWidth(type) : 1;
    let good = isHolidayDecor(type);
    for (let dx = 0; good && dx < wide; dx++) {
      if (!onLand(x + dx, y)) good = false;
      if (dx > 0 && layer[keyOf(x + dx, y)] !== `>${key}`) good = false;
    }
    if (!good) {
      delete layer[key];
      dropped++;
      continue;
    }
    for (let dx = 0; dx < wide; dx++) kept.add(keyOf(x + dx, y));
  }
  // Then any pointer that belongs to none of them.
  for (const key of Object.keys(layer)) {
    if (!kept.has(key)) delete layer[key];
  }
  return { dropped };
}
