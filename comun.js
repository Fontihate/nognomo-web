// Lo que es igual en Healers, Tanks y DPS: resumen, botones de jugador y ficha. Un cambio aquí vale para todos.
// Cada página solo dice cómo se valora un set (rate), cómo se ve una pieza (slot) y qué va en el centro (mid).
const Comun = (() => {
  const SLOTS = ['Head', 'Neck', 'Shoulders', 'Back', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet', 'Ring 1', 'Ring 2',
    'Trinket 1', 'Trinket 2', 'Main Hand', 'Off Hand', 'Ranged'];
  const CL = {druid: ['Druid', '#FF7C0A', '#000'], hunter: ['Hunter', '#AAD372', '#000'], mage: ['Mage', '#3FC7EB', '#000'],
    paladin: ['Paladin', '#F48CBA', '#000'], priest: ['Priest', '#FFFFFF', '#000'], rogue: ['Rogue', '#FFF468', '#000'],
    shaman: ['Shaman', '#0070DD', '#fff'], warlock: ['Warlock', '#8788EE', '#000'], warrior: ['Warrior', '#C69B6D', '#000']};
  // El id del degradado (sg) cambia con la clase: con uno repetido, el navegador usa el color del primero
  const SIL = '<svg class="sil" viewBox="0 0 120 160" aria-hidden="true"><defs><radialGradient id="sg" cx="50%" cy="35%" r="60%"><stop offset="0" stop-color="var(--c)" stop-opacity=".35"/><stop offset="1" stop-color="var(--c)" stop-opacity="0"/></radialGradient></defs><ellipse cx="60" cy="70" rx="58" ry="78" fill="url(#sg)"/><circle cx="60" cy="30" r="15" fill="#1b2232" stroke="var(--c)" stroke-opacity=".5"/><path d="M33 58q27-14 54 0l8 46-12 3-3 50H40l-3-50-12-3z" fill="#1b2232" stroke="var(--c)" stroke-opacity=".5"/><path d="M25 104l-7 30M95 104l7 30" stroke="var(--c)" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/></svg>';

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
  // Última vez que cambió el set, en hora de España
  const fecha = iso => new Date(iso).toLocaleString('es-ES', {timeZone: 'Europe/Madrid', day: 'numeric', month: 'short',
    year: 'numeric', hour: '2-digit', minute: '2-digit'});

  const same = (a, b) => a.class === b.class && a.spec === b.spec, short = x => x.spec.replace(/^\w+ /, '');
  // La etiqueta solo sale si el personaje tiene varios sets de esa spec
  const label = (s, sets) => short(s) + (sets.filter(y => y.character === s.character && same(s, y)).length > 1 ? ' · ' + s.tag : '');
  const people = L => new Set(L.map(s => s.character)).size;
  const count = n => n + (n === 1 ? ' jugador' : ' jugadores');

  // El equipo alrededor de la silueta, de un jugador o de una lista BIS
  function sheet(cls, title, sub, slot, ...mid) {
    const col = (c, L) => el('div', c, ...L.map(slot).filter(Boolean));
    const p = el('div', 'gp', col('col l', SLOTS.slice(0, 6)),
      el('div', 'mid', el('h2', '', title), el('div', 'sub2', ...sub), ...html(SIL.replaceAll('sg', 'sg-' + cls)), ...mid),
      col('col r', SLOTS.slice(6, 14)), col('wpn', SLOTS.slice(14)));
    p.style.setProperty('--c', CL[cls][1]);
    return p;
  }

  // Resumen de «Todos»: un bloque por clase, por spec y de mejor a peor
  function dash(sets, o) {
    const rows = sets.map(s => ({s, ...o.rate(s)})), rated = rows.filter(r => r.p !== null);
    const kpi = (n, text) => el('div', 'kpi', el('b', '', n), el('span', '', text));
    const row = ({s, p, n, unit, bare}) => {
      const fill = el('i', '');
      fill.style.width = Math.min(100, p * 100) + '%';
      const b = el('button', 'pl', el('span', '', el('b', '', s.character), ' ', el('small', '', label(s, sets))),
        el('span', 'n', n, ' ', el('small', '', unit)), el('span', 'pb', fill),
        ...(bare ? [el('small', '', ''), el('span', 'miss', bare + ' sin encantar')] : []));
      b.onclick = () => {
        o.pick(s.class, s.id);
        scrollTo(0, 0);
        o.box.roster.querySelector('.on')?.focus({preventScroll: true});
      };
      return b;
    };
    const block = c => {
      const L = rows.filter(r => r.s.class === c).sort((a, b) => a.s.spec.localeCompare(b.s.spec) || b.p - a.p);
      const d = el('section', 'cls', el('h2', '', CL[c][0], el('small', '', count(people(L.map(r => r.s))))), ...L.map(row));
      d.style.setProperty('--c', CL[c][1]);
      return d;
    };
    return [el('div', 'kpis', kpi(people(sets), 'jugadores'),
      kpi(rated.length ? Math.round(rated.reduce((a, r) => a + r.p, 0) / rated.length * 100) + '%' : '—', o.average),
      kpi(rows.reduce((a, r) => a + r.bare, 0), 'piezas sin encantar')),
    el('div', 'dash', ...o.classes.filter(c => rows.some(r => r.s.class === c)).map(block))];
  }

  // Pestaña Roster entera. o: {sets, classes, cls ('' = todas), id, box: {lead, classes, roster, panel, legend}, pick(clase, set),
  // average, rate(set) → {p: 0 a 1 o null, n, unit, bare}, slot(set, hueco), mid(set), tools(set), after(set)}
  function roster(o) {
    const sets = o.sets.filter(s => !o.cls || s.class === o.cls), all = !o.cls && sets.length > 0;
    const s = all ? null : sets.find(x => x.id === o.id) || sets[0];
    o.box.lead.textContent = o.cls ? 'Elige un jugador para ver su equipo como en el gear planner de Wowhead. Pasa el ratón por cada pieza para ver el tooltip.' :
      'Resumen por clase. Pulsa un jugador para ver su equipo, o una clase para ver solo la suya.';
    o.box.legend.hidden = all;
    o.box.classes.replaceChildren(chip('Todos', '', !o.cls, '', () => o.pick('', null)),
      ...o.classes.map(c => chip(CL[c][0], '', o.cls === c, c, () => o.pick(c, null))), ...(o.tools?.(s) || []));
    o.box.roster.replaceChildren(...(all ? [] : sets.map(x => chip(x.character, label(x, sets), x === s, x.class, () => o.pick(o.cls, x.id)))));
    o.box.panel.replaceChildren(...(all ? dash(sets, o) : !s ? [el('p', 'muted', 'Nadie ha subido todavía un set de este tipo.')] :
      [sheet(s.class, s.character, [`${s.spec} · ${s.tag}`, el('br'), 'Actualizado: ' + fecha(s.updated)], n => o.slot(s, n), ...o.mid(s),
        ...(s.wowhead ? [link(s.wowhead, 'Abrir en el gear planner de Wowhead →')] : []), link(s.url, 'Set original →')),
      ...(o.after?.(s) || [])]));
  }
  return {SLOTS, CL, el, link, html, icon, chip, fecha, same, short, people, sheet, roster};
})();
