// The game state object and its serialization. This is the single source of
// truth that gets written to localStorage and replayed during catch-up.

import { SAVE_VERSION, MAP_W, MAP_H, START_MONEY, START_INVENTORY } from './config.js';
import { Grid } from './world/grid.js';
import { generateWorld, startingBarnAnchor } from './world/worldgen.js';
import { placeStructure, reconcileBuildings } from './sim/build.js';
import { reconcileCrates } from './sim/crates.js';
import { reconcileHay } from './sim/hay.js';
import { reconcileFish } from './sim/fish.js';
import { reconcileBalloons } from './sim/balloons.js';
import { reconcileLanterns } from './sim/lanterns.js';
import { reconcileLeaves } from './sim/thanksgiving.js';
import { reconcilePresents, reconcileSnowflakes } from './sim/christmas.js';
import { reconcileHolidayDecor } from './sim/holidaydecor.js';
import { reconcileGourdDecor } from './sim/gourddecor.js';
import { reconcileWildlife } from './sim/wildlife.js';
import { newAchievementRecord } from './sim/achievements.js';
import { newEventRecord, backfillBirthday } from './sim/events.js';
import { seedStartingMushrooms } from './sim/mushrooms.js';
import { newMarket } from './sim/market.js';
import { newCity, cityToJSON, cityFromJSON } from './sim/city.js';
import { newSanctuary, sanctuaryToJSON, sanctuaryFromJSON, reconcileSanctuary } from './sim/sanctuary.js';
// For what it registers: the decorations out of the bag are pieces a saved
// city may be holding, and loading one drops any piece it does not know.
import './sim/bagdecor.js';
import { reconcileFlowers } from './sim/flowers.js';
import { startingPlot } from './world/land.js';
import { makeRng } from './engine/rng.js';

/** @returns {object} a fresh game */
export function newGame(seed = (Date.now() ^ 0x5f3759df) >>> 0) {
  const rng = makeRng(seed);
  const { grid, spawn } = generateWorld(rng);

  const state = {
    version: SAVE_VERSION,
    seed,
    rng,
    tickCount: 0,
    lastTickTime: Date.now(),
    money: START_MONEY,
    grid,
    farmer: { x: spawn.x, y: spawn.y, dir: 'down', facing: 'right', taskId: null, path: [], trail: [], work: 0 },
    animals: [],
    nextAnimalId: 1,
    hands: [],          // hired farmhands; see sim/farmhand.js
    nextHandId: 1,
    crops: {},
    mushrooms: {},   // tile key -> mushroom id; see sim/mushrooms.js
    journal: {},     // mushroom id -> how many you have ever picked
    flowers: {},     // tile key -> {kind, hue, sat, split}; see sim/flowers.js
    flowerJournal: {},  // kind -> {picked, hues[]}
    wetUntil: {},    // tileKey -> tick at which watered soil dries out
    tillDir: {},     // tileKey -> 'h' | 'v', the axis of the row it was tilled in
    buildings: [],   // multi-tile structures; the grid only marks their footprint
    nextBuildingId: 1,
    troughs: {},
    crates: {},     // tile key -> {item, qty}; see sim/crates.js
    hay: {},        // tile key -> {left}; see sim/hay.js
    tools: {},      // tile key -> buildable kind; see sim/tools.js
    pots: {},       // tile key -> true; see sim/pots.js
    fish: {},       // tile key -> fish id; see sim/fish.js
    fishJournal: {},   // fish id -> how many you have ever landed
    achievements: newAchievementRecord(),   // see sim/achievements.js
    events: newEventRecord(),   // what each seasonal event turned up; see sim/events.js
    balloons: {},   // tile key -> {colour}; only during her birthday week
    wildJournal: {},   // wild kind -> {met, befriended}; see sim/wildlife.js
    wildArrivals: [],  // ticks of recent arrivals, for the daily limit
    party: { on: false, day: null, prizePending: false, given: [] },
    lanterns: {},   // tile key -> {face}; only in October, see sim/lanterns.js
    halloween: { on: false, day: null },
    gourdDecor: {},   // tile key -> gourd type; see sim/gourddecor.js
    leaves: {},     // tile key -> {kind}; only in November, see sim/thanksgiving.js
    thanksgiving: { on: false, day: null, turkeyDue: false },
    presents: {},   // tile key -> {wrap}; only in December, see sim/christmas.js
    snowflakes: {},   // tile key -> {kind}; likewise
    christmas: { on: false, day: null, visitorDue: false },
    holidayDecor: {},   // tile key -> decoration id; see sim/holidaydecor.js
    tasks: [],
    nextTaskId: 1,
    // See TESTING in config.js — a real farm starts with just a few seeds.
    inventory: { ...START_INVENTORY },
    market: newMarket(),
    // The second map, built with money. See sim/city.js.
    city: newCity(),
    // The third map, where befriended animals can live. See sim/sanctuary.js.
    sanctuary: newSanctuary(),
  };

  // Every farm starts with one barn. It gives the opening view a centre to sit
  // around, and means keeping animals is something the player can work toward
  // from day one rather than only after saving 50 wood and 20 stone.
  const barn = startingBarnAnchor(spawn);
  placeStructure(state, 'barn', barn.x, barn.y);

  // A couple in plain sight by the barn, so foraging is something you find on
  // the first look round rather than an hour in. See sim/mushrooms.js.
  seedStartingMushrooms(state, spawn);

  return state;
}

