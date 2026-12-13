// Draws December's presents, decorations, snowflakes and winter visitors.
//
//   node tools/make-christmas.mjs
//
// Writes four sheets, all from the text grids below — this file is their
// source, the same arrangement as tools/make-thanksgiving.mjs. Change a grid
// and rerun.
//
//   assets/flora/presents.png      one row of presents: one box, a wrapping
//                                  paper per column (PRESENT_WRAPS of them)
//   assets/flora/holidaydecor.png  one row of decorations, in HOLIDAY_DECOR_IDS
//                                  order (see js/sim/holidaykinds.js)
//   assets/flora/snowflakes.png    one row of snowflakes, in SNOWFLAKE_IDS order
//   assets/animals/holiday.png     one column of animals, on the row
//                                  js/sim/wildkinds.js says each lives on
//   assets/animals/festive.png     the farmhand as an elf and the farmer as
//                                  Santa, side by side — what the two of them
//                                  wear for the month
//
// Grids are the *inside* only; the outline is grown by the rule in
// tools/outline.mjs, and `build` is make-thanksgiving's own. An animal follows
// the animal sheets' convention: nothing is drawn below its lowest pixel, so
// it has no line under its feet. Everything else sits on the ground and is
// outlined all the way round.
//
// A snowflake is drawn as one corner and mirrored, which is what keeps six
// arms the same on a grid this small — see `flake`.
//
// Legend — everything but the snowflakes shares one palette, PALETTE below;
// each letter is a colour and `.` is nothing. The presents add four of their
// own per paper: P p (paper and its shade), R r (ribbon and its shade), and d
// (the pattern printed on the paper, which is the paper's own colour on a
// plain one).

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { encodePng } from './png.mjs';
import { build } from './make-thanksgiving.mjs';
import { isOutline } from './outline.mjs';
import { HOLIDAY_DECOR_SMALL_IDS, HOLIDAY_DECOR_BIG_IDS, SNOWFLAKE_IDS } from '../js/sim/holidaykinds.js';
import { PRESENT_WRAPS } from '../js/sim/christmas.js';
import { HOLIDAY_KINDS, HOLIDAY_IDS } from '../js/sim/wildkinds.js';

const T = 16;
const E = '................';

/** The colours the decorations and the animals are drawn in. */
export const PALETTE = {
  G: [62, 137, 72], g: [38, 92, 66], L: [99, 199, 77],        // greens
  R: [228, 59, 68], r: [162, 38, 51], P: [246, 117, 122],     // reds, and pink
  W: [255, 255, 255], w: [192, 203, 220], k: [139, 155, 180], // white, and its shades
  Y: [254, 231, 97], y: [254, 174, 52], O: [247, 118, 34],    // yellow, gold, orange
  B: [143, 86, 59], b: [102, 57, 49], T: [189, 108, 74],      // browns
  C: [225, 154, 101], F: [247, 194, 130],                     // tan, and skin
  K: [38, 43, 68], e: [38, 43, 68],                           // near-black, and an eye
  U: [0, 149, 233], u: [143, 211, 255],                       // blue, and glass
  A: [234, 212, 170],                                         // antler
};

// --- presents ------------------------------------------------------------

/** Every present is this box; the paper is the difference. */
export const PRESENT = [E, E,
  '................',
  '.....RR..RR.....',
  '....R.RRRR.R....',
  '.....RRRRRR.....',
  '...PdPPRRPPdP...',
  '...PPPPRRPPPP...',
  '...pppprrpppp...',
  '....PdPRRPPP....',
  '....PPPRRPdP....',
  '....dPPRRPPP....',
  '....PPPRRdPP....',
  '....ppprrppp....',
  E, E];

/**
 * The papers, one per column. There must be PRESENT_WRAPS of them — a present
 * saves its column, so: recolour freely, and add new ones at the end.
 */
