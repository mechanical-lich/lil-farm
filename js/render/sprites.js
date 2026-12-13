// Tilesheet atlas. Three Kenney sheets (CC0), all 16px tiles:
//
//   'farm'   — assets/tilemap_packed.png       crops, soil beds, animals, barn
//   'town'   — assets/town_tilemap_packed.png  grass, dirt, paving, fences, trees
//   'emotes' — assets/emotes.png               speech bubbles over the animals
//   'shrooms' — assets/flora/mushrooms.png           one row of foraged mushrooms, every kind in every colour
//   'animals' — assets/animals/farm.png              a row per animal, a column per colour
//   'battle'  — assets/battle_tilemap_packed.png  water: ponds and rivers
//   'barn'    — assets/barn.png                  the barn, gathered and extended
//   'flowers' — assets/flora/flowers.png               eight flowers in three greys
//   'gourds'  — assets/flora/gourds.png                a row per gourd: growth stages, withered, set out
//   'lanterns' — assets/flora/jackolanterns.png        one row of jack-o'-lantern faces
//   'leaves'  — assets/flora/leaves.png                one row of November's fallen leaves
//   'turkeys' — assets/animals/turkeys.png             one column of turkeys, a breed per row
//   'presents' — assets/flora/presents.png             one row of December's presents, a wrapping paper each
//   'snowflakes' — assets/flora/snowflakes.png         one row of snowflakes
//   'holidaydecor' — assets/flora/holidaydecor.png     one row of holiday decorations
//   'holiday' — assets/animals/holiday.png             one column of winter visitors, an animal per row
//   'festive' — assets/animals/festive.png             the farmhand as an elf, the farmer as Santa
//   'city'    — assets/city_tilemap_packed.png   the city: walls, roofs, road, street furniture
//   'cityroad' — built at load from 'city'        the road's thirteen autotile pieces
//   'factory' — assets/factory_tilemap_packed.png  the factory district: floor, belts, machines
//
// Both share the same palette (#84c669 grass, #eaa56c dirt), so tiles from the
// two sheets sit next to each other seamlessly.
//
// A sprite is [col, row] for the farm sheet, or [col, row, 'town'] / [col, row,
// 'emotes'] for the others. Keeping the farm form unsuffixed means the sheet
// only has to be named where it isn't the original one.
//
// Coordinates were catalogued from tools/atlas-viewer.html (append ?sheet=town
// for the second sheet). If a sprite looks wrong in game, open that page — it
// draws the sheet magnified with col/row labels.

import { TILE } from '../config.js';
import { setAnimalVariants } from '../sim/animals.js';
import { GOURDS } from '../sim/crops.js';
import { HOLIDAY_DECOR_SMALL_IDS } from '../sim/holidaykinds.js';
import { useFlowerSheet } from './flowerart.js';
import { useAquaticSheet } from './fishart.js';
import { buildRoadStrip, ROAD_PIECES } from './cityart.js';
import { winterise, WINTER_PLAN } from './winterart.js';

/**
 * The soil capsule set — the art tilling is actually drawn with.
 *
 * Tilled ground is laid out in *rows*, not as a blob, and each row is drawn as a
 * capsule: a rounded cap at each end with straight middles between. Verified
 * tile-by-tile against the sheet (see tools/atlas-viewer.html):
 *
 *   vertical   moisture varies by COLUMN — col 0 dry, col 1 wet
 *              r0 single · r1 top cap · r2 middle · r3 bottom cap
 *   horizontal moisture varies by ROW — row 4 wet, row 5 dry
 *              c0 left cap · c1 middle · c2 right cap · c3 single
 *
 * Note the two orientations have their own "single" sprite (a tall oval vs a
 * wide one), so a one-tile bed still reads as belonging to its row's axis.
 */
export const SOIL = {
  dry: {
    vSingle: [0, 0], vTop: [0, 1], vMid: [0, 2], vBottom: [0, 3],
    hLeft: [0, 5], hMid: [1, 5], hRight: [2, 5], hSingle: [3, 5],
  },
  wet: {
    vSingle: [1, 0], vTop: [1, 1], vMid: [1, 2], vBottom: [1, 3],
    hLeft: [0, 4], hMid: [1, 4], hRight: [2, 4], hSingle: [3, 4],
  },
};

/**
 * Town-sheet ground and fence sets, verified pixel by pixel.
 *
 * GRASS: (0,0) is 100% grass with no decoration — the plain fill. (1,0) and
 * (2,0) are the same grass with clumps and flowers.
 *
 * DIRT: a true 3x3 nine-slice — (1,2) is 100% dirt with no edges (the
 * interior) and the ring around it carries the grass boundary — plus four
 * *inner* corners at (3,3)-(6,3) for concave joins. With those, a path that
 * turns a corner gets a proper rounded edge instead of a notch of grass left
 * sitting in the bend.
 *
 * FENCE: a full set — a nine-slice for enclosures, plus standalone horizontal
 * and vertical runs with proper end posts.
 */
