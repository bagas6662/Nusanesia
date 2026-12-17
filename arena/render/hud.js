(function (root, factory) {
  const inventory = typeof module === 'object' && module.exports ? require('../core/inventory.js') : root.ArenaInventory;
  const api = factory(inventory);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaHud = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (I) {
  // The belt line, in the wording the game already uses. Pure, so it can be tested.
  function formatStats(S, objective) {
    return `Haus ${Math.round(S.thirst)}% · Lapar ${Math.round(S.hunger)}% · Tujuan ${Math.round(objective.distanceMeters)} m`;
  }

  // The pack, the tools and the clothes, in the order the bag shows them. The clothes are every item that names a top.
  const PACK = ['bekal', 'air', 'perban', 'kaos'];
  const TOOLS = ['kunci_sedan', 'palu', 'papan', 'paku'];

  // Every write uses textContent, so no game text is ever parsed as HTML.
  // onWear receives the id of a carried top when the survivor puts it on.
  function createHud(doc, onWear = () => {}) {
    const el = (id) => doc.getElementById(id);
    const setText = (id, text) => {
      el(id).textContent = text;
    };
    // Each item's tile is made once. Later calls change the count only when it moves.
    const tiles = new Map();
    const tileOf = (id, catalogue) => {
      if (!tiles.has(id)) {
        const node = doc.createElement('li');
        const picture = doc.createElement('img');
        picture.src = `assets/items/${catalogue[id].icon || id}.png`;
        picture.alt = '';
        picture.width = 64;
        picture.height = 64;
        const name = doc.createElement('span');
        name.className = 'item-name';
        name.textContent = catalogue[id].name;
        const qty = doc.createElement('span');
        qty.className = 'item-qty';
        const tile = { node, qty, count: null, button: null };
        if (catalogue[id].top) {
          // A top is a button, so the survivor can put it on from the keyboard too.
          const button = doc.createElement('button');
          const wear = doc.createElement('span');
          wear.className = 'item-wear';
          wear.textContent = 'Pakai';
          button.type = 'button';
          button.append(picture, name, qty, wear);
          button.onclick = () => onWear(id);
          node.append(button);
          tile.button = button;
        } else {
          node.append(picture, name, qty);
        }
        tiles.set(id, tile);
      }
      return tiles.get(id);
    };
    const showCount = (tile, count) => {
      if (tile.count === count) return;
      tile.count = count;
      tile.qty.textContent = `× ${count}`;
      tile.node.className = count === 0 ? 'empty' : '';
      if (tile.button) tile.button.disabled = count === 0;
    };
    return {
      vitals(S, objective) {
        el('life').value = S.health;
        setText('lifeN', String(Math.round(S.health)));
        el('breath').value = S.stamina;
        setText('breathN', String(Math.round(S.stamina)));
        setText('stats', formatStats(S, objective));
      },
      message(text) {
        setText('message', text);
      },
      progress(p) {
        const node = el('progress');
        if (p === null || p === undefined) {
          node.hidden = true;
        } else {
          node.hidden = false;
          node.value = p;
        }
      },
      // An item not carried stays in the bag, dimmed, so the layout does not jump.
      bag(inv, S, catalogue, worn) {
        const clothes = Object.keys(catalogue).filter((id) => catalogue[id].top);
        for (const [slot, ids] of [['contents', PACK], ['supplies', TOOLS], ['clothes', clothes]]) {
          const nodes = ids.map((id) => {
            const tile = tileOf(id, catalogue);
            showCount(tile, I.countItem(inv, id));
            return tile.node;
          });
          if (el(slot).children.length !== nodes.length) el(slot).replaceChildren(...nodes);
        }
        setText('wound', S.bleeding > 0 ? 'Luka terbuka' : 'Luka stabil');
        setText('worn', worn ? `Dipakai: ${catalogue[worn].name}` : 'Belum memakai baju khusus.');
      },
      guide(info) {
        el('pileGuide').hidden = !info;
        if (!info) return;
        setText('pileText', info.text);
        const arrow = el('pileArrow');
        arrow.style.display = info.degrees === null ? 'none' : '';
        if (info.degrees !== null) arrow.style.transform = `rotate(${Math.round(info.degrees)}deg)`;
      },
      clock(text) {
        setText('watch', text);
      },
      weather(text) {
        setText('weather', text);
      },
    };
  }

  return { formatStats, createHud };
});
