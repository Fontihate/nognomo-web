// Prueba de la comparación con las listas pre-BIS: node pruebas/test_roles.js [carpeta de la web; por defecto, esta]
const fs = require('fs'), assert = require('assert');
const dir = process.argv[2] || __dirname + '/..', src = fs.readFileSync(dir + '/fichas.js', 'utf8');
const {check, inList, total, usage, bare, upgrades, listsFor, ownedBy, join} = new Function(fs.readFileSync(dir + '/comun.js', 'utf8') + src + 'return {check,inList,total,usage,bare,upgrades,listsFor,ownedBy,join}')();
const gear = o => ({slots: Object.fromEntries(Object.entries(o).map(([k, id]) => [k, {id}]))});
const list = gear({Head: 1, 'Ring 1': 10, 'Ring 2': 11, 'Main Hand': 4, 'Off Hand': 5}), other = gear({Head: 2});
const set = gear({Head: 2, 'Ring 1': 11, 'Ring 2': 99, Neck: 7, 'Main Hand': 4}), both = [list, other];
assert.equal(inList(set, list), 2); // recuento real: el anillo 11, aunque vaya en el otro hueco, y el arma
assert.equal(inList(set, other), 1);
assert.equal(check(set, 'Head', both).st, 'ok'); // vale la pieza de cualquier lista
assert.deepEqual(check(set, 'Head', [list]), {st: 'bad', want: {id: 1}});
assert.equal(check(set, 'Ring 1', both).st, 'ok');
assert.deepEqual(check(set, 'Ring 2', both), {st: 'bad', want: {id: 10}}); // el que le falta
assert.equal(check(set, 'Neck', both).st, ''); // ninguna lista tiene cuello
assert.equal(check(set, 'Off Hand', [list]).st, ''); // arma a dos manos: la mano izquierda vacía no cuenta
assert.equal(check({slots: {'Off Hand': {id: 9}}}, 'Off Hand', [list]).want.id, 5); // con algo puesto, sí
assert.equal(check(set, 'Wrist', [gear({Wrist: 8})]).want.id, 8); // otro hueco vacío sigue contando
assert.deepEqual(total(set, both), [3, 4]);
// Fuera de las listas decide WoWSims: igual o casi igual de buena cuenta como BIS. Lo que está en una lista no cambia de color
const simmed = st => ({...set, sim: {'Ring 2': st, 'Ring 1': 'bad'}, up: st === 'mid' ? {'Ring 2': [{id: 10, g: .5}]} : {}});
assert.deepEqual([check(simmed('ok'), 'Ring 2', both), check(simmed('mid'), 'Ring 2', both)], [{st: 'ok'}, {st: 'mid', want: {id: 10}}]);
assert.deepEqual([total(simmed('ok'), both), total(simmed('mid'), both), check(simmed('ok'), 'Ring 1', both).st], [[4, 4], [4, 4], 'ok']);
assert.equal(check({slots: {}, sim: {Wrist: 'ok'}}, 'Wrist', [gear({Wrist: 8})]).st, 'bad'); // un hueco vacío no vale como BIS
// La pieza sugerida es la de la lista elegida, y solo si con ella mejora: que haya una de raid mejor no pone en rojo lo que lleva. Si la lista no tiene nada que sugerir,
// la mejor de las probadas, sin repetir la del otro hueco
const up = (slot, ids, o = {}, L = list) => check({...set, ...o, sim: {'Ring 1': 'bad', 'Ring 2': 'bad', Head: 'bad'}, up: {'Ring 1': [{id: 50}, {id: 51}], [slot]: ids.map(id => ({id}))}}, slot, [L]).want?.id;
assert.deepEqual([up('Head', [7, 1]), up('Head', [7, 8]), up('Ring 2', [11, 60]), up('Ring 2', [60, 10])], [1, undefined, undefined, 10]);
const boots = {...gear({Feet: 3}), sim: {Feet: 'bad'}, up: {Feet: [{id: 50, g: 4}]}}; // las botas de Thila: las de la lista son peores
assert.deepEqual(check(boots, 'Feet', [gear({Feet: 8})]), {st: 'ok'});
assert.deepEqual(check({...boots, up: {Feet: [{id: 50, g: 4}, {id: 8, g: 1.2}]}}, 'Feet', [gear({Feet: 8})]), {st: 'bad', want: {id: 8}});
const oneRing = gear({'Ring 1': 10});
assert.equal(up('Ring 2', [10, 50, 51], gear({'Ring 1': 10, 'Ring 2': 99}), oneRing), 50); // la lista no tiene otro anillo que sugerir: el mejor probado que no lleva
assert.deepEqual(total(set, [list]), [2, 4]);
assert.deepEqual(total(set, []), [0, 0]); // sin listas no se juzga
const use = usage([gear({Head: 1, 'Ring 1': 10, 'Ring 2': 11}), gear({Head: 2, 'Ring 1': 11, 'Ring 2': 12}), gear({Head: 2, 'Ring 1': 11, 'Ring 2': 11})],
  ['Ana', 'Ana', 'Luis'].map(character => ({character, ...gear({Head: 1})})));
