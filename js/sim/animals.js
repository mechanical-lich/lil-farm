// Animals: wandering, feeding, and production.
//
// The rule that shapes all of this (from the design doc): **animals can never
// die.** Going hungry or thirsty only stalls progress toward being harvestable.
// Feed and water them again and production resumes with no lasting penalty.
// This is deliberately unlike crops, which do wither — a seed is cheap, a cow is
// an expensive purchase, and coming back to a dead animal in a game you're meant
// to leave alone for days would feel awful. Do not add a health value here.
//
// Animals are free-range: nothing requires a fence. Fences and gates are how you
// *choose* to keep them near their troughs, since a gate blocks an animal but
// not the farmer.

import { ANIMAL_VARIANTS } from '../config.js';
import { findPath, besideBox } from '../world/pathfind.js';
import { isWater } from '../world/tiledefs.js';
import { handTargeting } from './farmhand.js';
import { OBJ } from '../world/tiledefs.js';
import { addItem, countItem, removeItem, ITEMS } from './inventory.js';
import { CROPS } from './crops.js';
import { emitUnlessSuspended, isSuspended } from '../engine/events.js';
import { hayList, hayLeft, eatFrom } from './hay.js';
import { WILD_KINDS, TURKEY_KINDS, HOLIDAY_KINDS } from './wildkinds.js';

/**
 * `swims` is what lets an animal onto water, via SWIMMERS below. A duck spends
 * its time on the pond and has to come ashore to lay, since an egg can't sit on
 * open water.
 *
 * `row` is the animal's row on assets/animals/farm.png; the columns of that row are
 * its colour variations. Each animal picks one when it's bought and keeps it,
 * so a farm ends up with a white cow and a brown one rather than a herd of
 * clones.
 *
 * `laysOnGround` is what sets the chicken apart: a hen with food, water and
 * time drops an egg where it stands, to be picked up like anything else lying
 * in the grass. Cows and sheep are milked and sheared directly, which is what
 * you'd expect. All of them need feeding to make any progress at all.
 *
 * `eats` and `drinks` are how fast it gets through a trough, as a multiple of
 * the going rate — 1 being one helping per FOOD_DURATION ticks. They're two
 * numbers rather than one upkeep figure because there's no reason a hungry
 * animal should be a thirsty one, and each species that gets added wants to be
 * able to say so. Both default to 1 if a species doesn't mention them.
 */
export const ANIMALS = {
  chicken: {
    name: 'Chicken', price: 120, row: 2,
    produces: 'egg', produceTicks: 1200,          // 20 min
    eats: 1, drinks: 1,
    laysOnGround: true,
  },
  cow: {
    name: 'Cow', price: 500, row: 1,
    produces: 'milk', produceTicks: 1800,         // 30 min
    eats: 1, drinks: 1,
  },
  // The cheap way into milk. A goat costs less than a cow, is ready sooner and
  // is worth less each time, so it pays for itself faster and earns less per
  // hour once it has — the early animal you replace rather than the one you
  // aspire to. Its milk is its own good, which also gives the market a fourth
  // kind of produce to price.
  goat: {
    name: 'Goat', price: 350, row: 4,
    produces: 'goat_milk', produceTicks: 1500,    // 25 min
    eats: 1, drinks: 1,
  },
  // Bought to be looked at. A horse produces nothing and still wants feeding,
  // which is the whole joke: it is the first thing on the farm that is purely
  // yours rather than a machine for making money. Everything that asks what an
  // animal makes has to cope with the answer being "nothing" — see the
  // production guard in updateAnimals.
  horse: {
    name: 'Horse', price: 3600, row: 5,
    eats: 1, drinks: 1,
    // Eats from hay bales as well as feed troughs. A flag rather than a check
    // for the string 'horse', so the next animal that ought to graze can just
    // say so — see sim/hay.js.
    grazes: true,
  },
  // The overnight animal. Wool is slower than milk and worth more, which makes
  // a sheep the better buy for someone who checks in twice a day and the worse
  // one for someone watching — the same shape as the slow crops.
  sheep: {
    name: 'Sheep', price: 800, row: 0,
    produces: 'wool', produceTicks: 4500,         // 75 min
    eats: 1, drinks: 1,
  },
  // A better layer than a hen, and the only animal that can cross water. It
  // spends its day on the pond if there is one, and comes ashore to lay.
  // A hungry bird. It lays a fifth faster than a hen, and eats half again as
  // much to do it — so a duck is the better animal per barn slot and the worse
  // one per trough refill, which is a choice rather than a strict upgrade. It
  // was the latter before it ate anything extra.
  duck: {
    name: 'Duck', price: 200, row: 3,
    produces: 'egg', produceTicks: 1000,          // ~17 min
    eats: 1.5, drinks: 1,
    laysOnGround: true,
    swims: true,
  },

  // --- the mythicals ------------------------------------------------------
  //
  // Horses in every respect the simulation cares about — they eat, they drink,
  // they graze off a bale, they make nothing — and they cannot be bought at any
  // price. The only way one arrives is out of a birthday balloon, which is what
  // `gift` says: the shop filters them out of its list rather than knowing
  // their names (see animalList).
  //
  // They live on a sheet of their own, assets/animals/mythical.png, which is
  // one row of four rather than a colour ramp per animal. `col` pins which of
  // the four this is, so the renderer draws the right one instead of treating
  // the position as a colour variation — see drawAnimalSprite.
  unicorn: {
    name: 'Unicorn', gift: true, sheet: 'mythical', row: 0, col: 0,
    eats: 1, drinks: 1, grazes: true,
  },
  pegasus: {
    name: 'Pegasus', gift: true, sheet: 'mythical', row: 0, col: 1,
    eats: 1, drinks: 1, grazes: true,
  },
  nightmare: {
    name: 'Nightmare', gift: true, sheet: 'mythical', row: 0, col: 2,
    eats: 1, drinks: 1, grazes: true,
  },
  // The one that isn't a horse underneath. `swims` is the whole of it: it puts
  // the hippocampus on the water like a duck, and everything that follows —
  // spending its day out on the pond, coming ashore only when it wants feeding,
  // drifting back to the water the moment it doesn't — is behaviour the ducks
  // already have. It never lays, so nothing ever calls it back to dry land of
  // its own accord.
  hippocampus: {
    name: 'Hippocampus', gift: true, sheet: 'mythical', row: 0, col: 3,
    eats: 1, drinks: 1, grazes: true,
    swims: true,
  },

  // --- the wild ones ------------------------------------------------------
  //
  // Forty-odd kinds that wander onto the farm by themselves — see
  // sim/wildkinds.js for the list and sim/wildlife.js for how they behave.
  // Made into ordinary entries here so that one which has been won over is a
  // real animal in every respect: it eats, drinks, grazes and is drawn by the
  // same code as a horse, and none of that code has to know where it came from.
  // `wild` on the *kind* says it can't be bought; `wild` on an *animal* says
  // this particular one hasn't been won over yet.
  // November's turkeys and December's winter visitors are made the same way;
  // see TURKEY_KINDS and HOLIDAY_KINDS.
  ...Object.fromEntries(Object.entries({ ...WILD_KINDS, ...TURKEY_KINDS, ...HOLIDAY_KINDS }).map(([type, k]) => [type, {
    name: k.name, wild: true, sheet: k.sheet, row: k.row, col: 0,
    eats: 1, drinks: 1, grazes: true,
    ...(k.swims ? { swims: true } : {}),
  }])),
};

