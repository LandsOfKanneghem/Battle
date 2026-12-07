const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
function setup({ mp = 3, ap = 7, type = 'giant-toad', start = { x: 5, y: 3 }, mage = { x: 4, y: 6 }, warrior = { x: 5, y: 4 } } = {}) {
  const timers = [], casts = [], moves = [];
  const element = () => ({ hidden: true, style: {}, setAttribute() {}, appendChild() {}, remove() {},
    classList: { add() {}, remove() {} } });
  const ctx = { document: { getElementById: element, createElement: element, createElementNS: element,
    querySelectorAll: () => [] }, Math: Object.create(Math),
    setTimeout: fn => timers.push(fn), queueMicrotask: fn => fn(),
    updatePanel() {}, removeDefeatedEntities() {}, playBiteAnimation() {}, playJumpAnimation() {}, playFailureAnimation() {},
    playTonguePullAnimation() {}, playMissAnimation() {}, playStateAnimation() {}, playSpectralStrikeAnimation() {},
    playProjectileAnimation: (from, to, type, done) => done() };
  ctx.window = ctx; vm.createContext(ctx);
  const data = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m => m[1]);
  for (const file of ['gameState.js', 'lighting.js', ...data, 'combat.js', 'spellTargeting.js', 'spellLogic.js', 'aiPlanner.js', 'ai.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
  }
  require('./fixtures/trained-heroes.cjs')(ctx);
  const state = ctx.gameState;
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) state.terrain.set(`${x},${y}`, 'grass');
  state.cells = Array.from({ length: 144 }, element);
  const toad = ctx.createCreature(type, start), wizard = ctx.createCreature('wizard', mage), fighter = ctx.createCreature('warrior', warrior);
  state.entities = [toad, wizard, fighter];state.activeEntityId = toad.id;state.turnVersion = 1;
  toad.mp = mp; toad.ap = ap;
  ctx.renderPosition = () => moves.push({ ...toad.position });
  ctx.battleLog = { cast: (actor, spell, target) => casts.push({ id: spell.id, target: target.id }), damage() {}, applied() {}, failure() {}, miss() {} };
  ctx.endTurn = () => { state.activeEntityId = wizard.id; };
  ctx.spellDeps = { ...ctx, stateTypes: vm.runInContext('stateTypes', ctx) };
  const plan = () => JSON.parse(JSON.stringify(ctx.planAIAction(toad)));
  const turn = () => {
    ctx.Math.random = () => 0.01;
    ctx.runAI(toad);
    for (let i = 0; timers.length; i++) { assert(i < 100, 'turn must terminate');timers.shift()(); }
  };
  return { ctx, state, toad, wizard, fighter, plan, turn, casts, moves };
}

for (const kind of ['attack', 'tongue', 'jump']) {
  test(`toad AI waits for its ${kind} animation before committing the action`, () => {
    const h = setup({ mp: 0, ap: kind === 'attack' ? 3 : 7,
      mage: { x: 5, y: kind === 'attack' ? 4 : 6 }, warrior: { x: 11, y: 11 } });
    if (kind === 'jump') h.toad.availableSpells.find(s => s.id === 'tongue-pull').cooldown = 1;
    else h.toad.availableSpells = h.toad.availableSpells.filter(s => s.id === (kind === 'attack' ? 'poison-bite' : 'tongue-pull'));
    const animations = [], hp = h.wizard.hp;
    h.ctx.playCreatureAttack = (caster, target, done, action = 'attack') => {
      animations.push(action);
      const before = h.wizard.hp;
      h.ctx.setTimeout(() => { assert.equal(h.wizard.hp, before); done(); });
      return true;
    };
    h.ctx.playCreatureJump = (caster, target, done) => {
      animations.push('jump');
      const position = { ...caster.position };
      h.ctx.setTimeout(() => { assert.deepEqual({ ...caster.position }, position); done(); });
      return true;
    };
    h.turn();
    assert.deepEqual(animations, kind === 'jump' ? ['jump', 'attack'] : [kind]);
    assert.deepEqual(h.casts.map(c => c.id), kind === 'jump' ? ['jump', 'poison-bite']
      : [kind === 'attack' ? 'poison-bite' : 'tongue-pull']);
    assert.equal(h.wizard.hp, hp - (kind === 'tongue' ? 11 : 13));
  });
}

test('walks past an immediately attackable armored warrior to bite the vulnerable mage', () => {
  const h = setup();
  assert.equal(h.plan().kind, 'move');
  h.turn();
  assert(h.moves.length > 0);
  assert(h.casts.some(c => c.id === 'poison-bite' && c.target === h.wizard.id));
  assert(!h.casts.some(c => c.target === h.fighter.id));
});

