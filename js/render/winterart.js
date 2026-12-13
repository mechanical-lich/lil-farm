// The winter look: the same tile sheets with snow on them.
//
// Nothing here is drawn by hand. Each sheet the land is made of is copied at
// load and the copy is changed by three rules, so the farm in winter is the
// farm — every tile where it was, every tree the tree it was — under snow:
//
//   GROUND  Green becomes snow. On a tile with no transparent pixels — which
//           is what ground is: grass, a path's grassy edge, a pond's bank —
//           anything green is repainted on a short ramp from white to a pale
//           blue shadow, by how light it was, so the tufts and the bank's
//           shading are still there as shadows in the snow. Earth, sand,
//           water, stone and the flowers in the grass are left alone.
//   ROOFS   A roof is repainted on the same ramp whatever colour it was, tile
//           texture and all, with its outline kept.
//   CAPS    Things that stand up — trees, bushes, rocks, fence rails — get
//           snow where it would settle: the first pixel or two inside the
//           outline, wherever there is open air above it. Open air *within
//           the tile*: a tree's lower half starts at the top edge of its tile
//           with trunk, not sky, so it gets no cap across the middle of the
//           tree, but its lower branches, which do have air above them, do.
//
// Which tiles get which rule is the table at the bottom, by sheet. It is
// written as tile coordinates because that is what the sheets are catalogued
// in (see render/sprites.js); a tile not named is copied untouched, which is
// the right answer for crops, tools, animals and people.
//
// Pure functions over pixel arrays, like render/cityart.js: no DOM here, so
// the rules can be tested without a browser. render/sprites.js runs them over
// the loaded images.

import { TILE } from '../config.js';

/**
 * Snow in the light, snow in a little shade, snow in a hollow.
 *
 * The lightest is just off white, and faintly blue. Pure white was tried
 * first and a whole field of it glared: the white animals, the snowflakes and
 * the daisies in the grass all sank into it.
 */
export const SNOW = [[238, 244, 250], [214, 226, 241], [190, 206, 228]];

/** The dark line round every sprite on these sheets, in its two shades. */
const OUTLINES = [[0x3f, 0x26, 0x31], [0x3d, 0x21, 0x2d]];

const at = (x, y, width) => (y * width + x) * 4;

function isOutline(d, i) {
  return OUTLINES.some(([r, g, b]) => d[i] === r && d[i + 1] === g && d[i + 2] === b);
}

/** Greener than it is anything else, by enough that earth and sand don't count. */
function isGreen(d, i) {
  return d[i + 1] > d[i] + 20 && d[i + 1] > d[i + 2] + 20;
}

const luminance = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

function paint(d, i, [r, g, b]) {
  d[i] = r; d[i + 1] = g; d[i + 2] = b;
}

/** White for the lightest, down to the hollow shade for the darkest. */
function snowFor(lum, light, dark) {
  return SNOW[lum >= light ? 0 : lum >= dark ? 1 : 2];
}

function forTile(col, row, fn) {
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) fn(col * TILE + x, row * TILE + y, x, y);
}

/** Has this tile no transparent pixel at all? That is what makes it ground. */
export function isOpaqueTile(d, width, col, row) {
  let opaque = true;
  forTile(col, row, (px, py) => { if (d[at(px, py, width) + 3] === 0) opaque = false; });
  return opaque;
}

/** GROUND: every green pixel of the tile becomes snow. */
export function snowGround(d, width, col, row) {
  forTile(col, row, (px, py) => {
    const i = at(px, py, width);
    if (d[i + 3] === 0 || !isGreen(d, i)) return;
    // The plain grass (#84c669) sits at about 165, so that and anything
    // lighter is open snow; the tufts and the banks' shading fall below it.
    paint(d, i, snowFor(luminance(d, i), 160, 125));
  });
}

/** ROOFS: everything but the outline becomes snow, lighter where it was lighter. */
export function snowRoof(d, width, col, row) {
  forTile(col, row, (px, py) => {
    const i = at(px, py, width);
    if (d[i + 3] === 0 || isOutline(d, i)) return;
    paint(d, i, snowFor(luminance(d, i), 150, 95));
  });
}

/**
 * CAPS: snow on top of whatever stands in this tile.
 *
 * A pixel is capped when it is the sprite's own colour, the pixel above it is
 * outline, and the one above that is open air inside the tile. The pixel
 * under a cap is shaded, if it is the sprite's colour too, so a broad top
 * reads as a layer of snow rather than a white line.
 *
 * `skyAbove` says the tile is the top of whatever it is, so an outline that
 * runs off the tile's top edge has sky over it rather than more of the sprite.
 */
