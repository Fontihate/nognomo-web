// Común a todas las páginas: une los sets del bot de Discord (players.json) con los datos de healers
// (site.json) y pone el buscador de la cabecera. Se carga antes que el código de cada página.
(() => {
  // Encantamientos que site.json guarda como objeto y el bot como hechizo
  const ITEM_OF_SPELL = {15406: 11649, 1254770: 252487, 22844: 18330, 22599: 18182};
  const {SLOTS, CL, el, people} = Comun;
  const realFetch = window.fetch.bind(window);

  const enchKey = e => !e || !e.id ? '' :
    e.t === 'spell' ? (ITEM_OF_SPELL[e.id] ? 'i' + ITEM_OF_SPELL[e.id] : 's' + e.id) : 'i' + e.id;

  const enchOf = x => {
    if (!x?.enchant_id) return null;
    const [kind, num] = x.enchant_id.includes(':') ? x.enchant_id.split(':') : ['item', x.enchant_id];
    const e = {t: kind === 'spell' ? 'spell' : 'item', id: parseInt(num, 10), n: x.enchant};
    return e.t === 'spell' && ITEM_OF_SPELL[e.id] ? {t: 'item', id: ITEM_OF_SPELL[e.id], n: x.enchant} : e;
  };
  // Las listas de healer de su spec; si su spec no tiene (p. ej. Priest Discipline), las de su clase
  const listsOf = (bot, s) => {
    const all = (bot.prebis || []).filter(l => l.role === 'healer' && l.class === s.class), own = all.filter(l => l.spec === s.spec);
    return own.length ? own : all;
  };
  // Cada pieza frente a las listas de su spec, como en DPS y tanks (Andrés, 2026-12-28): BIS si sale en alguna, cambiar si no.
  // El encantamiento, el de las listas que lo llevan en ese hueco
  function toGear(set, lists) {
    const gear = {};
    for (const slot of SLOTS) {
      const x = set.slots[slot], pair = slot.replace(/ [12]$/, '');
      if (!x) {
        gear[slot] = {item: {st: '', txt: '—'}, ench: {st: '', txt: ''}};
        continue;
      }
      const there = lists.flatMap(l => Object.entries(l.slots).filter(([n]) => n.replace(/ [12]$/, '') === pair).map(([, y]) => y));
      const hit = there.some(y => y.id === x.id || y.name === x.name);  // por nombre también: hay piezas con dos ids
      const want = lists.map(l => enchOf(l.slots[slot])).filter(Boolean).map(enchKey);
      let ench = enchOf(x) || {st: '', txt: ''};
      if (ench.id) ench.st = !want.length ? '' : want.includes(enchKey(ench)) ? 'ok' : 'bad';
      else if (want.length) ench = {st: 'bad', txt: '— sin encantar —'};
      gear[slot] = {item: {st: !there.length ? '' : hit ? 'ok' : 'bad', t: 'item', id: x.id, n: x.name}, ench};
    }
    return gear;
  }

  // Un healer por set, como en los demás roles. El equipo sale siempre del bot; site.json solo pone lo que el bot
  // no tiene: talentos, nombre corto del calendario y, si el set es el mismo enlace, las stats de la hoja
  function merge(site, bot) {
    const players = bot.sets.filter(s => s.role === 'healer' && s.wowhead && site.bis[s.class]).map(s => {
      const own = site.players.find(p => p.name === s.character) || {};
      // Las otras piezas que tiene, vistas en sus logs. index.html decide cuál va equipada
      const mine = listsOf(bot, s), alts = Object.fromEntries(Object.entries(s.alts || {}).map(([n, L]) => [n, L.map(x => toGear({slots: {[n]: x}}, mine)[n])]));
      return {...s, alts, name: s.character, cls: s.class, planner: s.wowhead, gear: toGear(s, mine), short: own.short, talents: own.talents,
        stats: own.planner === s.url ? own.stats : {Healing: '—', Intelecto: '—', Spirit: '—', MP5: '—', Stamina: '—'}};
    });
    // Las listas de healer, tal cual
    const lists = (bot.prebis || []).filter(l => l.role === 'healer' && site.bis[l.class]).map(l => ({...l,
      gear: Object.fromEntries(Object.entries(toGear(l, [l])).map(([n, g]) => [n, {
        item: g.item.t ? {...g.item, st: 'ok'} : g.item, ench: g.ench.id ? {...g.ench, st: ''} : {st: '', txt: ''}}]))}));
    return {...site, players, lists, items: {...bot.items, ...site.items},
      events: [...(site.events || []), ...(bot.events || [])]};
  }

  // ---- portada. Los textos vienen de Discord: siempre con append, nunca como HTML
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
    const role = r => people(bot.sets.filter(s => s.role === r));
    const kpi = (n, text, href) => go(href, 'card kpi', el('b', '', n), el('span', '', text));
    const card = (title, text, href) => go(href, 'card', el('b', '', title), el('span', '', text));
    const kpis = el('div', 'kpis', kpi(role('healer'), 'healers', 'roles.html#healer'), kpi(role('tank'), 'tanks', 'roles.html#tank'),
      kpi(role('dps'), 'DPS', 'roles.html#dps'), kpi(bot.sets.length, 'sets', 'sets.html'));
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
      name.style.color = CL[s.class]?.[1] || '';
      return go(Comun.profileHref(s), 'ev', el('span', 'ed', day(s.updated.slice(0, 10))),
        el('span', '', name, ' ', el('span', 'lead', [s.spec, s.tag].filter(Boolean).join(' · '))));
    });
    view.replaceChildren(el('div', 'hero', left, kpis),
      el('div', 'cards', card('Healers', 'Equipo de cada healer, listas BIS, hechizos y consumibles', 'roles.html#healer'),
        card('Tanks', 'Equipo de cada tank y listas BIS', 'roles.html#tank'), card('DPS', 'Equipo de cada DPS y listas BIS', 'roles.html#dps'),
        card('Calendario', 'Raids de 10, 20 y 40 con los apuntados', '#calendario')),
      el('div', 'two', el('div', '', el('h2', '', 'Siguientes eventos'), ...(events.length ? events : [el('p', 'muted', 'No hay más eventos.')])),
        el('div', '', el('h2', '', 'Últimos sets'), ...sets)), ...view.querySelectorAll('#ayuda'));  // los agradecimientos están en index.html
  }

  // Calendario: los apuntados que tienen set llevan a su equipo. index.html pinta los nombres; aquí se convierten en enlaces
  let data = null, shown = '';
  const gearHref = Comun.profileHref;  // a su perfil, en esa spec
  function linkNames(box) {
    const event = data?.site.events?.find(e => e.id === shown);
    if (!event?.sets) return;
    let any = false;
    for (const span of box.querySelectorAll('.rost > span')) {
      const s = data.bot.sets.find(x => x.id === event.sets[span.textContent]);
      if (!s) continue;
      const a = go(gearHref(s), '', span.textContent);
      a.style.cssText = `color:${CL[s.class]?.[1] || 'inherit'};font-weight:600`;
      a.title = `Ver su equipo: ${s.character} · ${s.spec}`;
      span.replaceWith(a);
      any = true;
    }
    if (any) box.querySelector('h4')?.before(el('p', 'muted', 'Pulsa un nombre en negrita para ver su equipo.'));
  }

  window.fetch = async (url, ...rest) => {
    const res = await realFetch(url, ...rest);
    if (url !== 'site.json') return res;
    const site = await res.json();
    let out = {...site, players: []};
    data = {site: out, bot: {sets: []}};
    try {
      const bot = await (await realFetch('players.json', {cache: 'no-cache'})).json();
      out = merge(site, bot);
      data = {site: out, bot};
      home(out, bot);
    } catch (e) {
      console.error('Sin los sets del bot:', e); // lo demás de la web sigue funcionando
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

  // ---- buscador: healers, sets de DPS y tanks, e ítems. Los datos se piden al usarlo si la página no los tiene ya
  const SLOT = {Shoulder: 'Shoulders', Finger: 'Ring', 'Held In Off-hand': 'Off Hand'};
  function results(q, {site, bot}) {
    const hit = text => text.toLowerCase().includes(q), out = [];
    const person = (href, name, cls, text) => {
      const b = el('span', '', name);
      b.style.color = CL[cls]?.[1] || '';
      out.push(go(href, '', b, el('small', '', text)));
    };
    for (const s of bot.sets) if (hit(s.character)) person(gearHref(s), s.character, s.class, [s.spec, s.tag].filter(Boolean).join(' · '));
    const items = new Map(Object.entries(site.items).map(([id, x]) => [+id, x]));
    for (const s of bot.sets) for (const [slot, x] of Object.entries(s.slots)) {
      if (!items.has(x.id)) items.set(x.id, {n: x.name, q: 1, ic: -1, sl: slot.replace(/ [12]$/, '')});
    }
    for (const [id, x] of [...items].filter(([, x]) => hit(x.n)).slice(0, 14)) {
      const icon = el('span', 'ic sm');
      if (x.ic >= 0) icon.style.background = `url(icons.webp) -${x.ic % 16 * 26}px -${Math.floor(x.ic / 16) * 26}px / 416px auto`;
      else icon.style.cssText = Comun.icon(x.icon);
      const a = go('https://www.wowhead.com/forever/item=' + id, 'q' + x.q, el('span', 'bi', icon, x.n), el('small', '', SLOT[x.sl] || x.sl));
      a.target = '_blank';
      a.rel = 'noopener';
      if (site.items[id]) a.dataset.item = id; // tooltip de healers en index.html
      out.push(a);
    }
    return out.length ? out : [el('small', '', 'Sin resultados')];
  }
  function search() {
    const top = document.querySelector('header .top');
    if (!top) return;
    const input = el('input', ''), list = el('div', ''), box = el('div', 'search', input, list);
    Object.assign(input, {type: 'search', placeholder: 'Buscar item o jugador…', autocomplete: 'off'});
    input.setAttribute('aria-label', 'Buscar item o jugador');
    list.id = 'sres';
    list.hidden = true;
    input.oninput = async () => {
      const q = input.value.trim().toLowerCase();
      list.hidden = q.length < 2;
      if (list.hidden) return;
      try {
        if (!data) await window.fetch('site.json');
        if (q === input.value.trim().toLowerCase()) list.replaceChildren(...results(q, data));
      } catch (e) {
        console.error(e);
        list.replaceChildren(el('small', '', 'No se han podido cargar los datos.'));
      }
    };
    list.onclick = e => {
      if (!e.target.closest('a')) return;
      list.hidden = true;
      input.value = '';
    };
    document.addEventListener('click', e => { if (!box.contains(e.target)) list.hidden = true; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') list.hidden = true; });
    top.append(box);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('calDet');
    if (box) new MutationObserver(list => {
      if (list.some(m => [...m.addedNodes].some(n => n.className === 'evd'))) linkNames(box);
    }).observe(box, {childList: true});
    search();
  });
})();
