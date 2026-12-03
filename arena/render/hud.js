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

  // Every write uses textContent, so no game text is ever parsed as HTML.
  function createHud(doc) {
    const el = (id) => doc.getElementById(id);
    const setText = (id, text) => {
      el(id).textContent = text;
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
      bag(inv, S) {
        const n = (id) => I.countItem(inv, id);
        setText(
          'contents',
          `Bekal × ${n('bekal')}   ·   Air × ${n('air')}   ·   Perban × ${n('perban')}   ·   ${S.bleeding > 0 ? 'Luka terbuka' : 'Luka stabil'}`,
        );
        const tools = [];
        if (n('kunci_sedan')) tools.push('Kunci sedan');
        if (n('palu')) tools.push('Palu');
        tools.push(`Papan × ${n('papan')}`, `Paku × ${n('paku')}`);
        setText('supplies', tools.join(' · '));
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