/** The ones that cannot be bought, only given. */
export const GIFT_ANIMALS = new Set(
  Object.entries(ANIMALS).filter(([, def]) => def.gift).map(([type]) => type),
);

/**
 * Every kind the shop doesn't sell: balloon gifts and wild animals.
 *
 * None of them take a stall, either — see stockCount in sim/shop.js. A fox you
 * spent a fortnight winning over should not be the reason you can't buy a hen.
 */
export const NOT_FOR_SALE = new Set(
  Object.entries(ANIMALS).filter(([, def]) => def.gift || def.wild).map(([type]) => type),
);

/**
 * How much a milked or sheared animal banks before it stops working.
 *
 * Without this, a cow produced one thing and then stood idle however long you
 * were away, which made the expensive animals far worse than chickens — a hen
 * drops her egg on the ground and carries straight on, so eight hours away was
 * $600 of eggs against $60 of milk. Banking closes that gap while keeping a
 * ceiling, so an animal is still worth visiting and nothing runs away.
 */
export const PRODUCE_CAP = 4;

/** Has this animal got anything for you? */
export function isReady(a) { return (a.stock || 0) > 0; }

/** How long one helping of food or water lasts an animal. */
export const FOOD_DURATION = 3600;    // 1 hr
export const WATER_DURATION = 2700;   // 45 min

/** Below this, an animal goes looking for a trough. */
export const SEEK_THRESHOLD = 600;    // 10 min left

/** Helpings a full trough holds, and what one refill costs. */
export const TROUGH_CAPACITY = 24;
export const FEED_COST = 3;           // crops consumed to fill a feed trough

/** Per-tick chance an idle, contented animal ambles a tile. */
const WANDER_CHANCE = 0.06;

/**
 * The same, for something still wild: four times as restless.
 *
 * The one visible difference between an animal that trusts you and one that
 * doesn't, before you have tapped either. A fox that is forever on the move is
 * a fox that hasn't settled; once it has, it ambles like the horses.
 */
export const WILD_WANDER_CHANCE = WANDER_CHANCE * 4;

/** Animals that can cross water. Read off the table above. */
export const SWIMMERS = new Set(
  Object.entries(ANIMALS).filter(([, def]) => def.swims).map(([type]) => type),
);

/**
 * Somewhere near a tile that this kind of animal could stand.
 *
 * Used when one arrives without the player having sited it — out of a birthday
 * balloon, at present. Rings outward from the spot so it turns up next to
 * whatever produced it, and answers null rather than guessing if there is
 * genuinely nowhere, so the caller can decide what to do about it.
 *
 * @param {string} type which animal, since a hippocampus may stand on water
 *   and a unicorn may not
 */
export function freeSpotNear(state, x, y, type, radius = 6) {
  const actor = SWIMMERS.has(type) ? 'swimmer' : 'animal';
  for (let r = 0; r <= radius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!state.grid.inBounds(nx, ny)) continue;
        if (!state.grid.isWalkable(nx, ny, actor)) continue;
        if ((state.animals || []).some((a) => a.x === nx && a.y === ny)) continue;
        return { x: nx, y: ny };
      }
    }
  }
  return null;
}

/** How the grid should treat this animal when asked what it can walk on. */
export function actorFor(animal) {
  return SWIMMERS.has(animal.type) ? 'swimmer' : 'animal';
}

/**
 * How often an animal walking to food or water looks again for a nearer one.
 *
 * Every few ticks, because an animal locked to the target it chose on the tick
 * it got hungry walks past food that was filled since and on to a trough that
 * somebody else has drained in the meantime.
 *
 * Short is affordable because the check itself is cheap — straight-line
 * distances over the troughs, no pathfinding. Only a genuine improvement makes
 * it drop the route and re-path, which is the part that costs. Staggered by id
 * so the whole herd doesn't re-path on the same tick.
 */
export const TARGET_RECHECK = 5;

/** How far an animal will look for a drink, and how long before it looks again. */
const WATER_SCAN_RADIUS = 10;
const WATER_SCAN_COOLDOWN = 300;

