const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
function setup(count=1) {
  const element=()=>({hidden:true,dataset:{},style:{},setAttribute(){},appendChild(){},remove(){},querySelector(){},
    classList:{add(){},remove(){}}});
  const misses=[],damage=[],ctx={Math:Object.create(Math),document:{getElementById:element,createElement:element,createElementNS:element},
    setTimeout:fn=>fn(),queueMicrotask:fn=>fn(),renderPosition(){},updatePanel(){},renderSpellPanel(){},clearHighlight(){},
    playMissAnimation:cell=>misses.push(cell),playFailureAnimation(){},playBiteAnimation(){},playCubeExplosion(){},
    playProjectileAnimation:(from,to,type,done)=>done(),removeDefeatedEntities(){}};
  ctx.window=ctx;vm.createContext(ctx);
  const data=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
  for(const file of ['gameState.js',...data,'combat.js','spellTargeting.js','spellLogic.js','movement.js'])
    vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
  require('./fixtures/trained-heroes.cjs')(ctx);
  ctx.CREATURE_TEMPLATES.warrior.baseGuaranteedEvasions=count;
  ctx.CREATURE_TEMPLATES.warrior.baseEVA=15;
  const caster=ctx.createCreature('wizard',{x:1,y:1}),target=ctx.createCreature('warrior',{x:2,y:1});
  target.attributes.luc=0;target.hp=target.maxHP=100;
  const state=ctx.gameState;state.entities=[caster,target];state.activeEntityId=caster.id;
  state.cells=Array.from({length:144},(_,i)=>Object.assign(element(),{dataset:{x:i%12,y:Math.floor(i/12)}}));
  for(let y=0;y<12;y++)for(let x=0;x<12;x++)state.terrain.set(`${x},${y}`,'grass');
  ctx.Math.random=()=>0.99;
  ctx.battleLog={miss(){},cast(){},damage:(...args)=>damage.push(args),applied(){},beginTurn(){},finishTurnStart(){},bonus(){}};
  ctx.cancelSpell=()=>{state.preparedSpellId=null;};
  const deps=()=>({...ctx,stateTypes:vm.runInContext('stateTypes',ctx)});
  const cast=(spell)=>ctx.applySpellEffect(spell,target.position,caster,deps());
  const attack={id:'test',abilityType:'weapon-strike',target:'any',baseAccuracy:100,baseCritChance:100,
    damageBase:10,damagePerStr:0,damageType:'physical',range:4,minRange:1,aoeSize:1};
  return {ctx,state,caster,target,deps,cast,attack,misses,damage};
}

test('guaranteed evasion is separate from percent EVA, spent once per attack and bypasses RNG',()=>{
  const {ctx,caster,target,attack}=setup(2);
  assert.equal(ctx.getEffectiveStat(target,'eva'),15);
  assert.equal(ctx.getGuaranteedEvasions(target),2);
  ctx.Math.random=()=>{throw Error('no random roll for guaranteed evasion');};
  for(const remaining of [1,0]) {
    for(let i=0;i<3;i++)assert.equal(ctx.getHitChance(attack,caster,target),0,'preview does not consume');
    assert.equal(ctx.shotHits(attack,caster,target),false);
    assert.equal(ctx.getGuaranteedEvasions(target),remaining);
  }
  assert.equal(ctx.getHitChance(attack,caster,target),86,'ATT 1 minus percent EVA 15');
  ctx.Math.random=()=>0;assert(ctx.shotHits(attack,caster,target));
  const other=ctx.createCreature('warrior',{x:3,y:1});
  assert.equal(ctx.getGuaranteedEvasions(other),2,'independent full stock at creation');
});

test('only the owner turn refills evasion; unused charges never accumulate',()=>{
  const {ctx,state,caster,target,attack}=setup(2);
  ctx.shotHits(attack,caster,target);
  let next=caster;ctx.turnQueue={activate:()=>next};
  ctx.beginTurn();assert.equal(ctx.getGuaranteedEvasions(target),1);
  next=target;ctx.beginTurn();assert.equal(ctx.getGuaranteedEvasions(target),2);
  ctx.beginTurn();assert.equal(ctx.getGuaranteedEvasions(target),2);
  assert.equal(target.guaranteedEvasionsUsed,0);assert.equal(state.activeEntityId,target.id);
});

