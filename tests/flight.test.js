const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
function setup(){
 const node=()=>({style:{},setAttribute(){},appendChild(){},remove(){},classList:{add(){},remove(){}}});
 const timers=[];const ctx={document:{getElementById:node,createElement:node,createElementNS:node},setTimeout:fn=>timers.push(fn),updatePanel(){},renderPosition(){}};
 ctx.window=ctx;vm.createContext(ctx);
 const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
 for(const f of ['gameState.js',...scripts,'combat.js','movement.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
 const state=ctx.gameState;for(let y=0;y<12;y++)for(let x=0;x<12;x++)state.terrain.set(`${x},${y}`,'grass');
 const bat=ctx.createCreature('bat',{x:1,y:1});bat.team='ally';state.entities=[bat];state.activeEntityId=bat.id;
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