/** Plain-JSON snapshot for localStorage. */
export function serialize(state) {
  return {
    version: SAVE_VERSION,
    seed: state.seed,
    rngState: state.rng.getState(),
    tickCount: state.tickCount,
    lastTickTime: state.lastTickTime,
    money: state.money,
    map: state.grid.toJSON(),
    farmer: state.farmer,
    animals: state.animals,
    nextAnimalId: state.nextAnimalId,
    hands: state.hands,
    nextHandId: state.nextHandId,
    crops: state.crops,
    mushrooms: state.mushrooms,
    flowers: state.flowers,
    flowerJournal: state.flowerJournal,
    journal: state.journal,
    wetUntil: state.wetUntil,
    tillDir: state.tillDir,
    buildings: state.buildings,
    nextBuildingId: state.nextBuildingId,
    troughs: state.troughs,
    crates: state.crates,
    hay: state.hay,
    tools: state.tools,
    pots: state.pots,
    fish: state.fish,
    fishJournal: state.fishJournal,
    achievements: state.achievements,
    events: state.events,
    balloons: state.balloons,
    wildJournal: state.wildJournal,
    wildArrivals: state.wildArrivals,
    party: state.party,
    lanterns: state.lanterns,
    halloween: state.halloween,
    gourdDecor: state.gourdDecor,
    leaves: state.leaves,
    thanksgiving: state.thanksgiving,
    presents: state.presents,
    snowflakes: state.snowflakes,
    christmas: state.christmas,
    holidayDecor: state.holidayDecor,
    tasks: state.tasks,
    nextTaskId: state.nextTaskId,
    inventory: state.inventory,
    market: state.market,
    city: cityToJSON(state.city),
    sanctuary: sanctuaryToJSON(state.sanctuary),
  };
}

function emptyMap() {
  const grid = new Grid(MAP_W, MAP_H);
  const centre = startingPlot({ x: Math.floor(MAP_W / 2), y: Math.floor(MAP_H / 2) });
  grid.own(centre.px, centre.py);
  return grid.toJSON();
}