for (const [id,mage] of [['boulder-smash',{x:5,y:4}],['boulder-throw',{x:5,y:6}]]) {
  test(`giant's innate ${id} can damage a target while the giant is disarmed`,()=>{
    const h=setup({type:'hill-giant',mp:0,ap:5,start:{x:5,y:3},mage,warrior:{x:11,y:11}});
    h.toad.availableSpells=h.toad.availableSpells.filter(s=>s.id===id);
    h.ctx.applyState(h.toad,{id:'disarmed',duration:1,casterId:'enemy'});
    const hp=h.wizard.hp;h.turn();
    assert.deepEqual(h.casts.map(c=>c.id),[id]);assert(h.wizard.hp<hp);
  });
  test(`giant uses innate ${id} while disarmed, even when its only attack must spend a guaranteed dodge`,()=>{
    const h=setup({type:'hill-giant',mp:0,ap:5,start:{x:5,y:3},mage,warrior:{x:11,y:11}});
    h.toad.availableSpells=h.toad.availableSpells.filter(s=>s.id===id);
    h.ctx.applyState(h.toad,{id:'disarmed',duration:1,casterId:'enemy'});
    h.wizard.guaranteedEvasions=1;
    const attack=h.toad.availableSpells[0];assert(!attack.fromEquipment);assert(!attack.requiresWeapon);
    assert(!h.ctx.isWeaponActionBlocked(attack,h.toad));
    const plan=h.ctx.planAIAction(h.toad);assert(plan, 'AI must attempt to remove the dodge even when no HP damage is possible this turn');
    assert.equal(plan.spellId,id);assert.equal(h.wizard.guaranteedEvasionsUsed,0);
    const hp=h.wizard.hp;h.turn();
    assert.deepEqual(h.casts.map(c=>c.id),[id]);assert.equal(h.wizard.hp,hp);assert.equal(h.wizard.guaranteedEvasionsUsed,1);
    assert.equal(h.toad.ap,1);
  });
}

test('a fully absorbed single giant attack can still remove a guaranteed block',()=>{
  const h=setup({type:'hill-giant',mp:0,ap:5,start:{x:5,y:3},mage:{x:5,y:4},warrior:{x:11,y:11}});
  h.wizard.guaranteedBlocks=1;h.wizard.attributes.str=100;
  const plan=h.ctx.planAIAction(h.toad);assert(plan);assert.equal(h.wizard.guaranteedBlocksUsed,0);
  const hp=h.wizard.hp;h.turn();assert.equal(h.casts.length,1);
  assert.equal(h.wizard.hp,hp);assert.equal(h.wizard.guaranteedBlocksUsed,1);
});

test('AI still prefers real damage over merely spending a guaranteed defense',()=>{
  const h=setup({type:'hill-giant',mp:0,ap:5,start:{x:5,y:3},mage:{x:4,y:3},warrior:{x:5,y:4}});
  h.wizard.guaranteedEvasions=1;
  assert.equal(h.plan().targetId,h.fighter.id);
});

test('AI plans through a guaranteed dodge to a second hit without consuming live evasion during planning',()=>{
  const h=setup({mp:0,ap:6,start:{x:5,y:3},mage:{x:5,y:4},warrior:{x:11,y:11}});
  h.toad.availableSpells=h.toad.availableSpells.filter(s=>s.id==='poison-bite');
  h.wizard.guaranteedEvasions=1;
  assert.equal(h.plan().spellId,'poison-bite');
  assert.equal(h.wizard.guaranteedEvasionsUsed,0,'planner changes only snapshots');
  const hp=h.wizard.hp;
  h.turn();
  assert.equal(h.casts.length,2);assert(h.casts.every(c=>c.id==='poison-bite' && c.target===h.wizard.id));
  assert.equal(h.wizard.hp,hp-13,'only the second bite deals damage');
  assert.equal(h.ctx.getGuaranteedEvasions(h.wizard),0);
});

test('AI simulates block damage and charge consumption without changing live block stock',()=>{
  const h=setup({mp:0,ap:6,start:{x:5,y:3},mage:{x:5,y:4},warrior:{x:11,y:11}});
  h.toad.availableSpells=h.toad.availableSpells.filter(s=>s.id==='poison-bite');
  h.wizard.guaranteedBlocks=1;h.wizard.attributes.str=5;
  h.wizard.baseHP=100;h.wizard.hpPerLevel=0;h.wizard.hp=h.wizard.maxHP=100;
  assert.equal(h.plan().spellId,'poison-bite');
  assert.equal(h.wizard.guaranteedBlocksUsed,0);
  h.turn();
  assert.equal(h.casts.length,2);assert.equal(h.wizard.hp,79); // blocked 8, then full 13
  assert.equal(h.wizard.guaranteedBlocksUsed,1);
});

