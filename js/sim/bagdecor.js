// Decorations out of the bag, set out in the city and the sanctuary.
//
// On the farm a gourd or a holiday decoration goes into a tile-keyed layer of
// its own (see sim/gourddecor.js and sim/holidaydecor.js). The city and the
// sanctuary are a different sort of map — a list of pieces over a ground layer
// (see sim/city.js) — so there the same things go down as pieces: one kind per
// decoration, registered here so the city's own code places, draws, saves and
// takes them down like a bench or a lamp.
//
// What makes them different from a bench is `item`: they are not bought. One
// comes out of the bag when it is put down, and taking it down hands back what
// clearing it would on the farm — a holiday decoration whole, a gourd broken
// open for its seed.
//
// They are in none of the build menus, because they are not built: the bag's
// Place button is the only way to put one down. And they are not `inPen` —
// inside an enclosure every piece is a comfort that makes room for another
// animal, and a free snowman should not be a way to house more of them.
//
// **A kind is in the save** (on every piece standing in a city), so: never
// change bagDecorKind, and never take a decoration out of these tables.

import { registerBuildables } from './city.js';
import { HOLIDAY_DECOR } from './holidaykinds.js';
import { CROPS, GOURDS, seedIdFor } from './crops.js';
import { DECOR_SEEDS } from './gourddecor.js';

/** The piece kind a bag item is set out as. */
export function bagDecorKind(item) { return `bag_${item}`; }

const holiday = Object.entries(HOLIDAY_DECOR).map(([id, d]) => [bagDecorKind(id), {
  // The big trees keep their shape: as wide as they stand, with the rest of
  // the art rising above the row they are on, which is what `rise` already
  // means to a piece.
  name: d.name, price: 0, size: [d.w || 1, 1], item: id, ...(d.rise ? { rise: d.rise } : {}),
  // Back in the bag as it was.
  lift: () => ({ [id]: 1 }),
}]);

const gourds = GOURDS.map((type) => [bagDecorKind(type), {
  name: CROPS[type].name, price: 0, size: [1, 1], item: type,
  // Broken open for its seed, exactly as clearing one on the farm does.
  lift: (state) => ({
    [seedIdFor(type)]: DECOR_SEEDS.lo + state.rng.int(DECOR_SEEDS.hi - DECOR_SEEDS.lo + 1),
  }),
}]);

/** Every bag decoration, as a piece the city can stand somewhere. */
export const BAG_DECOR = Object.fromEntries([...holiday, ...gourds]);

registerBuildables(BAG_DECOR);

/** Can this thing in the bag be set out in the city and the sanctuary? */
export function isBagDecor(item) { return !!BAG_DECOR[bagDecorKind(item)]; }
