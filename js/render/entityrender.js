// Draws the farmer (and later animals), interpolated between simulation ticks.
//
// The sim moves one whole tile per tick. Drawing that raw would look like a
// 1 fps hop, so we lerp from the previous tile to the current one using the
// loop's alpha (0..1 progress toward the next tick).

import { TILE } from '../config.js';
import { SPRITES, EMOTES, FESTIVE } from './sprites.js';
import { getPref } from '../engine/prefs.js';

/**
 * The farmer ('farmerHat') or a farmhand ('farmer'), as they look today.
 *
 * Through December the farmer is Santa and the hands are his elves — see
 * sim/christmas.js for when that is. Only the sprite changes: they are the
 * same tile, drawn in the same place, so nothing else here has to know.
 *
 * Unless she has turned the outfits off in Settings, in which case they are
 * themselves all year. A preference rather than part of the save: it is about
 * how she likes her farmer to look, not about the farm. See engine/prefs.js.
 */
function whoToDraw(state, who) {
  const dressedUp = state?.christmas?.on && getPref('holidayOutfits');
  return (dressedUp ? FESTIVE : SPRITES)[who];
}
import { blit } from './tilerender.js';
import {
  animalDef, isNeglected, isThirsty, currentEmote, isReady, variantOf,
} from '../sim/animals.js';
import { carriedTotal, isFull } from '../sim/farmhand.js';

/**
 * Everything that moves, bucketed by the tile row it should sort into.
 *
 * The object pass draws row by row, so handing it these lets a mover slot into
 * the same ordering as scenery: someone standing on a tile the barn roof
 * overhangs is drawn *before* the barn and ends up behind it, instead of
 * appearing to walk across the roof.
 *
 * @returns {Map<number, Array<(ctx, sheets) => void>>}
 */
/**
 * Emote bubbles, drawn after everything else rather than in the row pass.
 *
 * A bubble floats above the animal's head, which means it lands on the row
 * above — where scenery on that row would paint straight over it. Sorting it
 * with the animal would be wrong for the same reason. So it goes last, on top
 * of the world: it's a caption, not part of the scene.
 */
export function drawEmotes(ctx, sheets, state, view, alpha) {
  for (const a of state.animals || []) {
    const id = currentEmote(a, state.tickCount);
    if (!id || !EMOTES[id]) continue;
    if (a.x < view.x0 - 1 || a.x > view.x1 + 1) continue;
    if (a.y < view.y0 - 1 || a.y > view.y1 + 1) continue;

    const x = lerp(a.px ?? a.x, a.x, alpha) * TILE;
    const y = lerp(a.py ?? a.y, a.y, alpha) * TILE;
    // A slow bob, so a bubble that hangs around for a few seconds still reads
    // as alive rather than pasted on.
    const bob = Math.floor(state.tickCount / 2) % 2 === 0 ? -1 : 0;
    blit(ctx, sheets, EMOTES[id], Math.round(x), Math.round(y) - TILE + bob);
  }
}

export function entitiesByRow(state, alpha) {
  const rows = new Map();
  const add = (y, fn) => {
    const key = Math.round(y);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(fn);
  };

  for (const a of state.animals || []) {
    const pos = { x: lerp(a.px ?? a.x, a.x, alpha), y: lerp(a.py ?? a.y, a.y, alpha) };
    add(pos.y, (ctx, sheets) => drawAnimal(ctx, sheets, state, a, pos));
  }

  for (const h of state.hands || []) {
    const pos = { x: lerp(h.px ?? h.x, h.x, alpha), y: lerp(h.py ?? h.y, h.y, alpha) };
    add(pos.y, (ctx, sheets) => drawHand(ctx, sheets, state, h, pos));
  }

  const f = state.farmer;
  const fp = alongTrail(f, alpha);
  add(fp.y, (ctx, sheets) => drawFarmerAt(ctx, sheets, state, fp, alpha));

  return rows;
}

/**
 * The hired help: the same character without the hat, which is the sheet's own
 * way of saying "one of these is the boss".
 */
