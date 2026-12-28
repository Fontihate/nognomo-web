// Comparación de un set con las listas pre-BIS y con sus simulaciones: la usan roles.html y perfil.html
// (clásico, sin módulos: lo que define queda global, como antes en roles.html)
var {SLOTS,same}=Comun;
// Los anillos y los abalorios valen en cualquiera de sus dos huecos
const pair=slot=>SLOTS.filter(n=>n.replace(/ [12]$/,'')===slot.replace(/ [12]$/,''));
// Forever tiene ítems en dos versiones, con el mismo nombre y otro número: valen las dos, como en el addon
const eq=(a,b)=>a.id===b.id||!!a.name&&a.name===b.name;
const has=(gear,slot,x)=>pair(slot).some(n=>gear.slots[n]&&eq(gear.slots[n],x));
const inList=(set,list)=>Object.entries(list.slots).filter(([slot,x])=>has(set,slot,x)).length;
// Las listas que valen para un set: las de su spec. En las clases que solo hacen DPS, todas las de la clase, con las suyas
// delante y sin repetir equipo; en Hunter, melee y ranged por separado (Weave es ranged: dispara desde lejos y solo entra a ratos)
const PURE=['hunter','mage','rogue','warlock'],gearKey=l=>JSON.stringify(SLOTS.map(n=>[l.slots[n]?.id,l.slots[n]?.enchant_id]));
// shortcut: las listas melee se reconocen por el nombre, el de wowsims; si un oficial sube otra, tiene que empezar por «Melee»
const melee=l=>l.class==='hunter'&&l.name.startsWith('Melee');
function closest(s,lists){const p=l=>inList(s,l)/Object.keys(l.slots).length;return lists.slice().sort((a,b)=>p(b)-p(a))[0]}
function listsFor(s,all){const own=all.filter(l=>same(l,s));
// Un healer sin listas de su spec (Priest Discipline): las de healer de su clase (2026-12-28)
if(!own.length&&s.role==='healer')return all.filter(l=>l.role==='healer'&&l.class===s.class);if(!PURE.includes(s.class))return own;
const near=own.length?closest(s,own):null,L=[...own,...all.filter(l=>l.class===s.class&&!same(l,s))].filter(l=>melee(l)===(!!near&&melee(near))),seen=new Set();
return L.filter(l=>{const k=gearKey(l);return!seen.has(k)&&seen.add(k)})}
// Estado de un hueco frente a esas listas: ok (la pieza está en cualquiera, o rinde igual) | mid | bad | '' (no cuenta).
// want: la pieza que falta, de la primera lista que diga algo de ese hueco, o la que diga WoWSims (set.up)
function check(set,slot,lists){
  const x=set.slots[slot],any=n=>set.slots[n]&&lists.some(l=>has(l,n,set.slots[n]));
  if(any(slot))return{st:'ok'};
  // Las dos manos salen de la misma lista: la primera que diga algo de armas
  const src=lists.find(l=>(/ Hand$/.test(slot)?['Main Hand','Off Hand']:pair(slot)).some(n=>l.slots[n]));
  // shortcut: mano izquierda vacía = arma a dos manos, y no cuenta; si alguien sube un arma de una mano y nada más, no se avisa.
  // Para distinguirlo, el bot tendría que publicar el tipo de arma
  if(!src||!x&&slot==='Off Hand')return{st:''};
  const todo=pair(slot).map(n=>src.slots[n]).filter(w=>w&&!has(set,slot,w));
  let want=todo[pair(slot).filter(n=>!any(n)).indexOf(slot)];
  if(!x&&!want)return{st:''};
  // Fuera de las listas: decide WoWSims si se ha simulado este set (set.sim). Solo se sugiere una pieza de la lista si con ella mejora; si no, lo que
  // lleva vale como BIS (Andrés, 2026-12-16: pedía cambiar unas botas por otras peores porque había unas de raid mejores). Las de raid, en el plan
  const sim=x&&set.sim?.[slot];
  if(sim&&todo.length){const gain=w=>{const u=(set.up?.[slot]||[]).find(u=>eq(u,w));return u?u.g??GAIN:0},first=pair(slot)[0],other=first!==slot&&check(set,first,lists).want;
    const [w]=todo.filter(w=>gain(w)>0&&!(other&&eq(other,w))).sort((a,b)=>gain(b)-gain(a));
    return w?{st:gain(w)>=GAIN?'bad':'mid',want:w}:{st:'ok'}}
  const st=sim||'bad';if(st==='ok')return{st};
  // La sugerencia es la de la lista elegida (Andrés, 2026-12-09). Si esa lista no tiene nada que sugerir, la mejor de las
  // probadas por WoWSims que no tenga ya ni se sugiera en el otro hueco
  // Si la lista lleva un arma a dos manos (mano derecha sin izquierda), en la izquierda no se sugiere nada (Andrés, 2026-12-12)
  if(slot==='Off Hand'&&!want&&src.slots['Main Hand']&&!src.slots['Off Hand']&&check(set,'Main Hand',lists).want)return{st:''};
  const up=x&&set.up?.[slot];if(up&&!want){const first=pair(slot)[0],other=first!==slot&&check(set,first,lists).want;
    want=up.find(u=>!has(set,slot,u)&&!todo.some(w=>eq(w,u))&&!(other&&eq(other,u)))}
  return{st,want};
}
// Las mejorables también cuentan (decidido por Andrés): perder menos de un 1 % no penaliza
function total(set,lists){const all=SLOTS.map(n=>check(set,n,lists).st);return[all.filter(x=>x==='ok'||x==='mid').length,all.filter(Boolean).length]}
// Pieza sin encantar en un hueco que alguna lista encanta
const bare=(set,n,lists)=>!!set.slots[n]&&!set.slots[n].enchant&&lists.some(l=>l.slots[n]?.enchant);
// Ítems y encantamientos de las listas y los sets de una spec, de más a menos usados: [{slot,items:[{x,n,who}],ench:[…]}]
// n: en cuántas listas sale; who: personajes que lo llevan (una vez cada uno, aunque tengan varios sets). Los dos anillos van juntos, y los dos abalorios
function usage(lists,sets){
  const ench=(a,b)=>a.enchant_id===b.enchant_id;
  const rank=(slots,same)=>{const m=[];
    for(const l of [...lists,...sets]){const seen=new Set();
      for(const n of slots){const x=l.slots[n];if(!x||same===ench&&!x.enchant_id)continue;
        let r=m.find(r=>same(r.x,x));if(!r)m.push(r={x,n:0,who:new Set()});
        if(seen.has(r))continue;seen.add(r);l.character?r.who.add(l.character):r.n++}}
    return m.sort((a,b)=>b.n+b.who.size-a.n-a.who.size)};
  return SLOTS.filter(n=>!n.endsWith(' 2')).map(n=>({slot:n.replace(/ 1$/,'s'),items:rank(pair(n),eq),ench:rank(pair(n),ench)})).filter(r=>r.items.length);
}
// Mejoras simuladas con wowsims (sims.json). Solo valen para el enlace con el que se calcularon: si el set cambia, no salen
const GAIN=1,LOSS=.5; // en %: lo que tiene que mejorar una cosa, y lo que puede empeorar la otra sin contar como pega
// owned: lo que lleva en sus otros sets y lo que tiene para este sin equipar. Un cambio hecho solo con eso no es una mejora: ya lo tiene
const ownedBy=(s,sets)=>new Set([...sets.filter(x=>x.character===s.character&&x.id!==s.id).flatMap(x=>Object.values(x.slots)),...Object.values(s.alts||{}).flat()].map(i=>i.name));
// Une cada set con su simulación. Solo vale si es del mismo enlace y las mismas piezas de los logs; si ha elegido qué va equipado, manda
// un set dormido (activo.py del bot, 2026-12-21) no se simula: su simulación vieja tampoco cuenta
function join(sets,sims){for(const s of sets){const r=sims[s.id];if(!r)continue;if(s.dormido||r.url!==s.url||(r.key||'')!==(s.key||'')){delete sims[s.id];continue}
s.sim=r.slots;s.up=r.up;if(r.gear){s.slots=r.gear;s.alts=r.alts||{}}}}
// DPS: una sola lista, r.dps. Tanks: [sin pega, ofensivas, defensivas], con r.tps (amenaza) y r.dtps (daño recibido)
function upgrades(sim,owned=new Set()){const up=r=>'dps' in r?r.dps:Math.max(r.tps,-r.dtps),down=r=>'dps' in r?0:Math.max(-r.tps,r.dtps),sum=r=>'dps' in r?r.dps:r.tps-r.dtps;
const L=sim.best.filter(r=>up(r)>=GAIN&&!Object.values(r.change).every(x=>!x||owned.has(x.name))).sort((a,b)=>sum(b)-sum(a)),t=L.filter(r=>down(r)>LOSS);
return[L.filter(r=>down(r)<=LOSS),t.filter(r=>r.tps>0),t.filter(r=>r.tps<=0)]}