test('plans tongue pull then bite instead of wasting the turn attacking armor', () => {
  const h = setup({ start: { x: 5, y: 2 }, mage: { x: 5, y: 5 }, warrior: { x: 4, y: 2 }, mp: 0, ap: 6 });
  assert.equal(h.plan().spellId, 'tongue-pull');
  assert.equal(h.plan().targetId, h.wizard.id);
  h.turn();
  assert.deepEqual(h.casts.map(c => c.id), ['tongue-pull', 'poison-bite']);
  assert(h.casts.every(c => c.target === h.wizard.id));
  assert.equal(h.wizard.hp, 0);
});

test('spends AP on a jump for one mage bite when its percentage exceeds an armored attack', () => {
  const h = setup({ start: { x: 5, y: 2 }, mage: { x: 7, y: 3 }, warrior: { x: 5, y: 3 }, mp: 0, ap: 5 });
  assert.equal(h.plan().kind, 'jump');
  h.turn();
  assert.deepEqual(h.casts.map(c => c.id), ['jump', 'poison-bite']);
  assert.equal(h.casts[1].target, h.wizard.id);
  assert.equal(h.toad.mp, 0);
  assert.equal(h.toad.ap, 0);
});

test('planner is deterministic, uses no random draws and leaves the live battle untouched', () => {
  const h = setup();
  const before = JSON.stringify(h.state.entities);
  h.ctx.Math.random = () => { throw new Error('planning must not roll dice'); };
  const first = h.plan();
  assert.deepEqual(h.plan(), first);
  assert.equal(JSON.stringify(h.state.entities), before);
  assert.equal(h.casts.length, 0);assert.equal(h.moves.length, 0);
});

test('hidden opponents affect neither targets, collision, LOS nor pull planning', () => {
  const h = setup();
  const first = h.plan();
  const hidden = h.ctx.createCreature('monk', { ...first.path[0] });
  hidden.states.push({ id: 'invisibility', duration: 2 });hidden.hp = 1;
  h.state.entities.push(hidden);
  assert.deepEqual(h.plan(), first);
  h.wizard.states.push({ id: 'invisibility', duration: 2 });
  const action = h.plan();
  assert.equal(action.targetId, h.fighter.id);
});

test('low hit probability reduces expected value rather than granting a guaranteed kill', () => {
  const h = setup({ mage: { x: 4, y: 3 }, mp: 0, ap: 3 });
  h.wizard.hp = 1; h.wizard.eva = 1000;
  assert.equal(h.plan().targetId, h.fighter.id);
});

test('blocked LOS and occupied jump landings never create a false lethal combo', () => {
  const h = setup({ start: { x: 5, y: 2 }, mage: { x: 5, y: 5 }, warrior: { x: 4, y: 2 }, mp: 0, ap: 6 });
  h.state.obstacles.set('5,3', 'crate');h.state.obstacles.set('5,4', 'crate');
  h.toad.availableSpells.find(s => s.id === 'jump').cooldown = 1;
  assert.equal(h.plan().targetId, h.fighter.id);
});

test('replans after an actual missed tongue pull instead of biting the old target cell', () => {
  const h = setup({ start: { x: 5, y: 2 }, mage: { x: 5, y: 5 }, warrior: { x: 4, y: 2 }, mp: 0, ap: 6 });
  h.ctx.spellDeps.shotHits = () => false;
  h.turn();
  assert.equal(h.casts[0].id, 'tongue-pull');
  assert.equal(h.casts[0].target, h.wizard.id);
  assert.equal(h.casts[1].target, h.fighter.id);
  assert.equal(h.wizard.hp, h.wizard.maxHP);
});


test('credits new poison over refreshing an already poisoned otherwise equal target', () => {
  const h = setup({ mage: { x: 4, y: 3 }, mp: 0, ap: 3 });
  h.fighter.armorSources = []; h.fighter.ac = 0; h.fighter.attributes.luc = 0;
  h.fighter.hp = h.fighter.maxHP = h.wizard.hp;
  h.fighter.states.push({ id: 'weak-poison', duration: 3 });
  assert.equal(h.plan().targetId, h.wizard.id);
});

test('a likely finishing blow wins over a larger percentage of damage without a kill', () => {
  const h = setup({ mage: { x: 4, y: 3 }, mp: 0, ap: 3 });
  h.fighter.hp = 2;
  assert.equal(h.plan().targetId, h.fighter.id);
});