function drawHand(ctx, sheets, state, hand, pos) {
  const x = pos.x * TILE;
  const y = pos.y * TILE;
  const working = hand.work > 0;
  const bob = working && Math.floor(state.tickCount) % 2 === 0 ? -1 : 0;

  blit(ctx, sheets, whoToDraw(state, 'farmer'), Math.round(x), Math.round(y) - 2 + bob, hand.facing === 'left');

  // Carrying something worth taking off them: the same badge a ready animal
  // wears, since it means the same thing — there is something here for you.
  if (carriedTotal(hand) > 0) {
    const full = isFull(hand);
    drawBadge(ctx, x + TILE - 6, y - 3, full ? '#ffe680' : '#cbb27a', '#8a6a10');
  }
}

function drawFarmerAt(ctx, sheets, state, pos, alpha) {
  const f = state.farmer;
  const x = pos.x * TILE;
  const y = pos.y * TILE;

  const working = f.taskId !== null && f.work > 0;
  // A one-pixel bob while working reads as effort without needing animation
  // frames, which this sheet doesn't have. Driven by the tick alone, not by
  // alpha: a farmer standing still to chop produces no frames between ticks,
  // so an alpha-driven bob would just stutter at whatever rate frames happened
  // to be drawn.
  const bob = working && state.tickCount % 2 === 0 ? -1 : 0;

  // The farmer sprite is a head-and-shoulders tile; nudge it up slightly so it
  // sits on the tile rather than dead-center in it.
  blit(ctx, sheets, whoToDraw(state, 'farmerHat'), Math.round(x), Math.round(y) - 2 + bob, f.facing === 'left');

  if (working) drawWorkBar(ctx, state, x, y);
}

function drawWorkBar(ctx, state, x, y) {
  const task = state.tasks.find((t) => t.id === state.farmer.taskId);
  if (!task || !task.work) return;

  const pct = Math.min(1, (task.progress || 0) / task.work);
  const w = TILE - 4;
  const bx = x + 2;
  const by = y - 6;

  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(bx - 1, by - 1, w + 2, 4);
  ctx.fillStyle = '#f4e4c1';
  ctx.fillRect(bx, by, w, 2);
  ctx.fillStyle = '#5ec24f';
  ctx.fillRect(bx, by, Math.round(w * pct), 2);
}

/**
 * The colours tiles are marked in: what is queued, what the farmer is on now,
 * the lines inside a big footprint, and the first corner of a row being drawn.
 *
 * Two sets, because the first was chosen against grass — white and pale
 * yellow, which on snow are white on white. With the winter look on they are
 * blue instead: a queued tile in a clear sky blue, and the one being worked a
 * deeper one, so "this one now" still stands out from "these next".
 */
const MARKS = {
  grass: {
    queued: 'rgba(255,255,255,0.75)', inner: 'rgba(255,255,255,0.28)', active: '#ffe680', anchor: '#fff3b0',
  },
  snow: {
    queued: 'rgba(64,156,236,0.95)', inner: 'rgba(64,156,236,0.45)', active: '#1f7fd6', anchor: '#409cec',
  },
};

/**
 * Marks the first corner of a tilling row while the player picks the second.
 * Without this the game looks unresponsive to that first tap.
 */
export function drawTillAnchor(ctx, anchor, tickCount, snowy = false) {
  const x = anchor.x * TILE;
  const y = anchor.y * TILE;
  const marks = snowy ? MARKS.snow : MARKS.grass;

  ctx.globalAlpha = 0.35 + 0.2 * Math.sin(tickCount / 1.5);
  ctx.fillStyle = marks.active;
  ctx.fillRect(x, y, TILE, TILE);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = marks.anchor;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
}

/**
 * Animals, interpolated like the farmer. Two markers matter here: a neglected
 * animal has stopped producing, and a ready one is waiting to be collected.
 * Neither is ever fatal, so the neglect marker is a nudge rather than an alarm —
 * but without it an idle barn is indistinguishable from a broken one.
 */
