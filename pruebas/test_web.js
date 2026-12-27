// Prueba de la web en un navegador de verdad. Se lanza con pruebas/probar_web.sh [carpeta de la web]
const {chromium} = require('playwright-core'), http = require('http'), fs = require('fs'), path = require('path');
const assert = require('assert');
const TYPE = {html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp'};
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  fs.readFile(path.join('/web', path.normalize(p)), (e, b) => {
    r.writeHead(e ? 404 : 200, {'Content-Type': TYPE[p.split('.').pop()] || 'text/plain'});
    r.end(b);
  });
}).listen(8000);
const N = 'http://localhost:8000/', sets = JSON.parse(fs.readFileSync('/web/players.json')).sets;
// Los precios de la subasta cambian cada hora: lo que miran las pruebas va fijo, el resto es el del día
const prices = JSON.parse(fs.readFileSync('/web/precios.json'));
Object.assign(prices.p, {13510: [400000, 430000], 12820: [15000, null], 246948: [20000, 32000], 12431: [25000, null],
  250335: [12000, 14000], 13445: [3000, 4000], 250329: [18000, 22000]});
Object.assign(prices.r, {13510: [1, [[8846, 30], [13423, 10], [13468, 1], [8925, 1]]], 246948: [1, [[3819, 4], [8846, 2], [3372, 1]]]});
Object.assign(prices.n, {8846: ['Gromsblood', 9500], 13423: ['Stonescale Oil', 150], 13468: ['Black Lotus', 140000],
  8925: ['Crystal Vial', 470], 3819: ['Wintersbite', 3350], 3372: ['Leaded Vial', 56]});

