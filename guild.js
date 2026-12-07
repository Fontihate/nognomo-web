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

  // Encantamientos del bot donde la web no tiene ninguno («sin datos»), solo si la pieza es la misma
  const fill = (gear, mine) => Object.fromEntries(Object.entries(gear).map(([slot, g]) => {
    const m = mine[slot];
    return [slot, !g.ench.id && m?.ench.id && m.item.id === g.item.id ? {...g, ench: m.ench} : g];
  }));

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
      // Mismo enlace que en site.json: se quedan sus datos (hoja de stats, encantamientos); cambia el nombre y se rellenan los encantamientos que faltan
      if (i >= 0) players[i] = {...players[i], ...(s.url === players[i].planner ? {gear: fill(players[i].gear, mine.gear)} : mine), name: s.character,
        short: old[i].name}; // el calendario reconoce a los healers por el nombre corto
      else players.push({name: s.character, cls: s.class, ...mine});
    }
    return {...site, players, items: {...bot.items, ...site.items},
      events: [...(site.events || []), ...(bot.events || [])]};
  }

  // ---- portada. Los textos vienen de Discord: siempre con append, nunca como HTML
  const COLOR = {druid: '#FF7C0A', hunter: '#AAD372', mage: '#3FC7EB', paladin: '#F48CBA', priest: '#FFFFFF',
    rogue: '#FFF468', shaman: '#0070DD', warlock: '#8788EE', warrior: '#C69B6D'};
  function el(tag, cls, ...kids) {
    const e = document.createElement(tag);
    e.className = cls;
    e.append(...kids);
    return e;
  }
  function go(href, cls, ...kids) {
    const a = el('a', cls, ...kids);
    a.href = href;
    return a;
  }
  const day = d => new Date(d + 'T12:00').toLocaleDateString('es-ES', {weekday: 'short', day: 'numeric', month: 'short'});
  const when = e => day(e.d) + (e.t ? ' · ' + e.t : '');
  const going = e => Object.values(e.asis || {}).filter(x => /dispon|confirm/i.test(x)).length;

  function home(site, bot) {
    const view = document.getElementById('v-inicio');
    if (!view) return;
    const now = new Date().toLocaleString('sv-SE', {timeZone: 'Europe/Madrid'}); // «2026-12-07 21:00:00», como los eventos
    const next = site.events.filter(e => e.d && `${e.d} ${e.t || '23:59'}` >= now.slice(0, 16))
      .sort((a, b) => (a.d + (a.t || '')).localeCompare(b.d + (b.t || '')));
    const people = role => new Set(bot.sets.filter(s => s.role === role).map(s => s.character)).size;
    const kpi = (n, text, href) => go(href, 'card kpi', el('b', '', n), el('span', '', text));
    const card = (title, text, href) => go(href, 'card', el('b', '', title), el('span', '', text));
    const kpis = el('div', 'kpis', kpi(site.players.length, 'healers', '#healers-guild'), kpi(people('tank'), 'tanks', 'roles.html#tank'),
      kpi(people('dps'), 'DPS', 'roles.html#dps'), kpi(bot.sets.length, 'sets', 'sets.html'));
    const left = el('div', '', el('h1', '', 'NO GNOMO'),
      el('p', 'lead', 'La web de la guild en WoW Forever: el equipo de cada jugador, las listas BIS y el calendario de raids.'));
    if (next[0]) {
      const c = card('Próximo evento: ' + next[0].n, `${when(next[0])} · ${going(next[0])} apuntados`, '#calendario');
      c.style.display = 'inline-block';
      left.append(c);
    }
    const events = next.slice(1, 6).map(e => go('#calendario', 'ev', el('span', 'ed', el('i', 'k-' + e.k), '\u00a0 ' + when(e)),
      el('span', '', el('span', 'evn', e.n), ' ', el('span', 'cnt', going(e) + '\u00a0apuntados'))));
    const sets = bot.sets.slice().sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 5).map(s => {
      const name = el('span', 'evn', s.character);
      name.style.color = COLOR[s.class] || '';
      return go('sets.html#set-' + s.id, 'ev', el('span', 'ed', day(s.updated.slice(0, 10))),
        el('span', '', name, ' ', el('span', 'lead', `${s.spec} · ${s.tag}`)));
    });
    const old = el('div', '');
    old.id = 'kpis'; // index.html escribe aquí sus contadores
    old.hidden = true;
    view.replaceChildren(el('div', 'hero', left, kpis), old,
      el('div', 'cards', card('Healers', 'Equipo, listas BIS, stats, hechizos y consumibles', '#healers-guild'),
        card('Tanks', 'Equipo de cada tank y listas BIS', 'roles.html#tank'), card('DPS', 'Equipo de cada DPS y listas BIS', 'roles.html#dps'),
        card('Calendario', 'Raids de 10, 20 y 40 con los apuntados', '#calendario')),
      el('div', 'two', el('div', '', el('h2', '', 'Siguientes eventos'), ...(events.length ? events : [el('p', 'muted', 'No hay más eventos.')])),
        el('div', '', el('h2', '', 'Últimos sets'), ...sets)));
  }

  // Calendario: los apuntados que tienen set llevan a su equipo. index.html pinta los nombres; aquí se convierten en enlaces
  let data = null, shown = '';
  const gearHref = (s, players) => s.healer && players.some(p => p.name === s.character && p.cls === s.class) ? '#healers-guild' :
    !s.healer && s.role && s.class ? `roles.html?set=${s.id}#${s.role}` : 'sets.html#set-' + s.id;
  function linkNames(box) {
    const event = data?.site.events.find(e => e.id === shown);
    if (!event?.sets) return;
    let any = false;
    for (const span of box.querySelectorAll('.rost > span')) {
      const s = data.bot.sets.find(x => x.id === event.sets[span.textContent]);
      if (!s) continue;
      const href = gearHref(s, data.site.players), a = go(href, '', span.textContent);
      a.style.cssText = `color:${COLOR[s.class] || 'inherit'};font-weight:600`;
      a.title = `Ver su equipo: ${s.character} · ${s.spec}`;
      // El healer se elige pulsando los botones de su roster: «Todos» y su nombre
      if (href === '#healers-guild') a.onclick = () => {
        for (const b of ['[data-gc="all"]', `[data-gp="${CSS.escape(s.character)}"]`]) document.querySelector('#v-healers-guild ' + b)?.click();
      };
      span.replaceWith(a);
      any = true;
    }
    if (any) box.querySelector('h4')?.before(el('p', 'muted', 'Pulsa un nombre en negrita para ver su equipo.'));
  }

  window.fetch = async (url, ...rest) => {
    const res = await realFetch(url, ...rest);
    if (url !== 'site.json') return res;
    const site = await res.json();
    let out = site;
    try {
      const bot = await (await realFetch('players.json', {cache: 'no-cache'})).json();
      out = merge(site, bot);
      data = {site: out, bot};
      home(out, bot);
    } catch (e) {
      console.error('Sin los sets del bot:', e); // la web original sigue funcionando
    }
    return new Response(JSON.stringify(out), {headers: {'Content-Type': 'application/json'}});
  };

  // Evento elegido en el calendario: con una regla de estilo sigue marcado aunque se redibuje al cambiar de mes
  const picked = document.createElement('style');
  function pick(e) {
    if (e.type === 'keydown' && e.key !== 'Enter') return;
    const ev = e.target.closest('#v-calendario [data-ev]');
    if (ev) {
      shown = ev.dataset.ev;
      const me = `#v-calendario [data-ev="${CSS.escape(ev.dataset.ev)}"]`;
      picked.textContent = `${me}{background:#3a3212;box-shadow:0 0 0 2px #ffd100;border-radius:3px}`;
      document.head.append(picked);
    } else if (e.target.closest('.evx')) picked.textContent = ''; // al cerrar el detalle
  }
  document.addEventListener('click', pick, true);
  document.addEventListener('keydown', pick, true);

  document.addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('calDet');
    if (box) new MutationObserver(list => {
      if (list.some(m => [...m.addedNodes].some(n => n.className === 'evd'))) linkNames(box);
    }).observe(box, {childList: true});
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
