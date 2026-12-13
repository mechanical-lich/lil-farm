// The farmer NPC: a small state machine run once per tick.
//
//   no task      -> claim the first task in the queue
//   task claimed -> path to it (or defer it if unreachable)
//   in position  -> spend ticks on it until the work is done
//   nothing to do -> wander
//
// Movement is one tile per tick. The renderer interpolates between the previous
// and current tile so it looks smooth without the sim caring about frame rate.

import { FARMER_SPEED } from '../config.js';
import { findPath, besideBox, insideBox } from '../world/pathfind.js';
import { OBJ, objDef, GROUND } from '../world/tiledefs.js';
import { deferTask, completeTask, clearBuildSite } from './tasks.js';
import { addItems, removeItem } from './inventory.js';
import { plantCrop, waterTile, harvestCrop, seedIdFor } from './crops.js';
import { completeBuild, demolish, canCompleteBuild } from './build.js';
import { fillWaterTrough, fillFeedTrough, collectFrom } from './animals.js';
import { forage } from './mushrooms.js';
import {
  pick as pickFlower, plant as plantFlower, canPlantAt, water as waterFlower,
} from './flowers.js';
import { readSeedId } from './flowergenes.js';
import { takeFromHand } from './farmhand.js';
import { emptyCrate } from './crates.js';
import { removePot } from './pots.js';
import { landFish, standFor } from './fish.js';
import { popBalloon } from './balloons.js';
import { popLantern, lanternAt } from './lanterns.js';
import { collectLeaf, LEAF_KINDS } from './thanksgiving.js';
import {
  recordHarvest, recordLantern, recordMythical, recordLeaf, recordDecoration, recordSnowflake,
  decorationsUnwrapped,
} from './events.js';
import { clearGourd } from './gourddecor.js';
import { openPresent, collectSnowflake, HOLIDAY_DECOR, SNOWFLAKE_KINDS } from './christmas.js';
import { liftHolidayDecor } from './holidaydecor.js';
import { makeAnimal, freeSpotNear } from './animals.js';
import { noteTaskResult, noteBuild, noteTroughFilled } from './achievements.js';
import { emitUnlessSuspended } from '../engine/events.js';

const WANDER_CHANCE = 0.08;   // per idle tick

export function updateFarmer(state) {
  const f = state.farmer;

  // Every tile touched this tick, starting from where we began. The renderer
  // walks this polyline so a multi-tile step follows the actual route instead
  // of cutting the corner on a turn.
  f.trail = [{ x: f.x, y: f.y }];

  if (f.taskId === null) {
    claimNextTask(state);
    if (f.taskId === null) {
      wander(state);
      return;
    }
  }

  const task = state.tasks.find((t) => t.id === f.taskId);
  if (!task) {                 // cancelled out from under us
    f.taskId = null;
    f.path = [];
    f.work = 0;
    return;
  }

  if (f.path && f.path.length > 0) {
    step(state, f);
    return;
  }

  if (inPosition(f, task)) {
    doWork(state, task);
  } else {
    // We arrived at where we planned to stand but the goal moved or the route
    // is stale; re-plan once, and defer the task if it's genuinely unreachable.
    if (!planRouteTo(state, task)) deferTask(state, task.id);
    else if (f.path.length === 0) doWork(state, task);
  }
}

function claimNextTask(state) {
  const f = state.farmer;
  for (const task of state.tasks) {
    if (planRouteTo(state, task)) {
      f.taskId = task.id;
      return;
    }
    // Unreachable right now (fenced off, or blocked by another obstacle).
    // Push it back so the farmer moves on instead of stalling forever.
    deferTask(state, task.id);
    emitUnlessSuspended('task:unreachable', { task });
    return;
  }
}

/**
 * Where the farmer has to be to work this task.
 *
 * Almost always the task's own tile, or the square beside it. A task may name
 * somewhere else entirely — fishing does, because the tile being worked is
 * water and nobody swims — and then that is the whole of the goal: walk there,
 * stand there, work from there.
 *
 * Used by both the router and the arrival check, deliberately. They have to
 * agree exactly or the farmer walks somewhere the route accepted and then
 * refuses to start, and the surest way to make two functions agree is to have
 * them ask the same one.
 */
function workSpot(task) {
  return task.standX != null ? { x: task.standX, y: task.standY } : { x: task.x, y: task.y };
}