/**
 * Water, from the battle sheet. Catalogued by sampling the PNG rather than by
 * eye — for each tile, which of its four edges are blue and which are green.
 *
 * WATER is a full autotile set for a pond: the 3x3 nine-slice at (0,1)-(2,3),
 * whose north shore is sand and south shore grass, plus four concave corners
 * at (0,5)-(3,5) for the insides of bends. Same shape as the dirt set, so it
 * goes through the same drawing code.
 *
 * RIVER is a one-tile-wide channel: a straight run and the four bends. The
 * sheet has no east-west straight, so the north-south one is turned a quarter
 * turn — the water texture has no grain, so it reads the same either way.
 * Junctions and lone tiles fall back to open water, which looks like a pool
 * where the channels meet.
 */
export const WATER = {
  TL: [0, 1, 'battle'], T: [1, 1, 'battle'], TR: [2, 1, 'battle'],
  L: [0, 2, 'battle'], C: [1, 2, 'battle'], R: [2, 2, 'battle'],
  BL: [0, 3, 'battle'], B: [1, 3, 'battle'], BR: [2, 3, 'battle'],
  innerTL: [0, 5, 'battle'], innerTR: [1, 5, 'battle'],
  innerBR: [2, 5, 'battle'], innerBL: [3, 5, 'battle'],
};

export const RIVER = {
  straight: [3, 3, 'battle'],      // runs north-south; turned for east-west
  NE: [3, 1, 'battle'], NW: [4, 1, 'battle'],
  SE: [3, 0, 'battle'], SW: [4, 0, 'battle'],
  pool: [1, 2, 'battle'],          // junctions, and a river of one tile
};

/**
 * Houses, from the town sheet — a proper tileset rather than one fixed picture,
 * which is what makes a house sizable the way a barn is.
 *
 * Two colourways sit side by side, the second exactly four columns right of the
 * first, so one function describes both: blue roof over tan brick, and red roof
 * over grey stone.
 *
 * Each has a two-row roof (a ridge row and an eave row, in left/middle/right
 * pieces), a wall row in the same three pieces, and a stone footing row. The
 * loose fittings — a doorway, a hung door, a window, a dormer and a gable peak
 * — are separate tiles meant to be dropped onto a wall, which is what the
 * overlay layer in sim/tools.js already does for hung tools.
 */
const houseSet = (dx) => ({
  roofTopL: [dx + 0, 4, 'town'], roofTopM: [dx + 1, 4, 'town'], roofTopR: [dx + 2, 4, 'town'],
  eaveL: [dx + 0, 5, 'town'], eaveM: [dx + 1, 5, 'town'], eaveR: [dx + 2, 5, 'town'],
  dormer: [dx + 3, 4, 'town'],
  gable: [dx + 3, 5, 'town'],
  wallL: [dx + 0, 6, 'town'], wallM: [dx + 1, 6, 'town'], wallR: [dx + 3, 6, 'town'],
  doorway: [dx + 2, 6, 'town'],
  window: [dx + 0, 7, 'town'],
  door: [dx + 2, 7, 'town'],
  footingL: [dx + 0, 8, 'town'], footingM: [dx + 1, 8, 'town'], footingR: [dx + 2, 8, 'town'],
});

export const HOUSE = { tan: houseSet(0), grey: houseSet(4) };

