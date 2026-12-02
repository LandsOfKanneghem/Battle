const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
function setup(id='iron-greatsword') {
  const element=()=>({dataset:{},style:{},setAttribute(){},appendChild(){},remove(){},classList:{add(){},remove(){}}});
  const ctx={document:{createElement:element,createElementNS:element,getElementById:element},
    renderPosition(){},updatePanel(){},removeDefeatedEntities(){},playBiteAnimation(){},setTimeout:fn=>fn(),queueMicrotask:fn=>fn()};
  ctx.window=ctx;vm.createContext(ctx);
  const data=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m=>m[1]);
  for(const file of ['gameState.js',...data,'mapObjects.js','mapEquipment.js','heroProgression.js','heroSkills.js','combat.js','spellTargeting.js','spellLogic.js','aiPlanner.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  const state=ctx.gameState;
  state.cells=Array.from({length:144},(_,i)=>Object.assign(element(),{dataset:{x:i%12,y:Math.floor(i/12)}}));
  for(let y=0;y<12;y++)for(let x=0;x<12;x++)state.terrain.set(`${x},${y}`,'grass');
  const skills=['sword-1','axe-1','spear-1','blunt-1','throwing-1','warfare-1'];
  const hero=ctx.createCreature('warrior',{x:4,y:4},{skills,progression:ctx.HeroProgression.create(4),equipment:{rightHand:id}});
  state.entities=[hero];state.activeEntityId=hero.id;
  ctx.resetSharedBackpack();
  const attack=()=>hero.availableSpells.find(s=>s.fromEquipment);
  const swap=id=>ctx.changeEquipment(hero,state.backpack.findIndex(item=>item?.id===id),'rightHand');
  return {ctx,state,hero,attack,swap};
}
test('only two-handed swords and axes have square reach and eight adjacent target cells',()=>{
  for(const id of ['iron-greatsword','dawn-greatsword','iron-greataxe','ember-greataxe']) {
    const {ctx,hero,attack}=setup(id);const s=attack();
    assert.equal(s.range,1);assert.equal(s.rangeShape,'square');assert.equal(s.isShot,false);
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)assert.equal(ctx.canTarget({x:4+dx,y:4+dy},s),Math.max(Math.abs(dx),Math.abs(dy))===1);
    hero.ra=10;assert.equal(ctx.effectiveSpellRange(s,hero),1);
    for(const item of Object.values(ctx.EQUIPMENT_ITEMS)) if(item.attack?.rangeShape==='square')assert(item.hands===2&&['sword','axe'].includes(item.weaponType));
  }
  const {ctx,attack}=setup('warrior-weapon');
  assert(!ctx.canTarget({x:5,y:5},attack()));assert(ctx.canTarget({x:5,y:4},attack()));
});
test('spears reach Manhattan distance two including adjacent diagonals, without becoming shots',()=>{
  for(const id of ['iron-spear','frost-spear']) {
    const {ctx,hero,attack}=setup(id);const s=attack();
    assert.equal(s.range,2);assert.equal(s.rangeShape,undefined);assert.equal(s.isShot,false);
    for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++) {
      const d=Math.abs(dx)+Math.abs(dy);assert.equal(ctx.canTarget({x:4+dx,y:4+dy},s),d>=1&&d<=2);
    }
    hero.ra=10;assert.equal(ctx.effectiveSpellRange(s,hero),2);
  }
});
test('reach preserves target obstacles and actual LOS through intervening walls',()=>{
  const {ctx,state,attack}=setup('iron-spear');
  assert(ctx.canTarget({x:6,y:4},attack()));
  state.obstacles.set('5,4','crate');assert(!ctx.canTarget({x:6,y:4},attack()));
  state.obstacles.clear();state.terrain.set('5,4','void');assert(!ctx.canTarget({x:6,y:4},attack()));
  const square=setup('iron-greatsword');square.state.terrain.set('5,5','void');assert(!square.ctx.canTarget({x:5,y:5},square.attack()));
});
test('Maiming Strike follows weapon shape and reach, Charge remains cardinal 1–3, and swaps clear old shapes',()=>{
  const {ctx,hero,swap}=setup();
  const maim=()=>hero.availableSpells.find(s=>s.isMaimingStrike),charge=()=>hero.availableSpells.find(s=>s.isCharge);
  assert(ctx.canTarget({x:5,y:5},maim()));assert.equal(maim().rangeShape,'square');
  assert.equal(charge().rangeShape,undefined);assert.equal(charge().range,3);assert(!ctx.canTarget({x:5,y:5},charge()));
  assert(swap('iron-spear'));assert.equal(maim().range,2);assert.equal(maim().rangeShape,undefined);assert(ctx.canTarget({x:6,y:4},maim()));
  assert(swap('worn-shortsword'));assert.equal(maim().range,1);assert(!ctx.canTarget({x:5,y:5},maim()));
});
test('spear attacks still trigger Sharp Shell at range two; darts are throwing shots and not sling stones',()=>{
  const {ctx,state,hero,attack,swap}=setup('iron-spear');
  const turtle=ctx.createCreature('dragon-turtle',{x:6,y:4});turtle.team='enemy';state.entities.push(turtle);
  const hp=hero.hp;
  ctx.applySpellEffect(attack(),turtle.position,hero,{...ctx,stateTypes:vm.runInContext('stateTypes',ctx)},null,true);
  assert.equal(hero.hp,hp-3);
  assert(swap('throwing-darts'));const dart=attack();
  assert.equal(dart.abilityType,'weapon-strike');assert.equal(dart.isShot,true);assert.equal(dart.projectileType,'dart');
  assert.equal(dart.baseAccuracy,80);assert.equal(dart.baseCritChance,10);
  hero.appliedEffects.push({id:'enchant-stones',isEnchantStones:true,duration:3,stoneDamageBonus:2,stoneRangeBonus:5});
  assert.equal(ctx.getStoneEnchantment(dart,hero).damage,0);
  assert.equal(ctx.effectiveSpellRange(dart,hero),5);
  const before=hero.hp;ctx.applyDamage({...dart,damage:6},turtle,hero);assert.equal(hero.hp,before);
});
test('AI can attack a diagonal neighbour with the new square weapon rather than needing movement',()=>{
  const {ctx,state,hero,attack}=setup('iron-greatsword');
  hero.position={x:5,y:5};
  const enemy=ctx.createCreature('wolf',{x:4,y:4});enemy.team='enemy';enemy.ap=4;enemy.mp=0;
  enemy.availableSpells=[{...attack(),fromEquipment:false}];state.entities.push(enemy);
  const plan=ctx.planAIAction(enemy);
  assert.equal(plan.kind,'cast');assert.equal(plan.spellId,attack().id);assert.equal(plan.targetId,hero.id);
});
test('new weapon sprites exist, are 64×64, and strong variants have distinct added damage',()=>{
  const {ctx}=setup();
  for(const id of ['wooden-club','thunder-club','iron-greatsword','dawn-greatsword','iron-greataxe','ember-greataxe','iron-spear','frost-spear','throwing-darts','venom-darts']) {
    const item=ctx.EQUIPMENT_ITEMS[id],image=fs.readFileSync(path.join(root,item.iconPath));
    assert.equal(image.readUInt32BE(16),64);assert.equal(image.readUInt32BE(20),64);assert.equal(item.attack.level,undefined);
    assert(ctx.STARTER_BACKPACK_IDS.includes(id));
  }
  for(const id of ['thunder-club','dawn-greatsword','ember-greataxe','frost-spear','venom-darts'])assert(ctx.EQUIPMENT_ITEMS[id].attack.bonusDamage.length>0);
});