/**
 * Picks a fishing task a fresh bank, if the one it has cannot be got to.
 *
 * A task bakes in where to stand at the moment it is queued, from where the
 * farmer was standing then. That is usually right and always cheap, but it goes
 * stale: he may have walked somewhere with a better bank, the ground may have
 * changed, and a task saved by an older build may name a tile that was never
 * reachable at all. Left alone the task retries for ever — one on a real farm
 * had tried and failed one thousand seven hundred times.
 *
 * @returns {boolean} whether the task now names somewhere reachable
 */
function rethinkStand(state, task) {
  if (task.standX == null || task.type !== 'fish') return false;
  const fresh = standFor(state, task.x, task.y);
  if (!fresh) return false;
  if (fresh.x === task.standX && fresh.y === task.standY) return false;   // no better idea
  task.standX = fresh.x;
  task.standY = fresh.y;
  return true;
}

/** @returns {boolean} true if a route exists (possibly of length 0). */
function planRouteTo(state, task) {
  const f = state.farmer;
  const spot = workSpot(task);
  const path = findPath(
    state.grid,
    { x: f.x, y: f.y },
    spot,
    {
      actor: 'farmer',
      // A named spot is stood on, whatever the task says about adjacency —
      // the adjacency was about the thing being worked, not the standing.
      adjacent: task.standX == null && !!task.adjacent,
      w: task.standX == null ? (task.w || 1) : 1,
      h: task.standX == null ? (task.h || 1) : 1,
    },
  );
  if (path === null) {
    // Before giving up: the bank it was told to use may simply be the wrong one
    // now. Ask again from where he is standing, and if that names somewhere
    // else, try that instead.
    if (rethinkStand(state, task)) return planRouteTo(state, task);
    return false;
  }
  f.path = path;
  return true;
}

/** Walks up to FARMER_SPEED tiles along the planned route. */
function step(state, f) {
  for (let i = 0; i < FARMER_SPEED && f.path.length > 0; i++) {
    const next = f.path.shift();

    // The world can change under a planned route (a new fence, a felled tree).
    if (!state.grid.isWalkable(next.x, next.y, 'farmer')) {
      f.path = [];
      return;
    }

    f.dir = next.x > f.x ? 'right' : next.x < f.x ? 'left' : next.y > f.y ? 'down' : 'up';
    // Facing only changes on horizontal movement, so walking straight up or
    // down doesn't spin the sprite round.
    if (next.x !== f.x) f.facing = next.x > f.x ? 'right' : 'left';
    f.x = next.x;
    f.y = next.y;
    f.trail.push({ x: f.x, y: f.y });

    // Gates open as the farmer passes and close behind; animals can't do this.
    if (state.grid.getObject(f.x, f.y) === OBJ.GATE) {
      emitUnlessSuspended('gate:used', { x: f.x, y: f.y });
    }
  }
}

function inPosition(f, task) {
  // Must match findPath's goal test exactly, or the farmer arrives somewhere
  // the route considered acceptable and then refuses to start work.
  if (task.standX != null) {
    const spot = workSpot(task);
    return f.x === spot.x && f.y === spot.y;
  }
  const w = task.w || 1;
  const h = task.h || 1;
  return task.adjacent
    ? besideBox(task.x, task.y, w, h, f.x, f.y)
    : insideBox(task.x, task.y, w, h, f.x, f.y);
}

function doWork(state, task) {
  const f = state.farmer;
  f.dir = task.x > f.x ? 'right' : task.x < f.x ? 'left' : task.y > f.y ? 'down' : 'up';

  task.progress = (task.progress || 0) + 1;
  f.work = task.progress;

  if (task.progress < task.work) return;

  applyTaskResult(state, task);
  completeTask(state, task.id);
  f.taskId = null;
  f.work = 0;
  f.path = [];
}