/**
 * How long an animal that found no trough or bale it could get to waits before
 * looking again — **only while time away is being caught up**.
 *
 * Live, a hungry animal looks every tick, so one she has just topped up is
 * noticed at once. Caught up in a replay, nobody is topping anything up: a
 * farm left for a day has drained troughs and a herd that is all hungry, and
 * every one of them asking the same unanswerable question every second was
 * the largest single cost of coming back to a big farm. A minute is short
 * enough that a trough the farmer fills from his queue mid-replay is still
 * found promptly. An animal standing right beside food or water never waits:
 * that check is separate and runs every tick regardless.
 */
export const SEEK_COOLDOWN = 60;

/** Still inside the wait after a failed search? Never true in live play. */
function seekResting(state, a, field) {
  return isSuspended() && a[field] != null && state.tickCount - a[field] < SEEK_COOLDOWN;
}

/** Notes a failed search, so a replay doesn't repeat it next tick. */
function seekFailed(state, a, field) {
  if (isSuspended()) a[field] = state.tickCount;
  return false;
}

// --- Affection ----------------------------------------------------------
//
// Petting is the only thing in the game the player does *for* an animal rather
// than to get something out of it, so the payoff is deliberately gentle: a
// well-loved animal is cheaper to keep and quicker to produce, and it never
// gets worse. Affection does not decay. A system that punished you for a week
// away would contradict the rule the rest of this file is built around.

export const AFFECTION_MAX = 100;
export const PET_GAIN = 20;

/** An animal can only be so pleased to see you. Petting again is free but idle. */
export const PET_COOLDOWN = 20 * 60;   // 20 min

/** 0..1. Everything below scales off this rather than raw points. */
export function affectionLevel(a) {
  return Math.min(1, (a.affection || 0) / AFFECTION_MAX);
}

/**
 * How fast food and water drain. A fully loved animal eats and drinks at 60%
 * of the going rate, which is worth roughly one extra trough refill a day.
 *
 * This is the affection discount alone — the species' own appetite multiplies
 * it, see foodRate and waterRate.
 */
export function upkeepRate(a) {
  return 1 - 0.4 * affectionLevel(a);
}

/**
 * What one animal eats and drinks per tick.
 *
 * Food and water are separate numbers per species rather than one shared
 * upkeep figure, because there's no reason an animal that eats a lot should
 * drink a lot to match — a duck is hungry but no thirstier than a hen, and the
 * next animal along may well be the other way round. Both default to 1, which
 * is one helping per FOOD_DURATION (or WATER_DURATION) ticks, so a species that
 * says nothing about its appetite behaves exactly as everything did before
 * appetites existed.
 */
export function foodRate(a) {
  return upkeepRate(a) * (animalDef(a.type)?.eats ?? 1);
}

export function waterRate(a) {
  return upkeepRate(a) * (animalDef(a.type)?.drinks ?? 1);
}

/** How fast it works toward its next egg or milking: up to half as long again. */
export function productionRate(a) {
  return 1 + 0.5 * affectionLevel(a);
}

/**
 * Pets an animal.
 *
 * This is the one thing in the game the player does themselves rather than
 * queueing for the farmer: you tap the animal and it happens. Dispatching
 * someone else to go and fuss your cow on your behalf would rather miss the
 * point of it.
 *
 * Always succeeds — refusing the tap would be miserable — but only counts once
 * per PET_COOLDOWN, so affection is earned by visiting often rather than by
 * tapping fast.
 *
 * @returns {{gained: number}} how much affection it actually added
 */
export function petAnimal(state, animal) {
  if (!animal) return { gained: 0 };

  const last = animal.pettedAt;
  const warm = last !== null && last !== undefined && last + PET_COOLDOWN > state.tickCount;
  const gained = warm ? 0 : Math.min(PET_GAIN, AFFECTION_MAX - (animal.affection || 0));

  animal.affection = (animal.affection || 0) + gained;
  // Only a fuss that counted resets the clock. Stamping it on every tap would
  // slide the window forward forever, so someone who greets their cow on every
  // visit would never gain a point — the exact opposite of "earned by visiting
  // often", which is what this cooldown is here to reward.
  if (gained > 0) animal.pettedAt = state.tickCount;
  showEmote(animal, state, gained > 0 ? 'hearts' : 'smile');

  emitUnlessSuspended('animal:petted', {
    id: animal.id, type: animal.type, x: animal.x, y: animal.y, gained,
  });
  return { gained };
}

// --- Emotes -------------------------------------------------------------
//
// Purely something to look at, but decided here rather than in the renderer so
// it's part of the saved farm: come back after an hour and the animals are
// already saying how they've been getting on, instead of standing blank until
// the next roll.

/** How long a bubble stays up. */
export const EMOTE_TICKS = 6;

/** How often an animal considers showing one. */
export const EMOTE_INTERVAL = 20;

export function showEmote(animal, state, id) {
  animal.emote = id;
  animal.emoteUntil = state.tickCount + EMOTE_TICKS;
}

export function currentEmote(animal, tickCount) {
  return (animal.emoteUntil || 0) > tickCount ? animal.emote : null;
}

/**
 * What an animal has to say. Needs come first — a thirsty animal saying how
 * happy it is would be useless — and contentment is only chatty in proportion
 * to how much it likes you.
 */
export function pickEmote(state, a) {
  if (isThirsty(a) && isHungry(a)) return 'angry';
  if (isThirsty(a)) return 'droplets';
  if (isHungry(a)) return 'sad';
  if (isReady(a)) return 'star';

  const level = affectionLevel(a);
  if (level >= 0.99) return 'heart';
  if (level >= 0.6) return 'music';
  if (level >= 0.3) return 'smile';
  return state.rng.next() < 0.5 ? 'sleep' : 'dots';
}