assert.deepEqual(use.map(r => [r.slot, r.items.map(i => [i.x.id, i.n, ...i.who])]), // el anillo repetido en una lista cuenta una vez
  [['Head', [[1, 1, 'Ana', 'Luis'], [2, 2]]], ['Rings', [[11, 3], [10, 1], [12, 1]]]]);
const v = (id, name, enchant_id) => ({slots: {Head: {id, name, enchant_id}}}); // dos versiones del mismo ítem
assert.equal(check(v(22005, 'Cap'), 'Head', [v(226829, 'Cap')]).st, 'ok');
assert.equal(check(v(22005, 'Cap'), 'Head', [v(226829, 'Otro')]).st, 'bad');
const caps = usage([v(1, 'Cap', 'spell:1'), v(2, 'Cap', 'spell:2'), v(2, 'Cap')], [{character: 'Ana', ...v(3, 'Cap', 'spell:2')}]);
assert.deepEqual(caps[0].items.map(i => [i.n, ...i.who]), [[3, 'Ana']]);
assert.deepEqual(caps[0].ench.map(i => [i.x.enchant_id, i.n, ...i.who]), [['spell:2', 1, 'Ana'], ['spell:1', 1]]);
const e = enchant => ({slots: {Head: {id: 1, enchant}}}); // sin encantar: solo cuenta si alguna lista encanta ese hueco
assert.deepEqual([bare(e(), 'Head', [e(), e('x')]), bare(e('y'), 'Head', [e('x')]), bare(e(), 'Head', [e()]), bare({slots: {}}, 'Head', [e('x')])],
  [true, false, false, false]);
// Listas que valen para un set
const L = (cls, spec, name, o) => ({class: cls, spec, name, ...gear(o)}), names = (s, all) => listsFor(s, all).map(l => l.spec + ' ' + l.name);
const H = [L('hunter', 'BM', 'Turret', {Head: 1}), L('hunter', 'MM', 'Turret', {Head: 1}), L('hunter', 'SV', 'Turret', {Head: 1}),
  L('hunter', 'SV', 'Weave', {Head: 2}), L('hunter', 'SV', 'Melee', {Head: 3}), L('mage', 'Fire', 'x', {Head: 1})];