function drawAnimal(ctx, sheets, state, a, pos) {
  const def = animalDef(a.type);
  if (!def) return;

  const x = pos.x * TILE;
  const y = pos.y * TILE;
  blit(ctx, sheets, animalSprite(def, variantOf(a)),
    Math.round(x), Math.round(y) - 1, a.facing === 'left');

  if (isReady(a)) {
    // A gentle bob so a collectable animal catches the eye while panning.
    const bob = Math.sin(state.tickCount / 3) < 0 ? -1 : 0;
    drawBadge(ctx, x + TILE - 6, y - 3 + bob, '#ffe680', '#8a6a10');
  } else if (isNeglected(a)) {
    drawBadge(ctx, x + TILE - 6, y - 2,
      isThirsty(a) ? '#4aa3e0' : '#d9a441', 'rgba(0,0,0,0.45)');
  }
}

/**
 * What the player is carrying with the move tool, shown where it would land.
 *
 * The same sprite as the thing itself, half faded, over a tinted square that
 * says whether letting go here would work — the same green-and-red language
 * siting a barn already uses.
 */
export function drawCarriedGhost(ctx, sheets, state, carried) {
  const { what, x, y, valid } = carried;
  if (!what) return;

  ctx.save();
  ctx.globalAlpha = 0.6;
  if (what.kind === 'animal') drawAnimalSprite(ctx, sheets, what.ref.type, { x, y }, variantOf(what.ref));
  else if (what.kind === 'hand') drawHandSprite(ctx, sheets, { x, y }, state);
  else blit(ctx, sheets, whoToDraw(state, 'farmerHat'), x * TILE, y * TILE - 2);
  ctx.restore();

  ctx.globalAlpha = 0.3;
  ctx.fillStyle = valid ? '#5ec24f' : '#e5533d';
  ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = valid ? '#bdf5b0' : '#ffb4a6';
  ctx.lineWidth = 1;
  ctx.strokeRect(x * TILE + 0.5, y * TILE + 0.5, TILE - 1, TILE - 1);
}

/** One farmhand sprite at a tile, used for the placement ghost. */
export function drawHandSprite(ctx, sheets, at, state = null) {
  blit(ctx, sheets, whoToDraw(state, 'farmer'), at.x * TILE, at.y * TILE - 2);
}

/** One animal sprite at a tile, used for the placement ghost. */
export function drawAnimalSprite(ctx, sheets, type, at, variant = 0) {
  const def = animalDef(type);
  if (!def) return;
  blit(ctx, sheets, animalSprite(def, variant), at.x * TILE, at.y * TILE - 1);
}

/**
 * Which sprite an animal draws as: [column, row, sheet].
 *
 * One function because there are two places that draw an animal — the farm
 * itself and the ghost while one is being sited — and they must never disagree
 * about what a unicorn looks like. They did, briefly: the mythicals were taught
 * to the ghost and not to the farm, so every one of them turned up as a sheep,
 * which is what row 0 of the farm sheet happens to be. Nothing threw, nothing
 * failed, and no test could see it, because a test has no canvas.
 *
 * The two layouts it reconciles: on assets/animals/farm.png a row is an animal
 * and its columns are the colours it comes in, so the column is the variant. On
 * assets/animals/mythical.png there is one row of four and the column says
 * *which* animal it is, so the column is pinned by the definition and the
 * variant is ignored.
 */
export function animalSprite(def, variant = 0) {
  return [def.col ?? variant, def.row, def.sheet || 'animals'];
}

function drawBadge(ctx, x, y, fill, edge) {
  ctx.fillStyle = edge;
  ctx.fillRect(x - 1, y - 1, 6, 6);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, 4, 4);
}

/**
 * Ghost preview while siting a large structure: the building drawn faintly
 * where it would go, with its footprint tinted green or red. Without this a
 * barn is dropped blind, and the big ones cost hundreds of wood to get wrong.
 *
 * The size is passed through to the drawing rather than baked into it, because
 * a barn's ghost changes shape as the player drags out its second corner.
 */