export const TOWN = {
  grass: [0, 0, 'town'],
  grassClump: [1, 0, 'town'],
  grassFlower: [2, 0, 'town'],

  dirtTL: [0, 1, 'town'], dirtT: [1, 1, 'town'], dirtTR: [2, 1, 'town'],
  dirtL: [0, 2, 'town'], dirtC: [1, 2, 'town'], dirtR: [2, 2, 'town'],
  dirtBL: [0, 3, 'town'], dirtB: [1, 3, 'town'], dirtBR: [2, 3, 'town'],
  // Inner (concave) corners: flat on all four sides with a grass wedge in one
  // corner, for where two arms of a path meet round an outside bend. Verified
  // by sampling the sheet's pixels rather than by eye — each of these has grass
  // in exactly one corner and none along any edge.
  dirtInnerTL: [3, 3, 'town'], dirtInnerTR: [4, 3, 'town'],
  dirtInnerBR: [5, 3, 'town'], dirtInnerBL: [6, 3, 'town'],

  paved: [7, 3, 'town'],

  // Straight runs, with end posts.
  fenceHLeft: [8, 6, 'town'], fenceHMid: [9, 6, 'town'], fenceHRight: [10, 6, 'town'],
  fenceVTop: [11, 3, 'town'], fenceVMid: [11, 4, 'town'], fenceVBottom: [11, 5, 'town'],
  // Corners, from the enclosure block.
  fenceCornerTL: [8, 3, 'town'], fenceCornerTR: [10, 3, 'town'],
  fenceCornerBL: [8, 5, 'town'], fenceCornerBR: [10, 5, 'town'],
  fenceEdgeT: [9, 3, 'town'], fenceEdgeB: [9, 5, 'town'],
  fenceEdgeL: [8, 4, 'town'], fenceEdgeR: [10, 4, 'town'],

  pineTop: [4, 0, 'town'], pineBottom: [4, 1, 'town'], pineSmall: [4, 2, 'town'],
  autumnTop: [3, 0, 'town'], autumnBottom: [3, 1, 'town'], autumnSmall: [3, 2, 'town'],
  bushRound: [5, 0, 'town'],
  mushrooms: [5, 2, 'town'],
  signPost: [11, 6, 'town'],

  // A well, drawn like a tree: the roof lives in the row above the tile it
  // stands on. Its stone rim and the water in it are the bottom half.
  wellTop: [8, 7, 'town'],
  wellBottom: [8, 8, 'town'],
  // A barrow parked in the yard. One tile, no overhang.
  wheelbarrow: [9, 4, 'town'],
};

export const SPRITES = {
  // Nature
  deadTreeTop: [2, 0],
  deadTreeBottom: [2, 1],
  deadBranch: [2, 2],
  treeTop: [3, 0],
  treeMid: [3, 1],
  treeSmall: [3, 2],
  bush: [3, 3],
  grassTuft: [8, 6],
  leafyBush: [6, 6],
  stump: [7, 6],
  seedling: [9, 6],
  sunflower: [11, 6],
  rockSmall: [5, 6],
  rockPile: [5, 7],

  // Crops: one crop per row (rows 0-5).
  //   col 4 = seedling, col 5 = young, col 6 = ripe and harvestable
  //   col 7 = the SAME plant withered brown — a dead crop, not a growth stage
  //   col 8 = harvested item icon, col 9/10 = seed packets, col 11 = crate
  cropStages: {
    carrot:   [[4, 0], [5, 0], [6, 0]],
    eggplant: [[4, 1], [5, 1], [6, 1]],
    corn:     [[4, 2], [5, 2], [6, 2]],
    tomato:   [[4, 3], [5, 3], [6, 3]],
    cabbage:  [[4, 4], [5, 4], [6, 4]],
    wheat:    [[4, 5], [5, 5], [6, 5]],
  },
  cropDead: {
    carrot: [7, 0], eggplant: [7, 1], corn: [7, 2],
    tomato: [7, 3], cabbage: [7, 4], wheat: [7, 5],
  },
  // The gourds have their own sheet, a row each in GOURDS order: seedling,
  // young, ripe, withered. Filled in below from GOURDS rather than typed out.
  itemIcons: {
    carrot: [8, 0], eggplant: [8, 1], corn: [8, 2],
    tomato: [8, 3], cabbage: [8, 4], wheat: [8, 5],
  },
  seedPackets: {
    carrot: [9, 0], eggplant: [9, 1], corn: [9, 2],
    tomato: [9, 3], cabbage: [9, 4], wheat: [9, 5],
  },
  crates: {
    carrot: [11, 0], eggplant: [11, 1], corn: [11, 2],
    tomato: [11, 3], cabbage: [11, 4], wheat: [11, 5],
  },

  // Props / containers
  // Buckets, not barrels: both have a handle arcing over an open top, and the
  // same art appears on the town sheet at [10,10]/[11,10]. They were called
  // `barrel`/`barrelWater` from the first commit and never drawn, so nothing
  // ever put the name next to the picture.
  bucket: [0, 6],
  bucketWater: [1, 6],
  sack: [2, 6],
  chair: [3, 6],
  crateEmpty: [4, 6],
  // The actual barrel: hooped staves, no handle. Called `hayBale` from the
  // first commit and never drawn, so the name went unchallenged until a horse
  // needed feeding and it turned out to be cooperage.
  barrel: [1, 7],
  // The hay. `hayBale` is the bound one, which is what a bale reads as at this
  // size; `hayBlock` is the plain stack beside it.
  hayBale: [1, 8],
  hayBlock: [0, 8],
  // The tool rack. `toolA`/`toolB`/`mystery` were placeholders for these —
  // another three names from the first commit that nothing ever drew.
  wateringCan: [0, 7],
  shovel: [2, 7],
  axe: [3, 7],
  scythe: [4, 7],

  // Troughs are two tiles wide (left half, right half).
  troughWoodEmptyL: [2, 8], troughWoodEmptyR: [3, 8],
  troughMetalEmptyL: [4, 8], troughMetalEmptyR: [5, 8],
  troughWaterL: [2, 9], troughWaterR: [3, 9],
  troughFoodL: [4, 9], troughFoodR: [5, 9],

  // Fences: an X-braced rail set that tiles seamlessly left-to-right.
  //   c6 = left end post, c7 = repeating middle, c8 = right end post
  fenceLeft: [6, 7],
  fenceMid: [7, 7],
  fenceRight: [8, 7],
  // Gates are the hinged panels on row 10 (note the blue hinge pixels).
  gateClosed: [6, 10],
  gateClosedAlt: [7, 10],

  // Eggs a hen has dropped, waiting to be picked up.
  egg: [5, 10],

  // What a crate is holding, drawn small on top of the box so you can read a
  // row of them from across the farm without tapping any of them. Keyed by the
  // item ids in sim/inventory.js, so a crate of anything without a picture here
  // just shows a full-looking box.
  goods: {
    egg: [5, 10],
    milk: [4, 10],
    goat_milk: [4, 10],   // the same pail; the crate says whose milk it is
    wool: [3, 10],
  },

  // Characters. The livestock that used to live here has moved to its own
  // sheet, assets/animals/farm.png, which carries a colour variation per column.
  farmer: [0, 9],
  farmerHat: [1, 9],
};

