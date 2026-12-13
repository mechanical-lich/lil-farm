// December's decorations and snowflakes: what there is of each.
//
// Pure data, deliberately, like sim/wildkinds.js. sim/inventory.js reads the
// decorations to make each one an item in the bag, and sim/christmas.js reads
// both to decide what turns up; keeping the tables in a file that imports
// nothing is what lets the bag depend on them without depending on the event.

/**
 * What comes out of a present, in the column order of
 * assets/flora/holidaydecor.png. Each is an item in the bag (see
 * sim/inventory.js), a thing set out on the farm (sim/holidaydecor.js) and a
 * line in the journal, all saved by `id`, so: rename one freely, never change
 * an id, and add new ones at the end. tools/make-christmas.mjs draws them, and
 * a test holds its list to this.
 */
export const HOLIDAY_DECOR = {
  xmas_tree: { name: 'Christmas tree' },
  xmas_snowman: { name: 'Snowman' },
  xmas_wreath: { name: 'Wreath' },
  xmas_candycane: { name: 'Candy cane' },
  xmas_stocking: { name: 'Stocking' },
  xmas_gingerbread: { name: 'Gingerbread man' },
  xmas_nutcracker: { name: 'Nutcracker' },
  xmas_poinsettia: { name: 'Poinsettia' },
  xmas_snowglobe: { name: 'Snow globe' },
  xmas_bells: { name: 'Sleigh bells' },
  xmas_candle: { name: 'Candle' },
  xmas_holly: { name: 'Holly' },
  // The two big ones. Everything above is one tile; these are not. `w` is how
  // many tiles wide it stands (one unless said), and `rise` is how many rows
  // of art stand above the tile it is on, the way a tree's canopy does — so
  // the tall tree stands on one tile and is two high, and the grand one
  // stands on two side by side and is two high. Neither is on the row sheet:
  // they have assets/flora/holidaytrees.png to themselves.
  xmas_talltree: { name: 'Tall Christmas tree', rise: 1 },
  xmas_grandtree: { name: 'Grand Christmas tree', w: 2, rise: 1 },
};

export const HOLIDAY_DECOR_IDS = Object.keys(HOLIDAY_DECOR);

/** The one-tile ones, in the column order of assets/flora/holidaydecor.png. */
export const HOLIDAY_DECOR_SMALL_IDS = HOLIDAY_DECOR_IDS.filter((id) => !HOLIDAY_DECOR[id].rise);

/** The big ones, in the order they stand on assets/flora/holidaytrees.png. */
export const HOLIDAY_DECOR_BIG_IDS = HOLIDAY_DECOR_IDS.filter((id) => HOLIDAY_DECOR[id].rise);

/**
 * What to call one in the middle of a sentence: "the snowman", "the grand
 * Christmas tree". Lower case, except that Christmas keeps its capital.
 */
export function holidayDecorNoun(id) {
  return (HOLIDAY_DECOR[id]?.name || '').toLowerCase().replace('christmas', 'Christmas');
}

/** How many tiles wide one stands. */
export function holidayDecorWidth(id) { return HOLIDAY_DECOR[id]?.w || 1; }

/**
 * The snowflakes, in the column order of assets/flora/snowflakes.png: real
 * crystal forms, the way the leaves are real trees. The same rule as above —
 * `id` is permanent, `name` is not, new ones go at the end.
 */
export const SNOWFLAKE_KINDS = {
  stellardendrite: { name: 'Stellar dendrite' },
  ferndendrite: { name: 'Fernlike dendrite' },
  sectoredplate: { name: 'Sectored plate' },
  hexplate: { name: 'Hexagonal plate' },
  stellarplate: { name: 'Stellar plate' },
  simplestar: { name: 'Simple star' },
  radiatingdendrite: { name: 'Radiating dendrite' },
  twelvebranch: { name: 'Twelve-branched star' },
  splitstar: { name: 'Split star' },
  triangular: { name: 'Triangular crystal' },
  needles: { name: 'Needle cluster' },
  rimed: { name: 'Rimed crystal' },
};

export const SNOWFLAKE_IDS = Object.keys(SNOWFLAKE_KINDS);