test('melee and shot dodges prevent damage, crits, armor wear, ES loss and applied states',()=>{
  for(const kind of ['weapon','shot']) {
    const {ctx,caster,target,cast,attack,misses,damage}=setup();
    target.baseES=20;
    const before=target.armorSources.map(s=>s.durability),hp=target.hp;
    const spell={...attack,id:'poison-bite',stateId:'weak-poison',durationBase:3,
      ...(kind==='shot'?{abilityType:'spell',isShot:true,damageType:'fire'}:{})};
    cast(spell);
    assert.equal(target.hp,hp);assert.equal(target.baseES,20);
    assert.deepEqual(target.armorSources.map(s=>s.durability),before);
    assert.equal(target.states.length,0);assert.equal(damage.length,0);assert.equal(misses.length,1);
    assert.equal(ctx.getGuaranteedEvasions(target),0);
    ctx.Math.random=()=>0;cast(spell);assert.equal(damage.length,1,'next attack can hit');
    assert.equal(damage[0][3],true,'successful attack can crit only after the dodge is spent');
  }
});

test('non-shot spells and periodic damage bypass guaranteed evasion; allied tongue still never misses',()=>{
  const {ctx,target,caster,cast,attack}=setup();
  cast({...attack,abilityType:'spell',damageType:'fire'});
  assert(target.hp<100);assert.equal(ctx.getGuaranteedEvasions(target),1);
  ctx.applyDamage({damage:2,damageType:'poison'},target);
  assert.equal(ctx.getGuaranteedEvasions(target),1);
  const tongue={...attack,isTonguePull:true};
  assert.equal(ctx.getHitChance(tongue,caster,target),100);assert(ctx.shotHits(tongue,caster,target));
  assert.equal(ctx.getGuaranteedEvasions(target),1);
  caster.team='enemy';assert.equal(ctx.shotHits(tongue,caster,target),false);
  assert.equal(ctx.getGuaranteedEvasions(target),0);
});

test('failed spell casts spend AP and cooldown but do not consume target evasion',()=>{
  const {ctx,state,caster,target,deps}=setup();
  caster.sfc=100;ctx.Math.random=()=>0;
  const spell=caster.availableSpells.find(s=>s.id==='fire-shot'),before=caster.ap;
  ctx.battleLog.failure=()=>{};state.preparedSpellId=spell.id;
  assert(ctx.castSpell(state.cells[14],deps()));
  assert.equal(caster.ap,before-spell.apCost);assert.equal(spell.usesThisTurn,1);
  assert.equal(ctx.getGuaranteedEvasions(target),1);assert.equal(target.hp,100);
});

test('a guaranteed dodge still consumes the attacker AP and use limit',()=>{
  const {ctx,state,caster,target,deps,misses}=setup();
  const spell=caster.availableSpells.find(s=>s.id==='fire-shot'),before=caster.ap;
  state.preparedSpellId=spell.id;
  assert(ctx.castSpell(state.cells[14],deps()));
  assert.equal(caster.ap,before-spell.apCost);assert.equal(spell.usesThisTurn,1);
  assert.equal(ctx.getGuaranteedEvasions(target),0);assert.equal(target.hp,100);
  assert.equal(misses.length,1);
});

test('equipment and state capacities stack, but re-equipping does not replenish spent charges',()=>{
  const {ctx,target,caster,attack}=setup();
  target.Equipment.other1={modifiers:{guaranteedEvasions:1}};
  assert.equal(ctx.getGuaranteedEvasions(target),2);
  ctx.shotHits(attack,caster,target);ctx.shotHits(attack,caster,target);
  target.Equipment.other1=null;assert.equal(ctx.getGuaranteedEvasions(target),0);
  target.Equipment.other1={modifiers:{guaranteedEvasions:1}};assert.equal(ctx.getGuaranteedEvasions(target),0);
  ctx.applySpellOnEntity(target,{id:'extra-dodge',name:'Уклонение',duration:2,modifiers:{guaranteedEvasions:1},casterId:caster.id});
  assert.equal(ctx.getGuaranteedEvasions(target),1);
});

test('Sparks consume the primary dodge only once, and secondary targets can dodge their bounce',()=>{
  const {ctx,target,caster,deps,attack,state}=setup();
  const spell={...attack,abilityType:'spell',isShot:true,isSparks:true};
  const secondary=ctx.createCreature('warrior',{x:3,y:2});state.entities.push(secondary);
  let hit=ctx.shotHits(spell,caster,target);
  ctx.applySpellEffect(spell,target.position,caster,deps(),[secondary],hit);
  assert.equal(target.guaranteedEvasionsUsed,1);assert.equal(secondary.guaranteedEvasionsUsed,0,'missed primary cannot bounce');
  ctx.Math.random=()=>0;
  hit=ctx.shotHits(spell,caster,target);
  const hp=secondary.hp;
  ctx.applySpellEffect(spell,target.position,caster,deps(),[secondary],hit);
  assert.equal(secondary.hp,hp);assert.equal(ctx.getGuaranteedEvasions(secondary),0);
});