assert.deepEqual(names(L('hunter', 'MM', '', {Head: 3}), H), ['MM Turret', 'SV Weave']); // la suya delante, sin repetir y sin melee
assert.deepEqual(names(L('hunter', 'SV', '', {Head: 3}), H), ['SV Melee']); // Survival: según a cuál se parece
assert.deepEqual(names(L('hunter', 'SV', '', {Head: 2}), H), ['SV Turret', 'SV Weave']);
assert.deepEqual(names(L('mage', 'Frost', '', {}), H), ['Fire x']); // sin lista de su spec, las de la clase
const W = [L('warrior', 'Fury', 'a', {Head: 1}), L('warrior', 'Arms', 'b', {Head: 2})];
assert.deepEqual(names(L('warrior', 'Fury', '', {}), W), ['Fury a']); // las demás clases, solo su spec
// Mejoras simuladas: sin pega, ofensivas y defensivas. Con menos de un 1 % no salen
const sim = [[1.4, -.5], [-.4, -1.7], [2, 1.2], [-1.3, -2.1], [.9, -.9], [-2, 2]].map(([tps, dtps]) => ({tps, dtps, change: {Head: {name: 'x'}}}));
assert.deepEqual(upgrades({best: sim}).map(L => L.map(r => r.tps)), [[1.4, -.4], [2], [-1.3]]);
assert.deepEqual(upgrades({best: [1.2, .9, 3].map(dps => ({dps, change: {Head: {name: 'x'}}}))}).map(L => L.map(r => r.dps)), [[3, 1.2], [], []]); // DPS
// Lo que ya lleva en otro de sus sets no es una mejora; si le falta una parte, sí
const P = (id, character, ...names) => ({id, character, slots: Object.fromEntries(names.map((name, i) => [i, {name}]))});
const owned = ownedBy(P(1, 'Ana', 'a'), [P(1, 'Ana', 'a'), P(2, 'Ana', 'b', 'c'), P(3, 'Luis', 'd')]);
assert.deepEqual([...owned], ['b', 'c']);
assert.deepEqual([...ownedBy({...P(1, 'Ana', 'a'), alts: {Head: [{name: 'z'}]}}, [])], ['z']);
// La simulación vale si es de su enlace y de las mismas piezas de los logs, y entonces dice qué va equipado
const S3 = [1, 2, 3, 4].map(id => ({id, url: 'u', slots: 'suyo', ...(id > 2 ? {key: 'k'} : {})})), R3 = {1: {url: 'u', slots: 'c'}, 2: {url: 'otro'}, 3: {url: 'u', key: 'viejo', gear: 'x'},
  4: {url: 'u', key: 'k', slots: 'c', gear: 'elegido', alts: {Head: []}}};
join(S3, R3);
assert.deepEqual([S3.map(s => s.slots), S3.map(s => s.sim), Object.keys(R3)], [['suyo', 'suyo', 'suyo', 'elegido'], ['c', undefined, undefined, 'c'], ['1', '4']]);
const ch = (...n) => ({tps: 5, dtps: 0, change: Object.fromEntries(n.map((name, i) => [i, name && {name}]))});
assert.deepEqual(upgrades({best: [ch('b'), ch('b', 'c'), ch('b', null), ch('b', 'd'), ch('d')]}, owned)[0].length, 2);
console.log('ok test_roles');
// consumibles.json: cada lista usa consumibles y grupos que existen
const cons = JSON.parse(fs.readFileSync(dir + '/consumibles.json', 'utf8'));
const groups = cons.groups.map(g => g[0]);
for (const x of Object.values(cons.items)) assert(groups.includes(x.group), x.name);
for (const l of cons.lists) for (const id of [...l.items, ...Object.keys(l.notes)]) assert(cons.items[id] && l.items.includes(+id), l.id + ' ' + id);
for (const l of cons.lists) for (const id in l.worse || {}) assert(cons.items[id] && !l.items.includes(+id), l.id + ' subóptimo ' + id);  // subóptimos: fuera de su lista
for (const l of cons.lists) assert.equal(l.items.includes(12662), l.items.includes(20520), l.id + ': Demonic y Dark Rune van juntas');
console.log('ok consumibles');

// Precios: formato en oro
const {gold} = new Function(fs.readFileSync(dir + '/comun.js', 'utf8') + 'return Comun')();
assert.deepEqual([gold(409246), gold(4e6), gold(12345000), gold(1500)], ['40,9 g', '400 g', '1235 g', '15 s']); // en español, sin punto en 4 cifras
console.log('ok precios');