/** Chance per interval that an animal pipes up. The fonder, the chattier. */
function emoteChance(a) {
  if (isNeglected(a)) return 0.5;      // a need should be hard to miss
  return 0.1 + 0.4 * affectionLevel(a);
}

function updateEmote(state, a) {
  if (state.tickCount % EMOTE_INTERVAL !== 0) return;
  if ((a.emoteUntil || 0) > state.tickCount) return;
  if (state.rng.next() >= emoteChance(a)) return;
  showEmote(a, state, pickEmote(state, a));
}

export function animalDef(type) { return ANIMALS[type]; }

/**
 * How many colours each animal comes in.
 *
 * Set from the width of assets/animals/farm.png when it loads, so adding a column
 * to the image is the whole job — no constant to remember to bump. Falls back
 * to the config value headlessly, where there's no image to measure.
 */
let variantCount = ANIMAL_VARIANTS;

export function setAnimalVariants(n) {
  if (Number.isFinite(n) && n >= 1) variantCount = Math.floor(n);
}

export function animalVariantCount() { return variantCount; }

/** The colour a newly bought animal turns out to be. */
export function rollVariant(state) { return state.rng.int(variantCount); }

/**
 * Clamped for drawing: a save made when the sheet had more columns than it has
 * now would otherwise index off the end of it and draw nothing.
 */
export function variantOf(animal) {
  return Math.min(animal.variant || 0, variantCount - 1);
}

/**
 * The animal a tap on this tile was aimed at.
 *
 * An animal is drawn sliding from where it was last tick (`px`,`py`) to where
 * it is now, so for most of a second its picture sits on the tile it is
 * leaving. A restless wild one is mid-step most of the time, and asking only
 * where it logically *is* made tapping one a matter of luck — so a tap counts
 * on either end of the step. Exact matches still win, so this never steals a
 * tap from an animal standing still on that tile.
 */
export function animalShownAt(state, x, y) {
  return animalAt(state, x, y)
    || (state.animals || []).find((a) => a.px === x && a.py === y)
    || null;
}

export function animalAt(state, x, y) {
  return (state.animals || []).find((a) => a.x === x && a.y === y) || null;
}

// --- names ------------------------------------------------------------------
//
// Any animal that lives here can be given a name. It is one optional string on
// the animal's own record, so it is saved with it, travels with it, and an
// animal nobody has named costs nothing. A wild one that has not been won over
// cannot be named: it is not hers yet, and most of them leave within the day.

/** Short enough to fit a toast on the phone with a sentence after it. */
export const NAME_MAX = 16;

/**
 * A name as it will be kept: control characters out, runs of space collapsed,
 * trimmed, and cut to NAME_MAX whole characters — counted by code point, so an
 * emoji is one character and is never cut in half.
 */
export function cleanName(raw) {
  const text = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...text].slice(0, NAME_MAX).join('').trim();
}

/**
 * Names an animal, or takes its name away if given nothing.
 *
 * @returns {{ok: boolean, name?: string|null, reason?: string}}
 */
export function nameAnimal(state, animal, raw) {
  if (!animal) return { ok: false, reason: 'no such animal' };
  if (animal.wild) return { ok: false, reason: 'it is still wild' };
  const name = cleanName(raw);
  if (name) animal.name = name;
  else delete animal.name;
  emitUnlessSuspended('animal:named', { id: animal.id, type: animal.type, name: name || null });
  return { ok: true, name: name || null };
}

/** What to call it mid-sentence: "Biscuit", or "the fox" if it has no name. */
export function calledAs(animal) {
  return animal?.name || `the ${animalDef(animal.type).name.toLowerCase()}`;
}

export function makeAnimal(state, type, x, y, variant = rollVariant(state)) {
  const animal = {
    id: state.nextAnimalId++,
    type,
    variant,
    x, y, px: x, py: y,
    affection: 0,
    // null rather than -Infinity: JSON turns Infinity into null anyway, so the
    // save would come back meaning something different from what was written.
    pettedAt: null,
    // They arrive fed and watered; the player shouldn't be punished for the
    // gap between buying an animal and building a trough.
    food: FOOD_DURATION,
    water: WATER_DURATION,
    progress: 0,
    stock: 0,
    facing: 'right',
    path: [],
  };
  state.animals.push(animal);
  return animal;
}

export function isHungry(a) { return a.food <= 0; }
export function isThirsty(a) { return a.water <= 0; }

/** True when an animal is missing something and so isn't producing. */
export function isNeglected(a) { return isHungry(a) || isThirsty(a); }

/** Collects milk or eggs. Resets the animal to start producing again. */
/**
 * Takes what the animal has banked, without deciding where it goes.
 *
 * Split out so a farmhand can take only as much as it can carry and leave the
 * rest on the animal, rather than the surplus evaporating into full pockets.
 *
 * @param {number} [max] how many units to take at most
 * @returns {{id: string, qty: number}|null}
 */
export function takeFromAnimal(state, animal, max = Infinity) {
  if (!animal || !isReady(animal)) return null;
  const qty = Math.min(animal.stock, max);
  if (qty <= 0) return null;

  animal.stock -= qty;
  return { id: animalDef(animal.type).produces, qty };
}

/**
 * Takes everything the animal has banked, in one go, straight into the bag.
 * Collecting one unit at a time would turn a full cow into four separate taps,
 * which is exactly the fiddliness that picking eggs off the ground already has.
 */
export function collectFrom(state, animal) {
  const taken = takeFromAnimal(state, animal);
  if (!taken) return null;

  addItem(state, taken.id, taken.qty);
  return { [taken.id]: taken.qty };
}

// --- troughs ------------------------------------------------------------