// The gourds, from their own sheet. See tools/make-gourds.mjs.
GOURDS.forEach((type, row) => {
  SPRITES.cropStages[type] = [[0, row, 'gourds'], [1, row, 'gourds'], [2, row, 'gourds']];
  SPRITES.cropDead[type] = [3, row, 'gourds'];
});

/** A gourd set out as a decoration: picked, so no leaves. See sim/gourddecor.js. */
export const GOURD_DECOR = Object.fromEntries(GOURDS.map((type, row) => [type, [4, row, 'gourds']]));

/**
 * What the farmhands and the farmer wear through December: the farm sheet's
 * own two characters, redrawn as an elf and as Santa by
 * tools/make-christmas.mjs. See whoToDraw in render/entityrender.js.
 */
export const FESTIVE = { farmer: [0, 0, 'festive'], farmerHat: [1, 0, 'festive'] };

/** A holiday decoration set out on the farm, or about to be. See sim/holidaydecor.js. */
export const HOLIDAY_DECOR_SPRITES = Object.fromEntries(
  HOLIDAY_DECOR_SMALL_IDS.map((id, col) => [id, [col, 0, 'holidaydecor']]),
);

/**
 * The two big Christmas trees, which are more than a tile and so are not
 * sprites in the [col, row] sense: each is a rectangle of the 'holidaytrees'
 * sheet, `sx` across and `w` by `h` in pixels. On the sheet each has a
 * 32-pixel cell with the tree centred in it, which is what lets the journal
 * show one in a square slot — so the tall one starts 8 in.
 * tools/make-christmas.mjs draws them; tilerender's drawHolidayDecor puts
 * them on screen, standing on their bottom row.
 */
export const HOLIDAY_DECOR_BIG = {
  xmas_talltree: { sx: 8, w: TILE, h: 2 * TILE },
  xmas_grandtree: { sx: 32, w: 2 * TILE, h: 2 * TILE },
};

/**
 * The barn, on its own sheet — see tools/make-barn-sheet.mjs, which builds it.
 *
 * It outgrew the shared sheet twice over: the pieces sat in two separate
 * corners of it, and a barn the player sizes needs edges Kenney never drew,
 * with nowhere left to put them (that sheet is 12x11 with no blank cell).
 *
 * The roof is a flat top with its corners cut away at 45 degrees. The slopes
 * step exactly one tile across per tile up, so a corner of any depth is the
 * same tile placed again a row lower — which is what lets the roof stay two
 * rows tall however wide the barn gets. A gable would climb a row per tile of
 * width and bury the farm behind it.
 */
