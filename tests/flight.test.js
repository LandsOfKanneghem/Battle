const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
function setup(type='bat'){
 const node=()=>({style:{},setAttribute(){},appendChild(){},remove(){},classList:{add(){},remove(){}}});
 const timers=[];const ctx={document:{getElementById:node,createElement:node,createElementNS:node},setTimeout:fn=>timers.push(fn),updatePanel(){},renderPosition(){}};
 ctx.window=ctx;vm.createContext(ctx);
 const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
 for(const f of ['gameState.js',...scripts,'combat.js','movement.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
 const state=ctx.gameState;for(let y=0;y<12;y++)for(let x=0;x<12;x++)state.terrain.set(`${x},${y}`,'grass');
 const bat=ctx.createCreature(type,{x:1,y:1});bat.team='ally';state.entities=[bat];state.activeEntityId=bat.id;
 return {ctx,state,bat,timers};
}
test('Bat copies Wolf stats and Turtle bite, with independent ability counters',()=>{
 const {ctx,bat}=setup(),wolf=ctx.createCreature('wolf',{x:8,y:8}),turtle=ctx.createCreature('dragon-turtle',{x:9,y:8});
 for(const [key,value]of Object.entries(ctx.CREATURE_TEMPLATES.wolf))if(typeof value==='number')assert.equal(ctx.CREATURE_TEMPLATES.bat[key],value,key);
 assert.deepEqual(JSON.parse(JSON.stringify(bat.attributes)),JSON.parse(JSON.stringify(wolf.attributes)));
 for(const key of ['maxHP','maxWP','maxAP','maxMP','maxHitCount','maxSpellCasts'])assert.equal(bat[key],wolf[key],key);
 const bite=bat.availableSpells[0],original=turtle.availableSpells[0];
 assert.equal(bat.availableSpells.length,1);assert.equal(bite.id,'bite');
 for(const key of Object.keys(original))if(key!=='name')assert.deepEqual(bite[key],original[key],key);
 bite.usesThisTurn++;assert.equal(original.usesThisTurn,0);assert(!bite.requiresWeapon);assert(!bite.level);
});
test('Flock is one independent creature with identical stats, Flight, bite and animation timings',()=>{
 const {ctx,state,bat:flock}=setup('bat-flock');
 const vampire=ctx.createCreature('bat',{x:8,y:8});
 assert.equal(vampire.name,'Летучая мышь - вампир');assert.equal(flock.name,'Летучие мыши');
 assert.equal(flock.type,'bat-flock');assert.equal(state.entities.length,1);
 for(const [key,value]of Object.entries(ctx.CREATURE_TEMPLATES.bat))if(typeof value==='number')assert.equal(ctx.CREATURE_TEMPLATES['bat-flock'][key],value,key);
 for(const key of ['attributes','innateStates','spells','spellPages'])assert.deepEqual(ctx.CREATURE_TEMPLATES['bat-flock'][key],ctx.CREATURE_TEMPLATES.bat[key],key);
 for(const key of ['maxHP','maxWP','maxAP','maxMP','maxHitCount','maxSpellCasts'])assert.equal(flock[key],vampire[key],key);
 flock.availableSpells[0].usesThisTurn++;assert.equal(vampire.availableSpells[0].usesThisTurn,0);
 const flight=flock.states.find(s=>s.id==='flight');assert(flight.permanent&&flight.unremovable);
 ctx.removeState(flock,'flight');assert(ctx.hasActiveState(flock,'flight'));
 flight.suppressed=true;assert(ctx.hasActiveState(vampire,'flight'));
 for(const kind of ['bat','bat-flock']){
  const a=ctx.CREATURE_TEMPLATES[kind].appearance;
  assert.equal(a.death.duration,450);assert.equal(a.animations.attackDuration,420);
  assert.equal(a.animations.idleDuration,360);
  for(const d of Object.values(a.animations.directions)){assert.equal(d.idleFrames.length,6);assert.equal(d.attack.length,6);}
  for(const file of [a.sprite,a.portrait,a.animations.spriteSheet,a.death.spriteSheet,...Object.values(a.death.corpseSprites)])assert(fs.existsSync(path.join(root,file)),file);
 }
});
test('Flock inherits legal Flight transit and cannot land on a creature, crate or water',()=>{
 const {ctx,state,bat:flock}=setup('bat-flock');
 state.entities.push(ctx.createCreature('wolf',{x:3,y:1}));state.obstacles.set('2,1','crate');state.terrain.set('4,1','deep-water');
 for(let y=0;y<12;y++)for(let x=0;x<12;x++)if(y!==1)state.terrain.set(`${x},${y}`,'void');
 const path=ctx.buildPath(flock.position,{x:5,y:1},flock);assert.equal(path.length,4);assert.equal(state.pathCost(path,flock),4);
 for(const p of path.slice(0,3)){assert(state.canTraverse(p,flock));assert(!state.canStop(p,flock));}
 assert(state.canStop(path[3],flock));assert(!state.canTraverse({x:1,y:0},flock));
});
test('Flight is permanent, unremovable, never expires; Heavy suppresses it just like Levitation',()=>{
 const {ctx,bat}=setup();const initial=bat.states.find(s=>s.id==='flight');assert(initial.permanent&&initial.unremovable);
 ctx.removeState(bat,'flight');for(let i=0;i<35;i++)ctx.tickCasterEffects(bat.id);
 assert(ctx.hasActiveState(bat,'flight'));assert.equal(bat.states.filter(s=>s.id==='flight').length,1);
 ctx.applyState(bat,{id:'heavy',duration:2,casterId:'enemy'});assert(!ctx.hasActiveState(bat,'flight'));
 assert(bat.states.includes(initial));ctx.applyState(bat,{id:'light',duration:2,casterId:'friend'});assert(ctx.hasActiveState(bat,'flight'));
});
test('Flight transits over creatures, crates and water but cannot land on any of them',()=>{
 const {ctx,state,bat}=setup();const wolf=ctx.createCreature('wolf',{x:3,y:1});state.entities.push(wolf);
 state.obstacles.set('2,1','crate');state.terrain.set('4,1','deep-water');
 for(const p of [{x:2,y:1},{x:3,y:1},{x:4,y:1}]){assert(state.canTraverse(p,bat));assert(!state.canStop(p,bat));assert.equal(ctx.buildPath(bat.position,p,bat),null);}
 assert.equal(state.entryCost({x:4,y:1},bat),1);
 for(let y=0;y<12;y++)for(let x=0;x<12;x++)if(y!==1)state.terrain.set(`${x},${y}`,'void');
 const path=ctx.buildPath(bat.position,{x:5,y:1},bat);assert.deepEqual(JSON.parse(JSON.stringify(path)),[{x:2,y:1},{x:3,y:1},{x:4,y:1},{x:5,y:1}]);
 assert.equal(state.pathCost(path,bat),4);
 const normal=ctx.createCreature('wolf',{x:1,y:1});assert.equal(ctx.buildPath(normal.position,{x:5,y:1},normal),null);
 ctx.applyState(normal,{id:'levitation',duration:5});assert(!state.canTraverse({x:2,y:1},normal));assert(!state.canTraverse({x:3,y:1},normal));assert(state.canTraverse({x:4,y:1},normal));
});
test('Flight cannot cross void walls, cut through corners, leave bounds, or make sand cheaper',()=>{
 const {ctx,state,bat}=setup();state.terrain.set('2,1','sand');assert.equal(state.entryCost({x:2,y:1},bat),2);
 for(let y=0;y<12;y++)state.terrain.set(`6,${y}`,'void');
 assert.equal(ctx.buildPath(bat.position,{x:7,y:1},bat),null);assert(!state.canTraverse({x:6,y:1},bat));
 for(const p of [{x:-1,y:1},{x:12,y:1},{x:1,y:-1},{x:1,y:12}]){state.terrain.set(state.keyOf(p),'grass');assert(!state.canTraverse(p,bat));}
 state.terrain.set('2,1','void');state.terrain.set('1,2','void');state.terrain.set('0,1','void');state.terrain.set('1,0','void');
 assert.equal(ctx.buildPath(bat.position,{x:2,y:2},bat),null);
});
test('Player flight spends MP per cell and reaches a free landing; insufficient MP never strands it',()=>{
 const {ctx,state,bat,timers}=setup();const blocker=ctx.createCreature('wolf',{x:3,y:1});state.entities.push(blocker);state.obstacles.set('2,1','crate');state.terrain.set('4,1','deep-water');
 const path=[{x:2,y:1},{x:3,y:1},{x:4,y:1},{x:5,y:1}];state.isMoving=true;state.stepQueue=path.map(p=>({...p}));bat.mp=3;
 ctx.takeStep();assert.equal(bat.position.x,1);assert.equal(bat.mp,3);assert(!state.isMoving);
 bat.mp=4;state.isMoving=true;state.stepQueue=path.map(p=>({...p}));ctx.takeStep();while(timers.length)timers.shift()();
 assert.equal(bat.position.x,5);assert.equal(bat.mp,0);assert(!state.isMoving);assert(state.canStop(bat.position,bat));
});
test('A concealed occupant cannot become the final landing or strand Flight above a crate',()=>{
 const {ctx,state,bat}=setup();const hidden=ctx.createCreature('shadow',{x:4,y:1});state.entities.push(hidden);ctx.applyState(hidden,{id:'invisibility',duration:2});
 state.obstacles.set('2,1','crate');state.obstacles.set('3,1','crate');
 assert(!state.canStop(hidden.position,bat));assert(state.canStop(hidden.position,bat,true));
 state.isMoving=true;state.stepQueue=[{x:2,y:1},{x:3,y:1},{x:4,y:1}];const mp=bat.mp;ctx.takeStep();
 assert.equal(bat.position.x,1);assert.equal(bat.mp,mp);assert(!state.isMoving);
});

test('Vampire polymorph is permanent, unremovable, suppressed by Heavy and restored afterwards',()=>{
 const {ctx,state,bat:vampire}=setup('vampire');const id='polymorph-bat';const effect=vampire.states.find(s=>s.id===id);
 assert(effect);assert.equal(effect.name,'Полиморф - Летучая мышь');assert(effect.permanent&&effect.unremovable);assert(state.isFlying(vampire));
 ctx.removeState(vampire,id);for(let i=0;i<30;i++)ctx.tickCasterEffects(vampire.id);assert(state.isFlying(vampire));
 ctx.applyState(vampire,{id:'heavy',duration:2,casterId:'enemy'});assert(!state.isFlying(vampire));assert(effect.suppressed);assert(vampire.states.includes(effect));
 ctx.removeState(vampire,'heavy');assert(state.isFlying(vampire));assert(!effect.suppressed);
 ctx.applyState(vampire,{id:'heavy',duration:2,casterId:'enemy'});ctx.applyState(vampire,{id:'light',duration:2,casterId:'ally'});assert(state.isFlying(vampire));
});
test('Vampire polymorph crosses occupied cells and water, needs a free dry landing and enough MP, never crosses walls',()=>{
 const {ctx,state,bat:vampire,timers}=setup('vampire');state.obstacles.set('2,1','crate');state.entities.push(ctx.createCreature('wolf',{x:3,y:1}));state.terrain.set('4,1','deep-water');
 for(let y=0;y<12;y++)for(let x=0;x<12;x++)if(y!==1)state.terrain.set(`${x},${y}`,'void');
 const dest={x:5,y:1};const path=ctx.buildPath(vampire.position,dest,vampire);assert.equal(path.length,4);assert(state.canStop(dest,vampire));
 for(const point of path.slice(0,3)){assert(state.canTraverse(point,vampire));assert(!state.canStop(point,vampire));assert.equal(ctx.buildPath(vampire.position,point,vampire),null);}
 assert(!state.canTraverse({x:1,y:0},vampire));assert(!state.canTraverse({x:-1,y:1},vampire));
 state.isMoving=true;state.stepQueue=path.map(p=>({...p}));vampire.mp=3;ctx.takeStep();assert.equal(vampire.position.x,1);assert.equal(vampire.mp,3);
 state.isMoving=true;state.stepQueue=path.map(p=>({...p}));vampire.mp=4;ctx.takeStep();while(timers.length)timers.shift()();assert.equal(vampire.position.x,5);assert.equal(vampire.mp,0);
 vampire.position={x:1,y:1};ctx.applyState(vampire,{id:'heavy',duration:2});assert.equal(ctx.buildPath(vampire.position,dest,vampire),null);
});
test('Vampire breastplate equips one independent2AC source with8 durability, worn and broken by actual hits',()=>{
 const {ctx,state,bat:vampire}=setup('vampire');const other=ctx.createCreature('vampire',{x:8,y:8});
 const chest=vampire.Equipment.chest;assert(chest);assert.equal(chest.id,'vampire-breastplate');assert.equal(chest.ac,2);assert.equal(chest.durability,8);
 assert.equal(ctx.getEffectiveStat(vampire,'sfc'),0,'breastplate must not add an unrequested casting penalty');
 assert.equal(vampire.armorSources[0],chest);assert.equal(ctx.getEffectiveStat(vampire,'ac'),2);assert.notEqual(chest,other.Equipment.chest);
 const hit={damage:4,damageType:'physical',abilityType:'weapon-strike',noCrit:true};const hp=vampire.hp;
 for(let i=0;i<8;i++){assert.equal(ctx.spellDamage(hit,vampire),2);ctx.applyDamage(hit,vampire);assert.equal(chest.durability,7-i);}
 assert.equal(vampire.hp,hp-16);assert.equal(ctx.getEffectiveStat(vampire,'ac'),0);ctx.applyDamage(hit,vampire);assert.equal(vampire.hp,hp-20);
 assert.equal(other.Equipment.chest.durability,8);assert.equal(ctx.EQUIPMENT_ITEMS['vampire-breastplate'].durability,undefined);
});