export const WRAPS = [
  // red with gold ribbon
  { P: [228, 59, 68], p: [162, 38, 51], d: [228, 59, 68], R: [254, 231, 97], r: [254, 174, 52] },
  // green, spotted white, with red ribbon
  { P: [62, 137, 72], p: [38, 92, 66], d: [255, 255, 255], R: [228, 59, 68], r: [162, 38, 51] },
  // blue with silver ribbon
  { P: [0, 149, 233], p: [18, 78, 137], d: [0, 149, 233], R: [255, 255, 255], r: [192, 203, 220] },
  // white, spotted red, with red ribbon
  { P: [255, 255, 255], p: [192, 203, 220], d: [228, 59, 68], R: [228, 59, 68], r: [162, 38, 51] },
  // gold with green ribbon
  { P: [254, 231, 97], p: [254, 174, 52], d: [254, 231, 97], R: [62, 137, 72], r: [38, 92, 66] },
  // purple, spotted gold, with gold ribbon
  { P: [181, 80, 136], p: [104, 56, 108], d: [254, 231, 97], R: [254, 231, 97], r: [254, 174, 52] },
  // pink with white ribbon
  { P: [246, 117, 122], p: [194, 64, 96], d: [246, 117, 122], R: [255, 255, 255], r: [192, 203, 220] },
  // teal, spotted white, with gold ribbon
  { P: [38, 160, 150], p: [24, 104, 108], d: [255, 255, 255], R: [254, 231, 97], r: [254, 174, 52] },
];

// --- decorations ---------------------------------------------------------

/** Keyed by the ids in HOLIDAY_DECOR_IDS; the sheet's order is that list's. */
export const DECORATIONS = {
  xmas_tree: [E, E,
    '.......YY.......',
    '.......GG.......',
    '......GGLG......',
    '......GRGG......',
    '.....GGGGLG.....',
    '.....gGGYGg.....',
    '....GGLGGGGG....',
    '....gUGGGGRg....',
    '...GGGGLGGGGG...',
    '...gGYGGGUGGg...',
    '.......BB.......',
    '.......Bb.......',
    E, E],
  xmas_snowman: [E, E,
    '......KKKK......',
    '......RRRR......',
    '.....KKKKKK.....',
    '......WWWW......',
    '.....WKWWKW.....',
    '.....WWOOWw.....',
    '.....RRRRRR.....',
    '....WWWWWRWW....',
    '....WWKWWrWw....',
    '....WWWWWWWw....',
    '....WWKWWWww....',
    '.....wwwwww.....',
    E, E],
  xmas_wreath: [E, E,
    '.....GGGGGG.....',
    '....GLGGGRGG....',
    '...GGGGgGGGLG...',
    '...GRGg..gGGG...',
    '...GGG....GGG...',
    '...GLG....GRG...',
    '...GGGg..gGGG...',
    '...GGGGgGGGLG...',
    '....GRRRRRRG....',
    '.....RRrrRR.....',
    '.....RR..RR.....',
    '.....r....r.....',
    E, E],
  xmas_candycane: [E, E,
    '......WWRR......',
    '.....RWWRRW.....',
    '.....RR..WW.....',
    '.....WW..WR.....',
    '.....WR..RR.....',
    '.........RW.....',
    '.........WW.....',
    '.........WR.....',
    '.........RR.....',
    '.........RW.....',
    '.........WW.....',
    '.........WR.....',
    E, E],
  xmas_stocking: [E, E,
    '......WWWWWW....',
    '......WWWWWw....',
    '......wwwwww....',
    '......RRRRRR....',
    '......RRRRRr....',
    '......RRRRRr....',
    '.....RRRRRRr....',
    '....RRRRRRRr....',
    '...WRRRRRRRr....',
    '...WWRRRRRrW....',
    '...wWRRRRrWW....',
    '....wrrrrww.....',
    E, E],
  xmas_gingerbread: [E, E,
    '......TTTT......',
    '.....TTTTTT.....',
    '.....TKTTKT.....',
    '.....TTWWTT.....',
    '......TTTT......',
    '...TTTTRTTTTT...',
    '...WTTTTTTTTW...',
    '.....TTRTTT.....',
    '.....TTTTTT.....',
    '.....TTTTTT.....',
    '....TTT..TTT....',
    '....WTT..TTW....',
    E, E],
  xmas_nutcracker: [E, E,
    '.....KKKKKK.....',
    '.....KKYYKK.....',
    '.....KKKKKK.....',
    '.....FKFFKF.....',
    '.....FWWWWF.....',
    '....YRWWWWRY....',
    '....RRRYYRRR....',
    '....FRRYYRRF....',
    '......KKKK......',
    '......UUUU......',
    '......UUUU......',
    '.....KKKKKK.....',
    E, E],
  xmas_poinsettia: [E, E,
    '.......RR.......',
    '....RR.RR.RR....',
    '....RRRRRRRR....',
    '.....RRYYRR.....',
    '...RRRRYYRRRR...',
    '....rRRRRRRr....',
    '...GGrRRRRrGG...',
    '...GLG.rr.GLG...',
    '....GG....GG....',
    '.....TTTTTT.....',
    '.....TTTTTb.....',
    '......Tbbb......',
    E, E],
  xmas_snowglobe: [E, E,
    '......uuuu......',
    '....uuWuuuuu....',
    '...uuuuuGuWuu...',
    '...uWuuGGGuuu...',
    '...uuuuGGGuuu...',
    '...uuuGGGGGuW...',
    '...uuWuuBuuuu...',
    '....WWWWWWWW....',
    '....RRRRRRRR....',
    '...RRYYYYYYRR...',
    '...rrrrrrrrrr...',
    E,
    E, E],
  xmas_bells: [E, E,
    E,
    '.....RR..RR.....',
    '....RrRRRRrR....',
    '.....RRRRRR.....',
    '....YY.rr.YY....',
    '...YYYY..YYYY...',
    '...YWYY..YYWY...',
    '...YYYy..YYYy...',
    '..YYYYYyYYYYYy..',
    '..yyyyyyyyyyyy..',
    '....yy....yy....',
    E,
    E, E],
  xmas_candle: [E, E,
    '.......YY.......',
    '......YOOY......',
    '.......OO.......',
    '......RRRR......',
    '......RPRr......',
    '......RPRr......',
    '......RRRr......',
    '......RRRr......',
    '...GG.RRRr.GG...',
    '..GLGGRRRrGGLG..',
    '....yYYYYYYy....',
    '.....yyyyyy.....',
    E, E],
  xmas_holly: [E, E,
    E,
    '..G.G......G.G..',
    '..GGGG....GGGG..',
    '...GLGG..GGLG...',
    '..GGGLGGGGLGGG..',
    '...GGGLRRLGGG...',
    '..G.GGRWRRGG.G..',
    '.....RRRRRWR....',
    '....RWRRRRRR....',
    '....RRRrrRRr....',
    '.....rr..rr.....',
    E,
    E, E],
};