export const BARN = {
  slopeL: [0, 1, 'barn'], slopeR: [2, 1, 'barn'],
  topD: [10, 0, 'barn'], topL: [11, 0, 'barn'], topRidge: [10, 1, 'barn'],
  fillD: [8, 0, 'barn'], fillL: [9, 0, 'barn'], ridge: [1, 2, 'barn'],
  planeL: [0, 2, 'barn'], planeR: [2, 2, 'barn'],
  botD: [8, 1, 'barn'], botL: [9, 1, 'barn'], botRidge: [11, 1, 'barn'],
  edgeL: [0, 3, 'barn'], edgeR: [2, 3, 'barn'],
  eaveL: [0, 4, 'barn'], eaveR: [2, 4, 'barn'],

  braceL: [4, 1, 'barn'], braceM: [5, 1, 'barn'], braceR: [6, 1, 'barn'],
  plankL: [4, 2, 'barn'], plankM: [5, 2, 'barn'], plankR: [6, 2, 'barn'],
  wallL: [4, 3, 'barn'], wallM: [5, 3, 'barn'], wallR: [6, 3, 'barn'],
  door: [5, 4, 'barn'],
};

/**
 * Kenney's emote pack (CC0), a 5x6 grid of 16px speech bubbles in
 * assets/emotes.png. Catalogued by eye from the sheet itself — only the ones
 * the game actually uses are named; the rest are left for later.
 *
 *   row 0  swirl · music · sad face · sweat drop · ring
 *   row 1  sparkles · HAHA · smiley · ellipsis · dollar
 *   row 2  star · lightbulb · blank · two dots · scribble
 *   row 3  ZZ · small hearts · !! · dot · impact
 *   row 4  Z · broken heart · ! · cross · cheer
 *   row 5  ? · heart · droplets · gloom cloud · angry face
 */
export const EMOTES = {
  music: [1, 0, 'emotes'],
  sad: [2, 0, 'emotes'],
  smile: [2, 1, 'emotes'],
  dots: [3, 1, 'emotes'],
  star: [0, 2, 'emotes'],
  sleep: [0, 3, 'emotes'],
  hearts: [1, 3, 'emotes'],
  heart: [1, 5, 'emotes'],
  droplets: [2, 5, 'emotes'],
  angry: [4, 5, 'emotes'],
  // The red anger mark. A wild animal that's been fussed over and didn't care
  // for it — see befriend in sim/wildlife.js.
  annoyed: [4, 3, 'emotes'],
  // The blue droplet: a wild animal catching its breath at the end of a run.
  sweat: [3, 0, 'emotes'],
  // The red exclamation mark: one of yours, frightened by something wild.
  alarm: [2, 4, 'emotes'],
};

/**
 * The city sheet (assets/city_tilemap_packed.png), catalogued from it drawn
 * eight times over with a grid. Same 16px tiles and the same dark outline as
 * the rest of the art.
 *
 * Two building sets sit side by side, the second exactly six columns right of
 * the first, so one function describes each part of both:
 *
 *   rows 0-2   a flat roof: a 3x3 nine-slice, a one-wide strip down (col 3), a
 *              one-tall strip across (cols 4-5 and the band at col 4 row 1), a
 *              single (col 5 row 1) and two plain fills with a vent and specks
 *   rows 3-4   a wall: the upper row with a window, the lower row standing on
 *              its footing with a single door and a wide double one — glass
 *              double doors on the red brick, a garage door on the brown
 *
 * Tan roof over red brick on the left, slate roof over brown brick on the right.
 */
const roofSet = (dx) => ({
  TL: [dx + 0, 0, 'city'], T: [dx + 1, 0, 'city'], TR: [dx + 2, 0, 'city'],
  L: [dx + 0, 1, 'city'], C: [dx + 1, 1, 'city'], R: [dx + 2, 1, 'city'],
  BL: [dx + 0, 2, 'city'], B: [dx + 1, 2, 'city'], BR: [dx + 2, 2, 'city'],
  // One row deep: left cap, the band, right cap.
  stripL: [dx + 4, 0, 'city'], stripM: [dx + 4, 1, 'city'], stripR: [dx + 5, 0, 'city'],
  // The middle of a big roof, with something on it now and then.
  vent: [dx + 4, 2, 'city'], specks: [dx + 5, 2, 'city'],
});

const wallSet = (dx) => ({
  upperL: [dx + 0, 3, 'city'], upperM: [dx + 1, 3, 'city'], upperM2: [dx + 2, 3, 'city'],
  upperM3: [dx + 3, 3, 'city'], window: [dx + 4, 3, 'city'], upperR: [dx + 5, 3, 'city'],
  lowerL: [dx + 0, 4, 'city'], lowerM: [dx + 1, 4, 'city'],
  wideL: [dx + 2, 4, 'city'], wideR: [dx + 3, 4, 'city'],
  door: [dx + 4, 4, 'city'], lowerR: [dx + 5, 4, 'city'],
});