export function drawPlacementGhost(ctx, sheets, pending) {
  const { x, y, w, h, valid } = pending;

  ctx.save();
  ctx.globalAlpha = 0.55;
  if (pending.draw) pending.draw(ctx, sheets, { x, y, w, h });
  ctx.restore();

  // Something about to be taken down is marked in red even when it may be:
  // green would be saying "this is a good place for it", which is the wrong
  // thing to say about a building on its way out.
  const green = valid && !pending.danger;
  // A run of fence is tinted along the run, not over the whole rectangle it
  // rings, and a tile it has to skip is red among the green.
  if (pending.tiles) {
    for (const t of pending.tiles) {
      const ok = green && !t.skip;
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = ok ? '#5ec24f' : '#e5533d';
      ctx.fillRect(t.x * TILE, t.y * TILE, TILE, TILE);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = ok ? '#bdf5b0' : '#ffb4a6';
      ctx.lineWidth = 1;
      ctx.strokeRect(t.x * TILE + 0.5, t.y * TILE + 0.5, TILE - 1, TILE - 1);
    }
    return;
  }
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = green ? '#5ec24f' : '#e5533d';
  ctx.fillRect(x * TILE, y * TILE, w * TILE, h * TILE);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = green ? '#bdf5b0' : '#ffb4a6';
  ctx.lineWidth = 1;
  ctx.strokeRect(x * TILE + 0.5, y * TILE + 0.5, w * TILE - 1, h * TILE - 1);
}

/** Highlights tiles that have queued work, so the player can see the plan. */
export function drawTaskMarkers(ctx, state, view, snowy = false) {
  const time = state.tickCount;
  const marks = snowy ? MARKS.snow : MARKS.grass;
  for (const task of state.tasks) {
    // Most tasks cover one tile; structures carry their own footprint, so a
    // queued barn is outlined across all six tiles it will stand on rather
    // than just its anchor.
    const w = task.w || 1;
    const h = task.h || 1;
    if (task.x + w - 1 < view.x0 || task.x > view.x1) continue;
    if (task.y + h - 1 < view.y0 || task.y > view.y1) continue;

    const active = task.id === state.farmer.taskId;
    const x = task.x * TILE;
    const y = task.y * TILE;
    const pw = w * TILE;
    const ph = h * TILE;

    if (active) {
      // Pulse the current task so it's obvious what the farmer is heading for.
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(time / 2);
      ctx.fillStyle = marks.active;
      ctx.fillRect(x, y, pw, ph);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = active ? marks.active : marks.queued;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);

    // Multi-tile work also gets its interior tile edges hinted, so the player
    // can count the ground it will take up.
    if (w > 1 || h > 1) {
      ctx.strokeStyle = marks.inner;
      for (let i = 1; i < w; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * TILE + 0.5, y + 1);
        ctx.lineTo(x + i * TILE + 0.5, y + ph - 1);
        ctx.stroke();
      }
      for (let j = 1; j < h; j++) {
        ctx.beginPath();
        ctx.moveTo(x + 1, y + j * TILE + 0.5);
        ctx.lineTo(x + pw - 1, y + j * TILE + 0.5);
        ctx.stroke();
      }
    }
  }
}

/**
 * Position along the tiles the farmer stepped through this tick, spreading
 * alpha evenly across the segments. Following the polyline (rather than lerping
 * straight from first tile to last) keeps a multi-tile step on the actual route
 * when it turns a corner.
 */
function alongTrail(f, alpha) {
  const trail = f.trail && f.trail.length ? f.trail : [{ x: f.x, y: f.y }];
  if (trail.length === 1) return trail[0];

  const segments = trail.length - 1;
  const t = clamp01(alpha) * segments;
  const i = Math.min(segments - 1, Math.floor(t));
  const local = t - i;
  const a = trail[i];
  const b = trail[i + 1];

  return { x: lerp(a.x, b.x, local), y: lerp(a.y, b.y, local) };
}

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