// --- the two big trees ---------------------------------------------------
//
// More than a tile each, so not on the row above: the tall one is one tile
// wide and two high, the grand one two by two. Drawn the same way — the inside
// only, the outline grown round it — on a sheet of their own.

const centred = (width) => (body) => {
  const pad = '.'.repeat((width - body.length) / 2);
  return `${pad}${body}${pad}`;
};
const t16 = centred(16);
const t32 = centred(32);

/** Keyed by the ids in HOLIDAY_DECOR_BIG_IDS. Every row is its full width. */
export const BIG_TREES = {
  // Three tiers, a star, and a red skirt round the foot.
  xmas_talltree: [E, E, E, E,
    t16('YY'),
    t16('YYYY'),
    t16('YY'),
    t16('GG'),
    t16('GGLG'),
    t16('GRGG'),
    t16('GGGGLG'),
    t16('GGGYGG'),
    t16('gGGGGGGg'),
    t16('GGLG'),
    t16('GGGGGG'),
    t16('GUGGLG'),
    t16('GGGGGRGG'),
    t16('GGLGGGGG'),
    t16('gGGGGYGGGg'),
    t16('GGGGLG'),
    t16('GGRGGGGG'),
    t16('GGGGGLGG'),
    t16('GGLGGUGGGG'),
    t16('GGGGGGGGYG'),
    t16('gGGYGGGRGGGg'),
    t16('ggGGGGGGGGgg'),
    t16('BB'),
    t16('Bb'),
    t16('RRRR'),
    t16('rRRr'),
    E, E],
  // The one for the middle of the yard: broad, with presents under it.
  xmas_grandtree: ['', '',
    'YY',
    'YYYY',
    'YYYYYY',
    'YYYY',
    'GG',
    'GGGG',
    'GGLGGG',
    'GGGGRGGG',
    'GGUGGGGLGG',
    'gGGGGYGGGGGg',
    'GGGLGG',
    'GGGGGGRG',
    'GLGGGYGGGG',
    'GGGGRGGGGLGG',
    'GGUGGGGGLGGGGG',
    'GGGGGLGGGGGRGGGG',
    'gGYGGGGGUGGGGGGGGg',
    'GGGGRGGGLG',
    'GGLGGGGGGGYG',
    'GGGGGUGGGLGGGG',
    'GRGGGGGYGGGGGGLG',
    'GGGGLGGGGGGRGGGGGG',
    'GGUGGGGGGLGGGGGGYGGG',
    'GGGGGGRGGGGGGGGLGGGGGG',
    'gGLGGGGGGGYGGGGUGGGGGGRg',
    'ggGGGGGGGGGGGGGGGGGGgg',
    'RRYRR.BBBB.UWUUU',
    'RRYRR.BBbb.UWUUU',
    '', ''].map(t32),
};

