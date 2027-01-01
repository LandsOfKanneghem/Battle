const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..');
function setup(){
 const timers=[],casts=[];
 const element=()=>({hidden:true,dataset:{},style:{setProperty(){}},setAttribute(){},appendChild(){},remove(){},querySelector(){return null;},classList:{add(){},remove(){}}});
 const ctx={document:{getElementById:element,createElement:element,createElementNS:element,querySelectorAll:()=>[]},Math:Object.create(Math),
 setTimeout:fn=>timers.push(fn),queueMicrotask:fn=>fn(),updatePanel(){},renderPosition(){},clearHighlight(){},renderSpellPanel(){},
 setCreatureFacing(){},playBiteAnimation(){},playMissAnimation(){},playFailureAnimation(){},playStateAnimation(){},playSpectralStrikeAnimation(){},playBonusAnimation(){},playDamageAnimation(){},
 playProjectileAnimation:(a,b,t,done)=>done()};ctx.window=ctx;vm.createContext(ctx);
 const data=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
 for(const file of ['gameState.js','lighting.js',...data,'mapEquipment.js','mapSpellBook.js','facing.js','cyclones.js','combat.js','mind.js','spellTargeting.js','spellLogic.js','movement.js','aiPlanner.js','ai.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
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
test('gaze checks WP after damage: 18 is safe, 17 triggers Fear; no dodge roll',()=>{
 for(const [wp,feared] of [[27,false],[26,true],[9,true]]){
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
 const h=setup();h.a.wp=26;h.effect(h.a);h.ctx.tickCasterEffects(h.actor.id);assert(h.ctx.isFeared(h.a));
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
 const h=setup();h.hide();h.a.wp=26;h.b.hp=80;h.turn();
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
    assert.equal(ctx.getEffectiveStat(unit, 'eva'), unit.baseEVA + unit.attributes.luc);
    assert.equal(ctx.applyState(unit, {id:'fear', duration:1, casterId:actor.id}), false);
    const hp = unit.hp;
    ctx.applyDamage({...gaze, damage:9}, unit, actor);
    assert.equal(unit.hp, hp - 9);
    assert.equal(unit.wp, 0);
  }
  hide();
  assert.ok(ctx.hasActiveState(actor, 'shadow-invisibility'));
});

test('Mind thresholds are absolute and inclusive, with no negative limit',()=>{
 const {ctx,actor,a}=setup();
 actor.attributes.cha=9; a.attributes.cha=3;
 const spells=vm.runInContext('SPELL_SCHOOLS.mind',ctx);
 for(const [id,base] of Object.entries({'mind-sleep':4,'mind-fear':16,suggestion:30,phantom:16})){
  const spell=spells.find(s=>s.id===id);
  assert.equal(spell.threshold,base);
  a.wp=base+6;
  assert(ctx.Mind.susceptible(actor,a,base));
  a.wp++;
  assert(!ctx.Mind.susceptible(actor,a,base));
  assert.equal(ctx.Mind.controlReason(actor,a,base),'Требуется ОВ: '+(base+6));
 }
 assert.equal(ctx.getSpellDamage(spells.find(s=>s.id==='will-pulse'),actor),4);
 assert.equal(ctx.getSpellDamage(spells.find(s=>s.id==='will-surge'),actor),12);
 a.attributes.cha=30; a.wp=0;
 assert.equal(ctx.Mind.limit(actor,a,8),0);
 assert(ctx.Mind.susceptible(actor,a,8));
 assert.equal(ctx.createCreature('monk',{x:0,y:0}).maxWP,16);
});

test('Sleep and Fear restore 15 + target CHA once on release, capped at max WP',()=>{
 const {ctx,a,actor}=setup();
 a.attributes.cha=5;
 for(const id of ['sleep','fear']){
  a.wp=3;
  ctx.applyState(a,{id,duration:1,casterId:actor.id});
  ctx.tickCasterEffects(a.id);
  assert.equal(a.wp,23);
  ctx.removeState(a,id);
  assert.equal(a.wp,23);
 }
 a.wp=95;
 ctx.applyState(a,{id:'sleep',duration:2,casterId:actor.id});
 ctx.Mind.wake(a);
 assert.equal(a.wp,100);
});

test('Target feedback distinguishes wrong side and immunity from numeric resistance',()=>{
 const {ctx,actor,a}=setup();
 assert.equal(ctx.spellTargetReason({target:'ally'},actor,a,false),'Требуемая цель: союзник');
 const attack={target:'enemy',damageType:'fire',damageBase:5};
 a.fire=100;
 assert.equal(ctx.spellTargetReason(attack,actor,a,true),null);
 a.damageImmunities=['fire'];
 assert.equal(ctx.spellTargetReason(attack,actor,a,true),'Иммунитет');
 assert.equal(ctx.spellTargetReason({...attack,pairedDamageType:'water'},actor,a,true),null);
 assert.equal(ctx.spellTargetReason({...attack,stateId:'chill'},actor,a,true),null);
});

test('Mind rank changes cost, cooldown, duration and will transfer without mutating apprentice values',()=>{
 const {ctx}=setup();
 const spells=vm.runInContext('SPELL_SCHOOLS.mind',ctx);
 for(const [id,key,base,expert] of [
  ['mind-sleep','apCost',4,3],['will-pulse','damageBase',4,6],
  ['feeblemind','maxCooldown',3,2],['ghost-touch','durationBase',2,3],['suggestion','maxCooldown',2,1]
 ]){
  const spell=spells.find(s=>s.id===id);
  const rank=n=>ctx.getSpellDefinitionForCaster(spell,{type:'wizard',skills:['mind-magic-'+n]});
  assert.equal(rank(2)[key],expert);
  assert.equal(rank(1)[key],base);
 }
});
