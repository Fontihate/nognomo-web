// Lo que es igual en Healers, Tanks y DPS: resumen, botones de jugador y ficha. Un cambio aquí vale para todos.
// Cada página solo dice cómo se valora un set (rate), cómo se ve una pieza (slot) y qué va en el centro (mid).
const Comun = (() => {
  const SLOTS = ['Head', 'Neck', 'Shoulders', 'Back', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet', 'Ring 1', 'Ring 2',
    'Trinket 1', 'Trinket 2', 'Main Hand', 'Off Hand', 'Ranged'];
  const CL = {druid: ['Druid', '#FF7C0A', '#000'], hunter: ['Hunter', '#AAD372', '#000'], mage: ['Mage', '#3FC7EB', '#000'],
    paladin: ['Paladin', '#F48CBA', '#000'], priest: ['Priest', '#FFFFFF', '#000'], rogue: ['Rogue', '#FFF468', '#000'],
    shaman: ['Shaman', '#0070DD', '#fff'], warlock: ['Warlock', '#8788EE', '#000'], warrior: ['Warrior', '#C69B6D', '#000']};

  // Los textos los escriben los jugadores: siempre con append, nunca como HTML
  function el(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    e.append(...kids);
    return e;
  }
  function link(href, text, cls) {
    const a = el('a', cls, text);
    if (/^https?:\/\//.test(href)) a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    // Hay ítems que cambian con el nivel del jugador: sin esto, el tooltip de Wowhead enseña uno más bajo (Ashleaf Treads, 2026-12-15)
    if (/\/item=/.test(href)) a.dataset.wowhead = 'lvl=60';
    return a;
  }
  // Solo para HTML que monta la propia web, con los textos ya escapados
  function html(text) {
    const t = document.createElement('template');
    t.innerHTML = text;
    return [...t.content.childNodes];
  }
  // Icono de wowhead, para los ítems que no están en icons.webp
  const icon = name => /^[\w-]+$/.test(name || '') ? `background-image:url(https://wow.zamimg.com/images/wow/icons/large/${name}.jpg);background-size:cover;` : '';
  function chip(text, small, on, cls, pick) {
    const b = el('button', 'chip' + (on ? ' on' : ''), text, ...(small ? [' ', el('small', '', small)] : []));
    b.setAttribute('aria-pressed', on);
    if (cls) {
      b.style.setProperty('--c', CL[cls][1]);
      b.style.setProperty('--f', CL[cls][2]);
    }
    b.onclick = pick;
    return b;
  }
  // Las clases: en el móvil, una fila que se desliza hasta la elegida
  function chips(...L) {
    const d = el('div', 'chips', ...L);
    requestAnimationFrame(() => { d.scrollLeft = (d.querySelector('.on')?.offsetLeft || 0) - d.offsetLeft - 40; });
    return d;
  }
  // Las otras piezas de un hueco: salen al pasar el ratón, con el teclado o al tocar. rows: [[pieza, valor]]
  function options(rows) {
    const d = el('div', 'alts tipped', '+' + rows.length + (rows.length === 1 ? ' opción' : ' opciones'),
      el('div', 'stbox', el('h4', '', 'También tiene'), ...rows.map(([a, b]) => el('div', '', a, el('b', '', b)))));
    d.tabIndex = 0;
    return d;
  }
  // Última vez que cambió el set, en hora de España
  // Cómo llegó el set: los enlaces ya no se admiten (Andrés, 2026-12-16), pero quedan sets de antes
  const from = s => s.source === 'log' ? 'Equipo sacado de sus logs' : s.source === 'addon' ? 'Equipo subido con el addon'
    : s.source ? 'Equipo subido con un enlace de ' + s.source[0].toUpperCase() + s.source.slice(1) : '';
  const fecha = iso => new Date(iso).toLocaleString('es-ES', {timeZone: 'Europe/Madrid', day: 'numeric', month: 'short',
    year: 'numeric', hour: '2-digit', minute: '2-digit'});

  const same = (a, b) => a.class === b.class && a.spec === b.spec, short = x => x.spec.replace(/^\w+ /, '');
  // La etiqueta solo sale si el personaje tiene varios sets de esa spec
  const label = (s, sets) => short(s) + (sets.filter(y => y.character === s.character && same(s, y)).length > 1 ? ' · ' + s.tag : '');
  const people = L => new Set(L.map(s => s.character)).size;
  const count = n => n + (n === 1 ? ' jugador' : ' jugadores');

  // El equipo a los lados y lo importante en el centro, de un jugador o de una lista BIS
  function sheet(cls, title, sub, slot, ...mid) {
    const col = (c, L) => el('div', c, ...L.map(slot).filter(Boolean));
    const p = el('div', 'gp', col('col l', SLOTS.slice(0, 6)),
      el('div', 'mid', el('h2', '', title), el('div', 'sub2', ...sub), ...mid),
      col('col r', SLOTS.slice(6, 14)), col('wpn', SLOTS.slice(14)));
    p.style.setProperty('--c', CL[cls][1]);
    return p;
  }

  // Qué le falta a un set: la barra, los mejores cambios y los huecos por cambiar. Sale de los puntos que ya pinta cada página
  let only = false; // «Solo lo que falta» se conserva al pasar de un jugador a otro
  function todo(panel, {p, of}, best) {
    const at = dot => [...panel.querySelectorAll('.slot')].filter(x => x.querySelector(dot)).map(x => x.querySelector('.sl').textContent);
    const line = (text, L) => L.length ? [el('p', '', el('b', '', text + ': '), L.join(', '))] : [];
    const bad = at('.ic .d-bad'), mid = at('.ic .d-mid'), bare = at('.en.miss').length, fill = el('i', ''), bar = el('div', 'pb', fill);
    fill.style.width = Math.min(100, p * 100) + '%';
    const b = el('button', 'chip', 'Solo lo que falta');
    const set = () => { panel.classList.toggle('only', only); b.classList.toggle('on', only); b.setAttribute('aria-pressed', only); };
    b.onclick = () => { only = !only; set(); };
    const any = bad.length + bare > 0;
    if (any) set();
    return el('div', 'todo', ...(p === null ? [] : [bar, ...(of ? [el('p', '', of)] : [])]), ...best, ...line('Por cambiar', bad), ...line('Mejorable', mid),
      ...(bare ? [el('p', '', el('b', '', 'Sin encantar: '), bare + (bare === 1 ? ' pieza' : ' piezas'))] : []), ...(any ? [b] : []));
  }

  // Resumen de «Todos»: un bloque por clase, de «Listo para raid» a «Preparándose» (Andrés, 2026-12-17), y dentro por spec y de mejor a peor. Una fila por jugador, con la spec que más juega según sus
  // logs (si empatan, la mejor equipada); las demás, en las pestañas de su perfil (Andrés, 2026-12-15)
  function dash(sets, o) {
    const by = new Map(), logs = r => r.s.seen?.length || 0;
    for (const r of sets.map(s => ({s, ...o.rate(s)}))) by.set(r.s.character, [...(by.get(r.s.character) || []), r]);
    const rows = [...by.values()].map(L => {
      const [main, ...rest] = L.sort((a, b) => !!b.first - !!a.first || logs(b) - logs(a) || b.p - a.p);
      return {...main, rest};
    }), rated = rows.filter(r => r.p !== null);
    const kpi = (n, text) => el('div', 'kpi', el('b', '', n), el('span', '', text));
    const row = ({s, p, k, n, unit, bad, bare, gap, set, also, rest}) => {
      // Dos sets para cosas distintas (paladines tank): una línea para cada uno
      const other = set ? rest.filter(r => r.set) : [], plain = rest.filter(r => !other.includes(r)).map(r => label(r.s, sets));
      const left = [bad && bad + ' por cambiar', bare && bare + ' sin encantar', gap && 'hueco vacío', also].filter(Boolean).join(' · ');
      const fill = el('i', '');
      fill.style.width = Math.min(100, p * 100) + '%';
      const b = el('button', 'pl', el('span', '', el('b', '', s.character), ' ', el('small', '', (set ? short(s) + ' · ' + set : label(s, sets)) + (plain.length ? ' · también ' + plain.join(', ') : ''))),
        el('span', k === undefined ? 'n' : 'n f' + k, n, ' ', el('small', '', unit)), ...(k === undefined ? [el('span', 'pb', fill)] : []),
        ...(left ? [el('span', 'miss', left)] : []),
        ...other.flatMap(r => [el('small', 'also', r.set), el('small', 'n f' + r.k, r.n)]));
      b.onclick = () => profile(s);
      return b;
    };
    const block = c => {
      const L = rows.filter(r => r.s.class === c).sort((a, b) => (b.k ?? 0) - (a.k ?? 0) || a.s.spec.localeCompare(b.s.spec) || b.p - a.p);
      const d = el('section', 'cls', el('h2', '', CL[c][0], el('small', '', count(people(L.map(r => r.s))))), ...L.map(row));
      d.style.setProperty('--c', CL[c][1]);
      return d;
    };
    return [el('div', 'kpis', kpi(people(sets), 'jugadores'),
      kpi(o.kpi ? o.kpi(rows) : rated.length ? Math.round(rated.reduce((a, r) => a + r.p, 0) / rated.length * 100) + '%' : '—', o.average),
      kpi(rows.reduce((a, r) => a + r.bare, 0), 'piezas sin encantar')),
    el('div', 'dash', ...o.classes.filter(c => rows.some(r => r.s.class === c)).map(block))];
  }

  // Pestaña Roster entera. o: {sets, classes, cls ('' = todas), id, box: {lead, classes, roster, panel, legend}, pick(clase, set),
  // average, kpi(filas): si no es la media, rate(set) → {p: 0 a 1 o null, k: la fase (DPS y tanks: sale en vez de la barra), gap: huecos vacíos, set, first y also: para qué es ese set, si va el primero y qué más le falta, n, unit, bad: piezas por cambiar, bare: sin encantar, of: texto bajo la barra, si hace falta}, slot(set, hueco), mid(set), tools(set), after(set),
  // best(set): los mejores cambios, si la página los sabe}
  // Pulsar un jugador abre su perfil (2026-12-12). La ficha de antes sigue en su dirección (roles.html?set=… o #healers-guild/…) hasta el 2026-12-27
  const profileHref = s => 'perfil.html?pj=' + encodeURIComponent(s.character || s.name) + '#' + s.id;
  const profile = s => location.href = profileHref(s);
  function roster(o) {
    // Una clase sola sale como en «Todos», solo su tarjeta, y de ahí se elige el perfil (Andrés, 2026-12-13): antes abría
    // la ficha vieja del primero. La ficha vieja solo sale con un set pedido (enlace «Ficha de antes»)
    const sets = o.sets.filter(s => !o.cls || s.class === o.cls), s = o.id && sets.find(x => x.id === o.id) || null, all = !s && sets.length > 0;
    // .solopc: en el móvil no sale
    o.box.lead.replaceChildren(s ? el('span', 'solopc', 'Elige un jugador para ver su equipo como en el gear planner de Wowhead. Pasa el ratón por cada pieza para ver el tooltip.') :
      'Resumen por clase. Pulsa un jugador para ver su equipo, o una clase para ver solo la suya.');
    o.box.legend.hidden = all;
    const tools = o.tools?.(s) || [];
    o.box.classes.replaceChildren(chips(chip('Todos', '', !o.cls, '', () => o.pick('', null)),
      ...o.classes.map(c => chip(CL[c][0], '', o.cls === c, c, () => o.pick(c, null)))), ...(s ? [] : tools));
    // Los jugadores: botones, y en el móvil un desplegable
    const who = el('select', 'who1', ...sets.map(x => new Option(x.character + ' · ' + label(x, sets), x.id, false, x === s)));
    who.setAttribute('aria-label', 'Jugador');
    who.onchange = () => {
      profile(sets[who.selectedIndex]);
    };
    o.box.roster.classList.toggle('people', !!s);
    o.box.roster.replaceChildren(...(s ? [who, ...sets.map(x => chip(x.character, label(x, sets), x === s, x.class, () => profile(x)))] : []));
    const ficha = () => {
      const [score, ...more] = o.mid(s);
      const p = sheet(s.class, s.character, [[s.spec, s.tag].filter(Boolean).join(' · '), el('br'), 'Actualizado: ' + fecha(s.updated)], n => o.slot(s, n), score, ...more,
        ...(s.wowhead ? [link(s.wowhead, 'Abrir en el gear planner de Wowhead →')] : []), el('span', 'muted', from(s)),
        ...(s.log ? [link('https://forever.warcraftlogs.com/reports/' + s.log, 'Último log (Warcraft Logs) →')] : []));
      score.after(todo(p, o.rate(s), o.best?.(s) || []), ...(tools.length ? [el('div', 'tools', ...tools)] : []));
      addSets(p, s, o.setPts && (x => o.setPts(s, x)));
      return p;
    };
    o.box.panel.replaceChildren(...(all ? dash(sets, o) : !s ? [el('p', 'muted', 'Nadie ha subido todavía un set de este tipo.')] :
      [ficha(), ...(o.after?.(s) || [])]));
  }
  // ---- bonus de set. sets.json lo hace bonus_sets.py en el bot: {set: {n, s: piezas del set, i: [ítems], b: [[piezas, texto, stats o null]]}}
  let SETS = {}, SETOF = {};
  const loadSets = () => fetch('sets.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(d => {
    SETS = d; SETOF = {};
    for (const [k, x] of Object.entries(d)) for (const i of x.i) SETOF[i] = k;
    return d;
  });
  // Los ítems de una ficha: los healers traen gear ({hueco: {item}}), los demás slots ({hueco: {id}})
  const gearIds = s => s.gear ? Object.values(s.gear).map(g => g.item.t === 'item' && g.item.id) : Object.values(s.slots || {}).map(x => x.id);
  // Sets de los que lleva al menos 2 piezas, de más a menos piezas
  function setsOf(s) {
    const n = {};
    for (const id of gearIds(s)) if (SETOF[id]) n[SETOF[id]] = (n[SETOF[id]] || 0) + 1;
    return Object.entries(n).filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1]).map(([k, have]) => ({...SETS[k], have}));
  }
  // El set de un ítem ({n, s, i, b}) o undefined
  const setOf = id => SETS[SETOF[id]];
  // Stats fijos de los bonus activos (curación, Int, Spirit, mp5, % crit, Stamina), para la puntuación de healers
  const setStats = s => {
    const v = [0, 0, 0, 0, 0, 0];
    for (const x of setsOf(s)) for (const [t, , b] of x.b) if (b && x.have >= t) b.forEach((y, i) => v[i] += y);
    return v;
  };
  // Recuadro «Bonus de set» bajo la columna izquierda de la ficha: una línea por set con sus piezas. Los bonus salen
  // como «+N opciones», al pasar el ratón, con el teclado o al tocar: los activos en verde y los que faltan en gris
  // worth(set): {pts, un} lo que dan sus bonus activos (healers) y cuántos no se pueden valorar; sin worth, solo las piezas
  function addSets(panel, s, worth) {
    const L = setsOf(s);
    if (!L.length) return;
    const val = L.map(x => worth?.(x));
    const pts = v => v ? [v.pts ? `+${Math.round(v.pts)} pts` : '', v.un ? `${v.un} sin valorar` : ''].filter(Boolean).join(' · ') : '';
    const total = val.reduce((a, v) => a + (v?.pts || 0), 0);
    panel.querySelector('.col.l').append(el('div', 'stbox sets', el('h4', '', 'Bonus de set'), ...L.map((x, i) => {
      const d = el('div', 'tipped', el('span', '', x.n), el('b', '', `${Math.min(x.have, x.s)}/${x.s}`, ...(pts(val[i]) ? [el('small', 'muted', ' · ' + pts(val[i]))] : [])),
        el('div', 'stbox', el('h4', '', x.n), ...x.b.map(([t, text]) => el('p', x.have >= t ? 'on' : 'off', el('b', '', `(${t}) `), text))));
      d.tabIndex = 0;
      d.setAttribute('aria-label', `${x.n}: ${x.have} de ${x.s} piezas. Ver bonus`);
      return d;
    }), ...(total ? [el('div', '', el('span', '', 'Total de los bonus'), el('b', '', `+${Math.round(total)} pts`))] : [])));
  }

  // ---- precios de subasta: precios.json, de precios.py en el bot. Son de Umbral Market y sus condiciones piden el crédito
  // con enlace donde salgan precios y el precio enlazado a su página del ítem. Solo informativos: no cuentan en nada
  let PRICES = null;
  const loadPrices = () => fetch('precios.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : null).catch(() => null).then(d => PRICES = d);
  const UM = 'https://umbralmarket.com/forever';
  const gold = c => c >= 1e4 ? (c / 1e4).toLocaleString('es-ES', {maximumFractionDigits: c >= 1e6 ? 0 : 1}) + ' g' : Math.round(c / 100) + ' s';
  // Icono de un ítem que pinta el script de tooltips de Wowhead (whTooltips en la página)
  function whIcon(id) {
    const a = link('https://www.wowhead.com/forever/item=' + id, '');
    a.dataset.whIconizeLink = 'true';
    a.dataset.whIconSize = 'large';
    a.tabIndex = -1;
    a.setAttribute('aria-hidden', 'true');
    return a;
  }
  // Los consumibles de una lista de consumibles.json, por tipo y en su orden. icon(id): el icono de cada página.
  // Healers, Tanks y DPS: los mismos datos y la misma vista; luego addNotes y addPrices
  function consView(cons, list, icon) {
    const {groups, items} = cons;
    const row = id => {
      const x = items[id], r = el('div', 'cr', icon(id), link('https://www.wowhead.com/forever/item=' + id, x.name, 'cn'), el('span', 'ce2', x.effect), ...(list.notes[id] ? [el('span', 'cx', list.notes[id])] : []));
      if (x.via) Object.assign(r.dataset, {via: x.via, viaName: items[x.via]?.name || ''});  // no se vende: el precio, el de lo que lo da (E'ko)
      return r;
    };
    // Plegados bajo uno, con «+N»: los que dan lo mismo o menos que otro de la lista (items[id].under) bajo el mejor,
    // y los que valen igual para lo que se pide (mismo items[id].opt) bajo el más barato en la AH ahora
    const ids = list.items.map(String), price = id => Math.min(...(PRICES?.p[id] || PRICES?.p[items[id].via] || []).filter(Boolean), Infinity);
    const opts = {};
    for (const id of ids) if (items[id].opt) (opts[items[id].opt] ||= []).push(id);
    for (const k in opts) opts[k].sort((a, b) => price(a) - price(b) || ids.indexOf(a) - ids.indexOf(b));
    // Lo que se hace con dos elixires (items[id].pair: Phalanx = Greater Fortitude + Greater Defense): si los dos juntos
    // cuestan menos, salen ellos y el otro queda bajo el primero; si no, los dos quedan bajo él
    const pairOf = {};
    for (const id of ids) if (items[id].pair?.every(m => ids.includes(String(m)))) for (const m of items[id].pair) pairOf[m] = id;
    const split = id => items[id].pair.reduce((t, m) => t + price(String(m)), 0) < price(id);
    const head = id => {
      if (pairOf[items[id].pair?.[0]] === id && split(id)) return String(items[id].pair[0]);
      if (pairOf[id] && !split(pairOf[id])) return pairOf[id];
      const o = items[id].opt && opts[items[id].opt][0], u = items[id].under && String(items[id].under);
      return o && o !== id ? o : u && ids.includes(u) ? head(u) : id;
    };
    const block = id => {
      const more = ids.filter(a => a !== id && head(a) === id);
      if (!more.length) return [row(id)];
      const box = el('div', 'calts', ...more.map(row)), b = el('button', 'cmore', `+${more.length} ${more.length > 1 ? 'opciones' : 'opción'}`), r = row(id);
      box.hidden = true;
      b.type = 'button';
      b.title = 'También valen: ' + more.map(a => items[a].name).join(', ');
      b.setAttribute('aria-expanded', 'false');
      b.onclick = () => { box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); };
      r.append(b);  // tras el efecto y la nota; el precio va luego, a la derecha
      return [r, box];
    };
    return groups.map(([g, note]) => [g, note, ids.filter(id => items[id].group === g && head(id) === id)]).filter(x => x[2].length)
      .map(([g, note, ids]) => el('div', 'cg', el('h3', '', g), ...(note ? [el('p', 'muted', note)] : []), ...ids.flatMap(block)));
  }
  // La nota de cada consumible: un icono, y el texto al pasar el ratón o al enfocarlo con el teclado
  function addNotes(root) {
    for (const x of root.querySelectorAll('.cr .cx')) {
      const text = x.textContent;
      x.replaceChildren(el('span', 'ni', 'i'), el('div', 'stbox', text));
      x.classList.add('tipped');
      x.tabIndex = 0;
      x.setAttribute('aria-label', 'Nota: ' + text);
    }
  }

  // Pone el precio en las piezas de una ficha (.slot) y en las filas de consumibles (.cr) de root, y el crédito debajo
  function addPrices(root) {
    if (!PRICES || !root) return;
    let any = false;
    for (const row of root.querySelectorAll('.slot .si, .cr')) {
      let id = row.querySelector(':scope > a[href*="item="]')?.href.match(/item=(\d+)/)?.[1], p = id && PRICES.p[id], via = '';
      if (!p && row.dataset.via && (p = PRICES.p[row.dataset.via])) [id, via] = [row.dataset.via, ' · ' + row.dataset.viaName];
      if (!p) continue;
      any = true;
      const a = el('a', row.matches('.cr') ? 'cp' : 'sv cp', [p[0] && 'AH ' + gold(p[0]) + via, p[1] && 'Craftear ' + gold(p[1])].filter(Boolean).join(' · '));
      a.href = `${UM}/item/${id}`; a.target = '_blank'; a.rel = 'noopener';
      if (!row.matches('.cr')) { row.append(a); continue; }
      row.append(el('div', 'cpw', a));
    }
    if (any) {
      const c = el('p', 'muted credit', `Precios de la casa de subastas de la Horda (EU, reinos PvP), ${fecha(PRICES.t * 1000)}. Valor de mercado: el del 15 % más barato. `);
      const a = el('a', '', 'Data by Umbral Market'); a.href = UM; a.target = '_blank'; a.rel = 'noopener';
      c.append(a); root.append(c);
    }
  }

  // Lista de la compra para el addon Auctionator: cuántos de cada consumible (en cada fila) y, al lado, el texto para
  // importar (Shopping → Import). Lo que no se vende usa lo que lo da (el juju, su E'ko). Las cantidades, en este navegador
  const shopTerm = (name, n) => `"${name.replace(/["^]/g, '')}"${';'.repeat(11)}#;;${n}`;
  function addShop(root, cons, list) {
    const key = 'nognomo_compra_' + list.id, ids = [];
    let want = {};
    try { want = JSON.parse(localStorage.getItem(key)) || {} } catch (e) {}
    const buy = id => {  // [ítem que se compra, su precio] o null si no se vende
      const x = cons.items[id], p = PRICES?.p[id]?.[0] ? id : x.via && PRICES?.p[x.via]?.[0] ? String(x.via) : null;
      return p ? [p, PRICES.p[p][0]] : !PRICES && x.group !== 'De la clase' ? [String(x.via || id), 0] : null;
    };
    const name = el('input', 'cshn'), text = el('textarea', 'csht'), total = el('p', 'muted'), copy = el('button', 'cmore', 'Copiar');
    name.value = 'NO GNOMO ' + list.id;
    name.setAttribute('aria-label', 'Nombre de la lista en Auctionator');
    text.readOnly = true; text.rows = 6;
    text.setAttribute('aria-label', 'Texto para importar en Auctionator');
    // Comprar los consumibles o los materiales para craftearlos (la receta más barata, de precios.json); lo que no se craftea, tal cual
    const MK = 'nognomo_compra_modo', mode = el('select', 'cshn', el('option', '', 'Consumibles'), el('option', '', 'Materiales para craftearlos'));
    mode.options[0].value = 'cons'; mode.options[1].value = 'mats';
    try { mode.value = localStorage.getItem(MK) === 'mats' ? 'mats' : 'cons' } catch (e) {}
    mode.setAttribute('aria-label', 'Qué comprar');
    const render = () => {
      const got = ids.filter(id => want[id] > 0), lines = new Map(), mats = mode.value === 'mats';
      const add = (nm, n, p) => { const x = lines.get(nm) || [0, p]; x[0] += n; lines.set(nm, x); };
      let raw = 0;
      const swap = [];
      for (const id of got) {
        const [i, p] = buy(id), alt = mats && !PRICES?.r?.[i] && cons.items[i]?.craft, r = mats && PRICES?.r?.[alt || i];  // sin receta: la de su equivalente (craft)
        if (r && alt) swap.push(`${cons.items[i].name} → ${cons.items[alt]?.name}`);
        if (!r) { add(cons.items[i]?.name || '', want[id], p); if (mats) raw++; continue; }
        const crafts = Math.ceil(want[id] / r[0]);
        for (const [g, n] of r[1]) add(PRICES.n[g][0], crafts * n, PRICES.n[g][1]);
      }
      const listName = name.value.replace(/[\^"]/g, '') + (mats ? ' · mats' : '');
      text.value = got.length ? [listName, ...[...lines].map(([nm, [n]]) => shopTerm(nm, n))].join('^') : '';
      const sum = [...lines.values()].reduce((a, [n, p]) => a + (p || 0) * n, 0);
      total.textContent = !got.length ? 'Pon cuántos quieres de cada uno en su casilla.' :
        `${lines.size} ${mats ? 'materiales' : 'consumibles'}${sum ? ' · unos ' + gold(sum) + ' a precio de AH' : ''}` +
        (raw ? ` · ${raw} sin receta, se compra${raw > 1 ? 'n' : ''} hecho${raw > 1 ? 's' : ''}` : '') +
        (swap.length ? ` · Con la receta de su equivalente: ${swap.join(', ')}` : '');
      try { localStorage.setItem(key, JSON.stringify(want)); localStorage.setItem(MK, mode.value) } catch (e) {}
    };
    for (const row of root.querySelectorAll('.cr')) {
      const id = row.querySelector(':scope > a[href*="item="]')?.href.match(/item=(\d+)/)?.[1];
      if (!id || !cons.items[id] || !buy(id)) continue;
      ids.push(id);
      const q = el('input', 'cq');
      Object.assign(q, {type: 'number', min: 0, step: 1, inputMode: 'numeric', placeholder: '0', value: want[id] || ''});
      q.setAttribute('aria-label', 'Cuántos comprar de ' + cons.items[id].name);
      q.oninput = () => { want[id] = Math.max(0, Math.floor(+q.value) || 0); render(); };
      row.append(q);
      const box = row.closest('.calts');  // una opción plegada con cantidad: se despliega para que se vea qué se compra
      if (want[id] > 0 && box?.hidden) { box.hidden = false; box.previousElementSibling?.querySelector('.cmore')?.setAttribute('aria-expanded', 'true'); }
    }
    if (!ids.length) return;
    name.oninput = mode.onchange = render;
    copy.type = 'button';
    copy.onclick = () => { text.select(); navigator.clipboard?.writeText(text.value).then(() => { copy.textContent = 'Copiado'; setTimeout(() => copy.textContent = 'Copiar', 1500) }, () => {}) };
    const clear = el('button', 'cmore', 'Vaciar');
    clear.type = 'button';
    clear.onclick = () => { want = {}; root.querySelectorAll('.cr .cq').forEach(q => q.value = ''); render(); };
    const aside = el('aside', 'cshop', el('h3', '', 'Lista para Auctionator'), el('label', 'muted', 'Nombre de la lista', name), el('label', 'muted', 'Comprar', mode), text,
      el('div', 'cshb', copy, clear), total, el('p', 'muted', 'En el juego: Auctionator → Shopping → Import, pega el texto y busca la lista. Los jujus se compran como su E\'ko (la misión da uno por cada uno).'));
    const main = el('div', 'cmain', ...root.childNodes);
    root.replaceChildren(el('div', 'cwrap', main, aside));
    render();
  }

  // ---- talentos. Textos y números: talents.json (importar_talentos.py en el bot)
  let TAL = null;
  const CELL = 52, esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const loadTalents = () => fetch('talents.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => TAL = d);
  // Los de las clases de healer están en talicons.webp; los demás, en wowhead
  const talIcon = (x, s) => x.i === undefined ? icon(x.ic) :
    `background-image:url(talicons.webp);background-size:${16 * s}px auto;background-position:-${x.i % 16 * s}px -${Math.floor(x.i / 16) * s}px`;
  // Lo que publica el bot ({points: {talento: puntos}, time, source}) como {pts: {nombre: puntos}, note}. Cada talento se reconoce
  // por su número en los logs (e…) o por su hechizo, como lo da el addon (s…)
  function talents(cls, tree) {
    if (!tree || !TAL?.[cls]) return null;
    const pts = {}, all = Object.values(tree.points).reduce((a, b) => a + b, 0);
    let seen = 0;
    for (const x of TAL[cls].flatMap(t => t.t)) {
      const n = Math.min(x.m, tree.points['e' + x.e] || tree.points['s' + x.sp] || 0);
      if (n) pts[x.n] = n;
      seen += n;
    }
    if (!seen) return null;
    const from = tree.source === 'log' ? 'De su log del ' : 'Del addon, ';
    return {pts, note: from + fecha(tree.time * 1000) + (seen < all ? ` · Faltan ${all - seen} puntos que la web aún no conoce` : '')};
  }
  function treeHTML(cls, ti, P) {
    const t = TAL[cls][ti], pts = t.t.reduce((a, x) => a + (P[x.n] || 0), 0);
    const arrows = t.a.map(a => {
      const to = t.t.find(x => a.d === 'd' ? x.c === a.c && x.r === a.r + a.s : x.r === a.r && x.c === a.c + a.s), on = to && P[to.n] > 0 ? ' on' : '';
      const x = a.c * CELL, y = a.r * CELL, len = a.s * CELL - 44;
      return a.d === 'd' ? `<i class="ar d${on}" style="left:${x + 19}px;top:${y + 42}px;height:${len}px"></i>` :
        `<i class="ar r${on}" style="left:${x + 42}px;top:${y + 19}px;width:${len}px"></i>`;
    }).join('');
    const cells = t.t.map((x, k) => {
      const p = P[x.n] || 0;
      return `<div class="tn${p ? ' on' : ''}${p === x.m ? ' mx' : ''}" style="left:${x.c * CELL}px;top:${x.r * CELL}px" data-tal="${cls}|${ti}|${k}|${p}" tabindex="0" aria-label="${esc(x.n)} ${p}/${x.m}"><span class="ti" style="${talIcon(x, 36)}"></span><b>${p}/${x.m}</b></div>`;
    }).join('');
    const bg = t.bg === undefined ? `background-image:url(${esc(t.img)});background-size:cover` : `background-image:url(talbg.webp);background-position:${t.bg / 11 * 100}% 0`;
    return `<div class="tt3"><div class="th"><span>${esc(t.name)}</span><b>${pts}</b></div><div class="tg" style="${bg}">${arrows}${cells}</div></div>`;
  }
  // p: {name, cls, talents: {pts, name, note, link}}
  function talHTML(p, isBis) {
    const T = p.talents, box = (title, body) => `<section class="tal" style="--c:${CL[p.cls][1]}"><h3>${title}</h3>${body}</section>`;
    if (!T || !TAL) return box('Talentos', `<p class="empty">Aún no tenemos los talentos de ${esc(p.name)}. Salen de su próximo log o del código del addon.</p>`);
    const P = T.pts || {}, spent = TAL[p.cls].map(t => t.t.reduce((a, x) => a + (P[x.n] || 0), 0));
    return box(`${isBis ? 'Talentos BIS' : 'Talentos'} · ${spent.join('/')}${T.name ? ` · <span class="muted">${esc(T.name)}</span>` : ''}`,
      `<div class="trees3">${[0, 1, 2].map(i => treeHTML(p.cls, i, P)).join('')}</div>${T.note ? `<p class="empty">${esc(T.note)} · Pasa el ratón por cada talento para ver qué hace.${T.link ? ` <a href="${esc(T.link)}" target="_blank" rel="noopener">Abrir en la calculadora de Wowhead →</a>` : ''}</p>` : ''}`);
  }
  function talTip(key) {
    const [cls, ti, k, p] = key.split('|'), x = TAL[cls][+ti].t[+k], r = +p;
    return `<span class="tic" style="${talIcon(x, 52)}"></span><div class="nm" style="color:#fff">${esc(x.n)}</div><div class="d">Rank ${r}/${x.m}</div>` +
      (r > 0 ? `<div class="y" style="margin-top:4px">${esc(x.d[r - 1])}</div>` : '') +
      (r < x.m ? `${r > 0 ? '<hr><div class="d">Siguiente rango:</div>' : ''}<div class="${r > 0 ? 'g' : 'y'}" style="margin-top:4px">${esc(x.d[r])}</div>` : '') +
      `<hr><div class="d" style="font-size:11.5px">${esc(TAL[cls][+ti].name)} · fila ${x.r + 1}</div>`;
  }
  // Su tooltip, en #tt: al pasar el ratón, con el teclado o al tocar
  function tip(e) {
    const n = e.target.closest?.('[data-tal]'), tt = document.getElementById('tt');
    if (!tt) return;
    if (!n) {
      if (tt.dataset.on) tt.style.display = tt.dataset.on = '';
      return;
    }
    tt.innerHTML = talTip(n.dataset.tal);
    tt.style.display = 'block';
    tt.dataset.on = 1;
    const r = n.getBoundingClientRect(), w = tt.offsetWidth, h = tt.offsetHeight, wide = innerWidth > 700;
    tt.style.left = Math.max(8, Math.min(wide ? r.right + 70 : r.left, innerWidth - w - 8)) + 'px';
    const y = wide ? r.top : r.bottom + 12 + h > innerHeight ? r.top - h - 8 : r.bottom + 12;
    tt.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
  }
  if (typeof document !== 'undefined' && document.addEventListener) for (const e of ['mouseover', 'focusin', 'focusout']) document.addEventListener(e, e === 'focusout' ? () => tip({target: {}}) : tip);

  // Cuándo y con qué versión se simuló. Los de antes del 2026-12-15 no guardan la hora
  const simAt = s => {
    const d = s.at && new Date(s.at * 1000);
    return (d ? d.toLocaleDateString('es-ES') + ' a las ' + d.toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'}) : s.date.split('-').reverse().join('/'))
      + (s.version ? ' con WoWSims ' + s.version : '');
  };

  // un set dormido no se simula (activo.py del bot, 2026-12-21): se despierta solo
  const DORMIDO = 'Sin simular: se activa al apuntarse a una raid, salir en un log de raid o subir su equipo.';
  // Copia las listas BIS de una spec en el formato del addon de Bladorz (/ng › Gestión › Listas BiS): addon/<Clase>-<Spec>.json, del bot
  function addonCopy(spec) {
    const b = el('button', 'chip', 'Copiar para el addon'), back = () => { b.textContent = 'Copiar para el addon'; };
    b.type = 'button';
    b.title = `Las listas de ${spec} para pegar en el addon: /ng › Gestión › Listas BiS`;
    b.onclick = async () => {
      try {
        const r = await fetch(`addon/${spec.replace(/ /g, '-')}.json`, {cache: 'no-cache'});
        if (!r.ok) throw r.status;
        await navigator.clipboard.writeText(await r.text());
        b.textContent = 'Copiado: pégalo en el addon';
      } catch (e) { b.textContent = 'No se ha podido copiar'; }
      setTimeout(back, 3000);
    };
    return b;
  }
  return {addonCopy, DORMIDO, from, simAt, whIcon, profileHref, consView, addNotes, loadPrices, addPrices, addShop, shopTerm, gold, loadSets, setOf, setsOf, setStats, addSets, loadTalents, talIcon, talents, talHTML, SLOTS, CL, el, link, html, icon, chip, chips, options, fecha, same, short, label, people, sheet, roster};
})();