// --- ¿Listo para raid? DPS y tanks con plan (planes.json): cuánto rinde frente a lo mejor que puede llevar sin raid. Lo usan perfil.html y roles.html (Andrés, 2026-12-16)
const sum=t=>'dps' in t?t.dps:t.tps-t.dtps;
const diff=(a,b)=>Object.fromEntries(Object.keys(b).map(k=>[k,b[k]-(a?.[k]||0)]));
// Cada cambio con lo que suma él solo: {slots, part, gain}. Los de encantar van delante
// Sin lo suyo (x.own): ya lo tiene, no es una mejora (Andrés, 2026-12-20); un paso solo con eso, fuera
function moves(P){return P.steps.map((t,i)=>({...t,change:Object.fromEntries(Object.entries(t.change).filter(([,x])=>!x?.own)),gain:diff(P.steps[i-1]?.total,t.total)})).filter(t=>Object.values(t.change).some(Boolean))}
// un paso «grupo» puede llevar piezas de raid: cuenta por sus piezas (2026-12-20)
const isRaid=t=>t.part==='raid'||t.part==='junto'||Object.values(t.change).some(x=>x&&!x.own&&x.e==='raid');
// Lo que puede llevar sin raid: también los pasos sin raid que el plan pone detrás de uno de raid, si ese hueco no lo ocupa ya la raid
// Lo que aún no puede llevar por su reputación (x.r) va con lo de raid: no se le sugiere todavía (Andrés, 2026-12-20)
function free(P){const raid=new Set();return moves(P).filter(t=>{const L=Object.keys(t.change);if(isRaid(t)||Object.values(t.change).some(x=>x&&x.r&&!x.own)){L.forEach(n=>raid.add(n));return false}return!L.some(n=>raid.has(n))})}
const add=L=>L.reduce((a,t)=>Object.fromEntries(Object.keys(t.gain).map(k=>[k,(a[k]||0)+t.gain[k]])),{});
// Listo para raid (Andrés, 2026-12-16): sin los encantamientos, nadie; solo se perdonan cabeza, pantalones y hombros
const FORGIVEN=['Head','Legs','Shoulders'],READY=95,GO=90;
// En tanks, la media de amenaza y aguante: sumándolas, el mismo corte era el doble de duro que en DPS (Andrés, 2026-12-16)
const mean=t=>'dps' in t?t.dps:'tps' in t?(t.tps-t.dtps)/2:0;
const score=P=>Math.min(100,Math.floor(100/((1+mean(P.enchanted)/100)*(1+mean(add(free(P)))/100))+.5));
// Tampoco cuentan para estar listo el escudo del Elemental ni, salvo en tanks, la capa: es un enchant menor (Andrés, 2026-12-18)
const forgiven=s=>[...FORGIVEN,...(s.role!=='tank'?['Back']:[]),...(/Elemental/.test(s.spec||'')?['Off Hand']:[])];
function phase(s,P,lists){const L=Object.keys(s.slots),un=L.filter(n=>!forgiven(s).includes(n)&&bare(s,n,lists)),v=score(P);
  const gap=SLOTS.filter(n=>!s.slots[n]&&(n!=='Off Hand'||free(P).some(t=>t.change[n])));
  const go=!un.length&&!gap.length;
  return{v,un,gap,k:!go||v<GO?0:v<READY||P.lone?1:2}}
