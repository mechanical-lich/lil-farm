// Service worker: makes the game installable and openable with no network.
//
// Every path here is relative, because GitHub Pages serves a project site from
// a subpath (https://user.github.io/lil-farm/). Relative URLs in a service
// worker resolve against the worker's own location, so this file works whether
// the game is at a domain root or nested under a repo name.
//
// ⚠ Bump CACHE_VERSION on every deploy. Assets are served cache-first, so
// without a bump a returning player keeps the old build indefinitely.

const CACHE_VERSION = 'lil-farm-v71';

const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './assets/tilemap_packed.png',
  './assets/town_tilemap_packed.png',
  './assets/emotes.png',
  './assets/flora/mushrooms.png',
  './assets/flora/gourds.png',
  './assets/flora/jackolanterns.png',
  './assets/flora/leaves.png',
  './assets/animals/turkeys.png',
  './assets/flora/presents.png',
  './assets/flora/holidaydecor.png',
  './assets/flora/snowflakes.png',
  './assets/animals/holiday.png',
  './assets/animals/festive.png',
  './assets/flora/holidaytrees.png',
  './assets/flora/flowers.png',
  './assets/decorations.png',
  './assets/animals/aquatic.png',
  './assets/animals/mythical.png',
  './assets/animals/balloons.png',
  './assets/animals/wildlife.png',
  './assets/animals/exotic.png',
  './assets/animals/farm.png',
  './assets/battle_tilemap_packed.png',
  './assets/barn.png',
  './assets/city_tilemap_packed.png',
  './assets/factory_tilemap_packed.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './js/main.js',
  './js/config.js',
  './js/state.js',
  './js/engine/events.js',
  './js/engine/rng.js',
  './js/engine/save.js',
  './js/engine/prefs.js',
  './js/engine/loop.js',
  './js/render/sprites.js',
  './js/render/flowerart.js',
  './js/render/fishart.js',
  './js/render/effects.js',
  './js/render/renderer.js',
  './js/render/camera.js',
  './js/render/tilerender.js',
  './js/render/cityrender.js',
  './js/render/cityart.js',
  './js/render/winterart.js',
  './js/render/entityrender.js',
  './js/world/grid.js',
  './js/world/land.js',
  './js/world/expand.js',
  './js/world/tiledefs.js',
  './js/world/worldgen.js',
  './js/world/pathfind.js',
  './js/sim/tick.js',
  './js/sim/city.js',
  './js/sim/citylife.js',
  './js/sim/democity.js',
  './js/sim/sanctuary.js',
  './js/sim/factory.js',
  './js/sim/weeds.js',
  './js/sim/mushrooms.js',
  './js/sim/lanterns.js',
  './js/sim/thanksgiving.js',
  './js/sim/christmas.js',
  './js/sim/holidaykinds.js',
  './js/sim/holidaydecor.js',
  './js/sim/bagdecor.js',
  './js/sim/gourddecor.js',
  './js/sim/events.js',
  './js/sim/market.js',
  './js/sim/flowers.js',
  './js/sim/crates.js',
  './js/sim/hay.js',
  './js/sim/tools.js',
  './js/sim/achievements.js',
  './js/sim/balloons.js',
  './js/sim/wildkinds.js',
  './js/sim/wildlife.js',
  './js/sim/pots.js',
  './js/sim/fish.js',
  './js/sim/flowergenes.js',
  './js/sim/tasks.js',
  './js/sim/farmer.js',
  './js/sim/crops.js',
  './js/sim/animals.js',
  './js/sim/farmhand.js',
  './js/sim/decor.js',
  './js/sim/moving.js',
  './js/sim/build.js',
  './js/sim/inventory.js',
  './js/sim/shop.js',
  './js/ui/input.js',
  './js/ui/toolbar.js',
  './js/ui/taskpanel.js',
  './js/ui/marketpanel.js',
  './js/ui/namepanel.js',
  './js/ui/shoppanel.js',
  './js/ui/hud.js',
  './js/ui/toast.js',
  './js/ui/award.js',
  './js/ui/journal.js',
  './js/ui/esc.js',
  './js/ui/summary.js',
  './js/ui/settingspanel.js',
];

/**
 * The same request, made past the browser's HTTP cache. Everything this worker
 * stores is kept until the next CACHE_VERSION, so it must come from the server
 * and not from whatever the browser happened to be holding.
 */
function fresh(request, mode) {
  try {
    return new Request(request, { cache: mode });
  } catch {
    return request;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    // addAll fails the whole install if any one file 404s, which would leave
    // the game uninstallable for a typo. Take what we can get instead.
    //
    // `cache: 'reload'` matters: a plain fetch here is answered by the browser's
    // own HTTP cache, and GitHub Pages lets that hold a file for ten minutes.
    // Two deploys inside that window pinned the *previous* build's module into
    // the new version's cache, under a new index.html that expected the new one.
    await Promise.all(SHELL.map((url) => cache.add(fresh(url, 'reload')).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n !== CACHE_VERSION).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  // Navigations go to the network first so a fresh deploy is picked up as soon
  // as there's a connection, and fall back to the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        // Revalidated, so the page and the modules under it are the same build.
        return await fetch(fresh(request, 'no-cache'));
      } catch {
        const cache = await caches.open(CACHE_VERSION);
        return (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  // Everything else is versioned by CACHE_VERSION, so cache-first is safe and
  // keeps the game instant on a cold open.
  event.respondWith((async () => {
    // Deliberately this version's cache, not caches.match(): the bare form
    // searches every cache, including the previous version's, which still
    // exists between install and activate. A stale module served from it would
    // then be written into the new cache and pinned there for good.
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(fresh(request, 'reload'));
      if (response.ok) cache.put(request, response.clone());
      return response;
    } catch {
      return Response.error();
    }
  })());
});
