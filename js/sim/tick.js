// One simulation tick. Everything time-based in the game happens here.
//
// Hard rules for this file and everything it calls:
//   - No DOM access, no rendering, no Math.random(), no Date.now().
//   - Pure function of (state) -> mutated state.
// Catch-up replays this thousands of times in a row; anything that breaks those
// rules will either be slow, non-deterministic, or crash offline.

import { TICK_MS } from '../config.js';
import { updateFarmer } from './farmer.js';
import { followTargets } from './tasks.js';
import { updateCrops } from './crops.js';
import { updateAnimals } from './animals.js';
import { updateHands } from './farmhand.js';
import { updateWeeds } from './weeds.js';
import { updateMushrooms } from './mushrooms.js';
import { updateFish } from './fish.js';
import { updateBalloons } from './balloons.js';
import { updateLanterns } from './lanterns.js';
import { updateLeaves } from './thanksgiving.js';
import { updatePresents, updateSnowflakes } from './christmas.js';
import { updateWildlife } from './wildlife.js';
import { updateMarket } from './market.js';
import { updateFlowers, updateBreeding } from './flowers.js';
import { updateCity } from './citylife.js';
import { updateSanctuary } from './sanctuary.js';

/** @param {object} state */
export function tick(state) {
  state.tickCount++;
  state.lastTickTime += TICK_MS;

  // Before the farmer moves, so work aimed at an animal is pointing at where
  // that animal actually is this tick.
  followTargets(state);
  updateFarmer(state);
  updateCrops(state);
  updateAnimals(state);
  updateHands(state);
  updateWeeds(state);
  updateMushrooms(state);
  updateFish(state);
  updateBalloons(state);
  updateLanterns(state);
  updateLeaves(state);
  updatePresents(state);
  updateSnowflakes(state);
  updateWildlife(state);
  updateFlowers(state);
  updateBreeding(state);
  // Before the market, so a minute's trading sees the city as it now stands.
  updateCity(state);
  updateSanctuary(state);
  updateMarket(state);
}
