// Cálculo de los healers (pesos, stats y mejor equipo con lo que tiene). Viene de index.html y lo usan index.html y perfil.html (2026-12-19)
const Healers = (() => {
const IT = {};
const BASE={'druid|high-order-skyborne':{hp:2003,mana:2464,sta:70,int:100,spi:110,crit:3.47},'druid|tauren':{hp:2124,mana:2389,sta:72,int:95,spi:112,crit:3.39,hpm:1.05},'shaman|orc':{hp:2070,mana:2545,sta:97,int:87,spi:103,crit:3.77},'paladin|undead':{hp:2211,mana:2252,sta:101,int:68,spi:80,crit:4.64},'priest|undead':{hp:1727,mana:2866,sta:51,int:118,spi:130,crit:2.78}};
// Cura base / coeficiente del hechizo de cada clase. El paladín va con Flash of Light (308 / 0,429), que aprovecha más el +Healing
const KINT={druid:60,shaman:54,paladin:54,priest:59.2};
const ENCH={s13948:[0,0,0,0,0,0,1],i11649:[0,0,8,0,0,0],s15404:[0,8,0,0,0,0],i18330:[8,0,0,0,0,0],s22844:[8,0,0,0,0,0],i252487:[6,0,0,0,0,0],s1219579:[0,6,5,0,0,0],s1248636:[100,0,0,0,0,0],s1249058:[11,0,0,0,0,0],s13941:[0,3,3,0,0,3],s20025:[0,4,4,0,0,4],s20028:[0,10,0,0,0,0],s20011:[0,0,0,0,0,9],s20024:[0,0,5,0,0,0],s23802:[24,0,0,0,0,0],s23803:[0,0,22,0,0,0]};
// Maná por minuto casteando sin parar, con talentos: Healing Touch, Chain Heal, Flash of Light y Greater Heal a rango máximo
const SPEND={druid:15120,shaman:10935,paladin:5600,priest:14484};
const DEFTAL={druid:{'Heart of the Wild':5,'Living Spirit':3,'Reflection':3,'Bloom':1},shaman:{'Ancestral Knowledge':5,'Mindfulness':3,'Tidal Mastery':5},paladin:{'Divine Intellect':5,'Reverence':2,'Illumination':5,'Holy Power':5},priest:{'Mental Strength':5,'Meditation':3,'Spiritual Guidance':5,'Holy Specialization':5}};
// Por clase: x = cura base / coeficiente de las curas que usa, pesado por golpes × coeficiente; u = parte del maná que se gasta
// (1 − maná al acabar el boss, mediana); crit = lo que cura el extra del crítico frente a una cura normal (sobrecuración);
// out = parte del combate fuera de la regla de los 5 s. Medido en los logs de MEDIDO
const MODEL={druid:{x:1810,u:0.79,crit:0.88,out:{m2:0.08,m5:0.08,sp:0.08}},paladin:{x:850,u:0.58,crit:0.85,out:{m2:0.03,m5:0.03,sp:0.03}},priest:{x:950,u:0.68,crit:0.74,out:{m2:0.08,m5:0.08,sp:0.08}},shaman:{x:850,u:0.72,crit:0.82,out:{m2:0.07,m5:0.07,sp:0.07}}};
// Partes del combate: [clave, minutos, minutos lanzando sin parar (para el haste)]
const FIGHTS=[['m2',2,2],['m5',5,5],['sp',15,9]];
const REGEN_TALENT={druid:'Reflection',shaman:'Mindfulness',priest:'Meditation'};
// Stats del equipo (curación, Int, Spirit, MP5, % crit, Stamina, % haste): piezas, encantamientos y bonus de set
function gearStats(p){const G=[...Comun.setStats(p),0];
for(const g of Object.values(p.gear)){if(g.item.t==='item'&&IT[g.item.id])IT[g.item.id].v.forEach((x,k)=>G[k]+=x);const E=g.ench?.t&&ENCH[g.ench.t[0]+g.ench.id];if(E)E.forEach((x,k)=>G[k]+=x)}
return G}
// Pesos de un healer (Healing = 1) en cada parte del combate, con su equipo, raza y talentos. Todo se pasa a curación:
// X es lo que cura un hechizo tipo (cura base / coeficiente + Healing); el maná cura X / M por punto (M = el maná de todo el combate)
// y un 1 % de crítico, medio 1 % de X. Las fórmulas, en la pestaña Stats.
function calcP(p){
const c=p.cls,L=MODEL[c],k=KINT[c];
const race=((p.planner||'').match(/gear-planner\/[a-z]+\/([a-z\-]+)\//)||[])[1]||'';
const B=BASE[c+'|'+race]||Object.entries(BASE).find(([key])=>key.startsWith(c))[1];
const asum=!p.talents?.pts,T=asum?DEFTAL[c]:p.talents.pts,t=n=>T[n]||0;
const G=gearStats(p);
// Talentos que cuentan
const intP=.02*(t('Heart of the Wild')+t('Divine Intellect')+t('Mental Strength')+t('Ancestral Knowledge'));  // % de Int
const spiP=.05*t('Living Spirit')+(race==='human'?.1:0);  // % de Spirit
const reg=c==='paladin'?.15*t('Reverence'):t(REGEN_TALENT[c])/3*.5;  // parte de la regeneración por Spirit que sigue mientras lanzas
const healPerSpi=.05*t('Spiritual Guidance')+(t('Bloom')?.9:0);  // curación que da cada punto de Spirit
const tcrit=2*t("Nature's Majesty")+t('Tidal Mastery')+t('Holy Specialization');  // % de crítico
const critHeal=.005*(1+.1*t('Holy Power')+.03*t('Divine Aegis'))  // parte de X que cura un 1 % de crítico
const illum=.14*t('Illumination');  // Illumination: 20 % por punto de recuperar el 70 % del coste (WoWSims); va como maná
// Stats con el equipo
const Int=(B.int+G[1])*(1+intP),Spi=(B.spi+G[2])*(1+spiP),Sta=B.sta+G[5];
const Heal=G[0]+.05*t('Spiritual Guidance')*Spi,Mana=B.mana+(Int-B.int)*15,HP=B.hp+(Sta-B.sta)*15*(B.hpm||1),Crit=B.crit+(Int-B.int)/k+G[4]+tcrit;
const reg5=31.25+.625*Spi,MP5c=G[3]+reg5*reg,X=L.x+Heal;
const W={};
for(const [s,min,busy] of FIGHTS){
const rp=reg+(1-reg)*L.out[s];  // regeneración por Spirit que se cobra: mientras lanzas y fuera de la regla de los 5 s
const M=Mana+12*min*(G[3]+reg5*rp),U=L.us?L.u*L.us[s]:L.u,xm=X/M*U;  // us: maná que se gasta según dure el boss (2026-12-21)  // curación por punto de maná
const crit=X*critHeal*L.crit+(L.us?illum*.01*U*M*xm:X*.0014*t('Illumination')*L.crit);  // sin us, como antes (pesos de Nardur)
W[s]=[1,(1+intP)*(15*xm+crit/k),(1+spiP)*(7.5*rp*min*xm+healPerSpi),12*min*xm,crit,2,.01*X*Math.min(1,M/(busy*SPEND[c]))].map(v=>Math.round(v*10)/10)}
return {race,asum,T,Int,Spi,Sta,Heal,Mana,HP,Crit,MP5c,W,G}}
// Efectos de objetos pasados a stats con lo medido en 6 logs de Hyjal (2026-12-10). Cuentan al puntuar (valW), no en las stats del personaje.
// 19288 Darkmoon Card: Blue Dragon: 3 % por hechizo de +150 de Spirit 15 s; con 20-30 hechizos por minuto está activa el 14-20 % del combate = 25 Spirit
const ITEMFX={19288:[0,0,25,0,0,0]};
const dot=(v,w)=>v.reduce((a,x,k)=>a+x*w[k],0),valW=(it,w)=>it?dot(it.v,w)+(it.fx?dot(it.fx,w):0):0;
// De las piezas que tiene (la del set y las de sus logs), equipa las de más puntos en 5 min. Las demás quedan en p.alts.
// Sin contar el encantamiento, que se puede poner en cualquiera
// Con una pieza elegida en cada hueco (gear[hueco]) y sus opciones (cands[hueco]), cambia a piezas de un set si el equipo entero
// (piezas y bonus de todos sus sets, con los pesos w) sale ganando: así un set nuevo no rompe otro que da más. Solo huecos de
// una pieza: los sets de healer no llevan anillos ni armas. Devuelve los huecos cambiados
function setSwap(gear,cands,w){
const pts=g=>g?.item.t==='item'?valW(IT[g.item.id],w):-1,setOf=g=>g?.item.t==='item'&&Comun.setOf(g.item.id);
const names=Object.keys(cands).filter(n=>!/ [12]$|Hand$/.test(n)),sets=new Set(names.flatMap(n=>cands[n].map(setOf)).filter(Boolean));
const value=g=>{const have=new Map();let v=0;for(const n of names){v+=pts(g[n]);const s=setOf(g[n]);if(s)have.set(s,(have.get(s)||0)+1)}
for(const [s,t] of have)for(const [k,,b] of s.b)if(b&&k<=t)v+=dot(b,w);return v};
const changed=new Set();
for(let round=0;round<sets.size;round++){const now=value(gear);let best=null;
for(const s of sets){const swaps=names.filter(n=>setOf(gear[n])!==s).map(n=>{const g=cands[n].find(x=>setOf(x)===s);return g&&{n,g,loss:pts(gear[n])-pts(g)}}).filter(Boolean).sort((a,b)=>a.loss-b.loss);
for(let i=1;i<=swaps.length;i++){const g={...gear};for(const x of swaps.slice(0,i))g[x.n]=x.g;const gain=value(g)-now;if(gain>1e-9&&(!best||gain>best.gain))best={gain,g,ns:swaps.slice(0,i).map(x=>x.n)}}}
if(!best)break;Object.assign(gear,best.g);best.ns.forEach(n=>changed.add(n))}
return [...changed]}
function equip(p){const pts=g=>g&&g.item.t==='item'?valW(IT[g.item.id],p.W.m5):-1,kind=n=>n.replace(/ [12]$/,''),none={item:{st:'',txt:'—'},ench:{st:'',txt:''}};
const pool=names=>names.flatMap(n=>[p.gear[n],...(p.alts[n]||[])]).filter(g=>g&&g.item.t==='item').sort((a,b)=>pts(b)-pts(a)),alts={},rest=(n,L)=>{if(L.length)alts[n]=L};
for(const k of new Set(Object.keys(p.alts).map(kind))){if(/Hand$/.test(k))continue;
const names=Object.keys(p.gear).filter(n=>kind(n)===k),all=pool(names),win=all.slice(0,names.length),left=win.filter(g=>!names.some(n=>p.gear[n]===g));
for(const n of names)if(!win.includes(p.gear[n])&&left.length)p.gear[n]=left.shift();
rest(names.at(-1),all.slice(names.length))}
const M='Main Hand',O='Off Hand';if(p.alts[M]||p.alts[O]){const two=g=>IT[g.item.id]?.sl==='Two-Hand',m=pool([M]),o=pool([O]),one=m.find(g=>!two(g)),big=m.find(two);
const w=big&&(!one||pts(big)>pts(one)+Math.max(0,pts(o[0])))?[big,none]:[one||none,o[0]||none];[p.gear[M],p.gear[O]]=w;rest(M,m.filter(g=>g!==w[0]));rest(O,o.filter(g=>g!==w[1]))}
const before={...p.gear};for(const n of setSwap(p.gear,Object.fromEntries(Object.keys(p.gear).map(n=>[n,[p.gear[n],...(alts[n]||[])]])),p.W.m5))alts[n]=[before[n],...alts[n].filter(g=>g!==p.gear[n])];
p.alts=alts;p.C=calcP(p);p.W=p.C.W}
// Lo que dan los bonus activos de un set (Comun.setsOf) con los pesos w, y cuántos no se pueden valorar (procs). Andrés, 2026-12-19
const setPts=(w,x)=>{const v=[0,0,0,0,0,0];let un=0;for(const[t,,b]of x.b)if(x.have>=t){if(b)b.forEach((y,i)=>v[i]+=y);else un++}return{pts:valW({v},w),un}};
return {setPts,BASE,KINT,ENCH,SPEND,DEFTAL,MODEL,FIGHTS,REGEN_TALENT,gearStats,calcP,ITEMFX,dot,valW,setSwap,equip,IT};
})();
