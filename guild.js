// Une los sets del bot de Discord (players.json) con la web de healers.
// Se carga antes que el código de index.html y no lo modifica: solo completa site.json.
(() => {
  // Encantamientos que site.json guarda como objeto y el bot como hechizo
  const ITEM_OF_SPELL = {15406: 11649, 1254770: 252487, 22844: 18330, 22599: 18182};
  const SLOTS = ['Head', 'Neck', 'Shoulders', 'Back', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs',
    'Feet', 'Ring 1', 'Ring 2', 'Trinket 1', 'Trinket 2', 'Main Hand', 'Off Hand', 'Ranged'];
  const ALIAS = {'fu ladin': 'fuwar'}; // personaje en el bot: nombre en site.json, si no se parecen
  const realFetch = window.fetch.bind(window);

  const enchKey = e => !e || !e.id ? '' :
    e.t === 'spell' ? (ITEM_OF_SPELL[e.id] ? 'i' + ITEM_OF_SPELL[e.id] : 's' + e.id) : 'i' + e.id;

  function toGear(set, bis) {
    const gear = {};
    for (const slot of SLOTS) {
      const x = set.slots[slot], pair = slot.replace(/ [12]$/, '');
      const rows = bis.filter(r => r.slot.replace(/ [12]$/, '') === pair);
      const own = bis.find(r => r.slot === slot);
      if (!x) {
        gear[slot] = {item: {st: '', txt: '—'}, ench: {st: '', txt: ''}};
        continue;
      }
      const tiers = rows.map(r => r.opts.findIndex(o => o.id === x.id)).filter(i => i >= 0);
      const best = tiers.length ? Math.min(...tiers) : -1;
      let ench = {st: '', txt: ''};
      const want = own ? enchKey(own.ench) : '';
      if (x.enchant_id) {
        const [kind, num] = x.enchant_id.includes(':') ? x.enchant_id.split(':') : ['item', x.enchant_id];
        ench = {t: kind === 'spell' ? 'spell' : 'item', id: parseInt(num, 10), n: x.enchant};
        if (ench.t === 'spell' && ITEM_OF_SPELL[ench.id]) {
          ench = {t: 'item', id: ITEM_OF_SPELL[ench.id], n: x.enchant};
        }
        ench.st = !want ? '' : enchKey(ench) === want ? 'ok' : 'bad';
      } else if (want) ench = {st: 'bad', txt: '— sin encantar —'};
      gear[slot] = {item: {st: best === 0 ? 'ok' : best > 0 ? 'mid' : 'bad', t: 'item', id: x.id, n: x.name}, ench};
    }
    return gear;
  }

  function merge(site, bot) {
    const players = site.players.slice(), old = site.players, done = new Set();
    const newest = bot.sets.filter(s => s.healer && s.wowhead && site.bis[s.class])
      .sort((a, b) => b.updated.localeCompare(a.updated));
    for (const s of newest) {
      const name = s.character.trim().toLowerCase(), first = name.split(/\s+/)[0];
      const i = old.findIndex(p => p.cls === s.class && [name, first, name.replace(/\s+/g, ''), ALIAS[name]].includes(p.name.toLowerCase()));
      const key = i >= 0 ? i : s.class + '|' + name;
      if (done.has(key)) continue; // un set por personaje: el último que tocó
      done.add(key);
      const mine = {gear: toGear(s, site.bis[s.class]), planner: s.wowhead,
        stats: {Healing: '—', Intelecto: '—', Spirit: '—', MP5: '—', Stamina: '—'}};
      // Mismo enlace que en site.json: se quedan sus datos (hoja de stats, encantamientos) y solo cambia el nombre
      if (i >= 0) players[i] = {...players[i], ...(s.url === players[i].planner ? {} : mine), name: s.character};
      else players.push({name: s.character, cls: s.class, ...mine});
    }
    return {...site, players, items: {...bot.items, ...site.items},
      events: [...(site.events || []), ...(bot.events || [])]};
  }

  window.fetch = async (url, ...rest) => {
    const res = await realFetch(url, ...rest);
    if (url !== 'site.json') return res;
    const site = await res.json();
    let out = site;
    try {
      out = merge(site, await (await realFetch('players.json', {cache: 'no-cache'})).json());
    } catch (e) {
      console.error('Sin los sets del bot:', e); // la web original sigue funcionando
    }
    return new Response(JSON.stringify(out), {headers: {'Content-Type': 'application/json'}});
  };

  document.addEventListener('DOMContentLoaded', () => {
    const nav = document.querySelector('nav.main');
    if (!nav) return;
    const a = document.createElement('a');
    a.href = 'sets.html';
    a.textContent = 'Todos los sets';
    nav.append(a);
    for (const x of nav.querySelectorAll('.soon')) { // «Tanks · pronto» y «DPS · pronto»
      const role = /tank/i.test(x.textContent) ? 'tank' : /dps/i.test(x.textContent) ? 'dps' : '';
      if (!role) continue;
      x.href = 'roles.html#' + role;
      x.textContent = role === 'tank' ? 'Tanks' : 'DPS';
      x.classList.remove('soon');
      x.removeAttribute('aria-disabled');
      nav.insertBefore(x, nav.querySelector('[data-sec="calendario"]')); // seguidos de Healers
    }
  });
})();
