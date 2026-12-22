const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..');
function setup(){
 const timers=[],casts=[];
 const element=()=>({hidden:true,dataset:{},style:{setProperty(){}},setAttribute(){},appendChild(){},remove(){},querySelector(){return null;},classList:{add(){},remove(){}}});
 const ctx={document:{getElementById:element,createElement:element,createElementNS:element,querySelectorAll:()=>[]},Math:Object.create(Math),
 setTimeout:fn=>timers.push(fn),queueMicrotask:fn=>fn(),updatePanel(){},renderPosition(){},clearHighlight(){},renderSpellPanel(){},
 playBiteAnimation(){},playMissAnimation(){},playFailureAnimation(){},playStateAnimation(){},playSpectralStrikeAnimation(){},playBonusAnimation(){},playDamageAnimation(){},
 playProjectileAnimation:(a,b,t,done)=>done()};ctx.window=ctx;vm.createContext(ctx);
 const data=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
 for(const file of ['gameState.js','lighting.js',...data,'combat.js','spellTargeting.js','spellLogic.js','movement.js','aiPlanner.js','ai.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
 const state=ctx.gameState;for(let y=0;y<12;y++)for(let x=0;x<12;x++)state.terrain.set(`${x},${y}`,'grass');state.cells=Array.from({length:144},element);
 const actor=ctx.createCreature('specter',{x:5,y:5});actor.team='enemy';actor.mp=0;actor.ap=6;
 const a=ctx.createCreature('wolf',{x:6,y:5}),b=ctx.createCreature('wolf',{x:5,y:7});
 for(const target of [a,b]){target.team='ally';target.baseHP=100;target.hpPerLevel=0;target.hp=target.maxHP=100;target.baseWP=100;target.wpPerLevel=0;target.maxWP=100;target.wp=50;target.baseES=0;}
 state.entities=[actor,a,b];state.activeEntityId=actor.id;state.turnVersion=1;
 ctx.Math.random=()=>.5;
 ctx.battleLog={cast:(c,s,t)=>casts.push([s.id,t.id]),damage(){},applied(){},failure(){},miss(){},beginTurn(){},finishTurnStart(){}};
 ctx.endTurn=()=>{state.activeEntityId=a.id;};ctx.removeDefeatedEntities=()=>{};
 ctx.spellDeps={...ctx,stateTypes:vm.runInContext('stateTypes',ctx)};
 const gaze=actor.availableSpells.find(s=>s.id==='terrifying-gaze');
 const effect=target=>ctx.applySpellEffect(gaze,target.position,actor,ctx.spellDeps);
 const hide=()=>ctx.applyState(actor,{id:'shadow-invisibility',duration:Infinity,casterId:actor.id});
 const flush=()=>{for(let i=0;timers.length;i++){assert(i<100,'turn must terminate');timers.shift()();}};
 const turn=()=>{ctx.runAI(actor);flush();};
 return {ctx,state,actor,a,b,gaze,effect,hide,turn,casts,flush,timers};
}
test('Specter copies Shadow stats and owns independent abilities and animation data',()=>{
 const {ctx,actor,gaze}=setup();const shadow=ctx.createCreature('shadow',{x:1,y:1});
 for(const key of ['level','maxHP','maxAP','maxMP','maxHitCount','maxSpellCasts'])assert.equal(actor[key],shadow[key],key);
 assert.equal(JSON.stringify(actor.attributes),JSON.stringify(shadow.attributes));assert.equal(actor.availableSpells.length,3);
 for(let i=0;i<2;i++){assert.notEqual(actor.availableSpells[i],shadow.availableSpells[i]);assert.equal(actor.availableSpells[i].id,shadow.availableSpells[i].id);}
 assert.equal(gaze.damageType,'will');assert.equal(gaze.apCost,3);assert.equal(gaze.maxUsesPerTurn,1);assert.equal(gaze.maxCooldown,0);
 assert.equal(gaze.range,5);assert.equal(gaze.minRange,1);assert.equal(gaze.modifiable,false);assert.equal(gaze.noLOS,false);
});
test('will damage scales with CHA, spends WP only, clamps at zero and cannot kill',()=>{
 const h=setup(),{ctx,actor,a,gaze}=h;actor.attributes.cha=4;actor.attributes.int=40;
 assert.equal(ctx.getSpellDamage(gaze,actor),12);a.wp=5;const hp=a.hp;
 ctx.applyDamage({...gaze,damage:12},a,actor);assert.equal(a.wp,0);assert.equal(a.hp,hp);assert.equal(a.deathPosition,undefined);
 a.wp=30;ctx.applyDamage({damage:4,damageType:'physical'},a,actor);assert.equal(a.wp,30);assert.equal(a.hp,hp-4);
});
test('will damage retains common ES absorption and supports mixed HP/WP damage parts',()=>{
 const {ctx,actor,a,gaze}=setup();a.baseES=4;
 ctx.applyDamage({...gaze,damage:9},a,actor);assert.equal(a.wp,45);assert.equal(a.hp,100);assert.equal(ctx.getCurrentES(a),0);
 ctx.applyDamage({damage:3,damageType:'dark',bonusDamage:[{damage:2,damageType:'will'}]},a,actor);
 assert.equal(a.hp,97);assert.equal(a.wp,43);
});
test('gaze checks WP after damage: 20 is safe, 19 triggers Fear; no dodge roll',()=>{
 for(const [wp,feared] of [[29,false],[28,true],[9,true]]){
  const h=setup();h.a.wp=wp;h.a.eva=100;h.a.guaranteedEvasions=100;h.ctx.Math.random=()=>.999;
  h.effect(h.a);assert.equal(h.a.hp,100);assert.equal(h.a.wp,Math.max(0,wp-9));assert.equal(h.ctx.isFeared(h.a),feared);
 }
});
test('gaze cannot harm an ally, requires LOS and uses immutable 1..5 range',()=>{
 const h=setup();h.a.team='enemy';h.effect(h.a);assert.equal(h.a.wp,50);h.a.team='ally';
 const can=()=>h.ctx.canTarget(h.a.position,h.gaze);
 h.state.preparedSpellId=h.gaze.id;assert(can());
 h.a.position={x:11,y:5};assert(!can());h.a.position={x:10,y:5};assert(can());
 h.state.obstacles.set('7,5','crate');assert(!can());
});
test('Fear survives the source turn, skips exactly the target next turn, and grants no damage immunity',()=>{
 const h=setup();h.a.wp=28;h.effect(h.a);h.ctx.tickCasterEffects(h.actor.id);assert(h.ctx.isFeared(h.a));
 h.ctx.applyDamage({damage:3,damageType:'physical'},h.a,h.actor);assert.equal(h.a.hp,97);
 h.a.ai=null;h.ctx.turnQueue={activate:()=>h.a};let skipped=0;h.ctx.endTurn=()=>skipped++;
 h.ctx.beginTurn();assert(h.state.isSkippingTurn);assert(!h.ctx.activeMover());h.flush();assert.equal(skipped,1);assert(!h.ctx.isFeared(h.a));
 h.ctx.beginTurn();assert.equal(h.state.isSkippingTurn,false);h.flush();assert.equal(skipped,1);
});
test('invisibility is the highest AI priority',()=>{
 const h=setup();h.a.hp=1;h.turn();assert.equal(h.casts[0][0],'turn-invisible');
});
test('AI chooses a kill within two strikes before fearing another target',()=>{
 const h=setup();h.hide();h.a.hp=16;h.a.wp=50;h.b.wp=1;
 h.turn();assert.deepEqual(h.casts,[['spectral-strike',h.a.id],['spectral-strike',h.a.id]]);assert.equal(h.a.hp,0);
});
test('AI chooses Fear before nonlethal HP damage',()=>{
 const h=setup();h.hide();h.a.wp=28;h.b.hp=80;h.turn();
 assert.deepEqual(h.casts[0],['terrifying-gaze',h.a.id]);assert(h.ctx.isFeared(h.a));assert.deepEqual(h.casts[1],['spectral-strike',h.b.id]);
});
test('fallback gazes at lowest WP then damages lowest HP',()=>{
 const h=setup();h.hide();h.a.wp=35;h.b.wp=60;h.b.hp=70;h.turn();
 assert.deepEqual(h.casts,[['terrifying-gaze',h.a.id],['spectral-strike',h.b.id]]);
});
test('AI never gazes at an already feared target, including when every target is feared',()=>{
 for(const all of [false,true]){
  const h=setup();h.hide();h.a.wp=1;h.ctx.applyState(h.a,{id:'fear',duration:1,casterId:h.actor.id});
  if(all)h.ctx.applyState(h.b,{id:'fear',duration:1,casterId:h.actor.id});
  h.turn();assert(!h.casts.some(([s,t])=>s==='terrifying-gaze'&&(all||t===h.a.id)));
 }
});
test('AI can move into a killing position before considering gaze',()=>{
 const h=setup();h.hide();h.actor.mp=1;h.a.position={x:10,y:5};h.a.hp=8;h.b.wp=1;
 const plan=h.ctx.planAIAction(h.actor);assert.equal(plan.kind,'move');
});

test('Spirits resist temporary states and take will damage as HP damage', () => {
  const {ctx, actor, gaze, hide} = setup();
  for (const type of ['specter', 'ghost-monk', 'vision']) {
    const unit = ctx.createCreature(type, {x: 4, y: 5});
    assert.equal(unit.maxWP, 0);
    assert.equal(unit.wp, 0);
    assert.ok(ctx.hasActiveState(unit, 'spirit'));
    assert.ok(ctx.getEffectiveStat(unit, 'eva') >= 50);
    assert.equal(ctx.applyState(unit, {id:'fear', duration:1, casterId:actor.id}), false);
    const hp = unit.hp;
    ctx.applyDamage({...gaze, damage:9}, unit, actor);
    assert.equal(unit.hp, hp - 9);
    assert.equal(unit.wp, 0);
  }
  hide();
  assert.ok(ctx.hasActiveState(actor, 'shadow-invisibility'));
});