/** Any size of sprite, outline included: `build` without the 16x16. */
function buildSized(rows, colours) {
  const h = rows.length;
  const w = rows[0].length;
  if (rows.some((r) => r.length !== w)) throw new Error(`ragged design: ${rows.map((r) => r.length).join(',')}`);
  const inside = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== '.';
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = rows[y][x];
      let rgb;
      if (c === '.') {
        if (!isOutline(inside, x, y)) continue;
        rgb = [63, 38, 49];
      } else {
        rgb = colours[c];
      }
      if (!rgb) throw new Error(`no colour for "${c}"`);
      const i = (y * w + x) * 4;
      rgba[i] = rgb[0]; rgba[i + 1] = rgb[1]; rgba[i + 2] = rgb[2]; rgba[i + 3] = 255;
    }
  }
  return { width: w, height: h, rgba };
}

/**
 * Both trees on one sheet, each centred in a cell 32 pixels square — so the
 * tall one starts 8 in, and the journal can show either in a square slot.
 * render/sprites.js (HOLIDAY_DECOR_BIG) says where each is.
 */
export function drawTreeSheet() {
  const CELL = 32;
  const rgba = Buffer.alloc(HOLIDAY_DECOR_BIG_IDS.length * CELL * CELL * 4);
  const width = HOLIDAY_DECOR_BIG_IDS.length * CELL;
  HOLIDAY_DECOR_BIG_IDS.forEach((id, n) => {
    if (!BIG_TREES[id]) throw new Error(`${id} has no design`);
    const tree = buildSized(BIG_TREES[id], PALETTE);
    if (tree.height !== CELL || tree.width > CELL) throw new Error(`${id} does not fit its cell`);
    const left = n * CELL + (CELL - tree.width) / 2;
    for (let y = 0; y < CELL; y++) {
      tree.rgba.copy(rgba, (y * width + left) * 4, y * tree.width * 4, (y + 1) * tree.width * 4);
    }
  });
  return { width, height: CELL, rgba };
}

// --- snowflakes ----------------------------------------------------------

/** White, the ice just off it, and the blue in the hollows. */
export const SNOW = { W: [255, 255, 255], I: [199, 224, 246], B: [116, 178, 230] };

/**
 * The snowflakes, keyed by the ids in SNOWFLAKE_IDS.
 *
 * Most are six rows of six: the top-left corner of an 11x11 flake, with the
 * centre in the bottom-right. `flake` mirrors it across and down, so an arm
 * can only be drawn once and all six come out the same. Two aren't that
 * regular: eleven rows of six is the left half (mirrored across only), and
 * eleven rows of eleven is the whole thing as drawn.
 */