const PHASE=['Preparándose','Puede ir a raid','Listo para raid'];
// Los paladines tank llevan dos sets (Andrés, 2026-12-16): P.kind, según llegue o no a la defensa de bosses; lo decide simular.py. P.lone: solo tiene el de amenaza
const KIND={defensa:'Defensa (bosses)',amenaza:'Amenaza (pulls y adds)'},DEF=440,LONE='falta el set de defensa';
const kindLine=P=>P.kind?`Set de ${P.kind==='defensa'?'defensa, para bosses':'amenaza, para pulls y adds'} · ${P.defense} de defensa`:'';
// Capa sin encantar en una spec que no la encanta en sus listas (casters): no cuenta para raid, pero se recomienda (Andrés, 2026-12-16)
function cape(s,n,lists){const {el,link}=Comun;return n==='Back'&&s.slots.Back&&!s.slots.Back.enchant&&!bare(s,n,lists)?[el('div','tag','Recomendado: ',link(WHB+'spell=20014','Greater Resistance'))]:[]}

// Un hueco de la ficha con la disposición del juego (Comun.sheet): pieza, encantamiento, estado frente a las listas y qué poner
const WHB='https://www.wowhead.com/forever/';
const DOT={ok:'BIS o equivalente',mid:'Mejorable',bad:'Cambiar',nd:'Sin lista para comparar'};
const pc=v=>(Math.abs(v)<.05?'':v>0?'+':'−')+Math.abs(v).toFixed(1).replace('.',',')+' %';
function ench(x,cls){const {el,link}=Comun,BASE=WHB;const m=/^spell:(\d+)$/.exec(x.enchant_id||'');return m?link(BASE+'spell='+m[1],x.enchant,cls):el('span',cls,x.enchant)}
// Lo que se le ha visto en esta spec: el enlace que subió y sus logs. Las piezas de sus otras specs cuentan al calcular su mejor equipo, pero
// no salen como opción (Andrés, 2026-12-15: en un Balance salía el equipo de Feral)
const wornIn=s=>new Set([s.subido?.slots,...(s.seen||[]).flatMap(([,,slots,others])=>[slots,...Object.values(others)])].flatMap(g=>Object.values(g||{})).map(x=>x.name));
// en: las listas de las que salen los enchants (healers: su BIS de site.json, que no se usa para las piezas)
// chk(set, hueco): otra forma de decidir el estado del hueco (healers: su lista BIS de site.json)
function slot(gear,n,lists,all,en=lists,chk){const {el,link}=Comun,BASE=WHB;const x=gear.slots[n],c=chk?.(gear,n)||check(gear,n,lists),we=en.map(l=>l.slots[n]).find(w=>w?.enchant),state=c.st||'nd';
const dot=el('i','d-'+state);dot.title=DOT[state];
const si=el('div','si',el('div','sl',n),x?link(BASE+'item='+x.id,x.name):el('span','muted','—'));
if(x?.enchant)si.append(ench(x,'en'));
if(bare(gear,n,en))si.append(el('span','en miss','— sin encantar —'),el('div','sv','Encantar con: ',ench(we)));
si.append(...cape(gear,n,en));
if(c.want)si.append(el('div','sv',c.st==='mid'?'Opción mejor: ':x?'Cambiar por: ':'Poner: ',link(BASE+'item='+c.want.id,c.want.name),...(gear.character&&ownedBy(gear,all).has(c.want.name)?[' (ya la tiene)']:[])));
const worn=wornIn(gear),alts=(gear.alts?.[n]||[]).filter((y,i,L)=>worn.has(y.name)&&L.findIndex(z=>z.name===y.name)===i);if(alts.length)si.append(Comun.options(alts.map(y=>[link(BASE+'item='+y.id,y.name),'dps' in y?pc(y.dps)+' DPS':'tps' in y?`${pc(y.tps)} amenaza · ${pc(y.dtps)} daño recibido`:''])));
return el('div','slot',el('div','ic',...(x?[Comun.whIcon(x.id)]:[]),dot),si)}
