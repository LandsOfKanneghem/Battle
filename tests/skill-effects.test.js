const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
function setup(type = 'wizard', skills = [], progression) {
  const element = () => ({ dataset: {}, style: {}, setAttribute() {}, appendChild() {}, remove() {}, querySelector() {},
    classList: { add() {}, remove() {} } });
  const ctx = { document: { getElementById: element, createElement: element, createElementNS: element },
    setTimeout: fn => fn(), queueMicrotask: fn => fn(), renderPosition() {}, updatePanel() {}, removeDefeatedEntities() {},
    playCubeExplosion() {}, playBiteAnimation() {}, playMissAnimation() {}, playFailureAnimation() {}, highlightSpellRange() {},
    playProjectileAnimation(from, to, kind, callback) { callback(); } };
  ctx.window = ctx; vm.createContext(ctx);
  const data = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m => m[1]);
  for (const file of ['gameState.js', ...data, 'mapObjects.js', 'mapEquipment.js', 'heroProgression.js', 'heroSkills.js',
    'combat.js', 'spellTargeting.js', 'spellLogic.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx);
  const hero = ctx.createCreature(type, { x: 1, y: 1 }, { skills, ...(progression ? { progression } : {}) });
  const state = ctx.gameState;
  ctx.highlightSpellRange = () => {};
  ctx.clearHighlight = () => {};
  state.entities = [hero]; state.activeEntityId = hero.id;
  state.cells = Array.from({ length: 144 }, (_, index) => Object.assign(element(), { dataset: { x: index % 12, y: Math.floor(index / 12) } }));
  for (let y=0;y<12;y++) for (let x=0;x<12;x++) state.terrain.set(`${x},${y}`, 'grass');
  ctx.cancelSpell = () => { state.preparedSpellId = null; };
  ctx.resetSharedBackpack();
  const index = id => state.backpack.findIndex(item => item?.id === id);
  const deps = () => ({ ...ctx, stateTypes: vm.runInContext('stateTypes', ctx), shotHits: () => true });
  return { ctx, hero, state, index, deps };
}

test('only hero spells and explicitly levelled warrior techniques have levels', () => {
  const { ctx } = setup();
  const common = vm.runInContext('[...SPELL_DEFINITIONS,...MONK_SPELLS]',ctx);
  for (const spell of common) if(spell.abilityType==='spell') assert.equal(spell.level,1,spell.id);
  for (const template of Object.values(ctx.CREATURE_TEMPLATES)) {
    for (const spell of template.spells ?? []) {
      if(!template.Equipment) assert.equal(spell.level,undefined,`${template.type}: ${spell.id}`);
      else assert.equal(spell.level,1,spell.id);
    }
  }
  for (const item of Object.values(ctx.EQUIPMENT_ITEMS)) if(item.attack) assert.equal(item.attack.level,undefined,item.id);
  for (const spell of ctx.CREATURE_TEMPLATES.druid.spells) assert.equal(spell.magicSchool,'nature');
});

test('skill-less spells stay in the book but cannot prepare or spend AP; higher ranks unlock the matching level', () => {
  const { ctx, hero, state, deps }=setup();
  const fire=hero.availableSpells.find(spell=>spell.id==='fire-shot');
  const bookCount=hero.availableSpells.length,ap=hero.ap;
  state.preparedSpellId=fire.id;
  assert(!ctx.canPrepareSpell(fire));
  assert(!ctx.castSpell(state.cells[1*12+3],deps()));
  assert.equal(hero.ap,ap);assert.equal(fire.cooldown,0);assert.equal(hero.availableSpells.length,bookCount);
  hero.skills=['fire-magic-1'];assert(ctx.canPrepareSpell(fire));
  fire.level=2;assert(!ctx.canPrepareSpell(fire));
  hero.skills.push('fire-magic-2');assert(ctx.canPrepareSpell(fire));
  fire.level=3;assert(!ctx.canPrepareSpell(fire));
  hero.skills.push('fire-magic-3');assert(ctx.canPrepareSpell(fire));
});

test('warrior may use an untrained sword but still needs Warfare for levelled techniques', () => {
  const { ctx, hero, index }=setup('warrior');
  assert.equal(hero.Equipment.rightHand.id,'warrior-weapon');assert.equal(hero.Equipment.leftHand,null);assert.equal(hero.Equipment.chest,null);
  assert(ctx.changeEquipment(hero,index('worn-shortsword'),'rightHand'));
  assert(!ctx.changeEquipment(hero,index('wood-buckler'),'leftHand'));
  hero.skills=['sword-1'];assert.equal(hero.Equipment.rightHand.id,'worn-shortsword');
  const ordinary=hero.availableSpells.find(spell=>spell.fromEquipment),charge=hero.availableSpells.find(spell=>spell.isCharge);
  assert(ctx.canPrepareSpell(ordinary));assert(!ctx.canPrepareSpell(charge));
  hero.skills.push('warfare-1');assert(ctx.canPrepareSpell(charge));
  hero.skills=[];assert(ctx.canPrepareSpell(ordinary));assert.equal(ctx.getWeaponProficiency(ordinary,hero).strength,false);
  const reload=ctx.createCreature('warrior',{x:2,y:1},{equipment:{rightHand:'warrior-weapon',chest:'body-armor',leftHand:'shield'},skills:[]});
  assert.equal(reload.Equipment.rightHand.id,'warrior-weapon');assert.equal(reload.Equipment.chest,null);assert.equal(reload.Equipment.leftHand,null);
});

test('Quick Hands affects actual healing, zero-AP bandages and prepared mixture payment', () => {
  const { ctx, hero, state, index, deps }=setup('wizard',['quick-hands']);
  hero.hp-=10;hero.ap=1;
  assert(ctx.changeConsumable(hero,index('healing-potion'),0));
  assert(ctx.useConsumable(hero,0));assert.equal(hero.ap,0);assert.equal(hero.hp,hero.maxHP);
  ctx.applyState(hero,{id:'bleeding',duration:3,casterId:'enemy'});
  assert(ctx.changeConsumable(hero,index('bandages'),0));
  assert(ctx.canUseConsumable(hero,0));assert(ctx.useConsumable(hero,0));assert.equal(hero.ap,0);
  assert(!hero.states.some(s=>s.id==='bleeding'));
  hero.ap=1;assert(ctx.changeConsumable(hero,index('volatile-mixture'),0));
  assert(ctx.useConsumable(hero,0));assert.equal(hero.ap,1);
  const spell=ctx.getPreparedSpell();assert.equal(spell.apCost,1);assert(ctx.canPrepareSpell(spell));
  assert(ctx.castSpell(state.cells[3*12+3],deps()));
  assert.equal(hero.ap,0);assert.equal(hero.consumables[0],null);assert.equal(state.pendingConsumable,null);
});

test('without Quick Hands the same AP does not pay for a potion or bandage', () => {
  const { ctx, hero, index }=setup();hero.ap=1;
  assert(ctx.changeConsumable(hero,index('healing-potion'),0));assert(!ctx.useConsumable(hero,0));assert.equal(hero.ap,1);
  assert(ctx.changeConsumable(hero,index('bandages'),1));hero.ap=0;
  assert(!ctx.useConsumable(hero,1));assert.equal(hero.consumables[1].id,'bandages');
});

test('bonus allocations become real combat attributes and derived resources', () => {
  const { ctx }=setup();
  const progression=ctx.HeroProgression.create(16),skills=['battle-hardened','veteran'];
  for(let n=0;n<16;n++)ctx.HeroProgression.allocate(progression,'int',2,1);
  ctx.HeroProgression.allocate(progression,'int',2,1,skills);
  ctx.HeroProgression.allocate(progression,'int',2,1,skills);
  const hero=ctx.createCreature('wizard',{x:2,y:1},{progression,skills});
  assert.equal(hero.attributes.int,26);assert.equal(hero.initialStats.int,26);
  assert.equal(hero.level,16);assert.equal(hero.hp,8+4*16);
});

test('soft cap counts only invested points, independently of equipment bonuses and debuffs', () => {
  const {ctx}=setup(),p=ctx.HeroProgression.create(30);
  p.allocations.int.two=7;
  const make=()=>ctx.createCreature('wizard',{x:2,y:1},{progression:p,equipment:{chest:'star-robe'}});
  assert.equal(ctx.getEffectiveStat(make(),'int'),18);
  ctx.HeroProgression.allocate(p,'int',2,1);
  assert.equal(ctx.getEffectiveStat(make(),'int'),20,'gear above 16 does not increase allocation costs');
  const debuffed=ctx.createCreature('wizard',{x:3,y:1},{progression:p,equipment:{}});
  ctx.applyState(debuffed,{id:'old-age',duration:2,casterId:'enemy'});
  assert.equal(ctx.getEffectiveStat(debuffed,'int'),14);
  ctx.HeroProgression.allocate(p,'int',2,1);
  assert.equal(ctx.getEffectiveStat(make(),'int'),21);
  const next=ctx.createCreature('wizard',{x:3,y:1},{progression:p,equipment:{}});
  ctx.applyState(next,{id:'old-age',duration:2,casterId:'enemy'});
  assert.equal(ctx.getEffectiveStat(next,'int'),15,'a stat penalty below 16 does not restore the old cost');
});

test('pending points never become fractional combat stats and intrinsic stats are not capped', () => {
  const {ctx}=setup(),p=ctx.HeroProgression.create(30);
  p.allocations.int={two:8,one:1};
  const hero=ctx.createCreature('wizard',{x:2,y:1},{progression:p});
  assert.equal(hero.attributes.int,16);assert.equal(hero.initialStats.int,16);
  assert.equal(ctx.HeroProgression.investment(p,'int').pending,1);
  ctx.CREATURE_TEMPLATES.wolf.attributes.int=25;
  ctx.CREATURE_TEMPLATES.wizard.attributes.int=25;
  assert.equal(ctx.createCreature('wolf',{x:3,y:1}).attributes.int,25);
  assert.equal(ctx.createCreature('wizard',{x:4,y:1}).attributes.int,25);
});

test('untrained equipped weapons lose STR and their listed accuracy and crit bonuses; novice restores them', () => {
  const cases = [
    ['worn-shortsword','sword',-25,0], ['iron-greataxe','axe',-25,0], ['iron-spear','spear',-25,0],
    ['wooden-club','blunt',0,0], ['iron-dagger','dagger',-30,-20], ['shortbow','shooting',-30,-10],
    ['test-crossbow','shooting',-30,-10], ['simple-sling','throwing',-30,0], ['throwing-darts','throwing',-30,0]
  ];
  for(const [id,branch,accuracy,crit] of cases) {
    const {ctx,hero}=setup('warrior');
    ctx.EQUIPMENT_ITEMS['test-crossbow']={...ctx.EQUIPMENT_ITEMS.shortbow,id:'test-crossbow',weaponType:'crossbow'};
    hero.Equipment=ctx.createEquipment({rightHand:ctx.EQUIPMENT_ITEMS[id]});ctx.rebuildEquipmentSpells(hero);
    hero.attributes.str=7;hero.attributes.att=0;hero.attributes.luc=0;
    const spell=hero.availableSpells.find(s=>s.fromEquipment),source=ctx.EQUIPMENT_ITEMS[id].attack;
    const target=ctx.createCreature('wolf',{x:2,y:1});target.eva=0;target.attributes.luc=0;
    assert.equal(spell.weaponType,ctx.EQUIPMENT_ITEMS[id].weaponType);
    assert.equal(ctx.getSpellDamage(spell,hero),source.damageBase,id);
    assert.equal(ctx.getRawHitChance(spell,hero,target),source.baseAccuracy+accuracy,id);
    assert.equal(ctx.getCritChance(spell,hero,target),Math.max(0,source.baseCritChance+crit),id);
    hero.skills=[branch+'-1'];
    assert.equal(ctx.getSpellDamage(spell,hero),source.damageBase+7,id);
    assert.equal(ctx.getRawHitChance(spell,hero,target),source.baseAccuracy,id);
    assert.equal(ctx.getCritChance(spell,hero,target),source.baseCritChance,id);
    assert.equal(source.damagePerStr,1,'source definitions keep base parameters for Shift');
  }
});

test('crit penalties combine before clamping and warrior techniques inherit equipped proficiency', () => {
  const {ctx,hero}=setup('warrior',['warfare-1']);
  hero.Equipment=ctx.createEquipment({rightHand:ctx.EQUIPMENT_ITEMS['iron-dagger']});ctx.rebuildEquipmentSpells(hero);
  hero.attributes.str=7;hero.attributes.att=0;hero.attributes.luc=0;hero.cri=30;
  const target=ctx.createCreature('wolf',{x:2,y:1});target.eva=0;target.attributes.luc=0;
  const dagger=hero.availableSpells.find(s=>s.fromEquipment);
  assert.equal(ctx.getCritChance(dagger,hero,target),25,'15 + 30 - 20, without early zero clamp');
  hero.Equipment=ctx.createEquipment({rightHand:ctx.EQUIPMENT_ITEMS['warrior-weapon']});ctx.rebuildEquipmentSpells(hero);
  const maim=hero.availableSpells.find(s=>s.isMaimingStrike),charge=hero.availableSpells.find(s=>s.isCharge);
  assert.equal(ctx.getSpellDamage(maim,hero),0);assert.equal(ctx.getSpellDamage(charge,hero,2),2);
  hero.skills.push('sword-1');
  assert.equal(ctx.getSpellDamage(maim,hero),7);assert.equal(ctx.getSpellDamage(charge,hero,2),23);
});

test('armor and shield SFC stack with states, stay while broken and disappear on removal', () => {
  const {ctx,hero,state,index}=setup('wizard',['medium-armor-1','shield-1']);
  function equip(id,slot) {
    if(index(id)<0)state.backpack.push(ctx.createEquipmentItem(ctx.EQUIPMENT_ITEMS[id]));
    assert(ctx.changeEquipment(hero,index(id),slot));
  }
  equip('body-armor','chest');equip('shield','leftHand');
  assert.equal(ctx.getEffectiveStat(hero,'sfc'),30);
  hero.Equipment.chest.durability=hero.Equipment.leftHand.durability=0;
  assert.equal(ctx.getEffectiveStat(hero,'sfc'),30);
  ctx.applyState(hero,{id:'exhaustion',duration:2,casterId:'enemy'});
  assert.equal(ctx.getEffectiveStat(hero,'sfc'),60);
  ctx.removeState(hero,'exhaustion');
  equip('leather-vest','chest');assert.equal(ctx.getEffectiveStat(hero,'sfc'),20);
  equip('dragon-scale-armor','chest');assert.equal(ctx.getEffectiveStat(hero,'sfc'),45);
  assert(ctx.changeEquipment(hero,null,'leftHand'));assert.equal(ctx.getEffectiveStat(hero,'sfc'),35);
  equip('apprentice-robe','chest');assert.equal(ctx.getEffectiveStat(hero,'sfc'),0);
});

test('equipment SFC causes a paid spell failure but does not fail weapon techniques', () => {
  const {ctx,hero,state,deps}=setup('wizard',['fire-magic-1','medium-armor-1','shield-1']);
  hero.Equipment=ctx.createEquipment({chest:ctx.EQUIPMENT_ITEMS['body-armor'],leftHand:ctx.EQUIPMENT_ITEMS.shield});
  ctx.Math=Object.create(Math);ctx.Math.random=()=>0.1;
  let failures=0;ctx.battleLog={cast(){},failure(){failures++;}};
  const torch=hero.availableSpells.find(s=>s.isTorchLight),ap=hero.ap;
  state.preparedSpellId=torch.id;
  assert(ctx.castSpell(state.cells[13],deps()));
  assert.equal(failures,1);assert.equal(hero.ap,ap-2);assert.equal(torch.cooldown,5);
  assert(!hero.appliedEffects.some(e=>e.isTorchLight));
  const other=setup('warrior',['warfare-1','sword-1']);other.hero.sfc=100;
  other.ctx.Math=Object.create(Math);other.ctx.Math.random=()=>0;
  const enemy=other.ctx.createCreature('wolf',{x:2,y:1});other.state.entities.push(enemy);
  const maim=other.hero.availableSpells.find(s=>s.isMaimingStrike);other.state.preparedSpellId=maim.id;
  assert(other.ctx.castSpell(other.state.cells[14],other.deps()));
  assert(enemy.states.some(s=>s.id==='maimed'));
});