export const SNOWFLAKES = {
  // Six arms, each with a pair of side branches.
  stellardendrite: [
    '.....W',
    '...W.W',
    '.W..WW',
    'WW...W',
    '..WW.W',
    '....WW'],
  // The same, feathered all the way down every arm.
  ferndendrite: [
    '.....W',
    '..W.WW',
    '.W.W.W',
    'WW..WW',
    '.WWW.W',
    '...WWW'],
  // A plate, ridged from the centre to each corner.
  sectoredplate: [
    '.....W',
    '...IIW',
    '.IIIIW',
    'WWIIIW',
    'IIWWIW',
    'IIIIWW'],
  // A plain six-sided plate.
  hexplate: [
    '.....I',
    '...III',
    '.IIIWW',
    'IIIWWI',
    'IIWIIB',
    'IIWIBB'],
  // A small plate with six broad arms.
  stellarplate: [
    '.....I',
    '....II',
    'II..IW',
    'IIII.W',
    '.IIWIW',
    '...IWW'],
  // Six bare arms and nothing else.
  simplestar: [
    '.....W',
    '.....W',
    'W....W',
    '.WW..W',
    '...WWI',
    '.....B'],
  // Six long arms with a short one between each pair.
  radiatingdendrite: [
    '.....W',
    '.....W',
    '...I.W',
    'WW.I.W',
    '..WWIW',
    '.IIIWW'],
  // Twelve arms, all the same length.
  twelvebranch: [
    '..W..W',
    '..W..W',
    '...W.W',
    'WW.W.W',
    '..WWWW',
    'WWWWWW'],
  // Six arms, each forked at the tip.
  splitstar: [
    '....W.',
    '.....W',
    'W....W',
    '.W...W',
    'W.WW.W',
    '....WW'],
  // Three sides rather than six.
  triangular: [
    '.....W',
    '.....I',
    '....II',
    '....IW',
    '...IIW',
    '...IIW',
    '..IIWI',
    '..IWII',
    '.IWIII',
    'WIIIII',
    '......'],
  // Not a star at all: a handful of needles frozen across each other.
  needles: [
    '..W........',
    '...W.....I.',
    '...W....I..',
    '....W..I...',
    '....W.I....',
    'BBBBBWBBBB.',
    '....IW.....',
    '...I..W....',
    '..I...W....',
    '.I.....W...',
    '.......W...'],
  // A flake so coated in frozen droplets that the arms have gone.
  rimed: [
    '....WI',
    '..IWIW',
    '.WIIWI',
    '.IIWII',
    'WIWIIW',
    'IWIIWW'],
};

/** Unfolds a snowflake design into a full 16x16 grid. */
export function flake(rows) {
  const mirror = (s) => s + [...s].slice(0, -1).reverse().join('');
  let full = rows;
  if (rows[0].length === 6) full = full.map(mirror);
  if (rows.length === 6) full = [...full, ...full.slice(0, -1).reverse()];
  if (full.length !== 11 || full.some((r) => r.length !== 11)) {
    throw new Error(`a snowflake unfolds to 11x11: got ${full.length}x${full.map((r) => r.length).join(',')}`);
  }
  return [E, E, ...full.map((r) => `..${r}...`), E, E, E];
}

// --- winter visitors -----------------------------------------------------