/** Inverse of serialize(). Assumes migrations already ran. */
export function deserialize(data) {
  const rng = makeRng(data.seed >>> 0);
  rng.setState(data.rngState >>> 0);

  const state = {
    version: data.version,
    seed: data.seed,
    rng,
    tickCount: data.tickCount || 0,
    lastTickTime: data.lastTickTime || Date.now(),
    money: data.money || 0,
    // The fallback can only be reached by calling deserialize directly — both
    // loadSave and validateSave refuse a save with no map. It still grants the
    // starting cell, because a grid that owns nothing is a grid where nothing
    // can walk, which is a far more confusing failure than an empty map.
    grid: Grid.fromJSON(data.map || emptyMap()),
    farmer: data.farmer,
    animals: data.animals || [],
    nextAnimalId: data.nextAnimalId || 1,
    hands: data.hands || [],
    nextHandId: data.nextHandId || 1,
    crops: data.crops || {},
    mushrooms: data.mushrooms || {},
    flowers: data.flowers || {},
    flowerJournal: data.flowerJournal || {},
    journal: data.journal || {},
    wetUntil: data.wetUntil || {},
    tillDir: data.tillDir || {},
    buildings: data.buildings || [],
    nextBuildingId: data.nextBuildingId || 1,
    troughs: data.troughs || {},
    // Farms saved before crates existed simply have none.
    crates: data.crates || {},
    // Farms saved before hay bales existed simply have none.
    hay: data.hay || {},
    // Farms saved before tools could be hung up simply have none.
    tools: data.tools || {},
    // Farms saved before flower pots existed simply have none.
    pots: data.pots || {},
    // Farms saved before there were fish in the water simply have none.
    fish: data.fish || {},
    fishJournal: data.fishJournal || {},
    // Deliberately not migrated. A farm saved before achievements existed has
    // no record of what it has already done — nothing counts eggs picked up
    // last week — and back-filling from what happens to be standing on it now
    // would hand out some awards and not others for no reason the player could
    // see. Everyone starts from zero; the standing ones (ten barns, a house)
    // come back the moment the next one goes up.
    achievements: data.achievements || newAchievementRecord(),
    // Farms saved before the Events journal start it empty, and the birthday
    // section is filled in once from the animals on the farm — see below.
    events: data.events || { ...newEventRecord(), birthdayChecked: false },
    // Farms saved before the birthday week simply have neither. `on` is
    // recomputed at boot from the real date (see noteParty), so a save carried
    // across the end of the week never keeps the balloons flying.
    balloons: data.balloons || {},
    // Farms saved before wild animals existed have met nobody yet.
    wildJournal: data.wildJournal || {},
    wildArrivals: data.wildArrivals || [],
    party: data.party || { on: false, day: null, prizePending: false, given: [] },
    // Farms saved before the first October have neither. `on` is recomputed
    // at boot from the real date, the same as the balloons'.
    lanterns: data.lanterns || {},
    halloween: data.halloween || { on: false, day: null },
    gourdDecor: data.gourdDecor || {},
    // Farms saved before the first November have neither. `on` is recomputed
    // at boot from the real date, like the others.
    leaves: data.leaves || {},
    thanksgiving: data.thanksgiving || { on: false, day: null, turkeyDue: false },
    // And farms saved before the first December have none of these.
    presents: data.presents || {},
    snowflakes: data.snowflakes || {},
    christmas: data.christmas || { on: false, day: null, visitorDue: false },
    holidayDecor: data.holidayDecor || {},
    tasks: data.tasks || [],
    nextTaskId: data.nextTaskId || 1,
    inventory: data.inventory || {},
    market: data.market || newMarket(),
    // Farms from before the city have an empty one waiting.
    city: cityFromJSON(data.city),
    // And farms from before the sanctuary have an empty one of those.
    sanctuary: sanctuaryFromJSON(data.sanctuary),
  };

  // The grid's building marks are an index over state.buildings, and an index
  // can go stale. Putting it right on load is cheap and stops a farm carrying a
  // wrong answer around with it forever.
  reconcileFlowers(state);
  const fixed = reconcileBuildings(state);
  if (fixed.cleared || fixed.restored) {
    console.warn(`building marks repaired on load: ${fixed.cleared} stale, ${fixed.restored} missing`);
  }
  const crates = reconcileCrates(state);
  if (crates.adopted || crates.dropped) {
    console.warn(`crate records repaired on load: ${crates.adopted} adopted, ${crates.dropped} dropped`);
  }
  const swimming = reconcileFish(state);
  if (swimming.dropped || swimming.forgotten) {
    console.warn(`fish cleared on load: ${swimming.dropped} of a species that no longer exists, `
      + `${swimming.forgotten} journal entries`);
  }
  const strays = reconcileWildlife(state);
  if (strays.dropped) {
    console.warn(`wild animals cleared on load: ${strays.dropped} of a kind that no longer exists`);
  }
  const floating = reconcileBalloons(state);
  if (floating.dropped) {
    console.warn(`balloons cleared on load: ${floating.dropped} on land no longer owned`);
  }
  // One-off: a farm that had its birthday week before the Events journal
  // existed gets its mythical horses counted from the ones standing on it.
  if (backfillBirthday(state)) {
    const found = Object.values(state.events.birthday.mythicals).reduce((a, b) => a + b, 0);
    if (found) console.info(`events journal: counted ${found} mythical horses already on the farm`);
  }
  const lit = reconcileLanterns(state);
  if (lit.dropped) {
    console.warn(`jack-o'-lanterns cleared on load: ${lit.dropped} on land no longer owned`);
  }
  const fallen = reconcileLeaves(state);
  if (fallen.dropped) {
    console.warn(`leaves cleared on load: ${fallen.dropped} on land no longer owned`);
  }
  const wrapped = reconcilePresents(state);
  if (wrapped.dropped) {
    console.warn(`presents cleared on load: ${wrapped.dropped} on land no longer owned`);
  }
  const snowed = reconcileSnowflakes(state);
  if (snowed.dropped) {
    console.warn(`snowflakes cleared on load: ${snowed.dropped} on land no longer owned`);
  }
  const decked = reconcileHolidayDecor(state);
  if (decked.dropped) {
    console.warn(`holiday decorations cleared on load: ${decked.dropped}`);
  }
  const setOut = reconcileGourdDecor(state);
  if (setOut.dropped) {
    console.warn(`gourd decorations cleared on load: ${setOut.dropped}`);
  }
  const homeless = reconcileSanctuary(state);
  if (homeless.returned || homeless.dropped) {
    console.warn(`sanctuary repaired on load: ${homeless.returned} brought home, ${homeless.dropped} of a kind that no longer exists`);
  }
  const bales = reconcileHay(state);
  if (bales.adopted || bales.dropped) {
    console.warn(`hay records repaired on load: ${bales.adopted} adopted, ${bales.dropped} dropped`);
  }
  return state;
}