export function snowCap(d, width, col, row, skyAbove = false) {
  const caps = [];
  forTile(col, row, (px, py, x, y) => {
    const i = at(px, py, width);
    if (d[i + 3] === 0 || isOutline(d, i)) return;
    // Up through the outline — one pixel thick on some of these sheets, two
    // or three on others — to whatever is above it.
    let up = 1;
    while (up <= y && isOutline(d, at(px, py - up, width))) up++;
    if (up === 1) return;                       // no outline above: not an edge
    if (up > y) {
      // The outline runs off the top of the tile. That is sky for the top
      // tile of a tree, and more tree for any tile below one.
      if (skyAbove) caps.push([px, py, y]);
      return;
    }
    if (d[at(px, py - up, width) + 3] !== 0) return;
    caps.push([px, py, y]);
  });
  // Found first and painted after, so a cap is never mistaken for air or for
  // outline by the pixel next to it.
  for (const [px, py, y] of caps) {
    paint(d, at(px, py, width), SNOW[0]);
    if (y + 1 >= TILE) continue;
    const below = at(px, py + 1, width);
    if (d[below + 3] !== 0 && !isOutline(d, below)) paint(d, below, SNOW[1]);
  }
}

/** Every tile of a block, as [col, row] pairs: cols c0..c1, rows r0..r1. */
function block(c0, r0, c1, r1) {
  const out = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push([c, r]);
  return out;
}

/**
 * What is done to each sheet, by the names render/sprites.js loads them
 * under. `ground` is 'opaque' (every tile that is ground, found by looking),
 * or 'all' for a sheet that is one building; `roofs` and `caps` are tiles,
 * and `tops` are the capped tiles that are the top of a tall thing.
 */
export const WINTER_PLAN = {
  // Grass, paths and houses. Roofs: the two house colours' ridge and eave
  // rows. Caps: the trees and the bush, the fences, the signpost and the well.
  town: {
    ground: 'opaque',
    roofs: [...block(0, 4, 2, 5), ...block(4, 4, 6, 5)],
    // (Not the sprout and the toadstools at (5,1) and (5,2): a red cap with
    // its top painted white is no longer a toadstool.)
    caps: [...block(3, 0, 4, 2), [5, 0], ...block(6, 0, 11, 2), ...block(8, 3, 11, 6), [8, 7]],
    tops: [[3, 0], [4, 0]],
  },
  // Soil beds (their grassy surrounds) and the farm's own trees, bush, rocks
  // and stump. The crops, tools, animals and people on this sheet are left be.
  farm: {
    ground: 'opaque',
    roofs: [],
    caps: [...block(2, 0, 3, 3), [5, 6], [6, 6], [7, 6], [5, 7]],
    tops: [[2, 0], [3, 0]],
  },
  // The barn's roof is turf, so it is green all over: the whole sheet's green
  // goes white, its sloped edge tiles included, and the red walls stay red.
  barn: { ground: 'all', roofs: [], caps: [] },
  // Ponds and rivers: their grassy banks.
  battle: { ground: 'opaque', roofs: [], caps: [] },
  // The city's flat roofs, both colours, and its topiary and potted trees.
  // Its roads and paving are kept clear.
  city: { ground: null, roofs: block(0, 0, 11, 2), caps: block(7, 5, 11, 6), tops: [[7, 5], [8, 5]] },
};

/**
 * Turns one sheet's pixels to winter, in place.
 *
 * @param {Uint8ClampedArray|Uint8Array} d  RGBA, row-major
 * @param {number} width  the sheet's width in pixels
 * @param {number} height
 * @param {{ground: string|null, roofs: number[][], caps: number[][]}} plan
 */
export function winterise(d, width, height, plan) {
  const cols = Math.floor(width / TILE);
  const rows = Math.floor(height / TILE);
  const inSheet = ([c, r]) => c < cols && r < rows;
  const roofs = new Set(plan.roofs.map(([c, r]) => `${c},${r}`));

  if (plan.ground) {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (roofs.has(`${c},${r}`)) continue;
        if (plan.ground === 'all' || isOpaqueTile(d, width, c, r)) snowGround(d, width, c, r);
      }
    }
  }
  for (const tile of plan.roofs.filter(inSheet)) snowRoof(d, width, tile[0], tile[1]);
  const tops = new Set((plan.tops || []).map(([c, r]) => `${c},${r}`));
  for (const [c, r] of plan.caps.filter(inSheet)) snowCap(d, width, c, r, tops.has(`${c},${r}`));
  return d;
}