/**
 * The tile a "x,y" key names, worked out once per key.
 *
 * The animals ask where the troughs and the bales are several times a tick
 * each, and a week of catch-up is six hundred thousand ticks. Slicing the same
 * few strings apart every time was a real share of the cost of a big herd; a
 * key never means a different tile, so the answer is kept. There are only as
 * many keys as the map has tiles.
 */
const TILE_OF = new Map();
function tileOf(key) {
  let at = TILE_OF.get(key);
  if (!at) {
    const comma = key.indexOf(',');
    at = { x: +key.slice(0, comma), y: +key.slice(comma + 1) };
    TILE_OF.set(key, at);
  }
  return at;
}

/**
 * Stocked troughs of one kind, nearest first — or nothing at all, without
 * building a list, when there are none: the usual state of a farm she has been
 * away from for a day, and the question every hungry animal asks every tick.
 *
 * In the troughs' own order before sorting, so equally near ones come out in
 * the order they always did.
 */
function stockedTroughs(state, kind, a) {
  const troughs = state.troughs;
  let found = null;
  for (const key in troughs) {
    const t = troughs[key];
    if (t.kind !== kind || (t.level || 0) <= 0) continue;
    const at = tileOf(key);
    (found = found || []).push({ key, x: at.x, y: at.y, ...t });
  }
  if (!found) return NONE;
  return found.sort((p, q) => (Math.abs(p.x - a.x) + Math.abs(p.y - a.y))
                            - (Math.abs(q.x - a.x) + Math.abs(q.y - a.y)));
}

/** The same for bales with something left in them. */
function stockedBales(state, a) {
  const hay = state.hay;
  let found = null;
  for (const key in hay) {
    const bale = hay[key];
    if (hayLeft(bale) <= 0) continue;
    const at = tileOf(key);
    (found = found || []).push({ x: at.x, y: at.y, ...bale });
  }
  if (!found) return NONE;
  return found.sort((p, q) => (Math.abs(p.x - a.x) + Math.abs(p.y - a.y))
                            - (Math.abs(q.x - a.x) + Math.abs(q.y - a.y)));
}

const NONE = Object.freeze([]);

export function troughList(state) {
  return Object.entries(state.troughs || {}).map(([key, t]) => {
    const comma = key.indexOf(',');
    return { key, x: +key.slice(0, comma), y: +key.slice(comma + 1), ...t };
  });
}

/** Water is free and endless; the work is carrying it, not finding it. */
export function fillWaterTrough(state, x, y) {
  const t = state.troughs[`${x},${y}`];
  if (!t || t.kind !== 'water') return { ok: false };
  t.level = TROUGH_CAPACITY;
  emitUnlessSuspended('world:changed', { x, y });
  return { ok: true };
}

/**
 * What goes into a feed trough, chosen automatically so the player doesn't need
 * yet another picker.
 *
 * Home-grown crops first, cheapest of them, so a stray "fill" never burns the
 * eggplants. **Bought feed is only the fallback** — it costs more than the crops
 * it replaces, and exists so an empty larder doesn't mean hungry animals.
 *
 * Testing membership against CROPS rather than a list of exclusions means wood,
 * stone, eggs, milk and feed itself are all ineligible without naming them.
 */
export function pickFeed(state) {
  let best = null;
  for (const [id, qty] of Object.entries(state.inventory)) {
    if (qty < FEED_COST) continue;
    if (!CROPS[id]) continue;                          // crops only
    if (!best || ITEMS[id].sell < ITEMS[best].sell) best = id;
  }
  if (best) return best;

  return countItem(state, 'feed') >= FEED_COST ? 'feed' : null;
}

export function fillFeedTrough(state, x, y) {
  const t = state.troughs[`${x},${y}`];
  if (!t || t.kind !== 'food') return { ok: false, reason: 'not a feed trough' };

  const food = pickFeed(state);
  if (!food) {
    return { ok: false, reason: `nothing to feed them — buy feed, or spare ${FEED_COST} crops` };
  }

  removeItem(state, food, FEED_COST);
  t.level = TROUGH_CAPACITY;
  t.foodType = food;
  emitUnlessSuspended('world:changed', { x, y });
  return { ok: true, food };
}

// --- per-tick -----------------------------------------------------------

export function updateAnimals(state) {
  for (const a of state.animals) {
    a.px = a.x;
    a.py = a.y;

    // Not yet won over: a wild thing that happens to be standing on the farm.
    // It wants nothing from the troughs, makes nothing, and never goes hungry
    // — nobody is responsible for it yet. All it does is roam, and more
    // restlessly than a contented animal, which is the visible clue that it
    // is still wild.
    if (a.wild) {
      updateEmote(state, a);
      moveWild(state, a);
      continue;
    }

    // Fractional drain, so affection and appetite can move upkeep by a fraction
    // without needing a separate clock. Stored rounded to keep saves tidy.
    a.foodDebt = (a.foodDebt || 0) + foodRate(a);
    a.waterDebt = (a.waterDebt || 0) + waterRate(a);
    while (a.foodDebt >= 1) { a.foodDebt -= 1; a.food = Math.max(0, a.food - 1); }
    while (a.waterDebt >= 1) { a.waterDebt -= 1; a.water = Math.max(0, a.water - 1); }

    // Production runs only while an animal has both. Missing either simply
    // pauses the clock — progress is never lost, and neither is the animal.
    const def = animalDef(a.type);
    // A hen has nowhere to bank anything — her eggs go on the ground — so the
    // cap only applies to animals you collect from directly.
    const full = !def?.laysOnGround && (a.stock || 0) >= PRODUCE_CAP;
    // An animal that makes nothing simply never runs this. It would fall out
    // anyway — every comparison against an undefined produceTicks is false —
    // but only by accident, and a horse standing about is a case worth saying
    // out loud rather than one that happens to work.
    if (def && def.produces && !full && !isNeglected(a)) {
      if (a.progress < def.produceTicks) {
        a.workDebt = (a.workDebt || 0) + productionRate(a);
        while (a.workDebt >= 1 && a.progress < def.produceTicks) { a.workDebt -= 1; a.progress++; }
      }

      if (a.progress >= def.produceTicks) {
        if (def.laysOnGround) {
          // Only reset once the egg is actually on the ground. If there's
          // nowhere to put it the hen simply tries again next tick rather than
          // losing the egg.
          if (layEgg(state, a)) a.progress = 0;
        } else {
          a.stock = (a.stock || 0) + 1;
          a.progress = 0;
          emitUnlessSuspended('animal:ready', {
            id: a.id, type: a.type, x: a.x, y: a.y, stock: a.stock,
          });
        }
      }
    }

    updateEmote(state, a);
    // An animal the farmer is on his way to tend stands still and waits for
    // him. Without this the task follows it around and he trails after it,
    // which looks less like milking a cow than chasing one.
    if (!beingTended(state, a)) moveAnimal(state, a);
  }
}

