const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
function setup() {
  const element = () => ({ dataset: {}, style: { setProperty() {} }, setAttribute() {}, appendChild() {}, remove() {},
    querySelector() { return null; }, classList: { add() {}, remove() {} } });
  let panels = 0;
  const ctx = { document: { getElementById: element, createElement: element, createElementNS: element },
    updatePanel() { panels++; }, renderPosition() {} };
  ctx.window = ctx; vm.createContext(ctx);
  const data = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/src="(data\/[^"?]+\.js)(?:\?[^\"]*)?"/g)].map(m => m[1]);
  for (const file of ['gameState.js', ...data, 'mapObjects.js', 'lighting.js', 'torchInteractions.js', 'combat.js', 'spellTargeting.js', 'spellLogic.js', 'movement.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
  }
  const state = ctx.gameState, tiles = Array.from({ length: 12 }, () => Array(12).fill('grass'));
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) state.terrain.set(`${x},${y}`, 'grass');
  state.cells = Array.from({ length: 144 }, element);
  state.lighting = ctx.BattleLighting.read(); state.lighting.ambient = 60;
  state.battlefield.querySelector = () => null;
  state.battleMap = { mapType: 'surface', tiles, objects: state.mapObjects };
  const shadow = ctx.createCreature('shadow', { x: 3, y: 1 });
  const wizard = ctx.createCreature('wizard', { x: 1, y: 1 }, { skills: ['fire-magic-1'] });
  state.entities = [shadow, wizard]; state.activeEntityId = shadow.id;
  const deps = { ...ctx, stateTypes: vm.runInContext('stateTypes', ctx) };
  const hide = () => ctx.applySpellEffect(shadow.availableSpells[0], shadow.position, shadow, deps);
  return { ctx, state, shadow, wizard, deps, hide, panels: () => panels };
}
test('shadow invisibility switches at 100%, retains its state, and ordinary invisibility ignores light', () => {
  const { ctx, state, shadow, wizard, hide } = setup(); hide();
  assert.equal(shadow.availableSpells[0].name, 'Уйти в тень');
  const effect = shadow.states.find(s => s.id === 'shadow-invisibility');
  for (const ambient of [60, 99, 100, 120]) {
    state.lighting.ambient = ambient;
    assert.equal(state.isHiddenFrom(shadow, wizard), ambient < 100);
    assert.equal(state.isHiddenFromPlayer(shadow), ambient < 100);
    assert(shadow.states.includes(effect)); assert(ctx.hasActiveState(shadow, effect.id));
  }
  state.lighting.cells[1][3] = 90; assert(state.isInvisible(shadow));
  state.lighting.torchCells = new Set(['3,1']); assert(!state.isInvisible(shadow));
  ctx.applyState(shadow, { id: 'invisibility', duration: 2 }); assert(state.isInvisible(shadow));
  shadow.team = 'ally'; assert(!state.isHiddenFromPlayer(shadow));
});
test('the spell and state do not expire, remain removable, and retain regular suppression rules', () => {
  const { ctx, shadow, hide, state } = setup(); hide();
  for (let i = 0; i < 50; i++) ctx.tickCasterEffects(shadow.id);
  const invisibility = shadow.states.find(s => s.id === 'shadow-invisibility');
  assert.equal(shadow.states.filter(s => s.id === 'shadow-invisibility').length, 1); assert.equal(invisibility.duration, Infinity);
  assert.equal(shadow.appliedEffects[0].duration, Infinity);
  assert(!invisibility.unremovable); assert(state.isInvisible(shadow));
  invisibility.suppressed = true; assert(!state.isInvisible(shadow));
  invisibility.suppressed = false; ctx.removeState(shadow, 'shadow-invisibility');
  assert(!state.isInvisible(shadow)); assert(!ctx.hasActiveState(shadow, 'shadow-invisibility'));
});
test('lighting and extinguishing a nearby torch reveals and hides without removing the state', () => {
  const { ctx, state, shadow, hide, panels } = setup(); hide();
  const torch = { type: 'unlit-torch', x: 2, y: 1 }; state.mapObjects.push(torch);
  ctx.refreshTorchLighting(); assert(state.isInvisible(shadow)); const before = panels();
  ctx.applyTorchSpell([torch], { damageBase: 1, damageType: 'fire' }, shadow);
  assert.equal(torch.type, 'torch'); assert(!state.isInvisible(shadow)); assert(panels() > before);
  assert(ctx.hasActiveState(shadow, 'shadow-invisibility'));
  ctx.applyTorchSpell([torch], { stateId: 'wet' }, shadow);
  assert.equal(torch.type, 'unlit-torch'); assert(state.isInvisible(shadow));
});
test('magical Torch reveals nearby Shadow, moves with the wizard, and stops revealing on expiry', () => {
  const { ctx, state, shadow, wizard, deps, hide } = setup(); hide();
  const torch = wizard.availableSpells.find(s => s.id === 'torch');
  ctx.applySpellEffect(torch, wizard.position, wizard, deps); assert(!state.isInvisible(shadow));
  wizard.position = { x: 8, y: 8 }; ctx.refreshTorchLighting(); assert(state.isInvisible(shadow));
  wizard.position = { x: 1, y: 1 }; ctx.refreshTorchLighting(); assert(!state.isInvisible(shadow));
  for (let i = 0; i < 3; i++) ctx.tickCasterEffects(wizard.id);
  assert(state.isInvisible(shadow)); assert(ctx.hasActiveState(shadow, 'shadow-invisibility'));
});
test('shadow visibility follows the landing cell and uses the same torch LOS as the renderer', () => {
  const { ctx, state, shadow, hide } = setup(); hide();
  state.mapObjects.push({ type: 'torch', x: 1, y: 1 }, { type: 'crate', x: 2, y: 1 });
  ctx.refreshTorchLighting(); assert(state.isInvisible(shadow), 'crate blocks light');
  shadow.position = { x: 1, y: 2 }; assert(!state.isInvisible(shadow));
  shadow.position = { x: 8, y: 8 }; assert(state.isInvisible(shadow));
});
