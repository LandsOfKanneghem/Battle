const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
function setup(skills = []) {
  const element = () => ({ dataset: {}, style: { setProperty() {} }, setAttribute() {}, appendChild() {}, remove() {},
    querySelector() { return null; }, classList: { add() {}, remove() {} } });
  const ctx = { document: { getElementById: element, createElement: element, createElementNS: element },
    renderPosition() {}, updatePanel() {}, Math: Object.create(Math) };
  ctx.window = ctx; vm.createContext(ctx);
  const data = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/src="(data\/[^"?]+\.js)(?:\?[^\"]*)?"/g)].map(m => m[1]);
  for (const file of ['gameState.js', ...data, 'mapObjects.js', 'lighting.js', 'torchInteractions.js', 'combat.js', 'spellTargeting.js', 'spellLogic.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
  }
  const state = ctx.gameState, tiles = Array.from({ length: 12 }, () => Array(12).fill('grass'));
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) state.terrain.set(`${x},${y}`, 'grass');
  state.cells = Array.from({ length: 144 }, element); state.battlefield.querySelector = () => null;
  state.lighting = ctx.BattleLighting.read(); state.lighting.ambient = 60;
  state.battleMap = { mapType: 'surface', tiles, objects: state.mapObjects };
  const shadow = ctx.createCreature('shadow', { x: 3, y: 1 });
  const hero = ctx.createCreature('warrior', { x: 1, y: 1 }, { skills });
  state.entities = [shadow, hero]; state.activeEntityId = hero.id;
  hero.consumables[0] = ctx.createEquipmentItem(ctx.EQUIPMENT_ITEMS.torch);
  ctx.Math.random = () => 0.99;
  return { ctx, state, shadow, hero };
}
test('Shadow has independent permanent unremovable Photophobia, unaffected by ticking and removal', () => {
  const { ctx, shadow } = setup(); const state = shadow.states.find(s => s.id === 'photophobia');
  assert(state.permanent && state.unremovable); const other = ctx.createCreature('shadow', { x: 8, y: 8 });
  assert.notEqual(state, other.states.find(s => s.id === 'photophobia'));
  ctx.removeState(shadow, 'photophobia'); for (let i = 0; i < 30; i++) ctx.tickCasterEffects(shadow.id);
  assert(ctx.hasActiveState(shadow, 'photophobia'));
  assert(!ctx.createCreature('ghost-monk', { x: 9, y: 9 }).states.some(s => s.id === 'photophobia'));
});
test('50 percentage points of evasion apply only below 100% brightness, including hit chance and suppression', () => {
  const { ctx, state, shadow, hero } = setup(); shadow.eva = 10;
  const strike = { abilityType: 'weapon-strike', baseAccuracy: 100 };
  for (const [brightness, expected] of [[60,60],[99,60],[100,10],[120,10]]) {
    state.lighting.cells[1][3] = brightness;
    assert.equal(ctx.getEffectiveStat(shadow, 'eva'), expected);
    assert.equal(ctx.getHitChance(strike, hero, shadow), 100 + ctx.getEffectiveStat(hero, 'att') - expected);
  }
  state.lighting.cells[1][3] = 60; shadow.states.find(s => s.id === 'photophobia').suppressed = true;
  assert.equal(ctx.getEffectiveStat(shadow, 'eva'), 10);
});
test('Light vulnerability is always active and follows resistance, integer rounding and ES for every damage component', () => {
  const { ctx, state, shadow, hero } = setup(); shadow.light = 2; shadow.baseES = 4;
  for (const brightness of [60,100]) {
    state.lighting.ambient = brightness;
    const result = ctx.damageBreakdown({ damage: 10, damageType: 'light' }, shadow, hero, true);
    assert.equal(result.absorbed, 4); assert.equal(result.hpDamage, 8);
    assert.equal(result.parts[0].receivedMultiplier, 1.5);
  }
  shadow.baseES = 0;
  assert.equal(ctx.spellDamage({ damage: 5, damageType: 'light' }, shadow), 4, '(5-2)*1.5 rounded down');
  assert.equal(ctx.spellDamage({ damage: 1, damageType: 'light' }, shadow), 0);
  assert.equal(ctx.spellDamage({ damage: 10, damageType: 'fire' }, shadow), 10);
  assert.equal(ctx.spellDamage({ damage: 10, damageType: 'physical', bonusDamage: [{ damage: 4, damageType: 'light' }] }, shadow), 13);
  shadow.baseES = 4; const hp = shadow.hp;
  ctx.applyDamage({ damage: 10, damageType: 'light', noCrit: true }, shadow, hero);
  assert.equal(shadow.hp, hp - 8); assert.equal(ctx.getCurrentES(shadow), 0);
});
test('Torch consumable needs no magic, spends 2 AP once, lights for four owner ticks, reveals Shadow and disables dark evasion', () => {
  const { ctx, state, shadow, hero } = setup();
  ctx.applyState(shadow, { id: 'shadow-invisibility', duration: Infinity, casterId: shadow.id });
  assert.equal(ctx.getEffectiveStat(shadow, 'eva'), 50); assert(state.isInvisible(shadow));
  hero.sfc = 100; const ap = hero.ap, wp = hero.wp, spells = hero.spellCastCount, hits = hero.hitCount;
  assert(ctx.useConsumable(hero, 0)); assert.equal(hero.ap, ap - 2); assert.equal(hero.wp, wp);
  assert.equal(hero.spellCastCount, spells); assert.equal(hero.hitCount, hits); assert.equal(hero.consumables[0], null);
  assert(!ctx.useConsumable(hero, 0)); assert.equal(hero.ap, ap - 2);
  assert.equal(hero.appliedEffects.find(e => e.isTorchLight).duration, 4);
  assert(!state.isInvisible(shadow)); assert.equal(ctx.getEffectiveStat(shadow, 'eva'), 0);
  for (let i = 0; i < 3; i++) { ctx.tickCasterEffects(hero.id); assert(!state.isInvisible(shadow)); }
  ctx.tickCasterEffects(hero.id); assert(state.isInvisible(shadow)); assert.equal(ctx.getEffectiveStat(shadow, 'eva'), 50);
});
test('Torch follows its owner, replaces the spell effect, survives rain, and cannot be used off-turn or without AP', () => {
  const { ctx, state, hero, shadow } = setup(['quick-hands']);
  state.activeEntityId = shadow.id; assert(!ctx.useConsumable(hero, 0));
  state.activeEntityId = hero.id; hero.ap = 0; assert(!ctx.useConsumable(hero, 0));
  hero.ap = 1; ctx.applyTorchLight(hero, 3); assert(ctx.useConsumable(hero, 0)); assert.equal(hero.ap, 0);
  assert.equal(hero.appliedEffects.filter(e => e.isTorchLight).length, 1);
  assert.equal(hero.appliedEffects.find(e => e.isTorchLight).duration, 4);
  hero.position = { x: 8, y: 8 }; ctx.refreshTorchLighting(); assert.equal(ctx.getEffectiveStat(shadow, 'eva'), 50);
  hero.position = { x: 1, y: 1 }; ctx.refreshTorchLighting(); assert.equal(ctx.getEffectiveStat(shadow, 'eva'), 0);
  ctx.applyTorchSpell([hero.position], { isRain: true }, hero);
  assert.equal(hero.appliedEffects.find(e => e.isTorchLight).duration, 4);
  ctx.removeCasterEffects(hero.id); assert.equal(ctx.getEffectiveStat(shadow, 'eva'), 50);
});