/**
 * Drops an egg where the hen is standing, or on an adjacent free tile if that
 * one is taken. Eggs don't stack, so a hen penned somewhere already covered in
 * them just waits — nothing is lost, it simply can't lay until you tidy up.
 *
 * @returns {boolean} whether an egg was actually laid.
 */
/**
 * Can an egg sit on this tile?
 *
 * Not on water, which is what sends a duck ashore — and not on land the player
 * doesn't own, where nothing can be picked up. An egg laid on either would be
 * stranded there for good.
 */
export function canLayAt(state, x, y) {
  if (!state.grid.isOwned(x, y)) return false;
  if (isWater(state.grid.getGround(x, y))) return false;
  if (state.grid.getObject(x, y) !== OBJ.NONE) return false;
  return !state.crops[`${x},${y}`];
}

function layEgg(state, a) {
  const spots = [
    { x: a.x, y: a.y },
    { x: a.x + 1, y: a.y }, { x: a.x - 1, y: a.y },
    { x: a.x, y: a.y + 1 }, { x: a.x, y: a.y - 1 },
  ];

  for (const s of spots) {
    if (!canLayAt(state, s.x, s.y)) continue;

    state.grid.setObject(s.x, s.y, OBJ.EGG);
    emitUnlessSuspended('animal:laid', { id: a.id, type: a.type, x: s.x, y: s.y });
    emitUnlessSuspended('world:changed', { x: s.x, y: s.y });
    return true;
  }
  return false;
}

function moveAnimal(state, a) {
  const actor = actorFor(a);

  // Drink first: thirst runs out sooner than hunger.
  const wants = a.water <= SEEK_THRESHOLD ? 'water'
    : a.food <= SEEK_THRESHOLD ? 'food'
      : null;

  // Eat or drink whatever is already within reach, before going anywhere.
  //
  // This is the whole of "stop walking past full troughs". The adjacency check
  // used to live below the path-following block, which returns — so an animal
  // with a route never asked the question, and would pass within a tile of a
  // full trough on its way to the one it chose when it first got hungry. The
  // periodic re-check further down does not cover this: it fires every few
  // ticks and only when something is *nearer* than the target, while walking
  // past takes a tick or two.
  if (wants && consumeBeside(state, a, wants)) return;

  // Heading for food or water: think again now and then. The target may have
  // been drained by somebody else on the way, or a nearer one filled since —
  // and an animal that never looks up walks to the first and past the second.
  //
  // Only give up the route when there is a reason to. Dropping it
  // unconditionally and re-seeking costs a tick standing still every time,
  // because the seek sets a path and returns without stepping — measured, that
  // made a hungry herd *slower* to feed than leaving them alone. So the check
  // is cheap and the re-path is rare: keep walking unless the target is gone or
  // something is genuinely nearer now.
  //
  // `goal` is also what keeps this off the paths walked for other reasons — a
  // duck going back to its pond, a hen crossing to dry land to lay — which must
  // not be second-guessed.
  if (a.goal && a.path && a.path.length > 0
      && (state.tickCount + a.id) % TARGET_RECHECK === 0
      && !worthContinuing(state, a)) {
    a.path = [];
    a.goal = null;
  }

  // Already walking somewhere: keep going.
  if (a.path && a.path.length > 0) {
    const next = a.path.shift();
    if (state.grid.isWalkable(next.x, next.y, actor)) {
      if (next.x !== a.x) a.facing = next.x > a.x ? 'right' : 'left';
      a.x = next.x;
      a.y = next.y;
      return;
    }
    a.path = [];   // something was built across the route
  }

  // Ready to lay but standing somewhere an egg can't go — on the pond, for a
  // duck. Head for dry land; the egg waits until it gets there.
  if (wantsToLay(state, a) && !layableNearby(state, a) && seekDryLand(state, a)) return;

  if (wants) {
    if (wants === 'water' && seekWater(state, a)) return;
    if (wants === 'food' && canGraze(a) && seekHay(state, a)) return;
    if (seekTrough(state, a, wants)) return;
  }

  // Nothing needed, nothing to put down: a duck goes back to the water. Left
  // to plain wandering it drifts inland after every trip ashore to lay, which
  // is the opposite of what a duck does.
  if (actor === 'swimmer' && !isWater(state.grid.getGround(a.x, a.y))
      && seekWater(state, a, true)) {
    return;
  }

  wander(state, a);
}

/** Does this animal eat hay? Read off the table above. */
export function canGraze(a) { return !!animalDef(a?.type)?.grazes; }

