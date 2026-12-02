const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),root=path.join(__dirname,'..');
function setup(skills=['shield-1','shield-2'],shield='shield'){
  const el=()=>({hidden:true,dataset:{},style:{},setAttribute(){},appendChild(){},remove(){},querySelector(){},classList:{add(){},remove(){}}});
  const ctx={Math:Object.create(Math),document:{getElementById:el,createElement:el,createElementNS:el},
    setTimeout:fn=>fn(),queueMicrotask:fn=>fn(),updatePanel(){},renderPosition(){},renderSpellPanel(){},clearHighlight(){},
    removeDefeatedEntities(){},playBiteAnimation(){},playMissAnimation(){},playFailureAnimation(){}};
  ctx.window=ctx;vm.createContext(ctx);
  const data=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
  for(const file of ['gameState.js',...data,'combat.js','spellTargeting.js','spellLogic.js','movement.js','aiPlanner.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
  const hero=ctx.createCreature('warrior',{x:1,y:1},{skills,equipment:{leftHand:shield,belt:'starter-belt'}});
  hero.attributes.str=6;hero.attributes.att=0;hero.attributes.luc=0;
  const target=ctx.createCreature('wolf',{x:2,y:1});target.baseHP=1000;target.hpPerLevel=0;target.hp=target.maxHP=1000;target.attributes.luc=0;
  const state=ctx.gameState;state.entities=[hero,target];state.activeEntityId=hero.id;
  state.cells=Array.from({length:144},(_,i)=>Object.assign(el(),{dataset:{x:i%12,y:Math.floor(i/12)}}));
  for(let y=0;y<12;y++)for(let x=0;x<12;x++)state.terrain.set(`${x},${y}`,'grass');
  ctx.cancelSpell=()=>{state.preparedSpellId=null;};ctx.Math.random=()=>0.99;ctx.resetSharedBackpack();
  const bash=()=>hero.availableSpells.find(s=>s.isShieldBash);
  const deps=()=>({...ctx,stateTypes:vm.runInContext('stateTypes',ctx)});
  return {ctx,hero,target,state,bash,deps};
}

test('novice equips a shield but cannot use its block; expert enables block and reduces shield SFC only',()=>{
  const {ctx,hero,bash}=setup([]);assert.equal(hero.Equipment.leftHand,null);assert(!bash());
  hero.skills=['shield-1'];hero.Equipment=ctx.createEquipment({leftHand:ctx.EQUIPMENT_ITEMS['lion-shield'],chest:ctx.EQUIPMENT_ITEMS['leather-vest']});
  assert.equal(ctx.getEffectiveStat(hero,'blo'),0);assert.equal(ctx.getEffectiveStat(hero,'sfc'),20);
  hero.blo=7;assert.equal(ctx.getEffectiveStat(hero,'blo'),7,'other block sources stay active');
  hero.skills.push('shield-2');assert.equal(ctx.getEffectiveStat(hero,'blo'),22);assert.equal(ctx.getEffectiveStat(hero,'sfc'),10);
  hero.Equipment.leftHand.durability=0;assert.equal(ctx.getEquipmentBonus(hero,'blo'),0,'a broken shield cannot block');
  assert.equal(ctx.getEffectiveStat(hero,'blo'),7,'block from other sources remains');
  assert.equal(ctx.getEffectiveStat(hero,'sfc'),10);
  assert.equal(ctx.HeroSkillRules.equipmentSpellFailure({equipmentType:'shield',spellFailure:5},hero),0);
  assert.equal(ctx.HeroSkillRules.equipmentSpellFailure({equipmentType:'shield',spellFailure:25},hero),15);
});

test('the breaking hit can use the shield block, but subsequent hits cannot; indestructible shields keep blocking',()=>{
  const {ctx,hero,target,bash}=setup(['shield-1','shield-2'],'lion-shield');
  hero.Equipment.leftHand.durability=1;
  const attack={abilityType:'weapon-strike',damageBase:10,damagePerStr:1,damage:12,damageType:'physical',noCrit:true};
  target.attributes.str=2;ctx.Math.random=()=>0;
  assert.equal(ctx.getBlockChance(attack,target,hero),15);
  const before=hero.hp,expected=ctx.damageBreakdown(attack,hero,target,false,true).hpDamage;
  ctx.applyDamage(attack,hero,target);
  assert.equal(hero.hp,before-expected);assert.equal(hero.Equipment.leftHand.durability,0);
  assert.equal(ctx.getEffectiveStat(hero,'blo'),0);assert.equal(ctx.getBlockChance(attack,target,hero),0);
  const after=hero.hp,unblocked=ctx.damageBreakdown(attack,hero,target,false,false).hpDamage;
  ctx.Math.random=()=>{throw Error('broken shield must not roll block');};
  ctx.applyDamage(attack,hero,target);assert.equal(hero.hp,after-unblocked);
  assert(ctx.canPrepareSpell(bash()),'the change affects blocking, not shield abilities');
  hero.Equipment.leftHand.indestructible=true;
  assert.equal(ctx.getEquipmentBonus(hero,'blo'),15,'zero durability does not break an indestructible item');
});

test('Shield Bash is a level-less ability with fixed range and its own AP, use and cooldown counters',()=>{
  const {ctx,hero,target,state,bash,deps}=setup();const spell=bash();
  assert.equal(spell.abilityType,'ability');assert.equal(spell.magicSchool,null);assert.equal(spell.level,undefined);
  assert.equal(spell.damageBase,0);assert.equal(spell.damagePerStr,1);assert.equal(spell.damageType,'physical');
  assert.equal(spell.apCost,3);assert.equal(spell.maxCooldown,3);assert.equal(spell.maxUsesPerTurn,1);
  assert.equal(spell.range,1);assert.equal(spell.minRange,1);assert.equal(spell.modifiable,false);assert.equal(spell.noLOS,false);
  hero.ra=100;assert(!ctx.canTarget({x:3,y:1},spell));assert(!ctx.canTarget({x:2,y:2},spell));
  state.preparedSpellId=spell.id;assert(ctx.castSpell(state.cells[14],deps()));
  assert.equal(hero.ap,3);assert.equal(spell.cooldown,3);assert.equal(spell.usesThisTurn,1);
  assert.equal(target.hp,994);assert.deepEqual({...target.position},{x:4,y:1});
});

test('Bash bypasses weapon hit checks, evasion, blocks and AC, but physical resistance still applies',()=>{
  const {ctx,hero,target,state,bash,deps}=setup();target.blo=100;target.guaranteedBlocks=1;target.guaranteedEvasions=1;
  target.eva=1000;target.ac=100;target.physical=1;
  ctx.Math.random=()=>{throw Error('no accuracy, evasion or block roll for a zero-CRI ability');};
  state.preparedSpellId=bash().id;assert(ctx.castSpell(state.cells[14],deps()));
  assert.equal(target.hp,995);assert.equal(ctx.getGuaranteedBlocks(target),1);assert.equal(ctx.getGuaranteedEvasions(target),1);
  assert.deepEqual({...target.position},{x:4,y:1});
});

test('Bash damages and pushes either side; Heavy prevents movement but keeps damage',()=>{
  for(const kind of ['ally','heavy','dead']){
    const {ctx,hero,target,bash,deps}=setup();
    if(kind==='ally')target.team='ally';
    if(kind==='heavy')ctx.applyState(target,{id:'heavy',duration:2,casterId:'enemy'});
    if(kind==='dead')target.hp=1;
    ctx.applySpellEffect(bash(),target.position,hero,deps());
    assert.equal(target.hp,kind==='dead'?0:994,kind);
    assert.deepEqual({...target.position},kind==='ally'?{x:4,y:1}:{x:2,y:1},kind);
  }
});

test('push stops before walls, water, crates, creatures and map edges, without jumping over blockers',()=>{
  for(const kind of ['void','water','crate','creature'])for(const distance of [1,2]){
    const {ctx,hero,target,state}=setup();const x=2+distance,key=`${x},1`;
    if(kind==='void')state.terrain.set(key,'void');
    if(kind==='water')state.terrain.set(key,'shallow-water');
    if(kind==='crate')state.obstacles.set(key,'crate');
    if(kind==='creature')state.entities.push(ctx.createCreature('wolf',{x,y:1}));
    assert.deepEqual({...ctx.getShieldBashDestination(hero,target)},{x:distance===1?2:3,y:1},`${kind} ${distance}`);
  }
  const {ctx,hero,target}=setup();hero.position={x:10,y:1};target.position={x:11,y:1};
  assert.deepEqual({...ctx.getShieldBashDestination(hero,target)},{x:11,y:1});
  hero.position={x:4,y:5};target.position={x:4,y:4};assert.deepEqual({...ctx.getShieldBashDestination(hero,target)},{x:4,y:2});
});

test('requires an equipped shield and expert rank; Disarmed does not prevent shield use and swaps preserve cooldown',()=>{
  const {ctx,hero,state,bash}=setup();bash().cooldown=3;bash().usesThisTurn=1;
  assert(ctx.changeEquipment(hero,null,'leftHand'));assert(!ctx.canPrepareSpell(bash()));
  assert.equal(bash().cooldown,3);
  assert(ctx.changeEquipment(hero,state.backpack.findIndex(i=>i?.id==='wood-buckler'),'leftHand'));
  assert.equal(bash().cooldown,3);assert.equal(bash().usesThisTurn,1);
  bash().cooldown=0;bash().usesThisTurn=0;
  ctx.applyState(hero,{id:'disarmed',duration:1,casterId:'enemy'});assert(ctx.canPrepareSpell(bash()));
  hero.skills=['shield-1'];assert(!ctx.canPrepareSpell(bash()));
});

test('AI plans knockback in snapshots without moving live creatures or spending live AP',()=>{
  const {ctx,hero,target,bash}=setup();hero.availableSpells=[bash()];hero.mp=0;
  const plan=ctx.planAIAction(hero);assert.equal(plan.spellId,'shield-bash');
  assert.deepEqual({...target.position},{x:2,y:1});assert.equal(hero.ap,6);assert.equal(bash().cooldown,0);
});