/** Keyed by the ids in HOLIDAY_KINDS. All drawn facing right. */
export const ANIMALS = {
  reindeer: [E, E,
    '.......A...A.A..',
    '.......AA.AAA...',
    '........AAA.....',
    '.........BBB....',
    '.........BeBB...',
    '..W......BBBN...',
    '..BBBBBBBBB.....',
    '..BBBBBBBCC.....',
    '..BBBBBBBBC.....',
    '..bBBbbbBBb.....',
    '..b.b...b.b.....',
    '..K.K...K.K.....',
    E, E],
  arcticfox: [E, E,
    E,
    E,
    '.........W..W...',
    '.........WWWWW..',
    '..WW.....WeWWW..',
    '.WWWW....WWWWK..',
    '.WWwWW..WWWWw...',
    '..WWWWWWWWWW....',
    '..wWWWWWWWWW....',
    '...wWWWWWWWw....',
    '....W.W..W.W....',
    '....w.w..w.w....',
    E, E],
  snowyowl: [E, E,
    E,
    '.....WWWWWW.....',
    '....WWWWWWWW....',
    '....WYKWWKYW....',
    '....WWWyyWWW....',
    '....WkWWWWkW....',
    '....WWkWWkWW....',
    '....WkWWWWkW....',
    '....wWWkkWWw....',
    '.....wWWWWw.....',
    '......yy.yy.....',
    E,
    E, E],
  penguin: [E, E,
    E,
    '......KKKK......',
    '.....KKKKKK.....',
    '.....KWKKWK.....',
    '.....KKOOKK.....',
    '....KKWWWWKK....',
    '....KWWWWWWK....',
    '....KWWWWWWK....',
    '....KWWWWWwK....',
    '.....KWWWwK.....',
    '.....OO..OO.....',
    E,
    E, E],
  snowshoehare: [E, E,
    '........K.K.....',
    '........W.W.....',
    '........W.W.....',
    '........WWWW....',
    '........WWeW....',
    '...WWWWWWWWP....',
    '..WWWWWWWWW.....',
    '..WWWWWWWWW.....',
    '..wWWWWWWWW.....',
    '..wWWwWWWWw.....',
    '...WWW..WW......',
    '...wWWW.wWW.....',
    E, E],
  robin: [E, E,
    E,
    E,
    E,
    '......BBBB......',
    '.....BBBBeB.....',
    '.....BBBOOOy....',
    '...BBBBOOOO.....',
    '..BBBbBOOOO.....',
    '...bBBBWOOW.....',
    '.....bWWWW......',
    '......C..C......',
    '......C..C......',
    E, E],
  ermine: [E, E,
    E,
    E,
    E,
    '.........W.W....',
    '.........WWWW...',
    '..K......WeWWP..',
    '..KW.....WWWW...',
    '...WW...WWWw....',
    '...WWWWWWWWW....',
    '....wWWWWWWW....',
    '....W.W..W.W....',
    '....w.w..w.w....',
    E, E],
};

// The red-nosed one is the reindeer with a different nose.
ANIMALS.rednose = ANIMALS.reindeer;

/** Anything an animal's letters mean that the shared palette doesn't say. */
export const ANIMAL_COLOURS = {
  reindeer: { N: [38, 43, 68] },
  rednose: { N: [255, 0, 68], B: [160, 104, 56], b: [110, 68, 46] },
};

// --- the farmer and the farmhands, dressed up ----------------------------
//
// Not new characters: the farm sheet's own two (assets/tilemap_packed.png,
// column 0 and 1 of row 9), pixel for pixel, with the clothes changed. The
// face, the hands and the stance are theirs, which is what keeps Santa
// recognisably the farmer. Because they are copies of sprites that carry their
// own outline, these two grids are the *whole* tile — `o` is the outline, and
// nothing is grown round them.

const FESTIVE_COLOURS = {
  ...PALETTE,
  o: [63, 38, 49],                       // the farm sheet's outline
  S: [247, 194, 130], s: [225, 154, 101], // the farmer's own skin, and its shade
};

/** The farmhand: pointed hat, pointed ears, green tunic, red shoes. */
export const ELF = [
  '......oooo......',
  '.....ooGGoo.....',
  '....ooGGGGoo....',
  '...ooGGGGGGoo...',
  '..ooGGGGGGGGoo..',
  '.oooRRRRRRRRooo.',
  '.osSSSSSSSSSSso.',
  '.oooSSeSSSeSooo.',
  '..oosSesssesoo..',
  '..ooossSSSsooo..',
  '.oooGgRRRRgGooo.',
  'oooGGgGGGGgGGooo',
  'ooSSgKKYYKKgSSoo',
  'ooSSoGGGGGGoSSoo',
  'oooooGGooGGooooo',
  '.ooooRRooRRoooo.'];