export const CITY_ROOF = { tan: roofSet(0), slate: roofSet(6) };
export const CITY_WALL = { red: wallSet(0), brown: wallSet(6) };

/**
 * Everything else on the city sheet that the game draws. `top` is the row of
 * art above a tall piece's own tile, drawn over the row behind it the way a
 * tree's canopy is.
 *
 * The road is not here: it is assembled into its own strip at load, from four
 * quarters of the road on this sheet. See render/cityart.js.
 */
export const CITY = {
  pavement: [4, 7, 'city'],
  pavementCracked: [4, 8, 'city'],

  lampTop: [2, 7, 'city'], lamp: [2, 8, 'city'],
  streetLightTop: [1, 7, 'city'], streetLight: [1, 8, 'city'],
  powerPoleTop: [3, 7, 'city'], powerPole: [3, 8, 'city'],
  stopSign: [0, 7, 'city'],
  busSign: [0, 8, 'city'],
  hydrant: [6, 8, 'city'],
  bin: [1, 9, 'city'],
  // A three-tile bench; the two ends meet cleanly, so a bench is two tiles.
  benchL: [9, 7, 'city'], benchR: [11, 7, 'city'],
  shelterTopL: [7, 7, 'city'], shelterTopR: [8, 7, 'city'],
  shelterL: [7, 8, 'city'], shelterR: [8, 8, 'city'],

  topiaryOrangeTop: [7, 5, 'city'], topiaryOrange: [7, 6, 'city'],
  topiaryGreenTop: [8, 5, 'city'], topiaryGreen: [8, 6, 'city'],
  planterBox: [9, 5, 'city'],
  pottedOrange: [10, 5, 'city'], pottedGreen: [11, 5, 'city'],
  planterL: [9, 6, 'city'], planterM: [10, 6, 'city'], planterR: [11, 6, 'city'],

  // Picket fence: a run across, posts down the side, and the four corners of
  // an enclosure (the top edge has corners but no middle of its own).
  picketL: [9, 10, 'city'], picketM: [10, 10, 'city'], picketR: [11, 10, 'city'],
  // A post line has two pieces, its post at the left edge of the tile or the
  // right, so the side walls of an enclosure meet the corners above and below
  // them: the right wall's posts stand where the right-hand corners' do.
  picketV: [9, 9, 'city'], picketVR: [11, 9, 'city'],
  picketTL: [9, 8, 'city'], picketTR: [11, 8, 'city'],
  // Wire fence: a run across with its end posts, and a post line down.
  chainL: [6, 10, 'city'], chainM: [7, 10, 'city'], chainR: [8, 10, 'city'],
  chainV: [6, 9, 'city'], chainVR: [8, 9, 'city'],

  // The townsfolk, and two vehicles drawn 2x2 with their wheels in the bottom row.
  folk: [[0, 9, 'city'], [0, 10, 'city'], [1, 10, 'city']],
  vehicles: [
    [[2, 9, 'city'], [3, 9, 'city'], [2, 10, 'city'], [3, 10, 'city']],
    [[4, 9, 'city'], [5, 9, 'city'], [4, 10, 'city'], [5, 10, 'city']],
  ],
};

/**
 * The factory sheet (assets/factory_tilemap_packed.png), catalogued the same
 * way. What the game draws from it:
 *
 *   row 0      floor: plain orange concrete and two marked variants
 *   rows 1-5   conveyors: across in rows 2-3 (plain) and 4-5 (yellow-trimmed),
 *              each a single plus left, middle and right; down in column 4,
 *              plain in rows 0-2 and trimmed in rows 3-5, each top, middle and
 *              bottom; and a one-tile belt pointing up in row 1
 *   rows 6-9   machines, a row per colour — red, yellow, green, blue — and
 *              three looks of each in columns 3-5
 *   cols 6-11  pipes across and down, the hazard strip, boxes, a crate and a
 *              forklift
 */
