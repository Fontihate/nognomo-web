// Prueba de lo común a los roles y de los datos de healers: node pruebas/test_guild.js [carpeta de la web; por defecto, esta]
const fs = require('fs'), assert = require('assert');
const dir = (process.argv[2] || __dirname + '/..') + '/', read = f => fs.readFileSync(dir + f, 'utf8');
const set = (id, character, url, extra) => ({id, character, url, wowhead: 'wh' + id, updated: '2026-12-07', class: 'shaman', role: 'healer',
  spec: 'Shaman Restoration', tag: 't' + id, slots: {}, ...extra});
const files = {
  'site.json': {players: [{name: 'Emsis Main', short: 'Emsis', planner: 'igual', stats: 'hoja', talents: 'suyos'}],
    events: [{id: 'suyo'}], bis: {druid: [], shaman: [{slot: 'Ring 1', opts: [{id: 1}, {id: 2}], ench: {t: 'spell', id: 5}}, {slot: 'Ring 2', opts: [{id: 3}]}]}, items: {}},
  'players.json': {items: {}, events: [{id: 'rh-1'}], prebis: [{role: 'healer', class: 'shaman', spec: 'Shaman Restoration',
    slots: {'Ring 1': {id: 1, name: 'a', enchant_id: 'spell:5'}, 'Ring 2': {id: 3, name: 'c'}}}], sets: [
    set(1, 'Emsis Main', 'igual'), set(2, 'Emsis Main', 'otro', {slots: {'Ring 2': {id: 1, name: 'x'}, 'Ring 1': {id: 2, name: 'y', enchant_id: 'spell:5'}}}),
    set(3, 'Nuevo', 'n', {alts: {'Ring 2': [{id: 3, name: 'z'}]}}), set(4, 'Dps', 'd', {role: 'dps'}), set(5, 'Sin Leer', 's', {wowhead: undefined})]},
};
global.window = {fetch: async u => new Response(JSON.stringify(files[u]))};
global.document = {addEventListener() {}, getElementById: () => null, createElement: () => ({})};
global.Comun = new Function(read('comun.js') + 'return Comun')();
eval(read('guild.js'));
(async () => {
  const {players, events} = await (await window.fetch('site.json')).json();
  assert.deepEqual(players.map(p => p.id), [1, 2, 3]); // todos los sets de healer, también los dos de un personaje
  assert.deepEqual(players.map(p => p.talents), ['suyos', 'suyos', undefined]);
  assert.equal(players[0].stats, 'hoja'); // las stats de la hoja solo valen para el set del que salieron
  assert.equal(players[1].stats.Healing, '—');
  // frente a las listas de su spec (2026-12-28)
  assert.equal(players[1].gear['Ring 2'].item.st, 'ok'); // el orden de los anillos no importa
  assert.equal(players[1].gear['Ring 1'].item.st, 'bad');
  assert.equal(players[1].gear['Ring 1'].ench.st, 'ok');
  assert.deepEqual([players[2].alts['Ring 2'].map(g => [g.item.id, g.item.st]), players[0].alts], [[[3, 'ok']], {}]); // las otras piezas, con su color
  assert.deepEqual(events.map(e => e.id), ['suyo', 'rh-1']);
  assert.match(Comun.fecha('2026-12-07T23:30:00+00:00'), /^8 dic 2026, 0?0:30$/); // hora de España
  files['players.json'] = null; // sin datos del bot, el resto de la web sigue
  console.error = () => {};
  const alone = await (await window.fetch('site.json')).json();
  assert.deepEqual([alone.players, alone.events], [[], [{id: 'suyo'}]]);
  // los nombres de site.json son los del bot: si no, se pierden los talentos
  const names = JSON.parse(read('players.json')).sets.map(s => s.character);
  for (const p of JSON.parse(read('site.json')).players) if (p.talents) assert(names.includes(p.name), p.name);
  console.log('ok test_guild');
})();