/** A bale with something left in it that the animal is standing next to. */
function hayBeside(state, a) {
  // In place, with no list built: asked by every hungry grazer every tick.
  const hay = state.hay;
  for (const key in hay) {
    const bale = hay[key];
    if (hayLeft(bale) <= 0) continue;
    const at = tileOf(key);
    if (Math.abs(at.x - a.x) + Math.abs(at.y - a.y) === 1) return { x: at.x, y: at.y, ...bale };
  }
  return null;
}

function eatHay(state, a, bale) {
  if (eatFrom(state, bale.x, bale.y)) { a.food = FOOD_DURATION; a.goal = null; }
}

/**
 * Walk to the nearest bale worth walking to.
 *
 * Same shape as seekTrough, including the closest-few cap: an animal fenced
 * away from every bale shouldn't scan the whole farm every tick.
 */
function seekHay(state, a) {
  if (seekResting(state, a, 'haySearchAt')) return false;
  const bales = stockedBales(state, a);

  for (const b of bales.slice(0, 3)) {
    const path = findPath(state.grid, { x: a.x, y: a.y }, { x: b.x, y: b.y },
      { actor: actorFor(a), adjacent: true });
    if (path && path.length > 0) {
      a.path = path; a.goal = { want: 'hay', x: b.x, y: b.y }; a.haySearchAt = null;
      return true;
    }
    if (path && path.length === 0) return false;   // already there
  }
  return seekFailed(state, a, 'haySearchAt');
}

/**
 * Takes whatever this animal needs from something it is already standing beside.
 *
 * Called before anything else it might do, so a walking animal notices the
 * trough it is passing rather than completing a journey to a different one.
 * Whatever it was walking toward is forgotten — the errand is over.
 *
 * Hay before the trough for a grazer. A bale is the thing that runs out, so an
 * animal standing between the two should eat the one that would otherwise sit
 * there for ever — and a paddock with a bale in it is a paddock the player put
 * a bale in on purpose.
 *
 * @returns {boolean} whether it ate or drank, and so has used its turn
 */
function consumeBeside(state, a, wants) {
  if (wants === 'food' && canGraze(a)) {
    const bale = hayBeside(state, a);
    if (bale) { eatHay(state, a, bale); a.path = []; a.goal = null; return true; }
  }

  const trough = troughBeside(state, a, wants);
  if (trough) { drinkOrEat(state, a, trough, wants); a.path = []; a.goal = null; return true; }

  // A pond or a river is a drink like any other, and a better one: it never
  // needs refilling. An animal that can reach water never troubles you for a
  // trough again, which is most of the point of digging one.
  if (wants === 'water' && waterBeside(state, a)) {
    drinkFromWild(state, a);
    a.path = [];
    a.goal = null;
    return true;
  }
  return false;
}

/**
 * Is the thing this animal set out for still the best thing to walk to?
 *
 * False on either count: the target has nothing left in it, or something of the
 * same sort is closer than it now. Distance is straight-line tiles rather than
 * a path length — this runs on a timer for every walking animal, and pathing to
 * every trough on the farm to sort them properly would cost far more than the
 * occasional imperfect answer it buys.
 */
function worthContinuing(state, a) {
  const goal = a.goal;
  if (!goal) return false;

  const away = (t) => Math.abs(t.x - a.x) + Math.abs(t.y - a.y);
  const candidates = goal.want === 'hay'
    ? hayList(state).filter((b) => hayLeft(b) > 0)
    : troughList(state).filter((t) => t.kind === goal.want && (t.level || 0) > 0);

  const target = candidates.find((t) => t.x === goal.x && t.y === goal.y);
  if (!target) return false;                       // drained, or taken away

  const mine = away(target);
  return !candidates.some((t) => away(t) < mine);  // nothing nearer has appeared
}

/** A stocked trough of the right kind that the animal is standing next to. */
function troughBeside(state, a, kind) {
  // In place, with no list built: asked by every hungry or thirsty animal
  // every tick, and nearly always answered "no".
  const troughs = state.troughs;
  for (const key in troughs) {
    const t = troughs[key];
    if (t.kind !== kind || (t.level || 0) <= 0) continue;
    const at = tileOf(key);
    if (besideBox(at.x, at.y, 2, 1, a.x, a.y)) return { key, x: at.x, y: at.y, ...t };
  }
  return null;
}

function drinkOrEat(state, a, trough, kind) {
  const t = state.troughs[trough.key];
  if (!t || (t.level || 0) <= 0) return;

  t.level -= 1;
  a.goal = null;
  if (kind === 'water') a.water = WATER_DURATION;
  else a.food = FOOD_DURATION;

  emitUnlessSuspended('world:changed', { x: trough.x, y: trough.y });
}

/**
 * Is anyone on their way to tend this animal — the farmer, or a farmhand?
 * Either way it stands still and waits, rather than being chased around.
 */
function beingTended(state, a) {
  if (handTargeting(state, a.id)) return true;
  if (state.farmer.taskId === null) return false;
  const task = state.tasks.find((t) => t.id === state.farmer.taskId);
  return !!task && task.animalId === a.id;
}

const ORTHO = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/**
 * Within reach of a drink? Animals drink from the bank — and a duck sitting on
 * the pond is obviously in reach of it, which the bank-only test would miss on
 * a pond one tile across.
 */
function waterBeside(state, a) {
  if (isWater(state.grid.getGround(a.x, a.y))) return true;
  return ORTHO.some(([dx, dy]) => isWater(state.grid.getGround(a.x + dx, a.y + dy)));
}

function drinkFromWild(state, a) {
  a.water = WATER_DURATION;
  a.waterSearchAt = null;
}