export const FACTORY = {
  floor: [0, 0, 'factory'], floorChecked: [1, 0, 'factory'], floorHatched: [2, 0, 'factory'],

  belt: {
    single: [0, 2, 'factory'], left: [1, 2, 'factory'], mid: [2, 2, 'factory'], right: [3, 2, 'factory'],
    top: [4, 0, 'factory'], midV: [4, 1, 'factory'], bottom: [4, 2, 'factory'],
  },
  beltTrim: {
    single: [0, 4, 'factory'], left: [1, 4, 'factory'], mid: [2, 4, 'factory'], right: [3, 4, 'factory'],
    top: [4, 3, 'factory'], midV: [4, 4, 'factory'], bottom: [4, 5, 'factory'],
  },
  pipe: {
    single: [11, 8, 'factory'], left: [6, 6, 'factory'], mid: [10, 6, 'factory'], right: [11, 6, 'factory'],
    top: [9, 7, 'factory'], midV: [9, 7, 'factory'], bottom: [9, 7, 'factory'],
  },
  hazard: {
    single: [11, 10, 'factory'], left: [9, 9, 'factory'], mid: [10, 9, 'factory'], right: [11, 9, 'factory'],
    top: [11, 10, 'factory'], midV: [11, 10, 'factory'], bottom: [11, 10, 'factory'],
  },

  // A row of three looks per colour.
  machines: {
    red: [[3, 6, 'factory'], [4, 6, 'factory'], [5, 6, 'factory']],
    yellow: [[3, 7, 'factory'], [4, 7, 'factory'], [5, 7, 'factory']],
    green: [[3, 8, 'factory'], [4, 8, 'factory'], [5, 8, 'factory']],
    blue: [[3, 9, 'factory'], [4, 9, 'factory'], [5, 9, 'factory']],
  },

  crate: [4, 10, 'factory'],
  boxesTop: [1, 6, 'factory'], boxes: [1, 7, 'factory'],
  forklift: [2, 8, 'factory'],
};

/** The road's thirteen pieces, on the strip built at load. */
export const CITY_ROAD = Object.fromEntries(ROAD_PIECES.map((key, i) => [key, [i, 0, 'cityroad']]));

/** Source rect in the sheet for a [col,row] pair. */
export function srcRect([col, row]) {
  return { sx: col * TILE, sy: row * TILE, sw: TILE, sh: TILE };
}

// --- Derived tiles ------------------------------------------------------

/**
 * The soil capsules with their baked-in grass background knocked out to
 * transparency, so a bed can sit on any ground (grass, or the bare earth left
 * behind by a felled tree) and still look right. The art uses flat colour with
 * no anti-aliasing between grass and dirt, so a simple colour key is exact.
 *
 * Shape: CAPSULES[moisture][piece] -> canvas
 */
export const CAPSULES = { dry: {}, wet: {} };

const GRASS_KEY = [0x84, 0xc6, 0x69];

