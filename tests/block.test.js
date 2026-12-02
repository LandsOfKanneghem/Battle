const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),root=path.join(__dirname,'..');
function setup(){
  const element=()=>({hidden:true,dataset:{},style:{},setAttribute(){},appendChild(){},remove(){},querySelector(){},classList:{add(){},remove(){}}});
  const events=[],ctx={Math:Object.create(Math),document:{getElementById:element,createElement:element,createElementNS:element},
    setTimeout:fn=>fn(),queueMicrotask:fn=>fn(),updatePanel(){},renderPosition(){},renderSpellPanel(){},clearHighlight(){},
    playMissAnimation(){},playFailureAnimation(){},playBiteAnimation(){},removeDefeatedEntities(){},runAI(){}};
  ctx.window=ctx;vm.createContext(ctx);
  const data=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
  for(const file of ['gameState.js',...data,'combat.js','spellTargeting.js','spellLogic.js','movement.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  const state=ctx.gameState;state.cells=Array.from({length:144},(_,i)=>Object.assign(element(),{dataset:{x:i%12,y:Math.floor(i/12)}}));
  for(let y=0;y<12;y++)for(let x=0;x<12;x++)state.terrain.set(`${x},${y}`,'grass');
  const attacker=ctx.createCreature('wolf',{x:1,y:1}),target=ctx.createCreature('wolf',{x:2,y:1});
  attacker.attributes.str=10;attacker.attributes.att=0;attacker.attributes.luc=0;
  target.attributes.str=5;target.attributes.luc=0;target.baseHP=1000;target.hpPerLevel=0;target.hp=target.maxHP=1000;
  state.entities=[attacker,target];state.activeEntityId=attacker.id;
  ctx.battleLog={block:(...a)=>events.push(a),damage(){},miss(){},applied(){},beginTurn(){},finishTurnStart(){},bonus(){}};
  ctx.Math.random=()=>0.99;
  const spell={abilityType:'weapon-strike',target:'any',damageBase:6,damagePerStr:1,damageType:'physical',baseAccuracy:100,baseCritChance:0,range:6,aoeSize:1};
  const prepared=(s=spell)=>({...s,damage:ctx.getSpellDamage(s,attacker,s.movementCells??0)});
  const deps=()=>({...ctx,stateTypes:vm.runInContext('stateTypes',ctx)});
  return {ctx,state,attacker,target,spell,prepared,deps,events};
}

test('block first cancels attacker STR, then remaining defender STR cancels physical damage one for one',()=>{
  const {ctx,attacker,target,spell,prepared}=setup();target.blo=100;
  for(const per of [0,0.5,1,2])for(const defense of [0,5,10,15,40]){
    target.attributes.str=defense;
    const expected=Math.max(0,Math.floor(6+per*Math.max(0,10-defense))-Math.max(0,defense-10));
    assert.equal(ctx.spellDamage(prepared({...spell,damagePerStr:per}),target,attacker),expected,`STR ${defense}, X ${per}`);
  }
});

test('block affects only physical weapon components and leaves elemental, poison and enchanted damage intact',()=>{
  const {ctx,attacker,target,spell,prepared}=setup();target.blo=100;target.attributes.str=15;
  attacker.appliedEffects.push({isEnchantStones:true,duration:3,stoneDamageBonus:2});
  const attack=prepared({...spell,isShot:true,projectileType:'sling-stone',bonusDamage:[{damage:3,damageType:'poison'},{damage:4,damageType:'fire'}]});
  const result=ctx.damageBreakdown(attack,target,attacker,true);
  assert.equal(result.hpDamage,10); // 1 physical + 3 poison + 4 fire + 2 earth
  assert.deepEqual(Array.from(result.parts,p=>p.amount),[1,3,4,2]);
  for(const type of ['fire','water','air','earth','poison','light','dark']){
    const nonphysical=prepared({...spell,damageType:type});target.guaranteedBlocks=1;
    assert.equal(ctx.getBlockChance(nonphysical,attacker,target),0);
    assert.equal(ctx.spellDamage(nonphysical,target,attacker),16);
    ctx.applyDamage(nonphysical,target,attacker);assert.equal(ctx.getGuaranteedBlocks(target),1);
  }
  for(const abilityType of ['ability','spell',undefined]){
    const nonweapon=prepared({...spell,abilityType,damagePerInt:0});
    assert.equal(ctx.getBlockChance(nonweapon,attacker,target),0);
    assert.equal(ctx.spellDamage(nonweapon,target,attacker),nonweapon.damage);
  }
});

test('blocking precedes AC and physical resistance, including vulnerabilities and zero damage',()=>{
  const {ctx,attacker,target,prepared}=setup();target.blo=100;target.ac=2;target.physical=1;
  assert.equal(ctx.spellDamage(prepared(),target,attacker),8); // 16 - 5 STR - 2 AC - 1 resistance
  target.physical=-1;assert.equal(ctx.spellDamage(prepared(),target,attacker),10);
  target.attributes.str=15;target.physical=1;
  assert.equal(ctx.spellDamage(prepared(),target,attacker),0);
});

test('guaranteed block is spent only by landed physical weapon attacks and then percent BLO rolls',()=>{
  const {ctx,target,attacker,spell,prepared,events}=setup();target.guaranteedBlocks=1;target.blo=25;
  ctx.Math.random=()=>{throw Error('guaranteed block must not roll RNG');};
  for(let i=0;i<3;i++)assert.equal(ctx.spellDamage(prepared(),target,attacker),11);
  assert.equal(ctx.getGuaranteedBlocks(target),1);
  ctx.applyDamage(prepared(),target,attacker);assert.equal(target.hp,989);assert.equal(ctx.getGuaranteedBlocks(target),0);
  assert.equal(events.length,1);
  ctx.Math.random=()=>0.2499;ctx.applyDamage(prepared(),target,attacker);assert.equal(target.hp,978);
  ctx.Math.random=()=>0.25;ctx.applyDamage(prepared(),target,attacker);assert.equal(target.hp,962);
  target.guaranteedBlocksUsed=0;target.guaranteedEvasions=1;
  ctx.applySpellEffect(spell,target.position,attacker,{...ctx,stateTypes:vm.runInContext('stateTypes',ctx)});
  assert.equal(ctx.getGuaranteedBlocks(target),1);assert.equal(ctx.getGuaranteedEvasions(target),0);
  ctx.Math.random=()=>0.99;
  ctx.applySpellEffect({...spell,baseAccuracy:0},target.position,attacker,{...ctx,stateTypes:vm.runInContext('stateTypes',ctx)});
  assert.equal(ctx.getGuaranteedBlocks(target),1,'ordinary miss does not consume a block either');
});

test('owner turn restores blocks without accumulation; gear swaps do not replenish spent blocks',()=>{
  const {ctx,target,attacker,spell}=setup();target.guaranteedBlocks=1;
  target.Equipment.other1={modifiers:{guaranteedBlocks:1,blo:15}};
  assert.equal(ctx.getGuaranteedBlocks(target),2);assert.equal(ctx.getEffectiveStat(target,'blo'),15);
  ctx.consumeGuaranteedBlock(spell,attacker,target);
  target.Equipment.other1=null;assert.equal(ctx.getGuaranteedBlocks(target),0);
  target.Equipment.other1={modifiers:{guaranteedBlocks:1}};assert.equal(ctx.getGuaranteedBlocks(target),1);
  let next=attacker;ctx.turnQueue={activate:()=>next};ctx.beginTurn();assert.equal(ctx.getGuaranteedBlocks(target),1);
  next=target;ctx.beginTurn();assert.equal(ctx.getGuaranteedBlocks(target),2);
  ctx.beginTurn();assert.equal(ctx.getGuaranteedBlocks(target),2);
});

test('weakness, charge STR per travelled cell, fractional coefficients and untrained weapons use the same block formula',()=>{
  const {ctx,attacker,target,spell,prepared}=setup();target.blo=100;
  const charge=prepared({...spell,isCharge:true,movementCells:2});
  assert.equal(ctx.spellDamage(charge,target,attacker),21); // 6 + (10 - 5) * 3
  const weak={...charge,damage:28,damageMultiplier:0.8};
  assert.equal(ctx.spellDamage(weak,target,attacker),16); // floor((6 + 5*3)*.8)
  const hero=ctx.createCreature('warrior',{x:3,y:1},{skills:[]});hero.attributes.str=10;
  const untrained={...spell,weaponType:'sword',damage:6};
  assert.equal(ctx.spellDamage(untrained,target,hero),6);
  target.attributes.str=15;assert.equal(ctx.spellDamage(untrained,target,hero),1);
});

test('blocking reduces damage without cancelling weapon states or armor wear',()=>{
  const {ctx,target,attacker,spell,deps}=setup();target.guaranteedBlocks=1;
  target.armorSources=[{ac:0,durability:5,maxDurability:5}];
  const bite={...spell,id:'poison-bite',stateId:'weak-poison',durationBase:3};
  ctx.Math.random=()=>0;
  ctx.applySpellEffect(bite,target.position,attacker,deps());
  assert.equal(target.hp,989);assert(ctx.hasActiveState(target,'weak-poison'));
  assert.equal(target.armorSources[0].durability,4);assert.equal(ctx.getGuaranteedBlocks(target),0);
});
