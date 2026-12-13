// Top-of-screen readout: money, what the farmer is doing, and the bag.
//
// The bag used to carry the collections as extra tabs, which stopped making
// sense at four of them — see ui/journal.js, which they moved to. What is left
// here is the working list: what you are carrying right now, which is a
// different question from what you have ever found.

import { on, emit } from '../engine/events.js';
import { inventoryList, itemGroup, ITEM_GROUPS } from '../sim/inventory.js';
import { sellPrice } from '../sim/shop.js';
import { esc } from './esc.js';
import { isFlowerSeed } from '../sim/flowergenes.js';
import { taskLabel } from '../sim/tasks.js';
import { isGourd } from '../sim/crops.js';
import { isHolidayDecor } from '../sim/holidaydecor.js';
import { housingCapacity } from '../sim/citylife.js';
import { sanctuaryCapacity } from '../sim/sanctuary.js';

export function initHud(state, { onPlace } = {}) {
  const money = document.getElementById('hud-money');
  // The status chip is also the task-queue button (see taskpanel.js); the HUD
  // only owns the text inside it, never the element's own classes or state.
  const status = document.getElementById('hud-status-text');
  // The bag button carries no count. It had one while it lived in the HUD, up
  // beside the money, where a number is what that row is for — but the total
  // weight of everything you own is not a thing anybody acts on, and down in
  // the thumb row it was one more figure moving for no reason.
  const invBtn = document.getElementById('inv-toggle');
  const invPanel = document.getElementById('inv-panel');
  const invList = document.getElementById('inv-list');

  let invOpen = false;
  const setInvOpen = (v) => {
    if (invOpen === v) return;
    invOpen = v;
    invPanel.classList.toggle('open', invOpen);
    emit(invOpen ? 'panel:open' : 'panel:close', 'bag');
  };
  on('panel:open', (who) => { if (who !== 'bag') setInvOpen(false); });
  on('panel:dismiss', () => setInvOpen(false));
  invBtn.addEventListener('click', () => { setInvOpen(!invOpen); renderInventory(); });
  document.getElementById('inv-close').addEventListener('click', () => setInvOpen(false));

  // Tabs cut the bag along the questions she actually opens it with: what can
  // I plant, what can I sell, what can I put out. They overlap on purpose — a
  // pumpkin is both sellable and placeable, and belongs under either question.
  // "All" keeps the whole bag, now under the same headings the sell list uses.
  const invTabs = document.getElementById('inv-tabs');
  let invTab = 'all';
  invTabs.addEventListener('click', (e) => {
    const hit = e.target.closest('button[data-tab]');
    if (!hit) return;
    invTab = hit.dataset.tab;
    renderInventory();
  });

  const isSeed = (id) => isFlowerSeed(id) || itemGroup(id) === 'seed';
  const isPlaceable = (id) => isGourd(id) || isHolidayDecor(id);
  const TAB_FILTERS = {
    all: () => true,
    seeds: isSeed,
    sell: (id) => !isSeed(id) && sellPrice(state, id) > 0,
    place: isPlaceable,
    materials: (id) => itemGroup(id) === 'material',
  };
  const EMPTY = {
    all: 'Nothing yet. Clear some land!',
    seeds: 'No seeds. The shop sells them.',
    sell: 'Nothing to sell yet.',
    place: 'Nothing to place. Gourds and presents end up here.',
    materials: 'No materials yet. Clear some land!',
  };

  function itemRow(i) {
    // A gourd can be set out on the farm as well as sold, so its row carries a
    // way to do that — see sim/gourddecor.js. A holiday decoration is for
    // nothing else — see sim/holidaydecor.js.
    return isPlaceable(i.id) && onPlace
      ? `<li class="placeable"><span>${esc(i.name)}</span><b>${i.qty}</b>`
        + `<button data-place="${i.id}">Place</button></li>`
      : `<li><span>${esc(i.name)}</span><b>${i.qty}</b></li>`;
  }

  function renderInventory() {
    for (const b of invTabs.querySelectorAll('button[data-tab]')) {
      b.classList.toggle('on', b.dataset.tab === invTab);
    }
    // Flower seeds are collapsed into one line. A collector carries dozens of
    // colours, and thirty rows of them would bury the wood and the eggs — they
    // have a drawer of their own on the journal's Flowers tab, which is where
    // somebody looking for a particular colour is going to go anyway.
    const items = inventoryList(state).filter((i) => TAB_FILTERS[invTab](i.id));
    const packets = items.filter((i) => isFlowerSeed(i.id));
    const rest = items.filter((i) => !isFlowerSeed(i.id));
    const seeds = packets.reduce((n, i) => n + i.qty, 0);
    const flowerRow = () => {
      const plural = packets.length === 1 ? 'colour' : 'colours';
      return `<li><span>Flower seeds<em>${packets.length} ${plural} — see the journal</em></span>`
        + `<b>${seeds}</b></li>`;
    };

    const rows = [];
    // Headings only where there is more than one kind of thing to tell apart.
    const headed = invTab === 'all' || invTab === 'sell';
    for (const group of ITEM_GROUPS) {
      const inGroup = rest.filter((i) => itemGroup(i.id) === group.id);
      const flowers = group.id === 'seed' && seeds > 0;
      if (!inGroup.length && !flowers) continue;
      if (headed) rows.push(`<li class="sell-head"><span>${group.name}</span></li>`);
      rows.push(...inGroup.map(itemRow));
      if (flowers) rows.push(flowerRow());
    }
    invList.innerHTML = rows.length
      ? rows.join('')
      : `<li class="empty">${EMPTY[invTab]}</li>`;
  }

  // Out to the map to set it down, and back to the bag afterwards, so a row of
  // pumpkins along the path is a few taps rather than a trip through the menus
  // for every one.
  invList.addEventListener('click', (e) => {
    const hit = e.target.closest('button[data-place]');
    if (!hit) return;
    setInvOpen(false);
    onPlace(hit.dataset.place, () => { setInvOpen(true); renderInventory(); });
  });

  function renderStatus() {
    // In the city the farmer is out of sight, and the question is how the
    // place is filling up: who lives there now, and how many it has room for.
    if (document.body.classList.contains('in-city')) {
      const now = Math.round(state.city.population);
      const room = housingCapacity(state.city);
      // Just the head count once it has settled; "now/room" while it fills.
      status.textContent = !room && !now ? '👥 Nobody yet' : now === room ? `👥 ${now}` : `👥 ${now}/${room}`;
      return;
    }
    // And in the sanctuary, who lives there against the room there is, with
    // what is waiting in the donation box once there is anything in it.
    if (document.body.classList.contains('in-sanctuary')) {
      const place = state.sanctuary;
      const here = place.residents.length;
      const room = sanctuaryCapacity(place);
      const box = Math.floor(place.donations || 0);
      // Only a coin for the box, not the sum: measured on the phone the chip
      // has room for the head count and one more character, and the amount is
      // said when the visitor centre is tapped.
      status.textContent = (!room && !here ? '🐾 Nobody yet' : `🐾 ${here}/${room}`)
        + (box > 0 ? ' 💰' : '');
      return;
    }
    const task = state.tasks.find((t) => t.id === state.farmer.taskId);
    status.textContent = task ? `${taskLabel(task)}…` : 'Idle';
  }

  function render() {
    money.textContent = `$${state.money}`;
    renderStatus();
  }

  on('inventory:changed', () => { if (invOpen) renderInventory(); });
  on('money:changed', render);
  on('tasks:changed', render);
  on('task:done', render);
  on('city:changed', renderStatus);
  on('scene:changed', renderStatus);
  render();

  return { render, renderStatus };
}