function cutOutGrass(sheet, [col, row]) {
  const c = document.createElement('canvas');
  c.width = TILE;
  c.height = TILE;
  // willReadFrequently: this canvas exists purely to be read back once.
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet, col * TILE, row * TILE, TILE, TILE, 0, 0, TILE, TILE);

  const img = ctx.getImageData(0, 0, TILE, TILE);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] === GRASS_KEY[0] && d[i + 1] === GRASS_KEY[1] && d[i + 2] === GRASS_KEY[2]) {
      d[i + 3] = 0;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildCapsules(sheet) {
  for (const moisture of ['dry', 'wet']) {
    for (const [piece, coords] of Object.entries(SOIL[moisture])) {
      CAPSULES[moisture][piece] = cutOutGrass(sheet, coords);
    }
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load tilesheet: ${src}`));
    img.src = src;
  });
}

/**
 * Loads both tilesheets and prepares derived tiles.
 * @returns {Promise<{farm: HTMLImageElement, town: HTMLImageElement,
 *   emotes: HTMLImageElement, shrooms: HTMLImageElement,
 *   animals: HTMLImageElement, battle: HTMLImageElement, barn: HTMLImageElement,
 *   flowers: HTMLImageElement}>}
 */
export async function loadSheets() {
  const [farm, town, emotes, shrooms, animals, battle, barn, flowers, decor, aquatic,
    mythical, balloons, wildlife, exotic, gourds, lanterns, leaves, turkeys, city, factory,
    presents, snowflakes, holidaydecor, holiday, festive, holidaytrees] = await Promise.all([
    loadImage('assets/tilemap_packed.png'),
    loadImage('assets/town_tilemap_packed.png'),
    loadImage('assets/emotes.png'),
    loadImage('assets/flora/mushrooms.png'),
    loadImage('assets/animals/farm.png'),
    loadImage('assets/battle_tilemap_packed.png'),
    loadImage('assets/barn.png'),
    loadImage('assets/flora/flowers.png'),
    loadImage('assets/decorations.png'),
    loadImage('assets/animals/aquatic.png'),
    loadImage('assets/animals/mythical.png'),
    loadImage('assets/animals/balloons.png'),
    loadImage('assets/animals/wildlife.png'),
    loadImage('assets/animals/exotic.png'),
    loadImage('assets/flora/gourds.png'),
    loadImage('assets/flora/jackolanterns.png'),
    loadImage('assets/flora/leaves.png'),
    loadImage('assets/animals/turkeys.png'),
    loadImage('assets/city_tilemap_packed.png'),
    loadImage('assets/factory_tilemap_packed.png'),
    loadImage('assets/flora/presents.png'),
    loadImage('assets/flora/snowflakes.png'),
    loadImage('assets/flora/holidaydecor.png'),
    loadImage('assets/animals/holiday.png'),
    loadImage('assets/animals/festive.png'),
    loadImage('assets/flora/holidaytrees.png'),
  ]);
  buildCapsules(farm);

  // How many colours an animal comes in is however many columns the artist put
  // on the sheet. Reading it here means adding a column to the image is the
  // whole job — there's no constant to remember to bump.
  setAnimalVariants(Math.round(animals.width / TILE));

  // The flower sheet is drawn in greys and recoloured per genome, so it is
  // handed to the palette cache rather than blitted from directly.
  useFlowerSheet(flowers);

  // Fish are drawn twice over: as themselves when one is landed, and as a flat
  // silhouette while they are still under the water. The second is built once
  // from the first — see render/fishart.js.
  useAquaticSheet(aquatic);

  return {
    farm, town, emotes, shrooms, animals, battle, barn, flowers, decor, aquatic,
    // One row of four, and one row of twelve. Neither is a colour ramp, so
    // neither goes near setAnimalVariants above.
    mythical, balloons,
    // The wild animals: one column each, an animal per row. See sim/wildkinds.js.
    wildlife, exotic,
    // October: the gourds' growth stages, and the jack-o'-lanterns' faces.
    // Both drawn by tools/make-gourds.mjs.
    gourds, lanterns,
    // November: the fallen leaves and the turkeys, both drawn by
    // tools/make-thanksgiving.mjs. See sim/thanksgiving.js.
    leaves, turkeys,
    // December: the presents, the snowflakes, the decorations out of the
    // presents and the winter visitors, all drawn by tools/make-christmas.mjs.
    // See sim/christmas.js.
    presents, snowflakes, holidaydecor, holiday, festive, holidaytrees,
    // The city, and the road's autotile pieces assembled from it.
    city, cityroad: buildRoadCanvas(city), factory,
  };
}

/**
 * The same sheets with snow on them, for the winter look.
 *
 * Only the sheets the land is made of are copied and changed — see
 * render/winterart.js for what is done to each. Everything else is the very
 * same image, so the result can stand in for the ordinary set anywhere:
 * nothing that draws has to know which it was handed. The soil capsules and
 * the road strip are shared too; a bed has its grass knocked out already, and
 * the road is kept clear.
 *
 * Each copy is handed back as a decoded bitmap, not as the canvas it was made
 * on. That canvas has to be read back from to change its pixels, which keeps
 * it in ordinary memory, and drawing every ground tile of every frame out of
 * one of those is slower than drawing from an image — measured at about 70%
 * more per tile on a desktop, and reported as lag on a phone. A bitmap is the
 * same kind of thing the ordinary sheets are.
 */
export async function buildWinterSheets(sheets) {
  const winter = { ...sheets };
  for (const [name, plan] of Object.entries(WINTER_PLAN)) {
    const src = sheets[name];
    if (!src) continue;
    const canvas = document.createElement('canvas');
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    winterise(img.data, canvas.width, canvas.height, plan);
    ctx.putImageData(img, 0, 0);
    // Without createImageBitmap the canvas itself still works; it is only slower.
    winter[name] = typeof createImageBitmap === 'function' ? await createImageBitmap(canvas) : canvas;
  }
  return winter;
}

/** Runs render/cityart.js over the loaded sheet and hands back a canvas. */
function buildRoadCanvas(sheet) {
  const src = document.createElement('canvas');
  src.width = sheet.width;
  src.height = sheet.height;
  const sctx = src.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(sheet, 0, 0);
  const strip = buildRoadStrip(sctx.getImageData(0, 0, sheet.width, sheet.height).data, sheet.width);

  const out = document.createElement('canvas');
  out.width = strip.width;
  out.height = strip.height;
  out.getContext('2d').putImageData(new ImageData(strip.rgba, strip.width, strip.height), 0, 0);
  return out;
}

/** Resolves which sheet image a sprite reference belongs to. */
/**
 * Decorations that aren't on any of the packed sheets — their own small image,
 * one sprite per column, so adding to it is appending rather than finding a gap.
 */
export const DECORATIONS = {
  pot: [0, 0, 'decor'],
  // The same pot with damp soil in it. Two frames of art rather than a wash
  // drawn over one, which is both nicer and simpler — see drawPots.
  potWatered: [1, 0, 'decor'],
};

export function sheetFor(sheets, sprite) {
  return sheets[sprite[2] || 'farm'];
}