test('planner handles Charge movement and its path-dependent damage without changing live positions', () => {
  const h = setup({ start: { x: 5, y: 2 }, mage: { x: 5, y: 5 }, warrior: { x: 4, y: 2 }, mp: 0, ap: 4 });
  const attacker = h.ctx.createCreature('warrior', { x: 5, y: 2 });attacker.team = 'enemy';
  attacker.mp = 0;attacker.ap = 4;
  h.state.entities[0] = attacker;h.state.activeEntityId = attacker.id;
  const before = JSON.stringify(h.state.entities);
  const action = h.ctx.planAIAction(attacker);
  assert.equal(action.spellId, 'charge');assert.equal(action.targetId, h.wizard.id);
  assert.equal(JSON.stringify(h.state.entities), before);
});

test('Heavy prevents AI jump plans; negative MP alone does not prevent an AP-based jump', () => {
  const h = setup({ start: { x: 5, y: 2 }, mage: { x: 7, y: 3 }, warrior: { x: 5, y: 3 }, mp: 0, ap: 5 });
  h.toad.mp = -3;
  assert.equal(h.plan().kind, 'jump');
  h.ctx.applyState(h.toad, { id: 'heavy', duration: 2 });
  assert.notEqual(h.plan()?.kind, 'jump');
  h.ctx.applyState(h.toad, { id: 'light', duration: 2 });
  assert.equal(h.plan().kind, 'jump');
});

test('Heavy on a target prevents the planner from inventing a tongue-plus-bite combination', () => {
  const h = setup({ start: { x: 5, y: 2 }, mage: { x: 5, y: 5 }, warrior: { x: 4, y: 2 }, mp: 0, ap: 6 });
  h.ctx.applyState(h.wizard, { id: 'heavy', duration: 3, casterId: h.toad.id });
  h.toad.availableSpells.find(s => s.id === 'jump').cooldown = 1;
  const first = h.plan();
  assert.equal(first.spellId, 'tongue-pull');
  h.turn();
  assert.equal(h.wizard.position.y, 5);
  assert(!h.casts.some(c => c.id === 'poison-bite' && c.target === h.wizard.id));
});

function armoredOnlyTarget(h, indestructible = false) {
  h.state.entities = [h.toad, h.fighter];
  h.fighter.ac = 0;
  h.fighter.armorSources = [{ id: 'test-armor', ac: 500, maxDurability: 20, durability: 20, indestructible }];
  for (const type of ['physical','poison','fire','water','air','earth','mind','light','dark','pure']) h.fighter[type] = 500;
}

for (const type of ['rogue','wolf','black-wolf','bear','werewolf','hound','hill-giant','giant-toad','dragon-turtle','shadow','ghost-monk','lake-spirit','nymph']) {
  test(`${type} attacks a fully protected target even when this turn cannot remove HP`, () => {
    const h = setup({ type, start: { x: 5, y: 3 }, warrior: { x: 5, y: 4 }, mp: 0 });
    const attack = h.toad.availableSpells.find(s => h.ctx.getSpellDamage(s,h.toad)>0 && (s.minRange ?? 1)<=1);
    assert(attack);
    h.toad.availableSpells = [attack]; h.toad.ap = attack.apCost;
    armoredOnlyTarget(h);
    const hp = h.fighter.hp;
    const before = JSON.stringify(h.state.entities);
    const plan = h.plan(); assert(plan, 'zero HP damage must not make AI idle');
    assert.equal(plan.kind, 'cast'); assert.equal(plan.spellId, attack.id);
    assert.equal(plan.targetId, h.fighter.id);
    assert.equal(JSON.stringify(h.state.entities), before, 'planning must not wear live armor');
    h.turn();
    assert.equal(h.casts.length, 1); assert.equal(h.casts[0].target, h.fighter.id);
    assert.equal(h.fighter.hp, hp); assert.equal(h.toad.ap, 0);
    assert.equal(h.fighter.armorSources[0].durability, attack.abilityType==='weapon-strike' ? 19 : 20);
  });
}

test('zero-damage fallback still attacks indestructible armor and respects per-turn limits', () => {
  const h=setup({type:'rogue',mp:0,ap:12,start:{x:5,y:3},warrior:{x:5,y:4}});
  armoredOnlyTarget(h,true);
  const hp=h.fighter.hp;
  h.turn();
  assert.equal(h.casts.length,2,'dagger strike is limited to two attempts');
  assert.equal(h.toad.ap,6);assert.equal(h.fighter.hp,hp);
  assert.equal(h.fighter.armorSources[0].durability,20);
});

test('AI closes the distance and attacks armor when no vulnerable target exists', () => {
  const h=setup({type:'rogue',mp:4,ap:6,start:{x:5,y:0},warrior:{x:5,y:4}});
  armoredOnlyTarget(h);
  assert.equal(h.plan().kind,'move');
  h.turn();
  assert.equal(h.moves.length,3);assert.equal(h.casts.length,2);
  assert.equal(h.toad.mp,1);assert.equal(h.toad.ap,0);
  assert.equal(h.fighter.armorSources[0].durability,18);
});