/** The farmer: the hat, the beard, the red coat and the belt. */
export const SANTA = [
  '.....ooooooo....',
  '....ooRRRoWWo...',
  '...ooRRRRRoWWo..',
  '..ooRRRRRRRRooo.',
  '..oRRRRRRRRRRoo.',
  '.ooWWWWWWWWWWoo.',
  '.oowWWWWWWWWwoo.',
  '.oooSSeSSSeSooo.',
  '..ooWSeSSSeWoo..',
  '..ooWWWssWWWoo..',
  '.oooRWWWWWWRooo.',
  'oooRRRWWWWRRRooo',
  'ooWWRKKYYKKRWWoo',
  'ooSSoRRRRRRoSSoo',
  'oooooRRooRRooooo',
  '.ooooKKooKKoooo.'];

/** A whole tile as drawn, with no outline added. */
function plain(rows, colours) {
  if (rows.length !== T || rows.some((r) => r.length !== T)) {
    throw new Error(`a tile is ${T}x${T}: got ${rows.map((r) => r.length).join(',')}`);
  }
  const rgba = Buffer.alloc(T * T * 4);
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '.') return;
    const rgb = colours[c];
    if (!rgb) throw new Error(`no colour for "${c}"`);
    const i = (y * T + x) * 4;
    rgba[i] = rgb[0]; rgba[i + 1] = rgb[1]; rgba[i + 2] = rgb[2]; rgba[i + 3] = 255;
  }));
  return rgba;
}

/** Column 0 is the elf, column 1 is Santa — the farm sheet's own order. */
export function drawFestiveSheet() {
  const both = [plain(ELF, FESTIVE_COLOURS), plain(SANTA, FESTIVE_COLOURS)];
  return sheet(2, 1, (c) => both[c]);
}

// --- putting them on sheets ----------------------------------------------

function sheet(cols, rows, spriteAt) {
  const width = cols * T;
  const rgba = Buffer.alloc(width * rows * T * 4);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sprite = spriteAt(c, r);
      for (let y = 0; y < T; y++) {
        sprite.copy(rgba, ((r * T + y) * width + c * T) * 4, y * T * 4, (y + 1) * T * 4);
      }
    }
  }
  return { width, height: rows * T, rgba };
}

export function drawPresentSheet() {
  if (WRAPS.length !== PRESENT_WRAPS) throw new Error(`${WRAPS.length} papers drawn, ${PRESENT_WRAPS} expected`);
  return sheet(WRAPS.length, 1, (c) => build(PRESENT, WRAPS[c]));
}

export function drawDecorSheet() {
  const all = HOLIDAY_DECOR_SMALL_IDS.map((id) => {
    if (!DECORATIONS[id]) throw new Error(`${id} has no design`);
    return build(DECORATIONS[id], PALETTE);
  });
  return sheet(all.length, 1, (c) => all[c]);
}

export function drawSnowflakeSheet() {
  const all = SNOWFLAKE_IDS.map((id) => {
    if (!SNOWFLAKES[id]) throw new Error(`${id} has no design`);
    return build(flake(SNOWFLAKES[id]), SNOW);
  });
  return sheet(all.length, 1, (c) => all[c]);
}

export function drawHolidayAnimalSheet() {
  const byRow = [];
  for (const id of HOLIDAY_IDS) {
    if (!ANIMALS[id]) throw new Error(`${id} has no design`);
    byRow[HOLIDAY_KINDS[id].row] = build(ANIMALS[id], { ...PALETTE, ...ANIMAL_COLOURS[id] }, { grounded: true });
  }
  return sheet(1, HOLIDAY_IDS.length, (c, r) => byRow[r]);
}

// --- run it --------------------------------------------------------------

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const write = (rel, { width, height, rgba }) => {
    writeFileSync(fileURLToPath(new URL(rel, import.meta.url)), encodePng(width, height, rgba));
    console.log(`${rel.slice(3)}: ${width / T}x${height / T}`);
  };
  write('../assets/flora/presents.png', drawPresentSheet());
  write('../assets/flora/holidaydecor.png', drawDecorSheet());
  write('../assets/flora/snowflakes.png', drawSnowflakeSheet());
  write('../assets/animals/holiday.png', drawHolidayAnimalSheet());
  write('../assets/animals/festive.png', drawFestiveSheet());
  write('../assets/flora/holidaytrees.png', drawTreeSheet());
}
