// Minimal no-framework test runner: `node tests/run.js`
//
// Only headless modules are testable here (engine/, world/, sim/, state.js).
// Anything under render/ or ui/ touches the DOM by design and is verified in
// the browser instead.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { makeRng, hash2d } from '../js/engine/rng.js';
import { Grid } from '../js/world/grid.js';
import { GROUND, OBJ, isTilled, isWater, objDef } from '../js/world/tiledefs.js';
import { generateWorld, startingBarnAnchor } from '../js/world/worldgen.js';
import { findPath, besideBox, insideBox } from '../js/world/pathfind.js';
import { Camera } from '../js/render/camera.js';
import {
  PLOT, plotOfTile, plotBounds, plotIndex, startingPlot, landPrice, nextLandPrice,
  canBuyPlot, buyPlot, buyablePlots, totalPlots, ownedCount, middlePlot,
} from '../js/world/land.js';
import { expandSaveToCells, centreCellIndex } from '../js/world/expand.js';
import {
  updateWeeds, canSprout, countWeeds, WEED_INTERVAL, WEED_MAX_FRACTION,
} from '../js/sim/weeds.js';
import {
  MUSHROOMS, MUSHROOMS_BY_ID, SPECIES, MUSHROOM_MAX_FRACTION, MUSHROOM_INTERVAL, sprout, forage,
  mushroomAt, rollSpecies, journalCount, journalFound, journalRows,
  canSprout as canSproutShroom, COLOURS_PER_SPECIES, rollColour, isRainbow, mushroomDef, COLOURS as SHROOM_COLOURS,
  GENERATED_COLOURS, COLOUR_WEIGHT,
} from '../js/sim/mushrooms.js';
import { expandSheet, DRAWN, LIME_COLUMN, LIME, DRAWN_KINDS, GENERATED_KINDS } from '../tools/make-mushroom-colours.mjs';
import {
  DESIGNS as MUSHROOM_DESIGNS, buildKind, RAINBOW as MUSHROOM_RAINBOW, CAPS as MUSHROOM_CAPS,
} from '../tools/mushroom-kinds.mjs';
import {
  DESIGNS as FLOWER_DESIGNS, PALETTE as FLOWER_PALETTE, build as buildFlower,
  drawKinds as drawFlowerKinds,
} from '../tools/make-flower-kinds.mjs';
import {
  addTask, cancelTask, prioritizeTask, taskForTile, tillRow, queueTillRow, clearBuildSite,
  followTargets, taskCovering, taskLabel,
} from '../js/sim/tasks.js';
import { TOOLS } from '../js/ui/toolbar.js';
import {
  CROPS, SOIL_DRY_TICKS, plantCrop, waterTile, harvestCrop,
  cropAt, isRipe, isStalled, spoilRemaining, SPOIL_TICKS, updateCrops, seedIdFor,
} from '../js/sim/crops.js';
import {
  ROTATION_TICKS, STAPLE_SEEDS, ROTATING_COUNT, ROTATING_TIERS, stockedSeedCrops, buyList, sellList,
  buy, sell, sellAll, buyAnimal, canBuyAnimal, canPlaceAnimal, MATERIALS,
  hireHand, canHireHand, handRow, sellGroups, groupValue, animalList, stockCount,
} from '../js/sim/shop.js';
import { ITEMS, ITEM_GROUPS, itemGroup, countItem } from '../js/sim/inventory.js';
import {
  HAND_PRICE, HAND_CAPACITY, carriedTotal, isFull, handCount, handCapacity,
} from '../js/sim/farmhand.js';
import {
  CRATE_CAPACITY, crateAt, crateAccepts, crateRoom, depositInto, emptyCrate,
  findCrateFor, reconcileCrates,
} from '../js/sim/crates.js';
import { HAY_HELPINGS, hayAt, hayLeft, reconcileHay } from '../js/sim/hay.js';
import { toolAt, toolList } from '../js/sim/tools.js';
import { DECOR, decorList, salvageValue, canPlaceDecor, placeDecor } from '../js/sim/decor.js';
import { potAt, potList, removePot } from '../js/sim/pots.js';
import {
  FISH, FISH_IDS, FISH_INTERVAL, CAST_RANGE, fishAt, fishList, fishCap, waterTiles,
  spawnFish, standFor, landFish, itemFor, caughtBefore, caughtCount, kindsCaught,
  FISH_HARD_CAP,
} from '../js/sim/fish.js';
import { movableAt, canMoveTo, moveTo } from '../js/sim/moving.js';
import { WILD_KINDS, WILD_IDS, TURKEY_KINDS, TURKEY_IDS } from '../js/sim/wildkinds.js';
import {
  thanksgivingDay, isThanksgivingSeason, isThanksgiving, noteThanksgiving, leafAt, leafList, dropLeaf,
  collectLeaf, updateLeaves, canLeafFall, LEAF_INTERVAL, LEAF_CAP, LEAF_IDS, LEAF_KINDS,
} from '../js/sim/thanksgiving.js';
import {
  recordLeaf, leafCount, leavesCollected, foundEveryLeaf, befriendedEveryTurkey,
} from '../js/sim/events.js';
import { nextTurkey, rollKind, TURKEY_RETRY, SCARE_INTERVAL, updateWildlife } from '../js/sim/wildlife.js';
import { SEEK_COOLDOWN, updateAnimals, cleanName, nameAnimal, calledAs, NAME_MAX } from '../js/sim/animals.js';
import {
  drawLeafSheet, drawTurkeySheet, LEAVES as LEAF_DESIGNS, TURKEY_COLOURS,
} from '../tools/make-thanksgiving.mjs';
import {
  isChristmasSeason, isChristmas, noteChristmas, presentAt, presentList, spawnPresent, openPresent,
  snowflakeAt, snowflakeList, dropSnowflake, collectSnowflake, canSnowSettle,
  PRESENT_INTERVAL, PRESENT_CAP, PRESENT_WRAPS, SNOWFLAKE_INTERVAL, SNOWFLAKE_CAP,
  HOLIDAY_DECOR, HOLIDAY_DECOR_IDS, SNOWFLAKE_KINDS, SNOWFLAKE_IDS,
} from '../js/sim/christmas.js';
import {
  holidayDecorAt, holidayDecorList, canPlaceHolidayDecor, placeHolidayDecor, isHolidayDecor,
} from '../js/sim/holidaydecor.js';
import {
  recordDecoration, recordSnowflake, decorationCount, snowflakeCount, snowflakesCollected,
  unwrappedEveryDecoration, foundEverySnowflake, befriendedEveryVisitor,
} from '../js/sim/events.js';
import { HOLIDAY_KINDS, HOLIDAY_IDS } from '../js/sim/wildkinds.js';
import { bagDecorKind, isBagDecor } from '../js/sim/bagdecor.js';
import { winterise, WINTER_PLAN, SNOW, isOpaqueTile } from '../js/render/winterart.js';
import { getPref, setPref, forgetPrefs, followTheSeason } from '../js/engine/prefs.js';
import { nextVisitor } from '../js/sim/wildlife.js';
import {
  drawPresentSheet, drawDecorSheet, drawSnowflakeSheet, drawHolidayAnimalSheet, drawFestiveSheet,
  drawTreeSheet, BIG_TREES,
  DECORATIONS as DECOR_DESIGNS, SNOWFLAKES as SNOWFLAKE_DESIGNS, ANIMALS as HOLIDAY_DESIGNS, WRAPS,
} from '../tools/make-christmas.mjs';
import {
  WILD_CAP, WILD_STAY, WILD_INTERVAL, WILD_PER_DAY, LEAVE_TIMEOUT, wildOnes, spawnWild, befriend, shoo,
  arrivalsToday, intimidate, fleeRange, triggerRadius,
  hasMet, kindsMet, journalRows as wildJournalRows, reconcileWildlife,
} from '../js/sim/wildlife.js';
import {
  BALLOON_CAP, BALLOON_INTERVAL, BALLOON_COLOURS, MYTHICALS, partyWindow, isPartyDay,
  noteParty, balloonAt, balloonList, spawnBalloon, popBalloon, updateBalloons,
  canBalloonSpawn, reconcileBalloons, nextMythical,
} from '../js/sim/balloons.js';
import {
  isHalloweenSeason, noteHalloween, lanternAt, lanternList, spawnLantern, popLantern, updateLanterns,
  canLanternSpawn, LANTERN_INTERVAL, LANTERN_CAP, LANTERN_FACES, SEEDS as LANTERN_SEEDS, LANTERN_NAMES,
} from '../js/sim/lanterns.js';
import {
  eventRows, recordHarvest, recordLantern, backfillBirthday, mythicalCount, lanternCount, gourdCount,
  grewEveryGourd, foundEveryFace, foundEveryMythical, recordMythical,
} from '../js/sim/events.js';
import {
  decorGourdAt, gourdDecorList, canPlaceGourd, placeGourd, DECOR_SEEDS,
} from '../js/sim/gourddecor.js';
import { GOURDS, isGourd } from '../js/sim/crops.js';
import {
  drawGourdSheet, drawLanternSheet, STAGES as GOURD_STAGES, RIPE as GOURD_RIPE, FACES as LANTERN_FACE_DESIGNS,
} from '../tools/make-gourds.mjs';
import {
  ACHIEVEMENTS, count, isEarned, earnedCount, rows as awardRows, earnedSince,
  checkAchievements, noteTaskResult, notePlayDay, dayBefore, bump, achievementDef,
  notePet,
} from '../js/sim/achievements.js';
import {
  ANIMALS, GIFT_ANIMALS, NOT_FOR_SALE, TROUGH_CAPACITY, FEED_COST, FOOD_DURATION, WATER_DURATION, SEEK_THRESHOLD,
  foodRate, waterRate, canGraze, TARGET_RECHECK,
  makeAnimal, collectFrom, isNeglected, fillWaterTrough, fillFeedTrough, pickFeed, animalDef,
  petAnimal, pickEmote, currentEmote, animalAt, isReady, PRODUCE_CAP,
  setAnimalVariants, animalVariantCount, variantOf, isThirsty, SWIMMERS, canLayAt,
  AFFECTION_MAX, PET_GAIN, PET_COOLDOWN, EMOTE_TICKS,
} from '../js/sim/animals.js';
import {
  BUILDABLES, canPlaceAt, canAfford, footprint, troughAnchorAt,
  completeBuild, demolish, structureAt, buildingAt, animalCapacity, BARN_CAPACITY,
  placeStructure, buildDef, kindForGround, isReserved, canCompleteBuild,
  pendingWaterTiles, pendingGroundTiles, footprint as buildFootprint,
  barnCost, barnWork, barnCapacity, snapBarn, reservedTiles, refundFor, sizeOf,
  BARN_LIMITS, HOUSE_LIMITS, houseCost, houseWork, BUILD_GROUPS, buildGroup,
  costLabel, placementProblem, reconcileBuildings,
} from '../js/sim/build.js';
import { SPRITES, TOWN, WATER, RIVER, HOUSE, DECORATIONS } from '../js/render/sprites.js';
import {
  TRADED, BASE_SHARE, PRICE_FLOOR, PRICE_CEILING, GLUT_RATIO, TICKS_PER_DAY, newMarket, priceOf,
  priceMultiplier, recordSale, updateMarket, basePrice, marketRows, multiplierFor,
  glutRatio,
} from '../js/sim/market.js';
import { barnGrid, houseGrid } from '../js/render/tilerender.js';
import {
  FLOWERS, FLOWER_KINDS, WILD_HUES, HUE_STEP, makeGenome, rollWildGenome, readSeedId, isFlowerSeed,
  seedIdFor as flowerSeedId, blendHue, crossGenomes, isCross, seedName, petalHue, toneCount,
} from '../js/sim/flowergenes.js';
import {
  plant as plantFlower, pick as pickFlower, flowerAt, canBloom, canPlantAt, pickedCount,
  hasFound, seedGroups, FLOWER_INTERVAL, FLOWER_MAX_FRACTION, wildCount,
  breedAt, totalCap, BREED_INTERVAL, water as waterFlower, isWatered, FLOWER_WET_TICKS,
} from '../js/sim/flowers.js';
import { palette, KEYS, flowerCanvas, cacheSize, CACHE_LIMIT } from '../js/render/flowerart.js';
import { decodePng } from '../tools/png.mjs';
import {
  riverPieceAt, autotileQuadrants, isWaterAt, isDirtAt as isDirt,
} from '../js/render/tilerender.js';
import { addItems } from '../js/sim/inventory.js';
import { newGame as newGameRaw, serialize, deserialize } from '../js/state.js';
import { tick } from '../js/sim/tick.js';
import {
  migrate, Autosaver, exportSave, validateSave, loadSave, listBackups, backupKey,
} from '../js/engine/save.js';
import { runCatchup, GameLoop, discardSkipped } from '../js/engine/loop.js';
import { anythingMoving } from '../js/render/renderer.js';
import { animalSprite } from '../js/render/entityrender.js';
import { EMOTES } from '../js/render/sprites.js';
import {
  on, suspend, resume, startTally, stopTally, emitUnlessSuspended,
} from '../js/engine/events.js';
import { buildSummary } from '../js/ui/summary.js';
import {
  LINES, LINE_MACHINE_CAP, MACHINE_PRICE, lineRate, setLine, lineOn,
} from '../js/sim/factory.js';
import {
  FLOOR_PRICE, cityStructureAt, ownsTile, NOT_OWNED, runTiles, cityRunPlan, cityBuildRun, cityDef,
} from '../js/sim/city.js';
import { runPiece, fencePiece } from '../js/render/cityrender.js';
import { FACTORY, CITY } from '../js/render/sprites.js';
import {
  updateCity, housingCapacity, openShops, workingMachines, folkWanted, CAR_REST_MIN, CAR_REST_SPREAD, cityMarketEffect, cityFavours, CITY_INTERVAL,
  RESIDENTS_PER_TILE, AMENITY_BONUS, AMENITY_CAP, POPULATION_TIME, FOLK_MAX, VEHICLE_MAX, FOLK_REST_MIN,
  SHOP_APPETITE, SHOP_APPETITE_CAP, CITY_FULL_POPULATION, CITY_PREMIUM_MAX,
} from '../js/sim/citylife.js';
import { cityAppetite } from '../js/sim/market.js';
import {
  CITY_GROUND, CITY_BUILDABLES, CITY_GROUPS, CITY_REFUND, ROAD_PRICE, PAVEMENT_PRICE, APARTMENT_LIMITS,
  cityGroup, cityBuild, cityDemolish, cityCost, cityRefund, cityPlacementProblem, cityGroundAt, cityToJSON,
} from '../js/sim/city.js';
import { buildRoadStrip, ROAD_PIECES, ROAD_SOURCES } from '../js/render/cityart.js';
import { cityBuildingGrid, wallRows } from '../js/render/cityrender.js';
import { buildDemoCity, buildDemoSanctuary } from '../js/sim/democity.js';
import {
  SANCTUARY_BUILDABLES, SANCTUARY_GROUPS, PEN_LIMITS, TILES_PER_ANIMAL, COMFORT_BONUS, DONATION_PER_KIND,
  DONATION_BOX_DAYS, SANCTUARY_INTERVAL, penCost, pens, penCapacity, penComforts, residentsOf, sanctuaryCapacity,
  canSendToSanctuary, sendToSanctuary, bringHome, sanctuaryDemolish, isSanctuaryKind, kindsKept, donationsPerDay,
  collectDonations, updateSanctuary, visitorsWanted, residentAt, residentMoveProblem, moveResident,
} from '../js/sim/sanctuary.js';
import { CITY_TOOLS, SANCTUARY_TOOLS } from '../js/ui/toolbar.js';
import { CITY_W, CITY_H, CITY_LOT_PRICE_STEP, SANCTUARY_LOT_PRICE_STEP } from '../js/config.js';
import {
  TICK_MS, SAVE_VERSION, FARMER_SPEED, MAP_W, MAP_H, CELL_W, CELL_H, SAVE_KEY,
  TILE, ANIMAL_VARIANTS, MAX_CATCHUP_TICKS, CATCHUP_CHUNK,
} from '../js/config.js';

let passed = 0;
const failures = [];

/**
 * Tests are collected here and run one at a time at the end of the file.
 *
 * They used to run as they were declared, with async ones left to finish in
 * the background — which meant an async test's `await` handed control to the
 * *next* tests while its event listeners were still registered. A later test
 * that fired `task:done` would be counted by an earlier test's listener, and
 * the failure appeared in the innocent test. Sequential is slower by nothing
 * measurable and removes a whole class of confusing failure.
 */
const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

async function runAll() {
  for (const { name, fn } of tests) {
    try {
      await fn();
      passed++;
    } catch (err) {
      failures.push({ name, err });
    }
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}

/**
 * Two fresh farms from one seed, sharing a clock.
 *
 * newGame() stamps lastTickTime from the wall clock, so two games built on
 * either side of a millisecond boundary differ by 1ms and any whole-state
 * comparison fails spuriously. Aligning the clock keeps these tests about what
 * they actually claim to test: that the simulation itself is deterministic.
 */
/**
 * Every test below predates land ownership and works wherever on the map it
 * likes, so `newGame` here hands over the whole valley. The land tests call
 * `newGameRaw` to get a farm with the single plot a real new game starts with.
 */
function newGame(seed) { return ownEverything(newGameRaw(seed)); }

/** A grid that is entirely owned — the pre-ownership Grid, for tests about tiles. */
function openGrid(w, h) {
  const g = new Grid(w, h);
  for (let i = 0; i < Math.ceil(w / PLOT) * Math.ceil(h / PLOT); i++) g.owned.add(i);
  return g;
}

/**
 * Hands a farm the whole map. Land ownership is its own feature with its own
 * tests; every other test predates it and works wherever it likes, so helpers
 * that aren't about land opt out of the boundary rather than dodging it.
 */
/**
 * A farm as it would have been saved before the 3x3 world: one 40x40 map with
 * no ownership recorded, coordinates running 0..39.
 *
 * Built by taking the middle cell of a current farm and shifting everything
 * back by one cell — the exact inverse of the migration, which is what makes it
 * a fair test of it rather than a fabricated shape the game never wrote.
 */
function oldWorldSave(state) {
  const data = JSON.parse(JSON.stringify(serialize(state)));
  data.version = 1;

  data.map = { w: CELL_W, h: CELL_H, ground: [], objects: [] };
  for (let y = 0; y < CELL_H; y++) {
    for (let x = 0; x < CELL_W; x++) {
      data.map.ground.push(state.grid.getGround(x + CELL_W, y + CELL_H));
      data.map.objects.push(state.grid.getObject(x + CELL_W, y + CELL_H));
    }
  }

  const back = (p) => { p.x -= CELL_W; p.y -= CELL_H; };
  back(data.farmer);
  (data.farmer.path || []).forEach(back);
  (data.farmer.trail || []).forEach(back);
  for (const a of data.animals || []) {
    back(a);
    if (typeof a.px === 'number') { a.px -= CELL_W; a.py -= CELL_H; }
    (a.path || []).forEach(back);
  }
  for (const b of data.buildings || []) back(b);
  for (const t of data.tasks || []) back(t);
  for (const key of ['crops', 'wetUntil', 'tillDir', 'troughs']) {
    const out = {};
    for (const [k, v] of Object.entries(data[key] || {})) {
      const comma = k.indexOf(',');
      out[`${+k.slice(0, comma) - CELL_W},${+k.slice(comma + 1) - CELL_H}`] = v;
    }
    data[key] = out;
  }
  return data;
}

function ownEverything(s) {
  for (let i = 0; i < totalPlots(s); i++) s.grid.owned.add(i);
  return s;
}

function twinGames(seed) {
  const a = newGame(seed);
  const b = newGame(seed);
  b.lastTickTime = a.lastTickTime;
  return [a, b];
}

function assertEqual(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg || 'not equal'}\n  expected: ${e}\n  actual:   ${a}`);
}

// --- rng ----------------------------------------------------------------

test('rng is deterministic for a given seed', () => {
  const a = makeRng(12345);
  const b = makeRng(12345);
  const seqA = Array.from({ length: 20 }, () => a.next());
  const seqB = Array.from({ length: 20 }, () => b.next());
  assertEqual(seqA, seqB, 'same seed must produce the same sequence');
});

test('rng state round-trips, so a reload resumes the same stream', () => {
  const a = makeRng(999);
  for (let i = 0; i < 50; i++) a.next();
  const saved = a.getState();
  const expected = Array.from({ length: 10 }, () => a.next());

  const b = makeRng(999);
  b.setState(saved);
  const actual = Array.from({ length: 10 }, () => b.next());
  assertEqual(actual, expected, 'restored rng must continue the same stream');
});

test('hash2d is stable and varies across coordinates', () => {
  assert(hash2d(3, 7) === hash2d(3, 7), 'must be stable');
  assert(hash2d(3, 7) !== hash2d(7, 3), 'must not be symmetric');
});

// --- grid ---------------------------------------------------------------

test('grid walkability distinguishes farmer from animal at gates', () => {
  const g = openGrid(4, 4);
  g.setObject(1, 1, OBJ.GATE);
  g.setObject(2, 2, OBJ.FENCE);

  assert(g.isWalkable(1, 1, 'farmer'), 'farmer opens gates');
  assert(!g.isWalkable(1, 1, 'animal'), 'animals cannot open gates');
  assert(!g.isWalkable(2, 2, 'farmer'), 'fences block everyone');
  assert(!g.isWalkable(2, 2, 'animal'), 'fences block everyone');
});

test('grid treats out-of-bounds as unwalkable', () => {
  const g = openGrid(4, 4);
  assert(!g.isWalkable(-1, 0), 'negative x');
  assert(!g.isWalkable(0, 4), 'past height');
});

test('grid round-trips through JSON', () => {
  const g = openGrid(6, 5);
  g.setGround(2, 3, GROUND.TILLED);
  g.setObject(4, 1, OBJ.TREE);

  const back = Grid.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  assertEqual([back.w, back.h], [6, 5], 'dimensions');
  assertEqual(back.getGround(2, 3), GROUND.TILLED, 'ground preserved');
  assertEqual(back.getObject(4, 1), OBJ.TREE, 'object preserved');
});

// --- worldgen -----------------------------------------------------------

test('worldgen is reproducible from a seed', () => {
  const a = generateWorld(makeRng(4242)).grid.toJSON();
  const b = generateWorld(makeRng(4242)).grid.toJSON();
  assertEqual(a.objects, b.objects, 'same seed must produce the same map');
});

test('worldgen leaves the spawn area clear and reachable', () => {
  const { grid, spawn } = generateWorld(makeRng(7));
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      assert(
        grid.isWalkable(spawn.x + dx, spawn.y + dy, 'farmer'),
        `spawn area blocked at ${dx},${dy}`,
      );
    }
  }
});

test('a new farm starts with exactly one barn, in front of the farmer', () => {
  const s = newGame(1234);

  assertEqual(s.buildings.length, 1, 'one barn to start');
  assertEqual(s.buildings[0].type, 'barn', 'and it is a barn');
  assertEqual(animalCapacity(s), BARN_CAPACITY, 'so animals are possible from day one');

  const barn = startingBarnAnchor({ x: s.farmer.x, y: s.farmer.y });
  assertEqual([s.buildings[0].x, s.buildings[0].y], [barn.x, barn.y], 'sited off the spawn');

  // The farmer must not begin standing inside his own barn.
  assert(!insideBox(barn.x, barn.y, 3, 2, s.farmer.x, s.farmer.y), 'farmer is outside it');
  assert(s.grid.isWalkable(s.farmer.x, s.farmer.y, 'farmer'), 'and on walkable ground');

  for (const t of footprint('barn', barn.x, barn.y)) {
    assertEqual(s.grid.getObject(t.x, t.y), OBJ.BUILDING, `footprint tile ${t.x},${t.y} marked`);
  }
});

test('the starting barn sits on the map with room for its roof', () => {
  // The roof draws three rows above the footprint; off the top of the map it
  // would simply vanish.
  for (const seed of [1, 2, 3, 99]) {
    const s = newGame(seed);
    const b = s.buildings[0];
    assert(b.y - 3 >= 0, `seed ${seed}: roof would run off the top`);
    assert(b.x >= 0 && b.x + 2 < s.grid.w, `seed ${seed}: barn hangs off the side`);
  }
});

test('the starting barn can be demolished like any other', () => {
  const s = newGame(4321);
  const b = s.buildings[0];
  s.inventory = {};

  const res = demolish(s, b.x + 1, b.y + 1);
  assert(res.ok, 'it comes down');
  assertEqual(s.buildings.length, 0, 'and is gone');
  assertEqual(animalCapacity(s), 0, 'taking its capacity with it');
  assertEqual(res.refund, { wood: 25, stone: 10 }, 'refunding half, same as any barn');
});

test('worldgen actually scatters obstacles', () => {
  const { grid } = generateWorld(makeRng(11));
  const count = grid.objects.reduce((n, v) => n + (v !== OBJ.NONE ? 1 : 0), 0);
  assert(count > 50, `expected a cluttered plot, got ${count} objects`);
});

// --- save round-trip ----------------------------------------------------

test('state round-trips through serialize/deserialize', () => {
  const s = newGame(2024);
  for (let i = 0; i < 25; i++) tick(s);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));

  assertEqual(back.tickCount, s.tickCount, 'tickCount');
  assertEqual(back.lastTickTime, s.lastTickTime, 'lastTickTime');
  assertEqual(back.money, s.money, 'money');
  assertEqual(back.rng.getState(), s.rng.getState(), 'rng position');
  assertEqual(Array.from(back.grid.objects), Array.from(s.grid.objects), 'map objects');
});

test('a reloaded farm continues identically to one that never stopped', () => {
  // This is the property the whole offline-catch-up design rests on: saving,
  // reloading, and resuming must be indistinguishable from running straight
  // through.
  const live = newGame(31337);
  const forked = deserialize(JSON.parse(JSON.stringify(serialize(live))));

  for (let i = 0; i < 100; i++) tick(live);
  for (let i = 0; i < 100; i++) tick(forked);

  assertEqual(serialize(forked), serialize(live), 'resumed run diverged from continuous run');
});

// --- catch-up arithmetic ------------------------------------------------

test('N ticks advance the clock by exactly N * TICK_MS', () => {
  const s = newGame(5);
  const t0 = s.lastTickTime;
  for (let i = 0; i < 3600; i++) tick(s);

  assertEqual(s.tickCount, 3600, 'tick count');
  assertEqual(s.lastTickTime - t0, 3600 * TICK_MS, 'sim clock must track ticks exactly');
});

test('an hour of catch-up equals an hour of live ticking', () => {
  const [offline, online] = twinGames(808);

  const hours = 3600;
  for (let i = 0; i < hours; i++) tick(offline);   // replayed in one burst
  for (let i = 0; i < hours; i++) tick(online);    // as if ticked live

  assertEqual(serialize(offline), serialize(online), 'catch-up must match live play');
});

// --- migrations ---------------------------------------------------------

test('migrate accepts a current-version save', () => {
  const data = serialize(newGame(1));
  assert(migrate(data) !== null, 'current version should load');
});

test('migrate refuses a save from the future', () => {
  const data = serialize(newGame(1));
  data.version = SAVE_VERSION + 1;
  assertEqual(migrate(data), null, 'a newer save must be refused, not misread');
});

test('a disabled autosaver refuses to write, even on an explicit save', () => {
  // Guards the wipe path: the page fires pagehide on its way out, and a live
  // autosaver would write the discarded farm back over the cleared slot.
  let writes = 0;
  const a = new Autosaver(() => { writes++; return {}; });

  a.disable();
  a.markDirty(0);
  a.maybeSave(999999);
  assertEqual(a.saveNow(), false, 'saveNow must report that it did not write');
  assertEqual(writes, 0, 'nothing should have been serialized');
});

test('migrate refuses junk', () => {
  assertEqual(migrate(null), null, 'null');
  assertEqual(migrate({}), null, 'no version field');
});

// --- pathfinding --------------------------------------------------------

test('findPath walks a straight line on open ground', () => {
  const g = openGrid(10, 10);
  const path = findPath(g, { x: 0, y: 0 }, { x: 4, y: 0 });
  assertEqual(path.length, 4, 'four steps to move four tiles');
  assertEqual(path[path.length - 1], { x: 4, y: 0 }, 'ends on the goal');
});

test('findPath routes around a wall', () => {
  const g = openGrid(7, 7);
  for (let y = 0; y < 6; y++) g.setObject(3, y, OBJ.FENCE);   // wall with a gap at y=6

  const path = findPath(g, { x: 0, y: 0 }, { x: 6, y: 0 });
  assert(path !== null, 'a way around exists');
  for (const step of path) {
    assert(g.isWalkable(step.x, step.y, 'farmer'), `path crosses a fence at ${step.x},${step.y}`);
  }
  assertEqual(path[path.length - 1], { x: 6, y: 0 }, 'still reaches the goal');
});

test('findPath returns null when the goal is walled off', () => {
  const g = openGrid(7, 7);
  for (let y = 0; y < 7; y++) g.setObject(3, y, OBJ.FENCE);   // full-height wall
  assertEqual(findPath(g, { x: 0, y: 0 }, { x: 6, y: 0 }), null, 'no route should exist');
});

test('findPath in adjacent mode stops next to a blocking target', () => {
  const g = openGrid(8, 8);
  g.setObject(4, 4, OBJ.TREE);   // cannot be stood on

  const path = findPath(g, { x: 0, y: 4 }, { x: 4, y: 4 }, { adjacent: true });
  assert(path !== null, 'should reach a neighbouring tile');
  const end = path[path.length - 1];
  assertEqual(Math.abs(end.x - 4) + Math.abs(end.y - 4), 1, 'ends orthogonally adjacent');
  assert(g.isWalkable(end.x, end.y, 'farmer'), 'ends somewhere standable');
});

test('findPath lets the farmer through a gate but not an animal', () => {
  const g = openGrid(5, 3);
  for (let y = 0; y < 3; y++) g.setObject(2, y, OBJ.FENCE);
  g.setObject(2, 1, OBJ.GATE);   // the only way through

  assert(findPath(g, { x: 0, y: 1 }, { x: 4, y: 1 }, { actor: 'farmer' }) !== null,
    'farmer opens the gate');
  assertEqual(findPath(g, { x: 0, y: 1 }, { x: 4, y: 1 }, { actor: 'animal' }), null,
    'animals must not escape through gates');
});

test('findPath is deterministic across runs', () => {
  const g = openGrid(12, 12);
  g.setObject(5, 5, OBJ.ROCK);
  const a = findPath(g, { x: 0, y: 0 }, { x: 11, y: 11 });
  const b = findPath(g, { x: 0, y: 0 }, { x: 11, y: 11 });
  assertEqual(a, b, 'identical inputs must give an identical route');
});

// --- tasks and the farmer -----------------------------------------------

test('taskForTile offers chopping for a tree and nothing for bare grass', () => {
  const s = newGame(3);
  s.grid.objects.fill(OBJ.NONE);
  s.grid.setObject(10, 10, OBJ.TREE);

  const t = taskForTile(s, 10, 10);
  assertEqual(t.type, 'chop', 'trees are chopped');
  assert(t.adjacent, 'a tree is worked on from beside it');
  assertEqual(taskForTile(s, 11, 11), null, 'nothing to do on empty grass');
});

test('the same tile cannot be queued twice', () => {
  const s = newGame(3);
  s.grid.setObject(10, 10, OBJ.ROCK);

  assert(addTask(s, taskForTile(s, 10, 10)) !== null, 'first queue works');
  assertEqual(addTask(s, taskForTile(s, 10, 10)), null, 'duplicate is rejected');
  assertEqual(s.tasks.length, 1, 'queue holds one task');
});

test('prioritizeTask moves work to the front', () => {
  const s = newGame(3);
  s.grid.setObject(10, 10, OBJ.ROCK);
  s.grid.setObject(12, 10, OBJ.ROCK);
  const first = addTask(s, taskForTile(s, 10, 10));
  const second = addTask(s, taskForTile(s, 12, 10));

  prioritizeTask(s, second.id);
  assertEqual(s.tasks[0].id, second.id, 'bumped task is now first');
  assertEqual(s.tasks[1].id, first.id, 'the other task follows');
});

test('cancelTask removes work and releases the farmer', () => {
  const s = newGame(3);
  s.grid.setObject(s.farmer.x + 2, s.farmer.y, OBJ.ROCK);
  const t = addTask(s, taskForTile(s, s.farmer.x + 2, s.farmer.y));

  for (let i = 0; i < 5; i++) tick(s);          // farmer claims and walks to it
  cancelTask(s, t.id);

  assertEqual(s.tasks.length, 0, 'task is gone');
  assertEqual(s.farmer.taskId, null, 'farmer is no longer holding it');
});

test('the farmer walks to a rock and clears it, yielding stone', () => {
  const s = newGame(77);
  // A clean, known plot so the test is about the farmer, not worldgen.
  s.grid.objects.fill(OBJ.NONE);
  const rx = s.farmer.x + 3;
  const ry = s.farmer.y;
  s.grid.setObject(rx, ry, OBJ.ROCK);

  addTask(s, taskForTile(s, rx, ry));
  for (let i = 0; i < 200; i++) tick(s);

  assertEqual(s.grid.getObject(rx, ry), OBJ.NONE, 'the rock should be gone');
  assertEqual(s.tasks.length, 0, 'the task should be finished');
  assert((s.inventory.stone || 0) >= 2, `expected stone in the bag, got ${s.inventory.stone}`);
});

test('the farmer covers FARMER_SPEED tiles per tick while travelling', () => {
  const s = newGame(606);
  s.grid.objects.fill(OBJ.NONE);
  const startX = s.farmer.x;
  const far = startX + 12;
  s.grid.setObject(far, s.farmer.y, OBJ.ROCK);
  addTask(s, taskForTile(s, far, s.farmer.y));

  tick(s);   // claims the task and takes its first step
  assertEqual(s.farmer.x - startX, FARMER_SPEED, 'should walk FARMER_SPEED tiles in one tick');
});

test('the trail records every tile stepped through, so turns are not cut', () => {
  const s = newGame(707);
  s.grid.objects.fill(OBJ.NONE);
  // Force an L-shaped route by walling off the direct line.
  const tx = s.farmer.x + 4;
  const ty = s.farmer.y + 4;
  s.grid.setObject(tx, ty, OBJ.ROCK);
  addTask(s, taskForTile(s, tx, ty));

  for (let i = 0; i < 6; i++) {
    tick(s);
    const trail = s.farmer.trail;
    // Consecutive trail entries must always be orthogonal neighbours; a cut
    // corner would show up here as a diagonal or a jump.
    for (let j = 1; j < trail.length; j++) {
      const d = Math.abs(trail[j].x - trail[j - 1].x) + Math.abs(trail[j].y - trail[j - 1].y);
      assertEqual(d, 1, `trail step ${j} was not a single orthogonal move`);
    }
  }
});

test('an unreachable task is deferred, not left blocking the queue', () => {
  const s = newGame(88);
  s.grid.objects.fill(OBJ.NONE);

  // Wall a rock into a sealed box the farmer cannot enter or stand beside.
  const bx = s.farmer.x + 6;
  const by = s.farmer.y;
  s.grid.setObject(bx, by, OBJ.ROCK);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    s.grid.setObject(bx + dx, by + dy, OBJ.FENCE);
  }

  const blocked = addTask(s, { type: 'clear', x: bx, y: by, work: 5, adjacent: true });

  // A reachable rock queued behind it must still get done.
  const ox = s.farmer.x + 2;
  s.grid.setObject(ox, s.farmer.y, OBJ.ROCK);
  addTask(s, taskForTile(s, ox, s.farmer.y));

  for (let i = 0; i < 300; i++) tick(s);

  assertEqual(s.grid.getObject(ox, s.farmer.y), OBJ.NONE, 'reachable rock got cleared');
  assert(s.tasks.some((t) => t.id === blocked.id), 'unreachable task is still queued');
  assert(s.tasks.find((t) => t.id === blocked.id).retries > 0, 'and was retried');
});

test('the farmer keeps the sim deterministic while wandering', () => {
  const [a, b] = twinGames(4321);
  for (let i = 0; i < 500; i++) { tick(a); tick(b); }
  assertEqual(serialize(a), serialize(b), 'idle wandering must stay deterministic');
});

// --- tilling in rows ----------------------------------------------------

test('tillRow snaps a diagonal selection to the longer axis', () => {
  const wide = tillRow({ x: 2, y: 5 }, { x: 8, y: 7 });
  assertEqual(wide.dir, 'h', 'a mostly-horizontal drag makes a horizontal row');
  assertEqual(wide.tiles.length, 7, 'x from 2..8 inclusive');
  assert(wide.tiles.every((t) => t.y === 5), 'every tile keeps the anchor row');

  const tall = tillRow({ x: 3, y: 1 }, { x: 5, y: 9 });
  assertEqual(tall.dir, 'v', 'a mostly-vertical drag makes a vertical row');
  assertEqual(tall.tiles.length, 9, 'y from 1..9 inclusive');
  assert(tall.tiles.every((t) => t.x === 3), 'every tile keeps the anchor column');
});

test('tillRow works backwards and for a single tile', () => {
  const back = tillRow({ x: 9, y: 4 }, { x: 6, y: 4 });
  assertEqual(back.tiles.length, 4, 'right-to-left still covers the span');

  const one = tillRow({ x: 4, y: 4 }, { x: 4, y: 4 });
  assertEqual(one.tiles.length, 1, 'a single tile is a legitimate bed');
});

test('queueTillRow skips blocked tiles instead of abandoning the row', () => {
  const s = newGame(321);
  s.grid.objects.fill(OBJ.NONE);
  const y = s.farmer.y + 3;
  s.grid.setObject(s.farmer.x + 2, y, OBJ.ROCK);   // one stray rock mid-row

  const res = queueTillRow(s, { x: s.farmer.x, y }, { x: s.farmer.x + 4, y });
  assertEqual(res.dir, 'h', 'horizontal row');
  assertEqual(res.queued, 4, 'the four clear tiles are queued');
  assertEqual(res.skipped, 1, 'the rock tile is skipped, not fatal');
});

test('tilling records the row axis on each tile', () => {
  const s = newGame(654);
  s.grid.objects.fill(OBJ.NONE);
  // Capture the row up front: the farmer wanders once the queue empties, so
  // reading his position after ticking would point at the wrong tiles.
  const x = s.farmer.x;
  const y0 = s.farmer.y + 2;
  const y1 = s.farmer.y + 5;
  queueTillRow(s, { x, y: y0 }, { x, y: y1 });

  for (let i = 0; i < 400; i++) tick(s);

  for (let y = y0; y <= y1; y++) {
    assertEqual(s.grid.getGround(x, y), GROUND.TILLED, `tile ${x},${y} tilled`);
    assertEqual(s.tillDir[`${x},${y}`], 'v', `tile ${x},${y} remembers a vertical row`);
  }
});

test('two stacked horizontal rows stay separate rows, not a grid', () => {
  // The point of storing an axis: adjacent rows must not merge into a blob.
  const s = newGame(987);
  s.grid.objects.fill(OBJ.NONE);
  const x0 = s.farmer.x;
  const y = s.farmer.y + 2;

  queueTillRow(s, { x: x0, y }, { x: x0 + 3, y });
  queueTillRow(s, { x: x0, y: y + 1 }, { x: x0 + 3, y: y + 1 });
  for (let i = 0; i < 800; i++) tick(s);

  for (const row of [y, y + 1]) {
    for (let x = x0; x <= x0 + 3; x++) {
      assertEqual(s.tillDir[`${x},${row}`], 'h', `tile ${x},${row} is part of a horizontal row`);
    }
  }
  // Both rows are horizontal, so neither joins its vertical neighbour: the
  // renderer caps each row independently.
  assertEqual(s.tillDir[`${x0},${y}`], s.tillDir[`${x0},${y + 1}`], 'both rows share the axis');
});

test('clearing an empty bed reverts it to grass and forgets its row', () => {
  const s = newGame(2468);
  s.grid.objects.fill(OBJ.NONE);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;

  queueTillRow(s, { x, y }, { x, y });
  for (let i = 0; i < 200; i++) tick(s);
  assertEqual(s.grid.getGround(x, y), GROUND.TILLED, 'bed exists to begin with');

  addTask(s, taskForTile(s, x, y, 'clear'));
  for (let i = 0; i < 200; i++) tick(s);

  assertEqual(s.grid.getGround(x, y), GROUND.GRASS, 'bed reverted to grass');
  assertEqual(s.tillDir[`${x},${y}`], undefined, 'row axis forgotten');
});

test('clearing a bed also forgets that it was watered', () => {
  // A stale wetUntil entry would later dry a tile that is no longer a bed.
  const s = newGame(1357);
  s.grid.objects.fill(OBJ.NONE);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;

  queueTillRow(s, { x, y }, { x, y });
  for (let i = 0; i < 200; i++) tick(s);
  waterTile(s, x, y);
  assert(s.wetUntil[`${x},${y}`] !== undefined, 'bed is wet');

  addTask(s, taskForTile(s, x, y, 'clear'));
  for (let i = 0; i < 200; i++) tick(s);

  assertEqual(s.wetUntil[`${x},${y}`], undefined, 'wetness forgotten with the bed');
  assertEqual(s.grid.getGround(x, y), GROUND.GRASS, 'and it really is grass');
});

test('clear refuses to destroy a bed that has a crop growing in it', () => {
  // Crops represent real waiting time; only a deliberate harvest removes them.
  const s = newGame(8642);
  s.grid.objects.fill(OBJ.NONE);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.TILLED);
  plantCrop(s, x, y, 'corn');

  assertEqual(taskForTile(s, x, y, 'clear'), null, 'a planted bed is not clearable');

  // Once the crop is gone the bed can be undone as normal.
  harvestCrop(s, x, y);
  delete s.crops[`${x},${y}`];
  assert(taskForTile(s, x, y, 'clear') !== null, 'an empty bed is clearable again');
});

test('clear still prefers obstacles over undoing a bed', () => {
  const s = newGame(9753);
  s.grid.objects.fill(OBJ.NONE);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.TILLED);
  s.grid.setObject(x, y, OBJ.ROCK);

  assertEqual(taskForTile(s, x, y, 'clear').type, 'clear', 'the rock is dealt with first');
});

test('a re-tilled tile picks up the new row axis, not the old one', () => {
  const s = newGame(4680);
  s.grid.objects.fill(OBJ.NONE);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;

  queueTillRow(s, { x, y }, { x: x + 2, y });
  for (let i = 0; i < 400; i++) tick(s);
  assertEqual(s.tillDir[`${x},${y}`], 'h', 'first pass is horizontal');

  addTask(s, taskForTile(s, x, y, 'clear'));
  for (let i = 0; i < 200; i++) tick(s);

  queueTillRow(s, { x, y }, { x, y: y + 2 });
  for (let i = 0; i < 400; i++) tick(s);
  assertEqual(s.tillDir[`${x},${y}`], 'v', 'second pass is vertical');
});

test('tillDir survives a save and reload', () => {
  const s = newGame(112);
  s.grid.objects.fill(OBJ.NONE);
  const y = s.farmer.y + 2;
  queueTillRow(s, { x: s.farmer.x, y }, { x: s.farmer.x + 2, y });
  for (let i = 0; i < 400; i++) tick(s);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.tillDir, s.tillDir, 'row axes must persist with the farm');
});

// --- crops and watering -------------------------------------------------

/** A farm with a clear plot and one tilled tile next to the farmer. */
function farmWithBed(seed = 1000) {
  const s = newGame(seed);
  // The barn's record goes with its tiles. Wiping the objects alone leaves a
  // barn nothing collides with — which loading now notices and repairs, so a
  // save/reload comparison would differ for reasons that have nothing to do
  // with crops.
  s.grid.objects.fill(OBJ.NONE);
  s.buildings = [];
  const x = s.farmer.x + 1;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.TILLED);
  return { s, x, y };
}

test('a watered crop grows all the way to ripe', () => {
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'carrot');
  waterTile(s, x, y);

  for (let i = 0; i < CROPS.carrot.growTicks + 5; i++) tick(s);

  const crop = cropAt(s, x, y);
  assert(!crop.dead, 'a watered crop must not die');
  assert(isRipe(crop), 'it should be ripe by the end of its life cycle');
});

test('an unwatered seed never grows, and is never lost', () => {
  // This is what makes planting a big field safe: nothing is at risk until the
  // farmer gets round to watering it.
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'carrot');

  for (let i = 0; i < CROPS.carrot.growTicks * 4; i++) tick(s);

  const crop = cropAt(s, x, y);
  assert(!crop.dead, 'an unwatered seed must never die');
  assertEqual(crop.age, 0, 'and must not have aged at all');
  assert(!isRipe(crop), 'so it cannot be ripe');
  assert(isStalled(crop), 'it reports itself as waiting for water');
});

test('watering starts the clock, however late it comes', () => {
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'corn');

  for (let i = 0; i < 5000; i++) tick(s);      // a long neglectful wait
  assertEqual(cropAt(s, x, y).age, 0, 'still dormant');

  waterTile(s, x, y);
  for (let i = 0; i < CROPS.corn.growTicks; i++) tick(s);

  const crop = cropAt(s, x, y);
  assert(!crop.dead, 'watering late is still fine');
  assert(isRipe(crop), 'and it grows the full cycle from when it was watered');
});

test('watering is only needed once, even after the soil dries out', () => {
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'cabbage');
  waterTile(s, x, y);

  for (let i = 0; i < SOIL_DRY_TICKS + 50; i++) tick(s);

  assertEqual(s.grid.getGround(x, y), GROUND.TILLED, 'soil should have dried out');
  const crop = cropAt(s, x, y);
  assert(!crop.dead, 'the crop keeps growing regardless');
  assert(crop.age > 0, 'and it really is still growing');
});

test('planting into damp soil starts the crop growing straight away', () => {
  // The two-pass workflow: water the bed, then plant into it. Each seed grows
  // from the moment it goes in, rather than waiting for a third pass.
  const { s, x, y } = farmWithBed();
  waterTile(s, x, y);
  const crop = plantCrop(s, x, y, 'carrot');

  assert(crop.watered, 'the water was already there');
  assert(!isStalled(crop), 'so it is not waiting for anything');

  for (let i = 0; i < 50; i++) tick(s);
  assert(cropAt(s, x, y).age > 0, 'and it really is growing');
});

test('planting into dry soil still waits for the can, as it always did', () => {
  const { s, x, y } = farmWithBed();
  const crop = plantCrop(s, x, y, 'carrot');

  assert(!crop.watered, 'dry soil plants a dry seed');
  assert(isStalled(crop), 'which reports itself as waiting');

  for (let i = 0; i < 200; i++) tick(s);
  assertEqual(cropAt(s, x, y).age, 0, 'and it has not aged');

  waterTile(s, x, y);
  for (let i = 0; i < 50; i++) tick(s);
  assert(cropAt(s, x, y).age > 0, 'watering later starts it, exactly as before');
});

test('soil that has dried out plants a dry seed again', () => {
  const { s, x, y } = farmWithBed();
  waterTile(s, x, y);
  for (let i = 0; i < SOIL_DRY_TICKS + 5; i++) tick(s);
  assertEqual(s.grid.getGround(x, y), GROUND.TILLED, 'the bed dried out');

  assert(!plantCrop(s, x, y, 'carrot').watered, 'so there is no water to inherit');
});

test('watering skips beds that would gain nothing by it', () => {
  const { s, x, y } = farmWithBed();

  assert(taskForTile(s, x, y, 'water') !== null, 'a dry bed wants watering');
  waterTile(s, x, y);
  plantCrop(s, x, y, 'carrot');

  assertEqual(taskForTile(s, x, y, 'water'), null, 'a growing crop on damp soil does not');

  // Ripe: finished growing, so water is no use to it whatever the soil is like.
  const ripe = farmWithBed(717);
  plantCrop(ripe.s, ripe.x, ripe.y, 'carrot');
  waterTile(ripe.s, ripe.x, ripe.y);
  for (let i = 0; i < CROPS.carrot.growTicks + 5; i++) tick(ripe.s);
  assert(isRipe(cropAt(ripe.s, ripe.x, ripe.y)), 'it ripened');
  assertEqual(taskForTile(ripe.s, ripe.x, ripe.y, 'water'), null, 'and is not worth watering');
});

test('watering still reaches the beds that do need it', () => {
  // The other half of skipping: the tiles that matter must survive the filter,
  // or a drag across a field would queue nothing at all.
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'carrot');          // dry soil, stalled seed
  assert(taskForTile(s, x, y, 'water') !== null, 'a stalled seed still wants water');

  // Bare wet soil is deliberately still waterable: topping it up extends the
  // window in which planting starts a crop already watered.
  const bed = farmWithBed(718);
  waterTile(bed.s, bed.x, bed.y);
  assert(taskForTile(bed.s, bed.x, bed.y, 'water') !== null, 'a damp empty bed can be topped up');
});

test('a watering drag over a ripening field shortens as it ripens', () => {
  // The point of the whole change, measured: the same drag costs less work as
  // more of the field comes good.
  const s = farmWithMaterials(7788);
  const y = s.farmer.y + 2;
  const xs = [];
  for (let i = 0; i < 8; i++) {
    const x = s.farmer.x - 4 + i;
    s.grid.setGround(x, y, GROUND.TILLED);
    xs.push(x);
  }
  const waterable = () => xs.filter((x) => taskForTile(s, x, y, 'water') !== null).length;

  assertEqual(waterable(), 8, 'a fresh bed needs the lot');

  for (const x of xs) { waterTile(s, x, y); plantCrop(s, x, y, 'carrot'); }
  assertEqual(waterable(), 0, 'once planted into damp soil, none of it needs a second pass');

  for (let i = 0; i < CROPS.carrot.growTicks + 5; i++) tick(s);
  assertEqual(waterable(), 0, 'and a ripe field needs none either');
});

test('the short crops are slow enough for a game you check on twice a day', () => {
  // The frame in the balance note is a game checked on twice a day. A carrot
  // that ripens in four minutes turns a field of any size into a treadmill.
  assert(CROPS.carrot.growTicks >= 480, 'carrot is not a four-minute crop');
  assert(CROPS.wheat.growTicks >= 600, 'nor is wheat a five-minute one');
  assert(CROPS.carrot.growTicks < CROPS.corn.growTicks
    || CROPS.carrot.growTicks < CROPS.tomato.growTicks, 'but they are still the quick ones');
});

test('watering darkens the soil and it dries back on schedule', () => {
  const { s, x, y } = farmWithBed();
  waterTile(s, x, y);
  assertEqual(s.grid.getGround(x, y), GROUND.TILLED_WET, 'soil turns wet immediately');

  for (let i = 0; i < SOIL_DRY_TICKS - 1; i++) { s.tickCount++; updateCrops(s); }
  assertEqual(s.grid.getGround(x, y), GROUND.TILLED_WET, 'still wet just before the deadline');

  s.tickCount++; updateCrops(s);
  assertEqual(s.grid.getGround(x, y), GROUND.TILLED, 'and dry once it expires');
});

test('a ripe crop spoils after 48 hours unpicked', () => {
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'carrot');
  waterTile(s, x, y);
  for (let i = 0; i < CROPS.carrot.growTicks; i++) tick(s);
  assert(isRipe(cropAt(s, x, y)), 'ripe to begin with');

  for (let i = 0; i < SPOIL_TICKS - 1; i++) tick(s);
  assert(!cropAt(s, x, y).dead, 'still good just before the deadline');

  tick(s);
  assert(cropAt(s, x, y).dead, 'spoiled once 48 hours have passed');
});

test('harvesting in time avoids spoilage entirely', () => {
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'carrot');
  waterTile(s, x, y);
  for (let i = 0; i < CROPS.carrot.growTicks; i++) tick(s);

  for (let i = 0; i < SPOIL_TICKS - 100; i++) tick(s);
  const gained = harvestCrop(s, x, y);
  assert(gained && gained.carrot >= 1, 'picked with time to spare');
});

test('spoilRemaining counts down only once a crop is ripe', () => {
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'carrot');
  assertEqual(spoilRemaining(s, cropAt(s, x, y)), null, 'no clock while dormant');

  waterTile(s, x, y);
  for (let i = 0; i < 10; i++) tick(s);
  assertEqual(spoilRemaining(s, cropAt(s, x, y)), null, 'no clock while growing');

  // Land exactly on the tick it ripens, so the window is untouched.
  for (let i = 0; i < CROPS.carrot.growTicks - 10; i++) tick(s);
  assertEqual(spoilRemaining(s, cropAt(s, x, y)), SPOIL_TICKS, 'full window when it ripens');

  for (let i = 0; i < 600; i++) tick(s);
  assertEqual(spoilRemaining(s, cropAt(s, x, y)), SPOIL_TICKS - 600, 'and it ticks down');
});

test('a big field planted faster than it can be watered loses nothing', () => {
  // The exact scenario the old thirst rule destroyed: 30 tiles planted in a
  // batch, watered only afterwards.
  const s = newGame(4242);
  s.grid.ground.fill(GROUND.GRASS);
  s.grid.objects.fill(OBJ.NONE);
  s.inventory = { carrot_seed: 30 };

  const tiles = [];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 10; i++) {
      const x = 3 + i;
      const y = 5 + row * 2;
      s.grid.setGround(x, y, GROUND.TILLED);
      tiles.push({ x, y });
    }
  }
  s.farmer.x = 3; s.farmer.y = 5; s.farmer.taskId = null; s.farmer.path = [];

  for (const t of tiles) addTask(s, taskForTile(s, t.x, t.y, 'plant', { cropType: 'carrot' }));
  for (const t of tiles) addTask(s, taskForTile(s, t.x, t.y, 'water'));

  let guard = 0;
  while (s.tasks.length > 0 && guard++ < 20000) tick(s);

  const crops = Object.values(s.crops);
  assertEqual(crops.length, 30, 'all 30 got planted');
  assertEqual(crops.filter((c) => c.dead).length, 0, 'and none were lost waiting for water');
  assert(crops.every((c) => c.watered), 'every one ended up watered');
});

test('a ripe crop is harvested into the bag; a dead one just clears', () => {
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'carrot');
  waterTile(s, x, y);
  for (let i = 0; i < CROPS.carrot.growTicks; i++) updateCrops(s);

  const gained = harvestCrop(s, x, y);
  assert(gained && gained.carrot >= 1, `expected carrots, got ${JSON.stringify(gained)}`);
  assertEqual(cropAt(s, x, y), null, 'the bed is empty again');
  assertEqual(s.grid.getGround(x, y), GROUND.TILLED, 'and ready to replant');

  // Now the dead case: a crop that ripened and was left to spoil.
  plantCrop(s, x, y, 'carrot');
  waterTile(s, x, y);
  for (let i = 0; i < CROPS.carrot.growTicks + SPOIL_TICKS; i++) tick(s);
  assert(cropAt(s, x, y).dead, 'unpicked crop spoiled');
  assertEqual(harvestCrop(s, x, y), {}, 'clearing a dead crop yields nothing');
  assertEqual(cropAt(s, x, y), null, 'but does tidy the bed');
});

test('an unripe living crop cannot be harvested early', () => {
  const { s, x, y } = farmWithBed();
  plantCrop(s, x, y, 'corn');
  waterTile(s, x, y);
  for (let i = 0; i < 10; i++) tick(s);

  assertEqual(harvestCrop(s, x, y), null, 'too early to pick');
  assert(cropAt(s, x, y) !== null, 'and the crop is still growing');
});

test('the farmer tills, plants, waters and harvests a bed end to end', () => {
  const s = newGame(555);
  s.grid.objects.fill(OBJ.NONE);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.inventory = { carrot_seed: 1 };

  addTask(s, taskForTile(s, x, y, 'till'));
  for (let i = 0; i < 60; i++) tick(s);
  assertEqual(s.grid.getGround(x, y), GROUND.TILLED, 'tilled the bed');

  addTask(s, taskForTile(s, x, y, 'plant', { cropType: 'carrot' }));
  for (let i = 0; i < 40; i++) tick(s);
  assert(cropAt(s, x, y) !== null, 'planted a carrot');
  assertEqual(s.inventory.carrot_seed, undefined, 'and the seed left the bag');

  addTask(s, taskForTile(s, x, y, 'water'));
  for (let i = 0; i < 40; i++) tick(s);
  assert(cropAt(s, x, y).watered, 'watered it');

  for (let i = 0; i < CROPS.carrot.growTicks; i++) tick(s);
  addTask(s, taskForTile(s, x, y, 'harvest'));
  for (let i = 0; i < 40; i++) tick(s);

  assert((s.inventory.carrot || 0) >= 1, `expected carrots in the bag, got ${s.inventory.carrot}`);
  assertEqual(cropAt(s, x, y), null, 'bed is clear for replanting');
});

test('planting is only queueable on tilled soil, watering only on soil', () => {
  const s = newGame(4);
  s.grid.objects.fill(OBJ.NONE);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;

  assertEqual(taskForTile(s, x, y, 'plant', { cropType: 'carrot' }), null, 'grass is not plantable');
  assertEqual(taskForTile(s, x, y, 'water'), null, 'grass is not waterable');

  s.grid.setGround(x, y, GROUND.TILLED);
  assert(taskForTile(s, x, y, 'plant', { cropType: 'carrot' }) !== null, 'tilled soil is plantable');
  assert(taskForTile(s, x, y, 'water') !== null, 'tilled soil is waterable');
});

test('crop growth survives a save/reload unchanged', () => {
  const { s, x, y } = farmWithBed(90210);
  plantCrop(s, x, y, 'corn');
  waterTile(s, x, y);
  for (let i = 0; i < 50; i++) tick(s);

  const reloaded = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  for (let i = 0; i < 200; i++) { tick(s); tick(reloaded); }

  assertEqual(serialize(reloaded), serialize(s), 'crops must survive persistence exactly');
});

test('a crop ripening while away spoils only after its 48 hours', () => {
  // Offline catch-up must apply spoilage exactly as live play would.
  const { s, x, y } = farmWithBed(1234);
  plantCrop(s, x, y, 'carrot');
  waterTile(s, x, y);

  for (let i = 0; i < CROPS.carrot.growTicks + SPOIL_TICKS - 1; i++) tick(s);
  assert(!cropAt(s, x, y).dead, 'still good on the last tick of the window');

  tick(s);
  assert(cropAt(s, x, y).dead, 'and gone once the window closes');
});

// --- construction -------------------------------------------------------

/**
 * A blank farm with plenty of materials — no obstacles, and crucially none of
 * the starting barn, so tests about buildings control their own world. Clearing
 * the object grid alone would strip the barn's tiles but leave its record
 * behind, which is worse than either extreme.
 */
function farmWithMaterials(seed = 500) {
  const s = newGame(seed);
  s.grid.ground.fill(GROUND.GRASS);
  s.grid.objects.fill(OBJ.NONE);
  s.mushrooms = {};                      // see weedableFarm
  s.buildings = [];
  s.troughs = {};
  s.animals = [];
  // Wheat because a hay bale is bought with it — this fixture means "has
  // plenty of whatever a recipe asks for", not "has plenty of timber".
  s.inventory = { wood: 500, stone: 500, wheat: 500 };
  return s;
}

test('placement is refused on occupied, planted or tilled ground', () => {
  const s = farmWithMaterials();
  const y = 10;

  s.grid.setObject(4, y, OBJ.ROCK);
  assert(!canPlaceAt(s, 'fence', 4, y), 'not on top of a rock');

  s.grid.setGround(5, y, GROUND.TILLED);
  assert(!canPlaceAt(s, 'fence', 5, y), 'not on a bed');

  s.grid.setGround(6, y, GROUND.TILLED);
  plantCrop(s, 6, y, 'carrot');
  assert(!canPlaceAt(s, 'fence', 6, y), 'not on a crop');

  assert(canPlaceAt(s, 'fence', 7, y), 'but plain grass is fine');
});

test('a trough needs two clear tiles side by side', () => {
  const s = farmWithMaterials();
  assertEqual(footprint('waterTrough', 3, 3).length, 2, 'a trough covers two tiles');

  assert(canPlaceAt(s, 'waterTrough', 3, 3), 'two clear tiles is fine');

  s.grid.setObject(4, 3, OBJ.ROCK);
  assert(!canPlaceAt(s, 'waterTrough', 3, 3), 'blocked on its right-hand tile');
  assert(!canPlaceAt(s, 'waterTrough', 4, 3), 'or on its anchor');

  // Right at the map edge there is no room for the second tile.
  assert(!canPlaceAt(s, 'waterTrough', s.grid.w - 1, 3), 'must not hang off the map');
});

test('affordability counts work already queued, not just the bag', () => {
  const s = farmWithMaterials();
  s.inventory = { wood: 5 };   // enough for two fences (2 each), not three

  assert(canAfford(s, 'fence').ok, 'first is affordable');
  addTask(s, taskForTile(s, 3, 3, 'build', { buildKind: 'fence' }));
  assert(canAfford(s, 'fence').ok, 'second is affordable');
  addTask(s, taskForTile(s, 4, 3, 'build', { buildKind: 'fence' }));

  const third = canAfford(s, 'fence');
  assert(!third.ok, 'the third must be refused: the wood is already promised');
  assertEqual(third.missing, 'wood', 'and it should say what is short');
});

test('materials are spent on completion, so cancelling costs nothing', () => {
  const s = farmWithMaterials();
  s.inventory = { wood: 10 };

  const task = addTask(s, taskForTile(s, s.farmer.x + 2, s.farmer.y, 'build', { buildKind: 'fence' }));
  assertEqual(s.inventory.wood, 10, 'queueing must not charge the player');

  cancelTask(s, task.id);
  assertEqual(s.inventory.wood, 10, 'and cancelling refunds nothing because nothing was taken');
});

test('the farmer builds a fence, spending the wood exactly once', () => {
  const s = farmWithMaterials(501);
  s.inventory = { wood: 10 };
  const x = s.farmer.x + 3;
  const y = s.farmer.y;

  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'fence' }));
  for (let i = 0; i < 300; i++) tick(s);

  assertEqual(s.grid.getObject(x, y), OBJ.FENCE, 'the fence exists');
  assertEqual(s.inventory.wood, 8, 'exactly one fence worth of wood was spent');
  assertEqual(s.tasks.length, 0, 'and the task finished');
});

test('a built trough occupies both tiles and registers its contents', () => {
  const s = farmWithMaterials(502);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;

  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'waterTrough' }));
  for (let i = 0; i < 400; i++) tick(s);

  assertEqual(s.grid.getObject(x, y), OBJ.TROUGH_WATER, 'anchor tile marked');
  assertEqual(s.grid.getObject(x + 1, y), OBJ.TROUGH_WATER, 'second tile marked too');
  assert(s.troughs[`${x},${y}`], 'and the trough itself is recorded at its anchor');
  assertEqual(s.troughs[`${x},${y}`].kind, 'water', 'as a water trough');
  assert(troughAnchorAt(s, x + 1, y) !== null, 'the right-hand tile maps back to the anchor');
});

test('building is refused when the materials ran out mid-queue', () => {
  const s = farmWithMaterials(503);
  s.inventory = { wood: 2 };
  const x = s.farmer.x + 2;
  const y = s.farmer.y;

  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'fence' }));
  s.inventory = {};   // the wood is spent elsewhere before the farmer arrives

  for (let i = 0; i < 300; i++) tick(s);
  assertEqual(s.grid.getObject(x, y), OBJ.NONE, 'nothing should be built for free');
});

test('a fenced pen with a gate holds animals but lets the farmer through', () => {
  // The milestone's acceptance test, done in code: a closed pen with one gate.
  const s = farmWithMaterials(504);
  const x0 = 5, y0 = 5, x1 = 10, y1 = 9;

  for (let x = x0; x <= x1; x++) { s.grid.setObject(x, y0, OBJ.FENCE); s.grid.setObject(x, y1, OBJ.FENCE); }
  for (let y = y0; y <= y1; y++) { s.grid.setObject(x0, y, OBJ.FENCE); s.grid.setObject(x1, y, OBJ.FENCE); }
  s.grid.setObject(x0, 7, OBJ.GATE);   // the only way in or out

  const inside = { x: x0 + 2, y: 7 };
  const outside = { x: 1, y: 7 };

  assert(findPath(s.grid, outside, inside, { actor: 'farmer' }) !== null,
    'the farmer can walk in through the gate');
  assertEqual(findPath(s.grid, inside, outside, { actor: 'animal' }), null,
    'an animal cannot get out');

  // Seal the gate with a fence and even the farmer is shut out.
  s.grid.setObject(x0, 7, OBJ.FENCE);
  assertEqual(findPath(s.grid, outside, inside, { actor: 'farmer' }), null,
    'with no gate, nobody gets in');
});

test('roads change the ground and stay walkable', () => {
  const s = farmWithMaterials(505);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;

  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'road' }));
  for (let i = 0; i < 300; i++) tick(s);

  assertEqual(s.grid.getGround(x, y), GROUND.ROAD, 'ground became road');
  assert(s.grid.isWalkable(x, y, 'farmer'), 'and roads are walkable');
  assertEqual(taskForTile(s, x, y, 'build', { buildKind: 'road' }), null,
    'paving the same tile twice is pointless and should be refused');
});

test('structures survive a save and reload', () => {
  const s = farmWithMaterials(506);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'feedTrough' }));
  for (let i = 0; i < 400; i++) tick(s);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.troughs, s.troughs, 'troughs persist');
  assertEqual(back.grid.getObject(x + 1, y), OBJ.TROUGH_FOOD, 'and so do their grid marks');
});

// --- barns (multi-tile buildings) ---------------------------------------

test('a barn occupies a 3x2 footprint and nothing else', () => {
  const s = farmWithMaterials(700);
  assertEqual(footprint('barn', 5, 5).length, 6, 'three wide by two deep');

  completeBuild(s, { buildKind: 'barn', x: 5, y: 5 });

  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      assertEqual(s.grid.getObject(5 + dx, 5 + dy), OBJ.BUILDING, `tile ${dx},${dy} marked`);
      assert(!s.grid.isWalkable(5 + dx, 5 + dy, 'farmer'), 'a barn is solid');
    }
  }
  // The roof overhangs upward but must not block anything.
  assert(s.grid.isWalkable(6, 4, 'farmer'), 'the tile under the roof overhang stays walkable');
  assert(s.grid.isWalkable(5, 7, 'farmer'), 'and the tile below is clear');
});

test('structure tasks carry their footprint, so the UI can outline all of it', () => {
  const s = farmWithMaterials(708);

  const barn = taskForTile(s, 5, 5, 'build', { buildKind: 'barn' });
  assertEqual([barn.w, barn.h], [3, 2], 'a barn build task spans its 3x2 footprint');

  const trough = taskForTile(s, 5, 10, 'build', { buildKind: 'waterTrough' });
  assertEqual([trough.w, trough.h], [2, 1], 'and a trough spans two tiles');

  completeBuild(s, { buildKind: 'barn', x: 15, y: 15 });
  const remove = taskForTile(s, 16, 16, 'clear');
  assertEqual([remove.x, remove.y], [15, 15], 'demolition anchors on the building');
  assertEqual([remove.w, remove.h], [3, 2], 'and carries the footprint too');

  // Single-tile work leaves them unset; the renderer defaults to 1x1.
  const fence = taskForTile(s, 5, 12, 'build', { buildKind: 'fence' });
  assertEqual([fence.w, fence.h], [1, 1], 'a fence is one tile');
});

test('the farmer builds a barn from outside its footprint, not inside it', () => {
  // Measuring "adjacent" against the anchor alone let him work from a tile the
  // barn was about to occupy, leaving him embedded in the finished wall.
  const s = farmWithMaterials(709);
  const bx = 8, by = 8;
  s.farmer.x = 2; s.farmer.y = 8; s.farmer.taskId = null; s.farmer.path = [];

  addTask(s, taskForTile(s, bx, by, 'build', { buildKind: 'barn' }));

  let guard = 0;
  while (s.tasks.length > 0 && guard++ < 5000) {
    tick(s);
    if (s.farmer.work > 0) {
      assert(!insideBox(bx, by, 3, 2, s.farmer.x, s.farmer.y),
        `farmer worked from inside the footprint at ${s.farmer.x},${s.farmer.y}`);
      assert(besideBox(bx, by, 3, 2, s.farmer.x, s.farmer.y),
        'and should be standing right beside it');
    }
  }
  assertEqual(s.buildings.length, 1, 'the barn still got built');
  assert(!insideBox(bx, by, 3, 2, s.farmer.x, s.farmer.y), 'and he is not stuck inside it');
});

test('besideBox accepts every tile touching a footprint and no others', () => {
  // A 3x2 box has 10 orthogonal neighbours: 3 above, 3 below, 2 each side.
  let touching = 0;
  for (let y = 6; y <= 12; y++) {
    for (let x = 6; x <= 13; x++) {
      if (besideBox(8, 8, 3, 2, x, y)) touching++;
      assert(!(besideBox(8, 8, 3, 2, x, y) && insideBox(8, 8, 3, 2, x, y)),
        'a tile cannot be both inside and beside');
    }
  }
  assertEqual(touching, 10, 'three above, three below, two each side');
});

test('a barn may be sited over scenery, but not over anything deliberate', () => {
  // A farm is scattered with trees, rocks and weeds. Requiring a bare
  // rectangle made the biggest barn impossible to place anywhere on a new
  // farm — measured at nought sites in 576 — so the farmer clears the site as
  // part of the job instead. Things the player put there still refuse.
  const s = farmWithMaterials(701);
  assert(canPlaceAt(s, 'barn', 5, 5), 'open ground is fine');

  for (const obj of [OBJ.ROCK, OBJ.TREE, OBJ.WEED, OBJ.BUSH]) {
    s.grid.setObject(7, 6, obj);
    assert(canPlaceAt(s, 'barn', 5, 5), `the farmer can clear a ${objDef(obj).name} first`);
  }

  s.grid.setObject(7, 6, OBJ.FENCE);
  assert(!canPlaceAt(s, 'barn', 5, 5), 'but not a fence the player built');
  assertEqual(placementProblem(s, 'barn', 5, 5), 'there is a fence in the way', 'and says so');

  s.grid.setObject(7, 6, OBJ.NONE);
  assert(!canPlaceAt(s, 'barn', s.grid.w - 2, 5), 'and it must not hang off the map');
});

test('a stale building mark does not refuse an empty field', () => {
  // Reported from play: "it says there's a building in the way but there's
  // not". The grid's BUILDING marks are an index over state.buildings, and an
  // index can go stale — a mark with no record behind it was refusing ground
  // the player could see was bare. The record is the source of truth.
  const s = farmWithMaterials(4245);
  placeStructure(s, 'barn', 10, 10, [3, 2]);
  s.buildings = [];                                  // the record goes, marks stay

  assertEqual(placementProblem(s, 'barn', 10, 10, [3, 2]), null,
    'ground with nothing standing on it takes a barn');

  const fixed = reconcileBuildings(s);
  assertEqual(fixed.cleared, 6, 'and the marks are swept up');
  assertEqual(fixed.restored, 0, 'with nothing to put back');
  assertEqual(s.grid.getObject(10, 10), OBJ.NONE, 'the tile is clear afterwards');
});

test('a building missing its marks gets them back', () => {
  // The other direction, which is worse: a barn nothing collides with is a
  // barn animals walk through.
  const s = farmWithMaterials(4246);
  placeStructure(s, 'barn', 10, 10, [5, 3]);
  for (let x = 10; x < 15; x++) s.grid.setObject(x, 11, OBJ.NONE);

  const fixed = reconcileBuildings(s);
  assertEqual(fixed.restored, 5, 'the missing row is stamped back');
  assertEqual(fixed.cleared, 0, 'and nothing else is disturbed');
  assertEqual(s.grid.getObject(12, 11), OBJ.BUILDING, 'the wall is solid again');
});

test('a farm repairs its building marks when it loads', () => {
  const s = farmWithMaterials(4247);
  placeStructure(s, 'barn', 10, 10, [3, 2]);
  const saved = JSON.parse(JSON.stringify(serialize(s)));
  saved.buildings = [];                              // however it happened

  const loaded = deserialize(saved);
  assertEqual(loaded.grid.getObject(10, 10), OBJ.NONE, 'the farm comes back consistent');
});

test('a refused barn says which rule it broke', () => {
  // This is the whole reason placementProblem exists. Every rejection used to
  // read "something is in the way", so a rectangle that had merely crossed the
  // edge of the player's land sent them hunting for scenery that was not
  // there. Reported from real play, and the screenshots showed the boundary.
  // newGameRaw, not newGame: the helpers here hand over the whole valley, and
  // the boundary of the player's one plot is the whole point of this test.
  const s = newGameRaw(4244);
  s.inventory = { wood: 500, stone: 500 };

  let edge = null;
  for (let x = s.farmer.x; x < s.grid.w && !edge; x++) {
    if (!s.grid.isOwned(x, s.farmer.y)) edge = { x: x - 1, y: s.farmer.y };
  }
  assert(edge, 'the farm has an edge to run off');
  assertEqual(placementProblem(s, 'barn', edge.x, edge.y, [3, 2]), "you don't own all that land",
    'the edge of the farm is named, not blamed on clutter');

  const clear = { x: s.farmer.x + 4, y: s.farmer.y };
  for (const t of footprint('barn', clear.x, clear.y, [3, 2])) s.grid.setObject(t.x, t.y, OBJ.NONE);
  assertEqual(placementProblem(s, 'barn', clear.x, clear.y, [3, 2]), null, 'good ground passes');

  addTask(s, taskForTile(s, clear.x, clear.y, 'build', { buildKind: 'barn', size: [3, 2] }));
  assertEqual(placementProblem(s, 'barn', clear.x, clear.y, [3, 2]), 'something else is queued there',
    'and a queued barn holds its ground');
});

test('the building record is the source of truth, found from any of its tiles', () => {
  const s = farmWithMaterials(702);
  completeBuild(s, { buildKind: 'barn', x: 5, y: 5 });

  assertEqual(s.buildings.length, 1, 'one barn recorded');
  assertEqual(s.buildings[0].type, 'barn', 'recorded as a barn');

  // Every footprint tile carries the same generic marker, so only the record
  // can say which building a tile belongs to.
  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      const found = buildingAt(s, 5 + dx, 5 + dy);
      assert(found !== null, `tile ${dx},${dy} maps back to the barn`);
      assertEqual([found.x, found.y], [5, 5], 'and reports the anchor');
    }
  }
  assertEqual(buildingAt(s, 8, 5), null, 'a tile just outside belongs to nothing');
});

// --- the camera ---------------------------------------------------------

test('the view can be pushed past the map, but only as far as the bars', () => {
  // The top bar and the bottom controls float over the canvas, so a tile
  // beneath one can be seen but not tapped. Running the view on past the edge
  // by the height of each bar is what makes the first and last rows of the
  // valley reachable at all.
  const cam = new Camera(120, 120);
  cam.setViewport(400, 600);
  cam.setInset({ top: 52, bottom: 106 });

  cam.centerOnTile(60, 0);
  cam.panBy(0, 9999);                       // shove upward as far as it goes
  assertEqual(Math.round(cam.y), Math.round(-52 / cam.zoom), 'stops one bar past the top');

  cam.centerOnTile(60, 119);
  cam.panBy(0, -9999);
  const floor = 120 * TILE - 600 / cam.zoom + 106 / cam.zoom;
  assertEqual(Math.round(cam.y), Math.round(floor), 'and one bar past the bottom');

  // Sideways, where nothing covers the map, it still stops at the edge.
  cam.panBy(9999, 0);
  assertEqual(cam.x, 0, 'no overscroll where there is no bar');
});

test('overscroll is measured in screen pixels, not world ones', () => {
  // A bar covers the same amount of *screen* however far the map is zoomed in,
  // so the allowance has to shrink in world terms as the zoom grows.
  const far = new Camera(120, 120);
  far.setViewport(400, 600);
  far.setInset({ top: 60 });
  far.zoom = 1;
  far.centerOnTile(60, 0);
  far.panBy(0, 9999);
  const atOne = far.y;

  far.zoom = 3;
  far.centerOnTile(60, 0);
  far.panBy(0, 9999);
  assert(far.y > atOne, 'zoomed in, the same bar is fewer world pixels');
  assertEqual(Math.round(far.y * 3), Math.round(atOne), 'and exactly proportionally so');
});

// --- flowers ------------------------------------------------------------

test('the sheet is still drawn in the three greys the genome replaces', () => {
  // The whole feature rests on flowers.png being greyscale in exactly these
  // three values. If the art is redrawn with 254 instead of 255, every flower
  // silently stops taking colour and nothing else here would notice.
  const sheet = decodePng('assets/flora/flowers.png');
  assertEqual(sheet.height, TILE, 'one row');
  assertEqual(sheet.width / TILE, FLOWER_KINDS.length, 'one sprite per kind');

  const seen = new Set();
  for (let i = 0; i < sheet.rgba.length; i += 4) {
    if (sheet.rgba[i + 3] === 0) continue;
    seen.add(`${sheet.rgba[i]},${sheet.rgba[i + 1]},${sheet.rgba[i + 2]}`);
  }
  for (const key of KEYS) {
    assert(seen.has(key.join(',')), `the sheet still uses ${key.join(',')}`);
  }
});

test('the drawn-as-text flowers on the sheet are exactly their drawings', () => {
  // Six kinds were drawn as character grids in tools/make-flower-kinds.mjs and
  // written into the sheet by it. Edit a grid and forget to rerun the tool,
  // and the game draws the old flower under the new name — so read the sheet
  // back and hold every one of those columns to its drawing, pixel for pixel.
  const sheet = decodePng('assets/flora/flowers.png');
  for (const [kind, rows] of Object.entries(FLOWER_DESIGNS)) {
    const want = buildFlower(rows);
    const col = FLOWERS[kind].sprite;
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const si = (y * sheet.width + col * TILE + x) * 4;
        const wi = (y * TILE + x) * 4;
        for (let k = 0; k < 4; k++) {
          assertEqual(sheet.rgba[si + k], want[wi + k], `${kind} at ${x},${y}`);
        }
      }
    }
  }
});

test('every kind past the hand-drawn eight has a drawing, and every drawing a kind', () => {
  const drawnByHand = 8;
  for (const [kind, def] of Object.entries(FLOWERS)) {
    if (def.sprite < drawnByHand) continue;
    assert(FLOWER_DESIGNS[kind], `${kind} lives in column ${def.sprite} but nothing draws it`);
  }
  for (const kind of Object.keys(FLOWER_DESIGNS)) {
    assert(FLOWERS[kind], `${kind} is drawn but is not a kind`);
  }
});

test('every drawn flower takes colour in all three tones', () => {
  // A flower with no greys in it would never change colour, whatever its
  // genome said, and one missing a tone would come out flat. The fixed colours
  // must also never *be* one of the greys, or they would be recoloured too.
  for (const [kind, rows] of Object.entries(FLOWER_DESIGNS)) {
    const used = new Set(rows.join(''));
    for (const tone of ['W', 'M', 'S']) assert(used.has(tone), `${kind} uses ${tone}`);
  }
  for (const [c, rgb] of Object.entries(FLOWER_PALETTE)) {
    if ('WMS'.includes(c)) continue;
    assert(!KEYS.some((k) => k.join() === rgb.join()), `${c} must not be one of the greys`);
  }
});

test('the flower tool is safe to run again and never touches the drawn eight', () => {
  const sheet = decodePng('assets/flora/flowers.png');
  const again = drawFlowerKinds(sheet);
  assertEqual(again.width, sheet.width, 'same width');
  assert(Buffer.from(sheet.rgba).equals(again.rgba), 'identical pixels on a second run');
});

test('no flower kind has an underscore in its id', () => {
  // Seed ids are flowerseed_<kind>_<genome>, split at the first underscore.
  // A kind called forget_me_not would read back as "forget", which is not a
  // kind, and every one of its seeds would quietly become nothing.
  for (const kind of FLOWER_KINDS) {
    assert(!kind.includes('_'), `${kind} has an underscore`);
    const id = flowerSeedId(kind, makeGenome(120));
    assertEqual(readSeedId(id)?.kind, kind, `${kind}'s seeds read back as ${kind}`);
  }
});

test('a genome survives the round trip through a seed id', () => {
  // The id *is* the storage: a seed carries its colour in its own name so the
  // inventory can stay a flat map of counts. If that trip is lossy, a player's
  // seeds quietly turn into different flowers.
  for (const genome of [makeGenome(0), makeGenome(137), makeGenome(200, 90, true), makeGenome(359, 15)]) {
    const id = flowerSeedId('daisy', genome);
    const read = readSeedId(id);
    assertEqual(read.kind, 'daisy', 'the kind comes back');
    assertEqual(read.genome, genome, `${id} comes back unchanged`);
  }
  assertEqual(readSeedId('carrot_seed'), null, 'and it ignores ordinary seeds');
});

test('seeds of the same colour stack, and near-misses do not', () => {
  const a = flowerSeedId('poppy', makeGenome(120));
  const b = flowerSeedId('poppy', makeGenome(120));
  const c = flowerSeedId('poppy', makeGenome(135));
  assertEqual(a, b, 'the same flower gives the same id');
  assert(a !== c, 'a different hue gives a different one');
  assert(flowerSeedId('daisy', makeGenome(120)) !== a, 'and so does a different kind');
});

test('wild flowers only ever come in the two dozen wild colours', () => {
  // Everything between them is what breeding is for. A wild roll that landed
  // anywhere on the wheel would hand the player the whole collection for free.
  const s = { rng: makeRng(31337) };
  const hues = new Set();
  for (let i = 0; i < 600; i++) {
    const g = rollWildGenome(s.rng);
    assertEqual(new Set(g.hues).size, 1, 'a wild flower is all one colour');
    hues.add(petalHue(g));
  }
  assertEqual(hues.size, WILD_HUES, 'exactly the ring, no more');
  for (const hue of hues) assertEqual(hue % HUE_STEP, 0, `${hue} sits on the ring`);
});

test('picking a flower gives its seeds and remembers the colour', () => {
  const s = weedableFarm(9401);
  const genome = makeGenome(210);
  plantFlower(s, s.farmer.x + 1, s.farmer.y, 'peony', genome);

  const gained = pickFlower(s, s.farmer.x + 1, s.farmer.y);
  const id = flowerSeedId('peony', genome);
  assert(gained[id] > 0, 'seeds of that exact flower');
  assertEqual(countItem(s, id), gained[id], 'and they went in the bag');
  assertEqual(flowerAt(s, s.farmer.x + 1, s.farmer.y), null, 'the flower is gone');
  assertEqual(s.grid.getObject(s.farmer.x + 1, s.farmer.y), OBJ.NONE, 'and so is its tile marker');

  assertEqual(pickedCount(s, 'peony'), 1, 'the journal counted it');
  assert(hasFound(s, 'peony', 210), 'and remembers that colour');
  assert(!hasFound(s, 'peony', 30), 'but not one never seen');
  assert(!hasFound(s, 'daisy', 210), 'nor the same colour of another kind');
});

test('the flower itself never goes in the bag', () => {
  // Flowers do not sell and are not carried. What you take away is seeds and
  // the memory of having seen it.
  const s = weedableFarm(9402);
  plantFlower(s, s.farmer.x + 1, s.farmer.y, 'crocus', makeGenome(60));
  const gained = pickFlower(s, s.farmer.x + 1, s.farmer.y);
  for (const id of Object.keys(gained)) {
    assert(isFlowerSeed(id), `${id} should be seeds, not a flower`);
  }
  assertEqual(countItem(s, 'crocus'), 0, 'no flower item exists to hold');
});

test('flowers grow only on open ground you own, and stop at a cap', () => {
  const s = weedableFarm(9403);
  const x = s.farmer.x + 3;
  const y = s.farmer.y + 3;
  assert(canBloom(s, x, y), 'open owned grass will do');

  s.grid.setObject(x, y, OBJ.ROCK);
  assert(!canBloom(s, x, y), 'not where something is standing');
  s.grid.setObject(x, y, OBJ.NONE);

  s.grid.setGround(x, y, GROUND.TILLED);
  assert(!canBloom(s, x, y), 'not in a bed');
  s.grid.setGround(x, y, GROUND.GRASS);

  // Run long enough that the cap, not the clock, is what stops it.
  for (let i = 0; i < FLOWER_INTERVAL * 400; i++) tick(s);
  const owned = s.grid.owned.size * PLOT * PLOT;
  assert(Object.keys(s.flowers).length <= Math.max(1, Math.floor(owned * FLOWER_MAX_FRACTION)),
    'a week away cannot carpet the farm');
  assert(Object.keys(s.flowers).length > 0, 'but some did grow');
});

test("a player's garden does not stop the valley reseeding itself", () => {
  // The bug this split fixes: both ceilings used to count every flower, so
  // hand-planting up to the wild allowance switched wild spawning off for good
  // — measured at zero new wild flowers across 400 spawn windows.
  const s = weedableFarm(9440);
  s.flowers = {};
  const cap = Math.max(1, Math.floor(s.grid.owned.size * PLOT * PLOT * FLOWER_MAX_FRACTION));

  let planted = 0;
  for (let y = 0; y < s.grid.h && planted < cap; y++) {
    for (let x = 0; x < s.grid.w && planted < cap; x++) {
      if (!canPlantAt(s, x, y)) continue;
      plantFlower(s, x, y, 'daisy', makeGenome(120));
      planted++;
    }
  }
  assertEqual(planted, cap, 'a garden the size of the whole wild allowance');
  assertEqual(wildCount(s), 0, 'and none of it grew there on its own');

  for (let i = 0; i < FLOWER_INTERVAL * 400; i++) tick(s);

  assertEqual(wildCount(s), cap, 'the valley still grew its own full share');
  assert(Object.keys(s.flowers).length > planted, 'on top of the garden, not instead of it');
});

test('the valley still keeps to its own allowance', () => {
  const s = weedableFarm(9441);
  s.flowers = {};
  const cap = Math.max(1, Math.floor(s.grid.owned.size * PLOT * PLOT * FLOWER_MAX_FRACTION));

  for (let i = 0; i < FLOWER_INTERVAL * 400; i++) tick(s);

  assertEqual(wildCount(s), cap, 'it fills its share and stops');
  assert(wildCount(s) > 0, 'but it really does grow some');
});

test('the valley never crowds the garden past the total ceiling', () => {
  // Independent must not mean unbounded: if wild spawning could push a farm
  // past totalCap it would silently stop the player's own beds from crossing,
  // which is the very failure the two ceilings exist to avoid.
  const s = weedableFarm(9442);
  s.flowers = {};
  const total = totalCap(s);

  let planted = 0;
  for (let y = 0; y < s.grid.h && planted < total - 1; y++) {
    for (let x = 0; x < s.grid.w && planted < total - 1; x++) {
      if (!canPlantAt(s, x, y)) continue;
      plantFlower(s, x, y, 'daisy', makeGenome(120));
      planted++;
    }
  }

  for (let i = 0; i < FLOWER_INTERVAL * 400; i++) tick(s);

  assertEqual(Object.keys(s.flowers).length, total, 'it took the one free slot');
  assert(Object.keys(s.flowers).length <= total, 'and not a flower more');
});

test('where a flower came from is recorded, and planting is never wild', () => {
  const s = weedableFarm(9443);
  s.flowers = {};
  const at = { x: s.farmer.x + 2, y: s.farmer.y + 2 };

  // A wild *genome* planted by the player is still the player's garden: seeds
  // picked off a wild flower and put back in are not the valley reseeding.
  plantFlower(s, at.x, at.y, 'daisy', makeGenome(120));
  assert(!isCross(flowerAt(s, at.x, at.y).genome), 'the colour is a wild one');
  assertEqual(wildCount(s), 0, 'but the flower is not');
});

test('flowers in an older save all count as the player\'s', () => {
  // Deliberately not guessed from the genome. A guess that calls a hand-planted
  // flower wild would eat the valley's allowance for good, with nothing on
  // screen to explain why the wild flowers stopped. Counting them all as the
  // player's errs the other way: the valley finds its allowance unspent and has
  // one good spring, which is bounded by the total ceiling and self-correcting.
  const s = weedableFarm(9444);
  s.flowers = {};
  const wildAt = { x: s.farmer.x + 2, y: s.farmer.y + 2 };
  const bredAt = { x: s.farmer.x + 3, y: s.farmer.y + 2 };
  plantFlower(s, wildAt.x, wildAt.y, 'daisy', makeGenome(120));       // on the wild ring
  plantFlower(s, bredAt.x, bredAt.y, 'daisy', makeGenome(127, 83));   // off it

  // Exactly what a save written before origins existed looks like.
  const data = JSON.parse(JSON.stringify(serialize(s)));
  data.version = 9;
  for (const f of Object.values(data.flowers)) delete f.wild;

  const back = deserialize(migrate(data));
  assertEqual(back.version, SAVE_VERSION, 'brought up to date');
  assertEqual(back.flowers[`${wildAt.x},${wildAt.y}`].wild, false, 'a wild colour is still the player\'s');
  assertEqual(back.flowers[`${bredAt.x},${bredAt.y}`].wild, false, 'and so is a bred one');
  assertEqual(wildCount(back), 0, 'the valley has nothing to its name yet');
});
test('flowers and their journal survive a save round trip', () => {
  const s = weedableFarm(9404);
  plantFlower(s, s.farmer.x + 1, s.farmer.y, 'phlox', makeGenome(300, 85, true));
  pickFlower(s, s.farmer.x + 1, s.farmer.y);
  plantFlower(s, s.farmer.x + 2, s.farmer.y, 'bluebell', makeGenome(45));

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  const still = flowerAt(back, s.farmer.x + 2, s.farmer.y);
  assertEqual(still.kind, 'bluebell', 'the flower is still standing');
  assertEqual(still.genome, makeGenome(45), 'with its colour intact');
  assertEqual(pickedCount(back, 'phlox'), 1, 'and the journal came too');
  assert(hasFound(back, 'phlox', 300), 'colour and all');
});

test('the seed drawer is grouped by flower, and sorted round the wheel', () => {
  const s = weedableFarm(9405);
  s.inventory = {
    wood: 20,
    [flowerSeedId('daisy', makeGenome(200))]: 3,
    [flowerSeedId('daisy', makeGenome(40))]: 1,
    [flowerSeedId('poppy', makeGenome(90))]: 5,
  };
  const groups = seedGroups(s);
  assertEqual(groups.map((g) => g.kind), ['daisy', 'poppy'], 'a group per flower, in sheet order');
  assertEqual(groups[0].seeds.map((x) => petalHue(x.genome)), [40, 200], 'sorted by colour within it');
  assertEqual(groups[1].seeds[0].qty, 5, 'carrying the counts');
});

test('the farmer can plant on the square he is standing on', () => {
  // He walks onto the tile to plant it, so asking "is anyone standing here" at
  // the moment of planting is asking whether he exists. Sharing one rule with
  // wild growth made every single planting fail with "nowhere to plant it now".
  const s = weedableFarm(9406);
  const at = { x: s.farmer.x, y: s.farmer.y };
  s.grid.setObject(at.x, at.y, OBJ.NONE);
  s.grid.setGround(at.x, at.y, GROUND.GRASS);

  assert(!canBloom(s, at.x, at.y), 'nothing comes up wild under his boots');
  assert(canPlantAt(s, at.x, at.y), 'but he may put one there himself');
});

test('planting a saved colour puts that exact flower back', () => {
  const s = weedableFarm(9407);
  const genome = makeGenome(285);
  const id = flowerSeedId('crocus', genome);
  s.inventory = { [id]: 2 };

  const at = { x: s.farmer.x + 2, y: s.farmer.y };
  s.grid.setObject(at.x, at.y, OBJ.NONE);
  addTask(s, taskForTile(s, at.x, at.y, 'plantflower', { seedId: id }));
  for (let i = 0; i < 900 && s.tasks.length; i++) tick(s);

  const grown = flowerAt(s, at.x, at.y);
  assertEqual(grown.kind, 'crocus', 'the right flower');
  assertEqual(grown.genome, genome, 'in the colour those seeds held');
  assertEqual(countItem(s, id), 1, 'and one seed was spent');
  assertEqual(s.grid.getObject(at.x, at.y), OBJ.FLOWER, 'the tile says so too');
});

test('a queued planting costs nothing if it is cancelled', () => {
  // The same promise planting a crop makes: the seed leaves the bag when it
  // goes in the ground, not when the job is ordered.
  const s = weedableFarm(9408);
  const id = flowerSeedId('daisy', makeGenome(15));
  s.inventory = { [id]: 1 };
  const at = { x: s.farmer.x + 2, y: s.farmer.y };
  s.grid.setObject(at.x, at.y, OBJ.NONE);

  const task = addTask(s, taskForTile(s, at.x, at.y, 'plantflower', { seedId: id }));
  assertEqual(countItem(s, id), 1, 'still in the bag while it waits');
  cancelTask(s, task.id);
  assertEqual(countItem(s, id), 1, 'and still there afterwards');
});

test('a flower record with no tile behind it is swept up on load', () => {
  // The tile marker is what the world draws and what a tap finds, so a record
  // without one is invisible and unreachable — but it would still hold its
  // square against planting and count against the spawn cap.
  const s = weedableFarm(9409);
  const at = { x: s.farmer.x + 1, y: s.farmer.y };
  s.grid.setGround(at.x, at.y, GROUND.GRASS);
  s.grid.setObject(at.x, at.y, OBJ.NONE);
  plantFlower(s, at.x, at.y, 'peony', makeGenome(100));
  s.grid.setObject(at.x, at.y, OBJ.NONE);   // however it happened

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(flowerAt(back, at.x, at.y), null, 'the ghost is gone');
  assert(canPlantAt(back, at.x, at.y), 'and the square is free again');
});

test('a child takes the short way round the colour wheel', () => {
  // The whole reason hue is an angle. As plain numbers, 350 and 10 average to
  // 180 — the exact opposite colour — where anybody looking at two red flowers
  // expects red.
  const rng = makeRng(11);
  assertEqual(blendHue(350, 10, rng), 0, 'red and red make red');
  assertEqual(blendHue(0, 90, rng), 45, 'and the ordinary case still works');
  assertEqual(blendHue(300, 60, rng), 0, 'wrapping through zero');

  // Directly opposite parents have no halfway: it takes after one of them.
  const opposite = blendHue(0, 180, rng);
  assert(opposite === 0 || opposite === 180, 'rather than landing somewhere arbitrary');
});

test('two flowers of a kind raise a third that takes after both', () => {
  const s = weedableFarm(9410);
  const at = { x: s.farmer.x + 3, y: s.farmer.y + 3 };
  for (let dy = -1; dy <= 2; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      s.grid.setGround(at.x + dx, at.y + dy, GROUND.GRASS);
      s.grid.setObject(at.x + dx, at.y + dy, OBJ.NONE);
    }
  }
  plantFlower(s, at.x, at.y, 'poppy', makeGenome(30));
  plantFlower(s, at.x + 1, at.y, 'poppy', makeGenome(90));
  waterFlower(s, at.x, at.y);

  let child = null;
  for (let i = 0; i < 200 && !child; i++) child = breedAt(s, at.x, at.y);
  assert(child, 'a cross eventually took');
  assertEqual(child.kind, 'poppy', 'of their own kind');
  // Either blended to somewhere between them, or inherited from one outright —
  // both are crossings, and both stay within the span of the parents.
  assert(petalHue(child.genome) >= 30 && petalHue(child.genome) <= 90,
    `its colour comes from its parents (got ${petalHue(child.genome)})`);
});

test('a dry bed is a bed left alone', () => {
  // Watering is the whole of the player's control over breeding. A bed they
  // like exactly as it is has to stay exactly as it is, and stopping should be
  // as easy as not doing something.
  const s = weedableFarm(9414);
  const at = { x: s.farmer.x + 3, y: s.farmer.y + 3 };
  for (let dy = -1; dy <= 2; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      s.grid.setGround(at.x + dx, at.y + dy, GROUND.GRASS);
      s.grid.setObject(at.x + dx, at.y + dy, OBJ.NONE);
    }
  }
  plantFlower(s, at.x, at.y, 'bluebell', makeGenome(30));
  plantFlower(s, at.x + 1, at.y, 'bluebell', makeGenome(90));

  for (let i = 0; i < 200; i++) assertEqual(breedAt(s, at.x, at.y), null, 'dry flowers keep to themselves');

  waterFlower(s, at.x, at.y);
  assert(isWatered(s, at.x, at.y), 'watering takes');
  let child = null;
  for (let i = 0; i < 200 && !child; i++) child = breedAt(s, at.x, at.y);
  assert(child, 'and now it will cross');
});

test('a watering outlasts the gap between breeding attempts', () => {
  // Set to the time soil takes to dry at first, which sounded right and was
  // not: soil dries faster than breeding is attempted, so a watering wore off
  // before a single attempt was made and the can appeared to do nothing.
  assert(FLOWER_WET_TICKS > BREED_INTERVAL * 2,
    'a watering must buy several attempts, or the control is a coin toss');
});

test('a watering wears off, and the bed goes quiet again', () => {
  const s = weedableFarm(9415);
  const at = { x: s.farmer.x + 3, y: s.farmer.y + 3 };
  for (let dy = -1; dy <= 2; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      s.grid.setGround(at.x + dx, at.y + dy, GROUND.GRASS);
      s.grid.setObject(at.x + dx, at.y + dy, OBJ.NONE);
    }
  }
  plantFlower(s, at.x, at.y, 'phlox', makeGenome(30));
  plantFlower(s, at.x + 1, at.y, 'phlox', makeGenome(90));
  waterFlower(s, at.x, at.y);

  s.tickCount += FLOWER_WET_TICKS + 1;
  assert(!isWatered(s, at.x, at.y), 'it has dried out');
  for (let i = 0; i < 200; i++) assertEqual(breedAt(s, at.x, at.y), null, 'and stopped crossing');
});

test('the harvest tool gathers mushrooms as well as crops', () => {
  // A mushroom is gathered rather than grown, but it is still something you
  // reach out and take. Clearing the tile still works, as it always has.
  const s = weedableFarm(9418);
  const at = { x: s.farmer.x + 2, y: s.farmer.y };
  s.grid.setGround(at.x, at.y, GROUND.GRASS);
  s.grid.setObject(at.x, at.y, OBJ.NONE);
  sprout(s, at.x, at.y, 'red_toadstool');

  const picked = taskForTile(s, at.x, at.y, 'harvest');
  assert(picked, 'the harvest tool offers itself on a mushroom');
  assertEqual(picked.type, 'forage', 'as a foraging job');
  assertEqual(picked.detail, 'Red toadstool', 'and says which one');
  assertEqual(taskForTile(s, at.x, at.y, 'clear').type, 'forage', 'clearing still picks it too');

  addTask(s, picked);
  for (let i = 0; i < 600 && s.tasks.length; i++) tick(s);
  assertEqual(mushroomAt(s, at.x, at.y), null, 'the farmer picked it');
  assert(countItem(s, SPECIES.toadstool.item) > 0, 'and it went in the bag');
});

test('a tap waters a flower; picking it takes the harvest tool', () => {
  // Watering is what a player does to the same bed again and again, so it
  // belongs on the tool already in their hand. Picking is the thing they do
  // once and cannot undo, and a tap is far too easy to make by accident to be
  // allowed to destroy a colour that took a week to breed.
  const s = weedableFarm(9417);
  const at = { x: s.farmer.x + 2, y: s.farmer.y };
  s.grid.setGround(at.x, at.y, GROUND.GRASS);
  s.grid.setObject(at.x, at.y, OBJ.NONE);
  plantFlower(s, at.x, at.y, 'daisy', makeGenome(0));

  assertEqual(taskForTile(s, at.x, at.y, 'auto').type, 'water', 'a plain tap waters it');
  assertEqual(taskForTile(s, at.x, at.y, 'harvest').type, 'pick', 'harvest picks it');
  assertEqual(taskForTile(s, at.x, at.y, 'clear').type, 'pick', 'and so does clearing the tile');
});

test('watering a flower is work the farmer does', () => {
  const s = weedableFarm(9416);
  const at = { x: s.farmer.x + 2, y: s.farmer.y };
  s.grid.setGround(at.x, at.y, GROUND.GRASS);
  s.grid.setObject(at.x, at.y, OBJ.NONE);
  plantFlower(s, at.x, at.y, 'crocus', makeGenome(180));

  const spec = taskForTile(s, at.x, at.y, 'water');
  assert(spec, 'the water tool offers itself on a flower');
  assertEqual(spec.detail, 'Teal crocus', 'and says which one');

  addTask(s, spec);
  for (let i = 0; i < 600 && s.tasks.length; i++) tick(s);
  assert(isWatered(s, at.x, at.y), 'the farmer watered it');
});

test('only flowers of the same kind will cross', () => {
  const s = weedableFarm(9411);
  const at = { x: s.farmer.x + 3, y: s.farmer.y + 3 };
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      s.grid.setGround(at.x + dx, at.y + dy, GROUND.GRASS);
      s.grid.setObject(at.x + dx, at.y + dy, OBJ.NONE);
    }
  }
  plantFlower(s, at.x, at.y, 'poppy', makeGenome(30));
  plantFlower(s, at.x + 1, at.y, 'daisy', makeGenome(90));
  waterFlower(s, at.x, at.y);

  for (let i = 0; i < 200; i++) assertEqual(breedAt(s, at.x, at.y), null, 'a poppy and a daisy do not');
});

test('breeding needs somewhere to put the child, and stops at a ceiling', () => {
  const s = weedableFarm(9412);
  const at = { x: s.farmer.x + 3, y: s.farmer.y + 3 };
  // Two parents boxed in by rocks: nowhere for a child to go.
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 2; dx++) {
      s.grid.setGround(at.x + dx, at.y + dy, GROUND.GRASS);
      s.grid.setObject(at.x + dx, at.y + dy, OBJ.ROCK);
    }
  }
  s.grid.setObject(at.x, at.y, OBJ.NONE);
  s.grid.setObject(at.x + 1, at.y, OBJ.NONE);
  plantFlower(s, at.x, at.y, 'peony', makeGenome(30));
  plantFlower(s, at.x + 1, at.y, 'peony', makeGenome(90));
  waterFlower(s, at.x, at.y);
  assertEqual(breedAt(s, at.x, at.y), null, 'no bare ground, no child');

  // And the ceiling holds however long a farm is left alone.
  const roomy = weedableFarm(9413);
  for (let i = 0; i < BREED_INTERVAL * 2000; i++) tick(roomy);
  assert(Object.keys(roomy.flowers).length <= totalCap(roomy),
    'a fortnight away cannot bury the farm');
});

test('the recolour cache does not grow without end', () => {
  // Breeding invents colours that have never existed before, so a long session
  // meets a great many of them. A cache that only ever grows is a slow leak
  // however small the entries are.
  for (let hue = 0; hue < CACHE_LIMIT + 80; hue++) {
    flowerCanvas('daisy', makeGenome(hue % 360, 40 + (hue % 60)));
  }
  assert(cacheSize() <= CACHE_LIMIT, `kept ${cacheSize()}, which is over the limit`);
});

test('a child is sometimes blended and sometimes inherited', () => {
  // Both routes are needed, for opposite reasons. Blending finds colours that
  // neither parent had; inheriting keeps the ones they did. Blending alone
  // converges — every generation pulls toward the average, and a bed left
  // crossing long enough goes quietly uniform.
  const rng = makeRng(4242);
  const mum = makeGenome(0, 70);
  const dad = makeGenome(120, 95);

  let inherited = 0;
  let blended = 0;
  for (let i = 0; i < 400; i++) {
    const child = crossGenomes(mum, dad, rng);
    const hueFromParent = child.hue === mum.hue || child.hue === dad.hue;
    const satFromParent = child.sat === mum.sat || child.sat === dad.sat;
    if (hueFromParent && satFromParent) inherited++;
    else blended++;
  }
  assert(inherited > 40, `some children take after a parent outright (got ${inherited})`);
  assert(blended > 40, `and some are a mix of the two (got ${blended})`);
});

test('an inherited gene is copied faithfully', () => {
  // The point of inheriting is that a colour worth having survives another
  // generation intact. A mutation on this path would average it away slowly
  // instead of quickly.
  const rng = makeRng(77);
  const mum = makeGenome(30, 60);
  const dad = makeGenome(210, 90);
  for (let i = 0; i < 400; i++) {
    const child = crossGenomes(mum, dad, rng);
    if (child.hue !== mum.hue && child.hue !== dad.hue) continue;   // a blend
    if (child.sat !== mum.sat && child.sat !== dad.sat) continue;
    assert([mum.hue, dad.hue].includes(child.hue), 'the hue is exactly one parent\u2019s');
    assert([mum.sat, dad.sat].includes(child.sat), 'and so is the strength');
  }
});

test('a bed keeps its extremes instead of going muddy', () => {
  // Measured rather than argued. A bed of red, green and blue is filled in by
  // crossing; with blending alone the colours crowd toward the middle, and the
  // striking ones that went in are gone.
  const spread = (hues) => {
    const x = hues.reduce((n, h) => n + Math.cos((h * Math.PI) / 180), 0) / hues.length;
    const y = hues.reduce((n, h) => n + Math.sin((h * Math.PI) / 180), 0) / hues.length;
    return 1 - Math.hypot(x, y);
  };
  const grow = (rng) => {
    const bed = [makeGenome(0), makeGenome(120), makeGenome(240)];
    while (bed.length < 40) {
      bed.push(crossGenomes(bed[rng.int(bed.length)], bed[rng.int(bed.length)], rng));
    }
    return bed.map(petalHue);
  };

  let total = 0;
  const seeds = [1, 2, 3, 4, 5, 6];
  for (const seed of seeds) total += spread(grow(makeRng(seed)));
  const average = total / seeds.length;
  assert(average > 0.5, `the bed stayed colourful (spread ${average.toFixed(2)})`);
});

test('flowers saved by the one-hue build still open', () => {
  // The single-hue version shipped before the genome became three genes, so
  // there are saves in the wild carrying the old shape — and the new code does
  // not degrade on it, it throws. Both the flowers in the ground and the seeds
  // in the bag have to be rewritten to the flower they always looked like.
  const before = {
    version: 8,
    flowers: {
      '10,10': { kind: 'daisy', hue: 120, sat: 70, split: false },
      '11,10': { kind: 'poppy', hue: 200, sat: 85, split: true },
    },
    inventory: {
      wood: 5,
      flowerseed_daisy_h120: 3,
      flowerseed_poppy_h200s85t: 2,
    },
  };

  const after = migrate(before);
  assertEqual(after.version, SAVE_VERSION, 'brought up to date');

  assertEqual(after.flowers['10,10'].hues, [120, 120, 120], 'a plain flower stays plain');
  assertEqual(after.flowers['10,10'].hue, undefined, 'and loses the old field');
  // The old `split` swung the middle tone 35 degrees; the flower has to keep
  // looking like itself.
  assertEqual(after.flowers['11,10'].hues, [200, 235, 200], 'a two-tone one keeps both tones');

  assertEqual(after.inventory.flowerseed_daisy_h120, 3, 'a plain seed id still works as it was');
  assertEqual(after.inventory['flowerseed_poppy_h200-235-200s85'], 2, 'a two-tone seed is rewritten');
  assertEqual(after.inventory.flowerseed_poppy_h200s85t, undefined, 'and the old id is gone');
  assertEqual(after.inventory.wood, 5, 'everything else is untouched');
});

test('two old seed ids that become one keep their seeds', () => {
  // The old code left the saturation off when it was the default, so the same
  // flower could be written either way. Both land on one id now, and the
  // player should not lose a packet to the tidying up.
  const before = {
    version: 8,
    flowers: {},
    inventory: { flowerseed_daisy_h120t: 2, flowerseed_daisy_h120s70t: 3 },
  };
  const after = migrate(before);
  assertEqual(after.inventory['flowerseed_daisy_h120-155-120'], 5,
    'the counts are added, not overwritten');
});

test('a bred colour says so, and a wild one does not', () => {
  // A crossed colour is the one thing in the bag that cannot be found again by
  // walking around: lose the seeds and it is gone. It should not look like the
  // wild ones in a list of packets.
  const wild = makeGenome(HUE_STEP * 3);
  assert(!isCross(wild), 'straight off the wild ring');
  assertEqual(seedName(flowerSeedId('daisy', wild)), 'Amber daisy seeds', 'named plainly');

  for (const bred of [makeGenome(23), makeGenome(45, 90), makeGenome([45, 120, 45])]) {
    assert(isCross(bred), `${JSON.stringify(bred)} came from parents`);
    assert(seedName(flowerSeedId('daisy', bred)).startsWith('Crossed '), 'and says so');
  }

  // One capital, at the front, wherever the words came from.
  assertEqual(seedName(flowerSeedId('bird', makeGenome(23))),
    'Crossed orange bird of paradise seeds', 'no stray capitals mid-sentence');
});

test('a wild flower is one colour in three shades', () => {
  const [light, mid, dark] = palette(makeGenome(0));
  assert(light[0] > mid[0] && mid[0] > dark[0], 'light to dark');
  for (const tone of [light, mid, dark]) {
    assert(tone[0] > tone[1] && tone[0] > tone[2], 'and all of them red');
  }
});

test('each of the three tones is its own gene', () => {
  // The sheet gives three colours to replace, and a gene apiece is what makes
  // crossing worth doing: a child can take its petals from one parent and its
  // shadow from the other.
  const three = palette(makeGenome([0, 120, 240]));
  assert(three[0][0] > three[0][1], 'petals red');
  assert(three[1][1] > three[1][0], 'middle green');
  assert(three[2][2] > three[2][0], 'shadow blue');

  // The lightnesses are not inherited, so no cross can come out flat or with
  // its shadow brighter than its face.
  const bright = (c) => c[0] + c[1] + c[2];
  assert(bright(three[0]) > bright(three[1]) && bright(three[1]) > bright(three[2]),
    'still lit face, middle and shadow whatever the hues');
});

// --- the market ---------------------------------------------------------

/** Sells `perDay` worth of each good, in dribbles, for a number of days. */
function trade(s, days, perDay) {
  for (let t = 0; t < days * TICKS_PER_DAY; t++) {
    s.tickCount++;
    if (s.tickCount % 600 === 0) {
      for (const [id, value] of Object.entries(perDay)) recordSale(s, id, 1, value / 144);
    }
    updateMarket(s);
  }
}

/** What the player actually realises on a given sales mix, as a multiplier. */
function realised(s, mix) {
  let earned = 0;
  let base = 0;
  for (const [id, value] of Object.entries(mix)) {
    earned += value * priceMultiplier(s, id);
    base += value;
  }
  return earned / base;
}

function marketFarm(seed = 900) {
  return { tickCount: 0, rng: makeRng(seed), market: newMarket() };
}

/**
 * What a sales mix realises, averaged over several weeks.
 *
 * Averaged on purpose. Whether the town happens to want eggplant this week
 * swings a single run a long way, and that swing *is* the feature — a farmer
 * who catches a good week should do well out of it. What has to hold underneath
 * is the gradient: growing several things beats growing one.
 */
function overSeeds(mix, days = 4) {
  const seeds = [1, 7, 42, 99, 900];
  return seeds.reduce((sum, seed) => {
    const s = marketFarm(seed);
    trade(s, days, mix);
    return sum + realised(s, mix);
  }, 0) / seeds.length;
}

test('a farm that has sold nothing sees ordinary prices', () => {
  // The market opens balanced. Anything else would hand an established farm a
  // windfall or a pay cut for a day's play it had already done.
  const s = marketFarm();
  for (const id of TRADED) {
    assertEqual(priceOf(s, id), basePrice(id), `${id} starts at its usual price`);
  }
});

test('the price curve bottoms out only under a real monoculture', () => {
  assertEqual(multiplierFor(1), 1, 'selling a normal share is full price');
  assertEqual(multiplierFor(0), PRICE_CEILING, 'bringing none of it pays the most');
  assertEqual(multiplierFor(GLUT_RATIO), PRICE_FLOOR, 'and the floor needs a glut');
  assert(multiplierFor(2) > 0.85, 'twice your usual share is barely marked down');
  assertEqual(multiplierFor(GLUT_RATIO * 4), PRICE_FLOOR, 'nothing goes below the floor');
});

test('selling one thing and nothing else drives its price down', () => {
  const paid = overSeeds({ eggplant: 50000 });
  assert(paid < 0.8, `a monoculture averages x${paid.toFixed(2)} of full price`);

  const s = marketFarm();
  trade(s, 4, { eggplant: 50000 });
  assertEqual(priceOf(s, 'eggplant'),
    Math.round(basePrice('eggplant') * priceMultiplier(s, 'eggplant')),
    'and the price follows the multiplier');
});

test('what nobody is bringing is worth more than what you are flooding', () => {
  const s = marketFarm();
  trade(s, 4, { eggplant: 50000 });
  const flooded = priceMultiplier(s, 'eggplant');
  const others = TRADED.filter((id) => id !== 'eggplant').map((id) => priceMultiplier(s, id));
  assert(Math.max(...others) > flooded + 0.4, 'with a gap worth switching a few plots over');
});

test('the town has opinions about what it wants, not just what it has', () => {
  // Demand has to reach the price of things you are *not* selling, or the panel
  // has nothing to say: dividing by a drifting number cancels the drift, and
  // every good you did not grow came out at an identical price.
  const s = marketFarm(31);
  trade(s, 6, { eggplant: 50000 });
  const untraded = TRADED.filter((id) => id !== 'eggplant').map((id) => priceMultiplier(s, id));
  const spread = Math.max(...untraded) - Math.min(...untraded);
  assert(spread > 0.15, `the goods she is not selling differ by ${spread.toFixed(2)}`);
});

test('a varied farm is paid close to full price', () => {
  // The point of the whole feature: the gradient between growing one thing and
  // growing several has to be worth the trouble of switching.
  const mono = { eggplant: 50000 };
  const four = { eggplant: 25000, cabbage: 12000, milk: 8000, egg: 5000 };
  const seven = {
    eggplant: 20000, cabbage: 8000, tomato: 6000, corn: 5000,
    milk: 6000, egg: 3000, wool: 2000,
  };

  const over = overSeeds;

  const one = over(mono);
  const some = over(four);
  const many = over(seven);
  assert(one < 0.8, `one crop earns ${one.toFixed(2)} of full price`);
  assert(some > one + 0.1, `four goods earn more (${some.toFixed(2)} against ${one.toFixed(2)})`);
  assert(many > some, `and seven more still (${many.toFixed(2)})`);
  assert(many > 0.95, `a varied farm is paid near full price (${many.toFixed(2)})`);
});

test('a beginner selling their first crops is left alone', () => {
  // The early game has no choice: carrots and wheat are what you can afford.
  // Pricing that as a monoculture would punish a player for being new.
  const paid = overSeeds({ carrot: 150, wheat: 120 });
  assert(paid > 0.9, `a beginner is paid x${paid.toFixed(2)}, near enough full price`);
});

test('a glut clears if you stop flooding it', () => {
  // Measured on the glut alone, with the town's changing appetite held out of
  // it — otherwise this is testing the weather rather than the mechanism.
  const s = marketFarm();
  trade(s, 4, { eggplant: 50000 });
  const glutted = glutRatio(s.market, 'eggplant');
  assert(glutted > 2, 'the town is holding a lot of it to begin with');

  trade(s, 4, { cabbage: 20000 });          // sell something else for a while
  assert(glutRatio(s.market, 'eggplant') < glutted / 2,
    'and works through it once she stops bringing more');
});

test('the market is deterministic, so catching up twice agrees', () => {
  // Same rule as weeds and mushrooms: state.rng only, driven by tickCount.
  // Two farms replaying the same days must arrive at the same prices.
  const a = marketFarm(4321);
  const b = marketFarm(4321);
  trade(a, 5, { corn: 3000, milk: 2000 });
  trade(b, 5, { corn: 3000, milk: 2000 });
  assertEqual(a.market.demand, b.market.demand, 'demand drifted identically');
  assertEqual(TRADED.map((id) => priceOf(a, id)), TRADED.map((id) => priceOf(b, id)),
    'and the prices match');
});

test('demand drifts rather than being redrawn', () => {
  // Drift is what gives the market panel something to show: a good climbing two
  // days running is a trend you can act on, where a fresh roll every twelve
  // hours would be noise you could only react to.
  const s = marketFarm(77);
  const before = { ...s.market.demand };
  trade(s, 1, {});
  let moved = 0;
  for (const id of TRADED) {
    const change = Math.abs(s.market.demand[id] - before[id]) / before[id];
    assert(change < 0.8, `${id} moved by ${(change * 100).toFixed(0)}% in a day, which is a jump`);
    if (change > 0.01) moved++;
  }
  assert(moved >= TRADED.length - 1, 'but everything did move');
});

test('selling records against the market, and only for traded goods', () => {
  const s = farmWithMaterials(902);
  s.inventory = { eggplant: 10, wood: 50 };

  sell(s, 'eggplant', 10);
  assert(s.market.supply.eggplant > 0, 'the town now holds the eggplants');

  sell(s, 'wood', 50);
  assertEqual(s.market.supply.wood, undefined, 'but building materials are not traded');
});

test('an old save opens on a balanced market', () => {
  const old = { version: 6, buildings: [], tasks: [] };
  const out = migrate(old);
  assertEqual(out.version, SAVE_VERSION, 'brought up to date');
  assert(out.market && out.market.demand.eggplant > 0, 'and given a market to trade on');
});

// --- barns the player sizes ---------------------------------------------

test('the smallest barn costs exactly what a barn has always cost', () => {
  // The balance is settled and well liked; making barns sizable is not a
  // licence to reprice the one everybody already has.
  assertEqual(barnCost(3, 2), { wood: 50, stone: 20 }, 'unchanged');
  assertEqual(barnWork(3, 2), 120, 'and takes as long as it always did');
  assertEqual(barnCapacity(3, 2), 4, 'and holds four');
});

test('a bigger barn costs more, but less per tile', () => {
  const small = barnCost(3, 2), big = barnCost(9, 4);
  assert(big.wood > small.wood, 'more wood outright');
  assert(big.wood / 36 < small.wood / 6, 'but cheaper by the tile');
  assertEqual(barnCapacity(9, 4), 24, 'and holds six times as many animals');
});

test('a barn quotes the price of the size actually drawn', () => {
  // The recipe's own cost is the smallest barn's. Everything that shows a
  // price has to ask for the size, or the player is told 50 wood and charged
  // three hundred.
  assertEqual(costLabel('barn'), '50 wood, 20 stone', 'the recipe quotes the smallest');
  assertEqual(costLabel('barn', [9, 5]), '206 wood, 98 stone', 'a big one quotes its own');
  assertEqual(costLabel('fence'), costLabel('fence', [1, 1]), 'fixed things are unaffected');
  assert(BUILDABLES.barn.sizable, 'and the barn is flagged as the one that varies');
});

test('a dragged rectangle snaps to a barn that can be built', () => {
  // Always downward: the barn fits inside what was drawn rather than spilling
  // past it, so the rectangle is a promise about the ground being spent.
  assertEqual(snapBarn(10, 10, 12, 11), { x: 10, y: 10, w: 3, h: 2 }, 'exact fit');
  assertEqual(snapBarn(10, 10, 13, 11), { x: 10, y: 10, w: 3, h: 2 }, 'even width rounds down');
  assertEqual(snapBarn(12, 11, 10, 10), { x: 10, y: 10, w: 3, h: 2 }, 'dragged backwards');
  assertEqual(snapBarn(0, 0, 40, 40), { x: 0, y: 0, w: 9, h: 5 }, 'clamped to the maximum');
  assertEqual(snapBarn(5, 5, 6, 6), null, 'too small to be a barn');
  assertEqual(snapBarn(5, 5, 9, 5), null, 'wide enough but only one row deep');
});

test('a sized barn keeps its size through building, saving and demolishing', () => {
  const s = farmWithMaterials(4242);
  const at = { x: s.farmer.x + 4, y: s.farmer.y };

  const task = addTask(s, taskForTile(s, at.x, at.y, 'build', {
    buildKind: 'barn', size: [7, 3],
  }));
  assertEqual([task.w, task.h], [7, 3], 'the task carries the footprint');
  assertEqual(reservedTiles(s).size, 21, 'and reserves all of it');
  assertEqual(task.work, barnWork(7, 3), 'and takes as long as its size says');

  for (let i = 0; i < 900; i++) tick(s);
  assertEqual(s.buildings.length, 1, 'the barn got built');
  const barn = s.buildings[0];
  assertEqual([barn.w, barn.h], [7, 3], 'the building remembers what was built');
  assertEqual(animalCapacity(s), barnCapacity(7, 3), 'capacity follows the size');

  const reloaded = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual([reloaded.buildings[0].w, reloaded.buildings[0].h], [7, 3], 'and survives a save');

  // Every tile of it answers as the same building, not just the anchor.
  assertEqual(buildingAt(s, barn.x + 6, barn.y + 2).id, barn.id, 'the far corner belongs to it');
  const found = structureAt(s, barn.x + 4, barn.y + 1);
  assertEqual([found.x, found.y], [barn.x, barn.y], 'and reports the anchor');

  const { ok, refund } = demolish(s, barn.x + 4, barn.y + 1);
  assert(ok, 'it comes down');
  assertEqual(refund, refundFor('barn', [7, 3]), 'refunded at its own size, not the recipe’s');
  assert(refund.wood > 25, 'which is more than a small barn would give back');
  assertEqual(buildingAt(s, barn.x, barn.y), null, 'and the whole footprint is clear');
});

test('an old save gets its barns stamped with the size they always had', () => {
  const old = { version: 5, buildings: [{ id: 1, type: 'barn', x: 10, y: 10 }],
    tasks: [{ type: 'build', buildKind: 'barn', x: 20, y: 20 }] };
  const out = migrate(old);
  assertEqual(out.version, SAVE_VERSION, 'brought up to date');
  assertEqual([out.buildings[0].w, out.buildings[0].h], [3, 2], 'the barn is 3x2, as it was');
  assertEqual([out.tasks[0].w, out.tasks[0].h], [3, 2], 'and so is one caught mid-build');
});

test('hands are hired against the animals housed, not the barn count', () => {
  const s = farmWithMaterials(4243);
  assertEqual(handCapacity(s), 0, 'nowhere to house anything, nobody to hire');

  placeStructure(s, 'barn', 5, 5, [3, 2]);
  assertEqual(handCapacity(s), 1, 'a 3x2 barn allows one hand, as it always did');

  placeStructure(s, 'barn', 5, 12, [9, 4]);
  assertEqual(handCapacity(s), 1 + Math.floor(barnCapacity(9, 4) / 4),
    'a big barn brings the hands to work it');
});

test('barns set animal capacity, and only finished ones count', () => {
  const s = farmWithMaterials(703);
  assertEqual(animalCapacity(s), 0, 'no barn, no animals');

  addTask(s, taskForTile(s, 5, 5, 'build', { buildKind: 'barn' }));
  assertEqual(animalCapacity(s), 0, 'a queued barn houses nothing yet');

  for (let i = 0; i < 600; i++) tick(s);
  assertEqual(animalCapacity(s), BARN_CAPACITY, 'one finished barn holds its share');

  completeBuild(s, { buildKind: 'barn', x: 10, y: 10 });
  assertEqual(animalCapacity(s), BARN_CAPACITY * 2, 'capacity is the sum over barns');
});

test('the farmer builds a barn, spending both materials', () => {
  const s = farmWithMaterials(704);
  s.inventory = { wood: 60, stone: 25 };

  addTask(s, taskForTile(s, s.farmer.x + 3, s.farmer.y, 'build', { buildKind: 'barn' }));
  for (let i = 0; i < 900; i++) tick(s);

  assertEqual(s.buildings.length, 1, 'the barn got built');
  assertEqual(s.inventory.wood, 10, '50 wood spent');
  assertEqual(s.inventory.stone, 5, '20 stone spent');
});

test('demolishing a barn clears every tile and refunds half of both materials', () => {
  const s = farmWithMaterials(705);
  completeBuild(s, { buildKind: 'barn', x: 5, y: 5 });

  const res = demolish(s, 6, 6);   // tapped a middle tile, not the anchor
  assert(res.ok, 'demolition should succeed from any footprint tile');
  assertEqual(res.refund, { wood: 25, stone: 10 }, 'half of both materials');
  assertEqual(s.buildings.length, 0, 'the record is gone');

  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      assertEqual(s.grid.getObject(5 + dx, 5 + dy), OBJ.NONE, `tile ${dx},${dy} freed`);
    }
  }
  assertEqual(animalCapacity(s), 0, 'and the capacity goes with it');
});

test('barns survive a save and reload, marks and all', () => {
  const s = farmWithMaterials(706);
  completeBuild(s, { buildKind: 'barn', x: 5, y: 5 });

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.buildings, s.buildings, 'the records persist');
  assertEqual(back.grid.getObject(7, 6), OBJ.BUILDING, 'and so do the footprint marks');
  assertEqual(animalCapacity(back), BARN_CAPACITY, 'capacity survives too');
});

test('two barns cannot overlap', () => {
  const s = farmWithMaterials(707);
  completeBuild(s, { buildKind: 'barn', x: 5, y: 5 });
  assert(!canPlaceAt(s, 'barn', 6, 5), 'overlapping placement is refused');
  assert(!canPlaceAt(s, 'barn', 4, 6), 'even by a single tile');
  assert(canPlaceAt(s, 'barn', 9, 5), 'clear of it is fine');
});

// --- demolition ---------------------------------------------------------

test('everything the player can build can also be taken down', () => {
  // The gap this closed: built structures used to be permanent.
  const s = farmWithMaterials(600);
  for (const kind of Object.keys(BUILDABLES)) {
    const x = 4, y = 4;
    s.grid.ground.fill(GROUND.GRASS);
    s.grid.objects.fill(OBJ.NONE);
    s.troughs = {};
    // Tools too, or the tile keeps whatever was hung on it last: structureAt
    // answers with the tool before anything else, so a leftover scythe made
    // every kind after it pass without being built at all.
    s.tools = {};
    // And buildings, for the same reason one layer down: structureAt answers
    // from the building *record*, so a house left over from the previous turn
    // of the loop made the next building type report itself as a house. This
    // was invisible while barn was the only building there was.
    s.buildings = [];

    completeBuild(s, { buildKind: kind, x, y });
    const found = structureAt(s, x, y);
    assert(found !== null, `${kind} should be recognised once built`);
    // The kind, not merely "something" — that is what catches a stale answer.
    assertEqual(found.kind, kind, `${kind} should be recognised as itself`);
    assert(taskForTile(s, x, y, 'clear') !== null, `${kind} must be removable`);
  }
});

test('a horse eats from a hay bale and eats it away to nothing', () => {
  const s = farmWithMaterials(8500);
  const bx = 6;
  const by = 5;
  completeBuild(s, { buildKind: 'hayBale', x: bx, y: by });
  assertEqual(hayAt(s, bx, by).left, HAY_HELPINGS, 'a fresh bale is full');

  const horse = makeAnimal(s, 'horse', bx + 1, by);
  horse.water = 1e9;
  horse.food = 1;                       // hungry enough to eat right now

  for (let i = 0; i < 5; i++) tick(s);
  assert(horse.food > 1, 'it ate');
  assertEqual(hayAt(s, bx, by).left, HAY_HELPINGS - 1, 'and the bale is one down');

  // Keep it hungry until the bale is finished.
  for (let i = 0; i < HAY_HELPINGS * 40 && hayAt(s, bx, by); i++) {
    horse.food = 1;
    tick(s);
  }

  assertEqual(hayAt(s, bx, by), null, 'the bale is eaten away');
  assertEqual(s.grid.getObject(bx, by), OBJ.NONE, 'and its mark goes with it');
});

test('only grazers eat hay', () => {
  const s = farmWithMaterials(8501);
  const bx = 6;
  const by = 5;
  completeBuild(s, { buildKind: 'hayBale', x: bx, y: by });

  const cow = makeAnimal(s, 'cow', bx + 1, by);
  cow.water = 1e9;
  for (let i = 0; i < 200; i++) { cow.food = 1; tick(s); }

  assertEqual(hayAt(s, bx, by).left, HAY_HELPINGS, 'a cow leaves it alone');
  assert(canGraze(makeAnimal(s, 'horse', bx, by + 2)), 'a horse does not');
});

test('a hungry horse walks to a bale it can see', () => {
  const s = farmWithMaterials(8502);
  const bx = 12;
  const by = 5;
  completeBuild(s, { buildKind: 'hayBale', x: bx, y: by });

  const horse = makeAnimal(s, 'horse', 4, 5);
  horse.water = 1e9;
  const startD = Math.abs(horse.x - bx) + Math.abs(horse.y - by);

  for (let i = 0; i < 400; i++) { horse.food = Math.min(horse.food, 1); tick(s); }

  const endD = Math.abs(horse.x - bx) + Math.abs(horse.y - by);
  assert(endD < startD, `it should have closed the distance (${startD} -> ${endD})`);
  assert(hayAt(s, bx, by) === null || hayAt(s, bx, by).left < HAY_HELPINGS,
    'and got a meal out of it');
});

test('hay bales survive a save round trip, half eaten and all', () => {
  const s = farmWithMaterials(8503);
  completeBuild(s, { buildKind: 'hayBale', x: 6, y: 5 });
  s.hay['6,5'].left = 4;

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(hayAt(back, 6, 5), { left: 4 }, 'still four helpings in it');
  assertEqual(back.grid.getObject(6, 5), OBJ.HAY, 'still standing there');
});

test('a farm saved before hay existed loads without any', () => {
  const s = farmWithMaterials(8504);
  const data = JSON.parse(JSON.stringify(serialize(s)));
  delete data.hay;

  const back = deserialize(data);
  assertEqual(back.hay, {}, 'no bales, and nothing broken');
});

test('the ornaments are buildable, solid and removable', () => {
  // They do nothing, which is the point — but they still have to behave like
  // everything else the player puts down.
  const s = farmWithMaterials(8505);
  for (const [kind, obj] of [['well', OBJ.WELL], ['wheelbarrow', OBJ.WHEELBARROW],
    ['barrel', OBJ.BARREL], ['bucket', OBJ.BUCKET]]) {
    s.grid.objects.fill(OBJ.NONE);
    assert(completeBuild(s, { buildKind: kind, x: 6, y: 6 }), `${kind} builds`);
    assertEqual(s.grid.getObject(6, 6), obj, `${kind} leaves its mark`);
    assert(!s.grid.isWalkable(6, 6, 'farmer'), `${kind} is solid`);
    assert(structureAt(s, 6, 6) !== null, `${kind} is recognised`);
    assert(demolish(s, 6, 6).ok, `${kind} comes down again`);
    assertEqual(s.grid.getObject(6, 6), OBJ.NONE, `${kind} leaves nothing behind`);
  }
});

test("a well's roof overhangs the row above without blocking it", () => {
  // Drawn like a tree: two tiles of art on a one-tile footprint. If the tile
  // above were solid the well would quietly cost twice the ground it looks
  // like it costs.
  const s = farmWithMaterials(8506);
  completeBuild(s, { buildKind: 'well', x: 6, y: 6 });

  assert(objDef(OBJ.WELL).tall, 'the well is a tall sprite');
  assert(s.grid.isWalkable(6, 5, 'farmer'), 'and the row its roof covers is still walkable');
});

test('a hung tool shares its tile with whatever is already there', () => {
  // The whole point of the overlay layer. Everything else on the farm owns its
  // square; these sit on top of a fence, a barn wall or bare grass alike.
  const s = farmWithMaterials(8600);
  completeBuild(s, { buildKind: 'fence', x: 6, y: 6 });
  completeBuild(s, { buildKind: 'barn', x: 10, y: 6 });

  for (const [x, y, what] of [[6, 6, 'a fence'], [11, 7, 'a barn wall'], [4, 4, 'bare grass']]) {
    assert(canPlaceAt(s, 'scythe', x, y, [1, 1]), `a scythe goes on ${what}`);
  }

  assert(completeBuild(s, { buildKind: 'axe', x: 6, y: 6 }), 'built on the fence');
  assertEqual(toolAt(s, 6, 6), 'axe', 'the axe is there');
  assertEqual(s.grid.getObject(6, 6), OBJ.FENCE, 'and so is the fence, untouched');
});

test('a hung tool blocks nothing and is blocked by nothing', () => {
  const s = farmWithMaterials(8601);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  assert(s.grid.isWalkable(x, y, 'farmer'), 'walkable before');

  completeBuild(s, { buildKind: 'shovel', x, y });
  assert(s.grid.isWalkable(x, y, 'farmer'), 'and still walkable with a shovel on it');
  assertEqual(s.grid.getObject(x, y), OBJ.NONE, 'it leaves no mark on the object grid');
});

test('only one tool to a tile', () => {
  const s = farmWithMaterials(8602);
  completeBuild(s, { buildKind: 'axe', x: 5, y: 5 });
  assert(!canPlaceAt(s, 'scythe', 5, 5, [1, 1]), 'no room for a second');
  assertEqual(placementProblem(s, 'scythe', 5, 5, [1, 1]), 'something is hanging there already',
    'and it says why');
});

test('tools refuse water and land you do not own', () => {
  const s = farmWithMaterials(8603);
  s.grid.setGround(7, 7, GROUND.WATER);
  assertEqual(placementProblem(s, 'axe', 7, 7, [1, 1]), 'that would be in the water');

  // Somewhere well outside the starting plot.
  const far = { x: 2, y: 2 };
  s.grid.disown?.(far.x, far.y);
  if (!s.grid.isOwned(far.x, far.y)) {
    assertEqual(placementProblem(s, 'axe', far.x, far.y, [1, 1]), "you don't own that land");
  }
});

test('clearing takes the tool down first, then what it was hanging on', () => {
  // Two taps, in the order you see them: the tool is on top, so it comes off
  // first and the fence is still there underneath.
  const s = farmWithMaterials(8604);
  completeBuild(s, { buildKind: 'fence', x: 6, y: 6 });
  completeBuild(s, { buildKind: 'scythe', x: 6, y: 6 });

  assertEqual(structureAt(s, 6, 6).kind, 'scythe', 'the scythe is what you are pointing at');
  assert(demolish(s, 6, 6).ok, 'and it comes down');
  assertEqual(toolAt(s, 6, 6), null, 'gone');
  assertEqual(s.grid.getObject(6, 6), OBJ.FENCE, 'the fence is untouched');

  assertEqual(structureAt(s, 6, 6).kind, 'fence', 'now the fence is what you are pointing at');
  assert(demolish(s, 6, 6).ok, 'and it comes down too');
});

test('taking a tool down refunds it like anything else built', () => {
  const s = farmWithMaterials(8605);
  const before = countItem(s, 'stone');
  completeBuild(s, { buildKind: 'wateringCan', x: 5, y: 5 });
  assertEqual(countItem(s, 'stone'), before - 3, 'it cost three stone');

  const res = demolish(s, 5, 5);
  assert(res.ok, 'taken down');
  assertEqual(res.refund, { stone: 1 }, 'half of three, rounded down');
});

test('hung tools survive a save round trip', () => {
  const s = farmWithMaterials(8606);
  completeBuild(s, { buildKind: 'axe', x: 5, y: 5 });
  completeBuild(s, { buildKind: 'scythe', x: 6, y: 5 });

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(toolAt(back, 5, 5), 'axe', 'the axe is still up');
  assertEqual(toolAt(back, 6, 5), 'scythe', 'and the scythe');
});

test('a farm saved before tools could be hung loads without any', () => {
  const s = farmWithMaterials(8607);
  const data = JSON.parse(JSON.stringify(serialize(s)));
  delete data.tools;

  const back = deserialize(data);
  assertEqual(back.tools, {}, 'no tools, and nothing broken');
  assertEqual(toolAt(back, 5, 5), null, 'looking one up is simply nothing');
});

test('every hung tool has a sprite to draw', () => {
  // The layer looks a kind up in SPRITES by name, so a buildable added with
  // `overlay: true` and no matching sprite would place fine and draw nothing.
  for (const [kind, def] of Object.entries(BUILDABLES)) {
    if (!def.overlay) continue;
    assert(SPRITES[kind], `${kind} needs a sprite of its own name`);
  }
});

test('hanging a tool through the real build queue destroys nothing under it', () => {
  // Built through the task pipeline, not by calling completeBuild directly:
  // the farmer clears a build site before raising anything on it, and that
  // step is invisible to a test that skips straight to the placement. A scythe
  // hung on a well demolished the well, and every direct-call test passed.
  const s = farmWithMaterials(8610);
  s.money = 99999;
  const wx = s.farmer.x + 2;
  const wy = s.farmer.y;
  completeBuild(s, { buildKind: 'well', x: wx, y: wy });
  assertEqual(s.grid.getObject(wx, wy), OBJ.WELL, 'a well to hang it on');

  const spec = taskForTile(s, wx, wy, 'build', { buildKind: 'scythe' });
  assert(spec, 'the scythe may be queued there');
  addTask(s, spec);

  let n = 0;
  while (s.tasks.length && n < 4000) { tick(s); n++; }

  assertEqual(toolAt(s, wx, wy), 'scythe', 'the scythe went up');
  assertEqual(s.grid.getObject(wx, wy), OBJ.WELL, 'and the well is still standing');
});

test('hanging a tool over a mushroom neither picks nor buries it', () => {
  // The same bug in its other form: clearing a build site forages what is on
  // it, so hanging an axe over a mushroom would have quietly banked it.
  const s = farmWithMaterials(8611);
  const x = s.farmer.x + 2;
  const y = s.farmer.y + 1;
  sprout(s, x, y, 'red_toadstool');
  const before = countItem(s, 'mushroom_toadstool');

  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'axe' }));
  let n = 0;
  while (s.tasks.length && n < 4000) { tick(s); n++; }

  assertEqual(toolAt(s, x, y), 'axe', 'the axe went up');
  assert(mushroomAt(s, x, y), 'the mushroom is still there to be found');
  assertEqual(countItem(s, 'mushroom_toadstool'), before, 'and was not quietly banked');
});

test('a house is built and sized like a barn, and is nothing like one otherwise', () => {
  const s = farmWithMaterials(8700);
  s.inventory = { wood: 500, stone: 500, wheat: 500 };
  assert(completeBuild(s, { buildKind: 'house', x: 6, y: 6, w: 5, h: 3 }), 'built');

  const house = s.buildings.find((b) => b.type === 'house');
  assert(house, 'it went into the building records');
  assertEqual([house.w, house.h], [5, 3], 'at the size asked for');
  for (let y = 6; y < 9; y++) {
    for (let x = 6; x < 11; x++) {
      assertEqual(s.grid.getObject(x, y), OBJ.BUILDING, `${x},${y} is marked`);
    }
  }

  // The things that make a barn a barn must not follow it.
  assertEqual(animalCapacity(s), 0, 'a house houses no animals');
  assert(!canHireHand(s).ok, 'and gives a farmhand nowhere to bring things');
});

test('houses may be even-width where barns may not', () => {
  // A barn's roof is chamfered around a centre ridge board, so an even width
  // leaves it half a tile off centre. A house roof is flat rows with no centre
  // to miss, so the rule does not apply and the limits say so separately.
  assert(BARN_LIMITS.oddWidth, 'a barn still insists');
  assert(!HOUSE_LIMITS.oddWidth, 'a house does not');
  assertEqual(snapBarn(0, 0, 3, 1, HOUSE_LIMITS), { x: 0, y: 0, w: 4, h: 2 },
    'four wide is a legal house');
  assertEqual(snapBarn(0, 0, 3, 1, BARN_LIMITS), { x: 0, y: 0, w: 3, h: 2 },
    'and rounds down to three for a barn');
});

test('both colourways build, and stay told apart', () => {
  const s = farmWithMaterials(8701);
  s.inventory = { wood: 500, stone: 500 };
  completeBuild(s, { buildKind: 'house', x: 4, y: 6, w: 3, h: 2 });
  completeBuild(s, { buildKind: 'stoneHouse', x: 10, y: 6, w: 3, h: 2 });

  assertEqual(structureAt(s, 4, 6).kind, 'house', 'the brick one');
  assertEqual(structureAt(s, 10, 6).kind, 'stoneHouse', 'and the stone one');
});

test('a house is laid out with a roof over it, a door, and windows', () => {
  const grid = houseGrid(5, 3, 'tan');
  assertEqual(grid.above, 2, 'two rows of roof overhang the footprint');
  assertEqual(grid.rows.length, 2, 'a ridge row and an eave row');
  assertEqual(grid.wall.length, 3, 'and a wall row per row of footprint');
  for (const row of [...grid.rows, ...grid.wall]) {
    assertEqual(row.length, 5, 'every row spans the house');
  }

  const front = grid.wall[grid.wall.length - 1];
  assertEqual(front[2], HOUSE.tan.door, 'the door is in the middle of the front');
  assert(grid.wall[1].some((t) => t === HOUSE.tan.window), 'with windows above it');
  assertEqual(grid.rows[0][2], HOUSE.tan.dormer, 'and a dormer in a wide roof');
});

test('a narrow house gets no dormer, which would crowd its own roof edges', () => {
  const grid = houseGrid(3, 2, 'tan');
  assert(!grid.rows[0].includes(HOUSE.tan.dormer), 'no dormer at three wide');
  assertEqual(grid.rows[0], [HOUSE.tan.roofTopL, HOUSE.tan.roofTopM, HOUSE.tan.roofTopR],
    'just the three roof pieces');
});

test('the two colourways draw from different columns of the sheet', () => {
  // They are the same tileset four columns apart, so a mix-up would be silent:
  // a stone house would simply draw as a brick one.
  const tan = houseGrid(4, 2, 'tan');
  const grey = houseGrid(4, 2, 'grey');
  assert(tan.wall[0][0] !== grey.wall[0][0], 'the walls differ');
  assert(tan.rows[0][0] !== grey.rows[0][0], 'and the roofs');
  for (const piece of Object.keys(HOUSE.tan)) {
    assertEqual(HOUSE.grey[piece][0], HOUSE.tan[piece][0] + 4, `${piece} sits four columns right`);
    assertEqual(HOUSE.grey[piece][1], HOUSE.tan[piece][1], `${piece} on the same row`);
  }
});

test('every house sprite is on the town sheet', () => {
  const { w, h } = pngSize('assets/town_tilemap_packed.png');
  for (const [way, set] of Object.entries(HOUSE)) {
    for (const [piece, [cx, cy, sheet]] of Object.entries(set)) {
      assertEqual(sheet, 'town', `${way}.${piece} comes off the town sheet`);
      assert(cx >= 0 && cx < w / TILE, `${way}.${piece} column ${cx} is on the sheet`);
      assert(cy >= 0 && cy < h / TILE, `${way}.${piece} row ${cy} is on the sheet`);
    }
  }
});

test('houses survive a save round trip at the size they were built', () => {
  const s = farmWithMaterials(8702);
  s.inventory = { wood: 500, stone: 500 };
  completeBuild(s, { buildKind: 'stoneHouse', x: 5, y: 5, w: 7, h: 4 });

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  const house = back.buildings.find((b) => b.type === 'stoneHouse');
  assert(house, 'still standing');
  assertEqual([house.w, house.h], [7, 4], 'and still that size');
  assertEqual(back.grid.getObject(8, 6), OBJ.BUILDING, 'with its footprint still marked');
});

test('every buildable is in exactly one build group', () => {
  // The menu is built from the groups, not from BUILDABLES, so a recipe that
  // isn't in a group is not in the menu at all: invisible, unbuildable, and
  // impossible to spot by reading either file on its own.
  const listed = BUILD_GROUPS.flatMap((g) => g.kinds);
  const all = Object.keys(BUILDABLES);

  for (const kind of all) {
    const times = listed.filter((k) => k === kind).length;
    assertEqual(times, 1, `${kind} should appear in exactly one group`);
  }
  for (const kind of listed) {
    assert(BUILDABLES[kind], `${kind} is in a group but is not a buildable`);
  }
  assertEqual(listed.length, all.length, 'and the two lists are the same size');
});

test('the build groups are named and non-empty', () => {
  const ids = BUILD_GROUPS.map((g) => g.id);
  assertEqual(new Set(ids).size, ids.length, 'no two groups share an id');
  for (const g of BUILD_GROUPS) {
    assert(g.name && g.name.length > 0, `${g.id} has a name to put on the button`);
    assert(g.kinds.length > 0, `${g.id} has something in it`);
    assertEqual(buildGroup(g.id), g, 'and can be looked up by id');
  }
  assertEqual(buildGroup('nonsense'), null, 'an unknown group is simply nothing');
});

test('the things a farm is made of come before the ornaments', () => {
  // The point of grouping: the barn was the twenty-first of twenty-one entries
  // in a row nearly nine screens wide. Whatever else moves, it opens the menu.
  const buildings = buildGroup('buildings');
  assertEqual(buildings.kinds[0], 'barn', 'the barn is first');
  assert(buildings.kinds.includes('house'), 'houses are buildings');
  assert(!buildings.kinds.includes('scythe'), 'a scythe is not');

  const decor = buildGroup('decor');
  for (const kind of ['well', 'wheelbarrow', 'barrel', 'bucket']) {
    assert(decor.kinds.includes(kind), `${kind} is an ornament`);
  }
  // Every hung tool is decoration, and none of them is anywhere else.
  for (const [kind, def] of Object.entries(BUILDABLES)) {
    if (def.overlay) assert(decor.kinds.includes(kind), `${kind} belongs with the ornaments`);
  }
});

test('what an animal eats and drinks is filed under Animals, not Buildings', () => {
  // Where a thing is *made* is not how it is *found*: someone hunting for a
  // trough is thinking about a hungry cow, not about carpentry.
  const animals = buildGroup('animals');
  assertEqual(animals.kinds, ['waterTrough', 'feedTrough', 'hayBale'],
    'both troughs and the hay');

  const buildings = buildGroup('buildings');
  for (const kind of animals.kinds) {
    assert(!buildings.kinds.includes(kind), `${kind} has left the buildings`);
  }
});

test('the group buttons fit a phone without scrolling', () => {
  // Four groups at 393px is close: 'Decorations' pushed the row 35px past the
  // 377 it has, which put the last shelf behind a swipe — the exact thing
  // grouping removed. Names are a budget, so this holds them to one.
  const budget = 46;      // characters across every group button, counts aside
  const spent = BUILD_GROUPS.reduce((n, g) => n + g.name.length, 0);
  assert(spent <= budget, `group names total ${spent} characters, budget is ${budget}`);
  for (const g of BUILD_GROUPS) {
    assert(g.name.length <= 12, `"${g.name}" is too long for the row`);
  }
});

test('no group is long enough to bury what is at the end of it', () => {
  // The flat list held twenty-one. The whole change is worth nothing if one
  // group quietly grows back to that.
  for (const g of BUILD_GROUPS) {
    assert(g.kinds.length <= 12, `${g.name} has ${g.kinds.length} in it — split it`);
  }
});

test('a pot is bought from the shop and stands on its own layer', () => {
  const s = farmWithMaterials(8800);
  s.money = 500;
  const x = s.farmer.x + 2;
  const y = s.farmer.y;

  const res = placeDecor(s, 'pot', x, y);
  assert(res.ok, res.reason || 'placed');
  assertEqual(res.spent, DECOR.pot.price, 'and paid for');
  assert(potAt(s, x, y), 'the pot is there');
  // Not on the object grid: that is what lets it hold a flower as well.
  assertEqual(s.grid.getObject(x, y), OBJ.NONE, 'and owns no object');
  assert(s.grid.isWalkable(x, y, 'farmer'), 'nor blocks the way');
});

test('a pot makes ground plantable that flowers would refuse', () => {
  // The reason to own one. Without this a pot could only stand where a flower
  // would already have grown.
  const s = farmWithMaterials(8801);
  s.money = 500;
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.ROAD);

  assert(!canPlantAt(s, x, y), 'no flower grows on a stone road');
  placeDecor(s, 'pot', x, y);
  assert(canPlantAt(s, x, y), 'but one grows in a pot standing on it');
});

test('a flower in a pot is an ordinary flower in every way that matters', () => {
  const s = farmWithMaterials(8802);
  s.money = 500;
  const x = s.farmer.x + 2;
  const y = s.farmer.y + 1;
  s.grid.setGround(x, y, GROUND.DIRT);
  placeDecor(s, 'pot', x, y);

  plantFlower(s, x, y, 'daisy', makeGenome(120));
  const found = flowerAt(s, x, y);
  assert(found, 'the flower is found by the ordinary lookup');
  assertEqual(found.kind, 'daisy', 'and is what was planted');
  assertEqual(s.grid.getObject(x, y), OBJ.FLOWER, 'the grid says a flower is here');

  // Watering, which is what gates breeding, works untouched.
  waterFlower(s, x, y);
  assert(isWatered(s, x, y), 'a potted flower waters like any other');
});

test('every kind drawn as text breeds the way the hand-drawn ones do', () => {
  // Nothing in breeding names a kind, so this should hold by construction —
  // which is exactly why it's worth one test: the six new kinds are the first
  // that arrived from a tool rather than an artist, and a kind that grew and
  // coloured but never crossed would look fine until somebody tried.
  for (const kind of Object.keys(FLOWER_DESIGNS)) {
    const s = farmWithMaterials(8900);
    const y = s.farmer.y + 2;
    const a = { x: s.farmer.x + 2, y };
    const b = { x: s.farmer.x + 3, y };
    plantFlower(s, a.x, a.y, kind, makeGenome(30));
    plantFlower(s, b.x, b.y, kind, makeGenome(90));

    const bred = breedKeptWatered(s, a, b);
    assert(bred, `two ${kind}s crossed`);
    assertEqual(bred.kind, kind, `and the child is a ${kind}`);
    assertEqual(flowerAt(s, bred.x, bred.y)?.kind, kind, `and a ${kind} is what grew there`);
  }
});

test('potted flowers breed with the ones in the ground beside them', () => {
  // "Acts like it is planted in that tile" is the whole requirement, and this
  // is the part of it that would be easiest to get wrong.
  const s = farmWithMaterials(8803);
  s.money = 500;
  const y = s.farmer.y + 2;
  const a = { x: s.farmer.x + 2, y };
  const b = { x: s.farmer.x + 3, y };

  s.grid.setGround(a.x, a.y, GROUND.ROAD);
  placeDecor(s, 'pot', a.x, a.y);
  plantFlower(s, a.x, a.y, 'poppy', makeGenome(30));
  plantFlower(s, b.x, b.y, 'poppy', makeGenome(90));

  const bred = breedKeptWatered(s, a, b);
  assert(bred, 'the potted poppy crossed with the one in the ground');
  assertEqual(bred.kind, 'poppy', 'and the child is a poppy');
});

/**
 * Runs until a pair breeds, watering them both every interval the way a
 * gardener who wants a cross does.
 *
 * Both halves of this were learned the hard way. The child is *listened* for,
 * because wild flowers keep sprouting through a run this long and an earlier
 * version took the first stranger it found for the child — this test was
 * passing on a wild phlox for months, with a seed whose pair never bred. And
 * the pair is *kept watered*, because only wet flowers breed and a single
 * watering dries out: watered once, one pair in ten never crosses at all,
 * which is the mechanic working rather than a bug. Kept watered, a hundred
 * pairs out of a hundred cross — potted or not, identically — the slowest in
 * 17 intervals, which is what the 40 below is measured against.
 *
 * @returns {{kind: string, x: number, y: number}|null} the bred event
 */
function breedKeptWatered(s, a, b, intervals = 40) {
  let bred = null;
  const off = on('flower:bred', (e) => { if (!bred) bred = e; });
  try {
    for (let t = 0; t < BREED_INTERVAL * intervals && !bred; t++) {
      if (t % BREED_INTERVAL === 0) { waterFlower(s, a.x, a.y); waterFlower(s, b.x, b.y); }
      tick(s);
    }
  } finally { off(); }
  return bred;
}

test('picking a potted flower leaves the pot behind', () => {
  const s = farmWithMaterials(8804);
  s.money = 500;
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  placeDecor(s, 'pot', x, y);
  plantFlower(s, x, y, 'daisy', makeGenome(120));

  pickFlower(s, x, y);
  assertEqual(flowerAt(s, x, y), null, 'the flower is picked');
  assert(potAt(s, x, y), 'and the pot is still standing');
  assert(canPlantAt(s, x, y), 'ready for the next one');
});

test('clearing takes the flower first, then the pot, then the road under it', () => {
  const s = farmWithMaterials(8805);
  s.money = 500;
  const x = 6;
  const y = 6;
  completeBuild(s, { buildKind: 'road', x, y });
  placeDecor(s, 'pot', x, y);
  plantFlower(s, x, y, 'daisy', makeGenome(120));

  assertEqual(taskForTile(s, x, y, 'clear').type, 'pick', 'the flower is on top');
  pickFlower(s, x, y);

  assertEqual(taskForTile(s, x, y, 'clear').type, 'liftpot', 'then the pot');
  removePot(s, x, y);

  assertEqual(taskForTile(s, x, y, 'clear').type, 'demolish', 'and only then the road');
});

test('a pot will not go in water, and only one to a tile', () => {
  const s = farmWithMaterials(8806);
  s.money = 500;
  s.grid.setGround(8, 8, GROUND.WATER);
  assert(!canPlaceDecor(s, 8, 8, 'pot'), 'not in the pond');

  placeDecor(s, 'pot', 6, 4);
  assert(!canPlaceDecor(s, 6, 4, 'pot'), 'and not two deep');
});

test('pots survive a save round trip, and older farms have none', () => {
  const s = farmWithMaterials(8807);
  s.money = 500;
  placeDecor(s, 'pot', 5, 5);
  plantFlower(s, 5, 5, 'crocus', makeGenome(180));

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assert(potAt(back, 5, 5), 'the pot is still there');
  assertEqual(flowerAt(back, 5, 5).kind, 'crocus', 'with its flower still in it');

  const older = JSON.parse(JSON.stringify(serialize(s)));
  delete older.pots;
  assertEqual(deserialize(older).pots, {}, 'a farm from before pots simply has none');
});

test('every decoration sprite is on the decorations sheet', () => {
  // The sheet is meant to grow — it went from one frame to two the moment the
  // pot needed a watered version. A name pointing past its right-hand edge
  // draws nothing at all, and there is no canvas here to notice.
  const { w, h } = pngSize('assets/decorations.png');
  assertEqual(h, TILE, 'the sheet is one row tall');
  const columns = w / TILE;
  for (const [name, [cx, cy, sheet]] of Object.entries(DECORATIONS)) {
    assertEqual(sheet, 'decor', `${name} comes off the decorations sheet`);
    assertEqual(cy, 0, `${name} is on the only row there is`);
    assert(cx >= 0 && cx < columns, `${name} wants column ${cx}, the sheet has ${columns}`);
  }
});

test('a pot only looks watered when there is a watered flower in it', () => {
  // The two frames are picked by isWatered, which asks the *flower*. An empty
  // pot has no flower to ask, so it is always the dry frame — which is right,
  // because an empty pot cannot be watered in the first place.
  const s = farmWithMaterials(8810);
  s.money = 500;
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  placeDecor(s, 'pot', x, y);

  assert(!isWatered(s, x, y), 'an empty pot is never watered');
  assertEqual(taskForTile(s, x, y, 'water'), null, 'and cannot be watered');

  plantFlower(s, x, y, 'daisy', makeGenome(120));
  assert(!isWatered(s, x, y), 'nor is a freshly planted one');
  waterFlower(s, x, y);
  assert(isWatered(s, x, y), 'until it is watered');

  pickFlower(s, x, y);
  assert(!isWatered(s, x, y), 'and it goes dry again when the flower is picked');
  assert(potAt(s, x, y), 'with the pot still standing');
});

test('a tap finds the task queued on that tile', () => {
  const s = farmWithMaterials(8900);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  s.grid.setObject(x, y, OBJ.TREE);

  assertEqual(taskCovering(s, x, y), null, 'nothing queued yet');
  const task = addTask(s, taskForTile(s, x, y, 'clear'));
  assertEqual(taskCovering(s, x, y).id, task.id, 'and now the chop is found');

  cancelTask(s, task.id);
  assertEqual(taskCovering(s, x, y), null, 'called off');
});

test('a tap anywhere on a queued building finds it', () => {
  // findTaskAt wants the exact anchor tile. A queued barn covers a rectangle,
  // and the outline the player can see on the map is the whole of it — so
  // tapping the middle of that outline has to reach the task.
  const s = farmWithMaterials(8901);
  s.inventory = { wood: 500, stone: 500 };
  const x = 6;
  const y = 6;
  const task = addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'barn', size: [5, 3] }));
  assert(task, 'the barn is queued');

  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 5; dx++) {
      assertEqual(taskCovering(s, x + dx, y + dy)?.id, task.id,
        `${x + dx},${y + dy} is part of the barn`);
    }
  }
  assertEqual(taskCovering(s, x + 5, y), null, 'and the tile beyond it is not');
});

test('cancelling reaches work on ground no other tool would accept', () => {
  // The reason cancel runs before the other tools: a queued build reserves its
  // ground, and reserved ground refuses everything — including, before this,
  // any way to reach the build standing on it.
  const s = farmWithMaterials(8902);
  s.inventory = { wood: 500, stone: 500 };
  const task = addTask(s, taskForTile(s, 6, 6, 'build', { buildKind: 'barn', size: [3, 2] }));

  assert(isReserved(s, 7, 6), 'the middle of it is spoken for');
  assertEqual(taskForTile(s, 7, 6, 'clear'), null, 'so clear will not touch it');
  assertEqual(taskCovering(s, 7, 6).id, task.id, 'but cancel finds it');
});

test('the later of two tasks on a tile is the one a tap peels off', () => {
  const s = farmWithMaterials(8903);
  const x = s.farmer.x + 2;
  const y = s.farmer.y + 1;
  s.grid.setGround(x, y, GROUND.TILLED);

  const first = addTask(s, taskForTile(s, x, y, 'water'));
  const second = addTask(s, taskForTile(s, x, y, 'plant', { cropType: 'carrot' }));
  assert(first && second && first.id !== second.id, 'two different jobs on one tile');

  assertEqual(taskCovering(s, x, y).id, second.id, 'the newer one is on top');
  cancelTask(s, second.id);
  assertEqual(taskCovering(s, x, y).id, first.id, 'and the older is underneath');
});

test('cancel is a tool on the bar', () => {
  const cancel = TOOLS.find((t) => t.id === 'cancel');
  assert(cancel, 'the bar offers it');
  assert(cancel.name && cancel.hint, 'with a name and a hint');
});

test('cancelling the job the farmer is doing stops him doing it', () => {
  const s = farmWithMaterials(8904);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.grid.setObject(x, y, OBJ.TREE);
  const task = addTask(s, taskForTile(s, x, y, 'clear'));

  let n = 0;
  while (s.farmer.taskId !== task.id && n < 500) { tick(s); n++; }
  assertEqual(s.farmer.taskId, task.id, 'he picked it up');

  cancelTask(s, task.id);
  assertEqual(s.farmer.taskId, null, 'and put it straight back down');
  assertEqual(s.farmer.work, 0, 'with the work he had done dropped');
  assertEqual(s.grid.getObject(x, y), OBJ.TREE, 'the tree is still standing');
});

test('demolishing refunds half the materials, rounded down', () => {
  const s = farmWithMaterials(601);   // needs materials to build in the first place
  completeBuild(s, { buildKind: 'waterTrough', x: 4, y: 4 });   // costs 8 wood

  const res = demolish(s, 4, 4);
  assert(res.ok, 'demolition should succeed');
  assertEqual(res.refund, { wood: 4 }, 'half of 8 wood comes back');

  // A road costs 1 stone, so half of it rounds down to nothing.
  completeBuild(s, { buildKind: 'road', x: 6, y: 6 });
  assertEqual(demolish(s, 6, 6).refund, {}, 'cheap things can refund nothing');
});

test('building then removing is a net loss, never a materials loop', () => {
  const s = farmWithMaterials(602);
  s.inventory = { wood: 100 };
  const before = s.inventory.wood;

  completeBuild(s, { buildKind: 'fence', x: 4, y: 4 });
  const res = demolish(s, 4, 4);
  addItems(s, res.refund);

  assert(s.inventory.wood < before, 'the player must not profit from churn');
  assertEqual(s.inventory.wood, before - 1, 'fence costs 2, refunds 1');
});

test('demolishing a fence clears the tile and reopens the path', () => {
  const s = farmWithMaterials(603);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;

  completeBuild(s, { buildKind: 'fence', x, y });
  assert(!s.grid.isWalkable(x, y, 'farmer'), 'the fence blocks to begin with');

  addTask(s, taskForTile(s, x, y, 'clear'));
  for (let i = 0; i < 300; i++) tick(s);

  assertEqual(s.grid.getObject(x, y), OBJ.NONE, 'the fence is gone');
  assert(s.grid.isWalkable(x, y, 'farmer'), 'and the tile is walkable again');
  assert((s.inventory.wood || 0) > 0, 'materials came back');
});

test('removing a trough from either half takes down the whole thing', () => {
  for (const tapOffset of [0, 1]) {
    const s = farmWithMaterials(604);
    const x = s.farmer.x + 3;
    const y = s.farmer.y;
    completeBuild(s, { buildKind: 'feedTrough', x, y });

    const spec = taskForTile(s, x + tapOffset, y, 'clear');
    assert(spec !== null, `tapping half ${tapOffset} should offer removal`);
    assertEqual(spec.x, x, 'and the task targets the anchor either way');

    addTask(s, spec);
    for (let i = 0; i < 400; i++) tick(s);

    assertEqual(s.grid.getObject(x, y), OBJ.NONE, 'left half cleared');
    assertEqual(s.grid.getObject(x + 1, y), OBJ.NONE, 'right half cleared too');
    assertEqual(Object.keys(s.troughs).length, 0, 'and the record is gone');
  }
});

test('a demolished road goes back to grass, not bare earth', () => {
  const s = farmWithMaterials(605);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  completeBuild(s, { buildKind: 'road', x, y });

  addTask(s, taskForTile(s, x, y, 'clear'));
  for (let i = 0; i < 300; i++) tick(s);
  assertEqual(s.grid.getGround(x, y), GROUND.GRASS, 'road reverts to grass');
});

test('the auto tool never demolishes anything', () => {
  // A stray tap must not be able to destroy something the player paid for.
  const s = farmWithMaterials(606);
  for (const kind of ['fence', 'gate', 'waterTrough', 'road']) {
    s.grid.ground.fill(GROUND.GRASS);
    s.grid.objects.fill(OBJ.NONE);
    s.troughs = {};
    completeBuild(s, { buildKind: kind, x: 4, y: 4 });
    const t = taskForTile(s, 4, 4, 'auto');
    // Auto may offer something useful here (filling a trough, say) — what it
    // must never do is tear the structure down.
    assert(t === null || t.type !== 'demolish', `auto must not demolish a ${kind}`);
  }
});

test('natural obstacles still clear normally, not as demolition', () => {
  const s = farmWithMaterials(607);
  s.grid.setObject(4, 4, OBJ.TREE);
  assertEqual(taskForTile(s, 4, 4, 'clear').type, 'chop', 'a tree is chopped, not demolished');
  s.grid.setObject(5, 4, OBJ.ROCK);
  assertEqual(taskForTile(s, 5, 4, 'clear').type, 'clear', 'a rock is cleared');
});

// --- animals ------------------------------------------------------------

/** A cleared farm with a barn, both troughs filled, and one animal. */
function farmWithAnimal(type = 'chicken', seed = 800) {
  const s = farmWithMaterials(seed);
  s.lastTickTime = 0;                    // see weedableFarm
  completeBuild(s, { buildKind: 'barn', x: 20, y: 2 });
  completeBuild(s, { buildKind: 'waterTrough', x: 4, y: 4 });
  completeBuild(s, { buildKind: 'feedTrough', x: 4, y: 6 });
  s.troughs['4,4'].level = TROUGH_CAPACITY;
  s.troughs['4,6'].level = TROUGH_CAPACITY;
  const animal = makeAnimal(s, type, 6, 5);
  return { s, animal };
}

test('animals never die, no matter how long they are neglected', () => {
  // The rule the whole system is built around. A week of nothing must leave the
  // animal standing there, just unproductive.
  const { s, animal } = farmWithAnimal('cow', 801);
  s.troughs = {};                       // no food, no water, anywhere

  for (let i = 0; i < 7 * 24 * 60 * 60; i++) tick(s);

  // Asked of this cow, not of the headcount: wild animals now wander onto any
  // farm left running this long, and a deer arriving is not the cow surviving.
  assert(s.animals.includes(animal), 'the cow is still here after a week');
  assertEqual(s.animals.filter((a) => !a.wild).length, 1, 'and nothing of yours went missing');
  assert(s.animals[0] === animal, 'and it is the same animal');
  assert(isNeglected(animal), 'it is hungry and thirsty');
  assert(!('health' in animal), 'there should be no health value to drain');
});

test('neglect pauses production without losing progress', () => {
  const { s, animal } = farmWithAnimal('chicken', 802);
  s.troughs = {};
  // Run the rations down early, so it stalls well before it would be ready
  // (a fed chicken lays in 20 minutes, long before it gets thirsty).
  animal.food = 100;
  animal.water = 100;

  for (let i = 0; i < 100; i++) tick(s);
  const stalled = animal.progress;
  assert(stalled > 0, 'it produced while it still had rations');
  assert(isNeglected(animal), 'and is now going without');

  for (let i = 0; i < ANIMALS.chicken.produceTicks * 3; i++) tick(s);
  assertEqual(animal.progress, stalled, 'progress is frozen while neglected');
  assert(!isReady(animal), 'and it never becomes ready');
});

test('feeding a stalled animal resumes production from where it stopped', () => {
  const { s, animal } = farmWithAnimal('chicken', 803);
  s.troughs = {};
  animal.food = 50;
  animal.water = 50;

  for (let i = 0; i < 200; i++) tick(s);
  const stalled = animal.progress;
  assert(isNeglected(animal), 'stalled to begin with');

  animal.food = FOOD_DURATION;
  animal.water = WATER_DURATION;
  for (let i = 0; i < 200; i++) tick(s);

  assert(animal.progress > stalled, 'it picks up again');
  assertEqual(animal.progress, stalled + 200, 'exactly where it left off, nothing lost');
});

test('a fed chicken lays an egg on the ground, not into the bag', () => {
  const { s, animal } = farmWithAnimal('chicken', 804);
  animal.x = 5; animal.y = 5;

  for (let i = 0; i < ANIMALS.chicken.produceTicks + 10; i++) tick(s);

  assert(!isReady(animal), 'a hen is never "ready to collect from"');
  assertEqual(s.inventory.egg, undefined, 'nothing goes straight into the bag');

  const eggs = [...s.grid.objects].filter((o) => o === OBJ.EGG).length;
  assert(eggs >= 1, 'there should be an egg lying about');
  // It reset on laying and has been working again since, so it's well short of
  // another egg rather than exactly zero.
  assert(animal.progress < ANIMALS.chicken.produceTicks, 'and the hen started over');
});

test('an egg on the ground is picked up like anything else lying there', () => {
  const s = farmWithMaterials(8041);
  s.grid.setObject(6, 6, OBJ.EGG);

  const spec = taskForTile(s, 6, 6, 'clear');
  assert(spec !== null, 'the clear tool offers it');
  assertEqual(spec.type, 'pickup', 'as a pick-up');
  assert(s.grid.isWalkable(6, 6, 'farmer'), 'an egg never blocks the way');

  s.farmer.x = 4; s.farmer.y = 6; s.farmer.taskId = null; s.farmer.path = [];
  addTask(s, spec);
  for (let i = 0; i < 200; i++) tick(s);

  assertEqual(s.grid.getObject(6, 6), OBJ.NONE, 'the egg is gone from the ground');
  assertEqual(s.inventory.egg, 1, 'and is in the bag');
});

test('the auto tool picks up eggs too', () => {
  const s = farmWithMaterials(8042);
  s.grid.setObject(6, 6, OBJ.EGG);
  assertEqual(taskForTile(s, 6, 6, 'auto').type, 'pickup', 'tapping an egg picks it up');
});

test('a cow is still milked directly rather than dropping anything', () => {
  const { s, animal } = farmWithAnimal('cow', 8043);
  for (let i = 0; i < ANIMALS.cow.produceTicks + 10; i++) tick(s);

  assert(isReady(animal), 'the cow should be ready to milk');
  assertEqual([...s.grid.objects].filter((o) => o === OBJ.EGG).length, 0, 'and drops nothing');

  const gained = collectFrom(s, animal);
  assertEqual(gained, { milk: 1 }, 'milking yields milk');
  assertEqual(s.inventory.milk, 1, 'straight into the bag');
  assertEqual(animal.stock, 0, 'and the churn is empty again');
});

test('a milked animal banks a few units instead of stopping at one', () => {
  // Without this the expensive animals were far worse than chickens overnight:
  // a hen drops her egg and carries on, while a cow produced one thing and
  // stood idle for the rest of the night.
  const { s, animal } = farmWithAnimal('cow', 8045);
  const each = ANIMALS.cow.produceTicks;

  for (let i = 0; i < each * 2 + 10; i++) tick(s);
  assertEqual(animal.stock, 2, 'two milkings while you were away');

  // ...but not forever. There's a ceiling, so an animal is still worth visiting.
  for (let i = 0; i < each * 10; i++) tick(s);
  assertEqual(animal.stock, PRODUCE_CAP, 'it fills up and then waits');

  const gained = collectFrom(s, animal);
  assertEqual(gained, { milk: PRODUCE_CAP }, 'and the whole lot comes in one tap');
  assertEqual(s.inventory.milk, PRODUCE_CAP, 'not one tap per churn');
});

test('a full animal starts working again the moment you collect', () => {
  const { s, animal } = farmWithAnimal('sheep', 8046);
  for (let i = 0; i < ANIMALS.sheep.produceTicks * (PRODUCE_CAP + 2); i++) tick(s);
  assertEqual(animal.stock, PRODUCE_CAP, 'full');

  collectFrom(s, animal);
  for (let i = 0; i < ANIMALS.sheep.produceTicks + 5; i++) tick(s);
  assertEqual(animal.stock, 1, 'shearing it lets it get back to work');
});

test('hens are not capped — their eggs go on the ground', () => {
  const { s } = farmWithAnimal('chicken', 8047);
  for (let i = 0; i < ANIMALS.chicken.produceTicks * (PRODUCE_CAP + 3); i++) tick(s);

  const eggs = [...s.grid.objects].filter((o) => o === OBJ.EGG).length;
  assert(eggs > PRODUCE_CAP, `a hen keeps laying (${eggs} eggs), the cap is for banking`);
});

test('a save from before banking keeps the milk it was owed', () => {
  const { s, animal } = farmWithAnimal('cow', 8048);
  for (let i = 0; i < ANIMALS.cow.produceTicks + 5; i++) tick(s);
  assertEqual(animal.stock, 1, 'a cow ready to milk');

  // How that farm was written before animals could bank. Pinned to 3 rather
  // than SAVE_VERSION - 1: the point is *that* schema, and the relative form
  // quietly stopped meaning it the moment a version was added after it.
  const old = JSON.parse(JSON.stringify(serialize(s)));
  old.version = 3;
  for (const a of old.animals) { a.ready = a.stock > 0; delete a.stock; }

  const back = deserialize(migrate(old));
  assert(isReady(back.animals[0]), 'the milk it had earned is still there');
  assertEqual(back.animals[0].stock, 1, 'as one unit of stock');
});

test('a hen with nowhere to lay keeps its egg rather than losing it', () => {
  const { s, animal } = farmWithAnimal('chicken', 8044);
  animal.x = 5; animal.y = 5;
  // Box the hen in with rocks so every candidate tile is occupied.
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    s.grid.setObject(5 + dx, 5 + dy, OBJ.ROCK);
  }

  for (let i = 0; i < ANIMALS.chicken.produceTicks + 200; i++) tick(s);
  assertEqual([...s.grid.objects].filter((o) => o === OBJ.EGG).length, 0, 'no egg could be laid');
  assert(animal.progress >= ANIMALS.chicken.produceTicks, 'but the hen stays ready to lay');

  // Clear a space and it lays immediately.
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    s.grid.setObject(5 + dx, 5 + dy, OBJ.NONE);
  }
  tick(s);
  assert([...s.grid.objects].filter((o) => o === OBJ.EGG).length >= 1, 'the egg arrives once there is room');
});

test('animals drink and eat from troughs, draining them', () => {
  const { s, animal } = farmWithAnimal('cow', 805);
  animal.x = 5; animal.y = 4;          // right next to the water trough
  animal.water = 1;                     // parched

  const before = s.troughs['4,4'].level;
  for (let i = 0; i < 40; i++) tick(s);

  assert(s.troughs['4,4'].level < before, 'the trough was drained');
  assert(animal.water > SEEK_THRESHOLD, 'and the cow topped up');
});

test('an animal walks to a trough it can reach', () => {
  const { s, animal } = farmWithAnimal('cow', 806);
  animal.x = 12; animal.y = 12;        // some way off
  animal.water = 1;

  for (let i = 0; i < 600; i++) tick(s);
  assert(animal.water > SEEK_THRESHOLD, 'it found its way to water');
});

test('a fenced-in animal cannot reach an outside trough, but still survives', () => {
  const { s, animal } = farmWithAnimal('cow', 807);
  // Wall the cow into a small pen well away from the troughs.
  for (let x = 10; x <= 14; x++) { s.grid.setObject(x, 10, OBJ.FENCE); s.grid.setObject(x, 14, OBJ.FENCE); }
  for (let y = 10; y <= 14; y++) { s.grid.setObject(10, y, OBJ.FENCE); s.grid.setObject(14, y, OBJ.FENCE); }
  animal.x = 12; animal.y = 12;
  animal.water = 1; animal.food = 1;

  for (let i = 0; i < 5000; i++) tick(s);

  assert(isNeglected(animal), 'it cannot reach the troughs');
  assert(s.animals.includes(animal), 'but it is emphatically still alive');
  assert(animal.x > 10 && animal.x < 14 && animal.y > 10 && animal.y < 14,
    'and it stayed inside the pen');
});

test('a gate keeps an animal in while letting the farmer through', () => {
  const { s, animal } = farmWithAnimal('cow', 808);
  for (let x = 10; x <= 14; x++) { s.grid.setObject(x, 10, OBJ.FENCE); s.grid.setObject(x, 14, OBJ.FENCE); }
  for (let y = 10; y <= 14; y++) { s.grid.setObject(10, y, OBJ.FENCE); s.grid.setObject(14, y, OBJ.FENCE); }
  s.grid.setObject(10, 12, OBJ.GATE);
  animal.x = 12; animal.y = 12;
  animal.water = 1;

  for (let i = 0; i < 3000; i++) tick(s);
  assert(animal.x > 10 && animal.x < 14, 'the gate held the cow in');
  assert(findPath(s.grid, { x: 2, y: 12 }, { x: 12, y: 12 }, { actor: 'farmer' }) !== null,
    'while the farmer can still walk in to tend it');
});

test('filling troughs: water is free, feed costs the cheapest crop you have', () => {
  const { s } = farmWithAnimal('chicken', 809);
  s.troughs['4,4'].level = 0;
  s.troughs['4,6'].level = 0;
  s.inventory = { carrot: 10, eggplant: 10 };   // carrot is the cheaper one

  assert(fillWaterTrough(s, 4, 4).ok, 'water always works');
  assertEqual(s.troughs['4,4'].level, TROUGH_CAPACITY, 'and fills it up');

  const fed = fillFeedTrough(s, 4, 6);
  assert(fed.ok, 'feeding should work');
  assertEqual(fed.food, 'carrot', 'it reaches for the cheapest crop');
  assertEqual(s.inventory.carrot, 10 - FEED_COST, 'which is consumed');
  assertEqual(s.inventory.eggplant, 10, 'and the pricey crop is left alone');
});

test('bought feed is a fallback, never used while crops are to hand', () => {
  const { s } = farmWithAnimal('chicken', 8091);
  s.troughs['4,6'].level = 0;
  s.inventory = { carrot: 10, feed: 10 };

  assertEqual(pickFeed(s), 'carrot', 'crops come first even with feed in the bag');
  const fed = fillFeedTrough(s, 4, 6);
  assertEqual(fed.food, 'carrot', 'and that is what gets used');
  assertEqual(s.inventory.feed, 10, 'the bought feed is untouched');
});

test('bought feed keeps animals fed when the larder is empty', () => {
  const { s } = farmWithAnimal('chicken', 8092);
  s.troughs['4,6'].level = 0;
  s.inventory = { feed: 5 };                    // no crops at all

  assertEqual(pickFeed(s), 'feed', 'feed is the fallback');
  const fed = fillFeedTrough(s, 4, 6);
  assert(fed.ok, 'the trough still fills');
  assertEqual(fed.food, 'feed', 'using bought feed');
  assertEqual(s.inventory.feed, 5 - FEED_COST, 'which is consumed');
  assertEqual(s.troughs['4,6'].level, TROUGH_CAPACITY, 'to the brim');
});

test('feed is never eaten as a crop, and produce is never fed back', () => {
  const { s } = farmWithAnimal('chicken', 8093);
  // Only ineligible things in the bag: feed is a fallback, the rest never count.
  s.inventory = { wood: 50, stone: 50, egg: 50, milk: 50, carrot_seed: 50 };
  assertEqual(pickFeed(s), null, 'none of these are animal food');

  s.inventory.feed = FEED_COST;
  assertEqual(pickFeed(s), 'feed', 'but bought feed is');
});

test('feed costs more than growing it yourself', () => {
  // The whole point of feed: convenience at a premium, not the sensible choice.
  const cheapestCrop = Math.min(...Object.keys(CROPS).map((c) => ITEMS[c].sell));
  assert(MATERIALS.feed.buy > cheapestCrop,
    `feed at $${MATERIALS.feed.buy} should cost more than a $${cheapestCrop} crop`);
});

test('feeding is refused when there is nothing to spare', () => {
  const { s } = farmWithAnimal('chicken', 810);
  s.inventory = { carrot: FEED_COST - 1, feed: FEED_COST - 1 };
  const res = fillFeedTrough(s, 4, 6);
  assert(!res.ok, 'cannot feed with less than a full helping of either');
  assertEqual(s.inventory.carrot, FEED_COST - 1, 'and nothing is taken');
  assertEqual(s.inventory.feed, FEED_COST - 1, 'from either source');
});

test('buying livestock is gated on barn capacity', () => {
  const s = farmWithMaterials(811);
  s.money = 10000;

  assert(!buyAnimal(s, 'chicken', 5, 5).ok, 'no barn, no animals');

  completeBuild(s, { buildKind: 'barn', x: 20, y: 2 });
  for (let i = 0; i < BARN_CAPACITY; i++) {
    assert(buyAnimal(s, 'chicken', 5 + i, 5).ok, `chicken ${i + 1} fits`);
  }
  const overflow = buyAnimal(s, 'chicken', 5, 6);
  assert(!overflow.ok, 'the barn is full');
  assertEqual(s.animals.length, BARN_CAPACITY, 'and no extra animal appeared');

  completeBuild(s, { buildKind: 'barn', x: 20, y: 6 });
  assert(buyAnimal(s, 'cow', 5, 7).ok, 'a second barn makes room');
});

test('buying an animal costs money and puts it on the map', () => {
  const s = farmWithMaterials(812);
  s.money = 1000;
  completeBuild(s, { buildKind: 'barn', x: 20, y: 2 });

  const res = buyAnimal(s, 'cow', 7, 9);
  assert(res.ok, 'purchase should succeed');
  assertEqual(s.money, 1000 - ANIMALS.cow.price, 'money spent');
  assertEqual(s.animals.length, 1, 'and a cow exists');
  assertEqual([res.animal.x, res.animal.y], [7, 9], 'exactly where the player put it');
});

test('an animal is placed where the player says, and refused where it cannot stand', () => {
  const s = farmWithMaterials(815);
  s.money = 1000;
  completeBuild(s, { buildKind: 'barn', x: 20, y: 2 });
  s.grid.setObject(6, 6, OBJ.FENCE);

  assert(!canPlaceAnimal(s, 6, 6), 'not on a fence');
  assert(!canPlaceAnimal(s, 20, 2), 'not inside a barn');
  assert(!canPlaceAnimal(s, -1, 5), 'not off the map');
  assert(canPlaceAnimal(s, 8, 8), 'open ground is fine');

  const bad = buyAnimal(s, 'cow', 6, 6);
  assert(!bad.ok, 'buying onto a blocked tile is refused');
  assertEqual(s.money, 1000, 'and costs nothing');
  assertEqual(s.animals.length, 0, 'with no animal created');
});

test('checking affordability does not charge for the animal', () => {
  // The shop asks canBuyAnimal() before sending the player off to pick a spot;
  // backing out of that must cost nothing.
  const s = farmWithMaterials(816);
  s.money = 1000;
  completeBuild(s, { buildKind: 'barn', x: 20, y: 2 });

  assert(canBuyAnimal(s, 'cow').ok, 'affordable');
  assertEqual(s.money, 1000, 'but no money has moved');
  assertEqual(s.animals.length, 0, 'and no animal exists yet');
});

test('animals survive a save and reload mid-production', () => {
  const { s } = farmWithAnimal('cow', 813);
  for (let i = 0; i < 500; i++) tick(s);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  for (let i = 0; i < 500; i++) { tick(s); tick(back); }

  assertEqual(serialize(back), serialize(s), 'animals must replay identically');
});

test('production while away matches production while watching', () => {
  // Offline catch-up is the whole premise; animals must obey it too.
  const a = farmWithAnimal('chicken', 814);
  const b = farmWithAnimal('chicken', 814);
  b.s.lastTickTime = a.s.lastTickTime;

  for (let i = 0; i < ANIMALS.chicken.produceTicks * 2; i++) tick(a.s);
  for (let i = 0; i < ANIMALS.chicken.produceTicks * 2; i++) tick(b.s);

  assertEqual(serialize(b.s), serialize(a.s), 'catch-up must match live play');
});

// --- shop ---------------------------------------------------------------

test('staple seeds are always in stock', () => {
  const s = newGame(1);
  // Whatever the rotation, a player must never be stranded with nothing to plant.
  for (let r = 0; r < 12; r++) {
    s.tickCount = r * ROTATION_TICKS;
    const stock = stockedSeedCrops(s);
    for (const staple of STAPLE_SEEDS) {
      assert(stock.includes(staple), `rotation ${r} dropped the staple ${staple}`);
    }
  }
});

test('the rotating selection offers exactly two extra crops', () => {
  const s = newGame(42);
  for (let r = 0; r < 12; r++) {
    s.tickCount = r * ROTATION_TICKS;
    const stock = stockedSeedCrops(s);
    const rotating = stock.filter((c) => !STAPLE_SEEDS.includes(c));
    assertEqual(rotating.length, ROTATING_COUNT, `rotation ${r} offered the wrong count`);
    assertEqual(new Set(stock).size, stock.length, 'no duplicates in the stock list');
  }
});

test('every rotation stocks something slow enough to leave overnight', () => {
  // The rotation once drew both slow crops out at the same time, which left a
  // player checking in at bedtime with nothing but 4- and 5-minute crops to
  // plant. One seed comes from each tier now, so that cannot happen.
  const slow = ROTATING_TIERS[ROTATING_TIERS.length - 1];
  for (const seed of [11, 12, 13]) {
    const s = newGame(seed);
    for (let r = 0; r < 40; r++) {
      s.tickCount = r * ROTATION_TICKS;
      const stock = stockedSeedCrops(s);
      assert(stock.some((c) => slow.includes(c)),
        `seed ${seed} rotation ${r} offered nothing slow: ${stock.join(', ')}`);
    }
  }
});

test('the rotation still moves — no tier is stuck on one crop', () => {
  const s = newGame(14);
  const seen = new Set();
  for (let r = 0; r < 40; r++) {
    s.tickCount = r * ROTATION_TICKS;
    for (const c of stockedSeedCrops(s)) seen.add(c);
  }
  for (const crop of ROTATING_TIERS.flat()) {
    assert(seen.has(crop), `${crop} never came up across 40 rotations`);
  }
});

test('stock is stable within a rotation and changes across rotations', () => {
  const s = newGame(77);

  s.tickCount = 5;
  const early = stockedSeedCrops(s).join();
  s.tickCount = ROTATION_TICKS - 1;
  assertEqual(stockedSeedCrops(s).join(), early, 'stock must not shift mid-rotation');

  // Over many rotations the selection must actually vary, or it isn't a rotation.
  const seen = new Set();
  for (let r = 0; r < 20; r++) {
    s.tickCount = r * ROTATION_TICKS;
    seen.add(stockedSeedCrops(s).join());
  }
  assert(seen.size > 1, 'the rotating selection never changed');
});

test('stock is derived, so it needs no save data and survives a reload', () => {
  const s = newGame(2718);
  s.tickCount = 3 * ROTATION_TICKS + 500;
  const expected = stockedSeedCrops(s);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(stockedSeedCrops(back), expected, 'stock must survive persistence');
});

test('choosing shop stock does not disturb the simulation rng', () => {
  // The shop must be a pure observer: if it consumed state.rng, opening the
  // panel would change how the farmer wanders.
  const s = newGame(31415);
  const before = s.rng.getState();
  stockedSeedCrops(s);
  buyList(s);
  assertEqual(s.rng.getState(), before, 'shop must not consume the simulation rng');
});

test('buying moves money into the bag, and refuses when short', () => {
  const s = newGame(9);
  s.money = 20;
  s.inventory = {};

  const ok = buy(s, 'carrot_seed', 2);
  assert(ok.ok, `expected the purchase to succeed: ${ok.reason}`);
  assertEqual(s.money, 20 - CROPS.carrot.seedCost * 2, 'money deducted');
  assertEqual(s.inventory.carrot_seed, 2, 'seeds delivered');

  const broke = buy(s, 'carrot_seed', 99);
  assert(!broke.ok, 'should refuse when it costs more than you have');
  assertEqual(s.inventory.carrot_seed, 2, 'and change nothing');
});

test('buying refuses seeds that are not in this rotation', () => {
  const s = newGame(11);
  s.money = 10000;
  const stocked = stockedSeedCrops(s);
  const missing = Object.keys(CROPS).find((c) => !stocked.includes(c));

  const res = buy(s, `${missing}_seed`, 1);
  assert(!res.ok, `${missing} is out of stock and must not be purchasable`);
  assertEqual(s.money, 10000, 'no money moved');
});

test('selling empties the stack and pays out', () => {
  const s = newGame(9);
  s.money = 0;
  s.inventory = { corn: 3 };

  const res = sell(s, 'corn', 2);
  assert(res.ok, 'sale should succeed');
  assertEqual(s.money, ITEMS.corn.sell * 2, 'paid the sell price');
  assertEqual(s.inventory.corn, 1, 'stack reduced');

  const all = sellAll(s, 'corn');
  assert(all.ok, 'sell-all should succeed');
  assertEqual(s.inventory.corn, undefined, 'stack cleared');
});

test('selling refuses more than you own and pays nothing for junk', () => {
  const s = newGame(9);
  s.money = 0;
  s.inventory = { corn: 1 };

  assert(!sell(s, 'corn', 5).ok, 'cannot sell what you do not have');
  assertEqual(s.money, 0, 'no money created');
  assert(!sell(s, 'nonsense', 1).ok, 'unknown items are not sellable');
});

test('seeds resell at half price, so there is no money loop', () => {
  const s = newGame(9);
  s.money = 1000;
  s.inventory = {};

  const before = s.money;
  buy(s, 'carrot_seed', 4);
  sellAll(s, 'carrot_seed');
  assert(s.money < before, 'buying then reselling must lose money, never gain it');
});

test('every crop turns a profit, and the long ones pay far more per planting', () => {
  // The balance shape the game leans on: short crops win per minute, long crops
  // win per planting. If this inverts, nobody would ever plant the slow ones.
  const rows = Object.entries(CROPS).map(([id, def]) => {
    const avgYield = (def.yield[0] + def.yield[1]) / 2;
    const profit = avgYield * ITEMS[id].sell - def.seedCost;
    return { id, mins: def.growTicks / 60, profit, perMin: profit / (def.growTicks / 60) };
  }).sort((a, b) => a.mins - b.mins);

  for (const r of rows) {
    assert(r.profit > 0, `${r.id} loses money: ${r.profit}`);
  }

  const shortest = rows[0];
  const longest = rows[rows.length - 1];
  assert(longest.profit > shortest.profit * 5,
    `long crops must be worth the wait: ${longest.id} ${longest.profit} vs ${shortest.id} ${shortest.profit}`);
  assert(shortest.perMin > longest.perMin,
    'short crops should still win on profit per minute, to reward active play');
});

test('a new farm can afford to get started', () => {
  const s = newGame(5);
  const cheapest = Math.min(...stockedSeedCrops(s).map((c) => CROPS[c].seedCost));
  assert(s.money >= cheapest * 3,
    `a new player should be able to buy a few seeds: $${s.money} vs $${cheapest} each`);
});

// --- the away summary ---------------------------------------------------

test('suspended events are counted instead of dispatched', () => {
  // Catch-up suspends events so a two-day replay doesn't fire thousands of
  // toasts. The tally is how the summary gets built without the simulation
  // knowing anyone is listening.
  let heard = 0;
  const off = on('task:done', () => { heard++; });

  suspend();
  startTally();
  emitUnlessSuspended('task:done', { task: { type: 'harvest' }, gained: { corn: 3 } });
  emitUnlessSuspended('task:done', { task: { type: 'harvest' }, gained: { corn: 2 } });
  emitUnlessSuspended('crop:died', { type: 'carrot' });
  const tally = stopTally();
  resume();
  off();

  assertEqual(heard, 0, 'nothing should have been dispatched while suspended');
  assertEqual(tally.counts['task:done'], 2, 'both tasks counted');
  assertEqual(tally.counts['task:harvest'], 2, 'and counted by kind');
  assertEqual(tally.counts['crop:died'], 1, 'other events counted too');
  assertEqual(tally.items.corn, 5, 'and the haul is added up');
});

test('events dispatch normally again once the tally stops', () => {
  let heard = 0;
  const off = on('task:done', () => { heard++; });
  emitUnlessSuspended('task:done', { task: { type: 'chop' } });
  off();
  assertEqual(heard, 1, 'live play is unaffected');
});

test('catch-up returns a tally of what happened while away', async () => {
  const s = newGame(9001);
  s.grid.objects.fill(OBJ.NONE);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.grid.setObject(x, y, OBJ.ROCK);
  addTask(s, taskForTile(s, x, y, 'clear'));

  let done = 0;
  const off = on('task:done', () => { done++; });
  const result = await runCatchup(600 * TICK_MS, () => tick(s));
  off();

  assertEqual(done, 0, 'the replay must stay silent');
  assert(result.tally !== null, 'but it reports what it saw');
  assertEqual(result.tally.counts['task:clear'], 1, 'the rock got cleared');
  assert((result.tally.items.stone || 0) >= 2, 'and the stone was counted');
});

test('a short absence is not worth a summary', () => {
  const s = newGame(9002);
  assertEqual(buildSummary(s, { ticks: 30, tally: null }), null, 'half a minute is not news');
});

test('the summary reports work, hauls and losses', () => {
  const s = newGame(9003);
  const summary = buildSummary(s, {
    ticks: 7200,
    tally: {
      counts: { 'task:done': 5, 'crop:ripe': 4, 'crop:died': 2, 'animal:ready': 1 },
      items: { corn: 12, egg: 2 },
    },
  });

  assert(summary !== null, 'two hours of work deserves a summary');
  assert(summary.headline.includes('2 hours'), `headline should say how long: ${summary.headline}`);
  const text = summary.lines.join(' | ');
  assert(text.includes('5 jobs finished'), `expected the job count: ${text}`);
  assert(text.includes('12 corn'), `expected the haul: ${text}`);
  assert(text.includes('spoiled'), `expected the losses: ${text}`);
});

test('the summary nudges about neglected animals and unwatered seeds', () => {
  // Animals never die, so this is the only place neglect ever surfaces.
  const { s, animal } = farmWithAnimal('cow', 9004);
  animal.food = 0;
  animal.water = 0;
  const bed = { x: s.farmer.x + 1, y: s.farmer.y };
  s.grid.setGround(bed.x, bed.y, GROUND.TILLED);
  plantCrop(s, bed.x, bed.y, 'carrot');          // planted, never watered

  const summary = buildSummary(s, { ticks: 3600, tally: { counts: {}, items: {} } });

  assert(summary !== null, 'nudges alone are worth showing');
  const nudges = summary.nudges.join(' | ');
  assert(/animal is/.test(nudges), `expected the animal nudge: ${nudges}`);
  assert(/waiting to be watered/.test(nudges), `expected the seed nudge: ${nudges}`);
});

test('a quiet absence with nothing to report shows nothing', () => {
  const s = newGame(9005);
  s.crops = {};
  s.animals = [];
  assertEqual(buildSummary(s, { ticks: 3600, tally: { counts: {}, items: {} } }), null,
    'no work, no losses, nothing needing attention');
});

test('a sheep grows wool, sheared directly like a cow is milked', () => {
  const { s, animal } = farmWithAnimal('sheep', 8200);
  const def = animalDef('sheep');

  for (let i = 0; i < def.produceTicks + 5; i++) tick(s);

  assert(isReady(animal), 'the fleece is ready after its full time');
  let dropped = 0;
  s.grid.objects.forEach((o) => { if (o === OBJ.EGG) dropped++; });
  assertEqual(dropped, 0, 'a sheep leaves nothing lying in the grass');

  const gained = collectFrom(s, animal);
  assertEqual(gained, { wool: 1 }, 'shearing yields wool');
  assertEqual(countItem(s, 'wool'), 1, 'and it lands in the bag');
});

test('wool takes longer than milk and is worth more when it comes', () => {
  // The point of a sheep: fewer, bigger collections. It's the animal for
  // someone who looks in twice a day, the way the slow crops are the seed for
  // someone planting before bed.
  assert(animalDef('sheep').produceTicks > animalDef('cow').produceTicks,
    'wool is slower than milk');
  assert(ITEMS.wool.sell > ITEMS.milk.sell, 'and a fleece is worth more than a churn');

  const cow = farmWithAnimal('cow', 8201);
  const sheep = farmWithAnimal('sheep', 8201);
  for (let i = 0; i < animalDef('cow').produceTicks + 5; i++) { tick(cow.s); tick(sheep.s); }

  assert(isReady(cow.animal), 'the cow is ready first');
  assert(!isReady(sheep.animal), 'the sheep is still growing its fleece');
});

// --- the sell list, grouped ---------------------------------------------

test('everything sellable belongs to a known group', () => {
  // A new item added without a group would silently land in Materials, which
  // is the sort of thing nobody notices until a cow's milk turns up there.
  const known = new Set(ITEM_GROUPS.map((g) => g.id));
  for (const [id, def] of Object.entries(ITEMS)) {
    if (!def.sell) continue;
    assert(def.group, `${id} has no group`);
    assert(known.has(def.group), `${id} is in an unknown group: ${def.group}`);
  }
  // Seeds are generated per crop rather than listed, so they're recognised by
  // shape. If that ever stops working they'd scatter through Materials.
  for (const crop of Object.keys(CROPS)) {
    assertEqual(itemGroup(seedIdFor(crop)), 'seed', `${crop} seeds`);
  }
});

test('the sell list comes back under headings, in a fixed order', () => {
  const s = farmWithMaterials(9980);
  s.inventory = {
    carrot: 4, wool: 2, mushroom_morel: 1, wood: 10, carrot_seed: 3,
  };

  const groups = sellGroups(s);
  assertEqual(groups.map((g) => g.id), ['crop', 'produce', 'foraged', 'material', 'seed'],
    'the order is the one declared, not whatever the bag happens to hold');
  assertEqual(groups.map((g) => g.rows.length), [1, 1, 1, 1, 1], 'one of each');
});

test('a group vanishes once the last of it is sold', () => {
  const s = farmWithMaterials(9981);
  s.inventory = { carrot: 4, wool: 2 };
  assertEqual(sellGroups(s).map((g) => g.id), ['crop', 'produce'], 'both present');

  sellAll(s, 'wool');
  assertEqual(sellGroups(s).map((g) => g.id), ['crop'], 'and the empty heading goes with it');

  sellAll(s, 'carrot');
  assertEqual(sellGroups(s), [], 'an empty bag has no headings at all');
});

test('a heading is worth what the whole group is worth', () => {
  const s = farmWithMaterials(9982);
  s.inventory = { carrot: 3, cabbage: 2 };            // 3x10 + 2x40

  const [crops] = sellGroups(s);
  assertEqual(groupValue(crops), 3 * ITEMS.carrot.sell + 2 * ITEMS.cabbage.sell,
    'the number beside the heading is the money in that group');
});

test('grouping does not change what is sellable', () => {
  // The flat list is still the source of truth; grouping only arranges it.
  const s = farmWithMaterials(9983);
  s.inventory = {
    carrot: 4, wool: 2, mushroom_bolete: 3, stone: 7, wheat_seed: 2, feed: 1,
  };
  const flat = sellList(s).map((r) => r.id).sort();
  const grouped = sellGroups(s).flatMap((g) => g.rows.map((r) => r.id)).sort();
  assertEqual(grouped, flat, 'every row appears exactly once, under exactly one heading');
});

// --- decorations --------------------------------------------------------

test('a decoration always costs more than clearing it gives back', () => {
  // Otherwise it's a money press: buy a tree, chop it, sell the wood, repeat.
  for (const kind of Object.keys(DECOR)) {
    const back = salvageValue(kind);
    assert(DECOR[kind].price > back,
      `${kind} costs $${DECOR[kind].price} and gives back $${back}`);
  }
});

test('buying a decoration puts it on the map and takes the money', () => {
  const s = farmWithMaterials(9960);
  s.money = 1000;
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;

  const res = placeDecor(s, 'tree', x, y);
  assert(res.ok, 'placed');
  assertEqual(s.money, 1000 - DECOR.tree.price, 'and paid for');
  assertEqual(s.grid.getObject(x, y), OBJ.TREE, 'a real tree, same as any other');

  // ...which means the clear tool already knows what to do with it.
  assertEqual(taskForTile(s, x, y, 'clear').type, 'chop', 'and it chops like one');
});

test('a decoration is refused where it would be in the way', () => {
  const s = farmWithMaterials(9961);
  s.money = 1000;
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;

  s.grid.setObject(x, y, OBJ.ROCK);
  assert(!canPlaceDecor(s, x, y), 'not on top of something else');

  s.grid.setObject(x, y, OBJ.NONE);
  assert(canPlaceDecor(s, x, y), 'but open ground is fine');

  // The helper hands over the whole valley, so take a corner back first.
  s.grid.owned.delete(plotIndex(0, 0, s.grid.w));
  assert(!canPlaceDecor(s, 2, 2), 'and never on land you do not own');
});

test('a decoration you cannot afford costs nothing', () => {
  const s = farmWithMaterials(9962);
  s.money = 5;
  const res = placeDecor(s, 'tree', s.farmer.x + 4, s.farmer.y + 4);
  assert(!res.ok, 'refused');
  assertEqual(s.money, 5, 'and not charged');
  assertEqual(s.grid.getObject(s.farmer.x + 4, s.farmer.y + 4), OBJ.NONE, 'and nothing placed');
});

// --- picking things up and putting them down ----------------------------

test('the move tool finds whatever is standing on a tile', () => {
  const { s, hand } = farmWithHand(9970);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 3, s.farmer.y);

  assertEqual(movableAt(s, cow.x, cow.y).kind, 'animal', 'a cow');
  assertEqual(movableAt(s, hand.x, hand.y).kind, 'hand', 'a farmhand');
  assertEqual(movableAt(s, s.farmer.x, s.farmer.y).kind, 'farmer', 'the farmer himself');
  assertEqual(movableAt(s, s.farmer.x + 9, s.farmer.y + 9), null, 'and nothing on bare grass');
});

test('moving something puts it down and forgets what it was doing', () => {
  // Anything left over would have it slide back across the map from where it
  // was picked up, or carry on to a job it can no longer sensibly reach.
  const { s, hand } = farmWithHand(9971);
  // Far enough that it is still walking to the job when we interrupt it.
  const cow = makeAnimal(s, 'cow', s.farmer.x + 12, s.farmer.y + 6);
  cow.stock = 1;
  for (let i = 0; i < 4; i++) tick(s);
  assert(hand.target, 'the hand has taken a job on');
  assert(hand.path.length > 0, 'and is on its way');

  const to = { x: s.farmer.x - 6, y: s.farmer.y + 6 };
  assert(moveTo(s, movableAt(s, hand.x, hand.y), to.x, to.y).ok, 'moved');

  assertEqual({ x: hand.x, y: hand.y }, to, 'it is where it was put');
  assertEqual({ x: hand.px, y: hand.py }, to, 'and does not slide back from where it was');
  assertEqual(hand.target, null, 'the job it was walking to is dropped');
  assertEqual(hand.path.length, 0, 'along with the route');
});

test('moving the farmer cancels what he was in the middle of', () => {
  const s = farmWithMaterials(9972);
  s.grid.setObject(s.farmer.x + 3, s.farmer.y, OBJ.ROCK);
  addTask(s, taskForTile(s, s.farmer.x + 3, s.farmer.y, 'clear'));
  for (let i = 0; i < 5; i++) tick(s);

  const to = { x: s.farmer.x - 8, y: s.farmer.y - 4 };
  moveTo(s, movableAt(s, s.farmer.x, s.farmer.y), to.x, to.y);

  assertEqual({ x: s.farmer.x, y: s.farmer.y }, to, 'he is where he was put');
  assertEqual(s.farmer.taskId, null, 'and has let go of the job');
  assertEqual(s.farmer.trail, [{ x: to.x, y: to.y }], 'with no trail dragging him back');
});

test('things cannot be dropped where they could not stand', () => {
  const { s } = farmWithHand(9973);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 3, s.farmer.y);
  const movable = movableAt(s, cow.x, cow.y);

  const water = { x: s.farmer.x + 5, y: s.farmer.y + 5 };
  s.grid.setGround(water.x, water.y, GROUND.WATER);
  assert(!canMoveTo(s, movable, water.x, water.y), 'a cow cannot be put in the pond');
  assert(!moveTo(s, movable, water.x, water.y).ok, 'so the move is refused');
  assertEqual({ x: cow.x, y: cow.y }, { x: s.farmer.x + 3, y: s.farmer.y }, 'it has not budged');

  s.grid.owned.delete(plotIndex(0, 0, s.grid.w));
  assert(!canMoveTo(s, movable, 2, 2), 'nor onto land you do not own');
});

test('a duck can be put in the pond, because a duck swims', () => {
  const { s } = farmWithHand(9974);
  const duck = makeAnimal(s, 'duck', s.farmer.x + 3, s.farmer.y);
  const water = { x: s.farmer.x + 5, y: s.farmer.y + 5 };
  s.grid.setGround(water.x, water.y, GROUND.WATER);

  assert(moveTo(s, movableAt(s, duck.x, duck.y), water.x, water.y).ok, 'in it goes');
  assertEqual({ x: duck.x, y: duck.y }, water, 'and there it is');
});

// --- the farmhand -------------------------------------------------------

/** A cleared farm with a barn, some stocked animals, and one hand hired. */
function farmWithHand(seed = 9900) {
  const s = farmWithMaterials(seed);
  s.money = 99999;
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 5 });
  const hand = hireHand(s, s.farmer.x, s.farmer.y + 1).hand;
  return { s, hand };
}

test('a farmhand needs a barn to bring things to, and one per barn', () => {
  const s = farmWithMaterials(9901);
  s.money = 99999;
  assert(!canHireHand(s).ok, 'no barn, no farmhand');

  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 5 });
  assert(canHireHand(s).ok, 'a barn is somewhere to bring things');
  assert(hireHand(s, s.farmer.x, s.farmer.y + 1).ok, 'hired');
  assert(!canHireHand(s).ok, 'and that barn is spoken for');

  completeBuild(s, { buildKind: 'barn', x: s.farmer.x + 6, y: s.farmer.y - 5 });
  assert(canHireHand(s).ok, 'a second barn, a second pair of hands');
});

test('hiring costs money, and costs nothing if it fails', () => {
  const s = farmWithMaterials(9902);
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 5 });
  s.money = HAND_PRICE - 1;

  const broke = hireHand(s, s.farmer.x, s.farmer.y + 1);
  assert(!broke.ok, 'refused');
  assertEqual(s.money, HAND_PRICE - 1, 'and not charged');
  assertEqual(handCount(s), 0, 'and nobody turned up');

  s.money = HAND_PRICE;
  assert(hireHand(s, s.farmer.x, s.farmer.y + 1).ok, 'hired at exactly the price');
  assertEqual(s.money, 0, 'paid in full');
});

test('a farmhand milks, shears and picks up eggs on its own', () => {
  const { s, hand } = farmWithHand(9903);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 3, s.farmer.y);
  const sheep = makeAnimal(s, 'sheep', s.farmer.x + 5, s.farmer.y);
  cow.stock = 2;
  sheep.stock = 1;
  s.grid.setObject(s.farmer.x + 4, s.farmer.y + 3, OBJ.EGG);

  for (let i = 0; i < 600; i++) tick(s);

  assertEqual(hand.carrying.milk, 2, 'the cow was milked');
  assertEqual(hand.carrying.wool, 1, 'the sheep was sheared');
  assertEqual(hand.carrying.egg, 1, 'and the egg picked up');
  assertEqual(s.grid.getObject(s.farmer.x + 4, s.farmer.y + 3), OBJ.NONE, 'off the ground');
  assertEqual(countItem(s, 'milk'), 0, 'none of it is in your bag yet — they are holding it');
});

test('a farmhand carries only so much, and never destroys the surplus', () => {
  // The trap: a cow with four milk and a hand with room for one. The other
  // three have to stay on the cow, not vanish into full pockets.
  const { s, hand } = farmWithHand(9904);
  hand.carrying = { egg: HAND_CAPACITY - 1 };
  const cow = makeAnimal(s, 'cow', s.farmer.x + 2, s.farmer.y);
  cow.stock = 4;

  for (let i = 0; i < 600; i++) tick(s);

  assertEqual(carriedTotal(hand), HAND_CAPACITY, 'filled to the brim, no further');
  assertEqual(hand.carrying.milk, 1, 'took the one it could carry');
  assertEqual(cow.stock, 3, 'and left the rest on the cow');
});

test('the farmer takes what the farmhand is holding', () => {
  const { s, hand } = farmWithHand(9906);
  hand.carrying = { egg: 12, milk: 5, wool: 2 };

  const spec = taskForTile(s, hand.x, hand.y, 'auto');
  assertEqual(spec.type, 'gather', 'tapping them offers to take it');
  addTask(s, spec);
  assertEqual(addTask(s, taskForTile(s, hand.x, hand.y, 'auto')), null, 'and only once');

  let n = 0;
  while (s.tasks.length && n < 2000) { tick(s); n++; }

  assertEqual(countItem(s, 'egg'), 12, 'the eggs are yours now');
  assertEqual(countItem(s, 'milk'), 5, 'and the milk');
  assertEqual(countItem(s, 'wool'), 2, 'and the wool');
  assertEqual(carriedTotal(hand), 0, 'and their hands are empty again');
});

test('an empty farmhand is not worth walking over to', () => {
  const { s, hand } = farmWithHand(9907);
  assertEqual(carriedTotal(hand), 0, 'carrying nothing');
  const spec = taskForTile(s, hand.x, hand.y, 'auto');
  assert(!spec || spec.type !== 'gather', 'nothing to take');
});

test('work aimed at a farmhand follows them as they walk', () => {
  const { s, hand } = farmWithHand(9908);
  hand.carrying = { egg: 3 };
  const task = addTask(s, taskForTile(s, hand.x, hand.y, 'auto'));

  hand.x += 5;
  hand.y += 4;
  followTargets(s);

  assertEqual(task.x, hand.x, 'the task went with them');
  assertEqual(task.y, hand.y, 'on both axes');
});

test('an animal stands still for the farmhand too', () => {
  // Otherwise the hand trails after a wandering cow the same way the farmer
  // used to.
  const { s, hand } = farmWithHand(9909);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 4);
  cow.stock = 1;

  // Let the hand pick its target, then watch the cow.
  for (let i = 0; i < 30; i++) tick(s);
  const held = { x: cow.x, y: cow.y };
  for (let i = 0; i < 40 && cow.stock > 0; i++) tick(s);

  assertEqual({ x: cow.x, y: cow.y }, held, 'it waited to be milked');
});

/** A farm with three barns and three hands, for the crowd behaviours. */
function farmWithCrew(seed = 9920) {
  const s = farmWithMaterials(seed);
  s.money = 999999;
  const fx = s.farmer.x;
  const fy = s.farmer.y;
  completeBuild(s, { buildKind: 'barn', x: fx - 1, y: fy - 6 });
  completeBuild(s, { buildKind: 'barn', x: fx + 5, y: fy - 6 });
  completeBuild(s, { buildKind: 'barn', x: fx - 8, y: fy - 6 });
  const hands = [0, 1, 2].map((i) => hireHand(s, fx + i, fy + 1).hand);
  return { s, hands };
}

test('two farmhands never claim the same job', () => {
  // They all pick the nearest job, and left to themselves that is the *same*
  // job: three converge on one cow, one milks it, two arrive to find it done.
  const { s, hands } = farmWithCrew(9920);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 5);
  cow.stock = 4;
  cow.food = 1e9;
  cow.water = 1e9;

  for (let i = 0; i < 60; i++) {
    tick(s);
    const claims = hands.map((h) => h.target && h.target.kind + (h.target.id ?? '')).filter(Boolean);
    assertEqual(new Set(claims).size, claims.length, `two hands chased the same job: ${claims}`);
  }
});

test('farmhands do not settle on top of each other', () => {
  // Passing through each other for a tick is fine and barely visible. What is
  // not fine is a crew that comes to rest in a single stack, which is what the
  // player actually sees.
  const { s, hands } = farmWithCrew(9921);
  for (const [dx, dy] of [[6, 5], [9, 2], [3, 7]]) {
    const cow = makeAnimal(s, 'cow', s.farmer.x + dx, s.farmer.y + dy);
    cow.stock = 2;
    cow.food = 1e9;
    cow.water = 1e9;
  }

  let overlapTicks = 0;
  for (let i = 0; i < 400; i++) {
    tick(s);
    const tiles = hands.map((h) => `${h.x},${h.y}`);
    if (new Set(tiles).size !== tiles.length) overlapTicks++;
  }

  const settled = hands.map((h) => `${h.x},${h.y}`);
  assertEqual(new Set(settled).size, settled.length, `they came to rest stacked: ${settled}`);
  assert(overlapTicks < 40, `overlapping on ${overlapTicks} of 400 ticks is more than passing`);
});

test('a farmhand is not stopped by one standing in its way', () => {
  // The livelock: a hand parked by the barn sat on the only route to a job,
  // the hand behind it cleared its path, re-planned the same route, and was
  // blocked again — for ever. It spent 96% of its life re-planning a walk it
  // never took, and the farm silently stopped being serviced.
  const { s, hands } = farmWithCrew(9926);
  const [walker, blocker, spare] = hands;

  walker.x = s.farmer.x;
  walker.y = s.farmer.y + 6;
  blocker.x = s.farmer.x;
  blocker.y = s.farmer.y + 5;
  blocker.carrying = { egg: HAND_CAPACITY };          // full, so it stays put
  spare.x = s.farmer.x - 10;
  spare.y = s.farmer.y - 10;

  const cow = makeAnimal(s, 'cow', s.farmer.x, s.farmer.y + 1);
  cow.stock = 2;
  cow.food = 1e9;
  cow.water = 1e9;

  for (let i = 0; i < 400; i++) tick(s);
  assertEqual(cow.stock, 0, 'it got past and did the job');
});

test('a farmhand that cannot make progress gives up and looks elsewhere', () => {
  // Insurance against the next livelock, whatever causes it: a job held
  // without moving for long enough is dropped rather than held for a week.
  const { s, hand } = farmWithHand(9927);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y);
  cow.stock = 1;
  cow.food = 1e9;
  cow.water = 1e9;

  for (let i = 0; i < 12; i++) tick(s);
  assert(hand.target, 'it has taken the job on');

  // Wall it in completely, so the job becomes unreachable mid-walk.
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    s.grid.setObject(hand.x + dx, hand.y + dy, OBJ.FENCE);
  }
  for (let i = 0; i < 150; i++) tick(s);
  assertEqual(hand.target, null, 'it let the job go rather than holding it for ever');
});

test('farmhands with goods and nowhere to stow them wait by a barn', () => {
  // They used to simply halt where the last job left them, which looked less
  // like hired help on a break than like someone loitering in a hedge.
  //
  // Only the ones carrying something now: an empty-handed hand goes for a
  // stroll instead (see the test below). One with a full satchel and no crate
  // to put it in waits where the player knows to find it.
  const { s, hands } = farmWithCrew(9922);
  for (const hand of hands) {
    hand.x = s.farmer.x + 9; hand.y = s.farmer.y + 9;
    hand.carrying = { egg: 3 };
  }

  for (let i = 0; i < 300; i++) tick(s);

  for (const hand of hands) {
    const barn = s.buildings.find((b) => besideBox(b.x, b.y, 3, 2, hand.x, hand.y));
    assert(barn, `a hand is loitering at ${hand.x},${hand.y}`);
    // Not tucked under the roof, which is drawn three rows above the
    // footprint — waiting there hides them behind the barn entirely.
    assert(hand.y >= barn.y, `a hand is waiting under the eaves at ${hand.x},${hand.y}`);
  }
  const tiles = hands.map((h) => `${h.x},${h.y}`);
  assertEqual(new Set(tiles).size, 3, 'and each has its own spot');
});

test('a crew shares the work out instead of following each other around', () => {
  const { s, hands } = farmWithCrew(9923);
  for (const [dx, dy] of [[6, 5], [9, 2], [3, 7]]) {
    const cow = makeAnimal(s, 'cow', s.farmer.x + dx, s.farmer.y + dy);
    cow.stock = 2;
    cow.food = 1e9;
    cow.water = 1e9;
  }

  for (let i = 0; i < 200; i++) tick(s);

  assertEqual(s.animals.every((a) => a.stock === 0), true, 'every cow was milked');
  for (const hand of hands) {
    assert(carriedTotal(hand) > 0, 'every hand did some of it');
  }
});

test('a full farmhand still goes home when there is work about', () => {
  // One hand, so nobody else can do the job and muddy the point.
  const { s, hand } = farmWithHand(9924);
  hand.carrying = { egg: HAND_CAPACITY };
  hand.x = s.farmer.x + 9;
  hand.y = s.farmer.y + 9;
  const cow = makeAnimal(s, 'cow', hand.x + 1, hand.y);
  cow.stock = 4;

  for (let i = 0; i < 300; i++) tick(s);

  assert(s.buildings.some((b) => besideBox(b.x, b.y, 3, 2, hand.x, hand.y)),
    'it went to a barn');
  assertEqual(cow.stock, 4, 'and walked past the cow rather than working with full hands');
});

test('a farmhand crosses the farm for work rather than only what is underfoot', () => {
  // A real farm is wider than any sensible sight radius. Animals are a short
  // list, so there is no reason to cap how far a hand will walk for one — and
  // capping it left a third of a real farm never serviced.
  const { s, hand } = farmWithHand(9925);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 18, s.farmer.y + 12);
  cow.stock = 2;
  cow.food = 1e9;
  cow.water = 1e9;

  for (let i = 0; i < 900; i++) tick(s);
  assertEqual(cow.stock, 0, 'it walked the whole way and milked her');
});

// --- crates -------------------------------------------------------------

/** A farm with a hand and a crate two tiles east of the farmer. */
function farmWithCrate(seed = 9950) {
  const { s, hand } = farmWithHand(seed);
  const cx = s.farmer.x + 2;
  const cy = s.farmer.y;
  completeBuild(s, { buildKind: 'crate', x: cx, y: cy });
  return { s, hand, cx, cy };
}

test('a crate takes its type from the first thing put in it', () => {
  const { s, cx, cy } = farmWithCrate(9950);
  const crate = crateAt(s, cx, cy);
  assertEqual(crate.item, null, 'a new crate is nothing in particular');
  assert(crateAccepts(crate, 'egg'), 'so it will take eggs');
  assert(crateAccepts(crate, 'milk'), 'or milk');

  depositInto(s, cx, cy, { egg: 5 });
  assertEqual(crate.item, 'egg', 'the first delivery decided');
  assertEqual(crate.qty, 5, 'and it holds them');
  assert(crateAccepts(crate, 'egg'), 'more eggs are welcome');
  assert(!crateAccepts(crate, 'milk'), 'but milk is not — one kind to a crate');
});

test('emptying a crate frees it to hold something else', () => {
  const { s, cx, cy } = farmWithCrate(9951);
  depositInto(s, cx, cy, { egg: 5 });

  assertEqual(emptyCrate(s, cx, cy), { egg: 5 }, 'everything comes out');
  const crate = crateAt(s, cx, cy);
  assertEqual(crate.qty, 0, 'leaving it empty');
  assertEqual(crate.item, null, 'and unclaimed again');
  assert(crateAccepts(crate, 'milk'), 'so it will take milk now');
  assertEqual(emptyCrate(s, cx, cy), {}, 'and emptying an empty crate yields nothing');
});

test('a crate takes what fits and never destroys the rest', () => {
  const { s, cx, cy } = farmWithCrate(9952);
  depositInto(s, cx, cy, { egg: CRATE_CAPACITY - 3 });

  const took = depositInto(s, cx, cy, { egg: 10 });
  assertEqual(took, { egg: 3 }, 'only the three there was room for');
  assertEqual(crateAt(s, cx, cy).qty, CRATE_CAPACITY, 'full, not over');
  assertEqual(crateRoom(crateAt(s, cx, cy)), 0, 'and no room left');
  assertEqual(depositInto(s, cx, cy, { egg: 1 }), {}, 'a full crate takes nothing');
});

test('a crate only takes the part of a mixed load it is holding', () => {
  const { s, cx, cy } = farmWithCrate(9953);
  depositInto(s, cx, cy, { egg: 1 });

  const took = depositInto(s, cx, cy, { egg: 4, milk: 6, wool: 2 });
  assertEqual(took, { egg: 4 }, 'the eggs went in, the rest did not');
  assertEqual(crateAt(s, cx, cy).qty, 5, 'five eggs all told');
});

test('a full farmhand stows its load in a crate and gets back to work', () => {
  const { s, hand, cx, cy } = farmWithCrate(9954);
  hand.carrying = { egg: HAND_CAPACITY };
  assert(isFull(hand), 'pockets full — nothing else can be gathered');

  for (let i = 0; i < 400; i++) tick(s);

  assertEqual(carriedTotal(hand), 0, 'the hand is empty again');
  assertEqual(crateAt(s, cx, cy).qty, HAND_CAPACITY, 'it is all in the crate');
  assertEqual(crateAt(s, cx, cy).item, 'egg', 'which is an egg crate now');
  assertEqual(countItem(s, 'egg'), 0, 'and still none of it in your bag');
});

test('a hand keeps what the crate will not take and finds another for it', () => {
  // The mixed-cargo case: an egg crate takes the eggs, and the milk has to go
  // somewhere else rather than being dropped or stuck.
  const { s, hand, cx, cy } = farmWithCrate(9955);
  depositInto(s, cx, cy, { egg: 1 });
  // Noted now rather than read back later: the farmer walks, so s.farmer.x
  // after a few hundred ticks is not where the crate was put.
  const mx = s.farmer.x + 4;
  const my = s.farmer.y;
  completeBuild(s, { buildKind: 'crate', x: mx, y: my });
  hand.carrying = { egg: 10, milk: 8 };

  for (let i = 0; i < 600; i++) tick(s);

  assertEqual(crateAt(s, cx, cy).qty, 11, 'the eggs joined the egg crate');
  assertEqual(crateAt(s, mx, my).item, 'milk', 'the milk found its own');
  assertEqual(crateAt(s, mx, my).qty, 8, 'all of it');
  assertEqual(carriedTotal(hand), 0, 'and the hand is empty');
});

test('a full farmhand waits by the barn too, rather than strolling', () => {
  // Only an empty hand goes for a stroll. One that is partly full is covered
  // above; one that is full is the case that matters most, since it is the one
  // the player has to come and take things off.
  const { s, hands } = farmWithCrew(9925);
  const hand = hands[0];
  s.hands = [hand];
  s.crates = {};
  hand.x = s.farmer.x + 9; hand.y = s.farmer.y + 9;
  hand.carrying = { egg: HAND_CAPACITY };
  assert(isFull(hand), 'a full satchel');

  for (let i = 0; i < 300; i++) tick(s);
  const barn = s.buildings.find((b) => besideBox(b.x, b.y, 3, 2, hand.x, hand.y));
  assert(barn, `the full hand is waiting by a barn, not at ${hand.x},${hand.y}`);

  const at = `${hand.x},${hand.y}`;
  for (let i = 0; i < 600; i++) tick(s);
  assertEqual(`${hand.x},${hand.y}`, at, 'and stays put');
});

test('an empty-handed farmhand strolls about rather than standing by the barn', () => {
  // A hand looks for eggs within thirty tiles of wherever it is standing, so a
  // hand that always went back to the barn could only ever see the eggs near
  // the barn — measured, one 35, 50 or 70 tiles out was never fetched in six
  // hours. Strolling carries that circle round the farm.
  const { s, hands } = farmWithCrew(9923);
  const hand = hands[0];
  s.hands = [hand];
  const seen = new Set();
  for (let i = 0; i < 2 * 60 * 60; i++) {
    tick(s);
    seen.add(`${hand.x},${hand.y}`);
  }
  assertEqual(carriedTotal(hand), 0, 'it had nothing to carry');
  assert(seen.size > 100, `it got about — ${seen.size} different tiles in two hours`);
});

test('a strolling farmhand finds eggs far from any barn', () => {
  const { s, hands } = farmWithCrew(9924);
  s.hands = [hands[0]];
  const barn = s.buildings[0];
  const ex = barn.x + 50;
  const ey = barn.y + 2;
  s.grid.setObject(ex, ey, OBJ.EGG);

  let t = 0;
  for (; t < 6 * 60 * 60 && s.grid.getObject(ex, ey) === OBJ.EGG; t++) tick(s);
  assert(s.grid.getObject(ex, ey) !== OBJ.EGG, 'an egg fifty tiles from the barn was fetched');
});

test('with no crate that will take it, a hand waits by the barn as it always did', () => {
  const { s, hand, cx, cy } = farmWithCrate(9956);
  depositInto(s, cx, cy, { egg: CRATE_CAPACITY });     // full, and eggs only
  hand.carrying = { milk: HAND_CAPACITY };

  for (let i = 0; i < 400; i++) tick(s);

  assertEqual(carriedTotal(hand), HAND_CAPACITY, 'still holding the milk');
  assertEqual(crateAt(s, cx, cy).qty, CRATE_CAPACITY, 'the full crate is untouched');
  const barn = s.buildings.find((b) => b.type === 'barn');
  const near = Math.abs(hand.x - barn.x) <= barn.w + 1 && Math.abs(hand.y - barn.y) <= barn.h + 1;
  assert(near, 'and waiting by the barn for you');
});

test('gathering beats stowing: a hand with room milks the cow first', () => {
  const { s, hand, cx, cy } = farmWithCrate(9957);
  hand.carrying = { egg: 2 };
  const cow = makeAnimal(s, 'cow', s.farmer.x + 1, s.farmer.y + 1);
  cow.stock = 2;

  for (let i = 0; i < 120; i++) tick(s);

  assert(cow.stock < 2, 'the cow was seen to before the errand');
});

test('tapping a crate empties it into your bag', () => {
  const { s, cx, cy } = farmWithCrate(9958);
  depositInto(s, cx, cy, { egg: 40 });

  const spec = taskForTile(s, cx, cy, 'auto');
  assertEqual(spec.type, 'unload', 'tapping it offers to empty it');
  addTask(s, spec);

  let n = 0;
  while (s.tasks.length && n < 3000) { tick(s); n++; }

  assertEqual(countItem(s, 'egg'), 40, 'the eggs are yours');
  assertEqual(crateAt(s, cx, cy).qty, 0, 'and the crate is empty');
});

test('an empty crate is not worth walking over to', () => {
  const { s, cx, cy } = farmWithCrate(9959);
  const spec = taskForTile(s, cx, cy, 'auto');
  assert(!spec || spec.type !== 'unload', 'nothing in it to take');
});

test('taking a crate down hands back its contents as well as its timber', () => {
  const { s, cx, cy } = farmWithCrate(9960);
  depositInto(s, cx, cy, { milk: 12 });
  const before = countItem(s, 'wood');

  addTask(s, taskForTile(s, cx, cy, 'clear'));
  let n = 0;
  while (s.tasks.length && n < 3000) { tick(s); n++; }

  assertEqual(countItem(s, 'milk'), 12, 'the milk was not burnt with the box');
  assert(countItem(s, 'wood') > before, 'and some timber came back');
  assertEqual(crateAt(s, cx, cy), null, 'the crate is gone');
  assertEqual(s.grid.getObject(cx, cy), OBJ.NONE, 'and so is its mark');
});

test('crates survive a save round trip, contents and all', () => {
  const { s, cx, cy } = farmWithCrate(9961);
  depositInto(s, cx, cy, { wool: 33 });

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(crateAt(back, cx, cy), { item: 'wool', qty: 33 }, 'still a wool crate');
  assertEqual(back.grid.getObject(cx, cy), OBJ.CRATE, 'still standing there');
});

test('a farm saved before crates existed loads without any', () => {
  const s = farmWithMaterials(9962);
  const data = JSON.parse(JSON.stringify(serialize(s)));
  delete data.crates;                       // exactly what an older save looks like

  const back = deserialize(data);
  assertEqual(back.crates, {}, 'no crates, and nothing broken');
  assertEqual(crateAt(back, 5, 5), null, 'looking one up is simply nothing');
});

test('crate records and grid marks are put back in step on load', () => {
  const { s, cx, cy } = farmWithCrate(9963);
  depositInto(s, cx, cy, { egg: 4 });

  // A record whose tile is no longer a crate, and a mark with no record.
  s.crates['3,3'] = { item: 'milk', qty: 9 };
  s.grid.setObject(cx + 2, cy, OBJ.CRATE);

  const fixed = reconcileCrates(s);
  assertEqual(fixed.dropped, 1, 'the record standing on nothing was dropped');
  assertEqual(fixed.adopted, 1, 'and the unrecorded crate adopted');
  assertEqual(crateAt(s, 3, 3), null, 'gone');
  assertEqual(crateAt(s, cx + 2, cy), { item: null, qty: 0 }, 'and the new one is empty');
  assertEqual(crateAt(s, cx, cy).qty, 4, 'the real crate was left alone');
});

test('the nearest crate that will take it is the one chosen', () => {
  const { s, cx, cy } = farmWithCrate(9964);
  completeBuild(s, { buildKind: 'crate', x: s.farmer.x + 6, y: s.farmer.y });
  depositInto(s, cx, cy, { milk: 1 });          // near, but it is a milk crate

  const spot = findCrateFor(s, { egg: 3 }, { x: s.farmer.x, y: s.farmer.y });
  assertEqual(spot, { x: s.farmer.x + 6, y: s.farmer.y }, 'walked past the one that would not take eggs');

  assertEqual(findCrateFor(s, {}, { x: s.farmer.x, y: s.farmer.y }), null, 'carrying nothing, no errand');
  assertEqual(findCrateFor(s, { egg: 0 }, { x: s.farmer.x, y: s.farmer.y }), null, 'nor for nothing');
});

test('a crate holds more than a farmhand, which is the point of it', () => {
  assert(CRATE_CAPACITY > HAND_CAPACITY, 'otherwise it would not be worth the walk');
});

test('farmhands survive a save round trip, cargo and all', () => {
  const { s, hand } = farmWithHand(9910);
  hand.carrying = { egg: 4, milk: 1 };
  hand.facing = 'left';

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.hands.length, 1, 'still hired');
  assertEqual(back.hands[0].carrying, { egg: 4, milk: 1 }, 'still holding what they held');
  assertEqual(back.hands[0].id, hand.id, 'and still the same person');
});

test('a farmhand gathers while you are away, and it shows up on your return', () => {
  const { s, hand } = farmWithHand(9911);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 4, s.farmer.y + 2);
  cow.food = 1e9;
  cow.water = 1e9;

  suspend();
  startTally();
  for (let i = 0; i < 4 * 60 * 60; i++) tick(s);
  const tally = stopTally();
  resume();

  assert(carriedTotal(hand) > 0, 'they worked while nobody was watching');
  assert((tally.counts['hand:gathered'] || 0) > 0, 'and it was counted for the summary');
});

// --- ducks --------------------------------------------------------------

test('a duck swims and everything else does not', () => {
  assert(SWIMMERS.has('duck'), 'the duck is the swimmer');
  for (const type of ['chicken', 'cow', 'sheep']) {
    assert(!SWIMMERS.has(type), `a ${type} cannot swim`);
  }

  const s = farmWithMaterials(9800);
  const x = s.farmer.x + 4;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.WATER);
  assert(canPlaceAnimal(s, x, y, 'duck'), 'a duck can be put straight on the pond');
  assert(!canPlaceAnimal(s, x, y, 'chicken'), 'a hen cannot');
});

test('a duck heads for the water when it has nothing else to do', () => {
  const s = farmWithMaterials(9801);
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 4 });
  // A pond a few tiles away, and a duck on dry land beside it.
  const px = s.farmer.x + 4;
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    s.grid.setGround(px + dx, s.farmer.y + dy, GROUND.WATER);
  }
  const duck = makeAnimal(s, 'duck', px - 1, s.farmer.y);
  duck.food = 1e9;
  duck.water = 1e9;

  let onWater = false;
  for (let i = 0; i < 2000 && !onWater; i++) {
    tick(s);
    onWater = isWater(s.grid.getGround(duck.x, duck.y));
  }
  assert(onWater, 'it should have taken to the water');
});

test('a duck spends its life on the water, going ashore only to lay', () => {
  // Measured as time spent wet, not as where it happens to be standing when
  // the test stops. A duck ashore on a laying errand is a duck doing its job,
  // and a snapshot catches one at random — that assertion passed or failed on
  // the seed rather than on the behaviour, and adding flowers to the tick
  // shifted the dice enough to expose it.
  const s = farmWithMaterials(9804);
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 4 });
  const px = s.farmer.x + 4;
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    s.grid.setGround(px + dx, s.farmer.y + dy, GROUND.WATER);
  }
  const duck = makeAnimal(s, 'duck', px + 1, s.farmer.y + 1);
  duck.food = 1e9;
  duck.water = 1e9;

  // Long enough to lay several times over, so any inland drift would compound.
  let wet = 0;
  const ticks = ANIMALS.duck.produceTicks * 4;
  for (let i = 0; i < ticks; i++) {
    tick(s);
    if (isWater(s.grid.getGround(duck.x, duck.y))) wet++;
  }

  const share = wet / ticks;
  assert(share > 0.9, `it was only on the water ${Math.round(share * 100)}% of the time`);
});

test('a duck comes ashore to lay, and never lays on the pond', () => {
  const s = farmWithMaterials(9802);
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 4 });
  const px = s.farmer.x + 4;
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    s.grid.setGround(px + dx, s.farmer.y + dy, GROUND.WATER);
  }
  const duck = makeAnimal(s, 'duck', px + 1, s.farmer.y + 1);   // mid-pond
  duck.food = 1e9;
  duck.water = 1e9;

  for (let i = 0; i < ANIMALS.duck.produceTicks * 3; i++) tick(s);

  const eggs = [];
  s.grid.objects.forEach((o, i) => {
    if (o === OBJ.EGG) eggs.push({ x: i % s.grid.w, y: Math.floor(i / s.grid.w) });
  });
  assert(eggs.length > 0, 'it laid at least one egg');
  for (const e of eggs) {
    assert(!isWater(s.grid.getGround(e.x, e.y)), `an egg is floating at ${e.x},${e.y}`);
    assert(s.grid.isOwned(e.x, e.y), 'and it is somewhere it can be picked up');
  }
});

test('an egg is never laid where it could never be collected', () => {
  // Both cases are permanent losses: nothing can be picked up off water, and
  // no task at all can be queued on land the player does not own.
  const s = farmWithMaterials(9803);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;

  assert(canLayAt(s, x, y), 'open owned grass is fine');

  s.grid.setGround(x, y, GROUND.WATER);
  assert(!canLayAt(s, x, y), 'not on water');

  s.grid.setGround(x, y, GROUND.GRASS);
  const outside = { x: 5, y: 5 };                 // far outside the starting cell
  s.grid.owned.delete(plotIndex(0, 0, s.grid.w));
  assert(!s.grid.isOwned(outside.x, outside.y), 'the test tile is off the farm');
  assert(!canLayAt(s, outside.x, outside.y), 'nor on land you do not own');
});

test('a species eats and drinks at its own rate', () => {
  const { s, animal: hen } = farmWithAnimal('chicken', 8300);
  const duck = makeAnimal(s, 'duck', hen.x + 2, hen.y);

  assertEqual(foodRate(hen), 1, 'a hen eats at the going rate');
  assertEqual(foodRate(duck), 1.5, 'a duck eats half again as much');
  assertEqual(waterRate(duck), waterRate(hen), 'but is no thirstier');
});

test('a hungrier species really does empty its trough sooner', () => {
  // Measured against the clock rather than trusted from the table: a duck's
  // helping has to actually run out earlier than a hen's.
  const s = farmWithMaterials(8301);
  const hen = makeAnimal(s, 'chicken', s.farmer.x + 2, s.farmer.y + 2);
  const duck = makeAnimal(s, 'duck', s.farmer.x + 4, s.farmer.y + 2);
  hen.water = 1e9;
  duck.water = 1e9;
  hen.food = FOOD_DURATION;
  duck.food = FOOD_DURATION;

  let duckEmpty = null;
  let henEmpty = null;
  for (let i = 1; i <= FOOD_DURATION + 10; i++) {
    tick(s);
    if (duckEmpty === null && duck.food <= 0) duckEmpty = i;
    if (henEmpty === null && hen.food <= 0) henEmpty = i;
  }

  assert(duckEmpty !== null, 'the duck got through its helping');
  assert(henEmpty !== null, 'and so did the hen');
  assert(duckEmpty < henEmpty, `the duck should run out first (${duckEmpty} vs ${henEmpty})`);
  // 1.5x the rate is 2/3 the time, give or take the rounding of a debt tick.
  const ratio = duckEmpty / henEmpty;
  assert(Math.abs(ratio - 2 / 3) < 0.02, `and by about a third — got ${ratio.toFixed(3)}`);
});

test('appetite is a multiplier on the affection discount, not a replacement', () => {
  const { s, animal: duck } = farmWithAnimal('duck', 8302);
  const hungry = foodRate(duck);

  duck.affection = AFFECTION_MAX;
  assertEqual(foodRate(duck), hungry * 0.6, 'a loved duck still eats 40% less than a stranger duck');
  assert(foodRate(duck) > 0.6, 'but is still hungrier than a loved hen would be');
});

test('an animal whose species says nothing about appetite eats normally', () => {
  // The default matters: it is what lets a new species be added to the table
  // without having to think about upkeep at all.
  const { s, animal } = farmWithAnimal('cow', 8303);
  const def = ANIMALS.cow;
  const saved = { eats: def.eats, drinks: def.drinks };
  delete def.eats;
  delete def.drinks;
  try {
    assertEqual(foodRate(animal), 1, 'unstated appetite is the going rate');
    assertEqual(waterRate(animal), 1, 'for water too');
  } finally {
    Object.assign(def, saved);
  }
});

test('a hungry duck still lives on the pond between meals', () => {
  // The thing worth protecting: ducks drifting between ponds is emergent
  // behaviour the player likes, and making them hungrier must not turn them
  // into birds that live at the feed trough. Unlike the pinned-food test above,
  // this one lets the duck get genuinely hungry and go and do something about
  // it, with a stocked trough well away from the water.
  const s = farmWithMaterials(8304);
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 4 });
  const px = s.farmer.x + 4;
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    s.grid.setGround(px + dx, s.farmer.y + dy, GROUND.WATER);
  }
  completeBuild(s, { buildKind: 'feedTrough', x: s.farmer.x - 3, y: s.farmer.y + 2 });
  s.troughs[`${s.farmer.x - 3},${s.farmer.y + 2}`].level = TROUGH_CAPACITY;

  const duck = makeAnimal(s, 'duck', px + 1, s.farmer.y + 1);
  duck.water = 1e9;

  let wet = 0;
  const ticks = FOOD_DURATION * 2;         // long enough to need feeding twice
  for (let i = 0; i < ticks; i++) {
    tick(s);
    if (isWater(s.grid.getGround(duck.x, duck.y))) wet++;
  }

  // Measured at 99% with a stocked trough — it nips ashore to eat and goes
  // straight back. The bar is 0.9 to match the pinned-food test: anything that
  // drops a duck to nine tenths of its pond time has changed the behaviour,
  // not merely jostled the dice.
  const share = wet / ticks;
  assert(share > 0.9, `a hungry duck still belongs on the water — only ${Math.round(share * 100)}%`);
});

test('a duck is a better layer per barn slot and a worse one per trough', () => {
  // The trade the appetite is there to create. Before it, a duck was simply a
  // better chicken.
  const duck = ANIMALS.duck;
  const hen = ANIMALS.chicken;
  assert(duck.produceTicks < hen.produceTicks, 'the duck lays sooner');
  assert(duck.eats > hen.eats, 'and eats more doing it');

  const eggsPerFood = (d) => (FOOD_DURATION / d.eats) / d.produceTicks;
  assert(eggsPerFood(duck) < eggsPerFood(hen), 'so a helping of feed goes further in a hen');
});

test('a goat gives its own kind of milk, on its own clock', () => {
  const { s, animal: goat } = farmWithAnimal('goat', 8400);
  goat.food = 1e9;
  goat.water = 1e9;

  for (let i = 0; i < ANIMALS.goat.produceTicks + 5; i++) tick(s);

  assert(isReady(goat), 'it is ready to milk');
  const got = collectFrom(s, goat);
  assertEqual(got, { goat_milk: 1 }, "and what comes out is goat's milk");
  assertEqual(countItem(s, 'goat_milk'), 1, 'which lands in the bag');
  assertEqual(countItem(s, 'milk'), 0, 'and is not the cow variety');
});

test('a goat pays for itself sooner than a cow and earns less per hour', () => {
  // The trade that makes it worth having both: the early animal you replace,
  // not the one you aspire to.
  const goat = ANIMALS.goat;
  const cow = ANIMALS.cow;
  const payback = (d) => d.price / ITEMS[d.produces].sell * d.produceTicks;
  const perHour = (d) => (3600 / d.produceTicks) * ITEMS[d.produces].sell;

  assert(goat.price < cow.price, 'a goat is cheaper up front');
  assert(payback(goat) < payback(cow), 'and pays for itself sooner');
  assert(perHour(goat) < perHour(cow), 'but a cow earns more per hour once it has');
});

test('a horse produces nothing, ever', () => {
  const { s, animal: horse } = farmWithAnimal('horse', 8401);
  horse.food = 1e9;
  horse.water = 1e9;

  // Far longer than the slowest animal on the farm takes to make anything.
  for (let i = 0; i < ANIMALS.sheep.produceTicks * 2; i++) tick(s);

  assert(!isReady(horse), 'nothing to collect');
  assertEqual(horse.stock || 0, 0, 'nothing banked');
  assertEqual(horse.progress || 0, 0, 'and no progress toward anything');
  assertEqual(collectFrom(s, horse), null, 'and nothing comes of trying');
});

test('a horse is still an animal: it eats, drinks and can be made a fuss of', () => {
  // The point of it is that it lives on the farm, not that it is inert.
  const { s, animal: horse } = farmWithAnimal('horse', 8402);
  // Started full, not nearly empty: farmWithAnimal stands stocked troughs right
  // next to the animal, so a horse below SEEK_THRESHOLD walks over and tops
  // itself up — and its food goes up over the run rather than down.
  horse.food = FOOD_DURATION;
  horse.water = WATER_DURATION;
  const food = horse.food;
  const water = horse.water;

  for (let i = 0; i < 50; i++) tick(s);

  assert(horse.food < food, 'it gets through its feed');
  assert(horse.water < water, 'and its water');
  assertEqual(petAnimal(s, horse).gained, PET_GAIN, 'and it likes being petted');
});

test('a farmhand has no errand at a horse', () => {
  // isReady is what gates the hands, so a horse should simply never come up.
  const { s, hand } = farmWithHand(8403);
  makeAnimal(s, 'horse', hand.x + 2, hand.y);

  for (let i = 0; i < 400; i++) tick(s);

  assertEqual(carriedTotal(hand), 0, 'nothing was collected from it');
});

test('the shop sells both, and says which one gives nothing', () => {
  const s = farmWithMaterials(8404);
  s.money = 99999;
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 5 });

  const rows = animalList(s);
  const goat = rows.find((r) => r.type === 'goat');
  const horse = rows.find((r) => r.type === 'horse');

  assert(goat, 'a goat is for sale');
  assertEqual(goat.produces, "Goat's milk", 'and says what it gives');
  assert(horse, 'so is a horse');
  assertEqual(horse.produces, null, 'which gives nothing, and says so rather than crashing');
});

test('both new animals can actually be bought and placed', () => {
  const s = farmWithMaterials(8405);
  s.money = 99999;
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 5 });

  const bought = buyAnimal(s, 'goat', s.farmer.x + 2, s.farmer.y);
  assert(bought.ok, `goat: ${bought.reason || ''}`);
  const horse = buyAnimal(s, 'horse', s.farmer.x + 3, s.farmer.y);
  assert(horse.ok, `horse: ${horse.reason || ''}`);
  assertEqual(s.animals.length, 2, 'both are on the farm');
});

test("goat's milk is priced by the market like anything else you sell", () => {
  const s = farmWithMaterials(8406);
  assert(TRADED.includes('goat_milk'), 'the market knows about it');
  assert(BASE_SHARE.goat_milk > 0, 'and what a normal farm brings of it');

  const rows = marketRows(s);
  assert(rows.some((r) => r.id === 'goat_milk'), 'so it has a row in the panel');
});

/** A cleared farm with feed troughs where you ask for them. */
function troughFarm(seed) {
  const s = farmWithMaterials(seed);
  s.grid.ground.fill(GROUND.GRASS);
  s.grid.objects.fill(OBJ.NONE);
  s.mushrooms = {};
  s.flowers = {};
  s.buildings = [];
  s.troughs = {};
  s.animals = [];
  s.inventory = { wood: 4000, stone: 4000 };
  return s;
}
function feedAt(s, x, y, level) {
  completeBuild(s, { buildKind: 'feedTrough', x, y });
  s.troughs[`${x},${y}`].level = level;
}

test('an animal walking to food switches when nearer food appears', () => {
  // The whole point: an animal used to be locked to whatever it chose on the
  // tick it got hungry, and would walk past a full trough put down in front of
  // it on the way to a distant one.
  const s = troughFarm(8950);
  const cx = s.farmer.x;
  const cy = s.farmer.y;
  feedAt(s, cx + 16, cy, TROUGH_CAPACITY);        // the only food, far off

  const cow = makeAnimal(s, 'cow', cx - 8, cy);
  cow.water = 1e9;
  cow.food = 1;
  for (let i = 0; i < 6; i++) tick(s);
  assertEqual(cow.goal.x, cx + 16, 'it set out for the far trough');

  feedAt(s, cx - 6, cy + 1, TROUGH_CAPACITY);     // now put one right beside it
  for (let i = 0; i < 15; i++) tick(s);

  assert(cow.food > 100, 'it ate');
  assert(s.troughs[`${cx - 6},${cy + 1}`].level < TROUGH_CAPACITY, 'from the near one');
  assertEqual(s.troughs[`${cx + 16},${cy}`].level, TROUGH_CAPACITY, 'never reaching the far one');
});

test('an animal gives up on a trough somebody else has drained', () => {
  const s = troughFarm(8951);
  const cx = s.farmer.x;
  const cy = s.farmer.y;
  feedAt(s, cx + 14, cy, 1);                      // a single helping, far off

  const cow = makeAnimal(s, 'cow', cx, cy);
  cow.water = 1e9;
  cow.food = 1;
  for (let i = 0; i < 6; i++) tick(s);
  assertEqual(cow.goal.x, cx + 14, 'walking to the only food there is');

  s.troughs[`${cx + 14},${cy}`].level = 0;        // drained while it walks
  for (let i = 0; i < TARGET_RECHECK + 2; i++) tick(s);
  assertEqual(cow.goal, null, 'it stops walking to an empty trough');
});

test('an animal keeps going when its target is still the nearest', () => {
  // The other half. Re-picking costs a tick standing still, so it must only
  // happen when there is a reason — measured, dropping the route every time
  // made a hungry herd slower to feed than leaving it alone.
  const s = troughFarm(8952);
  const cx = s.farmer.x;
  const cy = s.farmer.y;
  // Far enough that it is still walking when the rechecks happen — at one
  // tile a tick, a nearer trough would simply have been reached and eaten.
  feedAt(s, cx + 30, cy, TROUGH_CAPACITY);
  feedAt(s, cx + 36, cy, TROUGH_CAPACITY);        // a second, always further away

  const cow = makeAnimal(s, 'cow', cx, cy);
  cow.water = 1e9;
  cow.food = 1;
  for (let i = 0; i < 6; i++) tick(s);
  const chosen = { ...cow.goal };

  for (let i = 0; i < TARGET_RECHECK * 2; i++) tick(s);
  assert(cow.goal, 'still on an errand');
  assertEqual(cow.goal.x, chosen.x, 'and still the same trough');
});

test('rechecking leaves alone the walks that are not about food', () => {
  // A duck heading back to its pond and a hen crossing to dry land to lay both
  // walk with no goal set, and must not have their routes second-guessed.
  const s = troughFarm(8953);
  const px = s.farmer.x + 5;
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 3; dx++) s.grid.setGround(px + dx, s.farmer.y + dy, GROUND.WATER);
  }
  // Within WATER_SCAN_RADIUS of the pond, or it never looks for it at all.
  const duck = makeAnimal(s, 'duck', s.farmer.x, s.farmer.y + 1);
  duck.water = 1e9;
  duck.food = 1e9;                                 // wants nothing; just going home

  let walked = false;
  for (let i = 0; i < 60; i++) {
    tick(s);
    if (duck.path && duck.path.length > 0) walked = true;
    assertEqual(duck.goal ?? null, null, 'a duck going home has no food errand');
  }
  assert(walked, 'and it really did set off');
  assert(isWater(s.grid.getGround(duck.x, duck.y)), 'and got to the water');
});

test('filling nearer troughs turns a herd around', () => {
  // The reported case, in the shape it was reported: the farmer walks faster
  // than the animals, so he fills one trough, the whole hungry herd sets out
  // for it, and then he fills two more that are far closer to them. They used
  // to walk the whole way to the first one regardless — every animal, every
  // time, however early the nearer ones were filled.
  const s = troughFarm(8960);
  const cx = s.farmer.x;
  const cy = s.farmer.y;
  const far = [cx, cy - 16];
  const nearA = [cx - 4, cy + 3];
  const nearB = [cx + 4, cy + 3];
  for (const [x, y] of [far, nearA, nearB]) feedAt(s, x, y, 0);

  const HERD = 8;
  for (let i = 0; i < HERD; i++) {
    const a = makeAnimal(s, 'cow', cx - 2 + (i % 5), cy + (i < 5 ? 0 : 1));
    a.water = 1e9;
    a.food = 1;
  }

  // He fills the far one first, and everyone sets out for it.
  s.troughs[`${far[0]},${far[1]}`].level = TROUGH_CAPACITY;
  tick(s);
  assertEqual(s.animals.filter((a) => a.goal && a.goal.y === far[1]).length, HERD,
    'the whole herd is walking to the far trough');

  // Then he fills the two standing right among them.
  s.troughs[`${nearA[0]},${nearA[1]}`].level = TROUGH_CAPACITY;
  s.troughs[`${nearB[0]},${nearB[1]}`].level = TROUGH_CAPACITY;
  for (let i = 0; i < 40; i++) tick(s);

  const fromFar = TROUGH_CAPACITY - s.troughs[`${far[0]},${far[1]}`].level;
  const fromNear = (TROUGH_CAPACITY - s.troughs[`${nearA[0]},${nearA[1]}`].level)
    + (TROUGH_CAPACITY - s.troughs[`${nearB[0]},${nearB[1]}`].level);

  assertEqual(s.animals.filter((a) => a.food > 100).length, HERD, 'everyone ate');
  assertEqual(fromFar, 0, 'and nobody trailed all the way to the far one');
  assertEqual(fromNear, HERD, 'they turned round and used what was beside them');
});

// --- fishing ------------------------------------------------------------

/** A cleared farm with a pond of the size you ask for, at a known spot. */
function pondFarm(seed, w = 3, h = 3) {
  const s = farmWithMaterials(seed);
  s.grid.ground.fill(GROUND.GRASS);
  s.grid.objects.fill(OBJ.NONE);
  s.mushrooms = {};
  s.flowers = {};
  s.fish = {};
  s.fishJournal = {};
  const px = s.farmer.x + 4;
  const py = s.farmer.y;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) s.grid.setGround(px + dx, py + dy, GROUND.WATER);
  }
  return { s, px, py };
}

test('fish appear in owned water and nowhere else', () => {
  const { s, px, py } = pondFarm(9000, 3, 3);
  for (let i = 0; i < FISH_INTERVAL * 200; i++) tick(s);

  const list = fishList(s);
  assert(list.length > 0, 'the pond has something in it');
  for (const f of list) {
    assert(isWater(s.grid.getGround(f.x, f.y)), `${f.x},${f.y} is water`);
    assert(s.grid.isOwned(f.x, f.y), 'and land the player owns');
    assert(FISH[f.id], `${f.id} is a real species`);
  }
  assert(list.length <= fishCap(s), 'and never more than the pond holds');
});

test('the fish cap is measured against water, not land', () => {
  // A farm with a puddle and a farm with a lake should not hold the same
  // number of fish, which is what measuring against owned *land* would do.
  const small = pondFarm(9001, 2, 2).s;
  const big = pondFarm(9002, 6, 6).s;
  assertEqual(waterTiles(small), 4, 'four tiles of water');
  assertEqual(waterTiles(big), 36, 'and thirty-six');
  assert(fishCap(big) > fishCap(small), 'the lake holds more');
});

test('a fish is fished from the bank, never from the water', () => {
  const { s, px, py } = pondFarm(9003, 3, 3);
  const mid = { x: px + 1, y: py + 1 };            // the middle, no bank beside it
  spawnFish(s, mid.x, mid.y, 'bass');

  const spec = taskForTile(s, mid.x, mid.y, 'harvest');
  assert(spec, 'the harvest tool offers to fish it');
  assertEqual(spec.type, 'fish', 'as a fishing job');
  assert(spec.standX != null, 'and it says where to stand');
  assert(!isWater(s.grid.getGround(spec.standX, spec.standY)), 'which is dry land');
  assert(s.grid.isWalkable(spec.standX, spec.standY, 'farmer'), 'that he can stand on');

  const away = Math.abs(spec.standX - mid.x) + Math.abs(spec.standY - mid.y);
  assert(away > 1, 'genuinely at range — the middle of a pond has no bank beside it');
  assert(away <= CAST_RANGE, `and within a cast (${away})`);
});

test('the farmer lands a fish without ever standing on water', () => {
  const { s, px, py } = pondFarm(9004, 3, 3);
  const mid = { x: px + 1, y: py + 1 };
  spawnFish(s, mid.x, mid.y, 'big_carp');
  addTask(s, taskForTile(s, mid.x, mid.y, 'harvest'));

  let n = 0;
  let everWet = false;
  while (s.tasks.length && n < 3000) {
    tick(s);
    if (isWater(s.grid.getGround(s.farmer.x, s.farmer.y))) everWet = true;
    n++;
  }

  assert(!everWet, 'he never set foot in the pond');
  assertEqual(fishAt(s, mid.x, mid.y), null, 'the fish is out of the water');
  assertEqual(countItem(s, itemFor('big_carp')), 1, 'and in the bag');
  assertEqual(caughtCount(s, 'big_carp'), 1, 'and in the journal');
});

test('a small pond on a big farm still gets its fish', () => {
  // The bug this guards: spawns used to try random tiles of owned *land* and
  // keep the fish only if one landed on water, so buying more of the valley
  // made fish rarer without anything about the pond changing. A 3x3 pond went
  // from five or six fish a day on one plot to none or one on the whole valley,
  // and this very test passed on half its seeds. Now the first spawn has to
  // land on the pond, however much land there is.
  const { s } = pondFarm(9010, 3, 3);
  assert(s.grid.owned.size > 1, 'the whole valley is owned');
  for (let i = 0; i <= FISH_INTERVAL; i++) tick(s);
  assertEqual(fishList(s).length, 1, 'one fish at the first chance');
});

test('fish only appear where there is a bank to fish them from', () => {
  // Fish never swim off, so one put in the middle of a lake wider than two
  // casts would sit there for ever holding a place under the cap — and enough
  // of them would stop fishing altogether. Measured before this rule: one or
  // two stranded fish in a day on a 14x14 lake.
  const { s } = pondFarm(9011, 2 * CAST_RANGE + 5, 2 * CAST_RANGE + 5);
  for (let i = 0; i < FISH_INTERVAL * 300; i++) {
    tick(s);
    for (const f of fishList(s)) {
      assert(standFor(s, f.x, f.y), `the fish at ${f.x},${f.y} can be cast to from a bank`);
      landFish(s, f.x, f.y);            // keep the cap clear so spawning carries on
    }
  }
});

test('a fish out of casting reach is not offered at all', () => {
  // Rather than queueing a job the farmer can never get to. A lake wider than
  // twice the cast range has a middle nobody can fish.
  const { s, px, py } = pondFarm(9005, 2 * CAST_RANGE + 5, 2 * CAST_RANGE + 5);
  const mid = { x: px + CAST_RANGE + 2, y: py + CAST_RANGE + 2 };
  spawnFish(s, mid.x, mid.y, 'bass');

  assertEqual(standFor(s, mid.x, mid.y), null, 'no bank within a cast');
  assertEqual(taskForTile(s, mid.x, mid.y, 'harvest'), null, 'so nothing to queue');
});

test('landing a fish is what fills the journal', () => {
  const { s, px, py } = pondFarm(9006, 3, 3);
  assertEqual(kindsCaught(s), 0, 'nothing caught yet');
  assert(!caughtBefore(s, 'crab'), 'no crab');

  spawnFish(s, px, py, 'crab');
  const got = landFish(s, px, py);

  assertEqual(got, { [itemFor('crab')]: 1 }, 'one crab, in the shape the tasks report');
  assert(caughtBefore(s, 'crab'), 'the journal remembers it');
  assertEqual(kindsCaught(s), 1, 'one kind so far');
  assertEqual(fishAt(s, px, py), null, 'and the water is empty again');
});

test('the rare things are rare', () => {
  // A shark in the duck pond should be a story, not a Tuesday.
  const total = FISH_IDS.reduce((n, id) => n + FISH[id].weight, 0);
  const share = (id) => FISH[id].weight / total;
  for (const id of ['reef_shark', 'great_white', 'dolphin']) {
    assert(share(id) < 0.02, `${id} turns up in under one cast in fifty`);
    assert(FISH[id].sell > 300, `${id} is worth the story`);
  }
  assert(share('bass') > 0.1, 'and the everyday fish is everyday');
});

test('every fish has a sprite on the sheet and a price in the bag', () => {
  // Two lists that must agree and live in different files: a fish with no item
  // is uncatchable, and one whose sprite runs off the sheet draws nothing.
  const { w, h } = pngSize('assets/animals/aquatic.png');
  assertEqual(w, TILE, 'the sheet is one column wide');
  const rows = h / TILE;

  const used = new Set();
  for (const id of FISH_IDS) {
    const def = FISH[id];
    assert(def.sprite >= 0 && def.sprite < rows,
      `${id} wants row ${def.sprite}, the sheet has ${rows}`);
    assert(!used.has(def.sprite), `${id} does not share a sprite`);
    used.add(def.sprite);
    assert(ITEMS[itemFor(id)], `${id} has something to put in the bag`);
    assertEqual(ITEMS[itemFor(id)].group, 'fish', `${id} files under the water`);
  }
  assertEqual(used.size, rows, 'and every sprite on the sheet is used');
});

test('the fish journal css agrees with how many fish there are', () => {
  // The journal slides one background image, so the CSS names the whole
  // strip's height. Add a fish and that number is wrong, and every entry
  // quietly shows a slice of its neighbour. The mushroom sheet did exactly
  // this when it grew.
  const css = readFileSync('css/style.css', 'utf8');
  const cell = 48;
  const m = css.match(/\.fish-art\s*\{[^}]*background-size:\s*(\d+)px\s+(\d+)px/);
  assert(m, 'the journal art still sets a background-size');
  assertEqual(+m[1], cell, 'one column wide');
  assertEqual(+m[2], FISH_IDS.length * cell, 'and as tall as there are fish');
});

test('a farm saved before there were fish loads without any', () => {
  const { s } = pondFarm(9007, 3, 3);
  spawnFish(s, s.farmer.x + 4, s.farmer.y, 'bass');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.fish[`${s.farmer.x + 4},${s.farmer.y}`], 'bass', 'fish survive a round trip');

  const older = JSON.parse(JSON.stringify(serialize(s)));
  delete older.fish;
  delete older.fishJournal;
  const loaded = deserialize(older);
  assertEqual(loaded.fish, {}, 'an older farm has no fish');
  assertEqual(loaded.fishJournal, {}, 'and no journal');
});

test('a plain tap fishes, the same as the harvest tool does', () => {
  // Nothing else competes for a water tile — it cannot be tilled, planted or
  // cleared — so making the player change tools to do the only thing water
  // offers would be a mode for the sake of one.
  const { s, px, py } = pondFarm(9008, 3, 3);
  const mid = { x: px + 1, y: py + 1 };
  spawnFish(s, mid.x, mid.y, 'trout');

  const tapped = taskForTile(s, mid.x, mid.y, 'auto');
  const harvested = taskForTile(s, mid.x, mid.y, 'harvest');
  assert(tapped, 'tapping it offers something');
  assertEqual(tapped.type, 'fish', 'and that something is fishing');
  assertEqual(tapped.detail, harvested.detail, 'the same job either way');
  assertEqual(tapped.standX, harvested.standX, 'worked from the same bank');
  assertEqual(tapped.standY, harvested.standY, 'exactly');
});

test('tapping bare water does nothing at all', () => {
  const { s, px, py } = pondFarm(9009, 3, 3);
  assertEqual(taskForTile(s, px + 1, py + 1, 'auto'), null, 'an empty pond is not a button');
});

test('a tap fishes through the queue, start to finish', () => {
  const { s, px, py } = pondFarm(9010, 3, 3);
  const mid = { x: px + 1, y: py + 1 };
  spawnFish(s, mid.x, mid.y, 'bass');
  addTask(s, taskForTile(s, mid.x, mid.y, 'auto'));

  let n = 0;
  while (s.tasks.length && n < 3000) { tick(s); n++; }

  assertEqual(countItem(s, itemFor('bass')), 1, 'the bass is in the bag');
  assertEqual(fishAt(s, mid.x, mid.y), null, 'and out of the pond');
});

test('a fish that no longer exists is cleared on load, not left in the water', () => {
  // Renaming a species is one word in the table, and a farm saved before it
  // keeps the old word. Left alone that is an invisible fish nobody can catch,
  // sitting on a tile and counting against the cap — which is exactly what
  // renaming perch to bass would have left behind.
  const { s, px, py } = pondFarm(9011, 3, 3);
  spawnFish(s, px, py, 'bass');
  s.fish[`${px + 1},${py}`] = 'perch';        // a species that was renamed away
  s.fishJournal = { bass: 3, perch: 7 };

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));

  assertEqual(back.fish[`${px},${py}`], 'bass', 'the real fish is untouched');
  assertEqual(back.fish[`${px + 1},${py}`], undefined, 'the ghost is gone');
  assertEqual(back.fishJournal.bass, 3, 'and the journal keeps what it knows');
  assertEqual(back.fishJournal.perch, undefined, 'and forgets what it does not');
});

test('a fish nobody has heard of never gets into the water', () => {
  const { s, px, py } = pondFarm(9012, 3, 3);
  assertEqual(spawnFish(s, px, py, 'kraken'), null, 'refused');
  assertEqual(fishAt(s, px, py), null, 'and nothing is there');
  assertEqual(spawnFish(s, px, py, 'bass'), 'bass', 'a real one is fine');
});

test('the fish names line up with the sprites they were given', () => {
  // The pairs are by sprite: the smaller five and the larger five are the same
  // five species. A rename that moved a name without its pair would show up
  // here as a big something with no small something.
  for (const id of ['bass', 'trout', 'salmon', 'catfish', 'carp']) {
    const small = FISH[id];
    const big = FISH[`big_${id}`];
    assert(small && big, `${id} comes in both sizes`);
    assertEqual(big.name, `Big ${small.name.toLowerCase()}`, `${id} names match`);
    assertEqual(big.sprite, small.sprite - 5, `${id}'s big one is five rows up`);
    assert(big.sell > small.sell, `a big ${id} is worth more`);
    assert(big.weight < small.weight, `and harder to find`);
  }
});

test('a week away never leaves more than a handful of fish waiting', () => {
  // Nothing in the simulation queues work, so coming home can never mean a
  // backlog of *jobs* — but a lake at a flat quarter-full is a backlog of a
  // different kind. Measured before the ceiling: a 12x12 pond came back at
  // thirty-six shadows, each of which looks like it wants tapping.
  const s = farmWithMaterials(9013);
  s.grid.ground.fill(GROUND.GRASS);
  s.grid.objects.fill(OBJ.NONE);
  s.mushrooms = {};
  s.flowers = {};
  s.fish = {};
  s.tasks = [];
  for (let dy = 0; dy < 12; dy++) {
    for (let dx = 0; dx < 12; dx++) s.grid.setGround(s.farmer.x + 5 + dx, s.farmer.y + dy, GROUND.WATER);
  }
  assert(waterTiles(s) > 100, 'a proper lake');

  suspend();
  for (let i = 0; i < 60 * 60 * 24 * 7; i++) tick(s);
  resume();

  assertEqual(s.tasks.length, 0, 'and not one task queued by itself');
  assert(Object.keys(s.fish).length <= FISH_HARD_CAP,
    `${Object.keys(s.fish).length} fish is more than the ceiling of ${FISH_HARD_CAP}`);
  assert(FISH_HARD_CAP < 10, 'the ceiling is under the point where a pond reads as a chore');
});

test('a puddle still holds less than a lake', () => {
  // The ceiling caps the top end; the fraction is what keeps the bottom end
  // honest, so a two-tile puddle is not as good as a pond.
  const tiny = pondFarm(9014, 2, 2).s;
  const small = pondFarm(9015, 4, 4).s;
  const lake = pondFarm(9016, 12, 12).s;

  assert(fishCap(tiny) < fishCap(small), 'a puddle holds less than a pond');
  assertEqual(fishCap(lake), FISH_HARD_CAP, 'and a lake stops at the ceiling');
  assert(fishCap(small) <= FISH_HARD_CAP, 'nothing exceeds it');
});

test('an island is not somewhere to fish from', () => {
  // Walkable is not the same as reachable. A tile of dry land marooned in the
  // middle of a pond passes isWalkable and can never be got to — picking it
  // left the farmer announcing "can't reach that salmon" for ever, because the
  // task was created, routed to the island, and failed on arrival every retry.
  const { s, px, py } = pondFarm(9017, 7, 7);
  const island = { x: px + 3, y: py + 3 };
  s.grid.setGround(island.x, island.y, GROUND.GRASS);
  assert(s.grid.isWalkable(island.x, island.y, 'farmer'), 'the island is walkable ground');
  assertEqual(findPath(s.grid, { x: s.farmer.x, y: s.farmer.y }, island, { actor: 'farmer' }), null,
    'and yet unreachable');

  const fish = { x: island.x, y: island.y - 1 };
  spawnFish(s, fish.x, fish.y, 'salmon');

  const stand = standFor(s, fish.x, fish.y);
  assert(stand, 'a bank was found');
  assert(!(stand.x === island.x && stand.y === island.y), 'and it is not the island');
  assert(findPath(s.grid, { x: s.farmer.x, y: s.farmer.y }, stand, { actor: 'farmer' }),
    'it is somewhere he can actually get to');
});

test('a fish beside an island really does get caught', () => {
  const { s, px, py } = pondFarm(9018, 7, 7);
  const island = { x: px + 3, y: py + 3 };
  s.grid.setGround(island.x, island.y, GROUND.GRASS);
  const fish = { x: island.x, y: island.y - 1 };
  spawnFish(s, fish.x, fish.y, 'salmon');

  let stranded = false;
  const off = on('task:unreachable', () => { stranded = true; });
  addTask(s, taskForTile(s, fish.x, fish.y, 'auto'));
  let n = 0;
  while (s.tasks.length && n < 2000) { tick(s); n++; }
  if (typeof off === 'function') off();

  assert(!stranded, 'he never gave up on it');
  assertEqual(fishAt(s, fish.x, fish.y), null, 'the salmon is out');
  assertEqual(countItem(s, itemFor('salmon')), 1, 'and in the bag');
});

test('a fish with no reachable bank is refused, and says why', () => {
  // Marooned on an island the farmer cannot get to at all: there is nowhere to
  // fish from, so no task — but a tap on something plainly visible must not be
  // met with silence.
  const { s, px, py } = pondFarm(9019, 2 * CAST_RANGE + 5, 2 * CAST_RANGE + 5);
  const mid = { x: px + CAST_RANGE + 2, y: py + CAST_RANGE + 2 };
  s.grid.setGround(mid.x, mid.y, GROUND.GRASS);        // an island, far from any shore
  const fish = { x: mid.x, y: mid.y - 1 };
  spawnFish(s, fish.x, fish.y, 'carp');

  assertEqual(standFor(s, fish.x, fish.y), null, 'nowhere to fish it from');
  assertEqual(taskForTile(s, fish.x, fish.y, 'auto'), null, 'so no task is offered');
  assert(fishAt(s, fish.x, fish.y), 'though the fish is plainly still there');
});

test('a fishing task told to stand somewhere unreachable finds another bank', () => {
  // A task bakes in where to stand when it is queued. That goes stale — and a
  // task saved by an older build can name a tile that was never reachable at
  // all. One on a real farm retried one thousand seven hundred times before
  // this: the fix at the point of *creation* could not help it, because the
  // task already existed.
  const { s, px, py } = pondFarm(9020, 7, 7);
  const island = { x: px + 3, y: py + 3 };
  s.grid.setGround(island.x, island.y, GROUND.GRASS);
  const fish = { x: island.x, y: island.y - 1 };
  spawnFish(s, fish.x, fish.y, 'carp');

  const task = addTask(s, taskForTile(s, fish.x, fish.y, 'auto'));
  assert(task, 'queued');
  // Exactly what an older save holds: a bank on the island.
  task.standX = island.x;
  task.standY = island.y;

  let stranded = false;
  on('task:unreachable', () => { stranded = true; });

  let n = 0;
  while (s.tasks.length && n < 2000) { tick(s); n++; }

  assert(!stranded, 'he did not give up on it');
  assert(!(task.standX === island.x && task.standY === island.y),
    'the task was given a different bank');
  assertEqual(fishAt(s, fish.x, fish.y), null, 'and the carp was landed');
  assertEqual(countItem(s, itemFor('carp')), 1, 'into the bag');
});

test('rethinking a bank does not disturb tasks that are perfectly fine', () => {
  // The re-plan only fires when a route actually fails, so an ordinary fishing
  // job keeps the bank it was given.
  const { s, px, py } = pondFarm(9021, 5, 5);
  const fish = { x: px + 2, y: py + 2 };
  spawnFish(s, fish.x, fish.y, 'trout');

  const task = addTask(s, taskForTile(s, fish.x, fish.y, 'auto'));
  const chosen = { x: task.standX, y: task.standY };

  let n = 0;
  while (s.tasks.length && n < 2000) { tick(s); n++; }

  assertEqual(task.standX, chosen.x, 'the bank never moved');
  assertEqual(task.standY, chosen.y, 'on either axis');
  assertEqual(countItem(s, itemFor('trout')), 1, 'and the trout was landed');
});

test('a duck lays faster than a hen, for a higher price', () => {
  assert(ANIMALS.duck.produceTicks < ANIMALS.chicken.produceTicks, 'ducks lay sooner');
  assert(ANIMALS.duck.price > ANIMALS.chicken.price, 'and cost more up front');
  assertEqual(ANIMALS.duck.produces, 'egg', 'both give eggs');
  assert(ANIMALS.duck.laysOnGround, 'and a duck drops them like a hen does');
});

// --- affection ----------------------------------------------------------

test('petting an animal raises its affection, up to a limit', () => {
  const { s, animal } = farmWithAnimal('cow', 8100);
  assertEqual(animal.affection, 0, 'a new animal is unattached');

  const first = petAnimal(s, animal);
  assertEqual(first.gained, PET_GAIN, 'a fuss counts for something');
  assertEqual(animal.affection, PET_GAIN, 'and lands on the animal');

  for (let i = 0; i < 50; i++) {
    s.tickCount += PET_COOLDOWN + 1;
    petAnimal(s, animal);
  }
  assertEqual(animal.affection, AFFECTION_MAX, 'affection tops out rather than running away');
});

test('petting again straight away is welcome but does not count', () => {
  // Affection is earned by visiting often, not by tapping fast.
  const { s, animal } = farmWithAnimal('chicken', 8101);
  petAnimal(s, animal);

  const again = petAnimal(s, animal);
  assertEqual(again.gained, 0, 'no second helping within the cooldown');
  assertEqual(animal.affection, PET_GAIN, 'affection is unchanged');

  s.tickCount += PET_COOLDOWN + 1;
  assertEqual(petAnimal(s, animal).gained, PET_GAIN, 'but later it counts again');
});

test('petting too often does not push the reward further away', () => {
  // The trap: stamping the cooldown on every tap slides the window forward, so
  // a player who greets their animals on every visit gains nothing, ever.
  const { s, animal } = farmWithAnimal('cow', 8109);
  petAnimal(s, animal);
  assertEqual(animal.affection, PET_GAIN, 'the first fuss counts');

  // Keep petting throughout the cooldown, as anyone actually playing would.
  for (let i = 0; i < PET_COOLDOWN; i++) {
    s.tickCount += 1;
    petAnimal(s, animal);
  }
  assertEqual(animal.affection, PET_GAIN * 2,
    'the moment the cooldown is up, the next fuss counts — no matter how many came before');
});

test('a loved animal eats and drinks less', () => {
  const plain = farmWithAnimal('cow', 8102);
  const loved = farmWithAnimal('cow', 8102);
  loved.animal.affection = AFFECTION_MAX;

  for (let i = 0; i < 600; i++) { tick(plain.s); tick(loved.s); }

  assert(loved.animal.food > plain.animal.food,
    `loved ${loved.animal.food} should outlast plain ${plain.animal.food}`);
  assert(loved.animal.water > plain.animal.water, 'and stay watered longer');
});

test('a loved animal produces faster', () => {
  const plain = farmWithAnimal('cow', 8103);
  const loved = farmWithAnimal('cow', 8103);
  loved.animal.affection = AFFECTION_MAX;

  for (let i = 0; i < 600; i++) { tick(plain.s); tick(loved.s); }

  assert(loved.animal.progress > plain.animal.progress,
    `loved ${loved.animal.progress} should be ahead of plain ${plain.animal.progress}`);
});

test('affection never decays, however long you are away', () => {
  // Same reasoning as animals never dying: a week's absence must not undo
  // something the player did deliberately.
  const { s, animal } = farmWithAnimal('cow', 8104);
  animal.affection = AFFECTION_MAX;

  for (let i = 0; i < 7 * 24 * 60 * 60; i++) tick(s);

  assertEqual(animal.affection, AFFECTION_MAX, 'still just as fond of you');
});

test('affection survives a save round trip', () => {
  const { s, animal } = farmWithAnimal('chicken', 8105);
  petAnimal(s, animal);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.animals[0].affection, PET_GAIN, 'affection is part of the farm');
  // -Infinity would come back as null and read as "never petted", which would
  // hand out a free helping of affection on every reload.
  assertEqual(back.animals[0].pettedAt, s.tickCount, 'and so is when it was last petted');
  assertEqual(petAnimal(back, back.animals[0]).gained, 0, 'so the cooldown still applies');
});

test('an animal says what it needs before it says how it feels', () => {
  const { s, animal } = farmWithAnimal('cow', 8106);
  animal.affection = AFFECTION_MAX;

  animal.water = 0;
  assertEqual(pickEmote(s, animal), 'droplets', 'thirst comes first');

  animal.food = 0;
  assertEqual(pickEmote(s, animal), 'angry', 'hungry *and* thirsty is worth saying loudly');

  animal.water = 9999;
  assertEqual(pickEmote(s, animal), 'sad', 'then hunger on its own');

  animal.food = 9999;
  animal.stock = 1;
  assertEqual(pickEmote(s, animal), 'star', 'then something to collect');

  animal.stock = 0;
  assertEqual(pickEmote(s, animal), 'heart', 'and only then, how it feels about you');

  animal.affection = 0;
  assert(['sleep', 'dots'].includes(pickEmote(s, animal)), 'an indifferent animal is dull');
});

test('petting shows hearts, and emotes expire on their own', () => {
  const { s, animal } = farmWithAnimal('chicken', 8107);
  petAnimal(s, animal);
  assertEqual(currentEmote(animal, s.tickCount), 'hearts', 'a fuss is worth a bubble');

  assertEqual(currentEmote(animal, s.tickCount + EMOTE_TICKS), null, 'and it does not stick');
});

test('emotes are part of the sim, so they replay identically', () => {
  const a = farmWithAnimal('cow', 8108);
  const b = farmWithAnimal('cow', 8108);
  for (let i = 0; i < 2000; i++) { tick(a.s); tick(b.s); }
  assertEqual(serialize(b.s), serialize(a.s), 'two identical farms must stay identical');
});

// --- animal colours -----------------------------------------------------

/** Width and height of a PNG, straight out of its IHDR chunk. */
function pngSize(path) {
  const buf = readFileSync(path);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

test('every barn edge tile actually carries its edge', () => {
  // The sheet is generated (tools/make-barn-sheet.mjs), and a generated asset
  // fails quietly: an edge that never got stamped just leaves a roof with a
  // gap in it, which nothing else here would notice. This caught exactly that
  // — an edit removed the two lines that draw the near edge, and the roof went
  // out with a bottom edge only under its ridge.
  const sheet = decodePng('assets/barn.png');
  const OUTLINE = [0x3f, 0x26, 0x31];

  const rowIs = (col, row, y, colour) => {
    for (let x = 0; x < TILE; x++) {
      const i = ((row * TILE + y) * sheet.width + col * TILE + x) * 4;
      // The ridge board runs to the edge rather than being cut by it.
      const isBoard = sheet.rgba[i] === 0xdf && sheet.rgba[i + 1] === 0xa9;
      if (isBoard) continue;
      if (sheet.rgba[i] !== colour[0] || sheet.rgba[i + 1] !== colour[1]
        || sheet.rgba[i + 2] !== colour[2]) return false;
    }
    return true;
  };

  for (const [name, col, row] of [['topD', 10, 0], ['topL', 11, 0], ['topRidge', 10, 1]]) {
    assert(rowIs(col, row, 0, OUTLINE) && rowIs(col, row, 1, OUTLINE),
      `${name} should be outlined along its top`);
  }
  for (const [name, col, row] of [['botD', 8, 1], ['botL', 9, 1], ['botRidge', 11, 1]]) {
    assert(rowIs(col, row, 14, OUTLINE) && rowIs(col, row, 15, OUTLINE),
      `${name} should be outlined along its bottom`);
  }

  // And the fills must have no edge at all, or a wide roof grows stripes.
  for (const [name, col, row] of [['fillD', 8, 0], ['fillL', 9, 0]]) {
    assert(!rowIs(col, row, 0, OUTLINE), `${name} should be plain roof, not an edge`);
    assert(!rowIs(col, row, 15, OUTLINE), `${name} should be plain roof, not an edge`);
  }
});

test('a barn is laid out to the same height however wide it gets', () => {
  // The whole reason for this roof shape. A gable climbs a row for every tile
  // of width, which is what buried the farm behind a big barn.
  const small = barnGrid(3, 2);
  assertEqual(small.above, 2, 'the smallest barn hangs two rows over its footprint');
  assertEqual(small.wall.length, 2, 'and its wall is the footprint');

  assertEqual(barnGrid(5, 3).above, 2, 'five wide, still two');
  assertEqual(barnGrid(7, 3).above, 2, 'seven wide, still two');
  assert(barnGrid(9, 5).above <= 3, 'nine wide grows by one row, not four');

  // Every roof row is the full width of the barn, gaps included, and the wall
  // sits exactly under it.
  const big = barnGrid(9, 4);
  for (const row of big.rows) assertEqual(row.length, 9, 'roof rows span the barn');
  for (const row of big.wall) assertEqual(row.length, 9, 'so do wall rows');
  assertEqual(big.wall.length, 4, 'wall is as deep as the footprint');
});

test('the animal sheet and the animal definitions agree', () => {
  // The sheet is art the game indexes into by row and column. If a row is
  // added to ANIMALS without a row on the sheet, that animal draws nothing —
  // and nothing else would catch it, since the renderer has no canvas here.
  const { w, h } = pngSize('assets/animals/farm.png');
  const cols = w / TILE;
  const rows = h / TILE;
  assertEqual(w % TILE, 0, 'the sheet is a whole number of tiles wide');
  assertEqual(h % TILE, 0, 'and tall');

  // Animals on the farm sheet get a row each, and the columns of that row are
  // their colours. The mythicals are laid out the other way round — one row of
  // four on a sheet of their own — so each of those pins a column instead, and
  // both arrangements have to be checked against the sheet they actually use.
  const farmAnimals = Object.entries(ANIMALS).filter(([, def]) => !def.sheet);
  for (const [type, def] of farmAnimals) {
    assert(Number.isInteger(def.row), `${type} needs a row on the sheet`);
    assert(def.row < rows, `${type} wants row ${def.row}, the sheet has ${rows}`);
  }
  assertEqual(new Set(farmAnimals.map(([, d]) => d.row)).size, farmAnimals.length,
    'every animal has its own row');

  const bySheet = new Map();
  for (const [type, def] of Object.entries(ANIMALS)) {
    if (!def.sheet) continue;
    if (!bySheet.has(def.sheet)) bySheet.set(def.sheet, []);
    bySheet.get(def.sheet).push([type, def]);
  }
  for (const [sheet, entries] of bySheet) {
    const size = pngSize(`assets/animals/${sheet}.png`);
    for (const [type, def] of entries) {
      assert(Number.isInteger(def.col), `${type} needs a column on ${sheet}.png`);
      assert(def.col < size.w / TILE,
        `${type} wants column ${def.col}, ${sheet}.png has ${size.w / TILE}`);
      assert(def.row < size.h / TILE,
        `${type} wants row ${def.row}, ${sheet}.png has ${size.h / TILE}`);
    }
    assertEqual(new Set(entries.map(([, d]) => `${d.row},${d.col}`)).size, entries.length,
      `every animal on ${sheet}.png has its own sprite`);
  }

  // Whatever the sheet's width, that's how many colours the game offers.
  setAnimalVariants(cols);
  assertEqual(animalVariantCount(), cols, 'the count comes off the sheet');
  setAnimalVariants(ANIMAL_VARIANTS);
});

test('a bought animal gets a colour, and not always the same one', () => {
  const s = farmWithMaterials(9400);
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 4 });
  s.money = 100000;

  const seen = new Set();
  for (let i = 0; i < 24; i++) {
    const animal = makeAnimal(s, 'cow', s.farmer.x + 1, s.farmer.y);
    assert(Number.isInteger(animal.variant), 'every animal is born some colour');
    assert(animal.variant >= 0 && animal.variant < animalVariantCount(),
      `variant ${animal.variant} is off the sheet`);
    seen.add(animal.variant);
  }
  assert(seen.size > 1, 'two dozen cows should not all be the same colour');
});

test('an animal keeps its colour for life, and through a save', () => {
  const { s, animal } = farmWithAnimal('sheep', 9401);
  const born = animal.variant;

  for (let i = 0; i < 60 * 60; i++) tick(s);
  assertEqual(animal.variant, born, 'an hour of wandering does not change it');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.animals[0].variant, born, 'nor does putting the farm away');
});

test('buying is deterministic, so catching up agrees on the colours', () => {
  const a = farmWithAnimal('cow', 9402);
  const b = farmWithAnimal('cow', 9402);
  assertEqual(b.animal.variant, a.animal.variant, 'same seed, same colour');
});

test('an animal from a sheet with more colours than we have now still draws', () => {
  // Variants are stored on the animal. If the sheet ever loses a column, the
  // stored index would point off the end of it and the animal would vanish.
  const { animal } = farmWithAnimal('cow', 9403);
  animal.variant = 99;
  assertEqual(variantOf(animal), animalVariantCount() - 1, 'clamped to a real column');
});

test('animals from before colours are spread across them, not all identical', () => {
  const s = farmWithMaterials(9404);
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 4 });
  for (let i = 0; i < 4; i++) makeAnimal(s, 'chicken', s.farmer.x + 1, s.farmer.y);

  // How that farm was written before animals had a colour.
  const old = JSON.parse(JSON.stringify(serialize(s)));
  old.version = 4;
  for (const a of old.animals) delete a.variant;

  const back = deserialize(migrate(old));
  for (const a of back.animals) {
    assert(Number.isInteger(a.variant), 'every old animal is given a colour');
    assert(a.variant >= 0 && a.variant < ANIMAL_VARIANTS, 'a real one');
  }
  assert(new Set(back.animals.map((a) => a.variant)).size > 1,
    'an established farm should not turn into a herd of clones');
});

// --- work follows the animal --------------------------------------------

test('milking happens at the cow, not where it was when you tapped it', () => {
  const { s, animal } = farmWithAnimal('cow', 9700);
  animal.stock = 1;

  const task = addTask(s, taskForTile(s, animal.x, animal.y, 'auto'));
  assertEqual(task.type, 'collect', 'tapping a ready cow queues a milking');
  const queuedAt = { x: task.x, y: task.y };

  // The cow wanders off before the farmer gets there.
  animal.x += 6;
  animal.y += 3;
  followTargets(s);

  assertEqual(task.x, animal.x, 'the task went with it');
  assertEqual(task.y, animal.y, 'on both axes');
  assert(task.x !== queuedAt.x || task.y !== queuedAt.y, 'and is no longer where it was tapped');
});

test('the farmer walks to the cow and comes back with the milk', () => {
  const { s, animal } = farmWithAnimal('cow', 9701);
  animal.stock = 2;
  animal.x = s.farmer.x + 10;                       // well across the field
  animal.y = s.farmer.y + 6;

  addTask(s, taskForTile(s, animal.x, animal.y, 'auto'));
  let n = 0;
  while (s.tasks.length && n < 2000) { tick(s); n++; }

  assertEqual(countItem(s, 'milk'), 2, 'the milk is in the bag');
  assertEqual(animal.stock, 0, 'and the cow has been emptied');
  // He has to have actually got there — collecting from across the farm is the
  // bug this is guarding.
  const away = Math.abs(s.farmer.x - animal.x) + Math.abs(s.farmer.y - animal.y);
  assert(away <= 2, `the farmer should be at the cow, not ${away} tiles away`);
});

test('an animal stands still while it is being tended', () => {
  const { s, animal } = farmWithAnimal('sheep', 9702);
  animal.stock = 1;
  addTask(s, taskForTile(s, animal.x, animal.y, 'auto'));

  // Give the farmer time to claim it, then watch the sheep for a good while.
  tick(s);
  const held = { x: animal.x, y: animal.y };
  for (let i = 0; i < 60 && s.tasks.length; i++) tick(s);

  assertEqual({ x: animal.x, y: animal.y }, held, 'it waited to be sheared');
});

test('tapping a ready animal twice queues one job, not two', () => {
  // The task moves with the animal, so the one-per-tile check cannot catch a
  // second tap from a different spot.
  const { s, animal } = farmWithAnimal('cow', 9703);
  animal.stock = 1;

  assert(addTask(s, taskForTile(s, animal.x, animal.y, 'auto')), 'first tap queues it');
  animal.x += 3;
  followTargets(s);
  assertEqual(addTask(s, taskForTile(s, animal.x, animal.y, 'auto')), null,
    'the second tap is refused, wherever it lands');
  assertEqual(s.tasks.length, 1, 'one milking, not two');
});

test('work aimed at a sold animal is dropped, not left pointing at nothing', () => {
  const { s, animal } = farmWithAnimal('cow', 9704);
  animal.stock = 1;
  addTask(s, taskForTile(s, animal.x, animal.y, 'auto'));

  s.animals = [];                                   // sold at the shop
  followTargets(s);
  assertEqual(s.tasks.length, 0, 'the milking went with it');
});

// --- a build site is reserved while it waits ----------------------------

test('a queued build reserves the ground it will stand on', () => {
  const s = farmWithMaterials(9600);
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'barn' }));

  const tiles = footprint('barn', x, y);
  for (const t of tiles) assert(isReserved(s, t.x, t.y), `${t.x},${t.y} is spoken for`);
  assert(!isReserved(s, x - 1, y), 'but only the footprint');
});

test('nothing sprouts on a site a build is waiting for', () => {
  // A barn takes two minutes. Without this, a mushroom appearing in the
  // footprint is paved over and its record stranded — unforageable forever,
  // and permanently eating a slot in the spawn cap.
  const s = farmWithMaterials(9601);
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'barn' }));

  for (const t of footprint('barn', x, y)) {
    assert(!canSproutShroom(s, t.x, t.y), 'no mushrooms on the site');
    assert(!canSprout(s, t.x, t.y), 'and no weeds either');
  }
});

test('two builds cannot claim the same ground', () => {
  const s = farmWithMaterials(9602);
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'barn' }));

  // Overlapping, not identical — the queue's own duplicate check wouldn't
  // catch this, and the second build would pay for one that overwrote the first.
  assert(!canPlaceAt(s, 'barn', x + 1, y), 'no overlapping barn');
  assert(!canPlaceAt(s, 'fence', x, y), 'nor a fence through the middle of it');
  assertEqual(taskForTile(s, x + 1, y, 'build', { buildKind: 'barn' }), null,
    'so no task is offered');
  assert(canPlaceAt(s, 'barn', x + 4, y), 'clear of it is still fine');
});

test('a build site cannot be ploughed out from under itself', () => {
  const s = farmWithMaterials(9603);
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'barn' }));

  assertEqual(taskForTile(s, x, y, 'till'), null, 'no tilling the site');
  // Clearing is still allowed: pulling a rock off the site helps, not hinders.
  s.grid.setObject(x, y, OBJ.ROCK);
  assert(taskForTile(s, x, y, 'clear'), 'but a rock in the way can still be cleared');
});

test('the farmer clears the site and keeps what he finds', () => {
  // A hen lays where she stands, so an egg can still turn up on a reserved
  // site. The build must not be cancelled and the egg must not vanish.
  const s = farmWithMaterials(9604);
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  const task = taskForTile(s, x, y, 'build', { buildKind: 'barn' });
  addTask(s, task);

  const spot = footprint('barn', x, y)[1];
  s.grid.setObject(spot.x, spot.y, OBJ.EGG);

  const gained = clearBuildSite(s, task);
  assertEqual(gained, { egg: 1 }, 'the egg goes in the bag');
  assertEqual(countItem(s, 'egg'), 1, 'really in the bag');
  assertEqual(s.grid.getObject(spot.x, spot.y), OBJ.NONE, 'and off the site');

  assert(completeBuild(s, task), 'and the barn still goes up');
  assertEqual(s.buildings.length, 1, 'exactly one barn');
});

test('a mushroom on a build site is picked, not paved over', () => {
  const s = farmWithMaterials(9605);
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  const task = taskForTile(s, x, y, 'build', { buildKind: 'barn' });
  addTask(s, task);

  const spot = footprint('barn', x, y)[2];
  sprout(s, spot.x, spot.y, 'red_toadstool');

  clearBuildSite(s, task);
  completeBuild(s, task);

  assertEqual(countItem(s, 'mushroom_toadstool'), 1, 'it went in the bag');
  assertEqual(journalCount(s, 'red_toadstool'), 1, 'and into the journal');
  assertEqual(s.mushrooms[`${spot.x},${spot.y}`], undefined,
    'and left no record stranded under the barn');
});

test('an unaffordable build costs nothing, not even what is lying on the site', () => {
  const s = farmWithMaterials(9606);
  s.inventory = {};                                  // no materials at all
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  const task = { type: 'build', buildKind: 'barn', x, y, work: 1, progress: 0 };

  const spot = footprint('barn', x, y)[0];
  s.grid.setObject(spot.x, spot.y, OBJ.EGG);

  assert(!canCompleteBuild(s, task), 'it cannot be paid for');
  assertEqual(s.grid.getObject(spot.x, spot.y), OBJ.EGG,
    'so the site is left alone rather than cleared for nothing');
});

test('the reservation lifts when the build is done or cancelled', () => {
  const s = farmWithMaterials(9607);
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  const task = addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'barn' }));
  assert(isReserved(s, x, y), 'reserved while it waits');

  cancelTask(s, task.id);
  assert(!isReserved(s, x, y), 'and free again once the order is cancelled');
  assert(canSproutShroom(s, x, y), 'so mushrooms may come back');
});

// --- water --------------------------------------------------------------

test('water is dug for free and can be filled back in', () => {
  const s = farmWithMaterials(9500);
  s.inventory = {};
  const x = s.farmer.x + 6;
  const y = s.farmer.y + 6;

  for (const kind of ['pond', 'river']) {
    assert(canAfford(s, kind).ok, `${kind} costs only the digging`);
    assert(canPlaceAt(s, kind, x, y), `${kind} goes on open grass`);
    completeBuild(s, { buildKind: kind, x, y });
    assert(isWater(s.grid.getGround(x, y)), `${kind} leaves water behind`);
    assertEqual(structureAt(s, x, y).kind, kind, 'the clear tool can find it');
    assert(demolish(s, x, y).ok, 'and fill it back in');
    assertEqual(s.grid.getGround(x, y), GROUND.GRASS, 'leaving grass');
  }
});

test('nobody walks on water', () => {
  const s = farmWithMaterials(9501);
  const x = s.farmer.x + 4;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.WATER);

  assert(!s.grid.isWalkable(x, y, 'farmer'), 'the farmer stays out');
  assert(!s.grid.isWalkable(x, y, 'animal'), 'and so does the livestock');
  assert(s.grid.isWalkable(x, y, 'swimmer'), 'but a swimmer could cross it');

  s.grid.setGround(x, y, GROUND.RIVER);
  assert(!s.grid.isWalkable(x, y, 'farmer'), 'a river stops him too');
});

test('a swimmer is still livestock: a gate holds it in', () => {
  // The seam for ducks must not accidentally let them through fences.
  const s = farmWithMaterials(9502);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.grid.setObject(x, y, OBJ.GATE);

  assert(s.grid.isWalkable(x, y, 'farmer'), 'the farmer opens gates');
  assert(!s.grid.isWalkable(x, y, 'swimmer'), 'a swimmer does not');
});

test('water is never dug out from under anyone', () => {
  // It blocks, so an animal standing there would be marooned on its own tile.
  const s = farmWithMaterials(9503);
  completeBuild(s, { buildKind: 'barn', x: s.farmer.x - 1, y: s.farmer.y - 4 });
  const animal = makeAnimal(s, 'cow', s.farmer.x + 3, s.farmer.y);

  assert(!canPlaceAt(s, 'pond', animal.x, animal.y), 'not under the cow');
  assert(!canPlaceAt(s, 'pond', s.farmer.x, s.farmer.y), 'nor under the farmer');
  assert(canPlaceAt(s, 'pond', s.farmer.x + 5, s.farmer.y), 'but open ground is fine');

  // A road may still be laid underfoot — it doesn't block, so nobody is stuck.
  assert(canPlaceAt(s, 'dirtRoad', s.farmer.x, s.farmer.y), 'a path underfoot is harmless');
});

test('nothing can be built on water', () => {
  const s = farmWithMaterials(9504);
  const x = s.farmer.x + 4;
  const y = s.farmer.y + 4;
  s.grid.setGround(x, y, GROUND.WATER);

  assert(!canPlaceAt(s, 'fence', x, y), 'no fence in a pond');
  assert(!canPlaceAt(s, 'dirtRoad', x, y), 'and no path across it — take it up first');
  assertEqual(taskForTile(s, x, y, 'till'), null, 'nor can it be ploughed');
});

test('an animal drinks from a pond it can reach', () => {
  const { s, animal } = farmWithAnimal('cow', 9505);
  s.troughs = {};                                   // no trough anywhere
  s.grid.setGround(animal.x + 2, animal.y, GROUND.WATER);
  animal.water = 1;

  for (let i = 0; i < 200; i++) tick(s);

  assert(animal.water > SEEK_THRESHOLD, `it should have found the pond (water ${animal.water})`);
  assert(!isThirsty(animal), 'and stopped being thirsty');
});

test('a pond never runs dry, unlike a trough', () => {
  // The reward for digging one: an animal that can reach water stops needing
  // you to carry any.
  //
  // Penned in with it. Left loose, the sheep sometimes wandered further from a
  // one-tile pond than an animal looks for water before it got thirsty — this
  // passed on fifteen seeds in twenty and was on a lucky one. That is a real
  // property of a single puddle in a big field, but it is not what this test
  // is about, which is that the pond itself never empties.
  const { s, animal } = farmWithAnimal('sheep', 9506);
  s.troughs = {};
  const [cx, cy] = [animal.x, animal.y];
  for (let d = -3; d <= 3; d++) {
    s.grid.setObject(cx + d, cy - 3, OBJ.FENCE); s.grid.setObject(cx + d, cy + 3, OBJ.FENCE);
    s.grid.setObject(cx - 3, cy + d, OBJ.FENCE); s.grid.setObject(cx + 3, cy + d, OBJ.FENCE);
  }
  s.grid.setGround(animal.x + 2, animal.y, GROUND.WATER);

  for (let i = 0; i < 6 * 60 * 60; i++) tick(s);
  assert(!isThirsty(animal), 'six hours later it is still watered');
});

test('an animal fenced away from water still goes thirsty', () => {
  const { s, animal } = farmWithAnimal('cow', 9507);
  s.troughs = {};
  // Penned in on all four sides — a line of fence isn't enough, it would just
  // walk round the end.
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    s.grid.setObject(animal.x + dx, animal.y + dy, OBJ.FENCE);
  }
  s.grid.setGround(animal.x + 2, animal.y, GROUND.WATER);
  animal.water = 1;

  for (let i = 0; i < 600; i++) tick(s);
  assert(isThirsty(animal), 'it cannot drink what it cannot get to');
  assert(s.animals.includes(animal), 'and it is still alive, as ever');
});

test('a river picks its piece from what it connects to', () => {
  const s = farmWithMaterials(9508);
  const ox = 20;
  const oy = 20;
  const lay = (dx, dy) => s.grid.setGround(ox + dx, oy + dy, GROUND.RIVER);
  const at = (dx, dy) => riverPieceAt(s, ox + dx, oy + dy);

  // A vertical run, then a bend east along the bottom.
  for (let i = 0; i < 4; i++) lay(0, i);
  for (let i = 1; i < 4; i++) lay(i, 3);

  assertEqual(at(0, 1).sprite, RIVER.straight, 'the run is a straight');
  assertEqual(at(0, 1).turns, 0, 'unturned, because it runs north-south');
  assertEqual(at(0, 3).sprite, RIVER.NE, 'the bend comes from the north, leaves east');
  assertEqual(at(2, 3).sprite, RIVER.straight, 'the arm is a straight');
  assertEqual(at(2, 3).turns, 1, 'turned a quarter, because it runs east-west');
});

test('a river junction and a lone tile both fall back to open water', () => {
  // Neither has a tile on the sheet, and a pool is a fair reading of both.
  const s = farmWithMaterials(9509);
  const ox = 20;
  const oy = 20;

  assertEqual(riverPieceAt(s, ox, oy).sprite, RIVER.pool, 'nothing connected yet');

  for (const [dx, dy] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
    s.grid.setGround(ox + dx, oy + dy, GROUND.RIVER);
  }
  assertEqual(riverPieceAt(s, ox, oy).sprite, RIVER.pool, 'a crossroads is a pool');
});

test('a river runs into a pond without a seam', () => {
  // The two grounds autotile against each other, or the join would show as a
  // hard edge between them.
  const s = farmWithMaterials(9510);
  const ox = 20;
  const oy = 20;
  s.grid.setGround(ox, oy - 1, GROUND.RIVER);
  s.grid.setGround(ox, oy, GROUND.RIVER);
  s.grid.setGround(ox, oy + 1, GROUND.WATER);

  assertEqual(riverPieceAt(s, ox, oy).sprite, RIVER.straight, 'the river reads as continuing');
  // And the pond counts the river as water on its northern edge.
  const pond = autotileQuadrants(isWaterAt(s), ox, oy + 1);
  assert(pond.tl !== 'innerTL' && pond.tr !== 'innerTR', 'no notch where they meet');
});

test('a pond autotiles like the dirt road, corners and all', () => {
  const s = farmWithMaterials(9511);
  const ox = 20;
  const oy = 20;
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    s.grid.setGround(ox + dx, oy + dy, GROUND.WATER);
  }
  const at = (dx, dy) => autotileQuadrants(isWaterAt(s), ox + dx, oy + dy);

  assertEqual(at(0, 0).tl, 'TL', 'top-left bank');
  assertEqual(at(1, 1), { tl: 'C', tr: 'C', bl: 'C', br: 'C' }, 'open water in the middle');
  assertEqual(at(2, 2).br, 'BR', 'bottom-right bank');

  // Dig an L and the inside of the bend gets a wedge, as the dirt road does.
  const l = farmWithMaterials(9512);
  for (const [dx, dy] of [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]) {
    l.grid.setGround(ox + dx, oy + dy, GROUND.WATER);
  }
  assertEqual(autotileQuadrants(isWaterAt(l), ox + 1, oy + 1).tl, 'innerTL',
    'grass tucked into the bend');
});

test('a half-dug pond has no bare edges and no beach in the middle', () => {
  // The shape that started this: a 3x2 pond with the top-middle tile not yet
  // dug. Every tile around the gap must be banked on every side that touches
  // grass — including the two that have grass on three sides at once, which a
  // nine-slice has no tile for and used to draw as a hard cut.
  const s = farmWithMaterials(9513);
  const ox = 20;
  const oy = 20;
  for (const [dx, dy] of [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]]) {
    s.grid.setGround(ox + dx, oy + dy, GROUND.WATER);
  }
  const at = (dx, dy) => autotileQuadrants(isWaterAt(s), ox + dx, oy + dy);

  assertEqual(at(0, 0), { tl: 'TL', tr: 'TR', bl: 'L', br: 'R' },
    'the arm beside the gap is banked on both sides, not cut off square');
  assertEqual(at(2, 0), { tl: 'TL', tr: 'TR', bl: 'L', br: 'R' }, 'and so is the other one');
});

test('water still to be dug is drawn as part of the pond', () => {
  // Queued but not yet dug: counted as water while working out the banks, so
  // the outline is right from the moment it is ordered. Otherwise the pond
  // grows a fresh set of wrong edges after every tile the farmer finishes.
  const s = farmWithMaterials(9514);
  const ox = 20;
  const oy = 20;
  for (const [dx, dy] of [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]]) {
    s.grid.setGround(ox + dx, oy + dy, GROUND.WATER);
  }
  addTask(s, taskForTile(s, ox + 1, oy, 'build', { buildKind: 'pond' }));

  const planned = pendingWaterTiles(s);
  assert(planned.has(`${ox + 1},${oy}`), 'the ordered tile counts as water-to-be');

  const at = (dx, dy) => autotileQuadrants(isWaterAt(s, planned), ox + dx, oy + dy);
  assertEqual(at(0, 0), { tl: 'TL', tr: 'T', bl: 'L', br: 'C' },
    'the arm now reads as the side of a pond, not a spur');
  assertEqual(at(1, 0), { tl: 'T', tr: 'T', bl: 'C', br: 'C' },
    'and the gap is drawn as the top edge it is about to become');
});

// --- the dirt road ------------------------------------------------------

test('a dirt road costs nothing but the walking, and reverts to grass', () => {
  const s = farmWithMaterials(9300);
  s.inventory = {};                       // empty bag on purpose
  const x = s.farmer.x + 5;
  const y = s.farmer.y + 5;

  assert(canAfford(s, 'dirtRoad').ok, 'earth is free; the cost is the farmer\'s time');
  assert(canPlaceAt(s, 'dirtRoad', x, y), 'it goes on open grass');
  completeBuild(s, { buildKind: 'dirtRoad', x, y });
  assertEqual(s.grid.getGround(x, y), GROUND.DIRT, 'and lays bare earth');

  assert(!canPlaceAt(s, 'dirtRoad', x, y), 'laying it twice is a no-op, not a double charge');
  assertEqual(structureAt(s, x, y).kind, 'dirtRoad', 'the clear tool can find it again');
  assert(demolish(s, x, y).ok, 'and take it up');
  assertEqual(s.grid.getGround(x, y), GROUND.GRASS, 'leaving grass, not a scar');
});

test('a dirt road is not the same thing as the stone road', () => {
  // Two separate buildables sharing one tool; mixing their ground ids up would
  // make demolishing one take up the other.
  assert(buildDef('road').ground !== buildDef('dirtRoad').ground, 'different ground');
  assertEqual(kindForGround(GROUND.DIRT), 'dirtRoad', 'earth belongs to the dirt road');
  assertEqual(kindForGround(GROUND.ROAD), 'road', 'and cobbles to the stone one');
});

test('a dirt road draws its edges and corners from the right pieces', () => {
  // A nine-slice is easy to get subtly wrong, and wrong here means a farm full
  // of hard square edges. Assert the piece each quarter of each tile comes from.
  const s = farmWithMaterials(9301);
  const ox = 20;
  const oy = 20;
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
    s.grid.setGround(ox + dx, oy + dy, GROUND.DIRT);
  }
  const at = (dx, dy) => autotileQuadrants(isDirt(s), ox + dx, oy + dy);

  assertEqual(at(0, 0), { tl: 'TL', tr: 'T', bl: 'L', br: 'C' }, 'top-left tile');
  assertEqual(at(1, 0), { tl: 'T', tr: 'T', bl: 'C', br: 'C' }, 'top edge');
  assertEqual(at(2, 0), { tl: 'T', tr: 'TR', bl: 'C', br: 'R' }, 'top-right tile');
  assertEqual(at(1, 1), { tl: 'C', tr: 'C', bl: 'C', br: 'C' }, 'the middle is plain earth');
  assertEqual(at(0, 2), { tl: 'L', tr: 'C', bl: 'BL', br: 'B' }, 'bottom-left tile');
  assertEqual(at(2, 2), { tl: 'C', tr: 'R', bl: 'B', br: 'BR' }, 'bottom-right tile');
});

test('the inside of a bend gets a grass wedge, not plain earth', () => {
  // This is what the sheet's four extra pieces exist for. Without them the
  // turn draws as solid earth with a square notch of grass sitting in it.
  const ox = 20;
  const oy = 20;
  const around = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]];

  const bend = (missing) => {
    const s = farmWithMaterials(9302);
    for (const [dx, dy] of around) {
      if (dx === missing[0] && dy === missing[1]) continue;
      s.grid.setGround(ox + dx, oy + dy, GROUND.DIRT);
    }
    return autotileQuadrants(isDirt(s), ox + 1, oy + 1);
  };

  assertEqual(bend([0, 0]).tl, 'innerTL', 'grass tucked into the top-left of the bend');
  assertEqual(bend([2, 0]).tr, 'innerTR', 'top-right');
  assertEqual(bend([0, 2]).bl, 'innerBL', 'bottom-left');
  assertEqual(bend([2, 2]).br, 'innerBR', 'bottom-right');
  assertEqual(bend([0, 0]).br, 'C', 'and the far side of the tile is untouched');
});

test('a crossroads gets all four wedges, not one of them', () => {
  // Every diagonal is grass here. Picking a single tile for the cell could
  // only ever get one of the four corners right.
  const s = farmWithMaterials(9303);
  const ox = 20;
  const oy = 20;
  for (let i = 0; i < 5; i++) {
    s.grid.setGround(ox + i, oy + 2, GROUND.DIRT);
    s.grid.setGround(ox + 2, oy + i, GROUND.DIRT);
  }
  assertEqual(autotileQuadrants(isDirt(s), ox + 2, oy + 2),
    { tl: 'innerTL', tr: 'innerTR', bl: 'innerBL', br: 'innerBR' },
    'a wedge in every corner');
});

test('a dirt road still to be laid is drawn as part of the path', () => {
  // Same treatment as water: the ordered tiles count while the edges are
  // worked out, so a path has the shape it is going to be rather than growing
  // a new end cap after every tile the farmer finishes.
  const s = farmWithMaterials(9307);
  const ox = 20;
  const oy = 20;
  for (let i = 0; i < 3; i++) s.grid.setGround(ox + i, oy, GROUND.DIRT);
  addTask(s, taskForTile(s, ox + 3, oy, 'build', { buildKind: 'dirtRoad' }));

  const planned = pendingGroundTiles(s);
  assertEqual(planned.get(`${ox + 3},${oy}`), GROUND.DIRT, 'the ordered tile knows what it will be');

  const plannedDirt = new Set([...planned].filter(([, g]) => g === GROUND.DIRT).map(([k]) => k));
  const laid = autotileQuadrants(isDirt(s), ox + 2, oy);
  const withPlan = autotileQuadrants(isDirt(s, plannedDirt), ox + 2, oy);

  assertEqual(laid.tr, 'TR', 'on its own the path ends in a cap');
  assertEqual(withPlan.tr, 'T', 'but with the rest ordered it reads as carrying on');
});

test('a pending build of something that is not ground is ignored', () => {
  // Only ground buildables have a preview; a barn is drawn by its own record.
  const s = farmWithMaterials(9308);
  addTask(s, taskForTile(s, 20, 20, 'build', { buildKind: 'barn' }));
  assertEqual(pendingGroundTiles(s).size, 0, 'nothing to preview');
});

test('a one-tile-wide arm is banked on both sides', () => {
  // The case a nine-slice cannot express: grass on three sides at once. It
  // used to fall back to a straight edge and leave two sides of the tile as
  // bare fill butting into grass — the hard cut at the end of every path.
  const s = farmWithMaterials(9304);
  const ox = 20;
  const oy = 20;
  s.grid.setGround(ox, oy, GROUND.DIRT);          // the tip
  s.grid.setGround(ox, oy + 1, GROUND.DIRT);      // ...of a vertical arm

  assertEqual(autotileQuadrants(isDirt(s), ox, oy),
    { tl: 'TL', tr: 'TR', bl: 'L', br: 'R' },
    'capped on top, banked left and right');
});

test('a single lonely tile is banked on all four sides', () => {
  const s = farmWithMaterials(9305);
  s.grid.setGround(20, 20, GROUND.DIRT);
  assertEqual(autotileQuadrants(isDirt(s), 20, 20),
    { tl: 'TL', tr: 'TR', bl: 'BL', br: 'BR' }, 'a tile on its own is all corners');
});

test('a solid field needs no wedges at all', () => {
  const s = farmWithMaterials(9306);
  for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 5; dx++) {
    s.grid.setGround(20 + dx, 20 + dy, GROUND.DIRT);
  }
  assertEqual(autotileQuadrants(isDirt(s), 22, 22),
    { tl: 'C', tr: 'C', bl: 'C', br: 'C' }, 'nothing to tuck in');
});

// --- mushrooms ----------------------------------------------------------

test('the sheet is fully catalogued: every kind in every colour', () => {
  const kinds = Object.keys(SPECIES).length;
  const expected = kinds * COLOURS_PER_SPECIES;
  assertEqual(MUSHROOMS.length, expected, `${expected} mushrooms in the catalogue`);
  assertEqual(new Set(MUSHROOMS.map((m) => m.sprite)).size, expected, 'each with its own sprite');
  assertEqual(new Set(MUSHROOMS.map((m) => m.id)).size, expected, 'and its own name');
  for (const [species, def] of Object.entries(SPECIES)) {
    assertEqual(MUSHROOMS.filter((m) => m.species === species).length, COLOURS_PER_SPECIES,
      `${species} should have ${COLOURS_PER_SPECIES} colours`);
    assert(ITEMS[def.item], `${species} needs somewhere to go in the bag`);
    assert(def.sell > 0, `${species} needs to be worth something`);
  }
});

test('the catalogue matches the sheet on disk', () => {
  // The sprites are indices into one long row, and the sheet is art that gets
  // replaced from outside the code. A mushroom pointing past the end of it
  // draws nothing at all, and nothing else here would notice.
  const { w, h } = pngSize('assets/flora/mushrooms.png');
  assertEqual(h, TILE, 'the sheet is a single row');
  assertEqual(w % TILE, 0, 'a whole number of sprites wide');
  assertEqual(w / TILE, MUSHROOMS.length, 'with exactly as many sprites as there are mushrooms');
  for (const m of MUSHROOMS) {
    assert(m.sprite >= 0 && m.sprite < w / TILE, `${m.id} points at a sprite that exists`);
  }
});

test('the rainbow one is the rare find', () => {
  // It is the fifth colour of every kind and it looks like a prize, so it must
  // not turn up as often as the other four. Rolled rather than reasoned: the
  // weights and the roll have to agree.
  const s = { rng: makeRng(4242) };
  let rainbows = 0;
  const rolls = 4000;
  for (let i = 0; i < rolls; i++) if (isRainbow(rollColour(s, 'button'))) rainbows++;
  const rate = rainbows / rolls;
  assert(rate > 0.02 && rate < 0.06, `about one in twenty-five, got one in ${Math.round(1 / rate)}`);
});

test('adding colours did not rename anything already found', () => {
  // A journal entry is keyed by colour and species. Reordering the colours
  // would quietly rename every mushroom anybody has ever collected, so the
  // four that were always there keep their ids and their order.
  for (const id of ['tan_button', 'red_toadstool', 'umber_bolete', 'ash_morel']) {
    assert(MUSHROOMS_BY_ID[id], `${id} is still in the catalogue`);
  }
  const toadstools = MUSHROOMS.filter((m) => m.species === 'toadstool').map((m) => m.id);
  assertEqual(toadstools.slice(0, 4),
    ['red_toadstool', 'green_toadstool', 'pink_toadstool', 'navy_toadstool'],
    'in the order they have always been in');

  // Rainbow is *last*, whatever the count — checked by position from the end
  // rather than a fixed index. This assertion used to read `toadstools[4]`,
  // which was the same thing only while there were five colours, and broke the
  // moment three more were added before it.
  assertEqual(toadstools[toadstools.length - 1], 'rainbow_toadstool', 'and rainbow last');
  for (const species of Object.keys(SPECIES)) {
    const ids = MUSHROOMS.filter((m) => m.species === species).map((m) => m.id);
    assertEqual(ids.length, COLOURS_PER_SPECIES, `${species} has every colour`);
    assert(isRainbow(ids[ids.length - 1]), `${species}'s rainbow is last`);
    assert(!ids.slice(0, -1).some(isRainbow), `${species} has only the one rainbow`);
  }

  // Every id unique: the ids are built from the colour words, so naming the new
  // green "Green" would have collided with the toadstool that is already Green
  // and quietly merged two journal entries into one.
  const ids = MUSHROOMS.map((m) => m.id);
  assertEqual(new Set(ids).size, ids.length, 'no two mushrooms share an id');
});

test('a farm that found mushrooms before the new colours still has them', () => {
  // The thing that makes this safe: a save stores the *id*, never the sprite
  // index. Widening the sheet re-points every existing id at its new column on
  // load, so nothing already found is renamed, lost, or turned into a
  // different mushroom.
  const s = farmWithMaterials(9450);
  s.mushrooms = {};
  s.journal = {};

  // Exactly what an older save holds: ids from before the new colours existed.
  const known = ['red_toadstool', 'rainbow_toadstool', 'tan_button', 'ash_morel'];
  known.forEach((id, i) => { s.journal[id] = i + 1; });
  sprout(s, s.farmer.x + 2, s.farmer.y, 'rainbow_toadstool');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  for (const id of known) {
    assert(mushroomDef(id), `${id} still exists`);
    assertEqual(back.journal[id], known.indexOf(id) + 1, `${id} kept its count`);
  }
  const standing = mushroomAt(back, s.farmer.x + 2, s.farmer.y);
  assertEqual(standing.id, 'rainbow_toadstool', 'the one in the ground is unchanged');

  // And it points at the rainbow column of the wider sheet, not the old one.
  // Derived rather than pinned: this read `sprite 7` while there were eight
  // colours, and would have read 4 before that — the number is the layout's,
  // and the thing worth asserting is that the id follows it.
  const toadstool = SPECIES.toadstool.sprites;
  assertEqual(standing.sprite, toadstool[toadstool.length - 1], 'the last column of its block');
  assertEqual(standing.sprite, COLOURS_PER_SPECIES - 1,
    'toadstools come first on the sheet, so its rainbow is the last of the first block');
});

test('the generated colours on the sheet are exactly the ones in the table', () => {
  // The generated columns are built by a tool from GENERATED_COLOURS, and the
  // two can drift: change a colour in the table and forget to rerun the tool,
  // and the journal names one colour while the farm draws another. So read the
  // sheet back and hold every generated sprite to being its kind's Lime sprite
  // with exactly the two cap colours swapped — same outline, same stem, same
  // spots, same transparency, pixel for pixel.
  const sheet = decodePng('assets/flora/mushrooms.png');
  const per = COLOURS_PER_SPECIES;
  const kinds = Object.keys(SPECIES).length;
  const px = (col, x, y) => {
    const i = (y * sheet.width + col * TILE + x) * 4;
    return [sheet.rgba[i], sheet.rgba[i + 1], sheet.rgba[i + 2], sheet.rgba[i + 3]];
  };
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

  for (let k = 0; k < kinds; k++) {
    const lime = k * per + LIME_COLUMN;
    GENERATED_COLOURS.forEach((colour, i) => {
      const col = k * per + DRAWN + i;
      let cap = 0;
      for (let y = 0; y < TILE; y++) {
        for (let x = 0; x < TILE; x++) {
          const want = px(lime, x, y);
          const got = px(col, x, y);
          assertEqual(got[3], want[3], `${colour.name} in block ${k} keeps Lime's shape at ${x},${y}`);
          if (!want[3]) continue;
          if (eq(want, LIME.base)) { cap++; assert(eq(got, colour.base), `${colour.name} base at ${x},${y}`); }
          else if (eq(want, LIME.shade)) { cap++; assert(eq(got, colour.shade), `${colour.name} shade at ${x},${y}`); }
          else assert(eq(got, want), `${colour.name} leaves the outline and stem alone at ${x},${y}`);
        }
      }
      assert(cap > 0, `${colour.name} in block ${k} has a cap at all`);
    });
  }
});

test('the colour tool is safe to run again, on either shape of sheet', () => {
  // Run on its own output, it must give back the same bytes — or every rerun
  // would shift something. And run on the hand-drawn eight-to-a-kind layout it
  // was first given, it must produce the sheet that is on disk now: which is
  // what lets the artist edit in Aseprite, export either shape, and rerun.
  const sheet = decodePng('assets/flora/mushrooms.png');
  const again = expandSheet(sheet);
  assertEqual(again.width, sheet.width, 'same width');
  assert(Buffer.from(sheet.rgba).equals(again.rgba), 'and identical pixels');

  // Rebuild the earlier layouts from the hand-drawn kinds alone: the original
  // eight to a kind (seven drawn columns and the rainbow), and the fourteen to
  // a kind this tool wrote before there were generated kinds. Either must grow
  // back into the whole sheet, generated kinds and all.
  const per = COLOURS_PER_SPECIES;
  const layout = (cols) => {
    const w = DRAWN_KINDS * cols.length * TILE;
    const out = Buffer.alloc(w * TILE * 4);
    for (let k = 0; k < DRAWN_KINDS; k++) {
      cols.forEach((c, j) => {
        const from = k * per + c;
        const to = k * cols.length + j;
        for (let y = 0; y < TILE; y++) {
          const si = (y * sheet.width + from * TILE) * 4;
          Buffer.from(sheet.rgba).copy(out, (y * w + to * TILE) * 4, si, si + TILE * 4);
        }
      });
    }
    return { width: w, height: TILE, rgba: out };
  };
  const narrow = layout([...Array(DRAWN).keys(), per - 1]);
  assert(Buffer.from(sheet.rgba).equals(expandSheet(narrow).rgba), 'the hand-drawn sheet expands to this one');
  const before = layout([...Array(per).keys()]);
  assertEqual(before.width / TILE, 98, 'the sheet as it was before the generated kinds');
  assert(Buffer.from(sheet.rgba).equals(expandSheet(before).rgba), 'and so does the sheet before the new kinds');
});

test('the generated mushroom kinds on the sheet are exactly their designs', () => {
  // Same guard as the generated colours: the grids in tools/mushroom-kinds.mjs
  // are the source, and a grid edited without rerunning the tool would leave
  // the farm drawing the old shape. Every colour of every generated kind,
  // pixel for pixel.
  const sheet = decodePng('assets/flora/mushrooms.png');
  for (const kind of GENERATED_KINDS) {
    const sprites = buildKind(kind, SHROOM_COLOURS[kind]);
    MUSHROOMS.filter((m) => m.species === kind).forEach((m, c) => {
      for (let y = 0; y < TILE; y++) {
        const si = (y * sheet.width + m.sprite * TILE) * 4;
        const row = Buffer.from(sheet.rgba.subarray(si, si + TILE * 4));
        assert(row.equals(sprites[c].subarray(y * TILE * 4, (y + 1) * TILE * 4)),
          `${m.id} row ${y} matches its design`);
      }
    });
  }
});

test('the generated kinds come after the drawn ones, and are all drawn', () => {
  // A generated kind slotted in among the hand-drawn ones would shift every
  // drawn column after it, and the tool would then read the wrong block as
  // that kind's Lime. Sprite indices follow SHEET_ORDER, so no save would
  // break — but the art would.
  assertEqual(DRAWN_KINDS, 7, 'the artist drew seven');
  assertEqual(GENERATED_KINDS.length, Object.keys(MUSHROOM_DESIGNS).length, 'every design is on the sheet');
  for (const kind of GENERATED_KINDS) assert(SPECIES[kind], `${kind} is a kind the farm grows`);
});

test('a generated mushroom keeps its outline on the sprite', () => {
  // The outline is grown two pixels out from the design, so anything coloured
  // within two of the edge loses its outline off the side of the sprite.
  for (const [kind, rows] of Object.entries(MUSHROOM_DESIGNS)) {
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      assert(x >= 2 && x <= 13 && y >= 2 && y <= 13, `${kind} has colour at ${x},${y}, too near the edge`);
    }));
  }
});

test('the generated rainbows are rainbows', () => {
  // The rainbow is laid across each cap in diagonal bands sized to the cap,
  // so a small cap must still get most of the spectrum rather than two stripes.
  const key = (rgb) => rgb.join(',');
  const spectrum = new Set(MUSHROOM_RAINBOW.map(key));
  for (const kind of GENERATED_KINDS) {
    const sprite = buildKind(kind, ['Rainbow'])[0];
    const seen = new Set();
    for (let i = 0; i < sprite.length; i += 4) {
      const k = key([sprite[i], sprite[i + 1], sprite[i + 2]]);
      if (sprite[i + 3] && spectrum.has(k)) seen.add(k);
    }
    assertEqual(seen.size, MUSHROOM_RAINBOW.length, `${kind}'s rainbow has every colour`);
  }
  // And the cap colours of the drawn names are the drawn ones: Lime is the
  // template the colour tool swaps from, so the two tables must agree.
  assertEqual(MUSHROOM_CAPS.Lime.base, LIME.base, 'Lime base');
  assertEqual(MUSHROOM_CAPS.Lime.shade, LIME.shade, 'Lime shade');
});

test('the rainbow stays one find in twenty-five however many colours there are', () => {
  // Derived, not tuned: with n ordinary colours at 24 each, a rainbow weighing
  // n is exactly 1/25. Checked as arithmetic here; the rolled test above checks
  // the roll agrees.
  const n = COLOURS_PER_SPECIES - 1;
  const share = COLOUR_WEIGHT.rainbow / (COLOUR_WEIGHT.ordinary * n + COLOUR_WEIGHT.rainbow);
  assertEqual(share, 1 / 25, `rainbow weight ${COLOUR_WEIGHT.rainbow} against ${n} ordinary`);
});

test('no generated colour repeats a name a kind already uses', () => {
  // Ids are built from the colour word, so a generated "Pink" would have
  // collided with the toadstool and morel that are already Pink and merged two
  // journal entries into one. The unique-id test catches the result; this says
  // which colour did it.
  for (const species of Object.keys(SPECIES)) {
    const names = MUSHROOMS.filter((m) => m.species === species).map((m) => m.id.split('_')[0]);
    assertEqual(new Set(names).size, names.length, `${species} has no colour twice`);
  }
});

test('the journal css agrees with how many mushrooms there are', () => {
  // The journal draws its art by sliding one background image, so the CSS has
  // to name the *whole* sheet's width. Add a colour and that number is wrong,
  // and nothing complains — every entry just quietly shows a slice of the
  // neighbouring mushroom. It said 1680px (35 sprites) when the sheet grew to
  // 56, which is precisely the failure this guards.
  const css = readFileSync('css/style.css', 'utf8');
  const cell = 48;
  const match = css.match(/\.shroom-art\s*\{[^}]*background-size:\s*(\d+)px\s+(\d+)px/);
  assert(match, 'the journal art still sets a background-size');
  assertEqual(+match[1], MUSHROOMS.length * cell, 'sheet width matches the mushroom count');
  assertEqual(+match[2], cell, 'and one row tall');
});

test('the mushroom sheet has a column for every mushroom', () => {
  // Art and data drift apart silently: an id whose sprite runs off the end of
  // the sheet draws nothing at all, and there is no canvas here to notice.
  const { w, h } = pngSize('assets/flora/mushrooms.png');
  assertEqual(h, TILE, 'the sheet is one row tall');
  const columns = w / TILE;
  assertEqual(columns, Object.keys(SPECIES).length * COLOURS_PER_SPECIES,
    'a column for every kind in every colour');
  for (const m of MUSHROOMS) {
    assert(m.sprite >= 0 && m.sprite < columns,
      `${m.id} wants column ${m.sprite}, the sheet has ${columns}`);
  }
});

test('a new farm has mushrooms already up, near the farmhouse', () => {
  // Otherwise the first one appears somewhere on 1,600 tiles at some point in
  // the first hour, which is a poor way to discover the game has foraging.
  const s = newGameRaw(9100);
  const keys = Object.keys(s.mushrooms);
  assert(keys.length >= 1, 'at least one is waiting to be found');

  for (const key of keys) {
    const [x, y] = key.split(',').map(Number);
    const away = Math.max(Math.abs(x - s.farmer.x), Math.abs(y - s.farmer.y));
    assert(away <= 6, `${key} is ${away} tiles off — it should be in plain sight`);
    assertEqual(s.grid.getObject(x, y), OBJ.MUSHROOM, 'and drawn on the grid');
    assert(mushroomAt(s, x, y), 'and knows which mushroom it is');
  }
});

test('rarer mushrooms are worth more', () => {
  const byWeight = Object.values(SPECIES).slice().sort((a, b) => b.weight - a.weight);
  for (let i = 1; i < byWeight.length; i++) {
    assert(byWeight[i].sell > byWeight[i - 1].sell,
      `${byWeight[i].name} is rarer than ${byWeight[i - 1].name}, so it must pay better`);
  }
});

test('the cap limits how many stand, not how fast they come', () => {
  // The reason it was safe to raise it. A farm sitting at its cap looks stalled
  // because it is — but picking one starts it again immediately, so somebody
  // who forages is never slowed down by the ceiling however low it is set.
  // Guard against a future "optimisation" that skips the spawner once the farm
  // has ever been full.
  const s = weedableFarm(9002);
  const cap = Math.max(1, Math.floor(s.grid.owned.size * PLOT * PLOT * MUSHROOM_MAX_FRACTION));

  for (let i = 0; i < MUSHROOM_INTERVAL * (cap + 20); i++) tick(s);
  assertEqual(Object.keys(s.mushrooms).length, cap, 'the farm fills to its cap and stops');

  // Pick the lot, then carry on: they come back at the usual rate.
  for (const key of Object.keys(s.mushrooms)) {
    const comma = key.indexOf(',');
    forage(s, +key.slice(0, comma), +key.slice(comma + 1));
  }
  assertEqual(Object.keys(s.mushrooms).length, 0, 'an empty farm');

  for (let i = 0; i < MUSHROOM_INTERVAL * 10; i++) tick(s);
  assert(Object.keys(s.mushrooms).length > 0, 'and they start again straight away');
});

test('mushrooms come up on open grass, and are capped', () => {
  const s = weedableFarm(9001);
  const seeded = Object.keys(s.mushrooms).length;   // the starting few

  for (let i = 0; i < 24 * 60 * 60; i++) tick(s);

  const cap = Math.max(1, Math.floor(s.grid.owned.size * PLOT * PLOT * MUSHROOM_MAX_FRACTION));
  const grown = Object.keys(s.mushrooms).length;
  assert(grown > seeded, 'a day should turn up more than the farm started with');
  assert(grown <= cap, `${grown} mushrooms against a cap of ${cap}`);

  // Every one has a tile marked for it, or the renderer would draw nothing.
  for (const key of Object.keys(s.mushrooms)) {
    const [x, y] = key.split(',').map(Number);
    assertEqual(s.grid.getObject(x, y), OBJ.MUSHROOM, `${key} is marked on the grid`);
    assert(s.grid.isOwned(x, y), 'and is on land you own');
  }
});

test('mushrooms never take a bed, a crop or an occupied tile', () => {
  const s = weedableFarm(9002);
  const x = s.farmer.x + 2;
  const y = s.farmer.y - 4;

  s.grid.setGround(x, y, GROUND.TILLED);
  assert(!canSproutShroom(s, x, y), 'not on a bed');

  s.grid.setGround(x, y, GROUND.GRASS);
  s.grid.setObject(x, y, OBJ.WEED);
  assert(!canSproutShroom(s, x, y), 'not where a weed already is');

  s.grid.setObject(x, y, OBJ.NONE);
  assert(canSproutShroom(s, x, y), 'but open grass, yes');
});

test('picking a mushroom banks it and writes it into the journal', () => {
  const s = weedableFarm(9003);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  sprout(s, x, y, 'red_toadstool');

  // The clear tool is what picks it up, like anything else lying about.
  const spec = taskForTile(s, x, y, 'clear');
  assertEqual(spec.type, 'forage', 'the clear tool offers to pick it');
  assertEqual(spec.detail, 'Red toadstool', 'and says which one it is');

  const gained = forage(s, x, y);
  assertEqual(gained, { mushroom_toadstool: 1 }, 'a toadstool goes in the bag');
  assertEqual(countItem(s, 'mushroom_toadstool'), 1, 'as its species, not its colour');
  assertEqual(journalCount(s, 'red_toadstool'), 1, 'the journal remembers the colour');
  assertEqual(s.grid.getObject(x, y), OBJ.NONE, 'and the tile is clear again');
  assertEqual(s.mushrooms[`${x},${y}`], undefined, 'with nothing left behind');
});

test('selling mushrooms never erases what you found', () => {
  // The journal is a record of finds, not a view of the bag. Cashing in a
  // collection you spent a week building would be a rotten thing to do.
  const s = weedableFarm(9004);
  sprout(s, s.farmer.x + 1, s.farmer.y, 'ash_morel');
  forage(s, s.farmer.x + 1, s.farmer.y);

  sellAll(s, 'mushroom_morel');
  assertEqual(countItem(s, 'mushroom_morel'), 0, 'sold');
  assertEqual(journalCount(s, 'ash_morel'), 1, 'still found');
  assertEqual(journalFound(s), 1, 'and still counted in the journal');
});

test('the journal counts finds, not what you are carrying', () => {
  const s = weedableFarm(9005);
  for (let i = 0; i < 3; i++) {
    sprout(s, s.farmer.x + 1, s.farmer.y, 'blue_button');
    forage(s, s.farmer.x + 1, s.farmer.y);
  }
  assertEqual(journalCount(s, 'blue_button'), 3, 'three of that colour picked');
  assertEqual(journalFound(s), 1, 'but only one kind discovered');

  const rows = journalRows(s);
  assertEqual(rows.length, MUSHROOMS.length, 'the journal lists every kind, found or not');
  assertEqual(rows.filter((r) => r.found === 0).length, MUSHROOMS.length - 1,
    'the rest are still out there');
});

test('mushrooms and the journal survive a save round trip', () => {
  const s = weedableFarm(9006);
  sprout(s, s.farmer.x + 1, s.farmer.y, 'orange_bolete');
  sprout(s, s.farmer.x + 2, s.farmer.y, 'pink_morel');
  forage(s, s.farmer.x + 1, s.farmer.y);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.journal, s.journal, 'the journal is part of the farm');
  assertEqual(back.mushrooms, s.mushrooms, 'and so is what is still growing');
  // The one still standing must be the same one, not a fresh roll.
  assertEqual(mushroomAt(back, s.farmer.x + 2, s.farmer.y).id, 'pink_morel',
    'a find stays the find it was');
});

test('foraging replays identically, so catching up finds the same mushrooms', () => {
  const a = weedableFarm(9007);
  const b = weedableFarm(9007);
  for (let i = 0; i < 6 * 60 * 60; i++) { tick(a); tick(b); }
  assertEqual(serialize(b), serialize(a), 'two identical farms must stay identical');
  assert(Object.keys(a.mushrooms).length > 0, 'and that run should have grown some');
});

test('common mushrooms turn up far more often than rare ones', () => {
  const s = weedableFarm(9008);
  const rolled = {};
  for (let i = 0; i < 4000; i++) {
    const id = rollSpecies(s);
    const sp = MUSHROOMS_BY_ID[id].species;
    rolled[sp] = (rolled[sp] || 0) + 1;
  }
  assert(rolled.button > rolled.toadstool, 'buttons beat toadstools');
  assert(rolled.toadstool > rolled.bolete, 'toadstools beat boletes');
  assert(rolled.bolete > (rolled.morel || 0), 'and a morel is a genuine find');
  assert((rolled.morel || 0) > 0, 'though one does turn up eventually');
});

// --- weeds regrowing ----------------------------------------------------

/** A farm with one plot, cleared of everything, so weeds are the only variable. */
function weedableFarm(seed = 7000) {
  const s = newGameRaw(seed);
  s.grid.objects.fill(OBJ.NONE);
  // The object grid and state.mushrooms have to agree: clearing the grid alone
  // would leave mushrooms recorded on tiles that no longer show one.
  s.mushrooms = {};
  s.buildings = [];
  // newGame stamps Date.now(), so two farms built either side of a millisecond
  // boundary aren't identical. Pin it, the way twinGames does.
  s.lastTickTime = 0;
  return s;
}

test('weeds come back on cleared land', () => {
  const s = weedableFarm(7001);
  assertEqual(countWeeds(s), 0, 'starts clear');

  for (let i = 0; i < WEED_INTERVAL * 3 + 1; i++) tick(s);
  assert(countWeeds(s) > 0, 'a tidied farm does not stay tidy forever');
});

test('weeds stop at a fraction of the land, however long you are away', () => {
  // The property that makes this safe to leave running: a week away must not
  // bury the farm. Whatever the elapsed time, the worst case is the same.
  const s = weedableFarm(7002);
  const cap = Math.floor(s.grid.owned.size * PLOT * PLOT * WEED_MAX_FRACTION);

  for (let i = 0; i < 7 * 24 * 60 * 60; i++) tick(s);

  const weeds = countWeeds(s);
  assert(weeds <= cap, `a week away left ${weeds} weeds, cap is ${cap}`);
  assert(weeds >= cap - 1, `and it should reach the cap, not stall at ${weeds}`);
});

test('owning more land means more weeds to keep down', () => {
  const small = weedableFarm(7003);
  const big = weedableFarm(7003);
  const { px, py } = plotOfTile(big.farmer.x, big.farmer.y);
  big.money = 100000;
  buyPlot(big, px + 1, py);
  buyPlot(big, px - 1, py);
  for (let i = big.grid.w * 0; i < 1; i++) big.grid.objects.fill(OBJ.NONE);

  for (let i = 0; i < 24 * 60 * 60; i++) { tick(small); tick(big); }

  assert(countWeeds(big) > countWeeds(small),
    'upkeep should scale with the farm, not stay fixed');
});

test('weeds never sprout on beds, crops, roads or anything already there', () => {
  const s = weedableFarm(7004);
  const { x, y } = { x: s.farmer.x + 2, y: s.farmer.y - 4 };

  s.grid.setGround(x, y, GROUND.TILLED);
  assert(!canSprout(s, x, y), 'not on a bed');

  s.grid.setGround(x, y, GROUND.GRASS);
  plantCrop(s, x, y, 'carrot');
  assert(!canSprout(s, x, y), 'not on a crop');
  delete s.crops[`${x},${y}`];

  s.grid.setGround(x, y, GROUND.ROAD);
  assert(!canSprout(s, x, y), 'not on a road');

  s.grid.setGround(x, y, GROUND.GRASS);
  s.grid.setObject(x, y, OBJ.ROCK);
  assert(!canSprout(s, x, y), 'not on top of a rock');

  s.grid.setObject(x, y, OBJ.NONE);
  assert(canSprout(s, x, y), 'but plain grass, yes');

  assert(!canSprout(s, s.farmer.x, s.farmer.y), 'and never underfoot');
});

test('weeds never sprout on land you do not own', () => {
  const s = weedableFarm(7005);
  const { px, py } = plotOfTile(s.farmer.x, s.farmer.y);
  const outside = plotBounds(px, py).x0 - 1;
  assert(!canSprout(s, outside, s.farmer.y), 'the neighbour keeps his own weeds');

  // A long run must not touch it either.
  for (let i = 0; i < 24 * 60 * 60; i++) tick(s);
  assertEqual(s.grid.getObject(outside, s.farmer.y), OBJ.NONE, 'still clear over there');
});

test('weed regrowth is deterministic, so catching up twice agrees', () => {
  // The whole offline design rests on this: replaying the same elapsed time
  // must produce the same farm, weeds included.
  const a = weedableFarm(7006);
  const b = weedableFarm(7006);
  for (let i = 0; i < WEED_INTERVAL * 40; i++) { tick(a); tick(b); }
  assertEqual(serialize(b), serialize(a), 'two identical farms must stay identical');
});

test('a weed that grows while you are away is counted for the summary', () => {
  const s = weedableFarm(7007);
  suspend();
  startTally();
  for (let i = 0; i < WEED_INTERVAL * 3 + 1; i++) tick(s);
  const tally = stopTally();
  resume();

  assert((tally.counts['weed:grown'] || 0) > 0, 'the summary can say weeds sprang up');
});

test('clearing a weed makes room for another', () => {
  // Regrowth replaces what you clear rather than piling on top of it, which is
  // what keeps the chore constant instead of compounding.
  const s = weedableFarm(7008);
  for (let i = 0; i < 24 * 60 * 60; i++) tick(s);
  const atCap = countWeeds(s);

  // Pull one by hand, as the farmer would.
  outer: for (let y = 0; y < s.grid.h; y++) {
    for (let x = 0; x < s.grid.w; x++) {
      if (s.grid.getObject(x, y) === OBJ.WEED && s.grid.isOwned(x, y)) {
        s.grid.setObject(x, y, OBJ.NONE);
        break outer;
      }
    }
  }
  assertEqual(countWeeds(s), atCap - 1, 'one fewer for now');

  for (let i = 0; i < WEED_INTERVAL * 8; i++) tick(s);
  assertEqual(countWeeds(s), atCap, 'and it grows back');
});

// --- land ---------------------------------------------------------------

test('a new farm owns exactly one plot, and the whole farmstead is inside it', () => {
  const s = newGameRaw(6100);
  assertEqual(s.grid.owned.size, 1, 'one plot to start');

  const { px, py } = plotOfTile(s.farmer.x, s.farmer.y);
  const b = plotBounds(px, py);
  assert(s.grid.owned.has(plotIndex(px, py, s.grid.w)), 'the plot you stand in');

  // The barn is five rows tall as drawn: three of overhanging roof above two of
  // body. All of it has to sit inside owned land or the roof renders dimmed.
  const barn = s.buildings[0];
  assert(barn, 'a new farm has its barn');
  assert(barn.y - 3 >= b.y0, `barn roof starts at ${barn.y - 3}, plot at ${b.y0}`);
  assert(barn.y + 1 < b.y1, 'barn body ends inside the plot');
  assert(barn.x >= b.x0 && barn.x + 2 < b.x1, 'barn fits across the plot');
});

test('nothing can be queued on land you do not own', () => {
  const s = newGameRaw(6101);
  const { px, py } = plotOfTile(s.farmer.x, s.farmer.y);
  const outside = { x: plotBounds(px, py).x0 - 1, y: s.farmer.y };
  assert(!s.grid.isOwned(outside.x, outside.y), 'the test tile is off the farm');

  // A tree just over the line is still a tree; it just isn't the player's.
  s.grid.setObject(outside.x, outside.y, OBJ.TREE);
  assertEqual(taskForTile(s, outside.x, outside.y, 'chop'), null, 'no chopping it');
  assertEqual(taskForTile(s, outside.x, outside.y, 'auto'), null, 'nor by the auto tool');
  assert(!canPlaceAt(s, 'fence', outside.x, outside.y), 'nothing built on it either');
});

test('the farmer and the animals both stop at the boundary', () => {
  const s = newGameRaw(6102);
  const { px, py } = plotOfTile(s.farmer.x, s.farmer.y);
  const b = plotBounds(px, py);
  s.grid.objects.fill(OBJ.NONE);

  assert(s.grid.isWalkable(b.x0, s.farmer.y, 'farmer'), 'inside is walkable');
  assert(!s.grid.isWalkable(b.x0 - 1, s.farmer.y, 'farmer'), 'the farmer stays in');
  assert(!s.grid.isWalkable(b.x0 - 1, s.farmer.y, 'animal'), 'and so do the animals');

  // Pathfinding must not route through unowned land to save a step.
  const path = findPath(s.grid, { x: b.x0, y: b.y0 }, { x: b.x1 - 1, y: b.y1 - 1 });
  assert(path, 'a path across your own land exists');
  assert(path.every((t) => s.grid.isOwned(t.x, t.y)), 'and never leaves it');
});

test('land is bought a plot at a time, and only next to what you own', () => {
  const s = newGameRaw(6103);
  const { px, py } = plotOfTile(s.farmer.x, s.farmer.y);
  s.money = 100000;

  assert(!canBuyPlot(s, px, py).ok, 'not the plot you already own');
  assert(!canBuyPlot(s, px + 1, py - 1).ok, 'not a corner, which only touches diagonally');
  assert(!canBuyPlot(s, px + 1, py + 1).ok, 'not diagonally — corners do not touch');
  assert(canBuyPlot(s, px + 1, py).ok, 'the plot next door, yes');

  const price = nextLandPrice(s);
  const res = buyPlot(s, px + 1, py);
  assert(res.ok, 'the purchase goes through');
  assertEqual(s.money, 100000 - price, 'and costs what it said it would');
  assertEqual(s.grid.owned.size, 2, 'two plots now');

  // Owning it changes what is reachable next: the corner beyond it now has an
  // orthogonal neighbour, so it comes up for sale.
  assert(canBuyPlot(s, px + 1, py - 1).ok, 'the corner opens up once its neighbour is yours');
});

test('land you cannot afford is refused without charging you', () => {
  const s = newGameRaw(6104);
  const { px, py } = plotOfTile(s.farmer.x, s.farmer.y);
  s.money = 10;

  const res = buyPlot(s, px + 1, py);
  assert(!res.ok, 'refused');
  assertEqual(s.money, 10, 'and nothing taken');
  assertEqual(s.grid.owned.size, 1, 'and no land granted');
});

test('each plot costs more than the last', () => {
  assertEqual(landPrice(1) < landPrice(2), true, 'the second is dearer than the first');
  assertEqual(landPrice(5) < landPrice(6), true, 'and it keeps climbing');

  // The whole valley should be a long game, not an afternoon's harvest.
  const s = newGameRaw(6105);
  let total = 0;
  for (let n = 1; n < totalPlots(s); n++) total += landPrice(n);
  assert(total > 20000, `buying the map should be a real goal, not $${total}`);
});

test('buying land where you own everything offers nothing', () => {
  const s = ownEverything(newGameRaw(6106));
  assertEqual(buyablePlots(s).length, 0, 'nothing left to buy');
});

test('ownership survives a save round trip', () => {
  const s = newGameRaw(6107);
  const { px, py } = plotOfTile(s.farmer.x, s.farmer.y);
  s.money = 100000;
  buyPlot(s, px + 1, py);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(Array.from(back.grid.owned).sort(), Array.from(s.grid.owned).sort(),
    'the deeds are part of the save');
});

test('an old save keeps the whole of its map, not just the parts it used', () => {
  // Before this, a farm was a single 40x40 map and every tile of it was the
  // player's. That map becomes the middle cell and they keep all of it — the
  // land they gain the option to buy is new country beyond it.
  const s = newGameRaw(6108);
  const v1 = oldWorldSave(s);

  const migrated = migrate(v1);
  const live = deserialize(migrated);

  assertEqual(live.grid.owned.size, 1, 'exactly the cell they had');
  assertEqual(Array.from(live.grid.owned), [centreCellIndex()], 'the middle one');

  // Every tile of the old map, corners included, is theirs — not just the
  // parts they happened to have built on.
  for (const [x, y] of [[0, 0], [CELL_W - 1, 0], [0, CELL_H - 1], [CELL_W - 1, CELL_H - 1]]) {
    assert(live.grid.isOwned(x + CELL_W, y + CELL_H), `old tile ${x},${y} is still theirs`);
  }
  assert(!live.grid.isOwned(0, 0), 'and the new country around it is not');
});

test('migrating moves the whole farm into the middle cell together', () => {
  // A farm with one of everything that carries a coordinate, all of it inside
  // the cell that becomes the middle one.
  const s = newGameRaw(6109);
  const bed = { x: s.farmer.x + 3, y: s.farmer.y + 3 };
  s.grid.setObject(bed.x, bed.y, OBJ.NONE);
  s.grid.setGround(bed.x, bed.y, GROUND.TILLED);
  plantCrop(s, bed.x, bed.y, 'carrot');
  waterTile(s, bed.x, bed.y);

  const chicken = makeAnimal(s, 'chicken', s.farmer.x + 5, s.farmer.y + 5);
  s.tasks = [{ id: 1, type: 'clear', x: s.farmer.x + 7, y: s.farmer.y, work: 5, progress: 0 }];
  const trough = { x: s.farmer.x - 6, y: s.farmer.y + 6 };
  placeStructure(s, 'waterTrough', trough.x, trough.y);

  const was = {
    farmer: { ...s.farmer }, barn: { ...s.buildings[0] },
    chicken: { x: chicken.x, y: chicken.y },
  };
  const live = deserialize(migrate(oldWorldSave(s)));

  // Everything lands back where it started: shifted out by a cell to build the
  // old save, shifted back in by the migration. Anything the migration forgets
  // to move would arrive a cell away from the rest of the farm.
  assertEqual(live.farmer.x, was.farmer.x, 'the farmer moved with his farm');
  assertEqual(live.farmer.y, was.farmer.y, 'on both axes');
  assertEqual(live.buildings[0].x, was.barn.x, 'and so did the barn');
  assertEqual(live.buildings[0].y, was.barn.y, 'both ways');
  assertEqual(live.animals[0].x, was.chicken.x, 'and the chicken');
  assertEqual(live.animals[0].px, was.chicken.x, 'including where it is drawn');
  assertEqual(live.tasks[0].x, s.farmer.x + 7, 'and the queued work');
  assert(live.crops[`${bed.x},${bed.y}`], 'and the planted carrot');
  assert(live.wetUntil[`${bed.x},${bed.y}`], 'and the fact that it was watered');
  assert(live.troughs[`${trough.x},${trough.y}`], 'and the trough');

  // The farm has to still work afterwards, not just look right.
  assert(live.grid.isOwned(live.farmer.x, live.farmer.y), 'the farmer stands on his own land');
  assert(isTilled(live.grid.getGround(bed.x, bed.y)), 'the bed came too, still watered');
});

test('migrating generates new land around the old farm', () => {
  const s = newGameRaw(6110);
  const live = deserialize(migrate(oldWorldSave(s)));

  assertEqual(live.grid.w, MAP_W, 'the world is nine cells wide now');
  assertEqual(live.grid.h, MAP_H, 'and nine tall');

  // The new cells must look lived-in, not like blank lawn.
  let obstacles = 0;
  for (let y = 0; y < CELL_H; y++) {
    for (let x = 0; x < CELL_W; x++) if (live.grid.getObject(x, y) !== OBJ.NONE) obstacles++;
  }
  assert(obstacles > 100, `the new corner cell should be overgrown, found ${obstacles}`);
});

test('migrating an old save is deterministic', () => {
  // Two players on the same save must get the same new land, and reloading
  // must not reshuffle it.
  const s = newGameRaw(6111);
  const a = deserialize(migrate(oldWorldSave(s)));
  const b = deserialize(migrate(oldWorldSave(s)));
  assertEqual(serialize(b), serialize(a), 'the new country is generated from the seed');
});

test('a save from the short-lived 8x8-plot version migrates too', () => {
  // Land ownership shipped once with a different geometry, so saves in the
  // wild can be v1 or v2. Both have a 40x40 map; v2 also has plot indices that
  // mean nothing now. Either way the player ends up owning their whole map.
  const s = newGameRaw(6113);
  const v2 = oldWorldSave(s);
  v2.version = 2;
  v2.map.owned = [0, 1, 5];            // meaningless under the new geometry

  const live = deserialize(migrate(v2));
  assertEqual(Array.from(live.grid.owned), [centreCellIndex()], 'one cell, the middle one');
  assert(live.grid.isOwned(live.farmer.x, live.farmer.y), 'with the farmer on it');
  assertEqual(live.grid.w, MAP_W, 'in the expanded world');
});

test('a migrated farm can buy the land next door', () => {
  const s = newGameRaw(6112);
  const live = deserialize(migrate(oldWorldSave(s)));
  live.money = 100000;

  const { px, py } = plotOfTile(live.farmer.x, live.farmer.y);
  assertEqual(`${px},${py}`, '1,1', 'a migrated farm sits in the middle of the nine');
  assert(canBuyPlot(live, px, py + 1).ok, 'the cell to the south is for sale');
  assert(!canBuyPlot(live, px + 1, py + 1).ok, 'the corner still needs a neighbour first');
  assert(buyPlot(live, px, py + 1).ok, 'and the purchase goes through');
});

// --- drawing only when there is something to draw -----------------------

test('a still farm is recognised as still', () => {
  // The whole saving depends on this: if it were wrong in this direction the
  // game would draw 300 sprites sixty times a second to show nothing new.
  const s = newGame(9950);
  s.farmer.trail = [{ x: s.farmer.x, y: s.farmer.y }];
  assert(!anythingMoving(s), 'nobody is going anywhere');
});

test('anything mid-move is spotted, or the game looks frozen', () => {
  // A false negative here is far worse than a false positive: it would stop
  // the frame that shows something actually moving.
  const walking = newGame(9951);
  walking.farmer.trail = [{ x: 10, y: 10 }, { x: 11, y: 10 }];
  assert(anythingMoving(walking), 'the farmer walks several tiles a tick');

  const withCow = newGame(9952);
  withCow.farmer.trail = [{ x: withCow.farmer.x, y: withCow.farmer.y }];
  withCow.animals = [{ id: 1, type: 'cow', x: 5, y: 5, px: 4, py: 5 }];
  assert(anythingMoving(withCow), 'an animal between two tiles counts');

  withCow.animals[0].px = 5;
  assert(!anythingMoving(withCow), 'and stops counting once it has arrived');

  const withHand = newGame(9953);
  withHand.farmer.trail = [{ x: withHand.farmer.x, y: withHand.farmer.y }];
  withHand.hands = [{ id: 1, x: 8, y: 8, px: 8, py: 7 }];
  assert(anythingMoving(withHand), 'a farmhand on the move counts too');
});

test('a farm with no animals or hands at all is still handled', () => {
  const s = newGame(9954);
  s.farmer.trail = [{ x: s.farmer.x, y: s.farmer.y }];
  delete s.animals;
  delete s.hands;
  assertEqual(anythingMoving(s), false, 'missing lists must not throw');
});

// --- the tick clock -----------------------------------------------------

/** A GameLoop that counts ticks and never touches the DOM. */
function countingLoop(opts) {
  let ticks = 0;
  const loop = new GameLoop(() => { ticks++; }, () => {}, opts);
  loop.nextTickTime = 1000 + TICK_MS;             // as start(1000) would leave it
  return { loop, ticks: () => ticks };
}

test('pump runs one tick per elapsed second, and no more', () => {
  const { loop, ticks } = countingLoop();
  loop.pump(1000);
  assertEqual(ticks(), 0, 'nothing is due yet');

  loop.pump(1000 + TICK_MS * 3);
  assertEqual(ticks(), 3, 'three seconds, three ticks');

  loop.pump(1000 + TICK_MS * 3);
  assertEqual(ticks(), 3, 'and pumping again without time passing does nothing');
});

test('pump refuses to run an unbounded backlog in one frame', () => {
  // A throttled-but-alive tab can come back hours behind. Running it all in
  // one frame would lock the page up.
  const { loop, ticks } = countingLoop();
  loop.pump(1000 + TICK_MS * 5000);

  assertEqual(ticks(), loop.maxTicksPerFrame, 'it stops at the budget');
  // ...and gives up on the rest rather than spending every future frame on it.
  loop.pump(1000 + TICK_MS * 5000);
  assertEqual(ticks(), loop.maxTicksPerFrame, 'the backlog was written off, not carried');
});

test('a big burst runs quietly, and says so', () => {
  // Minutes of backlog dispatched live is a wall of simultaneous toasts for
  // things that happened while nobody was looking.
  let heard = 0;
  let refreshed = 0;
  const off = on('tasks:changed', () => { heard++; });
  const { loop } = countingLoop({ onQuietCatchup: () => { refreshed++; } });
  loop.tick = () => emitUnlessSuspended('tasks:changed');

  loop.pump(1000 + TICK_MS * 200);
  assertEqual(heard, 0, 'the burst is silent');
  assertEqual(refreshed, 1, 'and the caller is told to refresh once');

  // A normal frame still talks.
  loop.pump(1000 + TICK_MS * 201);
  assertEqual(heard, 1, 'ordinary ticks are not suppressed');
  off();
});

test('alpha stays between 0 and 1 whatever the timing', () => {
  const { loop } = countingLoop();
  const seen = [];
  loop.render = (a) => seen.push(a);
  for (const t of [1000, 1000 + TICK_MS / 2, 1000 + TICK_MS * 3, 1000 + TICK_MS * 9000]) {
    loop.pump(t);
  }
  for (const a of seen) assert(a >= 0 && a <= 1, `alpha ${a} is out of range`);
});

test('resync puts the clock back in step without running anything', () => {
  const { loop, ticks } = countingLoop();
  loop.resync(50_000);
  loop.pump(50_000);
  assertEqual(ticks(), 0, 'no replay of the stretch that was caught up elsewhere');
});

test('catch-up replays long absences in chunks, reporting progress', async () => {
  // The chunked path was untested: the only catch-up test ran 600 ticks, well
  // under the chunk size, so it never yielded once.
  let ticks = 0;
  const progress = [];
  const result = await runCatchup((CATCHUP_CHUNK * 2 + 5) * TICK_MS,
    () => { ticks++; }, (done, total) => progress.push([done, total]));

  assertEqual(ticks, CATCHUP_CHUNK * 2 + 5, 'every tick ran');
  assertEqual(result.ticks, ticks, 'and is reported');
  assert(progress.length >= 3, `progress should be reported per chunk, got ${progress.length}`);
  assertEqual(progress[progress.length - 1][0], ticks, 'ending at the total');
});

test('a chunk of catch-up ends when its time is up, not only when its count is', async () => {
  // A busy farm's ticks are slow, and twenty thousand of them is seconds of
  // frozen screen. With a clock that says every tick takes a millisecond and a
  // ten-millisecond slice, progress has to come far more often than per chunk.
  let clock = 0;
  let ticks = 0;
  const progress = [];
  const total = 5000;
  const result = await runCatchup(total * TICK_MS, () => { ticks++; clock += 1; },
    (done, of) => progress.push([done, of]), { sliceMs: 10, now: () => clock });

  assertEqual(ticks, total, 'every tick still ran, once');
  assertEqual(result.ticks, total, 'and is reported');
  assert(progress.length >= 10, `sliced by time, not by count: ${progress.length} reports`);
  assert(progress.every(([done], i) => i === 0 || done > progress[i - 1][0]), 'progress only goes forward');
  assertEqual(progress[progress.length - 1], [total, total], 'ending at the total');

  // The slice may be a function, asked again for each chunk — how a hidden tab
  // gets longer ones.
  clock = 0;
  let asked = 0;
  const quiet = [];
  await runCatchup(total * TICK_MS, () => { clock += 1; }, (done) => quiet.push(done),
    { sliceMs: () => { asked++; return 100000; }, now: () => clock });
  assertEqual(quiet, [total], 'a long slice runs it in one go');
  assertEqual(asked, 1, 'and was asked for once per chunk');
});

test('catching up is the same farm whether it runs in one chunk or many', async () => {
  // Slicing by time must only change when the browser gets a look in, never
  // what the simulation does.
  const run = async (sliceMs) => {
    const s = newGame(9950);
    let clock = 0;
    await runCatchup(4000 * TICK_MS, () => { tick(s); clock += 1; }, null, { sliceMs, now: () => clock });
    const out = serialize(s);
    delete out.lastTickTime;
    return JSON.stringify(out);
  };
  assertEqual(await run(7), await run(1e9), 'identical saves');
});

test('catch-up caps a very long absence and reports what it skipped', () => {
  const wanted = MAX_CATCHUP_TICKS + 5000;
  return runCatchup(wanted * TICK_MS, () => {}).then((result) => {
    assertEqual(result.ticks, MAX_CATCHUP_TICKS, 'it replays the cap, not the lot');
    assert(result.capped, 'and says it capped');
    assertEqual(result.skipped, 5000, 'and how much it refused to replay');
  });
});

test('skipped time is written off, not left on the clock', () => {
  // The cap did not actually cap: lastTickTime only advanced by the ticks that
  // ran, so a month away replayed seven days, then seven more on the next
  // load, and so on. Four catch-ups to arrive where one belongs.
  const s = newGameRaw(9900);
  const monthAgo = 30 * 24 * 60 * 60 * 1000;
  s.lastTickTime = 1_000_000;

  const catchup = { ticks: MAX_CATCHUP_TICKS, capped: true, skipped: 1234 };
  const before = s.lastTickTime;
  assertEqual(discardSkipped(s, catchup), 1234, 'it reports what it discarded');
  assertEqual(s.lastTickTime, before + 1234 * TICK_MS, 'and moves the clock past it');

  // Nothing to discard when the absence fitted inside the cap.
  assertEqual(discardSkipped(s, { ticks: 10, capped: false, skipped: 0 }), 0, 'no-op');
  assert(monthAgo > MAX_CATCHUP_TICKS * TICK_MS, 'a month really does exceed the cap');
});

test('a capped absence does not come back as a fresh backlog', () => {
  // End to end: replay the cap, discard the rest, and the farm is level with
  // the wall clock rather than owing another seven days.
  const s = newGameRaw(9901);
  const now = s.lastTickTime + 30 * 24 * 60 * 60 * 1000;

  return runCatchup(now - s.lastTickTime, () => tick(s)).then((catchup) => {
    discardSkipped(s, catchup);
    const stillOwed = Math.floor((now - s.lastTickTime) / TICK_MS);
    assertEqual(stillOwed, 0, `the farm should be up to date, still owes ${stillOwed} ticks`);
  });
});

// --- a save that is not a farm ------------------------------------------

test('a save that parses but has no farm in it does not brick the game', () => {
  // A write cut short by a full disk or a killed tab leaves something that
  // parses perfectly and contains nothing. It used to reach boot and die on
  // state.farmer.x — no backup, no fresh start, and no way back without
  // clearing localStorage by hand, which is not a thing to ask of a player.
  const store = fakeStorage();
  const gutted = JSON.stringify({ version: SAVE_VERSION });
  store.setItem(SAVE_KEY, gutted);

  const loaded = withStorage(store, () => loadSave());
  assertEqual(loaded, null, 'it is refused rather than half-loaded');
  assertEqual(store.getItem(SAVE_KEY + '.corrupt'), gutted,
    'and kept aside, so nothing is thrown away');
});

test('an unparseable save is kept aside too', () => {
  const store = fakeStorage();
  store.setItem(SAVE_KEY, '{not json at all');

  assertEqual(withStorage(store, () => loadSave()), null, 'refused');
  assert(store.getItem(SAVE_KEY + '.corrupt'), 'and kept');
});

test('a farm with a map and a farmer still loads', () => {
  // The guard must not be so keen that it rejects real saves.
  const store = fakeStorage();
  store.setItem(SAVE_KEY, JSON.stringify(serialize(newGameRaw(9800))));

  const loaded = withStorage(store, () => loadSave());
  assert(loaded, 'a real save loads');
  assertEqual(store.getItem(SAVE_KEY + '.corrupt'), null, 'and is not treated as corrupt');
  assert(deserialize(loaded).grid.isOwned(loaded.farmer.x, loaded.farmer.y),
    'and comes back playable');
});

test('deserialize never hands back a world nobody can walk on', () => {
  // Unreachable through loadSave now, but a grid that owns nothing is a grid
  // where nothing can move — a far more baffling failure than an empty map.
  const bare = deserialize({ version: SAVE_VERSION, farmer: { x: 60, y: 60 }, seed: 1 });
  assert(bare.grid.owned.size > 0, 'it owns somewhere');
  assert(bare.grid.isWalkable(60, 60, 'farmer'), 'and the farmer can stand on it');
});

// --- backups before migrating -------------------------------------------

/** A stand-in for localStorage, so the real load path can be exercised here. */
function fakeStorage() {
  const m = new Map();
  return {
    map: m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i],
    get length() { return m.size; },
  };
}

/** Runs fn with localStorage swapped out, then puts it back. */
function withStorage(store, fn) {
  const real = globalThis.localStorage;
  globalThis.localStorage = store;
  try { return fn(); } finally { globalThis.localStorage = real; }
}

test('migrating an old save keeps a copy of it first', () => {
  // A migration rewrites a farm on a schema the code that wrote it never saw.
  // The original has to survive that, or a bad migration is final.
  const store = fakeStorage();
  const old = oldWorldSave(newGameRaw(9200));
  store.setItem(SAVE_KEY, JSON.stringify(old));

  const loaded = withStorage(store, () => loadSave());
  assertEqual(loaded.version, SAVE_VERSION, 'the farm came back migrated');

  const kept = store.getItem(backupKey(1));
  assert(kept, 'and the v1 original was kept');
  assertEqual(JSON.parse(kept).version, 1, 'exactly as it was, unmigrated');
  assertEqual(JSON.parse(kept).map.w, CELL_W, 'still the old 40x40 map');
});

test('a save that needs no migration is not backed up', () => {
  // Otherwise every single load would rewrite the backup, and the copy from
  // before the update — the one that matters — would be lost immediately.
  const store = fakeStorage();
  store.setItem(SAVE_KEY, JSON.stringify(serialize(newGameRaw(9201))));

  withStorage(store, () => loadSave());
  assertEqual(store.length, 1, 'only the save itself is stored');
});

test('a second load never overwrites a backup with a broken farm', () => {
  // The scenario this exists for: the migration went wrong, and the player
  // reloads hoping it sorts itself out. The good copy must still be there.
  const store = fakeStorage();
  const original = JSON.stringify(oldWorldSave(newGameRaw(9202)));
  store.setItem(SAVE_KEY, original);

  withStorage(store, () => loadSave());
  store.setItem(SAVE_KEY, JSON.stringify({ version: 1, ruined: true }));
  withStorage(store, () => loadSave());

  assertEqual(store.getItem(backupKey(1)), original, 'the first copy is untouched');
});

test('backups are listed newest schema first, and are importable', () => {
  const store = fakeStorage();
  const old = oldWorldSave(newGameRaw(9203));
  store.setItem(SAVE_KEY, JSON.stringify(old));
  withStorage(store, () => loadSave());

  const found = withStorage(store, () => listBackups());
  assertEqual(found.length, 1, 'one backup');
  assertEqual(found[0].version, 1, 'from v1');

  // It has to be something the restore box will actually accept, or offering
  // it to the player is a cruel joke.
  const check = validateSave(found[0].text);
  assert(check.ok, `the backup must import cleanly: ${check.reason}`);
  const live = deserialize(check.data);
  assert(live.grid.isOwned(live.farmer.x, live.farmer.y), 'and give back a playable farm');
});

test('a backup that cannot be written does not stop the farm loading', () => {
  // Refusing to open someone's farm because there was no room for a safety
  // copy would be a worse outcome than the risk it guards against.
  const store = fakeStorage();
  store.setItem(SAVE_KEY, JSON.stringify(oldWorldSave(newGameRaw(9204))));
  const full = { ...store, setItem: (k) => { if (k !== SAVE_KEY) throw new Error('quota'); } };

  const loaded = withStorage(full, () => loadSave());
  assert(loaded, 'the farm still loads');
  assertEqual(loaded.version, SAVE_VERSION, 'and is still migrated');
});

// --- save export / import -----------------------------------------------

test('a farm survives a round trip through export and import', () => {
  const s = farmWithMaterials(9100);
  s.money = 777;
  for (let i = 0; i < 50; i++) tick(s);

  const text = exportSave(serialize(s));
  assert(typeof text === 'string' && text.length > 0, 'export produces text');

  const check = validateSave(text);
  assert(check.ok, `import should accept our own export: ${check.reason}`);

  const restored = deserialize(check.data);
  assertEqual(serialize(restored), serialize(s), 'and restore the farm exactly');
});

test('an imported farm keeps ticking identically to the original', () => {
  const s = farmWithMaterials(9101);
  for (let i = 0; i < 30; i++) tick(s);

  const restored = deserialize(validateSave(exportSave(serialize(s))).data);
  for (let i = 0; i < 300; i++) { tick(s); tick(restored); }

  assertEqual(serialize(restored), serialize(s), 'an imported save is not a lossy copy');
});

test('import refuses junk rather than half-loading it', () => {
  // This replaces a farm that might be weeks old, so anything doubtful must be
  // rejected outright.
  assert(!validateSave('').ok, 'empty');
  assert(!validateSave('   ').ok, 'whitespace');
  assert(!validateSave('not json at all').ok, 'not json');
  assert(!validateSave('[1,2,3]').ok, 'json, but not a save');
  assert(!validateSave('{"hello":"world"}').ok, 'an object with no version');
  assert(!validateSave(null).ok, 'not even a string');
});

test('import refuses a save from a newer version of the game', () => {
  const data = serialize(newGame(9102));
  data.version = SAVE_VERSION + 1;
  const check = validateSave(JSON.stringify(data));
  assert(!check.ok, 'a future save must not be misread');
  assert(/version/i.test(check.reason), `the reason should say why: ${check.reason}`);
});

test('import refuses a versioned object that has no farm in it', () => {
  // migrate() only checks the version, so this is the case that would otherwise
  // sail through and crash on load.
  const check = validateSave(JSON.stringify({ version: SAVE_VERSION, money: 10 }));
  assert(!check.ok, 'no map and no farmer is not a save');
});


// --- achievements -------------------------------------------------------

test('every achievement is a distinct id with something to show for it', () => {
  const ids = new Set();
  for (const a of ACHIEVEMENTS) {
    assert(!ids.has(a.id), `two achievements share the id ${a.id}`);
    ids.add(a.id);
    assert(a.name && a.blurb, `${a.id} needs a name and a blurb`);
    assert(typeof a.check === 'function', `${a.id} needs a check`);
  }
});

test('a locked achievement gives away neither its name nor its condition', () => {
  // The point of the whole feature: the panel prints whatever it is handed, so
  // withholding has to happen here or not at all.
  const s = newGame(9300);
  const locked = awardRows(s);
  assert(locked.length === ACHIEVEMENTS.length, 'every one is listed');
  for (const row of locked) {
    assertEqual(row.earned, false, `${row.id} starts locked`);
    assertEqual(row.name, null, `${row.id} must not name itself`);
    assertEqual(row.blurb, null, `${row.id} must not state its condition`);
  }

  bump(s, 'houses');
  const won = awardRows(s).find((r) => r.id === 'home_sweet_home');
  assert(won.earned && won.name && won.blurb, 'and says everything once earned');
});

test('a new farm has earned nothing', () => {
  assertEqual(earnedCount(newGame(9301)), 0);
});

test('digging water through the real build queue counts the tiles', () => {
  // Through the pipeline rather than by calling completeBuild: the count has to
  // survive a build being queued, walked to, and possibly failing on the way.
  const s = farmWithMaterials(9302);
  let dug = 0;
  for (let i = 0; i < 3; i++) {
    const x = s.farmer.x + 2 + i;
    const y = s.farmer.y + 2;
    addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'pond' }));
    let n = 0;
    while (s.tasks.length && n < 4000) { tick(s); n++; }
    if (isWater(s.grid.getGround(x, y))) dug++;
  }
  assert(dug === 3, `all three ponds went in (${dug})`);
  assertEqual(count(s, 'water'), 3, 'and each tile was counted once');
});

test('a house earns its award only when the player builds one', () => {
  const s = farmWithMaterials(9303);

  // A house already standing — the case every existing save is in. It must be
  // worth nothing, or the award arrives for the next egg picked up.
  placeStructure(s, 'house', s.farmer.x + 6, s.farmer.y + 6, [3, 2]);
  checkAchievements(s);
  assert(!isEarned(s, 'home_sweet_home'), 'a house that was already there earns nothing');

  const x = s.farmer.x + 2;
  const y = s.farmer.y + 2;
  addTask(s, taskForTile(s, x, y, 'build', { buildKind: 'house', w: 3, h: 2 }));
  let n = 0;
  while (s.tasks.length && n < 8000) { tick(s); n++; }
  assert(isEarned(s, 'home_sweet_home'), 'building one does it');
});

test('harvesting through the pipeline counts toward the crop total', () => {
  const s = farmWithMaterials(9304);
  const x = s.farmer.x + 1;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.TILLED);
  plantCrop(s, x, y, 'carrot');
  waterTile(s, x, y);
  for (let i = 0; i < CROPS.carrot.growTicks + 10; i++) tick(s);
  assert(isRipe(cropAt(s, x, y)), 'the carrot is ready');

  const before = countItem(s, 'carrot');
  addTask(s, taskForTile(s, x, y, 'harvest'));
  let n = 0;
  while (s.tasks.length && n < 4000) { tick(s); n++; }
  const picked = countItem(s, 'carrot') - before;
  assert(picked > 0, 'carrots were harvested');
  assertEqual(count(s, 'crops'), picked, 'and every one of them counted');
});

test('eggs, mushrooms and crops are told apart; nothing else is counted', () => {
  const s = newGame(9305);
  noteTaskResult(s, { type: 'pickup' }, { egg: 3 });
  noteTaskResult(s, { type: 'unload' }, { egg: 2, wood: 40, milk: 5 });
  noteTaskResult(s, { type: 'forage' }, { mushroom_button: 1 });
  noteTaskResult(s, { type: 'harvest' }, { eggplant: 4 });

  assertEqual(count(s, 'eggs'), 5, 'eggs from a pickup and out of a crate');
  assertEqual(count(s, 'mushrooms'), 1);
  assertEqual(count(s, 'crops'), 4, 'eggplant is a crop, not an egg');
});

test('what the cluck lands on the thousandth egg and not before', () => {
  const s = newGame(9306);
  noteTaskResult(s, { type: 'pickup' }, { egg: 999 });
  assert(!isEarned(s, 'what_the_cluck'), '999 is not 1000');
  noteTaskResult(s, { type: 'pickup' }, { egg: 1 });
  assert(isEarned(s, 'what_the_cluck'), 'and the next one does it');
});

/** Enough barn for a herd: capacity gates both buying animals and hiring. */
function barnyard(seed, barns = 12) {
  const s = farmWithMaterials(seed);
  s.money = 1e6;
  for (let i = 0; i < barns; i++) {
    placeStructure(s, 'barn', s.farmer.x + 8, s.farmer.y + 8 + i * 3, [3, 2]);
  }
  return s;
}

test("Noah's ark wants two of every animal, and the zoo wants a hundred of any", () => {
  const s = barnyard(9307);
  const spot = () => {
    for (let r = 1; r < 20; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = s.farmer.x + dx;
          const y = s.farmer.y + dy;
          if (canPlaceAnimal(s, x, y) && !animalAt(s, x, y)) return { x, y };
        }
      }
    }
    throw new Error('nowhere to put an animal');
  };

  // The ones that can be bought. The mythicals and the wild ones are in the
  // same table and are not for sale, so an ark that wanted them would be an
  // ark nobody could fill.
  const types = Object.keys(ANIMALS).filter((t) => !NOT_FOR_SALE.has(t));
  assert(types.length < Object.keys(ANIMALS).length, 'some animals are not for sale');
  for (const type of types) {
    const at = spot();
    assert(buyAnimal(s, type, at.x, at.y).ok, `bought one ${type}`);
  }
  assert(!isEarned(s, 'noahs_ark'), 'one of each is not two of each');

  for (const type of types) {
    const at = spot();
    assert(buyAnimal(s, type, at.x, at.y).ok, `bought a second ${type}`);
  }
  assert(isEarned(s, 'noahs_ark'), 'two of each does it');
  assert(!buyAnimal(s, 'unicorn', s.farmer.x, s.farmer.y).ok, 'and no shop sells a unicorn');
  assertEqual(count(s, 'animals'), types.length * 2, 'and the total is kept too');
  assert(!isEarned(s, 'zoo'), 'twelve animals is not a zoo');
});

test('beating a farmhand to an animal only counts if one was on its way', () => {
  const s = newGame(9308);
  const animal = { id: 77 };

  s.hands = [];
  noteTaskResult(s, { type: 'collect', animalId: 77 }, { milk: 1 });
  assert(!isEarned(s, 'manual_labor'), 'doing your own milking is not beating anybody');

  s.hands = [{ id: 1, target: { kind: 'animal', id: 99 } }];
  noteTaskResult(s, { type: 'collect', animalId: 77 }, { milk: 1 });
  assert(!isEarned(s, 'manual_labor'), 'a hand walking to a different animal is not it either');

  s.hands = [{ id: 1, target: { kind: 'animal', id: 77 } }];
  noteTaskResult(s, { type: 'collect', animalId: 77 }, { milk: 1 });
  assert(isEarned(s, 'manual_labor'), 'taking the one they were walking to does it');
  assert(animal.id === 77);
});

test('hiring ten farmhands earns hired help', () => {
  const s = barnyard(9309);
  let hired = 0;
  for (let r = 1; r < 20 && hired < 10; r++) {
    for (let dy = -r; dy <= r && hired < 10; dy++) {
      for (let dx = -r; dx <= r && hired < 10; dx++) {
        const x = s.farmer.x + dx;
        const y = s.farmer.y + dy;
        if (!canPlaceAnimal(s, x, y)) continue;
        if (hireHand(s, x, y).ok) hired++;
      }
    }
  }
  assertEqual(hired, 10, 'ten were hired');
  assert(isEarned(s, 'hired_help'));
});

test('the collection awards read the journals, so a farm keeps what it found', () => {
  // The one place existing progress counts, and deliberately so: the journals
  // have always been a real record of everything ever picked.
  const s = newGame(9310);
  for (const m of MUSHROOMS) s.journal[m.id] = 1;
  checkAchievements(s);
  assert(isEarned(s, 'mushroom_master'), 'a full mushroom journal is a full collection');

  const t = newGame(9311);
  t.journal = Object.fromEntries(MUSHROOMS.slice(1).map((m) => [m.id, 1]));
  checkAchievements(t);
  assert(!isEarned(t, 'mushroom_master'), 'one short is not all of them');
});

test('the fish award wants the whole sheet', () => {
  const s = newGame(9312);
  s.fishJournal = Object.fromEntries(FISH_IDS.map((id) => [id, 1]));
  checkAchievements(s);
  assert(isEarned(s, 'bigger_boat'));
});

test('the flower award wants every wild colour of every kind', () => {
  const s = newGame(9313);
  const wheel = Array.from({ length: 24 }, (_, i) => i);

  s.flowerJournal = Object.fromEntries(
    FLOWER_KINDS.map((k) => [k, { picked: 1, hues: [0, 1, 2] }]),
  );
  checkAchievements(s);
  assert(!isEarned(s, 'flower_master'), 'three colours each is not the collection');

  s.flowerJournal = Object.fromEntries(
    FLOWER_KINDS.map((k) => [k, { picked: 1, hues: [...wheel] }]),
  );
  checkAchievements(s);
  assert(isEarned(s, 'flower_master'), 'every wheel filled is');
});

test('an achievement is announced once and once only', () => {
  const s = newGame(9314);
  let seen = 0;
  const off = on('achievement:earned', () => { seen++; });
  try {
    bump(s, 'houses');
    bump(s, 'houses');
    checkAchievements(s);
    checkAchievements(s);
  } finally { off(); }
  assertEqual(seen, 1, 'earning it again is not an event');
});

test('the day streak counts calendar days, and a gap restarts it', () => {
  const s = newGame(9315);
  assertEqual(notePlayDay(s, '2026-03-01'), 1, 'the first day is a streak of one');
  assertEqual(notePlayDay(s, '2026-03-01'), 1, 'playing twice in a day is still one day');
  assertEqual(notePlayDay(s, '2026-03-02'), 2, 'the next day carries on');
  assertEqual(notePlayDay(s, '2026-03-04'), 1, 'a missed day starts again');
});

test('ten days running earns the dedicated farmer', () => {
  const s = newGame(9316);
  for (let d = 1; d <= 9; d++) notePlayDay(s, `2026-03-0${d}`);
  assert(!isEarned(s, 'dedicated_farmer'), 'nine days is not ten');
  notePlayDay(s, '2026-03-10');
  assert(isEarned(s, 'dedicated_farmer'));
});

test('a streak survives the turn of a month and a leap year', () => {
  assertEqual(dayBefore('2026-03-01'), '2026-02-28');
  assertEqual(dayBefore('2024-03-01'), '2024-02-29');
  assertEqual(dayBefore('2026-01-01'), '2025-12-31');

  const s = newGame(9317);
  notePlayDay(s, '2026-01-31');
  assertEqual(notePlayDay(s, '2026-02-01'), 2, 'the first of the month follows the last');
});

test('what was earned while you were away can be found again afterwards', () => {
  // Events are suspended through catch-up, so the toast never fires; the tick
  // stamp is the only trace, and the boot report reads it back.
  const s = newGame(9318);
  const before = s.tickCount;
  s.tickCount += 500;
  bump(s, 'houses');

  assertEqual(earnedSince(s, before), ['home_sweet_home']);
  assertEqual(earnedSince(s, s.tickCount), [], 'and not again on the next load');
});

test('achievements survive a save and reload', () => {
  const s = newGame(9319);
  noteTaskResult(s, { type: 'pickup' }, { egg: 12 });
  bump(s, 'houses');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(count(back, 'eggs'), 12, 'the tallies come back');
  assert(isEarned(back, 'home_sweet_home'), 'and so does what was earned');
});

test('a farm saved before achievements existed loads with a clean slate', () => {
  const data = serialize(newGame(9320));
  delete data.achievements;
  const back = deserialize(JSON.parse(JSON.stringify(data)));
  assertEqual(earnedCount(back), 0, 'nothing is back-filled');
  assertEqual(count(back, 'eggs'), 0);

  // And it still works from there.
  noteTaskResult(back, { type: 'pickup' }, { egg: 1 });
  assertEqual(count(back, 'eggs'), 1);
});

test('achievement checks never touch the map', () => {
  // They run on every hook, several times a second while the farmer works.
  // Anything that walked the grid here would show up as a stutter long before
  // anyone thought to look in this file.
  const s = newGame(9321);
  let reads = 0;
  const realGet = s.grid.getGround.bind(s.grid);
  s.grid.getGround = (x, y) => { reads++; return realGet(x, y); };
  for (let i = 0; i < 200; i++) checkAchievements(s);
  s.grid.getGround = realGet;
  assertEqual(reads, 0, 'not one tile was read');
});

test('a ladder earns every rung below the one you reach', () => {
  // The point of the whole tier system, and the thing that would break
  // silently: a rung pointed at the wrong counter still looks fine in the
  // panel, it just never arrives.
  const s = newGame(9322);
  noteTaskResult(s, { type: 'harvest' }, { carrot: 1000 });

  for (const id of ['first_pickings', 'market_day', 'full_cellar', 'bountiful_harvest']) {
    assert(isEarned(s, id), `${id} comes with a thousand crops`);
  }
});

test('a ladder earns nothing above the rung you are on', () => {
  const s = newGame(9323);
  noteTaskResult(s, { type: 'harvest' }, { carrot: 99 });
  assert(isEarned(s, 'first_pickings'), 'ten is passed');
  assert(!isEarned(s, 'market_day'), 'a hundred is not');
  assert(!isEarned(s, 'full_cellar'));
});

test('one ladder never earns another ladder rung', () => {
  // The copy-paste failure the ladder helper makes possible: the right
  // thresholds against the wrong counter.
  const crops = newGame(9324);
  noteTaskResult(crops, { type: 'harvest' }, { carrot: 1000 });
  for (const id of ['egg_hunt', 'forager', 'got_a_bite', 'milk_round', 'first_bloom']) {
    assert(!isEarned(crops, id), `a crop is not ${id}`);
  }

  const eggs = newGame(9325);
  noteTaskResult(eggs, { type: 'pickup' }, { egg: 1000 });
  for (const id of ['first_pickings', 'forager', 'got_a_bite', 'milk_round']) {
    assert(!isEarned(eggs, id), `an egg is not ${id}`);
  }
});

test('milk and wool are their own tally, apart from the eggs', () => {
  const s = newGame(9326);
  noteTaskResult(s, { type: 'collect' }, { milk: 4 });
  noteTaskResult(s, { type: 'collect' }, { goat_milk: 3 });
  noteTaskResult(s, { type: 'collect' }, { wool: 3 });
  assertEqual(count(s, 'produce'), 10, "a goat's milk counts the same as a cow's");
  assert(isEarned(s, 'milk_round'));
  assertEqual(count(s, 'eggs'), 0, 'and none of it was an egg');
});

test('landing fish through the real pipeline counts toward the angler', () => {
  const { s, px, py } = pondFarm(9327, 3, 3);
  spawnFish(s, px, py, 'crab');

  const spec = taskForTile(s, px, py, 'harvest');
  assert(spec, 'the fish may be queued');
  addTask(s, spec);
  let n = 0;
  while (s.tasks.length && n < 4000) { tick(s); n++; }

  assertEqual(countItem(s, itemFor('crab')), 1, 'the crab is in the bag');
  assertEqual(count(s, 'fish'), 1, 'and it counted as a fish, not as produce');
  assertEqual(count(s, 'produce'), 0);
});

test('every achievement name is its own', () => {
  // Ids are checked above; names are what the player actually sees, and two
  // rungs of a ladder sharing one would read as the same award twice.
  const names = new Set();
  for (const a of ACHIEVEMENTS) {
    assert(!names.has(a.name), `two achievements are called "${a.name}"`);
    names.add(a.name);
  }
});

test('no rung promises a number it does not want', () => {
  // The blurbs are generated from the threshold, so a mismatch means the
  // generated sentence and the check have drifted apart. Read the number back
  // out of the blurb and hold the check to it.
  const s = newGame(9328);
  for (const a of ACHIEVEMENTS) {
    // Thresholds are written with thousands separators — see commas() — so
    // "2,500" must read as 2500 rather than as 2.
    const said = /\b\d[\d,]*\b/.exec(a.blurb);
    if (!said) continue;
    const n = Number(said[0].replace(/,/g, ''));
    if (n < 2) continue;                       // "your first animal" and friends
    if (/all \d+/.test(a.blurb)) continue;     // the collection ones read a journal
    if (/two of every/.test(a.blurb)) continue;

    // Whatever it counts, one short of the stated number must not earn it.
    // A rung whose counter isn't in the list below escapes this whole check,
    // so failing to find one is itself the bug.
    const key = keyBehind(a.id);
    assert(key, `${a.id} counts something keyBehind() has not been told about`);
    s.achievements = { earned: {}, counts: { [key]: n - 1 } };
    checkAchievements(s);
    assert(!isEarned(s, a.id), `${a.id} says ${n} but fires at ${n - 1}`);

    s.achievements = { earned: {}, counts: { [key]: n } };
    checkAchievements(s);
    assert(isEarned(s, a.id), `${a.id} says ${n} and does not fire at ${n}`);
  }
});

/** Which tally a rung is really watching, worked out by moving one at a time. */
function keyBehind(id) {
  const keys = ['crops', 'eggs', 'produce', 'mushrooms', 'fish', 'flowers',
    'animals', 'hands', 'water', 'barns', 'houses', 'streak',
    'sown', 'tilled', 'watered', 'cleared', 'feedFills', 'waterFills', 'pets', 'earned',
    'balloons', 'befriended', 'lanterns', 'leaves', 'turkeys', 'presents', 'snowflakes', 'visitors'];
  for (const key of keys) {
    const probe = newGame(1);
    // Big enough to clear the top rung of every ladder — the takings ladder
    // now runs to ten million, and a probe that fell short of a rung would
    // report it as counting nothing at all.
    probe.achievements = { earned: {}, counts: { [key]: 1e12 } };
    checkAchievements(probe);
    if (isEarned(probe, id)) return key;
  }
  return null;
}

test('the day’s work counts itself: tilling, watering, sowing, clearing', () => {
  // Through the real queue, because these are task types rather than things in
  // the bag — nothing is left behind afterwards for a later pass to count.
  const s = farmWithMaterials(9330);
  s.inventory.carrot_seed = 10;
  const x = s.farmer.x + 1;
  const y = s.farmer.y + 1;
  const run = () => { let n = 0; while (s.tasks.length && n < 4000) { tick(s); n++; } };

  addTask(s, taskForTile(s, x, y, 'till'));
  run();
  assertEqual(count(s, 'tilled'), 1, 'one bed tilled');

  addTask(s, taskForTile(s, x, y, 'plant', { cropType: 'carrot' }));
  run();
  assertEqual(count(s, 'sown'), 1, 'one seed sown');

  addTask(s, taskForTile(s, x, y, 'water'));
  run();
  assertEqual(count(s, 'watered'), 1, 'one tile watered');

  // Something to clear: a tree beside him.
  s.grid.setObject(x + 1, y, OBJ.TREE);
  addTask(s, taskForTile(s, x + 1, y, 'chop'));
  run();
  assertEqual(count(s, 'cleared'), 1, 'one tree down');

  assertEqual(count(s, 'flowers'), 0, 'and a crop seed is not a flower');
});

test('a trough only counts when it actually got filled', () => {
  const s = farmWithMaterials(9331);
  s.inventory.feed = 0;
  for (const id of Object.keys(CROPS)) s.inventory[id] = 0;
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  completeBuild(s, { buildKind: 'feedTrough', x, y });

  const run = () => { let n = 0; while (s.tasks.length && n < 4000) { tick(s); n++; } };

  addTask(s, taskForTile(s, x, y, 'fill'));
  run();
  assertEqual(count(s, 'feedFills'), 0, 'nothing to fill it with, so nothing done');

  s.inventory.feed = 20;
  addTask(s, taskForTile(s, x, y, 'fill'));
  run();
  assertEqual(count(s, 'feedFills'), 1, 'and now it counts');
  assertEqual(count(s, 'waterFills'), 0, 'feed is not water');
});

test('water troughs have a tally of their own', () => {
  const s = farmWithMaterials(9332);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  completeBuild(s, { buildKind: 'waterTrough', x, y });
  addTask(s, taskForTile(s, x, y, 'fill'));
  let n = 0;
  while (s.tasks.length && n < 4000) { tick(s); n++; }

  assertEqual(count(s, 'waterFills'), 1);
  assertEqual(count(s, 'feedFills'), 0);
});

test('petting counts the fuss the animal felt, not the taps', () => {
  const s = newGame(9333);
  const animal = makeAnimal(s, 'cow', s.farmer.x + 1, s.farmer.y);

  notePet(s, petAnimal(s, animal).gained);
  assertEqual(count(s, 'pets'), 1, 'the first one lands');

  // Straight back in again, inside the cooldown: a smile, not affection.
  notePet(s, petAnimal(s, animal).gained);
  assertEqual(count(s, 'pets'), 1, 'tapping the same cow again is not a second fuss');

  for (let i = 0; i < PET_COOLDOWN + 1; i++) tick(s);
  notePet(s, petAnimal(s, animal).gained);
  assertEqual(count(s, 'pets'), 2, 'once the cooldown is up it counts again');
});

test('selling counts toward the money ladders', () => {
  const s = newGame(9334);
  s.inventory = { eggplant: 30 };
  const res = sell(s, 'eggplant', 30);
  assert(res.ok, 'the eggplants sold');
  assertEqual(count(s, 'earned'), res.earned, 'exactly what the town paid');
  assert(res.earned >= 1000 ? isEarned(s, 'first_thousand') : !isEarned(s, 'first_thousand'),
    'and the rung agrees with the takings');
});

test('buying is not earning', () => {
  const s = newGame(9335);
  s.money = 100000;
  buy(s, 'wood', 50);
  assertEqual(count(s, 'earned'), 0, 'money going out is not money coming in');
});

// --- balloons -----------------------------------------------------------

test('the birthday week is the Saturday before through the Sunday after', () => {
  // Nine days, both weekends, whatever weekday the 9th lands on. Worked out
  // rather than written down, so these are the years doing the checking.
  assertEqual(partyWindow(2026), { from: '2026-09-05', to: '2026-09-13' },
    'the 9th is a Wednesday in 2026');
  assertEqual(partyWindow(2027), { from: '2027-09-04', to: '2027-09-12' },
    'a Thursday in 2027');
  assertEqual(partyWindow(2028), { from: '2028-09-02', to: '2028-09-10' },
    'a Saturday in 2028');

  for (let year = 2026; year <= 2040; year++) {
    const { from, to } = partyWindow(year);
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`))
      / (24 * 60 * 60 * 1000) + 1;
    assertEqual(days, 9, `${year} should be nine days`);
    assert(new Date(`${from}T00:00:00Z`).getUTCDay() === 6, `${year} starts on a Saturday`);
    assert(new Date(`${to}T00:00:00Z`).getUTCDay() === 0, `${year} ends on a Sunday`);
    assert(isPartyDay(`${year}-09-09`), `${year}'s birthday is inside its own week`);
  }
});

test('the balloons are out for the week and no other day of the year', () => {
  assert(isPartyDay('2026-09-09'), 'the day itself');
  assert(isPartyDay('2026-09-05'), 'the Saturday before');
  assert(isPartyDay('2026-09-13'), 'the Sunday after');
  assert(!isPartyDay('2026-09-04'), 'the Friday before is too early');
  assert(!isPartyDay('2026-09-14'), 'the Monday after is too late');
  assert(!isPartyDay('2026-01-01'), 'and January is right out');
});

test('nothing spawns outside the week, however long the farm runs', () => {
  const s = farmWithMaterials(9400);
  noteParty(s, '2026-06-01');
  for (let i = 0; i < BALLOON_INTERVAL * 50; i++) tick(s);
  assertEqual(balloonList(s).length, 0, 'an ordinary June');
});

test('balloons appear during the week, up to the cap', () => {
  const s = farmWithMaterials(9401);
  noteParty(s, '2026-09-09');
  for (let i = 0; i < BALLOON_INTERVAL * 200; i++) tick(s);

  const out = balloonList(s);
  assert(out.length > 0, 'the farm has balloons on it');
  assertEqual(out.length, BALLOON_CAP, 'and never more than the cap');
  for (const b of out) {
    assert(b.colour >= 0 && b.colour < BALLOON_COLOURS, `colour ${b.colour} is on the sheet`);
    assert(s.grid.isWalkable(b.x, b.y, 'farmer'), 'and every one can be walked to');
  }
});

test('a balloon is never put somewhere the farmer cannot reach', () => {
  // The fish had exactly this bug on a real farm: a thing you can see and never
  // get to. Asked of the rule directly rather than watched for in a few hundred
  // random spawns — the spawner picks tiles at random, so an island it happens
  // not to choose proves nothing, and an earlier version of this test passed
  // happily with the check deleted.
  const { s, px, py } = pondFarm(9402, 9, 9);
  const island = { x: px + 4, y: py + 4 };
  s.grid.setGround(island.x, island.y, GROUND.GRASS);

  assert(s.grid.isWalkable(island.x, island.y, 'farmer'), 'the island is dry land');
  assertEqual(findPath(s.grid, { x: s.farmer.x, y: s.farmer.y }, island, { actor: 'farmer' }),
    null, 'and there is no way to it');
  assertEqual(canBalloonSpawn(s, island.x, island.y), false,
    'so no balloon may be put there');

  const shore = { x: s.farmer.x + 1, y: s.farmer.y };
  assertEqual(canBalloonSpawn(s, shore.x, shore.y), true, 'but ground he can walk to is fine');

  // And nothing unreachable turns up over a long run either.
  noteParty(s, '2026-09-09');
  for (let i = 0; i < BALLOON_INTERVAL * 60; i++) tick(s);
  for (const b of balloonList(s)) {
    assert(findPath(s.grid, { x: s.farmer.x, y: s.farmer.y }, { x: b.x, y: b.y },
      { actor: 'farmer' }), `the balloon at ${b.x},${b.y} can be got to`);
  }
});

test('the first balloon of the day is a mythical, the rest are presents', () => {
  const s = farmWithMaterials(9403);
  noteParty(s, '2026-09-09');

  spawnBalloon(s, s.farmer.x + 1, s.farmer.y, 0);
  const first = popBalloon(s, s.farmer.x + 1, s.farmer.y);
  assert(MYTHICALS.includes(first.mythical), `the day's prize: ${first.mythical}`);
  assertEqual(first.gained, null, 'and nothing in the bag for it');

  spawnBalloon(s, s.farmer.x + 2, s.farmer.y, 0);
  const second = popBalloon(s, s.farmer.x + 2, s.farmer.y);
  assertEqual(second.mythical, null, 'the second is an ordinary present');
  assert(Object.keys(second.gained).length > 0, 'with something in it');
});

test('a new day arms a new prize; opening the game twice does not', () => {
  const s = farmWithMaterials(9404);
  noteParty(s, '2026-09-09');
  spawnBalloon(s, s.farmer.x + 1, s.farmer.y, 0);
  assert(popBalloon(s, s.farmer.x + 1, s.farmer.y).mythical, 'day one');

  noteParty(s, '2026-09-09');
  spawnBalloon(s, s.farmer.x + 1, s.farmer.y, 0);
  assertEqual(popBalloon(s, s.farmer.x + 1, s.farmer.y).mythical, null,
    'looking again the same day earns nothing extra');

  noteParty(s, '2026-09-10');
  spawnBalloon(s, s.farmer.x + 1, s.farmer.y, 0);
  assert(popBalloon(s, s.farmer.x + 1, s.farmer.y).mythical, 'the next day does');
});

test('the prizes go through all four kinds before repeating', () => {
  const s = farmWithMaterials(9405);
  const seen = [];
  const days = ['2026-09-05', '2026-09-06', '2026-09-07', '2026-09-08'];
  for (const day of days) {
    noteParty(s, day);
    spawnBalloon(s, s.farmer.x + 1, s.farmer.y, 0);
    seen.push(popBalloon(s, s.farmer.x + 1, s.farmer.y).mythical);
  }
  assertEqual([...seen].sort(), [...MYTHICALS].sort(), 'one of each, in some order');

  // Only four exist and the week is nine days, so day five starts again.
  noteParty(s, '2026-09-09');
  spawnBalloon(s, s.farmer.x + 1, s.farmer.y, 0);
  const fifth = popBalloon(s, s.farmer.x + 1, s.farmer.y).mythical;
  assert(MYTHICALS.includes(fifth), 'the fifth day repeats rather than giving nothing');
});

test('popping a balloon through the real queue delivers what was in it', () => {
  const s = farmWithMaterials(9406);
  noteParty(s, '2026-09-09');
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  spawnBalloon(s, x, y, 3);

  // The day's mythical first, so the second pop is an ordinary present.
  const spec = taskForTile(s, x, y, 'auto');
  assertEqual(spec.type, 'pop', 'a tap on a balloon pops it');
  assertEqual(spec.detail, 'a balloon', 'and does not say what is inside');
  addTask(s, spec);
  let n = 0;
  while (s.tasks.length && n < 4000) { tick(s); n++; }

  assertEqual(balloonAt(s, x, y), null, 'the balloon is gone');
  assertEqual(s.animals.length, 1, 'and a mythical is standing on the farm');
  assert(MYTHICALS.includes(s.animals[0].type), `${s.animals[0].type} is a mythical`);
  assertEqual(count(s, 'balloons'), 1, 'the popping counted');
});

test('an ordinary present goes into the bag', () => {
  const s = farmWithMaterials(9407);
  noteParty(s, '2026-09-09');
  s.party.prizePending = false;          // the day's mythical is already given
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  spawnBalloon(s, x, y, 1);

  const before = Object.values(s.inventory).reduce((a, b) => a + b, 0);
  addTask(s, taskForTile(s, x, y, 'auto'));
  let n = 0;
  while (s.tasks.length && n < 4000) { tick(s); n++; }

  const after = Object.values(s.inventory).reduce((a, b) => a + b, 0);
  assert(after > before, `something arrived (${before} -> ${after})`);
  assertEqual(s.animals.length, 0, 'and no animal came out of it');
});

test('every animal draws from the sheet its definition names', () => {
  // This is the one the browser caught and the tests could not: the mythicals
  // were taught to the placement ghost and not to the farm itself, so every
  // unicorn on the ground turned up as a sheep — row 0 of the farm sheet.
  // Nothing threw and nothing failed; it was simply the wrong picture. Both
  // draw paths go through animalSprite now, so this holds them to the table.
  for (const [type, def] of Object.entries(ANIMALS)) {
    const [col, row, sheet] = animalSprite(def, 2);
    if (def.sheet) {
      assertEqual(sheet, def.sheet, `${type} draws from its own sheet`);
      assertEqual(col, def.col, `${type} pins its column rather than taking the colour`);
    } else {
      assertEqual(sheet, 'animals', `${type} draws from the farm sheet`);
      assertEqual(col, 2, `${type} takes its column from the colour it was born`);
    }
    assertEqual(row, def.row, `${type} draws from row ${def.row}`);
  }

  // And no two of them land on the same sprite, which is the failure that puts
  // a pegasus where the unicorn should be.
  const seen = Object.values(ANIMALS).map((def) => animalSprite(def, 0).join('/'));
  assertEqual(new Set(seen).size, seen.length, 'every animal has a sprite of its own');
});

test('a stable full of mythicals does not use up the barn', () => {
  // Nine days of balloons can leave nine of them standing about, and a present
  // that stops her buying a chicken is not a present.
  const s = barnyard(9411, 1);            // one barn: a handful of stalls
  const capacity = animalCapacity(s);
  assert(capacity > 0 && capacity < 20, `a small barn (${capacity})`);

  for (let i = 0; i < capacity + 3; i++) {
    makeAnimal(s, MYTHICALS[i % MYTHICALS.length], s.farmer.x, s.farmer.y + 3, 0);
  }
  assert(s.animals.length > capacity, 'more mythicals than there are stalls');
  assertEqual(stockCount(s), 0, 'and none of them counts as stock');
  assert(canBuyAnimal(s, 'chicken').ok, 'so a chicken can still be bought');

  // Bought animals still fill it up the way they always did.
  for (let i = 0; i < capacity; i++) makeAnimal(s, 'chicken', s.farmer.x, s.farmer.y + 4);
  assertEqual(stockCount(s), capacity, 'the barn is full of chickens');
  assert(!canBuyAnimal(s, 'chicken').ok, 'and now it is full');
});

test('a mythical is a real animal that eats, drinks and cannot be bought', () => {
  for (const type of MYTHICALS) {
    const def = ANIMALS[type];
    assert(def, `${type} is in the animal table`);
    assert(def.gift, `${type} is a gift, not stock`);
    assert(GIFT_ANIMALS.has(type), `${type} is filtered out of the shop`);
    assertEqual(def.produces, undefined, `${type} produces nothing, like a horse`);
    assert(def.eats > 0 && def.drinks > 0, `${type} still wants feeding`);
    assert(def.grazes, `${type} eats from a bale like a horse`);
  }
  assert(ANIMALS.hippocampus.swims, 'the hippocampus takes to the water');
  for (const type of ['unicorn', 'pegasus', 'nightmare']) {
    assert(!ANIMALS[type].swims, `a ${type} stays on dry land`);
  }
});

test('a hippocampus makes for the water and stays there', () => {
  const { s, px, py } = pondFarm(9408, 4, 4);
  const horse = makeAnimal(s, 'hippocampus', s.farmer.x, s.farmer.y, 0);
  horse.food = FOOD_DURATION;
  horse.water = WATER_DURATION;

  for (let i = 0; i < 400; i++) tick(s);
  assert(isWater(s.grid.getGround(horse.x, horse.y)),
    `it should be swimming, not standing at ${horse.x},${horse.y}`);

  // And it stays put rather than drifting back inland the way a plain horse
  // would if it wandered onto a pond.
  for (let i = 0; i < 400; i++) tick(s);
  assert(isWater(s.grid.getGround(horse.x, horse.y)), 'still in the water later on');
});

test('balloons survive a save and reload; the party flag does not', () => {
  const s = farmWithMaterials(9409);
  noteParty(s, '2026-09-09');
  spawnBalloon(s, s.farmer.x + 1, s.farmer.y, 7);

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(balloonAt(back, s.farmer.x + 1, s.farmer.y), { colour: 7 },
    'the balloon is still there');
  assertEqual(back.party.given, s.party.given, 'and so is what has been given');

  // `on` is recomputed from the real date at boot, so a save carried past the
  // end of the week must not keep spawning.
  assertEqual(noteParty(back, '2026-11-01').on, false, 'November is not the week');
  assertEqual(back.party.on, false);
});

test('a farm saved before the birthday week loads without one', () => {
  const data = serialize(farmWithMaterials(9410));
  delete data.balloons;
  delete data.party;
  const back = deserialize(JSON.parse(JSON.stringify(data)));
  assertEqual(balloonList(back), [], 'no balloons');
  assertEqual(noteParty(back, '2026-09-09').on, true, 'and the week still starts');
});

// --- October: jack-o'-lanterns and gourds ---------------------------------

/** Ticks until the queue is empty, or a ceiling. */
function runQueue(s, max = 4000) {
  let n = 0;
  while (s.tasks.length && n < max) { tick(s); n++; }
}

test("the jack-o'-lanterns are out for October and no other month", () => {
  assert(isHalloweenSeason('2026-10-01'), 'the first');
  assert(isHalloweenSeason('2026-10-31'), 'Halloween itself');
  assert(isHalloweenSeason('2027-10-15'), 'and every year, with nothing to edit');
  assert(!isHalloweenSeason('2026-09-30'), 'the last of September is too early');
  assert(!isHalloweenSeason('2026-11-01'), 'the first of November is too late');

  const s = farmWithMaterials(9500);
  assertEqual(noteHalloween(s, '2026-10-11'), { on: true, fresh: true, halloween: false }, 'first look of the day');
  assertEqual(noteHalloween(s, '2026-10-11').fresh, false, 'opening it twice is not a fresh day');
  assertEqual(noteHalloween(s, '2026-10-31').halloween, true, 'the 31st is the night');
  assertEqual(noteHalloween(s, '2026-11-01').on, false, 'and then it stops');
});

test("lanterns appear in October, up to the cap, on ground anybody can reach", () => {
  const s = farmWithMaterials(9501);
  noteHalloween(s, '2026-06-01');
  for (let i = 0; i < LANTERN_INTERVAL * 30; i++) tick(s);
  assertEqual(lanternList(s).length, 0, 'none in June');

  noteHalloween(s, '2026-10-11');
  for (let i = 0; i < LANTERN_INTERVAL * 200; i++) tick(s);
  const out = lanternList(s);
  assertEqual(out.length, LANTERN_CAP, 'October fills to the cap and stops');
  for (const l of out) {
    assert(l.face >= 0 && l.face < LANTERN_FACES, `face ${l.face} is on the sheet`);
    assertEqual(s.grid.getGround(l.x, l.y), GROUND.GRASS, 'on open grass');
    assert(findPath(s.grid, { x: s.farmer.x, y: s.farmer.y }, { x: l.x, y: l.y }, { actor: 'farmer' }),
      `the one at ${l.x},${l.y} can be got to`);
  }
});

test('a lantern is never put on top of something, or where he cannot reach', () => {
  const { s, px, py } = pondFarm(9502, 9, 9);
  const island = { x: px + 4, y: py + 4 };
  s.grid.setGround(island.x, island.y, GROUND.GRASS);
  assertEqual(canLanternSpawn(s, island.x, island.y), false, 'not on an island');

  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  assert(canLanternSpawn(s, x, y), 'open grass he can walk to is fine');
  spawnBalloon(s, x, y, 0);
  assertEqual(canLanternSpawn(s, x, y), false, 'but not under a balloon');
  popBalloon(s, x, y);
  spawnLantern(s, x, y, 0);
  assertEqual(canLanternSpawn(s, x, y), false, 'nor on another lantern');
  assertEqual(canBalloonSpawn(s, x, y), false, 'and a balloon will not sit on one');

  // It sits on the ground, so unlike a balloon it needs the ground empty.
  const bed = { x: s.farmer.x - 2, y: s.farmer.y };
  s.grid.setGround(bed.x, bed.y, GROUND.TILLED);
  plantCrop(s, bed.x, bed.y, 'carrot');
  assert(canBalloonSpawn(s, bed.x, bed.y), 'a balloon may float over a crop');
  assertEqual(canLanternSpawn(s, bed.x, bed.y), false, 'a lantern may not sit on one');
  const path = { x: s.farmer.x, y: s.farmer.y + 2 };
  s.grid.setGround(path.x, path.y, GROUND.DIRT);
  assertEqual(canLanternSpawn(s, path.x, path.y), false, 'nor on a path, where mushrooms never grow either');
});

test('nothing grows up through a lantern', () => {
  const s = farmWithMaterials(9503);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  assert(canSprout(s, x, y) && canSproutShroom(s, x, y), 'open grass, before');
  spawnLantern(s, x, y, 1);
  assertEqual(canSprout(s, x, y), false, 'no weed');
  assertEqual(canSproutShroom(s, x, y), false, 'no mushroom');
  assertEqual(canPlaceDecor(s, x, y, 'bush'), false, 'and no bought bush on top of it');
});

test("popping a jack-o'-lantern through the real queue gives gourd seed", () => {
  const s = farmWithMaterials(9504);
  noteHalloween(s, '2026-10-11');
  noteParty(s, '2026-10-11');
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  spawnLantern(s, x, y, 2);

  const spec = taskForTile(s, x, y, 'auto');
  assertEqual(spec.type, 'pop', 'a tap on a lantern pops it');
  assertEqual(spec.detail, "a jack-o'-lantern", 'and says what it is');
  const before = { ...s.inventory };
  addTask(s, spec);
  runQueue(s);

  assertEqual(lanternAt(s, x, y), null, 'the lantern is gone');
  const got = Object.keys(s.inventory).filter((id) => (s.inventory[id] || 0) > (before[id] || 0));
  assertEqual(got.length, 1, 'one packet');
  const crop = got[0].replace(/_seed$/, '');
  assert(got[0].endsWith('_seed') && isGourd(crop), `${got[0]} is gourd seed`);
  const qty = s.inventory[got[0]] - (before[got[0]] || 0);
  assert(qty >= LANTERN_SEEDS.lo && qty <= LANTERN_SEEDS.hi, `${qty} seeds`);
  assertEqual(count(s, 'lanterns'), 1, 'the popping counted as a lantern');
  assertEqual(count(s, 'balloons'), 0, 'and not as a balloon');
});

test('every gourd comes out of a lantern sooner or later', () => {
  const s = farmWithMaterials(9505);
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    spawnLantern(s, s.farmer.x + 1, s.farmer.y, 0);
    for (const id of Object.keys(popLantern(s, s.farmer.x + 1, s.farmer.y))) seen.add(id);
  }
  assertEqual([...seen].sort(), GOURDS.map((g) => seedIdFor(g)).sort(), 'all eight');
});

test('gourds grow like any crop, from seed to harvest', () => {
  for (const type of GOURDS) {
    const s = farmWithMaterials(9506);
    const x = s.farmer.x + 2;
    const y = s.farmer.y;
    s.grid.setGround(x, y, GROUND.TILLED);
    plantCrop(s, x, y, type);
    waterTile(s, x, y);
    for (let i = 0; i < CROPS[type].growTicks; i++) updateCrops(s);
    assert(isRipe(cropAt(s, x, y)), `${type} ripens`);
    const got = harvestCrop(s, x, y);
    assert(got[type] >= CROPS[type].yield[0], `${type} harvests`);
    assert(ITEMS[type]?.sell > 0, `${type} is worth something`);
  }
});

test('gourds are not for sale and not on the market', () => {
  const s = newGame(9507);
  s.money = 100000;
  for (let r = 0; r < 40; r++) {
    s.tickCount = r * ROTATION_TICKS;
    assert(!stockedSeedCrops(s).some(isGourd), `no gourd in rotation ${r}`);
  }
  assert(!buy(s, 'pumpkin_seed', 1).ok, 'pumpkin seed cannot be bought');
  for (const g of GOURDS) assert(!TRADED.includes(g), `${g} has a fixed price`);
  assertEqual(GOURDS.length, Object.keys(CROPS).filter(isGourd).length, 'GOURDS lists every gourd');
});

test('the gourd and lantern sheets are exactly what the tool draws', () => {
  // The grids in tools/make-gourds.mjs are the source. A grid edited without
  // rerunning the tool would leave the farm drawing the old shape.
  for (const [file, want] of [['assets/flora/gourds.png', drawGourdSheet()],
    ['assets/flora/jackolanterns.png', drawLanternSheet()]]) {
    const got = decodePng(file);
    assertEqual([got.width, got.height], [want.width, want.height], `${file} size`);
    assert(Buffer.from(got.rgba).equals(want.rgba), `${file} pixels`);
  }
  const { w, h } = pngSize('assets/flora/gourds.png');
  assertEqual(h / TILE, GOURDS.length, 'a row per gourd');
  assertEqual(w / TILE, GOURD_STAGES, 'a column per stage');
  assertEqual(pngSize('assets/flora/jackolanterns.png').w / TILE, LANTERN_FACES, 'a column per face');
  assertEqual(Object.keys(LANTERN_FACE_DESIGNS).length, LANTERN_FACES, 'and a design per face');
  for (const g of GOURDS) assert(GOURD_RIPE[g], `${g} has a design`);
});

test('lanterns survive a save and reload; the October flag does not', () => {
  const s = farmWithMaterials(9508);
  noteHalloween(s, '2026-10-11');
  spawnLantern(s, s.farmer.x + 1, s.farmer.y, 3);
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(lanternAt(back, s.farmer.x + 1, s.farmer.y), { face: 3 }, 'still there');
  assertEqual(noteHalloween(back, '2026-11-02').on, false, 'November stops the spawning');

  const old = serialize(farmWithMaterials(9509));
  delete old.lanterns;
  delete old.halloween;
  delete old.gourdDecor;
  const loaded = deserialize(JSON.parse(JSON.stringify(old)));
  assertEqual(lanternList(loaded), [], 'a farm from before October has none');
  assertEqual(gourdDecorList(loaded), [], 'and no gourds set out');
  assertEqual(noteHalloween(loaded, '2026-10-01').on, true, 'and October still comes');
});

test('a gourd from the bag can be set out, and cleared for its seed', () => {
  const s = farmWithMaterials(9510);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  s.inventory.pumpkin = 2;

  assert(!placeGourd(s, 'carrot', x, y).ok, 'a carrot is not a decoration');
  assert(placeGourd(s, 'pumpkin', x, y).ok, 'a pumpkin is');
  assertEqual(decorGourdAt(s, x, y), 'pumpkin', 'it is on the farm');
  assertEqual(s.inventory.pumpkin, 1, 'and one fewer in the bag');
  assert(!placeGourd(s, 'pumpkin', x, y).ok, 'not two to a tile');
  s.inventory.pumpkin = 0;
  assert(!placeGourd(s, 'pumpkin', x + 1, y).ok, 'and not one she does not have');

  // Nothing grows up through it, and nothing is put on top.
  assertEqual(canSprout(s, x, y), false, 'no weed');
  assertEqual(canSproutShroom(s, x, y), false, 'no mushroom');
  assertEqual(canLanternSpawn(s, x, y), false, 'no lantern');
  assertEqual(canPlaceDecor(s, x, y, 'pot'), false, 'no pot');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(decorGourdAt(back, x, y), 'pumpkin', 'it survives a save');

  const spec = taskForTile(s, x, y, 'clear');
  assertEqual(spec.type, 'clear', 'the clear tool takes it away');
  assertEqual(spec.detail, 'pumpkin');
  addTask(s, spec);
  runQueue(s);
  assertEqual(decorGourdAt(s, x, y), null, 'gone');
  const seeds = s.inventory.pumpkin_seed || 0;
  assert(seeds >= DECOR_SEEDS.lo && seeds <= DECOR_SEEDS.hi, `${seeds} pumpkin seeds back`);
  assertEqual(s.inventory.pumpkin, 0, 'and not the pumpkin itself');
});

test('a gourd may stand on a road but not in water, on a crop, or on a site', () => {
  const s = farmWithMaterials(9511);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.DIRT);
  assert(canPlaceGourd(s, x, y), 'a dirt path is fine');
  s.grid.setGround(x, y, GROUND.TILLED);
  plantCrop(s, x, y, 'carrot');
  assertEqual(canPlaceGourd(s, x, y), false, 'not on a crop');
  s.grid.setGround(x + 1, y, GROUND.WATER);
  assertEqual(canPlaceGourd(s, x + 1, y), false, 'not in water');
});

// --- the Events journal ------------------------------------------------------

test('the lantern faces in the sim are the faces the tool draws, in order', () => {
  assertEqual(LANTERN_FACES, 12, 'twelve to find');
  assertEqual(Object.keys(LANTERN_FACE_DESIGNS), LANTERN_NAMES, 'same names, same columns');
});

test('popping a lantern marks its face off in the Events journal', () => {
  const s = farmWithMaterials(9520);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  spawnLantern(s, x, y, 9);
  addTask(s, taskForTile(s, x, y, 'auto'));
  runQueue(s);
  assertEqual(lanternCount(s, LANTERN_NAMES[9]), 1, `the ${LANTERN_NAMES[9]} one is found`);
  assertEqual(lanternCount(s, LANTERN_NAMES[0]), 0, 'and nothing else');
});

test('a gourd counts as found when it is harvested, through the real queue', () => {
  const s = farmWithMaterials(9521);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.grid.setGround(x, y, GROUND.TILLED);
  plantCrop(s, x, y, 'swan');
  const crop = cropAt(s, x, y);
  crop.watered = true;
  crop.age = CROPS.swan.growTicks;
  crop.ripeAt = s.tickCount;
  assertEqual(gourdCount(s, 'swan'), 0, 'not yet');
  addTask(s, taskForTile(s, x, y, 'harvest'));
  runQueue(s);
  assert(gourdCount(s, 'swan') >= CROPS.swan.yield[0], 'grown, as many as were picked');

  recordHarvest(s, 'carrot', 5);
  assertEqual(eventRows(s)[1].shelves[1].items.every((i) => i.id !== 'carrot'), true, 'a carrot is not a gourd');
});

test('a mythical out of a balloon is marked off under the birthday', () => {
  const s = farmWithMaterials(9522);
  noteParty(s, '2026-09-09');
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  spawnBalloon(s, x, y, 0);
  addTask(s, taskForTile(s, x, y, 'auto'));
  runQueue(s);
  const type = s.animals[0].type;
  assertEqual(mythicalCount(s, type), 1, `the ${type} is in the journal`);
});

test('finding every mythical horse earns its award', () => {
  const s = farmWithMaterials(9528);
  for (const type of MYTHICALS.slice(1)) recordMythical(s, type);
  checkAchievements(s);
  assert(!foundEveryMythical(s) && !isEarned(s, 'mythical_master'), 'three of four is not all');
  recordMythical(s, MYTHICALS[0]);
  checkAchievements(s);
  assert(isEarned(s, 'mythical_master'), 'all four is');
});

test('a farm that already has all four horses earns it at boot', () => {
  // Her birthday week came before this award. The backfill counts the horses
  // on the farm, and the day streak noted at boot runs the checks.
  const s = farmWithMaterials(9529);
  MYTHICALS.forEach((type, i) => makeAnimal(s, type, s.farmer.x + 2 + i, s.farmer.y + 1, 0));
  const data = JSON.parse(JSON.stringify(serialize(s)));
  delete data.events;
  const back = deserialize(data);
  assert(!isEarned(back, 'mythical_master'), 'not handed out by loading alone');
  notePlayDay(back, '2026-10-12');
  assert(isEarned(back, 'mythical_master'), 'but the first check after it');
});

test('finding every lantern face earns its award', () => {
  const s = farmWithMaterials(9527);
  for (let f = 1; f < LANTERN_FACES; f++) recordLantern(s, f);
  checkAchievements(s);
  assert(!foundEveryFace(s) && !isEarned(s, 'face_collector'), 'eleven of twelve is not all');
  recordLantern(s, 0);
  checkAchievements(s);
  assert(isEarned(s, 'face_collector'), 'all twelve is');
});

test('growing every gourd earns its award', () => {
  const s = farmWithMaterials(9523);
  for (const g of GOURDS.slice(1)) recordHarvest(s, g, 1);
  checkAchievements(s);
  assert(!grewEveryGourd(s) && !isEarned(s, 'gourd_master'), 'seven of eight is not all');
  recordHarvest(s, GOURDS[0], 1);
  checkAchievements(s);
  assert(isEarned(s, 'gourd_master'), 'all eight is');
});

test('a farm from before the Events journal counts its mythicals once, from the animals', () => {
  // The one-off backfill: she had her birthday week before this record
  // existed, so the horses standing on the farm are what she was given.
  const s = farmWithMaterials(9524);
  for (const [type, dx] of [['unicorn', 2], ['pegasus', 3], ['pegasus', 4], ['hippocampus', 5]]) {
    makeAnimal(s, type, s.farmer.x + dx, s.farmer.y + 1, 0);
  }
  s.party.given = ['unicorn', 'pegasus', 'nightmare'];   // what the balloons remember
  const data = JSON.parse(JSON.stringify(serialize(s)));
  delete data.events;

  const back = deserialize(data);
  assertEqual(mythicalCount(back, 'unicorn'), 1, 'one unicorn');
  assertEqual(mythicalCount(back, 'pegasus'), 2, 'two pegasi, counted off the farm');
  assertEqual(mythicalCount(back, 'nightmare'), 1, "the balloons' own list counts too");
  assertEqual(mythicalCount(back, 'hippocampus'), 1, 'and the hippocampus');

  // Exactly once: loading again, or calling it again, never adds to it.
  assertEqual(backfillBirthday(back), false, 'already done');
  const again = deserialize(JSON.parse(JSON.stringify(serialize(back))));
  assertEqual(mythicalCount(again, 'pegasus'), 2, 'not counted twice');

  // A brand-new farm has nothing to backfill, and its later presents count normally.
  const fresh = newGame(9525);
  assertEqual(fresh.events.birthdayChecked, true, 'a new farm starts with it done');
});

test('the Events tab lists each event with every thing it can turn up', () => {
  const s = farmWithMaterials(9526);
  recordLantern(s, 0);
  const rows = eventRows(s);
  assertEqual(rows.map((e) => e.id), ['birthday', 'halloween', 'thanksgiving', 'christmas'], 'in calendar order');
  assertEqual(rows[0].shelves[0].items.length, MYTHICALS.length, 'every mythical');
  assertEqual(rows[1].shelves[0].items.length, LANTERN_FACES, 'every face');
  assertEqual(rows[1].shelves[1].items.length, GOURDS.length, 'every gourd');
  assertEqual(rows[1].shelves[0].items[0].count, 1, 'with what has been found');
});

test('the Events art in the css matches the sheets', () => {
  // Sliding one background image, like the other journals: the size has to
  // name the whole sheet, or every slot shows a slice of its neighbour.
  const css = readFileSync('css/style.css', 'utf8');
  for (const [sheet, file] of [['mythical', 'assets/animals/mythical.png'],
    ['lanterns', 'assets/flora/jackolanterns.png'], ['gourds', 'assets/flora/gourds.png'],
    ['leaves', 'assets/flora/leaves.png'], ['turkeys', 'assets/animals/turkeys.png'],
    ['holidaydecor', 'assets/flora/holidaydecor.png'], ['snowflakes', 'assets/flora/snowflakes.png'],
    ['holiday', 'assets/animals/holiday.png']]) {
    const m = css.match(new RegExp(`\\.wild-art\\.sheet-${sheet}\\s*\\{[^}]*background-size:\\s*(\\d+)px\\s+(\\d+)px`));
    assert(m, `${sheet} has a background-size`);
    const { w, h } = pngSize(file);
    assertEqual([+m[1], +m[2]], [w * 3, h * 3], `${sheet} at three times`);
  }
});

// --- hungry animals during catch-up --------------------------------------

test('a hungry animal looks for a trough every tick live, and once a minute in a replay', async () => {
  const build = () => {
    const s = farmWithMaterials(9970);
    s.animals = [];
    const cow = makeAnimal(s, 'cow', s.farmer.x + 3, s.farmer.y + 3, 0);
    cow.food = 0;                                // hungry, not thirsty
    cow.water = WATER_DURATION;
    return { s, cow };
  };
  const stock = (s, x, y) => {
    placeStructure(s, 'feedTrough', x, y);
    s.troughs[`${x},${y}`].level = TROUGH_CAPACITY;
  };

  // Live: nothing to find leaves no mark, and a trough put down is headed for
  // on the very next tick.
  const live = build();
  for (let i = 0; i < 5; i++) updateAnimals(live.s);
  assertEqual(live.cow.feedSearchAt ?? null, null, 'no wait is ever started in live play');
  stock(live.s, live.cow.x + 6, live.cow.y);
  live.s.tickCount++;
  updateAnimals(live.s);
  assert(live.cow.goal?.want === 'food', 'the new trough is noticed at once');

  // In a replay: the failed look is remembered, a trough that appears inside
  // the wait is not noticed until it is over, and then it is.
  const away = build();
  suspend();
  try {
    updateAnimals(away.s);
    assertEqual(away.cow.feedSearchAt, away.s.tickCount, 'the failed look is noted');
    stock(away.s, away.cow.x + 6, away.cow.y + 6);
    for (let i = 1; i < SEEK_COOLDOWN; i++) {
      away.s.tickCount++;
      updateAnimals(away.s);
      // Wandering could bring it right up to the trough, where it eats at
      // once whatever the wait says — which is the point, not a failure.
      if (away.cow.food > 0) break;
      assert(!away.cow.goal, `no new search inside the wait (tick ${i})`);
    }
    if (away.cow.food === 0) {
      away.s.tickCount++;
      updateAnimals(away.s);
      assert(away.cow.goal?.want === 'food', 'and when the wait is over it sets off');
      assertEqual(away.cow.feedSearchAt, null, 'with the wait cleared');
    }
  } finally {
    resume();
  }
});

test('an animal beside a full trough eats at once, wait or no wait', () => {
  const s = farmWithMaterials(9971);
  s.animals = [];
  const x = s.farmer.x + 3;
  const y = s.farmer.y + 3;
  placeStructure(s, 'feedTrough', x, y);
  s.troughs[`${x},${y}`].level = TROUGH_CAPACITY;
  const cow = makeAnimal(s, 'cow', x, y + 1, 0);
  cow.food = 0;
  cow.water = WATER_DURATION;
  cow.feedSearchAt = s.tickCount;                // a search has only just failed
  suspend();
  try { updateAnimals(s); } finally { resume(); }
  assertEqual(cow.food, FOOD_DURATION, 'it ate from the trough it was standing at');
});

// --- November: leaves and turkeys -------------------------------------------

test('Thanksgiving is the fourth Thursday of November, whatever the year', () => {
  assertEqual(thanksgivingDay(2026), 26, '2026');
  assertEqual(thanksgivingDay(2027), 25, '2027');
  assertEqual(thanksgivingDay(2028), 23, '2028, where the month starts on a Wednesday');
  assertEqual(thanksgivingDay(2029), 22, '2029, the earliest it can be');
  assertEqual(thanksgivingDay(2023), 23, 'and one that has already happened');
  for (let y = 2024; y < 2060; y++) {
    const d = thanksgivingDay(y);
    assert(d >= 22 && d <= 28, `${y}: the ${d}th is in range`);
    assertEqual(new Date(Date.UTC(y, 10, d)).getUTCDay(), 4, `${y}: and a Thursday`);
  }
});

test('the event runs for the whole of November, and no longer', () => {
  assert(isThanksgivingSeason('2026-11-01'), 'the first');
  assert(isThanksgivingSeason('2026-11-15'), 'the middle');
  assert(isThanksgivingSeason('2026-11-26'), 'Thanksgiving itself');
  assert(isThanksgivingSeason('2026-11-27'), 'the day after carries on');
  assert(isThanksgivingSeason('2026-11-30'), 'right to the end of the month');
  assert(isThanksgivingSeason('2029-11-30'), 'even when Thanksgiving is as early as the 22nd');
  assert(!isThanksgivingSeason('2026-10-31'), 'Halloween is too early');
  assert(!isThanksgivingSeason('2026-12-01'), 'December is too late');
  assert(isThanksgiving('2026-11-26') && !isThanksgiving('2026-11-25'), 'only one day is the day');

  const s = farmWithMaterials(9700);
  assertEqual(noteThanksgiving(s, '2026-11-15'), { on: true, fresh: true, thanksgiving: false }, 'first look of the day');
  assertEqual(noteThanksgiving(s, '2026-11-15').fresh, false, 'opening it twice is not a fresh day');
  assertEqual(noteThanksgiving(s, '2026-11-26').thanksgiving, true, 'the 26th is the day');
  assertEqual(noteThanksgiving(s, '2026-11-27'), { on: true, fresh: true, thanksgiving: false }, 'the day after is another day of it');
  assertEqual(noteThanksgiving(s, '2026-12-01').on, false, 'and December stops it');
});

test('leaves fall in November, up to the cap, on ground anybody can reach', () => {
  const s = farmWithMaterials(9701);
  noteThanksgiving(s, '2026-06-01');
  for (let i = 0; i < LEAF_INTERVAL * 30; i++) tick(s);
  assertEqual(leafList(s).length, 0, 'none in June');

  noteThanksgiving(s, '2026-11-15');
  for (let i = 0; i < LEAF_INTERVAL * 200; i++) tick(s);
  const out = leafList(s);
  assertEqual(out.length, LEAF_CAP, 'November fills to the cap and stops');
  for (const l of out) {
    assert(LEAF_KINDS[l.kind], `${l.kind} is a real tree`);
    assertEqual(s.grid.getGround(l.x, l.y), GROUND.GRASS, 'on open grass');
    assert(findPath(s.grid, { x: s.farmer.x, y: s.farmer.y }, { x: l.x, y: l.y }, { actor: 'farmer' }),
      `the one at ${l.x},${l.y} can be got to`);
  }
});

test('a leaf never lands on something, and nothing lands or grows on a leaf', () => {
  const s = farmWithMaterials(9702);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  assert(canLeafFall(s, x, y), 'open grass he can walk to is fine');
  spawnLantern(s, x, y, 0);
  assertEqual(canLeafFall(s, x, y), false, 'but not on a lantern');
  popLantern(s, x, y);

  assert(dropLeaf(s, x, y, 'ginkgo'), 'a ginkgo leaf lands');
  assertEqual(dropLeaf(s, x + 1, y, 'plastic'), false, 'something that is no tree does not');
  assertEqual(canLeafFall(s, x, y), false, 'not two to a tile');
  assertEqual(canLanternSpawn(s, x, y), false, 'no lantern on it');
  assertEqual(canBalloonSpawn(s, x, y), false, 'no balloon over it');
  assertEqual(canSprout(s, x, y), false, 'no weed');
  assertEqual(canSproutShroom(s, x, y), false, 'no mushroom');
  assertEqual(canPlaceDecor(s, x, y, 'bush'), false, 'no bought bush');
  assertEqual(canPlaceGourd(s, x, y), false, 'and no gourd set out');

  const path = { x: s.farmer.x, y: s.farmer.y + 2 };
  s.grid.setGround(path.x, path.y, GROUND.DIRT);
  assertEqual(canLeafFall(s, path.x, path.y), false, 'nor does one land on a path');
});

test('picking up a leaf through the real queue puts it in the journal and nothing in the bag', () => {
  const s = farmWithMaterials(9703);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  dropLeaf(s, x, y, 'sassafras');

  const spec = taskForTile(s, x, y, 'auto');
  assertEqual(spec.type, 'leaf', 'a tap on a leaf picks it up');
  assertEqual(taskLabel(spec), 'Pick up a sassafras leaf', 'and says which tree');
  const before = JSON.stringify(s.inventory);
  const heard = [];
  const off = on('leaf:collected', (e) => heard.push(e));
  addTask(s, spec);
  runQueue(s);
  off();

  assertEqual(leafAt(s, x, y), null, 'the leaf is gone');
  assertEqual(JSON.stringify(s.inventory), before, 'the bag is as it was');
  assertEqual(leafCount(s, 'sassafras'), 1, 'it is in the journal');
  assertEqual(leavesCollected(s), 1, 'one leaf in all');
  assertEqual(count(s, 'leaves'), 1, 'and it counted toward the ladder');
  assertEqual(heard, [{ kind: 'sassafras', name: 'Sassafras', first: true }], 'she is told, once');

  dropLeaf(s, x, y, 'sassafras');
  const again = [];
  const off2 = on('leaf:collected', (e) => again.push(e));
  addTask(s, taskForTile(s, x, y, 'auto'));
  runQueue(s);
  off2();
  assertEqual(again[0].first, false, 'the second of a kind is not a new find');
  assertEqual(leafCount(s, 'sassafras'), 2, 'but it is counted');
});

test('every tree drops a leaf sooner or later', () => {
  const s = farmWithMaterials(9704);
  noteThanksgiving(s, '2026-11-15');
  const seen = new Set();
  for (let i = 0; i < LEAF_INTERVAL * 600 && seen.size < LEAF_IDS.length; i++) {
    tick(s);
    for (const l of leafList(s)) { seen.add(l.kind); collectLeaf(s, l.x, l.y); }
  }
  assertEqual([...seen].sort(), [...LEAF_IDS].sort(), 'all twelve');
});

test('the leaf awards: a ladder, one of every tree, and five of every tree', () => {
  const s = farmWithMaterials(9705);
  for (const id of LEAF_IDS.slice(1)) recordLeaf(s, id);
  checkAchievements(s);
  assert(!foundEveryLeaf(s) && !isEarned(s, 'arboretum'), 'eleven of twelve is not all');
  recordLeaf(s, LEAF_IDS[0]);
  checkAchievements(s);
  assert(isEarned(s, 'arboretum'), 'all twelve is');
  assert(!isEarned(s, 'pressed_collection'), 'one of each is not five of each');
  for (const id of LEAF_IDS) for (let i = 0; i < 4; i++) recordLeaf(s, id);
  checkAchievements(s);
  assert(isEarned(s, 'pressed_collection'), 'five of each is');
  assertEqual(recordLeaf(s, 'plastic'), 0, 'and something off no tree counts for nothing');

  const t = farmWithMaterials(9706);
  for (const [n, id] of [[10, 'leaf_peeper'], [50, 'new_leaf'], [100, 'unbeleafable']]) {
    assert(!isEarned(t, id), `${id} not before ${n}`);
    bump(t, 'leaves', n - count(t, 'leaves'));
    assert(isEarned(t, id), `${id} at ${n}`);
  }
});

test('leaves survive a save and reload; the November flag is set by the date', () => {
  const s = farmWithMaterials(9707);
  noteThanksgiving(s, '2026-11-15');
  dropLeaf(s, s.farmer.x + 1, s.farmer.y, 'beech');
  recordLeaf(s, 'willow');
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(leafAt(back, s.farmer.x + 1, s.farmer.y), { kind: 'beech' }, 'still lying there');
  assertEqual(leafCount(back, 'willow'), 1, 'and the journal remembers');
  assertEqual(noteThanksgiving(back, '2026-12-01').on, false, 'December stops the falling');
  assertEqual(leafAt(back, s.farmer.x + 1, s.farmer.y), { kind: 'beech' }, 'but nothing rakes up what fell');

  const old = serialize(farmWithMaterials(9708));
  delete old.leaves;
  delete old.thanksgiving;
  delete old.events.thanksgiving;
  const loaded = deserialize(JSON.parse(JSON.stringify(old)));
  assertEqual(leafList(loaded), [], 'a farm from before November has none');
  assertEqual(leavesCollected(loaded), 0, 'and an empty shelf rather than a crash');
  assertEqual(noteThanksgiving(loaded, '2026-11-01').on, true, 'and November still comes');

  const odd = serialize(farmWithMaterials(9709));
  odd.leaves = { [`${s.farmer.x + 1},${s.farmer.y}`]: { kind: 'plastic' } };
  assertEqual(leafList(deserialize(JSON.parse(JSON.stringify(odd)))), [], 'a leaf off no tree is swept on load');
});

test('every turkey is a real animal kind that nothing rolls for', () => {
  for (const [id, k] of Object.entries(TURKEY_KINDS)) {
    assert(ANIMALS[id] && ANIMALS[id].wild, `${id} is a wild animal kind`);
    assert(!WILD_KINDS[id], `${id} is not in the table chance draws from`);
    assert(k.tame > 0 && Number.isInteger(k.tame), `${id} needs a whole number of fusses`);
    assertEqual(k.sheet, 'turkeys', `${id} is on the turkey sheet`);
    assert(TURKEY_COLOURS[id], `${id} has a coat`);
  }
  const s = quietFarm(9710);
  for (let i = 0; i < 2000; i++) assert(!TURKEY_KINDS[rollKind(s)], 'chance never sends a turkey');
});

test('one turkey a day turns up in the season, and none outside it', () => {
  const s = quietFarm(9711);
  const turkeys = () => s.animals.filter((a) => TURKEY_KINDS[a.type]);

  noteThanksgiving(s, '2026-10-31');
  for (let i = 0; i < TURKEY_RETRY * 20; i++) tick(s);
  assertEqual(turkeys().length, 0, 'none in October');

  noteThanksgiving(s, '2026-11-15');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(s);
  assertEqual(turkeys().length, 1, 'the day brings one, straight away');
  assert(turkeys()[0].wild, 'and it is wild');
  for (let i = 0; i < 3000; i++) tick(s);
  assertEqual(turkeys().length, 1, 'and only one, however long the day');

  noteThanksgiving(s, '2026-11-15');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(s);
  assertEqual(turkeys().length, 1, 'opening the game again the same day brings no second');

  noteThanksgiving(s, '2026-11-16');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(s);
  assertEqual(turkeys().length, 2, 'the next day brings the next');

  const late = quietFarm(9712);
  noteThanksgiving(late, '2026-11-30');
  late.thanksgiving.turkeyDue = true;
  noteThanksgiving(late, '2026-12-01');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(late);
  assertEqual(late.animals.filter((a) => TURKEY_KINDS[a.type]).length, 0, 'one still owed when the month ends never comes');
});

test('a turkey takes no wild animal\'s place, and moves on after a day like one', () => {
  const s = quietFarm(9713);
  noteThanksgiving(s, '2026-11-15');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(s);
  assertEqual(arrivalsToday(s), 0, 'it is not one of the day\'s five');
  for (let i = 0; i < WILD_INTERVAL * 6; i++) tick(s);
  assertEqual(wildOnes(s).filter((a) => WILD_KINDS[a.type]).length, WILD_CAP, 'the cap is still all wildlife');
  for (let i = 0; i < WILD_STAY; i++) tick(s);
  assertEqual(s.animals.filter((a) => TURKEY_KINDS[a.type]).length, 0, 'unmet, it moves on after a day');
});

test('a turkey is won over like any wild animal, and counts as one', () => {
  const s = quietFarm(9714);
  const a = spawnWild(s, 'bourbonred', s.farmer.x + 2, s.farmer.y);
  assert(a && a.wild, 'it can be put down');
  let res;
  let fusses = 0;
  while (a.wild && fusses < 20) { letSettle(s, a); res = befriend(s, a); fusses++; }
  assertEqual(fusses, TURKEY_KINDS.bourbonred.tame, 'as many fusses as its kind asks');
  assert(res.befriended && !a.wild, 'and then it stays');
  assertEqual(count(s, 'turkeys'), 1, 'counted as a turkey');
  assertEqual(count(s, 'befriended'), 1, 'and as a wild animal befriended');
  assert(isEarned(s, 'talking_turkey'), 'the first earns its award');
  assert(hasMet(s, 'bourbonred'), 'it is in the journal as met');
  assertEqual(kindsMet(s), 0, 'but not on the wildlife tab, which is not about turkeys');
  assert(!wildJournalRows(s).some((r) => TURKEY_KINDS[r.id]), 'no turkey row there either');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assert(back.animals.some((x) => x.type === 'bourbonred' && !x.wild), 'it survives a save, still a friend');
  assertEqual(back.wildJournal.bourbonred.befriended, 1, 'and so does its line in the journal');
});

test('the day\'s turkey is a breed she has not won over, while there is one', () => {
  const s = quietFarm(9715);
  s.wildJournal = {};
  for (const id of TURKEY_IDS.slice(1)) s.wildJournal[id] = { met: 1, befriended: 1 };
  for (let i = 0; i < 50; i++) assertEqual(nextTurkey(s), TURKEY_IDS[0], 'the one she is missing');
  assert(!befriendedEveryTurkey(s) && !isEarned(s, 'gobble_gobble'), 'five of six is not all');

  s.wildJournal[TURKEY_IDS[0]] = { met: 1, befriended: 1 };
  checkAchievements(s);
  assert(isEarned(s, 'gobble_gobble'), 'all six is');
  const seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(nextTurkey(s));
  assertEqual(seen.size, TURKEY_IDS.length, 'and after that any breed may come');
});

test('the Thanksgiving shelves list every leaf and every turkey', () => {
  const s = quietFarm(9716);
  recordLeaf(s, 'ginkgo');
  s.wildJournal = { royalpalm: { met: 2, befriended: 1 } };
  const section = eventRows(s).find((e) => e.id === 'thanksgiving');
  const [leaves, turkeys] = section.shelves;
  assertEqual(leaves.items.map((i) => i.id), LEAF_IDS, 'every tree, in sheet order');
  assertEqual(leaves.items.map((i) => i.col), LEAF_IDS.map((_, i) => i), 'each on its own column');
  assertEqual(leaves.items.find((i) => i.id === 'ginkgo').count, 1, 'with what has been found');
  assertEqual(turkeys.items.map((i) => i.id), TURKEY_IDS, 'every breed');
  const palm = turkeys.items.find((i) => i.id === 'royalpalm');
  assertEqual([palm.count, palm.befriended], [2, 1], 'shown once met, with its friends counted');
  assertEqual(turkeys.items.find((i) => i.id === 'blueslate').count, 0, 'and unmet ones stay question marks');
});

test('the leaf and turkey sheets are exactly what the tool draws', () => {
  for (const [file, want] of [['assets/flora/leaves.png', drawLeafSheet()],
    ['assets/animals/turkeys.png', drawTurkeySheet()]]) {
    const got = decodePng(file);
    assertEqual([got.width, got.height], [want.width, want.height], `${file} size`);
    assert(Buffer.from(got.rgba).equals(want.rgba), `${file} pixels`);
  }
  assertEqual(pngSize('assets/flora/leaves.png').w / TILE, LEAF_IDS.length, 'a column per leaf');
  assertEqual(pngSize('assets/animals/turkeys.png').h / TILE, TURKEY_IDS.length, 'a row per turkey');
  assertEqual(Object.keys(LEAF_DESIGNS).sort(), [...LEAF_IDS].sort(), 'and a design per tree');
  assertEqual(TURKEY_IDS.map((id) => TURKEY_KINDS[id].row), TURKEY_IDS.map((_, i) => i), 'rows in order, none shared');
});

// --- December: presents, snowflakes and winter visitors ----------------------

test('the Christmas season is the whole of December, and the 25th is the day', () => {
  assert(isChristmasSeason('2026-12-01'), 'the first');
  assert(isChristmasSeason('2026-12-13'), 'the middle');
  assert(isChristmasSeason('2026-12-25'), 'Christmas itself');
  assert(isChristmasSeason('2026-12-31'), 'right to the end of the month');
  assert(!isChristmasSeason('2026-11-30'), 'November is too early');
  assert(!isChristmasSeason('2027-01-01'), 'January is too late');
  assert(isChristmas('2026-12-25') && !isChristmas('2026-12-24'), 'only one day is the day');

  const s = farmWithMaterials(9801);
  assertEqual(noteChristmas(s, '2026-12-13'), { on: true, fresh: true, christmas: false }, 'first look of the day');
  assertEqual(noteChristmas(s, '2026-12-13').fresh, false, 'opening it twice is not a fresh day');
  assertEqual(noteChristmas(s, '2026-12-25').christmas, true, 'the 25th is the day');
  assertEqual(noteChristmas(s, '2027-01-01').on, false, 'and January stops it');
});

test('presents and snowflakes turn up in December, up to their caps, where she can reach', () => {
  const s = farmWithMaterials(9802);
  noteChristmas(s, '2026-06-01');
  for (let i = 0; i < PRESENT_INTERVAL * 30; i++) tick(s);
  assertEqual([presentList(s).length, snowflakeList(s).length], [0, 0], 'none of either in June');

  noteChristmas(s, '2026-12-13');
  for (let i = 0; i < PRESENT_INTERVAL * 200; i++) tick(s);
  assertEqual(presentList(s).length, PRESENT_CAP, 'presents fill to the cap and stop');
  assertEqual(snowflakeList(s).length, SNOWFLAKE_CAP, 'and so do snowflakes');
  for (const p of presentList(s)) assert(p.wrap >= 0 && p.wrap < PRESENT_WRAPS, 'in a paper that is on the sheet');
  for (const f of snowflakeList(s)) assert(SNOWFLAKE_KINDS[f.kind], `${f.kind} is a real snowflake`);
  for (const l of [...presentList(s), ...snowflakeList(s)]) {
    assertEqual(s.grid.getGround(l.x, l.y), GROUND.GRASS, 'on open grass');
    assert(findPath(s.grid, { x: s.farmer.x, y: s.farmer.y }, { x: l.x, y: l.y }, { actor: 'farmer' }),
      `the one at ${l.x},${l.y} can be got to`);
  }
  const tiles = [...presentList(s), ...snowflakeList(s)].map((l) => `${l.x},${l.y}`);
  assertEqual(new Set(tiles).size, tiles.length, 'and never two to a tile');
});

test('nothing lands or grows on a present, a snowflake or a decoration', () => {
  const s = farmWithMaterials(9803);
  const y = s.farmer.y;
  const [a, b, c] = [s.farmer.x + 2, s.farmer.x + 3, s.farmer.x + 4];
  assert(canSnowSettle(s, a, y), 'open grass he can walk to is fine');
  spawnPresent(s, a, y, 0);
  assert(dropSnowflake(s, b, y, 'hexplate'), 'a snowflake lands');
  assertEqual(dropSnowflake(s, c, y, 'slush'), false, 'something that is no snowflake does not');
  s.inventory.xmas_snowman = 1;
  assert(placeHolidayDecor(s, 'xmas_snowman', c, y).ok, 'a snowman is set out');

  for (const x of [a, b, c]) {
    assertEqual(canSnowSettle(s, x, y), false, 'not two to a tile');
    assertEqual(canLeafFall(s, x, y), false, 'no leaf on it');
    assertEqual(canLanternSpawn(s, x, y), false, 'no lantern on it');
    assertEqual(canBalloonSpawn(s, x, y), false, 'no balloon over it');
    assertEqual(canSprout(s, x, y), false, 'no weed');
    assertEqual(canSproutShroom(s, x, y), false, 'no mushroom');
    assertEqual(canPlaceDecor(s, x, y, 'bush'), false, 'no bought bush');
    assertEqual(canPlaceGourd(s, x, y), false, 'no gourd set out');
    assertEqual(canPlaceHolidayDecor(s, x, y), false, 'and no second decoration');
  }
});

test('opening a present through the real queue puts a decoration in the bag and the journal', () => {
  const s = farmWithMaterials(9804);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  spawnPresent(s, x, y, 2);

  const spec = taskForTile(s, x, y, 'auto');
  assertEqual(spec.type, 'open', 'a tap on a present opens it');
  assertEqual(taskLabel(spec), 'Open a present', 'without saying what is inside');
  const heard = [];
  const off = on('present:opened', (e) => heard.push(e));
  addTask(s, spec);
  runQueue(s);
  off();

  assertEqual(presentAt(s, x, y), null, 'the present is gone');
  assertEqual(heard.length, 1, 'she is told, once');
  const got = heard[0].id;
  assert(HOLIDAY_DECOR[got], `${got} is a real decoration`);
  assertEqual(heard[0], { id: got, name: HOLIDAY_DECOR[got].name, first: true }, 'and that it is new');
  assertEqual(countItem(s, got), 1, 'it is in the bag');
  assertEqual(decorationCount(s, got), 1, 'and in the journal');
  assertEqual(count(s, 'presents'), 1, 'and it counted toward the ladder');
  assert(!sellList(s).some((r) => r.id === got), 'but it is not for sale');
  assert(!sell(s, got, 1).ok, 'however it is asked');
});

test('a present holds one she has not had, until she has had them all', () => {
  const s = farmWithMaterials(9805);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  const had = {};
  for (let i = 0; i < HOLIDAY_DECOR_IDS.length; i++) {
    spawnPresent(s, x, y, 0);
    const [id] = Object.keys(openPresent(s, x, y, had));
    assert(!had[id], `${id} is a new one`);
    had[id] = 1;
  }
  assertEqual(Object.keys(had).sort(), [...HOLIDAY_DECOR_IDS].sort(), 'a dozen presents is one of each');
  assertEqual(openPresent(s, x, y, had), null, 'and there is nothing in a present that is not there');

  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    spawnPresent(s, x, y, 0);
    seen.add(Object.keys(openPresent(s, x, y, had))[0]);
  }
  assertEqual(seen.size, HOLIDAY_DECOR_IDS.length, 'after that any of them may come again');
});

test('a holiday decoration is set out from the bag and picked back up whole', () => {
  const s = farmWithMaterials(9806);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  assert(isHolidayDecor('xmas_wreath') && !isHolidayDecor('pumpkin'), 'a wreath is one, a pumpkin is not');
  assert(!placeHolidayDecor(s, 'xmas_wreath', x, y).ok, 'not one she does not have');
  s.inventory.xmas_wreath = 2;
  assert(!placeHolidayDecor(s, 'pumpkin', x, y).ok, 'a pumpkin is not a holiday decoration');
  assert(placeHolidayDecor(s, 'xmas_wreath', x, y).ok, 'a wreath goes down');
  assertEqual(countItem(s, 'xmas_wreath'), 1, 'and leaves the bag');
  assertEqual(holidayDecorAt(s, x, y), 'xmas_wreath', 'it is on the farm');
  assert(!placeHolidayDecor(s, 'xmas_wreath', x, y).ok, 'not two to a tile');
  assert(s.grid.isWalkable(x, y, 'farmer'), 'and it is in nobody\'s way');

  const road = { x: s.farmer.x, y: s.farmer.y + 2 };
  s.grid.setGround(road.x, road.y, GROUND.DIRT);
  assert(canPlaceHolidayDecor(s, road.x, road.y), 'a path will do, like a gourd');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(holidayDecorList(back), [{ x, y, type: 'xmas_wreath' }], 'it survives a save');

  assertEqual(taskForTile(s, x, y, 'auto'), null, 'a stray tap does not take it away');
  const spec = taskForTile(s, x, y, 'clear');
  assertEqual(taskLabel(spec), 'Pick up the wreath', 'the clear tool picks it up');
  addTask(s, spec);
  runQueue(s);
  assertEqual(holidayDecorAt(s, x, y), null, 'it is off the farm');
  assertEqual(countItem(s, 'xmas_wreath'), 2, 'and back in the bag');
  assertEqual(count(s, 'cleared'), 0, 'which is not clearing land');

  const odd = JSON.parse(JSON.stringify(serialize(s)));
  odd.holidayDecor = { [`${x},${y}`]: 'xmas_inflatable' };
  assertEqual(holidayDecorList(deserialize(odd)), [], 'one that no longer exists is swept on load');
});

test('the grand tree stands on two tiles, and either of them is the tree', () => {
  const s = farmWithMaterials(9816);
  const x = s.farmer.x + 2;
  const y = s.farmer.y;
  s.inventory.xmas_grandtree = 1;
  s.inventory.xmas_talltree = 1;
  s.inventory.xmas_holly = 1;

  placeHolidayDecor(s, 'xmas_holly', x + 1, y);
  assert(canPlaceHolidayDecor(s, x, y), 'the left tile alone is free');
  assert(!canPlaceHolidayDecor(s, x, y, 'xmas_grandtree'), 'but the tree needs the one beside it too');
  assert(!placeHolidayDecor(s, 'xmas_grandtree', x, y).ok, 'so it will not go down');
  assertEqual(countItem(s, 'xmas_grandtree'), 1, 'and stays in the bag');
  addTask(s, taskForTile(s, x + 1, y, 'clear'));
  runQueue(s);

  assert(placeHolidayDecor(s, 'xmas_grandtree', x, y).ok, 'with both tiles free it does');
  assertEqual([holidayDecorAt(s, x, y), holidayDecorAt(s, x + 1, y)], ['xmas_grandtree', 'xmas_grandtree'], 'both tiles are the tree');
  assertEqual(holidayDecorList(s), [{ x, y, type: 'xmas_grandtree' }], 'but it is one tree, drawn once');
  for (const tx of [x, x + 1]) {
    assertEqual(canSnowSettle(s, tx, y), false, 'nothing lands on either half');
    assertEqual(canPlaceHolidayDecor(s, tx, y), false, 'and nothing else is set out there');
  }
  assert(!placeHolidayDecor(s, 'xmas_talltree', x + 1, y).ok, 'not even the tall tree, which is one tile wide');
  assert(placeHolidayDecor(s, 'xmas_talltree', x + 2, y).ok, 'which goes beside it');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(holidayDecorAt(back, x + 1, y), 'xmas_grandtree', 'it survives a save, both halves');

  const spec = taskForTile(s, x + 1, y, 'clear');
  assertEqual(taskLabel(spec), 'Pick up the grand Christmas tree', 'a tap on the right half picks up the tree');
  addTask(s, spec);
  runQueue(s);
  assertEqual([holidayDecorAt(s, x, y), holidayDecorAt(s, x + 1, y)], [null, null], 'both tiles are clear');
  assertEqual(countItem(s, 'xmas_grandtree'), 1, 'and one tree is back in the bag');

  const torn = JSON.parse(JSON.stringify(serialize(back)));
  delete torn.holidayDecor[`${x},${y}`];
  assertEqual(holidayDecorAt(deserialize(torn), x + 1, y), null, 'half a tree with no tree is swept on load');
});

test('bag decorations go down in the city and the sanctuary, and come back out', () => {
  const s = cityFarm(9817);
  s.inventory.xmas_snowman = 1;
  s.inventory.xmas_grandtree = 1;
  s.inventory.pumpkin = 1;
  const money = s.money;
  for (const id of [...HOLIDAY_DECOR_IDS, ...GOURDS]) assert(isBagDecor(id), `${id} can be set out`);
  assert(!isBagDecor('carrot'), 'a carrot cannot');

  assert(!cityBuild(s, bagDecorKind('xmas_wreath'), 4, 4).ok, 'not one she does not have');
  assert(cityBuild(s, bagDecorKind('xmas_snowman'), 4, 4).ok, 'a snowman goes down in the city');
  assertEqual([countItem(s, 'xmas_snowman'), s.money], [0, money], 'for the snowman, not for money');
  assert(!cityBuild(s, 'lamp', 4, 4).ok, 'and a lamp will not go on top of it');

  assert(cityBuild(s, 'road', 9, 4).ok, 'a road');
  assert(!cityBuild(s, bagDecorKind('xmas_grandtree'), 8, 4).ok, 'the grand tree will not stand half in it');
  assertEqual(countItem(s, 'xmas_grandtree'), 1, 'and stays in the bag');
  assert(cityBuild(s, bagDecorKind('xmas_grandtree'), 6, 6).ok, 'on open ground it goes down');
  const tree = s.city.pieces.find((p) => p.kind === bagDecorKind('xmas_grandtree'));
  assertEqual([tree.w, tree.h], [2, 1], 'two tiles wide');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.city.pieces.filter((p) => p.kind.startsWith('bag_')).length, 2, 'both survive a save');

  const lifted = cityDemolish(s, 7, 6);
  assertEqual(lifted.gained, { xmas_grandtree: 1 }, 'taking it down by its right half hands it back');
  assertEqual([countItem(s, 'xmas_grandtree'), lifted.refund], [1, 0], 'into the bag, for no money');

  const place = s.sanctuary;
  assert(cityBuild(s, bagDecorKind('pumpkin'), 3, 3, undefined, place).ok, 'a pumpkin goes down in the sanctuary');
  assertEqual(countItem(s, 'pumpkin'), 0, 'out of the bag');
  const seeds = cityDemolish(s, 3, 3, place).gained;
  assertEqual(Object.keys(seeds), ['pumpkin_seed'], 'and comes back as seed, as on the farm');
  assert(seeds.pumpkin_seed >= DECOR_SEEDS.lo && seeds.pumpkin_seed <= DECOR_SEEDS.hi, 'a handful');
  assertEqual(countItem(s, 'pumpkin_seed'), seeds.pumpkin_seed, 'in the bag');

  const pen = sanctuaryFarm(9818);
  pen.inventory.xmas_snowman = 1;
  assert(!cityBuild(pen, bagDecorKind('xmas_snowman'), 7, 7, undefined, pen.sanctuary).ok, 'none inside an enclosure');
  for (const g of [...CITY_GROUPS, ...SANCTUARY_GROUPS]) {
    assert(!g.kinds.some((k) => k.startsWith('bag_')), `${g.id}: none of them is in a build menu`);
  }
});

test('the winter look: snow on the ground and the roofs, caps on what stands up, nothing else touched', () => {
  const T = 16;
  const px = (img, x, y) => [...img.rgba.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];
  const tileOf = (img, c, r) => Buffer.from(img.rgba).subarray(0).filter((_, i) => {
    const p = i >> 2;
    const x = p % img.width;
    const y = (p - x) / img.width;
    return x >= c * T && x < (c + 1) * T && y >= r * T && y < (r + 1) * T;
  });
  const isSnow = (rgba) => SNOW.some((s) => s.every((v, i) => rgba[i] === v));

  const before = decodePng('assets/town_tilemap_packed.png');
  const town = decodePng('assets/town_tilemap_packed.png');
  winterise(town.rgba, town.width, town.height, WINTER_PLAN.town);

  // The plain grass tile is all snow now; it was all one green.
  assert(isOpaqueTile(before.rgba, before.width, 0, 0), 'plain grass is a ground tile');
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) assert(isSnow(px(town, x, y)), `grass at ${x},${y} is snow`);
  // The middle of a path is earth, and stays earth.
  assertEqual(tileOf(town, 1, 2), tileOf(before, 1, 2), 'bare earth is left alone');
  // A roof tile is snow all over, bar its outline; the wall under it is as it was.
  const roof = tileOf(town, 1, 4);
  for (let i = 0; i < roof.length; i += 4) {
    const dark = roof[i] === 0x3f && roof[i + 1] === 0x26 && roof[i + 2] === 0x31;
    assert(dark || isSnow(roof.subarray(i, i + 4)), 'a roof pixel is outline or snow');
  }
  assertEqual(tileOf(town, 1, 6), tileOf(before, 1, 6), 'a wall keeps its colour');
  // A tree gets a cap and keeps the rest: some snow, but mostly the tree.
  for (const [c, r] of [[4, 0], [3, 0], [5, 0]]) {
    const was = tileOf(before, c, r);
    const now = tileOf(town, c, r);
    let changed = 0;
    for (let i = 0; i < now.length; i += 4) {
      const same = now[i] === was[i] && now[i + 1] === was[i + 1] && now[i + 2] === was[i + 2];
      assertEqual(now[i + 3], was[i + 3], 'the outline of the shape is unchanged');
      if (!same) { changed++; assert(isSnow(now.subarray(i, i + 4)), 'what changed, changed to snow'); }
    }
    assert(changed > 0 && changed < 80, `tile ${c},${r} has a cap and is still itself (${changed} pixels)`);
  }
  // The lower half of the same tree starts with tree, not sky, at its top
  // edge, so it gets no line of snow across the middle.
  for (let x = 0; x < T; x++) {
    for (let y = T; y < T + 3; y++) assertEqual(px(town, 4 * T + x, y), px(before, 4 * T + x, y), 'no cap across the join');
  }
  // Tools and such, which no rule names, are byte for byte what they were.
  assertEqual(tileOf(town, 9, 9), tileOf(before, 9, 9), 'a tool is not snowed on');

  // On the farm sheet the crops, animals and people are untouched.
  const farmWas = decodePng('assets/tilemap_packed.png');
  const farm = decodePng('assets/tilemap_packed.png');
  winterise(farm.rgba, farm.width, farm.height, WINTER_PLAN.farm);
  for (const [c, r] of [[6, 0], [6, 3], [0, 9], [1, 9], [0, 10], [2, 10]]) {
    assertEqual(tileOf(farm, c, r), tileOf(farmWas, c, r), `farm tile ${c},${r} is left alone`);
  }
  // And the barn's turf roof has no green left on it.
  const barn = decodePng('assets/barn.png');
  winterise(barn.rgba, barn.width, barn.height, WINTER_PLAN.barn);
  for (let i = 0; i < barn.rgba.length; i += 4) {
    if (barn.rgba[i + 3] === 0) continue;
    assert(!(barn.rgba[i + 1] > barn.rgba[i] + 20 && barn.rgba[i + 1] > barn.rgba[i + 2] + 20), 'no green on the barn');
  }
  for (const name of Object.keys(WINTER_PLAN)) assert(WINTER_PLAN[name].caps && WINTER_PLAN[name].roofs, `${name} has a whole plan`);
});

test('the snow follows December once each way, and is hers in between', () => {
  forgetPrefs();
  setPref('winterLook', false);
  setPref('winterSeason', null);
  assertEqual(followTheSeason(false, 2026), false, 'nothing happens in November');
  assertEqual(getPref('winterLook'), false, 'and there is no snow');

  assertEqual(followTheSeason(true, 2026), true, 'the first look of December turns it on');
  assertEqual(getPref('winterLook'), true, 'snow');
  setPref('winterLook', false);
  assertEqual(followTheSeason(true, 2026), false, 'turned off, it is not turned back on the next day');
  assertEqual(getPref('winterLook'), false, 'it stays off for the month');

  setPref('winterLook', true);
  assertEqual(followTheSeason(false, 2027), true, 'January melts it, once');
  assertEqual(getPref('winterLook'), false, 'no snow');
  setPref('winterLook', true);
  assertEqual(followTheSeason(false, 2027), false, 'turned on in the new year, it is left on');
  assertEqual(getPref('winterLook'), true, 'snow in July if she likes');

  assertEqual(followTheSeason(true, 2027), true, 'and the next December is a new one');
  setPref('winterLook', false);
  setPref('winterSeason', null);
  forgetPrefs();
});

test('picking up a snowflake through the real queue puts it in the journal and nothing in the bag', () => {
  const s = farmWithMaterials(9807);
  const x = s.farmer.x + 3;
  const y = s.farmer.y;
  dropSnowflake(s, x, y, 'stellardendrite');

  const spec = taskForTile(s, x, y, 'auto');
  assertEqual(spec.type, 'snowflake', 'a tap on a snowflake picks it up');
  assertEqual(taskLabel(spec), 'Pick up a stellar dendrite snowflake', 'and says which');
  const before = JSON.stringify(s.inventory);
  const heard = [];
  const off = on('snowflake:collected', (e) => heard.push(e));
  addTask(s, spec);
  runQueue(s);
  dropSnowflake(s, x, y, 'stellardendrite');
  addTask(s, taskForTile(s, x, y, 'auto'));
  runQueue(s);
  off();

  assertEqual(snowflakeAt(s, x, y), null, 'the snowflake is gone');
  assertEqual(JSON.stringify(s.inventory), before, 'the bag is as it was');
  assertEqual(snowflakeCount(s, 'stellardendrite'), 2, 'both are in the journal');
  assertEqual(snowflakesCollected(s), 2, 'two in all');
  assertEqual(count(s, 'snowflakes'), 2, 'and both counted toward the ladder');
  assertEqual(heard.map((e) => e.first), [true, false], 'only the first is a new find');
});

test('every kind of snowflake falls sooner or later', () => {
  const s = farmWithMaterials(9808);
  noteChristmas(s, '2026-12-13');
  const seen = new Set();
  for (let i = 0; i < SNOWFLAKE_INTERVAL * 600 && seen.size < SNOWFLAKE_IDS.length; i++) {
    tick(s);
    for (const f of snowflakeList(s)) { seen.add(f.kind); collectSnowflake(s, f.x, f.y); }
  }
  assertEqual([...seen].sort(), [...SNOWFLAKE_IDS].sort(), 'all twelve');
});

test('the Christmas awards: three ladders and four collections', () => {
  const s = farmWithMaterials(9809);
  for (const id of HOLIDAY_DECOR_IDS.slice(1)) recordDecoration(s, id);
  for (const id of SNOWFLAKE_IDS.slice(1)) recordSnowflake(s, id);
  checkAchievements(s);
  assert(!unwrappedEveryDecoration(s) && !isEarned(s, 'deck_the_halls'), 'eleven decorations is not all');
  assert(!foundEverySnowflake(s) && !isEarned(s, 'no_two_alike'), 'eleven snowflakes is not all');
  recordDecoration(s, HOLIDAY_DECOR_IDS[0]);
  recordSnowflake(s, SNOWFLAKE_IDS[0]);
  checkAchievements(s);
  assert(isEarned(s, 'deck_the_halls'), 'one of every decoration');
  assert(isEarned(s, 'no_two_alike') && !isEarned(s, 'let_it_snow'), 'one of every snowflake, but not five');
  for (const id of SNOWFLAKE_IDS) for (let i = 0; i < 4; i++) recordSnowflake(s, id);
  checkAchievements(s);
  assert(isEarned(s, 'let_it_snow'), 'five of every snowflake');
  assertEqual([recordDecoration(s, 'pumpkin'), recordSnowflake(s, 'slush')], [0, 0], 'and neither counts what it is not');

  const rungs = [['presents', 10, 'unwrapping_party'], ['presents', 100, 'christmas_morning'],
    ['snowflakes', 10, 'catching_snowflakes'], ['snowflakes', 100, 'blizzard'],
    ['visitors', 1, 'winter_visitor'], ['visitors', 10, 'north_pole_regular']];
  for (const [key, n, id] of rungs) {
    const probe = newGame(1);
    probe.achievements = { earned: {}, counts: { [key]: n } };
    checkAchievements(probe);
    assert(isEarned(probe, id), `${id} at ${n} ${key}`);
  }
});

test('December survives a save, and a farm from before it loads without any', () => {
  const s = farmWithMaterials(9810);
  noteChristmas(s, '2026-12-13');
  spawnPresent(s, s.farmer.x + 1, s.farmer.y, 5);
  dropSnowflake(s, s.farmer.x + 2, s.farmer.y, 'rimed');
  recordSnowflake(s, 'needles');
  recordDecoration(s, 'xmas_bells');
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(presentAt(back, s.farmer.x + 1, s.farmer.y), { wrap: 5 }, 'the present is still there');
  assertEqual(snowflakeAt(back, s.farmer.x + 2, s.farmer.y), { kind: 'rimed' }, 'and the snowflake');
  assertEqual([snowflakeCount(back, 'needles'), decorationCount(back, 'xmas_bells')], [1, 1], 'and the journal remembers');
  assertEqual(noteChristmas(back, '2027-01-01').on, false, 'January stops them coming');
  assertEqual(presentAt(back, s.farmer.x + 1, s.farmer.y), { wrap: 5 }, 'but nothing tidies away what came');

  const old = JSON.parse(JSON.stringify(serialize(s)));
  for (const key of ['presents', 'snowflakes', 'christmas', 'holidayDecor']) delete old[key];
  delete old.events.christmas;
  const loaded = deserialize(old);
  assertEqual([presentList(loaded), snowflakeList(loaded), holidayDecorList(loaded)], [[], [], []], 'a farm from before December has none');
  assertEqual(snowflakesCollected(loaded), 0, 'and an empty shelf');
  assertEqual(noteChristmas(loaded, '2026-12-01').on, true, 'and December still comes');

  const odd = JSON.parse(JSON.stringify(serialize(s)));
  odd.snowflakes = { [`${s.farmer.x + 2},${s.farmer.y}`]: { kind: 'slush' } };
  assertEqual(snowflakeList(deserialize(odd)), [], 'a snowflake of no kind is swept on load');
});

test('every winter visitor is a real animal kind that nothing rolls for', () => {
  for (const [id, k] of Object.entries(HOLIDAY_KINDS)) {
    assert(ANIMALS[id] && ANIMALS[id].wild, `${id} is an animal, and a wild one`);
    assertEqual(k.sheet, 'holiday', `${id} is on the holiday sheet`);
    assert(HOLIDAY_DESIGNS[id], `${id} has been drawn`);
    assert(!WILD_KINDS[id] && !TURKEY_KINDS[id], `${id} is in no other table`);
  }
  assertEqual(Object.values(HOLIDAY_KINDS).map((k) => k.row), HOLIDAY_IDS.map((_, i) => i), 'a row each, in order');
  const s = quietFarm(9811);
  for (let i = 0; i < 2000; i++) assert(!HOLIDAY_KINDS[rollKind(s)], 'chance never sends one');
});

test('one winter visitor a day turns up in December, and none outside it', () => {
  const s = quietFarm(9812);
  const visitors = () => s.animals.filter((a) => HOLIDAY_KINDS[a.type]);

  noteChristmas(s, '2026-11-30');
  for (let i = 0; i < TURKEY_RETRY * 20; i++) tick(s);
  assertEqual(visitors().length, 0, 'none in November');

  noteChristmas(s, '2026-12-13');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(s);
  assertEqual(visitors().length, 1, 'the day brings one, straight away');
  assert(visitors()[0].wild, 'and it is wild');
  noteChristmas(s, '2026-12-13');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(s);
  assertEqual(visitors().length, 1, 'opening the game again the same day brings no second');
  noteChristmas(s, '2026-12-14');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(s);
  assertEqual(visitors().length, 2, 'the next day brings the next');

  const late = quietFarm(9813);
  noteChristmas(late, '2026-12-31');
  late.christmas.visitorDue = true;
  noteChristmas(late, '2027-01-01');
  for (let i = 0; i < TURKEY_RETRY * 3; i++) tick(late);
  assertEqual(late.animals.filter((a) => HOLIDAY_KINDS[a.type]).length, 0, 'one still owed when the month ends never comes');
});

test('a winter visitor is won over like any wild animal, and counts as one', () => {
  const s = quietFarm(9814);
  const a = spawnWild(s, 'penguin', s.farmer.x + 2, s.farmer.y);
  assert(a && a.wild, 'it can be put down');
  let res;
  let fusses = 0;
  while (a.wild && fusses < 20) { letSettle(s, a); res = befriend(s, a); fusses++; }
  assertEqual(fusses, HOLIDAY_KINDS.penguin.tame, 'as many fusses as its kind asks');
  assert(res.befriended && !a.wild, 'and then it stays');
  assertEqual([count(s, 'visitors'), count(s, 'befriended'), count(s, 'turkeys')], [1, 1, 0], 'counted as a visitor and a wild animal, not a turkey');
  assert(isEarned(s, 'winter_visitor'), 'the first earns its award');
  assertEqual(kindsMet(s), 0, 'but it is not on the wildlife tab');

  s.wildJournal = {};
  for (const id of HOLIDAY_IDS.slice(1)) s.wildJournal[id] = { met: 1, befriended: 1 };
  for (let i = 0; i < 50; i++) assertEqual(nextVisitor(s), HOLIDAY_IDS[0], 'the day\'s visitor is the one she is missing');
  assert(!befriendedEveryVisitor(s), 'seven of eight is not all');
  s.wildJournal[HOLIDAY_IDS[0]] = { met: 1, befriended: 1 };
  checkAchievements(s);
  assert(isEarned(s, 'winter_wonderland'), 'all eight is');
});

test('the Christmas shelves list every decoration, snowflake and visitor', () => {
  const s = quietFarm(9815);
  recordDecoration(s, 'xmas_holly');
  recordSnowflake(s, 'triangular');
  s.wildJournal = { robin: { met: 2, befriended: 1 } };
  const section = eventRows(s).find((e) => e.id === 'christmas');
  const [decor, flakes, visitors] = section.shelves;
  assertEqual(decor.items.map((i) => i.id), HOLIDAY_DECOR_IDS, 'every decoration, in sheet order');
  const small = decor.items.filter((i) => i.big == null);
  assertEqual(small.map((i) => i.col), small.map((_, i) => i), 'each one-tile one on its own column');
  assertEqual(decor.items.filter((i) => i.big != null).map((i) => [i.id, i.big]),
    [['xmas_talltree', 0], ['xmas_grandtree', 1]], 'and the two big trees on their own sheet');
  assertEqual(decor.items.find((i) => i.id === 'xmas_holly').count, 1, 'with what has been unwrapped');
  assertEqual(flakes.items.map((i) => i.id), SNOWFLAKE_IDS, 'every snowflake, in sheet order');
  assertEqual(flakes.items.find((i) => i.id === 'triangular').count, 1, 'with what has been found');
  assertEqual(visitors.items.map((i) => i.id), HOLIDAY_IDS, 'every visitor');
  const robin = visitors.items.find((i) => i.id === 'robin');
  assertEqual([robin.count, robin.befriended], [2, 1], 'shown once met, with its friends counted');
  for (const id of HOLIDAY_DECOR_IDS) assertEqual(ITEMS[id].name, HOLIDAY_DECOR[id].name, `${id} is in the bag under its own name`);
});

test('the Christmas sheets are exactly what the tool draws', () => {
  for (const [file, want] of [['assets/flora/presents.png', drawPresentSheet()],
    ['assets/flora/holidaydecor.png', drawDecorSheet()],
    ['assets/flora/snowflakes.png', drawSnowflakeSheet()],
    ['assets/animals/holiday.png', drawHolidayAnimalSheet()],
    ['assets/animals/festive.png', drawFestiveSheet()]]) {
    const got = decodePng(file);
    assertEqual([got.width, got.height], [want.width, want.height], `${file} size`);
    assert(Buffer.from(got.rgba).equals(want.rgba), `${file} pixels`);
  }
  assertEqual(WRAPS.length, PRESENT_WRAPS, 'a paper per column');
  assertEqual([...Object.keys(DECOR_DESIGNS), ...Object.keys(BIG_TREES)].sort(), [...HOLIDAY_DECOR_IDS].sort(),
    'a design per decoration');
  const trees = decodePng('assets/flora/holidaytrees.png');
  const drawn = drawTreeSheet();
  assertEqual([trees.width, trees.height], [drawn.width, drawn.height], 'the big trees: size');
  assert(Buffer.from(trees.rgba).equals(drawn.rgba), 'the big trees: pixels');
  // The journal shows each tree's 32px cell in a 48px slot, so the css names
  // the sheet at one and a half times.
  const css = readFileSync('css/style.css', 'utf8');
  const m = css.match(/\.wild-art\.sheet-holidaytrees\s*\{[^}]*background-size:\s*(\d+)px\s+(\d+)px/);
  assertEqual([+m[1], +m[2]], [trees.width * 1.5, trees.height * 1.5], 'and the css agrees with it');
  assertEqual(Object.keys(SNOWFLAKE_DESIGNS).sort(), [...SNOWFLAKE_IDS].sort(), 'a design per snowflake');
  assertEqual(Object.keys(HOLIDAY_DESIGNS).sort(), [...HOLIDAY_IDS].sort(), 'a design per visitor');
});

// --- wild animals -------------------------------------------------------

test('the fear check runs on a timer in the tick, not on every one', () => {
  // A lion standing beside a cow is noticed at the next look, not the next
  // tick: measuring every wild animal against the whole herd each second was
  // a real share of the cost of catching up on a farm full of friends.
  const s = farmWithMaterials(9960);
  s.animals = [];
  const cow = makeAnimal(s, 'cow', s.farmer.x + 4, s.farmer.y + 4, 0);
  const lion = spawnWild(s, 'lion', cow.x + 1, cow.y);
  s.tickCount = SCARE_INTERVAL * 100 + 1;      // just after a look
  const heard = [];
  const off = on('animal:scared', (e) => heard.push(e));
  // Held in place, so neither wanders out of the other's reach.
  const hold = () => { lion.x = cow.x + 1; lion.y = cow.y; lion.path = []; cow.path = []; };
  for (let i = 0; i < SCARE_INTERVAL - 1; i++) { hold(); updateWildlife(s); s.tickCount++; if (heard.length) break; }
  assertEqual(heard.length, 0, 'nothing between looks');
  s.tickCount = SCARE_INTERVAL * 101;
  hold();
  updateWildlife(s);
  off();
  assertEqual(heard.length, 1, 'and a lion, which always scares, is noticed at the next one');
});

/** A farm with nothing wandering about, so a test can put down exactly what it means to. */
function quietFarm(seed) {
  const s = farmWithMaterials(seed);
  s.animals = [];
  return s;
}

/** Runs until a wild animal has finished running, so the next tap can count. */
function letSettle(s, a, limit = 400) {
  for (let i = 0; i < limit && a.fleeing; i++) tick(s);
}

test('every wild kind has a sprite, a price in patience, and a weight', () => {
  for (const [id, k] of Object.entries(WILD_KINDS)) {
    assert(ANIMALS[id], `${id} is a real animal kind`);
    assert(ANIMALS[id].wild, `${id} is marked wild`);
    assert(k.tame > 0 && Number.isInteger(k.tame), `${id} needs a whole number of fusses`);
    assert(k.weight > 0, `${id} needs to be able to turn up`);
    assert(['wildlife', 'exotic'].includes(k.sheet), `${id} is on one of the two sheets`);
  }
});

test('the animals from far away take longer to win over than the ones from round here', () => {
  const tames = (sheet) => Object.values(WILD_KINDS).filter((k) => k.sheet === sheet).map((k) => k.tame);
  const hardestLocal = Math.max(...tames('wildlife'));
  const easiestExotic = Math.min(...tames('exotic'));
  assert(easiestExotic >= hardestLocal,
    `the easiest exotic (${easiestExotic}) should be at least the hardest local (${hardestLocal})`);
});

test('a wild kind never shares an id with a farm animal', () => {
  const farm = ['chicken', 'cow', 'goat', 'horse', 'sheep', 'duck', 'unicorn', 'pegasus',
    'nightmare', 'hippocampus'];
  for (const id of WILD_IDS) assert(!farm.includes(id), `${id} collides with a farm animal`);
});

test('wild animals arrive by themselves, and never more than a few at once', () => {
  const s = quietFarm(9600);
  for (let i = 0; i < WILD_INTERVAL * 40; i++) tick(s);
  const out = wildOnes(s);
  assert(out.length > 0, 'something has wandered in');
  assert(out.length <= WILD_CAP, `no more than ${WILD_CAP} at once (${out.length})`);
  for (const a of out) {
    assert(WILD_KINDS[a.type], `${a.type} is a wild kind`);
    assert(s.grid.isOwned(a.x, a.y), 'and it is on the farm');
  }
});

test('no more than five arrive in any day, however fast they are sent away', () => {
  // The case the daily limit is for: a player shooing every visitor on sight.
  // Without it the farm refilled on every interval and the whole list could be
  // met in a week.
  const s = quietFarm(9614);
  const times = [];
  const off = on('wild:arrived', () => times.push(s.tickCount));
  try {
    for (let t = 0; t < 3 * 24 * 60 * 60; t++) {
      tick(s);
      for (const a of wildOnes(s)) s.animals.splice(s.animals.indexOf(a), 1);
    }
  } finally { off(); }

  assert(times.length > 0, 'they still come');
  for (let i = 0; i < times.length; i++) {
    const inWindow = times.filter((t) => t > times[i] - 24 * 60 * 60 && t <= times[i]).length;
    assert(inWindow <= WILD_PER_DAY, `${inWindow} arrivals in the 24 hours up to tick ${times[i]}`);
  }
  assertEqual(times.length, 3 * WILD_PER_DAY, 'and five a day is what they get');
  for (let i = 1; i < times.length; i++) {
    assert(times[i] - times[i - 1] >= WILD_INTERVAL, 'never two inside an hour');
  }
});

test('the daily limit survives a save and reload', () => {
  const s = quietFarm(9615);
  s.wildArrivals = [s.tickCount - 10, s.tickCount - 20, s.tickCount - 30, s.tickCount - 40, s.tickCount - 50];
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(arrivalsToday(back), WILD_PER_DAY, 'five already today, after a reload too');
});

test('an untamed animal moves on after a day', () => {
  const s = quietFarm(9601);
  const a = spawnWild(s, 'deer', s.farmer.x + 3, s.farmer.y);
  for (let i = 0; i < WILD_STAY - 10; i++) tick(s);
  assert(s.animals.includes(a), 'still here just short of a day');
  for (let i = 0; i < 20; i++) tick(s);
  assert(!s.animals.includes(a), 'and gone once the day is up');
});

test('a wild animal wants nothing from the troughs while it is wild', () => {
  // Nobody is responsible for it yet, so it must never turn up neglected.
  const s = quietFarm(9602);
  const a = spawnWild(s, 'fox', s.farmer.x + 3, s.farmer.y);
  const { food, water } = a;
  for (let i = 0; i < 4 * 60 * 60; i++) tick(s);
  assertEqual([a.food, a.water], [food, water], 'it never got hungry or thirsty');
  assert(!isNeglected(a), 'and never shows as neglected');
});

test('a tap counts only when it catches the animal standing still', () => {
  const s = quietFarm(9603);
  const a = spawnWild(s, 'squirrel', s.farmer.x + 3, s.farmer.y);

  const first = befriend(s, a);
  assert(first.counted, 'the first tap counts');
  assertEqual(a.trust, 1);
  assert(a.fleeing && a.path.length > 0, 'and sends it running');

  const second = befriend(s, a);
  assert(!second.counted, 'a tap while it runs does not');
  assertEqual(a.trust, 1, 'so its trust has not moved');

  letSettle(s, a);
  assert(!a.fleeing, 'it stops eventually');
  assert(befriend(s, a).counted, 'and a tap then counts again');
});

test('a wild animal fussed over before it trusts you looks annoyed about it', () => {
  const s = quietFarm(9620);
  const a = spawnWild(s, 'deer', s.farmer.x + 3, s.farmer.y);
  befriend(s, a);
  assertEqual(currentEmote(a, s.tickCount), 'annoyed', 'a counted fuss it did not want');
  befriend(s, a);                                   // still running
  assertEqual(currentEmote(a, s.tickCount), 'annoyed', 'and a tap while it runs');
});

test('every emote the simulation shows has a sprite', () => {
  // Emotes are named in sim/ and drawn by name in render/; a name with no entry
  // in EMOTES draws nothing at all, silently.
  // Every quoted word inside a showEmote(...) call, including both arms of a
  // ternary — and nothing outside one.
  const used = new Set();
  for (const file of shippedFiles('js/sim', ['.js'])) {
    for (const call of readFileSync(file, 'utf8').matchAll(/showEmote\(([^;]*?)\);/g)) {
      for (const m of call[1].matchAll(/'(\w+)'/g)) used.add(m[1]);
    }
  }
  for (const id of ['annoyed', 'heart', 'sweat', 'hearts', 'smile']) {
    assert(used.has(id), `expected to find "${id}" in use; found ${[...used].join(', ')}`);
  }
  for (const id of used) assert(EMOTES[id], `"${id}" is shown but has no sprite`);
});

test('a wild animal catches its breath when it stops running', () => {
  const s = quietFarm(9621);
  const a = spawnWild(s, 'deer', s.farmer.x + 3, s.farmer.y);
  befriend(s, a);
  let stoppedAt = null;
  for (let i = 0; i < 400 && stoppedAt === null; i++) {
    tick(s);
    if (!a.fleeing) stoppedAt = s.tickCount;
  }
  assert(stoppedAt !== null, 'the run ends');
  assertEqual(currentEmote(a, s.tickCount), 'sweat', 'with a moment to catch its breath');
});

test('a fuss sends it a long way, not to the next tile', () => {
  const s = quietFarm(9604);
  const a = spawnWild(s, 'rabbit', s.farmer.x + 3, s.farmer.y);
  const from = { x: a.x, y: a.y };
  befriend(s, a);
  const to = a.path[a.path.length - 1];
  const run = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
  assert(run >= 20, `it ran ${run} tiles — "the other side of the farm" should be a real distance`);
});

test('enough fusses and it stays for good, living like a horse', () => {
  const s = quietFarm(9605);
  const a = spawnWild(s, 'deer', s.farmer.x + 3, s.farmer.y);
  let res;
  for (let i = 0; i < WILD_KINDS.deer.tame; i++) {
    letSettle(s, a);
    res = befriend(s, a);
  }
  assert(res.befriended, 'it trusts you now');
  assert(!a.wild, 'and is no longer wild');
  assertEqual(currentEmote(a, s.tickCount), 'heart', 'and says so with a heart');

  // It stays past the day a wild one would have gone, and now gets hungry like
  // anything else that lives here.
  const food = a.food;
  for (let i = 0; i < WILD_STAY + 100; i++) tick(s);
  assert(s.animals.includes(a), 'still here a day and more later');
  assert(a.food < food, 'and eating like the horses');
});

test('a wild animal is more restless than one that trusts you', () => {
  const s = quietFarm(9606);
  const wild = spawnWild(s, 'deer', s.farmer.x + 4, s.farmer.y + 4);
  const tame = spawnWild(s, 'deer', s.farmer.x - 4, s.farmer.y - 4);
  tame.wild = false;
  tame.food = 1e9; tame.water = 1e9;             // nothing to go looking for

  let wildSteps = 0;
  let tameSteps = 0;
  for (let i = 0; i < 3000; i++) {
    const w = [wild.x, wild.y];
    const t = [tame.x, tame.y];
    tick(s);
    if (wild.x !== w[0] || wild.y !== w[1]) wildSteps++;
    if (tame.x !== t[0] || tame.y !== t[1]) tameSteps++;
  }
  assert(wildSteps > tameSteps * 2, `wild moved ${wildSteps} times, tame ${tameSteps}`);
});

test('shooing a wild animal sends it off the farm for good', () => {
  const s = quietFarm(9607);
  const a = spawnWild(s, 'fox', s.farmer.x + 3, s.farmer.y);
  const res = shoo(s, a);
  assert(res.leaving, 'it is leaving');
  for (let i = 0; i < LEAVE_TIMEOUT + 2; i++) tick(s);
  assert(!s.animals.includes(a), 'and it has gone');
});

test('shooing never loses the player an animal they own', () => {
  // Bought, or won over: either way, Shoo makes it run and nothing more.
  const s = quietFarm(9608);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 3, s.farmer.y);
  const friend = spawnWild(s, 'fox', s.farmer.x - 3, s.farmer.y);
  friend.wild = false;

  for (const a of [cow, friend]) {
    const res = shoo(s, a);
    assert(!res.leaving, `the ${a.type} is not leaving`);
  }
  for (let i = 0; i < WILD_STAY + LEAVE_TIMEOUT; i++) tick(s);
  assert(s.animals.includes(cow), 'the cow is still here');
  assert(s.animals.includes(friend), 'and so is the fox that trusts you');
});

test('the journal remembers who was met, and who was won over', () => {
  const s = quietFarm(9609);
  assert(!hasMet(s, 'owl'), 'nobody met yet');
  const a = spawnWild(s, 'owl', s.farmer.x + 3, s.farmer.y);
  befriend(s, a);
  assert(hasMet(s, 'owl'), 'tapping it is meeting it');
  assertEqual(kindsMet(s), 1);

  for (let i = 1; i < WILD_KINDS.owl.tame; i++) { letSettle(s, a); befriend(s, a); }
  const row = wildJournalRows(s).find((r) => r.id === 'owl');
  assertEqual(row.befriended, 1, 'and it is down as a friend');
});

test('something that came and went unseen has not been met', () => {
  const s = quietFarm(9610);
  spawnWild(s, 'tiger', s.farmer.x + 3, s.farmer.y);
  for (let i = 0; i < WILD_STAY + 10; i++) tick(s);
  assert(!hasMet(s, 'tiger'), 'a tiger nobody tapped is not in the journal');
});

test('wild animals are not for sale and take no stall when befriended', () => {
  const s = quietFarm(9611);
  assert(!animalList(s).some((r) => WILD_KINDS[r.type]), 'none in the shop');
  assert(!canBuyAnimal(s, 'lion').ok, 'and none can be bought');
  const a = spawnWild(s, 'lion', s.farmer.x + 3, s.farmer.y);
  a.wild = false;
  assertEqual(stockCount(s), 0, 'a lion that trusts you does not take a stall');
});

test('wild animals and the journal survive a save and reload', () => {
  const s = quietFarm(9612);
  const a = spawnWild(s, 'raccoon', s.farmer.x + 3, s.farmer.y);
  befriend(s, a);
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  const again = back.animals.find((x) => x.id === a.id);
  assert(again && again.wild, 'the raccoon is still here, still wild');
  assertEqual(again.trust, 1, 'and remembers the fuss');
  assert(hasMet(back, 'raccoon'), 'and so does the journal');
});

test('a wild kind that no longer exists is cleared on load, and nothing else is', () => {
  const s = quietFarm(9613);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 3, s.farmer.y);
  const ghost = spawnWild(s, 'fox', s.farmer.x - 3, s.farmer.y);
  ghost.type = 'jackalope';                      // a renamed id, say
  s.wildJournal = { jackalope: { met: 1, befriended: 0 }, fox: { met: 1, befriended: 0 } };
  const res = reconcileWildlife(s);
  assertEqual(res.dropped, 1, 'the animal of no kind is gone');
  assert(s.animals.includes(cow), 'the cow is untouched');
  assert(!s.wildJournal.jackalope && s.wildJournal.fox, 'and only the stray journal line went');
});

/** Wins one over the way a player does: fuss, let it settle, fuss again. */
function winOver(s, a) {
  let res = null;
  while (a.wild) { letSettle(s, a); res = befriend(s, a); }
  return res;
}

test('winning over a wild animal earns the first award', () => {
  const s = quietFarm(9616);
  assert(!isEarned(s, 'making_friends'), 'nothing yet');
  winOver(s, spawnWild(s, 'rabbit', s.farmer.x + 3, s.farmer.y));
  assert(isEarned(s, 'making_friends'), 'one friend made');
  assertEqual(count(s, 'befriended'), 1, 'and counted once');
  assert(!isEarned(s, 'long_way_from_home'), 'a rabbit is not from far away');
});

test('a lion is a long way from home, and taming one says so', () => {
  const s = quietFarm(9617);
  winOver(s, spawnWild(s, 'lion', s.farmer.x + 3, s.farmer.y));
  assert(isEarned(s, 'lion_tamer'), 'a lion tamer');
  assert(isEarned(s, 'long_way_from_home'), 'and a lion is from far away');
});

test('the wild collections read the journal, sheet by sheet', () => {
  const s = quietFarm(9618);
  const local = WILD_IDS.filter((id) => WILD_KINDS[id].sheet === 'wildlife');
  const exotic = WILD_IDS.filter((id) => WILD_KINDS[id].sheet === 'exotic');
  s.wildJournal = Object.fromEntries(local.map((id) => [id, { met: 1, befriended: 1 }]));
  checkAchievements(s);
  assert(isEarned(s, 'local_legend'), 'every local one befriended');
  assert(!isEarned(s, 'globetrotter') && !isEarned(s, 'peaceable_kingdom'), 'but none from abroad');

  for (const id of exotic) s.wildJournal[id] = { met: 1, befriended: 1 };
  checkAchievements(s);
  assert(isEarned(s, 'globetrotter'), 'every exotic one too');
  assert(isEarned(s, 'peaceable_kingdom'), 'which is all of them');
});

test('meeting every wild animal is its own award, and meeting is enough', () => {
  const s = quietFarm(9619);
  for (const id of WILD_IDS.slice(1)) s.wildJournal[id] = { met: 1, befriended: 0 };
  checkAchievements(s);
  assert(!isEarned(s, 'field_guide'), 'one short');

  // The last one met by a real tap, which is what has to trigger the check.
  const a = spawnWild(s, WILD_IDS[0], s.farmer.x + 3, s.farmer.y);
  befriend(s, a);
  assert(isEarned(s, 'field_guide'), 'the last tap completes the guide');
});

/** Counts scares while running f(). */
function scaresDuring(f) {
  const seen = [];
  const off = on('animal:scared', (e) => seen.push(e));
  try { f(); } finally { off(); }
  return seen;
}

test('every wild kind says how intimidating it is', () => {
  for (const [id, k] of Object.entries(WILD_KINDS)) {
    assert(typeof k.intimidating === 'number', `${id} needs an intimidating stat`);
    assert(k.intimidating >= 0 && k.intimidating <= 1, `${id}'s is a chance, 0 to 1`);
  }
  assertEqual(WILD_KINDS.lion.intimidating, 1, 'a lion always scares');
  assertEqual(WILD_KINDS.rabbit.intimidating, 0, 'a rabbit never does');
});

test('the more intimidating, the further they run — and always out of reach', () => {
  const r = (id) => fleeRange(WILD_KINDS[id].intimidating);
  assert(r('lion') > r('fox') && r('fox') > r('crow'), `lion ${r('lion')}, fox ${r('fox')}, crow ${r('crow')}`);
  for (const id of WILD_IDS) {
    const k = WILD_KINDS[id].intimidating;
    assert(fleeRange(k) > triggerRadius(k),
      `${id} sends them ${fleeRange(k)} tiles, beyond the ${triggerRadius(k)} it scares from`);
  }
});

test('the more intimidating, the further away it can scare from', () => {
  const t = (id) => triggerRadius(WILD_KINDS[id].intimidating);
  assertEqual([t('crow'), t('fox'), t('lion')], [4, 6, 8], 'four, six and eight tiles');

  // Seven tiles off: inside a lion's reach, outside a fox's.
  for (const [kind, expected] of [['lion', 1], ['fox', 0]]) {
    const s = quietFarm(9637);
    const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 6);
    const w = spawnWild(s, kind, cow.x + 7, cow.y);
    const scares = scaresDuring(() => {
      // A fox at seven tiles must not even get a roll, so give it every chance:
      // roll repeatedly, stepping away and back, and it still never scares.
      for (let i = 0; i < 20; i++) { intimidate(s); w.x = cow.x + 20; intimidate(s); w.x = cow.x + 7; }
    });
    if (expected) assert(scares.length > 0, `a ${kind} at seven tiles is close enough`);
    else assertEqual(scares.length, 0, `a ${kind} at seven tiles is not`);
  }
});

test('a lion that comes close sends a cow running clear of it', () => {
  const s = quietFarm(9630);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 6);
  const lion = spawnWild(s, 'lion', cow.x + 2, cow.y);

  const scares = scaresDuring(() => intimidate(s));
  assertEqual(scares.length, 1, 'the cow was frightened');
  assertEqual(currentEmote(cow, s.tickCount), 'alarm', 'and says so');
  const end = cow.path[cow.path.length - 1];
  const gap = Math.max(Math.abs(end.x - lion.x), Math.abs(end.y - lion.y));
  assert(gap >= fleeRange(1), `it runs to ${gap} tiles away, at least ${fleeRange(1)}`);
});

test('one try per approach, and another if it leaves and comes back', () => {
  const s = quietFarm(9631);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 6);
  const lion = spawnWild(s, 'lion', cow.x + 2, cow.y);

  assertEqual(scaresDuring(() => intimidate(s)).length, 1, 'it comes close: one scare');
  cow.path = [];
  assertEqual(scaresDuring(() => { intimidate(s); intimidate(s); intimidate(s); }).length, 0,
    'staying close is not another try');

  lion.x = cow.x + triggerRadius(1) + 5;             // wanders off
  intimidate(s);
  lion.x = cow.x + 2;                                // and comes back
  assertEqual(scaresDuring(() => intimidate(s)).length, 1, 'coming back is a fresh try');
});

test('a wild animal running from a fuss or a shoo frightens nobody', () => {
  const s = quietFarm(9635);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 6);

  const petted = spawnWild(s, 'lion', cow.x + 2, cow.y);
  befriend(s, petted);
  assert(petted.fleeing, 'the petted lion is running');
  petted.x = cow.x + 2; petted.y = cow.y;            // and its route passes the cow
  assertEqual(scaresDuring(() => intimidate(s)).length, 0, 'it scares nothing on the way');
  s.animals.splice(s.animals.indexOf(petted), 1);

  const shooed = spawnWild(s, 'tiger', cow.x - 2, cow.y);
  shoo(s, shooed);
  shooed.x = cow.x - 2; shooed.y = cow.y;
  assertEqual(scaresDuring(() => intimidate(s)).length, 0, 'nor does one that has been shooed');
});

test('stopping beside an animal it ran past is not a fresh approach', () => {
  const s = quietFarm(9636);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 6);
  const lion = spawnWild(s, 'lion', cow.x + 2, cow.y);
  lion.fleeing = true;
  intimidate(s);                                     // runs past the cow
  lion.fleeing = false;                              // and stops right there
  assertEqual(scaresDuring(() => intimidate(s)).length, 0, 'the cow had its turn as the lion went by');

  lion.x = cow.x + triggerRadius(1) + 5;             // wanders off
  intimidate(s);
  lion.x = cow.x + 2;                                // and comes back, not running
  assertEqual(scaresDuring(() => intimidate(s)).length, 1, 'coming back properly is a fresh try');
});

test('harmless things, and wild things that trust you, scare nobody', () => {
  const s = quietFarm(9632);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 6);
  spawnWild(s, 'rabbit', cow.x + 1, cow.y);
  const friend = spawnWild(s, 'lion', cow.x - 1, cow.y);
  friend.wild = false;                               // won over
  assertEqual(scaresDuring(() => intimidate(s)).length, 0, 'neither a rabbit nor a tame lion');
});

test('wild animals do not frighten each other', () => {
  const s = quietFarm(9633);
  spawnWild(s, 'rabbit', s.farmer.x + 6, s.farmer.y + 6);
  spawnWild(s, 'lion', s.farmer.x + 7, s.farmer.y + 6);
  assertEqual(scaresDuring(() => intimidate(s)).length, 0, 'the rabbit is not one of yours');
});

test('a scared animal actually gets clear when the farm is left running', () => {
  // Through the real tick: the scare, the run, and the cow standing outside the
  // lion's range once it stops — measured from where the lion was.
  const s = quietFarm(9634);
  const cow = makeAnimal(s, 'cow', s.farmer.x + 6, s.farmer.y + 6);
  cow.food = 1e9; cow.water = 1e9;                   // nothing else to go and do
  const lion = spawnWild(s, 'lion', cow.x + 2, cow.y);
  const from = { x: lion.x, y: lion.y };
  intimidate(s);
  const run = cow.path.length;
  for (let i = 0; i < run; i++) tick(s);
  const gap = Math.max(Math.abs(cow.x - from.x), Math.abs(cow.y - from.y));
  assert(gap >= fleeRange(1), `the cow ended ${gap} tiles from where the lion was`);
});

test('the wildlife journal css agrees with both sheets', () => {
  // Same failure the mushroom journal guards: name the wrong height and every
  // entry quietly shows the animal above or below it.
  const css = readFileSync('css/style.css', 'utf8');
  for (const sheet of ['wildlife', 'exotic']) {
    const { h } = pngSize(`assets/animals/${sheet}.png`);
    const rows = h / TILE;
    const match = css.match(new RegExp(`\\.wild-art\\.sheet-${sheet}\\s*\\{[^}]*background-size:\\s*48px\\s+(\\d+)px`));
    assert(match, `${sheet} sets a background-size`);
    assertEqual(+match[1], rows * 48, `${sheet}: the css height is the sheet's ${rows} rows`);
    const inTable = Object.values(WILD_KINDS).filter((k) => k.sheet === sheet).length;
    assertEqual(inTable, rows, `${sheet}: one kind per row on the sheet`);
  }
});

// --- the city -----------------------------------------------------------

/** A farm with money to spend in the city. */
function cityFarm(seed = 7100, money = 100000) {
  const s = newGame(seed);
  s.money = money;
  ownAllLots(s);
  return s;
}

/**
 * Every lot of the city and the sanctuary bought, so a test can build at any
 * coordinates it likes. A new city owns only its middle lot; the tests written
 * before lots build in the top-left one, and the lot rules have tests of their
 * own that do not use this.
 */
function ownAllLots(s) {
  for (const place of [s.city, s.sanctuary]) {
    for (let i = 0; i < totalPlots(s, place === s.city ? 'city' : 'sanctuary'); i++) place.owned.add(i);
    place.rev = (place.rev || 0) + 1;
  }
  return s;
}

test('a new farm has an empty city of its own', () => {
  const s = newGameRaw(7101);
  assertEqual(s.city.w, CITY_W, 'its own width');
  assertEqual(s.city.h, CITY_H, 'and height');
  assertEqual(s.city.pieces, [], 'nothing built');
  assert(s.city.ground.every((g) => g === CITY_GROUND.GRASS), 'all grass');
  assertEqual(s.city.population, 0, 'nobody living there');
});

test('the city survives a save round trip', () => {
  const s = cityFarm(7102);
  assert(cityBuild(s, 'road', 5, 5).ok, 'a road');
  assert(cityBuild(s, 'pavement', 5, 6).ok, 'some paving');
  assert(cityBuild(s, 'apartments', 10, 10, [4, 3]).ok, 'a block of flats');
  assert(cityBuild(s, 'lamp', 6, 6).ok, 'a lamp');

  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(Array.from(back.city.ground), Array.from(s.city.ground), 'the same ground');
  assertEqual(back.city.pieces, s.city.pieces, 'the same pieces');
  assertEqual(back.city.nextPieceId, s.city.nextPieceId, 'and the next id carries on');
});

test('a farm saved before the city loads with an empty one and nothing else changed', () => {
  const s = newGame(7103);
  for (let i = 0; i < 50; i++) tick(s);
  const data = JSON.parse(JSON.stringify(serialize(s)));
  data.version = 10;
  delete data.city;

  const back = deserialize(migrate(JSON.parse(JSON.stringify(data))));
  assertEqual(back.version, SAVE_VERSION, 'brought up to date');
  assertEqual(back.city.pieces, [], 'an empty city');
  assert(back.city.ground.every((g) => g === CITY_GROUND.GRASS), 'all grass');
  assertEqual(back.money, s.money, 'the money is untouched');
  assertEqual(Array.from(back.grid.objects), Array.from(s.grid.objects), 'and so is the farm');
  assertEqual(back.market, s.market, 'and the market');
});

test('city building is paid in money and appears at once', () => {
  const s = cityFarm(7104, 1000);
  const tasks = s.tasks.length;
  let spent = 0;
  const off = on('money:changed', ({ delta }) => { spent -= delta; });
  const res = cityBuild(s, 'road', 3, 3);
  off();
  assert(res.ok, 'built');
  assertEqual(res.spent, ROAD_PRICE, 'at the road price');
  assertEqual(s.money, 1000 - ROAD_PRICE, 'out of the money');
  assertEqual(spent, ROAD_PRICE, 'and the HUD hears about it');
  assertEqual(cityGroundAt(s.city, 3, 3), CITY_GROUND.ROAD, 'the road is there now');
  assertEqual(s.tasks.length, tasks, 'and the farmer was not sent to lay it');
});

test('the city refuses what you cannot pay for, and charges nothing for it', () => {
  const s = cityFarm(7105, 7999);
  const res = cityBuild(s, 'apartments', 4, 4, [3, 3]);
  assert(!res.ok, 'refused');
  assert(/\$8000/.test(res.reason), `says what it costs: ${res.reason}`);
  assertEqual(s.money, 7999, 'nothing was taken');
  assertEqual(s.city.pieces, [], 'and nothing was built');
});

test('the city price list is on the agreed scale', () => {
  // Against a whole valley of land at $72,000. Guesses, but these are the
  // guesses that were agreed: a road is pocket money, a building a decision.
  assert(ROAD_PRICE >= 20 && ROAD_PRICE <= 40, 'a road tile is $20-40');
  assert(PAVEMENT_PRICE >= 20 && PAVEMENT_PRICE <= 40, 'and so is pavement');
  assertEqual(cityCost('apartments', [3, 3]), 8000, 'the smallest flats are $8,000');
  assertEqual(cityCost('bakery', [3, 3]), 5000, 'the smallest shop is $5,000');
  assert(cityCost('apartments', [6, 5]) > cityCost('apartments', [3, 3]), 'a bigger block costs more');
  const perTile = (w, h) => cityCost('apartments', [w, h]) / (w * h);
  assert(perTile(6, 5) < perTile(3, 3), 'but less per tile, so one big block beats several small');
  for (const [kind, def] of Object.entries(CITY_BUILDABLES)) {
    if (def.building || def.ground != null || def.line || def.machine) continue;
    assert(def.price >= 100 && def.price <= 400, `${kind} is street furniture at $100-400`);
  }
});

test('nothing stands in the road, and nothing stands on anything else', () => {
  const s = cityFarm(7106);
  cityBuild(s, 'road', 8, 8);
  assert(/road/.test(cityPlacementProblem(s, 'lamp', 8, 8)), 'no lamp in the road');
  assert(/road/.test(cityPlacementProblem(s, 'grocer', 7, 6, [3, 3])), 'no shop across it either');
  assert(cityBuild(s, 'bench', 10, 10).ok, 'a bench on the grass');
  assert(/bench/.test(cityPlacementProblem(s, 'hydrant', 11, 10)), 'its second tile is taken');
  assert(/bench/.test(cityPlacementProblem(s, 'road', 10, 10)), 'and no road under it');
  assert(/already/.test(cityPlacementProblem(s, 'road', 8, 8)), 'road on road is nothing');
  assert(/edge/.test(cityPlacementProblem(s, 'dairy', CITY_W - 2, 0, [3, 3])), 'and nothing off the edge');
});

test('a city building is held to its limits', () => {
  const s = cityFarm(7107);
  assert(/at least/.test(cityPlacementProblem(s, 'apartments', 2, 2, [2, 3])), 'too narrow');
  assert(/at most/.test(cityPlacementProblem(s, 'tailor', 2, 2, [7, 3])), 'too wide');
  assertEqual(cityPlacementProblem(s, 'apartments', 2, 2, [APARTMENT_LIMITS.maxW, APARTMENT_LIMITS.maxH]), null,
    'the biggest allowed is allowed');
});

test('taking something down hands back half its price, rounded down', () => {
  const s = cityFarm(7108, 20000);
  cityBuild(s, 'apartments', 4, 4, [4, 3]);
  cityBuild(s, 'road', 2, 2);
  cityBuild(s, 'hydrant', 1, 1);
  const before = s.money;

  const flats = cityDemolish(s, 6, 5);   // any tile of it
  assert(flats.ok, 'the whole building comes down from any tile');
  assertEqual(flats.refund, Math.floor(cityCost('apartments', [4, 3]) * CITY_REFUND), 'half back');
  assertEqual(s.city.pieces.filter((p) => p.kind === 'apartments'), [], 'and it is gone');

  const road = cityDemolish(s, 2, 2);
  assertEqual(road.refund, Math.floor(ROAD_PRICE * CITY_REFUND), 'a road refunds half too');
  assertEqual(cityGroundAt(s.city, 2, 2), CITY_GROUND.GRASS, 'and goes back to grass');

  const hydrant = cityDemolish(s, 1, 1);
  assertEqual(s.money, before + flats.refund + road.refund + hydrant.refund, 'every refund was paid');
  assert(!cityDemolish(s, 30, 30).ok, 'and empty grass has nothing to give');
});

test('building and demolishing in the city is always a loss', () => {
  for (const kind of Object.keys(CITY_BUILDABLES)) {
    assert(cityRefund(kind) < cityCost(kind), `${kind} cannot be churned for profit`);
  }
});

test('every city buildable is in exactly one city group', () => {
  const listed = CITY_GROUPS.flatMap((g) => g.kinds);
  for (const kind of Object.keys(CITY_BUILDABLES)) {
    assertEqual(listed.filter((k) => k === kind).length, 1, `${kind} should be in exactly one group`);
  }
  for (const kind of listed) assert(CITY_BUILDABLES[kind], `${kind} is listed but not buildable`);
  for (const g of CITY_GROUPS) {
    assert(g.kinds.length <= 12, `${g.name} is too long for one shelf`);
    assertEqual(cityGroup(g.id), g, 'and can be looked up');
  }
});

test('the city group buttons fit a phone without scrolling', () => {
  // Measured at 393px: Roads, Buildings, Street and Garden came to 384px of
  // the 385 the row has, which left no room for a fourth group to come. The
  // farm's four names total 25 characters and fit; these are held to that.
  const spent = CITY_GROUPS.reduce((n, g) => n + g.name.length, 0);
  assert(spent <= 25, `city group names total ${spent} characters`);
  assert(CITY_GROUPS.length <= 4, 'four buttons at most');
});

test('nothing on the farm reaches into the city', () => {
  // Weeds, mushrooms, flowers, wild animals and the rest all act on
  // state.grid. A long run of the farm must leave the city exactly as built.
  const s = cityFarm(7109);
  cityBuild(s, 'road', 3, 3);
  cityBuild(s, 'bakery', 10, 10, [3, 3]);
  const before = JSON.stringify(cityToJSON(s.city));
  for (let i = 0; i < 2 * 3600; i++) tick(s);
  const after = cityToJSON(s.city);
  after.population = 0;
  const was = JSON.parse(before);
  was.population = 0;
  assertEqual(after.ground, was.ground, 'the ground is as it was');
  assertEqual(after.pieces, was.pieces, 'and so is everything on it');
});

test('building in the city leaves the farm alone', () => {
  const s = cityFarm(7110);
  const grid = Array.from(s.grid.objects);
  const ground = Array.from(s.grid.ground);
  cityBuild(s, 'road', s.farmer.x, s.farmer.y);
  cityBuild(s, 'apartments', 2, 2, [5, 4]);
  assertEqual(Array.from(s.grid.objects), grid, 'no farm object moved');
  assertEqual(Array.from(s.grid.ground), ground, 'no farm ground changed');
});

test('the road pieces are the sheet\'s own pixels, moved and never repainted', () => {
  const sheet = decodePng('assets/city_tilemap_packed.png');
  const strip = buildRoadStrip(sheet.rgba, sheet.width);
  assertEqual(strip.width, ROAD_PIECES.length * TILE, 'thirteen pieces in a row');

  const colours = new Set();
  for (let i = 0; i < sheet.rgba.length; i += 4) {
    colours.add(sheet.rgba.slice(i, i + 4).join());
  }
  for (let i = 0; i < strip.rgba.length; i += 4) {
    const c = Array.from(strip.rgba.slice(i, i + 4)).join();
    assert(colours.has(c), `pixel ${i / 4} is a colour the sheet does not have`);
  }

  const px = (img, w, x, y) => Array.from(img.slice((y * w + x) * 4, (y * w + x) * 4 + 4)).join();
  const piece = (key) => ROAD_PIECES.indexOf(key) * TILE;
  // The top kerb is the sheet's own straight kerb, pixel for pixel.
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      assertEqual(px(strip.rgba, strip.width, piece('T') + x, y),
        px(sheet.rgba, sheet.width, ROAD_SOURCES.edge.x + x, ROAD_SOURCES.edge.y + y), `T at ${x},${y}`);
    }
  }
  // And it lands where the sheet's own side kerbs are: two pixels in.
  const kerb = px(sheet.rgba, sheet.width, ROAD_SOURCES.edge.x + 3, ROAD_SOURCES.edge.y + 2);
  assertEqual(px(strip.rgba, strip.width, piece('L') + 2, 4), kerb, 'the left kerb is two pixels in');
  assertEqual(px(strip.rgba, strip.width, piece('R') + 13, 4), kerb, 'the right kerb two from the right');
  assertEqual(px(strip.rgba, strip.width, piece('B') + 4, 13), kerb, 'the bottom kerb two from the bottom');
  // Plain asphalt in the middle of the interior piece.
  const asphalt = px(sheet.rgba, sheet.width, ROAD_SOURCES.plain.x, ROAD_SOURCES.plain.y);
  assertEqual(px(strip.rgba, strip.width, piece('C') + 8, 8), asphalt, 'the middle is asphalt');
});

test('a city building fills its footprint with roof behind and walls in front', () => {
  for (const type of ['apartments', 'shop']) {
    for (let w = 3; w <= 8; w++) {
      for (let h = 3; h <= 6; h++) {
        const grid = cityBuildingGrid(type, w, h);
        assertEqual(grid.length, h, `${type} ${w}x${h} is as deep as its footprint`);
        assert(grid.every((row) => row.length === w && row.every(Boolean)), `${type} ${w}x${h} has no gaps`);
        assert(grid.slice(0, h - wallRows(h)).flat().every((s) => s[1] <= 2), 'the back rows are roof');
        assert(grid.slice(h - wallRows(h)).flat().every((s) => s[1] >= 3), 'the front rows are wall');
      }
    }
  }
  const odd = cityBuildingGrid('apartments', 5, 3).at(-1);
  assertEqual(odd.filter((s) => s[0] === 4 && s[1] === 4).length, 1, 'an odd width has one door, in the middle');
  assertEqual(odd[2], [4, 4, 'city'], 'right in the middle');
  const even = cityBuildingGrid('shop', 4, 3).at(-1);
  assertEqual([even[1], even[2]], [[8, 4, 'city'], [9, 4, 'city']], 'an even shop gets its garage door centred');
});

test('only the city\'s own tools are offered in the city', () => {
  const ids = CITY_TOOLS.map((t) => t.id);
  assertEqual(ids, ['auto', 'build', 'clear'], 'look, build, take down');
  for (const farmOnly of ['plant', 'water', 'harvest', 'till', 'move', 'shoo', 'cancel']) {
    assert(!ids.includes(farmOnly), `${farmOnly} acts on the farm only`);
  }
});

// --- the city: people and the market --------------------------------------

/** A city with a road along row 10 and whatever is built against it. */
function streetFarm(seed = 7200, money = 1000000) {
  const s = cityFarm(seed, money);
  for (let x = 0; x < CITY_W; x++) cityBuild(s, 'road', x, 10);
  return s;
}

/** Runs only the city's own clock: what updateCity does over `ticks`. */
function runCity(s, ticks) {
  for (let i = 0; i < ticks; i++) { s.tickCount++; updateCity(s); }
}

test('nobody lives in a block of flats with no way to the road', () => {
  const s = streetFarm(7201);
  cityBuild(s, 'apartments', 2, 2, [3, 3]);          // out in the grass
  assertEqual(housingCapacity(s.city), 0, 'no road, nobody');

  cityBuild(s, 'apartments', 2, 7, [3, 3]);          // its front row is beside the road
  assertEqual(housingCapacity(s.city), 3 * 3 * RESIDENTS_PER_TILE, 'beside the road, a full house');

  // Set back behind a strip of pavement is the ordinary arrangement.
  cityBuild(s, 'pavement', 10, 11);
  cityBuild(s, 'apartments', 9, 12, [3, 3]);
  assertEqual(housingCapacity(s.city), 2 * 3 * 3 * RESIDENTS_PER_TILE, 'pavement to the road counts');

  // But pavement that goes nowhere does not.
  cityBuild(s, 'pavement', 20, 3);
  cityBuild(s, 'apartments', 19, 0, [3, 3]);
  assertEqual(housingCapacity(s.city), 2 * 3 * 3 * RESIDENTS_PER_TILE, 'paving to nowhere is not a street');
});

test('lamps, benches and trees nearby make room for more, up to a point', () => {
  const s = streetFarm(7202);
  cityBuild(s, 'apartments', 2, 7, [3, 3]);
  const bare = housingCapacity(s.city);
  cityBuild(s, 'lamp', 6, 8);
  cityBuild(s, 'bench', 6, 6);
  assert(housingCapacity(s.city) > bare, 'a lamp and a bench raise it');
  for (let y = 3; y <= 9; y++) cityBuild(s, 'pottedGreen', 5, y);
  const most = Math.round(bare * (1 + AMENITY_BONUS * AMENITY_CAP));
  assertEqual(housingCapacity(s.city), most, `but only up to ${AMENITY_CAP} of them count`);
  cityBuild(s, 'topiaryGreen', 30, 2);
  assertEqual(housingCapacity(s.city), most, 'and one far away does nothing');
});

test('people arrive slowly, over hours rather than at once', () => {
  const s = streetFarm(7203);
  cityBuild(s, 'apartments', 2, 7, [5, 3]);
  const cap = housingCapacity(s.city);
  runCity(s, CITY_INTERVAL);
  assert(s.city.population > 0 && s.city.population < cap * 0.01, 'a trickle after a minute');
  runCity(s, POPULATION_TIME - CITY_INTERVAL);
  const share = s.city.population / cap;
  assert(share > 0.55 && share < 0.7, `about two thirds after ${POPULATION_TIME / 3600} hours (${share.toFixed(2)})`);
  runCity(s, 3 * TICKS_PER_DAY);
  assertEqual(s.city.population, cap, 'and settles exactly at capacity');

  cityDemolish(s, 3, 8);
  runCity(s, CITY_INTERVAL);
  assert(s.city.population < cap && s.city.population > cap * 0.9, 'and leaves slowly too');
});

test('an empty city draws nothing from the random numbers and touches no price', () => {
  const s = cityFarm(7204);
  const before = s.rng.getState();
  runCity(s, 3 * TICKS_PER_DAY);
  assertEqual(s.rng.getState(), before, 'the farm\'s dice are left exactly where they were');
  assertEqual(s.market.city, undefined, 'and the market hears nothing from it');
});

test('the townsfolk come with the population and stand where people stand', () => {
  const s = streetFarm(7205);
  for (let x = 0; x < CITY_W; x++) cityBuild(s, 'pavement', x, 9);
  cityBuild(s, 'apartments', 2, 5, [8, 4]);
  cityBuild(s, 'apartments', 12, 5, [8, 4]);
  s.city.population = housingCapacity(s.city);
  runCity(s, CITY_INTERVAL);

  const want = folkWanted(s.city.population);
  const folk = s.city.folk.filter((m) => m.kind === 'folk');
  const cars = s.city.folk.filter((m) => m.kind === 'car');
  assertEqual(folk.length, want.folk, `${want.folk} townsfolk for ${Math.round(s.city.population)} people`);
  assertEqual(cars.length, want.vehicles, 'and vehicles in proportion');
  for (const m of folk) {
    assertEqual(cityGroundAt(s.city, m.x, m.y), CITY_GROUND.PAVEMENT, 'townsfolk stand on the pavement');
  }
  for (const m of cars) {
    assertEqual(cityGroundAt(s.city, m.x, m.y), CITY_GROUND.ROAD, 'vehicles stand in the road');
    assertEqual(cityGroundAt(s.city, m.x + 1, m.y), CITY_GROUND.ROAD, 'both halves of them');
  }
  assertEqual(folkWanted(1e6), { folk: FOLK_MAX, vehicles: VEHICLE_MAX }, 'and there is a ceiling on the crowd');
});

test('townsfolk take one step now and then, and no more', () => {
  const s = streetFarm(7206);
  for (let x = 0; x < CITY_W; x++) cityBuild(s, 'pavement', x, 9);
  cityBuild(s, 'apartments', 2, 5, [8, 4]);
  s.city.population = housingCapacity(s.city);
  runCity(s, CITY_INTERVAL);

  // Counted apart: people stand about, vehicles drive.
  const moves = { folk: 0, car: 0 };
  for (let t = 0; t < 600; t++) {
    const was = s.city.folk.map((m) => [m.x, m.y]);
    runCity(s, 1);
    s.city.folk.forEach((m, i) => {
      if (!was[i]) return;
      const d = Math.abs(m.x - was[i][0]) + Math.abs(m.y - was[i][1]);
      assert(d <= 1, 'never more than a tile in a tick');
      if (d) {
        moves[m.kind]++;
        assertEqual([m.px, m.py], was[i], 'and the step is drawn from where they stood');
      }
    });
  }
  const people = s.city.folk.filter((m) => m.kind === 'folk').length;
  const perFolk = moves.folk / people;
  assert(perFolk > 1 && perFolk < 600 / FOLK_REST_MIN, `they reposition occasionally (${perFolk.toFixed(1)} steps in ten minutes)`);
});

test('vehicles drive along the street rather than shuffling on the spot', () => {
  const s = streetFarm(7208);
  for (let x = 0; x < CITY_W; x++) cityBuild(s, 'pavement', x, 9);
  cityBuild(s, 'apartments', 2, 5, [8, 4]);
  s.city.population = housingCapacity(s.city);
  runCity(s, CITY_INTERVAL);
  const cars = s.city.folk.filter((m) => m.kind === 'car');
  assert(cars.length > 0, 'there are vehicles about');

  let moves = 0;
  let turns = 0;
  for (let t = 0; t < 600; t++) {
    const was = cars.map((m) => [m.x, m.flip]);
    runCity(s, 1);
    cars.forEach((m, i) => {
      if (m.x !== was[i][0]) moves++;
      if (m.flip !== was[i][1]) turns++;
    });
  }
  const perCar = moves / cars.length;
  assert(perCar > 600 / (CAR_REST_MIN + CAR_REST_SPREAD), `they keep moving (${perCar.toFixed(1)} tiles in ten minutes)`);
  assert(perCar <= 600 / CAR_REST_MIN, 'but still rest between tiles');
  assert(turns < moves / 4, `and mostly carry on the way they were going (${turns} turns in ${moves} moves)`);
});

test('anyone built over moves somewhere they may stand', () => {
  const s = streetFarm(7207);
  for (let x = 0; x < CITY_W; x++) cityBuild(s, 'pavement', x, 9);
  cityBuild(s, 'apartments', 2, 5, [8, 4]);
  s.city.population = housingCapacity(s.city);
  runCity(s, CITY_INTERVAL);
  const who = s.city.folk.find((f) => f.kind === 'folk');
  const m = { x: who.x, y: who.y };
  cityDemolish(s, m.x, m.y);       // dig the paving up from under them
  assert(cityBuild(s, 'hydrant', m.x, m.y).ok, 'and put a hydrant there');
  runCity(s, CITY_INTERVAL);
  for (const f of s.city.folk.filter((x) => x.kind === 'folk')) {
    assert(!(f.x === m.x && f.y === m.y), 'nobody is left standing in a hydrant');
    assertEqual(cityGroundAt(s.city, f.x, f.y), CITY_GROUND.PAVEMENT, 'everyone is back on the paving');
  }
});

test('a city full of life replays identically, as catch-up must', () => {
  const build = (s) => {
    for (let x = 0; x < CITY_W; x++) { cityBuild(s, 'road', x, 10); cityBuild(s, 'pavement', x, 9); }
    cityBuild(s, 'apartments', 2, 5, [8, 4]);
    cityBuild(s, 'bakery', 12, 6, [3, 3]);
  };
  const [a, b] = twinGames(7208);
  a.money = b.money = 1000000;
  ownAllLots(a);
  ownAllLots(b);
  build(a);
  build(b);
  for (let i = 0; i < 4000; i++) tick(a);
  const resumed = deserialize(JSON.parse(JSON.stringify(serialize(a))));
  for (let i = 0; i < 4000; i++) tick(b);
  for (let i = 0; i < 4000; i++) { tick(a); tick(resumed); }
  for (let i = 0; i < 4000; i++) tick(b);
  assertEqual(serialize(a), serialize(b), 'one burst and two halves agree');
  assertEqual(serialize(resumed), serialize(a), 'and so does a farm reloaded halfway');
  assert(a.city.folk.length > 0, 'with people about to make it a real test');
});

test('a shop only reaches the market once people can get to it', () => {
  const s = streetFarm(7209);
  cityBuild(s, 'bakery', 2, 2, [3, 3]);
  runCity(s, CITY_INTERVAL);
  assertEqual(openShops(s.city), {}, 'a bakery in a field is not open');
  cityBuild(s, 'bakery', 2, 7, [3, 3]);
  runCity(s, CITY_INTERVAL);
  assertEqual(openShops(s.city), { bakery: 1 }, 'one on the street is');
  assertEqual(cityAppetite(s.market, 'wheat'), 1 + SHOP_APPETITE, 'and the town wants more wheat');
  assertEqual(cityAppetite(s.market, 'eggplant'), 1, 'and no more eggplant than before');
  for (let i = 0; i < 6; i++) cityBuild(s, 'bakery', 6 + i * 4, 7, [3, 3]);
  runCity(s, CITY_INTERVAL);
  assertEqual(cityAppetite(s.market, 'wheat'), 1 + SHOP_APPETITE * SHOP_APPETITE_CAP, `capped at ${SHOP_APPETITE_CAP} bakeries`);
});

test('a bakery makes wheat pay better without touching what wheat gluts at', () => {
  const s = streetFarm(7210);
  const plain = { tickCount: 0, rng: makeRng(5), market: newMarket() };
  cityBuild(s, 'bakery', 2, 7, [3, 3]);
  runCity(s, CITY_INTERVAL);
  const town = { tickCount: 0, rng: makeRng(5), market: { ...newMarket(), city: s.market.city } };
  assert(priceMultiplier(town, 'wheat') > priceMultiplier(plain, 'wheat'), 'wheat pays more');
  assert(priceMultiplier(town, 'eggplant') <= priceMultiplier(plain, 'eggplant'), 'nothing else does');
  assertEqual(glutRatio(town.market, 'wheat'), glutRatio(plain.market, 'wheat'), 'and the glut rule is unchanged');
});

test('a shop for every trade favours nothing', () => {
  const s = streetFarm(7211);
  ['bakery', 'grocer', 'dairy', 'tailor'].forEach((kind, i) => cityBuild(s, kind, 2 + i * 4, 7, [3, 3]));
  runCity(s, CITY_INTERVAL);
  assertEqual([...cityFavours(s.market)], [], 'appetites are shares, so an even boost is no boost');
  cityBuild(s, 'grocer', 20, 7, [3, 3]);
  runCity(s, CITY_INTERVAL);
  assert(cityFavours(s.market).has('eggplant'), 'a second grocer tips it towards vegetables');
});

/** What a full city does to the market, with these shops open. */
function fullCityEffect(shops = []) {
  const s = streetFarm(7212);
  shops.forEach((kind, i) => cityBuild(s, kind, 1 + i * 4, 7, [3, 3]));
  s.city.population = CITY_FULL_POPULATION;
  return cityMarketEffect(s.city);
}

/** overSeeds, but trading in a town shaped by a city. */
function overSeedsIn(effect, mix, days = 8) {
  const seeds = [1, 7, 42, 99, 900];
  return seeds.reduce((sum, seed) => {
    const s = marketFarm(seed);
    if (effect) s.market.city = effect;
    trade(s, days, mix);
    return sum + realised(s, mix);
  }, 0) / seeds.length;
}

test('an empty city leaves a beginner\'s market exactly as it was', () => {
  const s = cityFarm(7213);
  runCity(s, TICKS_PER_DAY);
  assertEqual(cityMarketEffect(s.city), null, 'nothing to say');
  const beginner = { carrot: 150, wheat: 120 };
  assertEqual(overSeedsIn(cityMarketEffect(s.city), beginner), overSeeds(beginner, 8), 'to the last cent');
});

test('a full city still pays a monoculture clearly less than a varied farm', () => {
  // Measured over three weeks across five seeds, the numbers in the design
  // doc: one crop x0.64 with no city, x0.77 in a full one, x0.85 if the city
  // has three grocers wanting exactly that crop — against x1.11 and x1.16 for
  // seven goods in the same towns. Held here at eight days for speed.
  const mono = { eggplant: 50000 };
  const seven = {
    eggplant: 20000, cabbage: 8000, tomato: 6000, corn: 5000, milk: 6000, egg: 3000, wool: 2000,
  };
  const empty = overSeedsIn(null, seven);
  for (const [name, effect] of [
    ['a full city', fullCityEffect()],
    ['a full city of grocers', fullCityEffect(['grocer', 'grocer', 'grocer'])],
  ]) {
    const one = overSeedsIn(effect, mono);
    const many = overSeedsIn(effect, seven);
    assert(one < many * 0.8, `in ${name} one crop earns x${one.toFixed(2)} against x${many.toFixed(2)}`);
    assert(one < empty, `and less than a varied farm with no city at all (x${empty.toFixed(2)})`);
  }
});

test('the city\'s premium is small and capped', () => {
  const seven = {
    eggplant: 20000, cabbage: 8000, tomato: 6000, corn: 5000, milk: 6000, egg: 3000, wool: 2000,
  };
  const empty = overSeedsIn(null, seven, 4);
  const full = overSeedsIn(fullCityEffect(), seven, 4);
  const lift = full / empty - 1;
  assert(lift > 0.1 && lift <= 0.2, `a full city lifts a varied farm by ${(lift * 100).toFixed(0)}%`);
  const s = streetFarm(7214);
  s.city.population = CITY_FULL_POPULATION * 10;
  assertEqual(cityMarketEffect(s.city).premium, 1 + CITY_PREMIUM_MAX, 'and more people never add more');
});

// --- the city: the factory district -----------------------------------------

/** A patch of factory floor at 2..12 x 2..6, and money to fill it. */
function factoryFarm(seed = 7300) {
  const s = cityFarm(seed, 1000000);
  for (let y = 2; y <= 6; y++) for (let x = 2; x <= 12; x++) cityBuild(s, 'floor', x, y);
  return s;
}

test('one production line for each colour of machine on the sheet', () => {
  const colours = Object.values(LINES).map((l) => l.colour).sort();
  assertEqual(colours, ['blue', 'green', 'red', 'yellow'], 'four lines, four colours');
  for (const [kind, l] of Object.entries(LINES)) {
    assert(CITY_BUILDABLES[kind]?.machine === kind, `${kind} is a machine you can build`);
    assert(cityGroup('factory').kinds.includes(kind), `and it is on the Factory shelf`);
    assert(ITEMS[l.output], `${l.output} is a real item`);
    assert(!TRADED.includes(l.output), `${l.output} is kept off the market`);
    assert(TRADED.includes(l.input), `${l.input} is something the farm trades`);
    assert(ITEMS[l.output].sell > ITEMS[l.input].sell, `${l.output} is worth more than ${l.input}`);
  }
  assertEqual(LINES.mill.output, 'flour', 'flour from wheat');
  assertEqual(LINES.creamery.output, 'cheese', 'cheese from milk');
  assertEqual(LINES.loom.output, 'cloth', 'cloth from wool');
  assertEqual(LINES.cannery.output, 'preserves', 'preserves from tomatoes');
});

test('a machine only goes down on factory floor', () => {
  const s = factoryFarm(7301);
  assert(/factory floor/.test(cityPlacementProblem(s, 'mill', 20, 20)), 'not on grass');
  cityBuild(s, 'pavement', 20, 21);
  assert(/factory floor/.test(cityPlacementProblem(s, 'loom', 20, 21)), 'not on pavement');
  assert(cityBuild(s, 'mill', 3, 3).ok, 'on the floor it goes down');
  assertEqual(s.money, 1000000 - 11 * 5 * FLOOR_PRICE - PAVEMENT_PRICE - MACHINE_PRICE, 'for the price of a machine');
  assertEqual(cityStructureAt(s.city, 20, 20), null, 'grass is still grass');
  assertEqual(cityStructureAt(s.city, 5, 5).kind, 'floor', 'and floor can be taken up again');
});

test('a line takes its raw good from the bag at a steady rate', () => {
  const s = factoryFarm(7302);
  cityBuild(s, 'mill', 3, 3);
  s.inventory.wheat = 100;
  runCity(s, 60 * 60);
  const perHour = Math.round(lineRate('mill', 1) * 60);
  assertEqual(s.inventory.flour, perHour, `one mill makes ${perHour} flour an hour`);
  assertEqual(s.inventory.wheat, 100 - perHour, 'from exactly that much wheat');
});

test('a slow line delivers whole units as its work adds up', () => {
  const s = factoryFarm(7303);
  cityBuild(s, 'loom', 3, 3);
  s.inventory.wool = 10;
  runCity(s, LINES.loom.ticksPerUnit - CITY_INTERVAL);
  assertEqual(s.inventory.cloth, undefined, 'nothing until the first bolt is done');
  runCity(s, CITY_INTERVAL);
  assertEqual(s.inventory.cloth, 1, 'then one');
  assertEqual(s.inventory.wool, 9, 'out of one fleece');
});

test('a line switched off makes nothing and keeps its place', () => {
  const s = factoryFarm(7304);
  cityBuild(s, 'mill', 3, 3);
  s.inventory.wheat = 100;
  runCity(s, 6 * 60);
  const made = s.inventory.flour || 0;
  setLine(s.city, 'mill', false);
  assert(!lineOn(s.city, 'mill'), 'off');
  runCity(s, 60 * 60);
  assertEqual(s.inventory.flour || 0, made, 'an hour switched off makes nothing');
  assertEqual(s.inventory.wheat, 100 - made, 'and takes nothing');
  setLine(s.city, 'mill', true);
  runCity(s, 60 * 60);
  assert(s.inventory.flour > made, 'and it starts again when switched back on');
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  setLine(s.city, 'mill', false);
  const again = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assert(lineOn(back.city, 'mill'), 'a line that was on loads on');
  assert(!lineOn(again.city, 'mill'), 'and one that was off loads off');
});

test('an idle line does not bank the time it stood idle', () => {
  // A mill that stood empty all night must not grind a night's wheat in a
  // second when some arrives.
  const s = factoryFarm(7305);
  cityBuild(s, 'mill', 3, 3);
  runCity(s, 8 * 3600);
  s.inventory.wheat = 1000;
  runCity(s, CITY_INTERVAL);
  assert((s.inventory.flour || 0) <= 1, 'one minute\'s work, not eight hours\'');
});

test('only so many machines on a line count', () => {
  const s = factoryFarm(7306);
  for (let x = 3; x < 3 + LINE_MACHINE_CAP + 2; x++) cityBuild(s, 'creamery', x, 3);
  s.inventory.milk = 10000;
  runCity(s, TICKS_PER_DAY);
  const day = Math.round(lineRate('creamery', LINE_MACHINE_CAP) * 60 * 24);
  assertEqual(s.inventory.cheese, day, `${LINE_MACHINE_CAP} creameries' worth, however many are built`);
});

test('a full factory takes part of a big farm\'s harvest, not all of it', () => {
  // A flat price is a way round the market. Throughput is what stops the
  // factory making a monoculture the best plan: a line at its cap takes about
  // a quarter of a mature farm's $50,000 a day, not the whole of it.
  for (const [line, def] of Object.entries(LINES)) {
    const perDay = lineRate(line, LINE_MACHINE_CAP) * 60 * 24 * ITEMS[def.input].sell;
    assert(perDay > 8000 && perDay < 20000, `${def.name} at full stretch takes $${Math.round(perDay)} of ${def.input} a day`);
  }
});

test('factory goods sell at a flat price, whatever the market is doing', () => {
  const s = factoryFarm(7307);
  for (let i = 0; i < 50; i++) recordSale(s, 'flour', 100, 1800);
  s.market.city = cityMarketEffect({ ...s.city, population: CITY_FULL_POPULATION }) || s.market.city;
  for (const def of Object.values(LINES)) {
    assertEqual(priceOf(s, def.output), ITEMS[def.output].sell, `${def.output} is always ${ITEMS[def.output].sell}`);
  }
  assertEqual(s.market.supply.flour, undefined, 'and selling it records nothing against the market');
});

test('a farm with a working factory replays identically', () => {
  const build = (s) => {
    s.money = 1000000;
    for (let y = 2; y <= 4; y++) for (let x = 2; x <= 8; x++) cityBuild(s, 'floor', x, y);
    cityBuild(s, 'mill', 3, 3);
    cityBuild(s, 'creamery', 5, 3);
    s.inventory.wheat = 500;
    s.inventory.milk = 200;
  };
  const [a, b] = twinGames(7308);
  ownAllLots(a);
  ownAllLots(b);
  build(a);
  build(b);
  for (let i = 0; i < 7200; i++) tick(a);
  for (let i = 0; i < 3600; i++) tick(b);
  const resumed = deserialize(JSON.parse(JSON.stringify(serialize(b))));
  for (let i = 0; i < 3600; i++) tick(resumed);
  assertEqual(serialize(resumed), serialize(a), 'a reloaded factory carries on exactly');
  assert(a.inventory.flour > 0, 'having actually made something');
});

test('the factory fittings join up into runs', () => {
  const s = factoryFarm(7309);
  for (let x = 3; x <= 6; x++) cityBuild(s, 'conveyor', x, 4);
  assertEqual(runPiece(s.city, 'conveyor', 3, 4, FACTORY.belt), FACTORY.belt.left, 'a left end');
  assertEqual(runPiece(s.city, 'conveyor', 4, 4, FACTORY.belt), FACTORY.belt.mid, 'a middle');
  assertEqual(runPiece(s.city, 'conveyor', 6, 4, FACTORY.belt), FACTORY.belt.right, 'a right end');
  for (let y = 2; y <= 4; y++) cityBuild(s, 'conveyorTrim', 10, y);
  assertEqual(runPiece(s.city, 'conveyorTrim', 10, 2, FACTORY.beltTrim), FACTORY.beltTrim.top, 'a belt down has a top');
  assertEqual(runPiece(s.city, 'conveyorTrim', 10, 4, FACTORY.beltTrim), FACTORY.beltTrim.bottom, 'and a bottom');
  cityBuild(s, 'pipe', 12, 6);
  assertEqual(runPiece(s.city, 'pipe', 12, 6, FACTORY.pipe), FACTORY.pipe.single, 'and one alone stands alone');
});

// --- offline shell ------------------------------------------------------






test('the service worker never fills its cache from the browser cache', () => {
  // A bare fetch(request) or cache.add(url) is answered by the HTTP cache, which
  // on GitHub Pages can be ten minutes stale: the previous build's module gets
  // pinned under the new version. Every fetch goes through fresh().
  const sw = readFileSync('sw.js', 'utf8');
  assertEqual(sw.match(/fetch\((?!fresh\()[^)]*\)/g) || [], [], 'fetches that could be served stale');
  assertEqual(sw.match(/cache\.add\((?!fresh\()[^)]*\)/g) || [], [], 'precache adds that could be served stale');
});

test('every module is precached by the service worker', () => {
  // The shell list in sw.js is hand-written and drifts: a new module that isn't
  // in it is fetched from the network, and since main.js imports statically, a
  // cold offline open fails the whole module graph rather than losing one
  // feature. This caught js/ui/summary.js going missing.
  const sw = readFileSync('sw.js', 'utf8');
  const shell = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);

  const modules = shippedFiles('js', ['.js']);

  const missing = modules.filter((m) => !shell.includes(m));
  assertEqual(missing, [], 'these modules would 404 when the game is opened offline');
});

test('every asset the game actually asks for is precached', () => {
  // The check above only walked js/. Every art sheet so far has been added to
  // the shell by hand, and a missed one is a 404 offline with nothing to catch
  // it — assets/animals/farm.png was exactly this near-miss.
  //
  // Referenced files, not every file on disk: an unused sheet sitting in
  // assets/ shouldn't be forced into the shell, where it would cost every
  // player a download for something nothing loads.
  const sw = readFileSync('sw.js', 'utf8');
  const shell = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);

  const sources = [
    'index.html', 'manifest.json',
    ...shippedFiles('css', ['.css']),
    ...shippedFiles('js', ['.js']),
  ];
  const referenced = new Set();
  for (const file of sources) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:\.\.\/)?((?:assets|icons|css)\/[\w./-]+\.(?:png|css|json))/g)) {
      referenced.add(m[1]);
    }
  }

  assert(referenced.size >= 8, `expected to find the art sheets, found ${referenced.size}`);
  const missing = [...referenced].filter((p) => !shell.includes(p)).sort();
  assertEqual(missing, [], 'these would 404 when the game is opened offline');
});

test('the service worker does not precache files that no longer exist', () => {
  const sw = readFileSync('sw.js', 'utf8');
  const shell = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  // './' is the navigation entry, not a file on disk.
  const stale = shell.filter((p) => p !== '' && !existsSync(p));
  assertEqual(stale, [], 'the install step would fail to cache these');
});

test('the demonstration city fits its own layout and costs nothing', () => {
  const s = newGame(7);
  const money = s.money;
  const res = buildDemoCity(s);
  assert(res.ok, 'it builds on an empty city');
  assertEqual(res.refused, [], 'every piece of the layout is somewhere it may go');
  assertEqual(s.money, money, 'the purse is put back');
  assertEqual(Object.keys(openShops(s.city)).sort(), ['bakery', 'dairy', 'grocer', 'tailor'], 'all four shops are open');
  assertEqual(Object.keys(workingMachines(s.city)).sort(), ['cannery', 'creamery', 'loom', 'mill'], 'all four lines run');
  assert(s.city.population > 0 && s.city.population === housingCapacity(s.city), 'and everyone is home');
  assert(!buildDemoCity(s).ok, 'it will not clear a city that is already built');
  assert(buildDemoCity(s, { force: true }).ok, 'unless told to');
});

test('a name is kept as tidy text, and cut by whole characters', () => {
  assertEqual(cleanName('  Sir   Fluffs\n a lot of the manor  '), 'Sir Fluffs a lot', 'trimmed, collapsed and cut');
  assertEqual(cleanName(''), '', 'nothing stays nothing');
  assertEqual(cleanName(null), '', 'and so does no value at all');
  assertEqual(cleanName('   '), '', 'spaces alone are not a name');
  assertEqual([...cleanName('🦊'.repeat(40))].length, NAME_MAX, 'an emoji counts once and is never halved');
  assertEqual(cleanName('<b>x</b>'), '<b>x</b>', 'markup is just letters; the UI only ever sets it as text');
});

test('naming an animal sets, changes and removes its name', () => {
  const s = newGame(8101);
  const cow = makeAnimal(s, 'cow', 5, 5);
  assertEqual(calledAs(cow), 'the cow', 'unnamed, it goes by its kind');
  assert(nameAnimal(s, cow, '  Biscuit ').ok, 'it can be named');
  assertEqual(cow.name, 'Biscuit', 'cleaned on the way in');
  assertEqual(calledAs(cow), 'Biscuit', 'and goes by it');
  nameAnimal(s, cow, 'Crumpet');
  assertEqual(cow.name, 'Crumpet', 'renamed');
  nameAnimal(s, cow, '   ');
  assert(!('name' in cow), 'an empty name takes it away, leaving no field behind');
});

test('a wild animal cannot be named until it is won over', () => {
  const s = newGame(8102);
  const fox = makeAnimal(s, WILD_IDS[0], 5, 5);
  fox.wild = true;
  assert(!nameAnimal(s, fox, 'Rusty').ok, 'not while it is wild');
  assert(!('name' in fox), 'and nothing is written');
  fox.wild = false;
  assert(nameAnimal(s, fox, 'Rusty').ok, 'but once it is hers');
});

test('a name survives a save and a load', () => {
  const s = newGame(8103);
  const hen = makeAnimal(s, 'chicken', 6, 6);
  nameAnimal(s, hen, 'Henrietta 🐔');
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.animals.find((a) => a.id === hen.id).name, 'Henrietta 🐔', 'the same name comes back');
});

// --- the sanctuary ------------------------------------------------------

/** A farm with money and one small enclosure at 5,5. */
function sanctuaryFarm(seed = 8200, size = [6, 6]) {
  const s = newGame(seed);
  s.money = 1000000;
  ownAllLots(s);
  assert(cityBuild(s, 'paddock', 5, 5, size, s.sanctuary).ok, 'an enclosure goes up');
  return s;
}

/** A befriended animal of the first wild kind, standing on the farm. */
function friend(s, type = WILD_IDS[0]) {
  return makeAnimal(s, type, s.farmer.x, s.farmer.y);
}

test('every sanctuary buildable is on exactly one shelf, and every shelf entry exists', () => {
  const listed = SANCTUARY_GROUPS.flatMap((g) => g.kinds);
  for (const kind of Object.keys(SANCTUARY_BUILDABLES)) {
    assertEqual(listed.filter((k) => k === kind).length, 1, `${kind} should be in exactly one group`);
  }
  for (const kind of listed) {
    assert(cityCost(kind) > 0, `${kind} is something that can be bought`);
    assertEqual(listed.filter((k) => k === kind).length, 1, `${kind} is listed once`);
  }
  assert(SANCTUARY_GROUPS.length <= 4, 'four buttons at most, as the city has');
});

test('the sanctuary and the city are separate maps', () => {
  const s = sanctuaryFarm();
  assertEqual(s.city.pieces.length, 0, 'building in the sanctuary leaves the city alone');
  assertEqual(pens(s.sanctuary).length, 1, 'and the enclosure is where it was put');
  assertEqual(s.money, 1000000 - penCost(6, 6), 'paid for in money, at the quoted price');
});

test('an enclosure holds animals by its floor, and comforts make room for more', () => {
  const s = sanctuaryFarm(8201, [6, 6]);
  const pen = pens(s.sanctuary)[0];
  const floor = 4 * 4;
  assertEqual(penCapacity(s.sanctuary, pen), floor / TILES_PER_ANIMAL, 'bare, it is floor over room-per-animal');
  assert(cityBuild(s, 'oak', 6, 6, undefined, s.sanctuary).ok, 'a tree goes inside');
  assert(cityBuild(s, 'pool', 8, 8, undefined, s.sanctuary).ok, 'and so does a pool');
  assertEqual(penComforts(s.sanctuary, pen), 2, 'each is a comfort');
  assertEqual(penCapacity(s.sanctuary, pen), Math.floor((floor / TILES_PER_ANIMAL) * (1 + 2 * COMFORT_BONUS)),
    'and each makes room');
});

test('comforts keep off the fence, and nothing else goes inside an enclosure', () => {
  const s = sanctuaryFarm(8202, [6, 6]);
  assert(!cityBuild(s, 'oak', 5, 5, undefined, s.sanctuary).ok, 'not on the corner post');
  assert(!cityBuild(s, 'oak', 7, 5, undefined, s.sanctuary).ok, 'nor along the fence');
  assert(!cityBuild(s, 'bench', 6, 6, undefined, s.sanctuary).ok, 'a bench is for visitors, outside');
  assert(!cityBuild(s, 'trail', 6, 6, undefined, s.sanctuary).ok, 'and a trail does not run through one');
  assert(!cityBuild(s, 'paddock', 8, 8, [4, 4], s.sanctuary).ok, 'nor one enclosure across another');
  assert(cityBuild(s, 'trail', 4, 5, undefined, s.sanctuary).ok, 'a trail runs alongside');
  assert(!cityBuild(s, 'paddock', 1, 4, [4, 4], s.sanctuary).ok, 'and an enclosure will not go over a trail');
});

test('an enclosure cannot be dragged past its limits', () => {
  const s = sanctuaryFarm();
  assert(!cityBuild(s, 'paddock', 20, 20, [PEN_LIMITS.minW - 1, 4], s.sanctuary).ok, 'too small');
  assert(!cityBuild(s, 'paddock', 20, 20, [PEN_LIMITS.maxW + 1, 4], s.sanctuary).ok, 'too wide');
});

test('only befriended and gifted animals can go, and only once there is room', () => {
  const s = newGame(8203);
  const fox = friend(s);
  assertEqual(canSendToSanctuary(s, fox).reason, 'build an enclosure in the sanctuary first', 'nowhere to go yet');
  s.money = 1000000;
  ownAllLots(s);
  cityBuild(s, 'paddock', 5, 5, [4, 4], s.sanctuary);

  const cow = makeAnimal(s, 'cow', 3, 3);
  assert(!isSanctuaryKind('cow'), 'a cow is livestock');
  assert(!canSendToSanctuary(s, cow).ok, 'and stays on the farm');
  assert(isSanctuaryKind('unicorn'), 'a birthday mythical may go');

  const wild = friend(s, WILD_IDS[1]);
  wild.wild = true;
  assertEqual(canSendToSanctuary(s, wild).reason, 'it is still wild', 'not before it is won over');

  assert(sendToSanctuary(s, fox).ok, 'the fox goes');
  const second = friend(s, WILD_IDS[2]);
  assert(/full/.test(canSendToSanctuary(s, second).reason), 'a 4x4 enclosure holds one, and then it is full');
});

test('an animal keeps who it is there and back, and comes home fed', () => {
  const s = sanctuaryFarm();
  const fox = friend(s);
  nameAnimal(s, fox, 'Rusty');
  fox.affection = 60;
  fox.food = 1;
  fox.water = 1;
  const variant = fox.variant;
  const onFarm = s.animals.length;

  const sent = sendToSanctuary(s, fox);
  assert(sent.ok, 'it goes');
  assertEqual(s.animals.length, onFarm - 1, 'and leaves the farm entirely');
  assert(!s.animals.includes(fox), 'the farm no longer has it');
  const r = s.sanctuary.residents[0];
  assertEqual([r.name, r.affection, r.type, r.variant], ['Rusty', 60, fox.type, variant], 'the same animal');
  assert(!('food' in r) && !('water' in r), 'with no hunger or thirst to keep track of');
  const pen = pens(s.sanctuary)[0];
  assert(r.x > pen.x && r.x < pen.x + pen.w - 1 && r.y > pen.y && r.y < pen.y + pen.h - 1, 'standing inside the fence');

  const home = bringHome(s, r);
  assert(home.ok, 'and comes back');
  assertEqual(s.sanctuary.residents.length, 0, 'leaving the sanctuary');
  const a = home.animal;
  assertEqual([a.name, a.affection, a.type, a.variant], ['Rusty', 60, fox.type, variant], 'still the same animal');
  assert(a.food > 1 && a.water > 1, 'fed and watered, as a bought one arrives');
  assert(!a.wild, 'and still hers');
});

test('residents stay inside their own enclosure however long they wander', () => {
  const s = sanctuaryFarm(8204, [7, 7]);
  cityBuild(s, 'oak', 8, 8, undefined, s.sanctuary);
  cityBuild(s, 'pool', 7, 7, undefined, s.sanctuary);
  for (let i = 0; i < 4; i++) assert(sendToSanctuary(s, friend(s, WILD_IDS[i])).ok, `animal ${i} goes`);
  const pen = pens(s.sanctuary)[0];
  let moves = 0;
  for (let t = 0; t < 3000; t++) {
    const was = s.sanctuary.residents.map((r) => [r.x, r.y]);
    s.tickCount++;
    updateSanctuary(s);
    s.sanctuary.residents.forEach((r, i) => {
      const d = Math.abs(r.x - was[i][0]) + Math.abs(r.y - was[i][1]);
      assert(d <= 1, 'never more than a tile in a tick');
      if (d) moves++;
      assert(r.x > pen.x && r.x < pen.x + pen.w - 1 && r.y > pen.y && r.y < pen.y + pen.h - 1, 'inside the fence');
      assert(!(r.x === 8 && r.y === 8), 'not in the tree');
      assert(!(r.x === 7 && r.y === 7), 'nor in the pool');
    });
    const spots = new Set(s.sanctuary.residents.map((r) => `${r.x},${r.y}`));
    assertEqual(spots.size, s.sanctuary.residents.length, 'and never two on one tile');
  }
  assert(moves > 4, `they do move about (${moves} steps)`);
});

test('an enclosure with animals in it cannot be taken down', () => {
  const s = sanctuaryFarm();
  const sent = sendToSanctuary(s, friend(s));
  assertEqual(sanctuaryDemolish(s, 5, 5).reason, 'bring its animals home first', 'not while someone lives there');
  bringHome(s, sent.resident);
  const before = s.money;
  assert(sanctuaryDemolish(s, 5, 5).ok, 'once it is empty it comes down');
  assertEqual(s.money, before + Math.floor(penCost(6, 6) * CITY_REFUND), 'for half its price back');
});

test('visitors leave donations by the variety of animals and the size of the city', () => {
  const s = sanctuaryFarm(8205, [10, 10]);
  sendToSanctuary(s, friend(s, WILD_IDS[0]));
  sendToSanctuary(s, friend(s, WILD_IDS[0]));
  sendToSanctuary(s, friend(s, WILD_IDS[1]));
  assertEqual(kindsKept(s.sanctuary), 2, 'two of one kind are one thing to see');
  s.city.population = 1000;
  assertEqual(donationsPerDay(s), 0, 'nothing without a visitor centre to leave it at');
  assert(cityBuild(s, 'visitorCentre', 20, 20, [3, 2], s.sanctuary).ok, 'a visitor centre');
  assertEqual(donationsPerDay(s), DONATION_PER_KIND * 2, 'a full city, two kinds');
  s.city.population = 500;
  assertEqual(donationsPerDay(s), DONATION_PER_KIND, 'half a city, half as much');
  s.city.population = 0;
  assertEqual(donationsPerDay(s), 0, 'and nobody to visit, nothing');
  assertEqual(visitorsWanted(s), 0, 'nor anyone to draw');
});

test('the donation box fills, stops when full, and empties into the purse', () => {
  const s = sanctuaryFarm(8206, [10, 10]);
  sendToSanctuary(s, friend(s, WILD_IDS[0]));
  cityBuild(s, 'visitorCentre', 20, 20, [3, 2], s.sanctuary);
  s.city.population = 1000;
  const day = 24 * 60 * 60;
  for (let t = 0; t < day; t += SANCTUARY_INTERVAL) { s.tickCount += SANCTUARY_INTERVAL; updateSanctuary(s); }
  assert(Math.abs(s.sanctuary.donations - DONATION_PER_KIND) < 0.5, `a day's worth after a day (${s.sanctuary.donations})`);
  for (let t = 0; t < 10 * day; t += SANCTUARY_INTERVAL) { s.tickCount += SANCTUARY_INTERVAL; updateSanctuary(s); }
  assert(Math.abs(s.sanctuary.donations - DONATION_PER_KIND * DONATION_BOX_DAYS) < 0.001, 'and no more than the box holds');
  const before = s.money;
  const got = collectDonations(s);
  assertEqual(got.got, DONATION_PER_KIND * DONATION_BOX_DAYS, 'all of it comes out');
  assertEqual(s.money, before + got.got, 'into the purse');
  assert(!collectDonations(s).ok, 'and an empty box gives nothing');
});

test('the sanctuary survives a save, and a farm from before it gets an empty one', () => {
  const s = sanctuaryFarm();
  cityBuild(s, 'oak', 6, 6, undefined, s.sanctuary);
  cityBuild(s, 'trail', 2, 2, undefined, s.sanctuary);
  const fox = friend(s);
  nameAnimal(s, fox, 'Rusty');
  sendToSanctuary(s, fox);
  s.sanctuary.donations = 12.5;
  const data = JSON.parse(JSON.stringify(serialize(s)));
  const back = deserialize(data);
  assertEqual(back.sanctuary.pieces.length, s.sanctuary.pieces.length, 'the same pieces');
  assertEqual(back.sanctuary.residents[0].name, 'Rusty', 'the same animal');
  assertEqual(back.sanctuary.donations, 12.5, 'the same box');
  assertEqual(sanctuaryCapacity(back.sanctuary), sanctuaryCapacity(s.sanctuary), 'the same room');

  delete data.sanctuary;
  const old = deserialize(data);
  assertEqual([old.sanctuary.pieces.length, old.sanctuary.residents.length], [0, 0], 'an empty one, ready to build');
});

test('a resident whose enclosure is missing from a save is brought home, not lost', () => {
  const s = sanctuaryFarm();
  const fox = friend(s);
  nameAnimal(s, fox, 'Rusty');
  sendToSanctuary(s, fox);
  const data = JSON.parse(JSON.stringify(serialize(s)));
  data.sanctuary.pieces = [];
  const back = deserialize(data);
  assertEqual(back.sanctuary.residents.length, 0, 'nobody is left with nowhere to stand');
  assert(back.animals.some((a) => a.name === 'Rusty'), 'the fox is back on the farm');
});

test('a farm with a busy sanctuary replays identically', () => {
  const build = (s) => {
    buildDemoCity(s);
    const res = buildDemoSanctuary(s);
    assert(res.ok && res.refused.length === 0, 'the demonstration sanctuary fits its own layout');
    assert(res.animals > 30, `and is well stocked (${res.animals})`);
  };
  const [a, b] = twinGames(8207);
  build(a);
  build(b);
  for (let i = 0; i < 7200; i++) tick(a);
  for (let i = 0; i < 3600; i++) tick(b);
  const resumed = deserialize(JSON.parse(JSON.stringify(serialize(b))));
  for (let i = 0; i < 3600; i++) tick(resumed);
  assertEqual(serialize(resumed), serialize(a), 'a reloaded sanctuary carries on exactly');
  assert(a.sanctuary.folk.length > 0, 'with visitors about');
});

/** Files of the given kinds under a directory, as shell-relative paths. */
function shippedFiles(dir, extensions) {
  const out = [];
  (function walk(d) {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = `${d}/${entry.name}`;
      if (entry.isDirectory()) walk(p);
      else if (extensions.some((ext) => p.endsWith(ext))) out.push(p.replace(/^\.\//, ''));
    }
  }(dir));
  return out;
}

// --- lots for the city and the sanctuary ---------------------------------

/** The tile bounds of a place's middle lot: where a new one starts. */
function middleLot(place) {
  const { px, py } = middlePlot(place.w, place.h);
  return { px, py, ...plotBounds(px, py) };
}

test('a new city and sanctuary are a 3x3 of lots with the middle one owned', () => {
  const s = newGame(8300);
  for (const where of ['city', 'sanctuary']) {
    const place = s[where];
    assertEqual([place.w, place.h], [PLOT * 3, PLOT * 3], `${where}: nine lots of ${PLOT}`);
    assertEqual(totalPlots(s, where), 9, `${where}: nine to own`);
    assertEqual(ownedCount(s, where), 1, `${where}: one owned`);
    const m = middleLot(place);
    assert(ownsTile(place, m.x0, m.y0) && ownsTile(place, m.x1 - 1, m.y1 - 1), `${where}: the middle one`);
    assert(!ownsTile(place, m.x0 - 1, m.y0) && !ownsTile(place, 0, 0), `${where}: and none of the others`);
  }
  assertEqual(ownedCount(s), s.grid.owned.size, 'the farm still counts its own plots');
});

test('nothing goes down on a lot that is not owned', () => {
  const s = newGame(8301);
  s.money = 1000000;
  const m = middleLot(s.city);
  assertEqual(cityPlacementProblem(s, 'road', m.x0 - 1, m.y0), NOT_OWNED, 'no road next door');
  assertEqual(cityPlacementProblem(s, 'lamp', m.x0 - 1, m.y0), NOT_OWNED, 'no lamp');
  assertEqual(cityPlacementProblem(s, 'apartments', m.x0 - 1, m.y0, [3, 3]), NOT_OWNED, 'no block straddling the line');
  assert(cityBuild(s, 'road', m.x0, m.y0).ok, 'but on the owned lot, yes');
  const sm = middleLot(s.sanctuary);
  assertEqual(cityPlacementProblem(s, 'paddock', sm.x1 - 2, sm.y0, [4, 4], s.sanctuary), NOT_OWNED,
    'nor an enclosure over the sanctuary\'s edge');
  assert(cityBuild(s, 'paddock', sm.x0, sm.y0, [4, 4], s.sanctuary).ok, 'inside it, yes');
  assertEqual(s.money, 1000000 - ROAD_PRICE - penCost(4, 4), 'and the refusals cost nothing');
});

test('city and sanctuary lots are bought the way farmland is, each at its own price', () => {
  const s = newGame(8302);
  const m = middleLot(s.city);
  s.money = CITY_LOT_PRICE_STEP - 1;
  assert(!canBuyPlot(s, m.px + 1, m.py, 'city').ok, 'not without the money');
  s.money = 10000000;
  assert(/border/.test(canBuyPlot(s, m.px + 1, m.py + 1, 'city').reason), 'a corner lot has to wait for a neighbour');
  assert(/already/.test(canBuyPlot(s, m.px, m.py, 'city').reason), 'and the middle is already yours');
  assertEqual(buyablePlots(s, 'city').length, 4, 'four lots border the middle');

  const farmPrice = nextLandPrice(s);
  const before = s.money;
  assertEqual(buyPlot(s, m.px + 1, m.py, 'city').price, CITY_LOT_PRICE_STEP, 'the second lot is one step');
  assertEqual(nextLandPrice(s, 'city'), 2 * CITY_LOT_PRICE_STEP, 'the third is two');
  assertEqual(s.money, before - CITY_LOT_PRICE_STEP, 'paid for');
  assertEqual(nextLandPrice(s), farmPrice, 'and farmland costs what it did');
  assertEqual(nextLandPrice(s, 'sanctuary'), SANCTUARY_LOT_PRICE_STEP, 'and so does the sanctuary\'s first');

  assert(cityBuild(s, 'apartments', m.x1 - 1, m.y0, [3, 3]).ok, 'a block can now straddle the two lots');
  assert(buyPlot(s, m.px + 1, m.py + 1, 'city').ok, 'and the corner can be bought now it has a neighbour');
  assert(buyPlot(s, m.px, m.py - 1, 'sanctuary').ok, 'a sanctuary lot buys the same way');
  assertEqual(ownedCount(s, 'sanctuary'), 2, 'two sanctuary lots');
  assertEqual(ownedCount(s, 'city'), 3, 'three city lots');
});

test('bought lots survive a save', () => {
  const s = newGame(8303);
  s.money = 10000000;
  const m = middleLot(s.city);
  buyPlot(s, m.px - 1, m.py, 'city');
  buyPlot(s, m.px, m.py + 1, 'sanctuary');
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual([...back.city.owned].sort(), [...s.city.owned].sort(), 'the city\'s lots');
  assertEqual([...back.sanctuary.owned].sort(), [...s.sanctuary.owned].sort(), 'the sanctuary\'s lots');
});

test('a city and sanctuary from before lots move whole into the middle lot', () => {
  // Built in a fixture that owns everything, at the coordinates a single-lot
  // save would have used, then cut down to the old 40x40 shape.
  const s = cityFarm(8304, 10000000);
  for (let x = 0; x < PLOT; x++) { cityBuild(s, 'road', x, 10); cityBuild(s, 'pavement', x, 9); }
  cityBuild(s, 'apartments', 2, 5, [8, 4]);
  cityBuild(s, 'bakery', 12, 6, [3, 3]);
  cityBuild(s, 'paddock', 5, 5, [6, 6], s.sanctuary);
  const fox = friend(s);
  nameAnimal(s, fox, 'Rusty');
  assert(sendToSanctuary(s, fox).ok, 'a fox goes to live there');
  s.city.population = housingCapacity(s.city);
  runCity(s, CITY_INTERVAL);
  assert(s.city.folk.length > 0, 'with people about');

  const data = JSON.parse(JSON.stringify(serialize(s)));
  const shrink = (place) => {
    const w = place.w;
    place.ground = place.ground.filter((_, i) => i % w < PLOT && Math.floor(i / w) < PLOT);
    place.w = PLOT;
    place.h = PLOT;
    delete place.lots;
  };
  shrink(data.city);
  shrink(data.sanctuary);
  data.version = 12;

  const back = deserialize(migrate(data));
  assertEqual(back.version, SAVE_VERSION, 'brought up to date');
  const m = middleLot(back.city);
  assertEqual([back.city.w, back.sanctuary.w], [PLOT * 3, PLOT * 3], 'both are nine lots now');
  assertEqual([ownedCount(back, 'city'), ownedCount(back, 'sanctuary')], [1, 1], 'with the middle one owned');
  assertEqual(back.city.pieces.map((p) => [p.kind, p.x - m.x0, p.y - m.y0]),
    s.city.pieces.map((p) => [p.kind, p.x, p.y]), 'every piece where it was, one lot across and down');
  assertEqual(cityGroundAt(back.city, m.x0 + 3, m.y0 + 10), CITY_GROUND.ROAD, 'the road with them');
  assertEqual(cityGroundAt(back.city, 3, 10), CITY_GROUND.GRASS, 'and nothing left behind');
  assertEqual(housingCapacity(back.city), housingCapacity(s.city), 'room for just as many people');
  assertEqual(back.city.folk.map((f) => [f.x - m.x0, f.y - m.y0]), s.city.folk.map((f) => [f.x, f.y]),
    'who are standing where they were');
  const r = back.sanctuary.residents[0];
  assertEqual(r.name, 'Rusty', 'the fox is still there');
  assertEqual([r.x - m.x0, r.y - m.y0], [s.sanctuary.residents[0].x, s.sanctuary.residents[0].y], 'in its enclosure');
  assertEqual(sanctuaryCapacity(back.sanctuary), sanctuaryCapacity(s.sanctuary), 'which holds as many as before');
  for (const p of [...back.city.pieces, ...back.sanctuary.pieces]) {
    assert(ownsTile(back.city, p.x, p.y), `the ${p.kind} is on owned land`);
  }
});

test('the demonstration city and sanctuary are built in the lot a new one owns', () => {
  const s = newGame(8305);
  const city = buildDemoCity(s);
  assertEqual(city.refused, [], 'nothing refused');
  const sanctuary = buildDemoSanctuary(s);
  assertEqual(sanctuary.refused, [], 'nothing refused there either');
  for (const p of [...s.city.pieces, ...s.sanctuary.pieces]) {
    assert(ownsTile(s.city, p.x, p.y), `the ${p.kind} is on the middle lot`);
  }
});

// --- fences and the rest, laid in runs ------------------------------------

test('a run is a straight line between two ends, or a ring between two corners', () => {
  assertEqual(runTiles(3, 5, 6, 5), [{ x: 3, y: 5 }, { x: 4, y: 5 }, { x: 5, y: 5 }, { x: 6, y: 5 }], 'across');
  assertEqual(runTiles(2, 4, 2, 1).length, 4, 'down, from either end');
  assertEqual(runTiles(7, 7, 7, 7), [{ x: 7, y: 7 }], 'one tile');
  const ring = runTiles(48, 38, 56, 45);
  assertEqual(ring.length, 2 * 9 + 2 * 6, 'a 9x8 ring is its outline: thirty tiles');
  assertEqual(new Set(ring.map((t) => `${t.x},${t.y}`)).size, ring.length, 'each tile once');
  assert(ring.every((t) => t.x === 48 || t.x === 56 || t.y === 38 || t.y === 45), 'and none inside');
  assertEqual(runTiles(56, 45, 48, 38).length, ring.length, 'whichever corner comes first');
});

test('a ring of fence goes up in one go, paid for once', () => {
  const s = sanctuaryFarm(8400);
  const before = s.money;
  const res = cityBuildRun(s, 'picketFence', runTiles(20, 20, 28, 27), s.sanctuary);
  assert(res.ok, 'laid');
  assertEqual(res.count, 30, 'thirty pieces');
  assertEqual(before - s.money, 30 * cityDef('picketFence').price, 'for thirty pieces\' money');
  for (const t of runTiles(20, 20, 28, 27)) {
    assertEqual(cityStructureAt(s.sanctuary, t.x, t.y)?.kind, 'picketFence', `fence at ${t.x},${t.y}`);
  }
  assertEqual(cityStructureAt(s.sanctuary, 24, 24), null, 'and the middle left open');
});

test('a run goes round what is in its way, keeps what is there, and says so', () => {
  const s = sanctuaryFarm(8401);
  cityBuild(s, 'oak', 33, 30, undefined, s.sanctuary);
  cityBuild(s, 'picketFence', 31, 30, undefined, s.sanctuary);
  const plan = cityRunPlan(s, 'picketFence', runTiles(30, 30, 36, 30), s.sanctuary);
  assertEqual(plan.already, 1, 'the fence already there is kept');
  assertEqual(plan.skipped, [{ x: 33, y: 30 }], 'the tree is gone round');
  assert(/tree is in the way/.test(plan.problem), 'and named');
  assertEqual(plan.lay.length, 5, 'the rest goes up');
  assertEqual(plan.cost, 5 * cityDef('picketFence').price, 'and only that is charged');
  assert(!cityBuildRun(s, 'picketFence', [{ x: 31, y: 30 }], s.sanctuary).ok, 'a run of nothing new is refused');
});

test('a run that cannot be afforded lays none of it', () => {
  const s = sanctuaryFarm(8402);
  s.money = 5 * cityDef('picketFence').price;
  const res = cityBuildRun(s, 'picketFence', runTiles(20, 20, 29, 20), s.sanctuary);
  assert(!res.ok && /costs/.test(res.reason), 'refused');
  assertEqual(cityStructureAt(s.sanctuary, 20, 20), null, 'not even the first five');
  assertEqual(s.money, 5 * cityDef('picketFence').price, 'and nothing spent');
});

test('everything laid in runs in the city joins up, and nothing else is laid in runs', () => {
  const s = cityFarm(8403, 1000000);
  assert(cityBuildRun(s, 'chainFence', runTiles(3, 3, 8, 3)).ok, 'a wire fence across');
  assert(!cityBuildRun(s, 'lamp', runTiles(3, 5, 8, 5)).ok, 'but not a row of lamps');
  assertEqual(cityStructureAt(s.city, 3, 5), null, 'none of which went down');
});

test('a fenced ring\'s right wall has its posts on the right, under the right-hand corners', () => {
  // The post line has two pieces on the sheet, posts at the left edge of the
  // tile or the right. With only the left one, a ring's right wall stood a
  // tile's width inside its own corners.
  const s = sanctuaryFarm(8404);
  for (const kind of ['picketFence', 'chainFence']) {
    const y0 = kind === 'picketFence' ? 20 : 30;
    cityBuildRun(s, kind, runTiles(20, y0, 26, y0 + 5), s.sanctuary);
    const [v, vr] = kind === 'picketFence' ? [CITY.picketV, CITY.picketVR] : [CITY.chainV, CITY.chainVR];
    for (let y = y0 + 1; y < y0 + 5; y++) {
      assertEqual(fencePiece(s.sanctuary, kind, 20, y), v, `${kind}: the left wall at ${y}, posts on the left`);
      assertEqual(fencePiece(s.sanctuary, kind, 26, y), vr, `${kind}: the right wall at ${y}, posts on the right`);
    }
  }
  cityBuildRun(s, 'picketFence', runTiles(40, 20, 40, 25), s.sanctuary);
  assertEqual(fencePiece(s.sanctuary, 'picketFence', 40, 22), CITY.picketV, 'a line on its own keeps its posts on the left');
});

// --- moving animals in the sanctuary ---------------------------------------

test('the sanctuary has a Move tool', () => {
  assert(SANCTUARY_TOOLS.some((t) => t.id === 'move'), 'Move is on the sanctuary\'s tool bar');
  assert(!CITY_TOOLS.some((t) => t.id === 'move'), 'and not the city\'s, which has no animals');
});

test('an animal can be put down anywhere free in its own enclosure', () => {
  // The paddock is 5..12 square, so its floor is 6..11.
  const s = sanctuaryFarm(8500, [8, 8]);
  cityBuild(s, 'oak', 9, 9, undefined, s.sanctuary);
  cityBuild(s, 'pool', 10, 6, undefined, s.sanctuary);
  assert(sendToSanctuary(s, friend(s, WILD_IDS[0])).ok, 'one goes');
  assert(sendToSanctuary(s, friend(s, WILD_IDS[1])).ok, 'and another');
  const [a, b] = s.sanctuary.residents;
  const spot = [[6, 6], [6, 11], [11, 11], [7, 10]].find(([x, y]) => !residentAt(s.sanctuary, x, y));

  assert(moveResident(s, a, spot[0], spot[1]).ok, 'into a free spot');
  assertEqual([a.x, a.y, a.px, a.py], [spot[0], spot[1], spot[0], spot[1]], 'standing there, not sliding there');
  assertEqual(residentMoveProblem(s, a, 20, 20), 'animals stay inside an enclosure', 'not out on the grass');
  assertEqual(residentMoveProblem(s, a, 5, 7), 'animals stay inside an enclosure', 'nor on the fence');
  assertEqual(residentMoveProblem(s, a, 9, 9), 'something is standing there', 'nor in the tree');
  assertEqual(residentMoveProblem(s, a, 10, 6), 'that is water', 'nor in the pool');
  assertEqual(residentMoveProblem(s, a, b.x, b.y), 'another animal is there', 'nor on top of another');
  assertEqual(residentMoveProblem(s, a, a.x, a.y), null, 'putting it back where it was is fine');
  const at = [a.x, a.y];
  assert(!moveResident(s, a, 20, 20).ok, 'a refusal');
  assertEqual([a.x, a.y], at, 'leaves it where it was');
});

test('an animal can be moved into another enclosure with room, and stays there', () => {
  const s = sanctuaryFarm(8501, [6, 6]);
  assert(cityBuild(s, 'paddock', 20, 5, [4, 4], s.sanctuary).ok, 'a small second enclosure');
  const [first, small] = pens(s.sanctuary);
  assertEqual(penCapacity(s.sanctuary, small), 1, 'with room for one');
  for (let i = 0; i < 3; i++) sendToSanctuary(s, friend(s, WILD_IDS[i]));
  const inFirst = () => s.sanctuary.residents.filter((r) => r.pen === first.id);
  const [a, b] = inFirst();

  const res = moveResident(s, a, 21, 6);
  assert(res.ok && res.moved, 'moved across');
  assertEqual(a.pen, small.id, 'it lives there now');
  assertEqual(residentMoveProblem(s, b, 22, 7), 'that enclosure is full', 'and that one is now full');

  for (let t = 0; t < 2000; t++) { s.tickCount++; updateSanctuary(s); }
  assert(a.x > small.x && a.x < small.x + small.w - 1 && a.y > small.y && a.y < small.y + small.h - 1,
    'it wanders inside its new fence');
  const back = deserialize(JSON.parse(JSON.stringify(serialize(s))));
  assertEqual(back.sanctuary.residents.find((r) => r.id === a.id).pen, small.id, 'and a save remembers where');
});

// --- report -------------------------------------------------------------

await runAll();

for (const { name, err } of failures) {
  console.error(`FAIL  ${name}\n      ${err.message.replace(/\n/g, '\n      ')}`);
}
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
