// Preferences: the handful of choices that belong to the person, not the farm.
//
// Deliberately kept in their own localStorage key rather than in the save. A
// preference is about this phone and whoever is holding it — it should survive
// starting a new farm, and importing somebody else's backup should not silently
// change how the game looks.
//
// Everything degrades to the default rather than throwing. Safari in private
// mode refuses localStorage outright, and no preference is worth a white
// screen.

const PREFS_KEY = 'lilfarm.prefs';

const DEFAULTS = {
  // Labels on the tool buttons. On a small phone the bar scrolls sideways, and
  // dropping to icons alone fits every tool on screen at once.
  toolLabels: true,
  // Whether the farmer and the farmhands dress up for a seasonal event: Santa
  // and his elves through December. On unless she turns it off — the event
  // itself carries on either way; this is only what the two of them wear.
  holidayOutfits: true,
  // Snow on the ground, the roofs and the trees. Off until she turns it on or
  // December turns it on for her — see followTheSeason below.
  winterLook: false,
  // Which year's December last switched the snow on, so that it does so once
  // a season and her own choice after that is left alone.
  winterSeason: null,
};

let cache = null;

function load() {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}

export function getPref(key) {
  const prefs = load();
  return key in prefs ? prefs[key] : DEFAULTS[key];
}

export function setPref(key, value) {
  const prefs = load();
  prefs[key] = value;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Not fatal: the choice holds for this session and is forgotten later.
  }
  return value;
}

/**
 * Lets the winter look follow the season, without taking the switch away.
 *
 * The snow comes on by itself the first time the game is opened in a
 * December, and goes off by itself the first time it is opened after one.
 * Each happens once: in between, the setting is hers, so turning the snow off
 * on the 5th keeps it off for the rest of the month, and turning it on in
 * July keeps it on until she turns it off or a December has come and gone.
 *
 * @param {boolean} inSeason is the winter event running today?
 * @param {string|number} year the year of today's date
 * @returns {boolean} whether this call changed the setting
 */
export function followTheSeason(inSeason, year) {
  const seen = getPref('winterSeason');
  if (inSeason && seen !== String(year)) {
    setPref('winterSeason', String(year));
    setPref('winterLook', true);
    return true;
  }
  if (!inSeason && seen) {
    setPref('winterSeason', null);
    setPref('winterLook', false);
    return true;
  }
  return false;
}

/** Test seam: forget what was read, so the next get goes back to storage. */
export function forgetPrefs() { cache = null; }