/**
 * Nearest water within sight, searched ring by ring so the first hit is the
 * closest. Bounded hard: catch-up replays this loop hundreds of thousands of
 * times, and an unbounded scan of a 14,400-tile map would make coming back
 * from a week away crawl.
 */
function nearestWater(state, a) {
  for (let r = 1; r <= WATER_SCAN_RADIUS; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;   // ring edge
        const x = a.x + dx;
        const y = a.y + dy;
        if (isWater(state.grid.getGround(x, y))) return { x, y };
      }
    }
  }
  return null;
}

/**
 * Routes to the nearest water it can reach.
 *
 * @param {boolean} onto true to swim out into it, false to stop at the bank.
 */
function seekWater(state, a, onto = false) {
  // Nothing found last time? Don't scan again every tick; the map rarely
  // changes and the animal will still be thirsty in five minutes.
  if (a.waterSearchAt != null && state.tickCount - a.waterSearchAt < WATER_SCAN_COOLDOWN) {
    return false;
  }

  const found = nearestWater(state, a);
  if (!found) { a.waterSearchAt = state.tickCount; return false; }

  const path = findPath(state.grid, { x: a.x, y: a.y }, found,
    { actor: actorFor(a), adjacent: !onto });
  if (path && path.length > 0) { a.path = path; a.waterSearchAt = null; return true; }
  if (path && path.length === 0) return false;      // already on the bank

  a.waterSearchAt = state.tickCount;                // there but unreachable
  return false;
}

/** Routes toward the nearest stocked trough it can actually reach. */
function seekTrough(state, a, kind) {
  // One wait per kind: finding no water says nothing about feed.
  const stamp = kind === 'water' ? 'waterTroughSearchAt' : 'feedSearchAt';
  if (seekResting(state, a, stamp)) return false;
  const candidates = stockedTroughs(state, kind, a);

  // Only try the closest few: a fenced-out animal shouldn't scan the whole
  // farm every tick, and it will try again next tick anyway — or, in a
  // replay, in a minute: see SEEK_COOLDOWN.
  for (const t of candidates.slice(0, 3)) {
    const path = findPath(state.grid, { x: a.x, y: a.y }, { x: t.x, y: t.y },
      { actor: actorFor(a), adjacent: true, w: 2, h: 1 });
    if (path && path.length > 0) {
      a.path = path; a.goal = { want: kind, x: t.x, y: t.y }; a[stamp] = null;
      return true;
    }
    if (path && path.length === 0) return false;   // already there
  }
  return seekFailed(state, a, stamp);
}

/** Is this animal sitting on a finished product it can't put down here? */
function wantsToLay(state, a) {
  const def = animalDef(a.type);
  return !!def?.laysOnGround && !isNeglected(a) && a.progress >= def.produceTicks;
}

function layableNearby(state, a) {
  return canLayAt(state, a.x, a.y)
    || ORTHO.some(([dx, dy]) => canLayAt(state, a.x + dx, a.y + dy));
}

/** Routes to the nearest tile an egg could actually be left on. */
function seekDryLand(state, a) {
  for (let r = 1; r <= WATER_SCAN_RADIUS; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = a.x + dx;
        const y = a.y + dy;
        if (!canLayAt(state, x, y)) continue;
        if (!state.grid.isWalkable(x, y, actorFor(a))) continue;

        const path = findPath(state.grid, { x: a.x, y: a.y }, { x, y }, { actor: actorFor(a) });
        if (path && path.length > 0) { a.path = path; return true; }
        if (path) return false;                    // already ashore
      }
    }
  }
  return false;
}

/**
 * How something still wild gets about: along a route if it has one — running
 * from a tap, or being shooed — and otherwise restlessly.
 *
 * `fleeing` lasts exactly as long as the route does. It is what makes a run
 * worth the name: an animal mid-flight can't be fussed over (see befriend in
 * sim/wildlife.js), so every tap that counts is one that had to catch it
 * standing still somewhere new.
 */
function moveWild(state, a) {
  const actor = actorFor(a);
  const wasFleeing = !!a.fleeing;
  if (a.path && a.path.length > 0) {
    const next = a.path.shift();
    if (state.grid.isWalkable(next.x, next.y, actor)) {
      if (next.x !== a.x) a.facing = next.x > a.x ? 'right' : 'left';
      a.x = next.x;
      a.y = next.y;
      if (a.path.length === 0) a.fleeing = false;
      catchBreath(state, a, wasFleeing);
      return;
    }
    a.path = [];   // something was built across the route
  }
  a.fleeing = false;
  catchBreath(state, a, wasFleeing);
  wander(state, a, WILD_WANDER_CHANCE);
}

/**
 * The end of a run: a moment to catch its breath, which is also the sign that
 * it can be approached again. A shooed one doesn't stop — it's leaving.
 */
function catchBreath(state, a, wasFleeing) {
  if (wasFleeing && !a.fleeing && !a.leaving) showEmote(a, state, 'sweat');
}

function wander(state, a, chance = WANDER_CHANCE) {
  if (!state.rng.chance(chance)) return;

  const actor = actorFor(a);
  const open = ORTHO
    .map(([dx, dy]) => ({ dx, dy, x: a.x + dx, y: a.y + dy }))
    .filter((d) => state.grid.isWalkable(d.x, d.y, actor));
  if (open.length === 0) return;

  // A duck heads for the water when it has nothing better to do — but not when
  // it's carrying an egg it needs dry land to put down.
  let choices = open;
  if (actor === 'swimmer' && !wantsToLay(state, a)) {
    const wet = open.filter((d) => isWater(state.grid.getGround(d.x, d.y)));
    if (wet.length) choices = wet;
  }

  const move = choices[state.rng.int(choices.length)];
  if (move.dx !== 0) a.facing = move.dx > 0 ? 'right' : 'left';
  a.x = move.x;
  a.y = move.y;
}