(async () => {
  const browser = await chromium.launch(), errors = [];
  // Cada página en un contexto nuevo: como si la abriera otra persona
  const open = async (url, offline) => {
    const c = await browser.newContext({viewport: {width: 390, height: 844}}), p = await c.newPage();
    c.setDefaultTimeout(8000);
    p.on('pageerror', e => errors.push(url + ': ' + e.message));
    await p.route(u => !u.href.startsWith(N), r => r.abort());
    if (offline) await p.route('**/players.json', r => r.abort());
    await p.route('**/precios.json', r => r.fulfill({json: prices}));
    await p.goto(url.startsWith('http') ? url : N + url);
    return p;
  };
  const text = (p, s) => p.locator(s).first().textContent();

  // Los tres roles, igual: resumen, ficha, enlace que se puede compartir y «atrás»
  for (const [role, url, panel, classes] of [['healer', '#healers-guild', '#players', '#gbar'],
    ['tank', 'roles.html#tank', '#panel', '#classes'], ['dps', 'roles.html#dps', '#panel', '#classes']]) {
    const p = await open(url), title = panel + ' .mid h2';
    await p.waitForSelector(panel + ' .pl');
    assert.equal(await p.locator(panel + ' .pl').count(), new Set(sets.filter(s => s.role === role).map(s => s.character)).size, role + ': una fila por jugador');
    const all = await text(p, panel + ' .dash');
    if (role === 'healer') assert.match(all, /\d por cambiar( · \d+ sin encantar)?/, role);
    else { // la fase, sin recuento de piezas ni cifras (Andrés, 2026-12-16)
      assert.match(all, /Preparándose|Puede ir a raid|Listo para raid/, role);
      assert.deepEqual((await p.locator(panel + ' .pl .n').allTextContents()).filter(x => /\d/.test(x)), [], role + ': sin 15/16 ni porcentajes');
      assert.equal(+await text(p, panel + ' .kpi >> nth=1 >> b'), await p.locator(panel + ' .pl span.f2').count(), role + ': cuántos listos'); // span: el segundo set de un paladín va en <small> y no es otro jugador
      const phases = await p.locator(panel + ' .cls').evaluateAll(L => L.map(c => [...c.querySelectorAll('.pl span.n')].map(x => +x.className.match(/f(-?\d)/)[1])));
      for (const x of phases) assert.deepEqual(x, [...x].sort((a, b) => b - a), role + ': los listos, primero');
    }
    const row = p.locator(panel + ' .pl').last(), name = await row.locator('b').first().textContent();
    await row.click(); // abre su perfil; la ficha de antes sigue en su dirección
    await p.waitForURL(/perfil\.html\?pj=.*#\d+$/);
    await p.locator('#panel .roster').waitFor();
    assert.equal(await text(p, '#title'), name, role);
    const id = +new URL(p.url()).hash.slice(1);
    await p.goto(N + (role === 'healer' ? '#healers-guild/' + id : `roles.html?set=${id}#${role}`));
    assert.equal(await text(p, title), name, role);
    assert.match(await text(p, panel + ' .sub2'), /^\S.*Actualizado: \d/, role);
    assert(await p.locator(panel + ' .slot').count() >= 16, role);
    // Móvil: la ficha empieza en la primera mitad de la pantalla, y los jugadores van en un desplegable
    assert((await p.locator(panel + ' .gp').boundingBox()).y < 422, role + ': la ficha empieza muy abajo');
    const who = p.locator('#roster:visible select, .people:visible select').first();
    if (await who.locator('option').count() > 1) {
      const other = await who.locator('option:not(:checked)').first().getAttribute('value'), mine = await who.inputValue();
      await who.selectOption(other);
      await p.waitForURL(new RegExp('perfil\\.html.*#' + other + '$'));
      await p.locator('#panel .roster').waitFor();
      assert.equal(await text(p, '#title'), sets.find(s => s.id === +other).character, role);
      await p.goBack();
      await p.waitForFunction(v => [...document.querySelectorAll('.people select')].some(x => x.value === v), mine);
    }
    // Qué le falta: los mismos huecos que los puntos, y «Solo lo que falta» esconde el resto
    const bad = await p.locator(panel + ' .slot:has(.d-bad) .sl').allTextContents(), todo = await text(p, panel + ' .todo');
    assert(bad.length ? todo.includes('Por cambiar: ' + bad.join(', ')) : !todo.includes('Por cambiar'), role + ': ' + todo);
    const only = p.locator(panel + ' .todo .chip'), left = await p.locator(panel + ' .slot:has(.d-bad,.miss)').count();
    assert.equal(await only.count(), left ? 1 : 0, role);
    if (left) {
      await only.click();
      assert.equal(await p.locator(panel + ' .slot:visible').count(), left, role);
      await only.click();
      assert(await p.locator(panel + ' .slot:visible').count() >= 16, role);
    }
    const sub = await text(p, panel + ' .sub2'), shared = await open(p.url());
    await shared.waitForSelector(title);
    assert.deepEqual([await text(shared, title), await text(shared, panel + ' .sub2')], [name, sub], role + ': compartir ficha');
    await p.goto(N + url); // el resumen (antes, «atrás»: ahora atrás queda el perfil)
    await p.waitForSelector(panel + ' .dash');
    await p.locator(classes + ' .chip').nth(1).click();
    // una clase: solo su tarjeta, como en «Todos», sin ficha; de ahí se va al perfil (Andrés, 2026-12-13)
    await p.waitForFunction(s => document.querySelectorAll(s + ' .dash .cls, ' + s + ' section.cls').length === 1, panel);
    assert.equal(await p.locator(panel + ' .gp').count(), 0, role + ': con una clase no sale la ficha de antes');
    const first = await p.locator(panel).textContent(), shared2 = await open(p.url());
    await shared2.waitForSelector(classes + ' .chip.on');
    await shared2.waitForFunction(([s, t]) => document.querySelector(s).textContent === t, [panel, first]);
    await p.locator(panel + ' .pl').nth(1 % await p.locator(panel + ' .pl').count()).click();  // el segundo también va a su perfil
    await p.waitForURL(/perfil\.html\?pj=.*#\d+$/);
    await p.goBack();
    await p.waitForSelector(panel + ' .pl');
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(wide <= 0, role + ': no cabe en el móvil');
  }
  // Cambiar de pestaña no arrastra el set en la dirección
  const tank = sets.find(s => s.role === 'tank'), t = await open(`roles.html?set=${tank.id}#tank`);
  await t.waitForSelector('#panel .gp');
  await t.locator('#tBis').click();
  await t.waitForURL(u => u.hash === '#tank-bis' && !u.search.includes('set='));
  await t.goBack();
  await t.waitForURL(u => u.search === '?set=' + tank.id);
  assert.equal(await text(t, '#panel .mid h2'), tank.character);

  // Mejoras de WoWSims: salen en la ficha, y no si el set ha cambiado desde que se simuló
  const sims = JSON.parse(fs.readFileSync('/web/sims.json'));
  for (const role of ['tank', 'dps']) {
    // como join() de fichas.js: mismo enlace y misma clave, y no dormido (si no, la web no la enseña)
    const done = sets.find(s => s.role === role && !s.dormido && sims[s.id]?.url === s.url && (sims[s.id].key || '') === (s.key || '') && sims[s.id].best.some(r => (r.dps ?? r.tps - r.dtps) > 2));
    const u = await open(`roles.html?set=${done.id}#${role}`);
    await u.locator('#panel .sims > summary').click();
    assert.match(await text(u, '#panel .best'), role === 'dps' ? /\+\d+,\d % DPS/ : /amenaza · .*daño recibido/, role);
    assert.match(await text(u, '#panel .sims'), /detalle de WoWSims[^]*(Lista|Lo lleva): \S/, role);
    assert.equal(await u.locator('#panel .sims thead').first().locator('th').count(), role === 'dps' ? 3 : 4);
    const alt = u.locator('#panel .sims details.alt'); // las alternativas, plegadas y solo en tanks
    if (role === 'dps') assert.equal(await alt.count(), 0);
    if (await alt.count()) {
      assert.equal(await alt.locator('table').isVisible(), false);
      await alt.locator('summary').click();
      assert(await alt.locator('table').isVisible());
    }
    assert(await u.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mejoras: no cabe en el móvil');
    await u.route('**/sims.json', r => r.fulfill({json: {...sims, [done.id]: {...sims[done.id], url: 'otro'}}}));
    await u.reload();
    await u.waitForSelector('#panel .gp');
    assert.equal(await u.locator('#panel .sims').count(), 0);
    assert.match(await text(u, '#panel .best'), /Aún sin simular/);
  }

  // Consumibles: la nota es un icono y el texto sale al enfocarlo (o al pasar el ratón)
  const cn = await open('roles.html#dps-cons');
  const note = cn.locator('#panel .cr .cx').first();
  await note.waitFor();
  assert.equal(await note.locator('.stbox').isVisible(), false);
  await note.focus();
  assert(await note.locator('.stbox').isVisible());
  assert.match(await note.getAttribute('aria-label'), /^Nota: \S/);
  // Lista para Auctionator: la cantidad en la fila y el texto para importar al lado; el juju, como su E'ko
  const q = cn.locator('#panel .cr .cq').first(), qName = await cn.locator('#panel .cr:has(.cq) > a[href*="item="]').first().textContent();
  await q.fill('3');
  assert.equal(await cn.locator('#panel .csht').inputValue(), 'NO GNOMO Warrior^"' + qName + '";;;;;;;;;;;#;;3');
  await cn.locator('#panel .cr:has(a[href$="item=12451"]) .cq').fill('5');
  assert.match(await cn.locator('#panel .csht').inputValue(), /\^"Winterfall E'ko";;;;;;;;;;;#;;5$/);
  await cn.reload();
  await cn.locator('#panel .csht').waitFor();
  assert.match(await cn.locator('#panel .csht').inputValue(), /;;3\^/);  // se guarda en el navegador
  // materiales en vez de consumibles: la receta de precios.json por cuántos; lo que no se craftea (el E'ko), tal cual
  await cn.locator('#panel select').selectOption('mats');
  const flask = prices.r['13510'];
  const mats = await cn.locator('#panel .csht').inputValue();
  assert(mats.startsWith('NO GNOMO Warrior · mats^'), mats);
  assert(mats.includes(`"${prices.n[flask[1][0][0]][0]}";;;;;;;;;;;#;;${3 * flask[1][0][1]}`), mats);
  assert(mats.includes(`"Winterfall E'ko";;;;;;;;;;;#;;5`), mats);
  await cn.locator('#panel .cmore[title*="Winterfall Firewater"]').click();  // Winterfall Firewater no se craftea: los materiales de la Distilled
  await cn.locator('#panel .cr:has(a[href$="item=12820"]) .cq').fill('4');
  const dist = prices.r['246948'], fw = await cn.locator('#panel .csht').inputValue();
  assert(fw.includes(`"${prices.n[dist[1][0][0]][0]}";;;;;;;;;;;#;;${Math.ceil(4 / dist[0]) * dist[1][0][1]}`), fw);
  assert.match(await cn.locator('#panel .cshop').textContent(), /Winterfall Firewater → Distilled Firewater/);
  await cn.locator('#panel .cr:has(a[href$="item=12820"]) .cq').fill('');
  await cn.locator('#panel select').selectOption('cons');
  const folded = cn.locator('#panel .calts .cq').first();  // una opción plegada (+N opciones): también se compra, y con cantidad se ve
  await cn.locator('#panel .cr:has(+ .calts .cq) .cmore').first().click();  // la primera con precio (los flasks de Hyjal aún no tienen)
  await folded.fill('2');
  await cn.reload();
  await cn.locator('#panel .csht').waitFor();
  assert(await cn.locator('#panel .calts .cq').first().isVisible());

  // Phalanx (pair): si Greater Fortitude + Greater Defense cuestan menos, salen esos dos y el Phalanx bajo el primero; si no, al revés
  const tk = await open('roles.html#tank-cons'), top = id => tk.locator(`#panel .cg > .cr:has(> a[href$="item=${id}"])`).count();
  await tk.waitForSelector('#panel .cr');
  const pr = id => Math.min(...prices.p[id].filter(Boolean)), cheap = pr('250335') + pr('13445') < pr('250329');
  assert.deepEqual([await top(250329), await top(250335), await top(13445)], cheap ? [0, 1, 1] : [1, 0, 0]);
  await tk.route('**/precios.json', r => r.fulfill({json: {...prices, p: {...prices.p, 250329: cheap ? [1, 1] : [1e7, 1e7]}}}));
  await tk.reload();
  await tk.waitForSelector('#panel .cr .cp');
  assert.deepEqual([await top(250329), await top(250335), await top(13445)], cheap ? [1, 0, 0] : [0, 1, 1]);

  // Consumibles de Healers: la misma lista y la misma vista que Tanks y DPS (consumibles.json y Comun.consView)
  const hc = await open('#healers-consumibles'), hl = JSON.parse(fs.readFileSync('/web/consumibles.json')).lists.find(l => l.role === 'healer');
  await hc.waitForSelector('#consL .cr');
  assert.equal(await hc.locator('#consL .cr').count(), hl.items.length);
  assert.equal(await hc.locator('#consL .cr .cx').count(), Object.keys(hl.notes).length);
  assert.equal(await hc.locator('#consL .cr .ic a').count(), hl.items.length);  // los iconos de Wowhead, como en Tanks y DPS
  // los que dan lo mismo o menos (under) o valen igual (opt), plegados bajo uno con «+N»
  const more = hc.locator('#consL .cmore').first(), alt = hc.locator('#consL .calts .cr').first();
  assert.equal(await alt.isVisible(), false);
  await more.click();
  assert(await alt.isVisible());
  assert.equal(await more.getAttribute('aria-expanded'), 'true');
  // Items de Healers: el valor en los tres escenarios, y se ordena por cualquiera
  await hc.goto(N + '#healers-items');
  await hc.waitForSelector('#iTab tbody tr');
  for (const t of ['2 min', '5 min', 'Speed Run']) assert.equal(await hc.locator('#iTab th.s', {hasText: t}).count(), 1, t);
  await hc.locator('#iTab th.s', {hasText: '2 min'}).click();
  const twoMin = (await hc.locator('#iTab tbody tr td:first-child').allTextContents()).map(x => Number(x.replace(/\./g, '').replace(',', '.')));
  assert.deepEqual(twoMin, [...twoMin].sort((a, b) => b - a));

  // Darkmoon Card: Blue Dragon no da stats: su efecto cuenta como Spirit (ITEMFX) y tiene puntos
  await hc.fill('#iQ', 'Blue Dragon');
  await hc.waitForFunction(() => document.querySelectorAll('#iTab tbody tr').length === 1);
  assert.ok(Number((await text(hc, '#iTab tbody tr td:first-child')).replace(',', '.')) > 0, 'Blue Dragon sin puntos');

  // Los ítems sin clase ni tipo de wowhead llevan los de WoWSims: unas placas de paladín no le salen a un priest
  await hc.locator('[data-ic=priest]').click();
  const wsOnly = Object.values(JSON.parse(fs.readFileSync('/web/site.json')).items).find(i => i.ic === -1 && i.cm === 2 && i.sub === 'Plate Armor');
  await hc.fill('#iQ', wsOnly.n);
  await hc.waitForFunction(() => !document.querySelector('#iTab tbody tr:not(.grp) a[data-item]'));
  await hc.locator('[data-ic=paladin]').click();
  await hc.waitForFunction(() => document.querySelector('#iTab tbody tr:not(.grp) a[data-item]'));

  // BIS de Healers: en cada escenario, las opciones de cada hueco van de más a menos puntos
  const bs = await open('#healers-bis');
  await bs.waitForSelector('#bisT tbody tr');
  for (const v of ['bis', 'items', 'pesos']) assert.match(await text(bs, `#v-healers-${v} .aviso`), /estimados[^]*WoWSims[^]*logs/, 'aviso en ' + v);
  // Copiar para el addon de Bladorz: el JSON de la spec, del bot (addon/<Clase>-<Spec>.json)
  for (const [pg, sel] of [[bs, '#bbar'], [await open('roles.html#dps-bis'), '#panel']]) {
    await pg.context().grantPermissions(['clipboard-read', 'clipboard-write'], {origin: N});
    await pg.locator(`${sel} button:has-text("Copiar para el addon")`).click();
    await pg.locator(`${sel} button:has-text("Copiado")`).waitFor();
    const got = JSON.parse(await pg.evaluate(() => navigator.clipboard.readText()));
    assert(got.bando === 'Horde' && got.listas.length && got.listas.every(l => ['raid', 'pre-raid'].includes(l.lista)), JSON.stringify(got).slice(0, 200));
  }
  // Los números medidos salen de healers.json (los rehace el bot cada noche)
  const hjs = JSON.parse(fs.readFileSync('/web/healers.json'));
  assert.ok((await text(bs, '#v-healers-bis .aviso')).includes(`de ${hjs.info.logs} logs de raid (${hjs.info.healers} healers)`));
  hjs.info.logs = 9; hjs.model.druid.x = 1999;
  const hj = await open('sets.html');
  await hj.route('**/healers.json', r => r.fulfill({json: hjs}));
  await hj.goto(N + '#healers-pesos');
  await hj.waitForFunction(() => /Druid 1999/.test(document.getElementById('fX').textContent));
  assert.match(await text(hj, '#v-healers-pesos .aviso'), /de 9 logs de raid/);
  for (const sc of ['m2', 'sp']) {
    await bs.selectOption('#bSc', sc);
    const rows = await bs.evaluate(() => [...document.querySelectorAll('#bisT tbody tr')].filter(r => !/^(Ring|Trinket) 2|Main Hand/.test(r.querySelector('th').textContent))
      .map(r => [...r.querySelectorAll('td .sv')].map(x => Number(x.textContent.replace(/\D/g, '')))));
    assert.ok(rows.length > 10 && rows.every(L => L.every((x, i) => !i || x <= L[i - 1])), sc + ': opciones sin ordenar ' + JSON.stringify(rows));
  }

  // Botín (oculto: nada lo enlaza, 2026-12-15): wishlists e historial (lo que publica botin.web(), sin prios); el filtro busca personaje y objeto
  const loot = JSON.parse(fs.readFileSync('/web/players.json')), [w1, w2, w3] = [...new Set(loot.sets.map(s => s.character))];
  loot.botin = {wish: {[w1]: {1: [[13209, 0, ''], [19019, 1, 'para tanquear']], 2: [[18348, 0, '']]}, [w2]: {1: [[11815, 0, '']]}},
    loot: [['2026-12-11 22:10:00', w3, 13209, 0, '', 'Hyjal'], ['2026-12-11 21:40:00', w1, 11815, 1, '', 'Onyxia'], ['2026-12-09 21:00:00', w2, 18348, 0, '', '']],
    names: {13209: 'Seal of the Dawn', 19019: 'Thunderfury', 18348: "Quel'Serrar", 11815: 'Hand of Justice'}};
  const bt = await open('sets.html');
  await bt.route('**/players.json', r => r.fulfill({json: loot}));
  await bt.goto(N + 'botin.html');
  await bt.waitForSelector('#wish details');
  assert.equal(await text(bt, '#count'), '2 wishlists · 3 objetos repartidos');
  assert.deepEqual(await bt.locator('#raids .chip').allTextContents(), ['Todas', 'Hyjal', 'Onyxia', 'Sin raid']); // por raid
  await bt.locator('#raids .chip', {hasText: 'Onyxia'}).click();
  assert.equal(await bt.locator('#loot tr').count(), 1);
  assert.match(await text(bt, '#loot'), /Onyxia.*Hand of Justice/);
  await bt.locator('#raids .chip', {hasText: 'Todas'}).click();
  await bt.locator('#wish summary').first().click();
  assert.match(await text(bt, '#wish .in2'), /Lista 1Seal of the DawnThunderfury · OS · para tanquearLista 2Quel'Serrar/);
  assert.match(await text(bt, '#loot'), /2026-12-11Hyjal.*Seal of the Dawn.*Hand of JusticeOS.*—/);
  await bt.fill('#f', 'hand of');
  assert.equal(await text(bt, '#count'), '1 wishlist · 1 objeto repartido');
  assert(await bt.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'botín: se sale de la pantalla en el móvil');
  assert.equal(await bt.locator('a[href*="botin"]').count(), 0);

  // Healers: un ítem que no está en icons.webp sale con el icono de wowhead
  const bot = JSON.parse(fs.readFileSync('/web/players.json')), healer = bot.sets.find(s => s.role === 'healer');
  healer.slots.Head = {...healer.slots.Head, id: 999999, name: 'Nuevo'};
  healer.alts = {}; healer.seen = [];  // sin más cascos suyos: si no, su mejor equipo podría elegir otro (Agrath, 2026-12-20)
  bot.items[999999] = {...Object.values(bot.items)[0], n: 'Nuevo', ic: -1, icon: 'inv_nuevo'};
  const fake = await open('sets.html');
  await fake.route('**/players.json', r => r.fulfill({json: bot}));
  await fake.goto(N + '#healers-guild/' + healer.id);
  await fake.waitForSelector('#players .slot');
  assert.match(await fake.locator('#players .slot .ic').first().getAttribute('style'), /large\/inv_nuevo\.jpg/);

  // Todos los sets
  const all = await open('sets.html');
  await all.waitForSelector('a.set');
  assert.equal(await all.locator('a.set').count(), sets.length);
  await all.locator('#set-' + tank.id).click();  // pulsar un jugador lleva a su perfil, en esa spec
  await all.waitForURL(new RegExp('perfil\\.html\\?pj=.*#' + tank.id + '$'));
  await all.locator('#panel .gp').waitFor();
  const before = await open('sets.html#set-' + tank.id);  // los enlaces de antes también
  await before.waitForURL(new RegExp('perfil\\.html\\?pj=.*#' + tank.id + '$'));

  // Móvil: el menú entero cabe, el calendario es la lista y en Items se ve quién lleva cada pieza
  const cal = await open('#calendario');
  await cal.waitForSelector('#calList > *');
  assert.equal(await cal.locator('#cal').isVisible(), false);
  for (const w of [390, 360]) {
    await cal.setViewportSize({width: w, height: 800});
    assert(await cal.evaluate(() => { const n = document.querySelector('nav.main'); return n.scrollWidth <= n.clientWidth; }), 'menú a ' + w);
  }
  await cal.setViewportSize({width: 1200, height: 800});
  assert(await cal.locator('#cal').isVisible());
  const it = await open('roles.html?class=mage#dps-items');
  await it.waitForSelector('.t.items td .wn:visible');
  assert(await it.evaluate(() => { const n = document.querySelector('#rows .scroll'); return n.scrollWidth <= n.clientWidth; }), 'Items no cabe');

  // Calendario: abierto, con el roster hecho, cerrado por hora y, sin datos de Raid-Helper, sin estado
  const ev = (id, x) => ({id, d: '2099-01-0' + id, t: '21:00', n: 'E' + id, k: 'raid10', asis: {}, ...x}), site = JSON.parse(fs.readFileSync('/web/players.json'));
  site.events = [ev('1', {closes: 4e9, roster: false}), ev('2', {closes: 4e9, roster: true}), ev('3', {closes: 5, roster: false}), ev('4', {}), ev('5', {d: '2020-01-01', closes: 5, roster: true})];
  await cal.route('**/players.json', r => r.fulfill({json: site}));
  await cal.reload();
  await cal.waitForSelector('#calList .est');
  const tags = [];
  for (const n of '12345') tags.push(await cal.locator(`#calList [data-ev="${n}"] .est`).allTextContents());
  assert.deepEqual(tags, [['Abierto'], ['🔒 Roster hecho'], ['🔒 Cerrado'], [], []]);

  // Healers: todos los talentos al máximo, y la capa BIS de paladín por delante en 2 y 5 minutos
  const hech = await open('#healers-hechizos');
  await hech.waitForSelector('#hT .pen');
  assert.match(await hech.locator('#hT').textContent(), /Rango 1 .*−90% por downrank/); // nunca se pierde más del 90 %
  await hech.locator('#hMax').click();
  assert(await hech.locator('#hinfo [data-ht]').evaluateAll(L => L.length > 1 && L.every(x => x.selectedIndex === x.options.length - 1)));
  // Lo medido en logs por wowsims (EV-0274), con 351 de healing y los talentos de Restoration: Rejuvenation 10, Tranquility 4 y Wild Growth 3
  const got = await hech.evaluate(() => {
    const T = {'Gift of Nature': 5, 'Improved Rejuvenation': 3, Genesis: 5, "Nature's Splendor": 1};
    const heal = (n, k, t) => rankOf(NG.spells.druid.find(s => s.n === n).r.find(r => r[0] === k), 351, smods('druid', t, n, 300)).heal;
    return [heal('Rejuvenation', 10, T) / 5, heal('Tranquility', 4, T) / 5, heal('Wild Growth', 3, T) / 7, heal('Rejuvenation', 1, {...T, Bloom: 1}) - heal('Rejuvenation', 1, T)];
  });
  [321.71, 339.4, (97 + .066 * 351) * 1.21, 300].forEach((x, i) => assert(Math.abs(got[i] - x) < .2, `medido ${x}, calculadora ${got[i]}`));
  // Críticos, Riptide, Mental Agility y el rango más barato que cubre la vida que falta
  const calc = await hech.evaluate(() => {
    const r = (c, n, t, crit) => rankOf(NG.spells[c].find(s => s.n === n).r.at(-1), 500, smods(c, t, n, 300), crit), q = (a, b, k) => a[k] / b[k];
    const R = [{heal: 500, mn: 50, hpm: 10, hps: 1}, {heal: 1000, mn: 120, hpm: 8, hps: 2}, {heal: 1500, mn: 200, hpm: 7, hps: 3}];
    return [q(r('druid', 'Regrowth', {'Improved Regrowth': 5}, 10), r('druid', 'Regrowth', {}, 0), 'hpm'), q(r('paladin', 'Holy Light', {'Holy Power': 5}, 20), r('paladin', 'Holy Light', {}, 0), 'hps'),
      q(r('shaman', 'Chain Heal', {riptide: true}, 0), r('shaman', 'Chain Heal', {}, 0), 'heal'), q(r('priest', 'Renew', {'Mental Agility': 3}, 0), r('priest', 'Renew', {}, 0), 'mn'), pickRanks(R, 900).fit.mn, pickRanks(R, 2000).fit === undefined];
  });
  [1.3, 1.15, 1.5, .9, 120].forEach((x, i) => assert(Math.abs(calc[i] - x) < 1e-9, `esperado ${x}, sale ${calc[i]}`));
  assert(calc[5]);
  // Parche del 14-12: Purification −0,5 s en Chain Heal, Tidal Focus −10 % de maná, Soul Warding −60 % en el escudo
  const patch = await hech.evaluate(() => [smods('shaman', {Purification: 5, 'Tidal Focus': 5}, 'Chain Heal', 300), smods('priest', {'Soul Warding': 1}, 'Power Word: Shield', 300)]);
  assert.deepEqual([patch[0].faster, patch[0].less, patch[1].less], [.5, 10, 60]);
  // Elegir un jugador pone su healing y sus talentos; si se toca algo, ya no es él
  const heal0 = await hech.locator('#hH').inputValue(), who1 = await hech.locator('#hP option').nth(1).getAttribute('value');
  await hech.locator('#hP').selectOption(who1);
  assert.notEqual(await hech.locator('#hH').inputValue(), heal0);
  assert.equal(await hech.locator('#hP').inputValue(), who1);
  await hech.locator('#hN').fill('99999');
  await hech.locator('#hN').blur();
  assert.equal(await hech.locator('#hP').inputValue(), who1); // la vida que falta no es del jugador
  assert.match(await hech.locator('#hAll').textContent(), /Para curar 99999.*No llega/);
  await hech.locator('#hMax').click();
  assert.equal(await hech.locator('#hP').inputValue(), '');
  assert(await hech.locator('#hAll').evaluate(t => t.scrollWidth <= t.parentElement.clientWidth), 'la tabla de hechizos no cabe en el móvil');
  assert(await hech.locator('#hT').evaluate(t => t.scrollWidth <= t.parentElement.clientWidth), 'la tabla de rangos no cabe en el móvil');
  const items = await open('#healers-items');
  const old = {m2: [1, 9, 2.3, 12.1, 33.1, 2, 12.4], m5: [1, 6.9, 4.2, 22.5, 33.1, 2, 6.7], sp: [1, 3, 9.3, 25.6, 33.1, 2, 9.8]};
  const first = {};
  for (const saved of [false, true]) { // con los pesos antiguos guardados en el navegador, lo mismo que sin ellos
    if (saved) {
      await items.evaluate(o => localStorage.setItem('nognomo_web_pesos_v1', JSON.stringify({druid: o, shaman: o, paladin: o, priest: o})), old);
      await items.reload();
    }
    await items.locator('[data-ic=paladin]').click();
    await items.locator('#iSlot').selectOption('Back');
    for (const time of ['m2', 'm5']) {
      await items.locator('#iSc').selectOption(time);
      const top = await text(items, '#iTab tbody tr:not(.grp)');
      if (saved) assert.equal(top, first[time], time); else first[time] = top;
      assert.match(await items.locator('#iTab tbody').textContent(), /Hide of the Wild/, time);
    }
  }

  // Healers con piezas vistas en sus logs: va equipada la de más puntos y las demás salen al tocar
  const IT = {...JSON.parse(fs.readFileSync('/web/players.json')).items}, opt = JSON.parse(fs.readFileSync('/web/players.json'));
  const me = opt.sets.find(s => s.role === 'healer' && s.class === 'priest' && s.wowhead), mk = (id, n, sl, heal) => {
    opt.items[id] = {...Object.values(IT)[0], n, sl, v: [heal, 0, 0, 0, 0, 0], ic: -1, icon: 'x'};
    return {id, name: n, enchant_id: null, enchant: null};
  };
  Object.assign(me.slots, {Back: mk(900001, 'Capa mala', 'Back', 1), Neck: mk(900002, 'Cuello bueno', 'Neck', 900), 'Ring 1': mk(900003, 'Anillo medio', 'Finger', 50),
    'Ring 2': mk(900004, 'Anillo malo', 'Finger', 1), 'Main Hand': mk(900005, 'Maza', 'Main Hand', 50), 'Off Hand': mk(900006, 'Libro', 'Held In Off-hand', 60)});
  me.alts = {Back: [mk(900007, 'Capa buena', 'Back', 900)], Neck: [mk(900008, 'Cuello malo', 'Neck', 1)], 'Ring 2': [mk(900009, 'Anillo bueno', 'Finger', 90)],
    'Main Hand': [mk(900010, 'Vara', 'Two-Hand', 100)]};
  me.log = 'PztRhXLj2NxKBdZg';
  const bag = await open('sets.html');
  await bag.route('**/players.json', r => r.fulfill({json: opt}));
  await bag.goto(N + '#healers-guild/' + me.id);
  await bag.waitForSelector('#players .alts');
  const at = async n => (await bag.locator('#players .slot', {has: bag.locator('.sl', {hasText: new RegExp('^' + n + '$')})}).locator('.si').textContent());
  for (const [n, on, off] of [['Back', 'Capa buena', 'Capa mala'], ['Neck', 'Cuello bueno', 'Cuello malo'], ['Ring 2', 'Anillo bueno', 'Anillo malo'],
    ['Main Hand', 'Maza', 'Vara']]) assert.match(await at(n), new RegExp(`^${n}${on}.*\\+1 opción.*También tiene${off}`), n); // la vara (100) pierde con maza y libro (110)
  assert.match(await at('Ring 1'), /Anillo medio/);
  const tip = bag.locator('#players .alts').first();
  assert.equal(await tip.locator('.stbox').isVisible(), false);
  for (const x of await bag.locator('#players .alts').all()) {
    await x.click({position: {x: 5, y: 5}});
    const r = await x.locator('.stbox').boundingBox();
    assert(r.x >= 0 && r.x + r.width <= 390, 'las opciones no caben en el móvil');
  }
  assert.equal(await bag.getByText('Último log').getAttribute('href'), 'https://forever.warcraftlogs.com/reports/' + me.log);

  // DPS y tanks: equipado lo que elige el simulador, y lo demás al tocar
  for (const role of ['dps', 'tank']) {
    const d = JSON.parse(fs.readFileSync('/web/players.json')), r = JSON.parse(fs.readFileSync('/web/sims.json'));
    const one = d.sets.find(s => s.role === role && !s.dormido && r[s.id]?.url === s.url && !s.key && s.slots.Back);
    one.key = r[one.id].key = 'k';
    r[one.id].gear = {...one.slots, Back: {id: 1, name: 'Capa elegida', enchant: null, enchant_id: null}};
    r[one.id].alts = {Back: [{id: 2, name: 'Capa de antes', ...(role === 'dps' ? {dps: -1.23} : {tps: -1.23, dtps: 0.4})}]};
    r[one.id].alts.Back.push({id: 3, name: 'Capa de otra spec'}, r[one.id].alts.Back[0]); // ni lo de sus otras specs ni repetidas
    one.seen = [[1, 1, {}, {Back: [{id: 2, name: 'Capa de antes'}]}]];
    const u = await open('sets.html');
    await u.route('**/players.json', x => x.fulfill({json: d}));
    await u.route('**/sims.json', x => x.fulfill({json: r}));
    await u.goto(N + `roles.html?set=${one.id}#${role}`);
    await u.waitForSelector('#panel .alts');
    const back = u.locator('#panel .slot', {hasText: 'Capa elegida'});
    assert.match(await back.textContent(), /\+1 opción/);
    assert.doesNotMatch(await back.textContent(), /otra spec/);
    assert.match(await back.textContent(), role === 'dps' ? /Capa de antes−1,2 % DPS/ : /Capa de antes−1,2 % amenaza · \+0,4 % daño recibido/);
    await back.locator('.alts').click({position: {x: 5, y: 5}});
    const b = await back.locator('.stbox').boundingBox();
    assert(b.x >= 0 && b.x + b.width <= 390, role + ': las opciones no caben en el móvil');
    assert(await back.locator('.stbox').evaluate(x => x.scrollWidth <= x.clientWidth), role + ': el texto se sale de la caja');
  }

  // Talentos: los del log (e…) o del addon (s…), igual en los tres roles, con su tooltip
  {
    const d = JSON.parse(fs.readFileSync('/web/players.json')), T = JSON.parse(fs.readFileSync('/web/talents.json'));
    for (const [role, key] of [['tank', 'e'], ['dps', 's'], ['healer', 'e']]) {
      const one = d.sets.find(s => s.role === role && s.wowhead), x = T[one.class][0].t[0];
      one.tree = {time: 1796757228, source: key === 'e' ? 'log' : 'addon', points: {[key + (key === 'e' ? x.e : x.sp)]: x.m, e1: 2}};
      const u = await open('sets.html');
      await u.route('**/players.json', r => r.fulfill({json: d}));
      await u.goto(N + (role === 'healer' ? `index.html#healers-guild/${one.id}` : `roles.html?set=${one.id}#${role}`));
      const box = u.locator('.tal:visible').first();
      await box.waitFor();
      assert.match(await box.locator('h3').textContent(), new RegExp(`Talentos · ${x.m}/0/0`));
      assert.match(await box.textContent(), key === 'e' ? /De su log del 8 dic.*Faltan 2 puntos/ : /Del addon/);
      await box.locator('.tn').first().click();
      assert((await u.locator('#tt').textContent()).includes(x.d[x.m - 1]), role + ': tooltip del talento');
      const b = await u.locator('#tt').boundingBox();
      assert(b.x >= 0 && b.x + b.width <= 390, role + ': el tooltip del talento no cabe en el móvil');
    }
  }

  // Lista con arma a dos manos: se sugiere en la mano derecha y nada en la izquierda, aunque WoWSims tenga una mejor
  {
    const u = await open('roles.html#dps'), w = (id, name) => ({id, name});
    const st = await u.evaluate(([a, b, c, d]) => {
      const set = {slots: {'Main Hand': a, 'Off Hand': b}, sim: {'Main Hand': 'bad', 'Off Hand': 'bad'}, up: {'Main Hand': [c], 'Off Hand': [d]}};
      const L = [{slots: {'Main Hand': c}}, {slots: {'Main Hand': {id: 5, name: 'Espada'}, 'Off Hand': d}}];
      return [check(set, 'Main Hand', L).want?.name, check(set, 'Off Hand', L)];
    }, [w(1, 'Maza'), w(2, 'Escudo'), w(3, 'Bastón'), w(4, 'Libro mejor')]);
    assert.deepEqual(st, ['Bastón', {st: ''}]);
  }

  // Perfil: su mejor equipo por spec y las piezas vistas; una pieza que no sale en 3 logs suyos deja de contar
  {
    const d = JSON.parse(fs.readFileSync('/web/players.json')), one = d.sets.find(s => s.subido);
    for (const role of one ? ['healer', 'dps'] : []) {
      const mine = d.sets.filter(s => s.character === one.character);
      mine[0].role = role;
      const t = Date.parse('2030-01-01') / 1000, x = {id: 2, name: 'Anillo viejo'}, y = {id: 1, name: 'Anillo de prueba'};
      mine[0].seen = [[t, 1, {'Ring 1': y, 'Ring 2': x}, {'Trinket 1': [3, 4, 5, 6, 7].map(i => ({id: i, name: 'Abalorio ' + i}))}], ...[1, 2, 3].map(i => [t + i * 86400, 1, {'Ring 1': y}, {}])];
      const u = await open('index.html');
      await u.route('**/players.json', r => r.fulfill({json: d}));
      await u.goto(N + 'perfil.html?pj=' + encodeURIComponent(one.character));
      await u.locator('#panel .gp').waitFor();
      const specs = mine.filter(s => s.subido || s.seen);
      assert.equal(await u.locator('#panel .roster .chip').count(), specs.length + 1, 'una pestaña por spec y «Todo su equipo»');
      assert.equal(await u.locator('#panel .chip.on').count(), 1, 'se ve una spec cada vez');
      assert.ok(!/Con lo que tiene/.test(await u.locator('#panel').textContent()));
      // los talentos de esa spec, plegados: se abren con el botón del centro de la ficha
      const tal = u.locator('#panel section.tal'), tb = u.getByRole('button', {name: /Ver talentos/});
      assert.ok(await tal.isHidden(), 'los talentos empiezan plegados');
      await tb.click();
      assert.ok(await tal.isVisible() && await tb.getAttribute('aria-expanded') === 'true', 'el botón abre los talentos');
      assert.ok(!/Set original/.test(await u.locator('#panel').textContent()), 'sin enlace al set original');
      assert.equal(await u.getByText('Ficha de antes', {exact: true}).count(), 1, 'la ficha de antes sigue a mano 15 días');
      // lo que se le ha visto va en la pestaña «Todo su equipo», no en la ficha; todo cuenta siempre (2026-12-19)
      assert.equal(await u.locator('#panel .pbox', {hasText: 'Otras piezas'}).count(), 0, 'sin el cuadro de otras piezas en la ficha');
      await u.getByRole('button', {name: /^Todo su equipo/}).click();
      for (const name of ['Anillo viejo', 'Anillo de prueba'])
        assert.equal(await u.locator('#panel .pbox .pr', {hasText: name}).count(), 1, name + ' en «Todo su equipo»');
      await u.locator('#panel .roster .chip').first().click();
      // con varias listas de su spec, se elige con cuál se compara, como en la ficha de antes
      for (const b of await u.locator('#panel .roster .chip').all()) {
        await b.click();
        const cmp = u.locator('#cmp');
        if (!await cmp.count()) continue;
        if (await u.locator('.cmpl').count()) await u.locator('.cmpl summary').click();  // DPS y tanks con plan: plegada (2026-12-16)
        const v = await cmp.locator('option').nth(1).getAttribute('value');
        await cmp.selectOption(v);
        assert.equal(await u.locator('#cmp').inputValue(), v, 'el desplegable cambia la lista');
        break;
      }
      if (specs[1]) { // las piezas de una spec no salen en la otra
        await u.locator('#panel .roster .chip').nth(1).click();
        assert.equal(await u.locator('#panel .pr', {hasText: 'Anillo de prueba'}).count(), 0);
      }
    }
  }

  // Ninguna página declara WH: es una global del script de iconos de Wowhead, y con ella declarada no arranca (sin iconos)
  for (const f of fs.readdirSync('/web').filter(f => /\.(html|js)$/.test(f)))
    // (dentro de un <script>{ … }</script> no choca: queda en ese bloque, como en index.html)
    assert.ok(!/(const|let|var|,)\s*WH\s*=/.test(fs.readFileSync('/web/' + f, 'utf8').replace(/<script>\{[\s\S]*?\}<\/script>/g, '')), f + ' declara WH');

  // Portada: los agradecimientos siguen después de pintarla con los datos del bot
  const home = await open('#inicio');
  await home.getByText('Últimos sets').waitFor();
  assert.match(await text(home, '#ayuda'), /Bladorz[^]*WoWSims[^]*Warcraft Logs/);

  // Las listas de fase 1 de healers (/set fase1) se eligen en BIS; sin ninguna, no hay selector
  {
    const d = JSON.parse(fs.readFileSync('/web/players.json')), h = d.sets.find(s => s.role === 'healer' && s.slots.Head);
    const CLASS = h.class, other = ['druid', 'paladin', 'priest', 'shaman'].find(c => c !== CLASS);
    d.prebis = [...d.prebis.filter(l => l.role !== 'healer'), {id: 9001, class: CLASS, role: 'healer', spec: h.spec, name: 'Prueba <b> · Fase 1', slots: h.slots}];
    const f = await open('sets.html');
    await f.route('**/players.json', r => r.fulfill({json: d}));
    await f.goto(N + '#healers-bis');
    await f.click(`[data-bc="${other}"]`);
    assert.equal(await f.locator('#bList').count(), 0);
    await f.click(`[data-bc="${CLASS}"]`);
    assert.ok(await f.locator('#bisT').isVisible());
    await f.selectOption('#bList', '9001');
    assert.match(await text(f, '#bisGP'), /Prueba <b> · Fase 1/, 'el nombre, como texto');
    assert.ok((await text(f, '#bisGP')).includes(h.slots.Head.name));
    assert.ok(!/sin encantar|NaN/.test(await text(f, '#bisGP')));
    assert.ok(await f.locator('#bisT').isHidden(), 'la tabla de alternativas es solo de la pre-raid');
    await f.selectOption('#bList', '');
    assert.ok(await f.locator('#bisT').isVisible());
    await f.goto(N + 'perfil.html?pj=' + encodeURIComponent(h.character) + '#' + h.id);
    await f.locator('#panel .gp').waitFor();
    assert.ok(!/Prueba/.test(await text(f, '#panel')), 'el perfil no se compara con ella');
    // y marca los mismos huecos sin encantar que su BIS de healers (lo que cuenta Preparación)
    // (solo donde enseña la pieza del set: el perfil de un healer lleva lo mejor que se le ha visto, healBest, 2026-12-19)
    const shown = Object.fromEntries(await f.$$eval('#panel .gp .slot', L => L.map(e => [e.querySelector('.sl')?.innerText, {name: e.querySelector('.si > a')?.innerText, miss: !!e.querySelector('.miss')}])));
    const same = n => h.slots[n] && shown[n]?.name === h.slots[n].name;
    const bis = JSON.parse(fs.readFileSync('/web/site.json')).bis[h.class] || [], want = bis.filter(r => r.ench?.id && same(r.slot) && !h.slots[r.slot].enchant_id).length;
    assert.equal(Object.keys(shown).filter(n => same(n) && shown[n].miss).length, want, 'healer: sin encantar según su BIS');
  }

  // Bonus de set: el BIS cambia a piezas de un set si el bonus da más de lo que se pierde (setSwap) y la tabla lo dice
  const sw = await open('#healers-bis');
  // la clase con un cambio por bonus depende de los logs (el 14-12 paladin dejó de tenerlo: ya llega a 6/8 sin cambiar)
  let swapped = false;
  for (const c of ['paladin', 'priest', 'druid', 'shaman']) {
    await sw.click(`[data-bc="${c}"]`);
    if (swapped = await sw.waitForFunction(() => /bonus de set/.test(document.getElementById('bisT').textContent), null, {timeout: 3000}).then(() => true, () => false)) break;
  }
  assert.ok(swapped, 'alguna clase cambia piezas del BIS por un bonus de set');
  const bySet = await sw.evaluate(() => [...document.querySelectorAll('#bisT td')].filter(td => /En el BIS por el bonus de set/.test(td.textContent))
    .map(td => Comun.setOf(+td.querySelector('[data-item]').dataset.item)?.n));
  assert.ok(bySet.length && bySet.every(n => n), 'las piezas cambiadas son de un set: ' + bySet);
  // Un set nuevo no rompe otro que da más: el BIS de priest sigue con 4 piezas o más de Virtuous (el de 4 da 20 MP5; desde el 22-12,
  // con Shackles of Lost Sisters y Last Seer's Handwraps, 4/8: las dos dan 44 puntos y el bonus de 6, +23 de curación)
  await sw.click('[data-bc="priest"]');
  await sw.waitForFunction(() => /Vestments of the Virtuous\s*[4-8]\/8/.test(document.querySelector('#bisGP .stbox.sets')?.innerText || ''));
  assert.ok(await sw.evaluate(() => Comun.setOf(226945).b.some(([n, , v]) => n === 4 && v && v[3] === 20)), 'el bonus de efecto de Virtuous cuenta como 20 MP5');

  // Plan de equipo (plan.html): se llega desde el perfil, en DPS con una columna y en tanks con dos
  {
    const d = JSON.parse(fs.readFileSync('/web/players.json')), it = (id, n, more) => ({id, n, q: 4, ...more});
    const plans = {}, psims = {};
    for (const role of ['dps', 'tank']) {
      const x = d.sets.find(y => y.role === role && !y.dormido && y.slots.Head), v = (a, b) => role === 'dps' ? {dps: a} : {tps: a, dtps: b};
      const head = x.slots.Head;
      plans[x.id] = {url: x.url, key: x.key, at: 1797340000, version: 'v1', base: v(1000, 500), enchanted: v(2, -1), gear: {Head: it(head.id, head.name), Neck: it(2, 'Cuello guardado')},
        enchants: [{slot: 'Head', item: head.name, had: null, enchant: 'Enchant Head - X', ...v(2, -1)}],
        steps: [{part: 'rápido', total: v(1, 1), change: {Neck: it(3, 'Cuello <b>', {o: 'Crafteo', e: 'rápido'})}},
          {part: 'raid', total: v(5, -4), change: {Neck: it(4, 'Cuello de raid', {o: 'Hyjal Summit · trash', e: 'raid'})}},
          {part: 'rápido', total: v(6, -4), change: {Waist: it(5, 'Cinto', {own: 1})}},
          {part: 'grupo', total: v(7, -5), change: {Shoulders: it(10, 'Hombreras de raid', {o: 'Hyjal Summit · trash', e: 'raid'}), Hands: it(11, 'Guantes', {o: 'Crafteo', e: 'rápido'})}},
          {part: 'junto', total: v(10, -10), change: {Head: it(6, 'Casco', {o: 'Hyjal Summit · trash', e: 'raid'}), Feet: it(7, 'Botas', {o: 'Reputación · X', e: 'lento', r: {f: 'X', now: 5, v: 10, m: 6000, need: 8}}), 'Off Hand': null}}],
        rep: [{for: 'Botas', total: v(2, -1), change: {Feet: it(9, 'Botas de amistoso', {o: 'Reputación · X, amistoso', e: 'lento'})}}],
        pvp: [{total: v(3, -1), later: 'Botas', change: {Feet: it(8, 'Botas de Warsong', {o: 'Reputación · Warsong Outriders, exaltado', e: 'lento'})}}],
        slots: [{k: 'Neck', top: [it(4, 'Cuello de raid', {o: 'Hyjal Summit · trash', e: 'raid', ...v(4, -3)})]}], weights: {0: .1, 17: .05, main_hand_dps: .3}};
      psims[x.id] = {url: x.url, key: x.key, version: 'v1', date: '2026-12-15', best: [], tested: 1, slots: {}, plan: 1};
      const p = await open('sets.html');
      await p.route('**/planes.json', r => r.fulfill({json: plans}));
      await p.route('**/sims.json', r => r.fulfill({json: psims}));
      await p.goto(N + 'perfil.html?pj=' + encodeURIComponent(x.character) + '#' + x.id);
      // cuánto rinde frente a lo mejor sin raid (cuenta el «Cinto», que va detrás de la raid), y sin encantar el pecho nadie está listo (Andrés, 2026-12-16)
      assert.match(await text(p, '.nota'), role === 'dps' ? /Rinde al97 %/ : /Rinde al99 %/);  // en tanks, la media de amenaza y aguante: (2+1)/2 de encantar por lo de las piezas
      const bare = JSON.parse(JSON.stringify(d)), y = bare.sets.find(z => z.id === x.id);
      for (const n of ['Head', 'Chest']) y.slots[n] = {id: 1, name: 'Pieza ' + n};
      await p.route('**/players.json', r => r.fulfill({json: bare}));
      await p.reload();
      assert.equal(await text(p, '.fase'), 'Preparándose');
      assert.deepEqual(await p.evaluate(() => { const P = {base: {dps: 1}, enchanted: {dps: 0}, steps: []}, L = [{slots: {'Off Hand': {enchant: 'z'}}}],
        s = spec => ({spec, role: 'dps', slots: Object.fromEntries(SLOTS.map(n => [n, {id: 1, name: 'x', enchant: n === 'Off Hand' ? '' : 'y'}]))});
        return ['Shaman Elemental', 'Shaman Enhancement'].map(x => phase(s(x), P, L).k); }), [2, 0], 'escudo sin encantar: el Elemental, listo');
      assert.deepEqual(await p.evaluate(() => { const P = {base: {dps: 1}, enchanted: {dps: 0}, steps: []}, L = [{slots: {Back: {enchant: 'z'}}}],
        s = role => ({role, spec: 'x', slots: Object.fromEntries(SLOTS.map(n => [n, {id: 1, name: 'x', enchant: n === 'Back' ? '' : 'y'}]))});
        return ['dps', 'tank'].map(r => phase(s(r), P, L).k); }), [2, 0], 'capa sin encantar: solo cuenta en tanks');
      // paladines tank: dos sets, y quien solo tiene el de amenaza no llega a «Listo» (Andrés, 2026-12-16)
      if (role === 'tank') {
        assert.deepEqual(await p.evaluate(() => { const P = {base: {tps: 1, dtps: 1}, enchanted: {tps: 0, dtps: 0}, steps: []}, s = {slots: Object.fromEntries(SLOTS.map(n => [n, {id: 1, name: 'x', enchant: 'y'}]))};
          return [P, {...P, lone: 1}].map(x => phase(s, x, []).k); }), [2, 1]);
        const rows = await p.evaluate(() => { const mk = (id, tag, kind) => ({id, tag, character: 'Dos Sets', class: 'paladin', spec: 'Paladin Protection', role: 'tank', kind});
          const box = document.createElement('div'); Comun.roster({sets: [mk(1, 'a', 'amenaza'), mk(2, 'd', 'defensa')], classes: ['paladin'], cls: '', id: null, average: '', pick() {},
            box: {lead: box, classes: document.createElement('div'), roster: document.createElement('div'), panel: box, legend: document.createElement('div')},
            rate: s => ({p: s.kind === 'defensa' ? .5 : 1, k: s.kind === 'defensa' ? 0 : 2, n: s.kind === 'defensa' ? 'Preparándose' : 'Listo para raid', unit: '', bad: 0, bare: 0, set: KIND[s.kind], first: s.kind === 'defensa'})});
          return [...box.querySelectorAll('.pl')].map(x => [...x.children].map(y => y.textContent)); });
        assert.equal(rows.length, 1);
        assert.match(rows[0].join('|'), /Defensa \(bosses\)\|Preparándose.*\|Amenaza \(pulls y adds\)\|Listo para raid/);
      }
      // la capa: si sus listas no la encantan, se recomienda con resistencias y no cuenta como sin encantar
      assert.deepEqual(await p.evaluate(() => [[], [{slots: {Back: {enchant: 'x'}}}]].map(L => cape({slots: {Back: {id: 1}}}, 'Back', L).map(e => e.textContent))), [['Recomendado: Greater Resistance'], []]);
      assert.match(await text(p, '.falta >> nth=0'), /encantar: .*Chest/);
      assert.ok(!/Head/.test(await text(p, '.falta >> nth=0')), 'la cabeza se perdona');
      await p.unroute('**/players.json');
      await p.reload();
      // listo para raid: el paso «grupo» con raid sale en el hueco como «En raid:» y en «Lo siguiente, en raid» (2026-12-20)
      assert.deepEqual(await p.evaluate(() => { const st = {part: 'grupo', total: {dps: 1}, change: {Shoulders: {id: 10, n: 'Hombreras de raid', e: 'raid'}}};
        const s = {spec: 'x', role: 'dps', slots: Object.fromEntries(SLOTS.map(n => [n, {id: 1, name: 'x', enchant: 'y'}]))}, P = {base: {dps: 1}, enchanted: {dps: 0}, enchants: [], steps: [st]};
        return [phase(s, P, []).k, /En raid: Hombreras de raid/.test(planSlot(s, 'Shoulders', P, []).textContent)]; }), [2, true], 'listo para raid: lo de raid sale en su hueco');
      await p.getByRole('link', {name: 'Plan de equipo'}).click();
      await p.waitForSelector('.plan .st');
      const t = await text(p, '#panel');
      assert.match(t, /1000[^]*1122/, 'base y objetivo');
      assert.doesNotMatch(t, /Ya la tienes|Cinto/, 'lo suyo ya no sale');
      assert.equal(await p.locator('.plan .st').first().locator('.ga').count(), role === 'dps' ? 1 : 2, role);
      assert.deepEqual(await p.locator('.plan h2').allTextContents(), ['Tu siguiente paso', '0. Con lo que ya tienes', '1. Lo rápido', '2. Lo que buscas en raid', '3. El cambio grande: estas 2, a la vez', 'Mientras subes la reputación', 'En raid']);
      assert.match(t, /Cuello <b>[^]*Provisional: luego va Cuello de raid[^]*quitas Cuello <b>/);
      assert.equal(await p.locator('.plan .bo').count(), 1);
      // la reputación según Blizzard: lo que le falta, y lo de los niveles anteriores mientras sube (2026-12-20)
      assert.match(t, /Botas[^]*Aún no: vas por Amistoso \(10\/6000\)/);
      assert.match(t, /Botas de amistoso[^]*Ya puedes[^]*Hasta tener Botas/);
      // la reputación PvP: plegada y aparte, nunca en los pasos (2026-12-20)
      await p.getByText('Si haces PvP: 1 pieza opcional').click();
      assert.match(await text(p, '#panel'), /Botas de Warsong[^]*Provisional: luego va Botas/);
      assert.equal(await p.locator('.plan li.st', {hasText: 'Botas de Warsong'}).count(), 1, 'solo en la parte de PvP');
      // marcar lo conseguido: el siguiente paso avanza, sube «ahora» y se guarda al recargar (2026-12-20)
      await p.locator('.next .yes').click();
      assert.equal(await p.locator('.plan li.hecho').count(), 1, 'marcado');
      await p.reload(); await p.waitForSelector('.plan .st');
      assert.equal(await p.locator('.plan li.hecho').count(), 1, 'se guarda');
      assert.match(await text(p, '.pg'), /ahora, con lo que has marcado/);
      await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('.plan .st');
      if (role === 'tank') assert.equal(await p.locator('.plan .st').nth(3).locator('.ga b.up').count(), 2, 'menos daño recibido es bueno');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'plan: no cabe en el móvil');
      assert.equal(await p.locator('.plan details[open]').count(), 0, 'plegadas');
      await p.getByText('Alternativas: las mejores').click();
      assert.match(await text(p, '.plan .hu'), role === 'dps' ? /Cuello\+4 %Cuello de raidHyjal/ : /Cuello de raid\+4 % amenaza · -3 % daño recibidoHyjal/);
      await p.getByText('Lo que vale cada stat').click();
      assert.match(await text(p, '.plan .wts'), /DPS del arma \(derecha\) 3Fuerza 1Golpe 0,5/);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'plan desplegado: no cabe en el móvil');
      await p.getByRole('link', {name: 'Volver al perfil'}).click();  // no iba: 2026-12-15
      await p.waitForURL(u => u.pathname.endsWith('perfil.html') && u.hash === '#' + x.id);
      await p.goBack();
      plans[x.id].key = 'otra';
      await p.reload();
      await p.getByText(/Su equipo ha cambiado/).waitFor();
      delete plans[x.id];
      await p.reload();
      await p.getByText(/aún no está calculado/).waitFor();
    }
  }

  // Sin los datos del bot, lo demás sigue
  const off = await open('#healers-guild', true);
  await off.waitForFunction(() => /Nadie ha subido/.test(document.getElementById('players').textContent));
  assert.deepEqual(errors, []);
  console.log('ok test_web');
  await browser.close();
  server.close();
})().catch(e => { console.error(e); process.exit(1); });
