const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),root=path.join(__dirname,'..');
function setup(skills=['sword-1','warfare-1','fencing-1','fencing-2'],kind='warrior'){
  const el=()=>({hidden:true,dataset:{},style:{},setAttribute(){},appendChild(){},remove(){},querySelector(){},classList:{add(){},remove(){}}});
  const ctx={Math:Object.create(Math),document:{getElementById:el,createElement:el,createElementNS:el},
    setTimeout:fn=>fn(),queueMicrotask:fn=>fn(),updatePanel(){},renderPosition(){},renderSpellPanel(){},clearHighlight(){},
    removeDefeatedEntities(){},playBiteAnimation(){},playMissAnimation(){},playFailureAnimation(){},playSwordStrikeAnimation(){},
    playProjectileAnimation:(from,to,type,done)=>done()};ctx.window=ctx;vm.createContext(ctx);
  const data=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
  for(const file of ['gameState.js',...data,'combat.js','spellTargeting.js','spellLogic.js','movement.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
  const hero=ctx.createCreature(kind,{x:1,y:1},{skills,equipment:{rightHand:'warrior-weapon',belt:'starter-belt'}});
  hero.attributes.str=4;hero.attributes.att=5;hero.attributes.luc=0;
  const target=ctx.createCreature('warrior',{x:2,y:1},{skills:['sword-1','warfare-1'],equipment:{rightHand:'warrior-weapon'}});
  target.team='enemy';target.attributes.luc=0;target.baseHP=1000;target.hpPerLevel=0;target.hp=target.maxHP=1000;
  const state=ctx.gameState;state.entities=[hero,target];state.activeEntityId=hero.id;
  state.cells=Array.from({length:144},(_,i)=>Object.assign(el(),{dataset:{x:i%12,y:Math.floor(i/12)}}));
  for(let y=0;y<12;y++)for(let x=0;x<12;x++)state.terrain.set(`${x},${y}`,'grass');
  ctx.Math.random=()=>0;ctx.cancelSpell=()=>{state.preparedSpellId=null;};ctx.resetSharedBackpack();
  const deps=()=>({...ctx,stateTypes:vm.runInContext('stateTypes',ctx)});
  const find=id=>hero.availableSpells.find(s=>s.id===id);
  const equip=(id,slot='rightHand')=>{
    if(id===null)return ctx.changeEquipment(hero,null,slot);
    let index=state.backpack.findIndex(i=>i?.id===id);
    if(index<0){index=state.backpack.length;state.backpack.push(ctx.createEquipmentItem(ctx.EQUIPMENT_ITEMS[id]));}
    return ctx.changeEquipment(hero,index,slot);
  };
  return {ctx,hero,target,state,deps,find,equip};
}

test('novice adds half ATT once to melee weapon damage, not innate attacks or spells',()=>{
  const {ctx,hero,find}=setup(['sword-1','warfare-1','fencing-1']);
  assert.equal(ctx.getSpellDamage(find('sword-strike'),hero),8); // floor(2 + 4 + .5*5)
  assert.equal(ctx.getSpellDamage(find('maiming-strike'),hero),6);
  assert.equal(ctx.getSpellDamage(find('charge'),hero,2),16); // ATT bonus is not multiplied by travel
  assert.equal(ctx.getGuaranteedEvasions(hero),0);assert(!find('disarming-strike'));
  assert.equal(ctx.getSpellDamage({abilityType:'weapon-strike',damageBase:2,damagePerStr:1},hero),6,'innate attack');
  assert.equal(ctx.getFencingDamageCoefficient({abilityType:'spell',isShot:true,fromEquipment:true},hero),0);
});

test('expert adds one guaranteed evasion and Disarm inherits the active weapon without a school or level',()=>{
  const {ctx,hero,find}=setup();
  const attack=find('sword-strike'),disarm=find('disarming-strike');
  assert.equal(ctx.getGuaranteedEvasions(hero),1);
  for(const key of ['damageBase','damagePerStr','damageType','baseAccuracy','baseCritChance','range','minRange','modifiable','noLOS','isAOE','aoeSize'])assert.equal(disarm[key],attack[key],key);
  assert.equal(disarm.apCost,attack.apCost+1);assert.equal(disarm.maxCooldown,3);assert.equal(disarm.maxUsesPerTurn,1);
  assert.equal(disarm.level,undefined);assert.equal(disarm.magicSchool,null);assert.equal(disarm.durationBase,1);
  assert.equal(ctx.getSpellDamage(disarm,hero),ctx.getSpellDamage(attack,hero));
  const mage=setup(['sword-1','fencing-1','fencing-2'],'wizard');assert(mage.find('disarming-strike'),'skill is not warrior-only');
});

test('Disarm ability and state share the new 64px icon regardless of equipped weapon',()=>{
  const {ctx,find,equip}=setup();const icon=find('disarming-strike').iconPath;
  const png=fs.readFileSync(path.join(root,icon));assert.equal(png.readUInt32BE(16),64);assert.equal(png.readUInt32BE(20),64);
  const state=vm.runInContext("stateTypes.get('disarmed')",ctx);assert(state.icon.includes(icon));
  assert(equip('iron-dagger'));assert.equal(find('disarming-strike').iconPath,icon);
  ctx.document.addEventListener=()=>{};
  vm.runInContext(fs.readFileSync(path.join(root,'homm2-graphics.js'),'utf8'),ctx);
  assert(state.icon.includes(icon),'graphics decoration preserves the shared state icon');
});

test('fencing ATT damage survives STR blocking and follows Weakness rounding',()=>{
  const {ctx,hero,target,deps,find}=setup(['sword-1','fencing-1']);
  target.attributes.str=3;target.blo=100;
  ctx.applyState(hero,{id:'weakness',duration:2,casterId:'opponent'});
  ctx.applySpellEffect(find('sword-strike'),target.position,hero,deps());
  assert.equal(target.hp,996); // floor((2 + (4 - 3) + .5*5)*.8) = 4
});

test('both hands occupied, a ranged weapon, a two-handed weapon or empty hands disable every fencing effect',()=>{
  const {ctx,hero,find,equip}=setup(['sword-1','shield-1','fencing-1','fencing-2']);
  assert(equip('shield','leftHand'));assert.equal(ctx.HeroSkillRules.fencingRank(hero),0);
  assert.equal(ctx.getSpellDamage(find('sword-strike'),hero),6);assert.equal(ctx.getGuaranteedEvasions(hero),0);
  assert(!ctx.canPrepareSpell(find('disarming-strike')));
  assert(equip(null,'leftHand'));assert(ctx.canPrepareSpell(find('disarming-strike')));
  for(const id of ['iron-greatsword','shortbow','simple-sling','throwing-darts']){
    assert(equip(id));assert.equal(ctx.HeroSkillRules.fencingRank(hero),0,id);
    assert.equal(ctx.getGuaranteedEvasions(hero),0);assert(!ctx.canPrepareSpell(find('disarming-strike')),id);
  }
  assert(equip(null));assert(!ctx.canPrepareSpell(find('disarming-strike')));
});

test('a paid Disarm damages and disables equipped weapon attacks and techniques, but keeps innate attacks and spells',()=>{
  const {ctx,hero,target,state,deps,find}=setup();const disarm=find('disarming-strike');
  state.preparedSpellId=disarm.id;assert(ctx.castSpell(state.cells[14],deps()));
  assert.equal(hero.ap,2);assert.equal(disarm.cooldown,3);assert.equal(disarm.usesThisTurn,1);
  assert.equal(target.hp,992);assert(ctx.hasActiveState(target,'disarmed'));
  state.activeEntityId=target.id;
  for(const spell of target.availableSpells)assert(!ctx.canPrepareSpell(spell),spell.name);
  const innate={...target.availableSpells[0],id:'innate',fromEquipment:false,requiresWeapon:false};target.availableSpells.push(innate);
  assert(ctx.canPrepareSpell(innate));
  const magic={...innate,id:'magic',abilityType:'spell'};target.availableSpells.push(magic);assert(ctx.canPrepareSpell(magic));
  ctx.tickCasterEffects(hero.id);assert(!ctx.hasActiveState(target,'disarmed'));
  assert(ctx.canPrepareSpell(target.availableSpells[0]));
});

test('Disarm has no effect on allies, misses or a lethal target, but a block does not cancel its state',()=>{
  for(const kind of ['ally','miss','dead','block']){
    const {ctx,hero,target,deps,find}=setup();const disarm=find('disarming-strike');
    if(kind==='ally'){target.team='ally';target.guaranteedEvasions=1;}
    if(kind==='dead')target.hp=1;
    if(kind==='block')target.guaranteedBlocks=1;
    ctx.applySpellEffect(disarm,target.position,hero,{...deps(),shotHits:()=>kind!=='miss'});
    assert.equal(ctx.hasActiveState(target,'disarmed'),kind==='block',kind);
    if(kind==='ally'){assert.equal(target.hp,1000);assert.equal(ctx.getGuaranteedEvasions(target),1);}
  }
});

test('disarming cooldown and spent fencing evasion survive every weapon and shield swap',()=>{
  const {ctx,hero,state,find,equip}=setup(['sword-1','shield-1','fencing-1','fencing-2']);
  find('disarming-strike').cooldown=3;find('disarming-strike').usesThisTurn=1;
  hero.guaranteedEvasionsUsed=1;
  assert(equip('shield','leftHand'));assert(equip(null,'leftHand'));
  assert(equip(null));assert(equip('iron-dagger'));assert(equip('warrior-weapon'));
  assert.equal(find('disarming-strike').cooldown,3);assert.equal(find('disarming-strike').usesThisTurn,1);
  assert.equal(ctx.getGuaranteedEvasions(hero),0);
  ctx.turnQueue={activate:()=>hero};ctx.beginTurn();
  assert.equal(find('disarming-strike').cooldown,2);assert.equal(ctx.getGuaranteedEvasions(hero),1);
});

test('Disarmed cannot be bypassed by swapping weapons; suppressed and expired states permit weapons again',()=>{
  const {ctx,hero,find,equip}=setup();
  ctx.applyState(hero,{id:'disarmed',duration:1,casterId:'opponent'});
  assert(equip('iron-dagger'));assert(!ctx.canPrepareSpell(find('disarming-strike')));
  assert(!ctx.canPrepareSpell(hero.availableSpells.find(s=>s.fromEquipment)));
  assert.equal(ctx.getGuaranteedEvasions(hero),0);
  hero.states.find(s=>s.id==='disarmed').suppressed=true;assert(ctx.canPrepareSpell(find('disarming-strike')));
  hero.states.find(s=>s.id==='disarmed').suppressed=false;ctx.tickCasterEffects('opponent');
  assert(ctx.canPrepareSpell(find('disarming-strike')));assert.equal(ctx.getGuaranteedEvasions(hero),1);
});