/** The moment a task's effect lands on the world. */
function applyTaskResult(state, task) {
  const grid = state.grid;
  let gained = null;

  switch (task.type) {
    case 'clear':
    case 'chop':
    case 'pickup': {
      // A gourd set out on the farm: clearing it breaks it open for its seed.
      if (task.gourd) {
        gained = clearGourd(state, task.x, task.y);
        break;
      }
      const obj = grid.getObject(task.x, task.y);
      const def = objDef(obj);
      gained = def.yields || null;
      addItems(state, gained);
      grid.setObject(task.x, task.y, OBJ.NONE);
      // Cleared land goes back to plain grass. Leaving bare earth behind made
      // a tidied farm look scarred rather than cleared.
      emitUnlessSuspended('world:changed', { x: task.x, y: task.y });
      break;
    }
    case 'till':
      grid.setGround(task.x, task.y, GROUND.TILLED);
      // Remember which way the row ran; the renderer uses it to pick the right
      // capsule piece, which is what keeps two adjacent rows reading as two
      // beds instead of merging into one grid.
      state.tillDir[`${task.x},${task.y}`] = task.tillDir === 'v' ? 'v' : 'h';
      emitUnlessSuspended('world:changed', { x: task.x, y: task.y });
      break;

    case 'plant':
      // The seed leaves the bag only now, when it actually goes in the ground,
      // so cancelling a queued planting never costs the player anything.
      if (removeItem(state, seedIdFor(task.cropType), 1)) {
        plantCrop(state, task.x, task.y, task.cropType);
      } else {
        emitUnlessSuspended('task:failed', { task, reason: 'no seeds' });
      }
      break;

    case 'plantflower': {
      // The seed leaves the bag only now, the same as a crop's does, so
      // cancelling a queued planting never costs the player anything.
      const seed = readSeedId(task.seedId);
      if (!seed || !canPlantAt(state, task.x, task.y)) {
        emitUnlessSuspended('task:failed', { task, reason: 'nowhere to plant it now' });
        break;
      }
      if (removeItem(state, task.seedId, 1)) {
        plantFlower(state, task.x, task.y, seed.kind, seed.genome);
      } else {
        emitUnlessSuspended('task:failed', { task, reason: 'no seeds' });
      }
      break;
    }

    case 'untill': {
      // Undo a bed back to plain grass. The row axis and any wetness must go
      // with it, or a later bed on this tile would inherit a stale orientation
      // and cap itself against neighbours it no longer belongs to.
      const key = `${task.x},${task.y}`;
      grid.setGround(task.x, task.y, GROUND.GRASS);
      delete state.tillDir[key];
      delete state.wetUntil[key];
      emitUnlessSuspended('world:changed', { x: task.x, y: task.y });
      break;
    }

    case 'water':
      // A flower takes the watering itself; anything else is soil.
      if (!waterFlower(state, task.x, task.y)) waterTile(state, task.x, task.y);
      break;

    case 'harvest':
      gained = harvestCrop(state, task.x, task.y);
      // A gourd goes in the Events journal as grown; see sim/events.js.
      for (const [id, n] of Object.entries(gained || {})) recordHarvest(state, id, n);
      break;

    case 'fill': {
      const trough = state.troughs[`${task.x},${task.y}`];
      if (!trough) break;
      const res = trough.kind === 'water'
        ? fillWaterTrough(state, task.x, task.y)
        : fillFeedTrough(state, task.x, task.y);
      if (!res.ok) {
        emitUnlessSuspended('task:failed', { task, reason: res.reason || 'could not fill it' });
      } else {
        noteTroughFilled(state, trough.kind);
      }
      break;
    }

    case 'pick': {
      // What colour it was is looked up as it is picked, not when the task was
      // queued — the same reason foraging does it this way.
      gained = pickFlower(state, task.x, task.y);
      break;
    }

    case 'forage': {
      // Which mushroom it was is looked up at the moment it's picked, not when
      // the task was queued — that's the only place that knows.
      gained = forage(state, task.x, task.y);
      break;
    }

    case 'gather': {
      const hand = (state.hands || []).find((h) => h.id === task.handId);
      if (hand) {
        gained = takeFromHand(hand);
        addItems(state, gained);
      }
      break;
    }

    case 'liftpot': {
      // Nothing comes back. A pot is bought with money, and the farm has no
      // pot to put in the bag — taking one away is undoing a purchase, which
      // is worth saying out loud rather than quietly refunding.
      removePot(state, task.x, task.y);
      break;
    }

    case 'leaf': {
      // Nothing for the bag: a leaf goes straight in the Events journal, which
      // is the record the leaf awards read. Counted there before the task
      // result is noted, so the award and the journal can never disagree.
      const kind = collectLeaf(state, task.x, task.y);
      if (!kind) { task.missed = true; break; }
      const have = recordLeaf(state, kind);
      emitUnlessSuspended('leaf:collected', { kind, name: LEAF_KINDS[kind].name, first: have === 1 });
      break;
    }

    case 'open': {
      // A present: one decoration for the bag, and a line in the Events
      // journal. What she has unwrapped before is handed in, because a kind
      // she hasn't had comes first — see openPresent.
      gained = openPresent(state, task.x, task.y, decorationsUnwrapped(state));
      if (!gained) { task.missed = true; break; }
      addItems(state, gained);
      for (const id of Object.keys(gained)) {
        const have = recordDecoration(state, id);
        emitUnlessSuspended('present:opened', { id, name: HOLIDAY_DECOR[id].name, first: have === 1 });
      }
      break;
    }

    case 'snowflake': {
      // A leaf in every respect: nothing for the bag, straight in the journal,
      // counted there before the task result is noted.
      const kind = collectSnowflake(state, task.x, task.y);
      if (!kind) { task.missed = true; break; }
      const have = recordSnowflake(state, kind);
      emitUnlessSuspended('snowflake:collected', { kind, name: SNOWFLAKE_KINDS[kind].name, first: have === 1 });
      break;
    }

    case 'takedecor': {
      // A holiday decoration picked back up. It goes in the bag as it was.
      gained = liftHolidayDecor(state, task.x, task.y);
      break;
    }

    case 'pop': {
      if (task.lantern) {
        // Which face it was, before it goes — the Events journal collects them.
        const face = lanternAt(state, task.x, task.y)?.face;
        gained = popLantern(state, task.x, task.y);
        if (gained) {
          addItems(state, gained);
          recordLantern(state, face ?? 0);
        }
        break;
      }
      const present = popBalloon(state, task.x, task.y);
      if (!present) break;

      // A mythical arrives as an animal standing next to the burst balloon.
      // Deliberately not checked against barn capacity: a present is never
      // refused for want of a stall, and the only thing capacity gates is
      // *buying*, so an over-full farm simply cannot buy its next chicken
      // until it builds — which is a fair price for a unicorn.
      if (present.mythical) {
        const spot = freeSpotNear(state, task.x, task.y, present.mythical)
          || { x: task.x, y: task.y };
        const animal = makeAnimal(state, present.mythical, spot.x, spot.y, 0);
        recordMythical(state, present.mythical);
        emitUnlessSuspended('balloon:mythical', { type: present.mythical, id: animal.id });
        break;
      }

      gained = present.gained;
      addItems(state, gained);
      break;
    }

    case 'fish': {
      // Landed from the bank. The tile worked is water the farmer never stood
      // on, so the fish comes out of state.fish rather than off the grid.
      gained = landFish(state, task.x, task.y);
      break;
    }

    case 'unload': {
      // Everything in the crate, and the crate goes back to having no type —
      // ready for whatever the hands bring next.
      gained = emptyCrate(state, task.x, task.y);
      addItems(state, gained);
      break;
    }

    case 'collect': {
      const animal = state.animals.find((a) => a.id === task.animalId);
      gained = collectFrom(state, animal);
      break;
    }

    case 'demolish': {
      // Half the materials come back, so a misplaced fence is a small loss
      // rather than a permanent scar on the farm.
      const result = demolish(state, task.x, task.y);
      if (result.ok) {
        // A crate comes down with whatever was in it, which goes back to the
        // player alongside the timber.
        gained = { ...result.refund, ...(result.contents || {}) };
        addItems(state, gained);
      }
      break;
    }

    case 'build':
      // The materials may have been spent elsewhere while this sat in the
      // queue; say so rather than silently building something for free.
      // Checked *before* clearing the site, so an unaffordable barn doesn't
      // cost the player an egg on the way to failing.
      if (!canCompleteBuild(state, task)) {
        emitUnlessSuspended('task:failed', { task, reason: `not enough materials for a ${task.detail}` });
        break;
      }
      gained = clearBuildSite(state, task);
      if (completeBuild(state, task)) noteBuild(state, task);
      break;

    default:
      break;
  }

  // Counted before the event goes out, so anything the player is told about
  // has already been recorded — a toast and an award can never disagree.
  noteTaskResult(state, task, gained);
  emitUnlessSuspended('task:done', { task, gained });
}

function wander(state) {
  const f = state.farmer;
  if (!state.rng.chance(WANDER_CHANCE)) return;

  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const [dx, dy] = dirs[state.rng.int(4)];
  const nx = f.x + dx;
  const ny = f.y + dy;
  if (!state.grid.isWalkable(nx, ny, 'farmer')) return;

  f.dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
  if (dx !== 0) f.facing = dx > 0 ? 'right' : 'left';
  f.x = nx;
  f.y = ny;
  f.trail.push({ x: nx, y: ny });
}
