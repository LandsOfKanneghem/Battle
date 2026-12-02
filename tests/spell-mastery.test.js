const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');

function element() {
  return { children: [], dataset: {}, style: {}, textContent: '',
    setAttribute() {}, removeAttribute() {}, remove() {}, addEventListener() {},
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.children.push(child); return child; },
    cloneNode() { return element(); },
    getBoundingClientRect: () => ({ left: 600, right: 650, top: 100, bottom: 150, width: 50, height: 50 }),
    classList: { add() {}, remove() {}, contains() { return false; } } };
}

function setup() {
  const ctx = { document: { getElementById: element, createElement: element, createElementNS: element, body: element() },
    innerWidth: 1400, innerHeight: 900, Math: Object.assign(Object.create(Math), { random: () => .99 }),
    setTimeout: fn => fn(), queueMicrotask: fn => fn(), renderPosition() {}, removeDefeatedEntities() {},
    playMissAnimation() {}, playFailureAnimation() {}, playRainAnimation() {}, playSprintAnimation() {},
    playMembraneAnimation() {}, playHealHarmAnimation() {}, playStateAnimation() {}, playElementalShieldAnimation() {},
    playProjectileAnimation(from, to, kind, done) { done(); } };
  ctx.window = ctx;
  vm.createContext(ctx);
  const data = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/src="(data\/[^\"?]+\.js)(?:\?[^\"]*)?"/g)].map(m => m[1]);
  for (const file of ['gameState.js', ...data, 'combat.js', 'spellTargeting.js', 'spellLogic.js', 'ui.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
  }
  ctx.updatePanel = () => {};
  ctx.clearHighlight = () => {};
  ctx.layoutDetailedPreviews = () => {};
  ctx.cancelSpell = () => { ctx.gameState.preparedSpellId = null; };
  ctx.turnQueue = { addSummon() {} };
  const state = ctx.gameState;
  state.cells = Array.from({ length: 144 }, (_, i) => Object.assign(element(), { dataset: { x: i % 12, y: Math.floor(i / 12) } }));
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) state.terrain.set(`${x},${y}`, 'grass');
  const create = (type, skills, position = { x: 1, y: 1 }) => ctx.createCreature(type, position, { skills });
  const spell = (entity, id) => entity.availableSpells.find(s => s.id === id);
  const cast = (caster, id, target) => {
    state.activeEntityId = caster.id; state.preparedSpellId = id;
    return ctx.castSpell(state.cells[target.y * 12 + target.x], { ...ctx,
      stateTypes: vm.runInContext('stateTypes', ctx), shotHits: () => true });
  };
  return { ctx, state, create, spell, cast };
}

test('school expertise selects stronger versions without changing spell levels or unrelated spells', () => {
  const { ctx, create, spell } = setup();
  for (const skills of [[], ['fire-magic-1'], ['water-magic-2']]) {
    const wizard = create('wizard', skills);
    assert.equal(spell(wizard, 'fire-shot').damageBase, 2);
    assert.equal(spell(wizard, 'fire-shot').range, 6);
    assert.equal(ctx.HeroSkillRules.canUseSpell(wizard, spell(wizard, 'fire-shot')), skills.includes('fire-magic-1'));
  }
  for (const rank of [2, 3, 4]) {
    const wizard = create('wizard', [`fire-magic-${rank}`]);
    const fire = spell(wizard, 'fire-shot');
    assert.equal(fire.damageBase, 4); assert.equal(fire.range, 7); assert.equal(fire.level, 1);
    assert(ctx.HeroSkillRules.canUseSpell(wizard, fire));
    assert.equal(spell(wizard, 'ice-arrow').damageBase, 2);
    assert.equal(spell(wizard, 'torch').maxCooldown, 5);
    assert.equal(spell(wizard, 'teleport').range, 5);
  }
  const monk = create('monk', ['body-magic-2']);
  assert.equal(spell(monk, 'weakness-vigor').maxCooldown, 2);
  assert.equal(spell(monk, 'weakness-vigor').range, 4);
  const specter = create('specter', ['dark-magic-2']);
  assert(specter.availableSpells.every(s => s.level === undefined));
});

test('expert versions and equipment rebuilds preserve counters without changing novice books or source data', () => {
  const { ctx, create, spell } = setup();
  const expert = create('wizard', ['fire-magic-2', 'earth-magic-2']);
  const shield = spell(expert, 'earth-shield');
  shield.cooldown = 1; shield.usesThisTurn = 1; shield.usesTotal = 3;
  ctx.rebuildEquipmentSpells(expert);
  const rebuilt = spell(expert, 'earth-shield');
  assert.equal(rebuilt.shieldAmount, 5); assert.equal(rebuilt.range, 5);
  assert.equal(rebuilt.cooldown, 1); assert.equal(rebuilt.usesThisTurn, 1); assert.equal(rebuilt.usesTotal, 3);
  const novice = create('wizard', ['earth-magic-1']);
  assert.equal(spell(novice, 'earth-shield').shieldAmount, 2);
  assert.equal(spell(novice, 'earth-shield').range, 4);
  assert.equal(spell(novice, 'earth-shield').cooldown, 0);
  assert.equal(vm.runInContext('SPELL_SCHOOLS.earth.find(s => s.id === "earth-shield").shieldAmount', ctx), 2);
});

test('expert fire damage agrees between tooltip, Alt preview and a paid cast at the extended range', () => {
  const { ctx, state, create, spell, cast } = setup();
  const wizard = create('wizard', ['fire-magic-2']), enemy = create('hill-giant', [], { x: 8, y: 1 });
  state.entities = [wizard, enemy]; state.activeEntityId = wizard.id;
  const fire = spell(wizard, 'fire-shot');
  const text = node => typeof node === 'string' ? node : node.textContent + node.children.map(text).join('');
  ctx.showSpellTooltip(element(), fire);
  assert.match(text(ctx.document.body.children.at(-1)), /Урон: 6 огонь/);
  ctx.shiftHeld = true; ctx.showSpellTooltip(element(), fire);
  assert.match(text(ctx.document.body.children.at(-1)), /Урон: 4 \+ 1\*INT/);
  ctx.altHeld = true; ctx.showEffectPreview([enemy.position], fire, enemy.position);
  assert.match(state.effectBadges.at(-1).textContent, /^Урон: 6 /);
  const hp = enemy.hp, ap = wizard.ap;
  assert(cast(wizard, fire.id, enemy.position));
  assert.equal(enemy.hp, hp - 6); assert.equal(wizard.ap, ap - 3);
  assert.equal(fire.cooldown, 0); assert.equal(fire.usesThisTurn, 1);
});

test('expert rain keeps its 3x3 area, costs 2 AP and reaches six cells away', () => {
  const { ctx, state, create, spell, cast } = setup();
  const wizard = create('wizard', ['water-magic-2']), enemy = create('wolf', [], { x: 7, y: 1 });
  state.entities = [wizard, enemy]; state.activeEntityId = wizard.id;
  const rain = spell(wizard, 'rain'), ap = wizard.ap;
  assert.equal(ctx.affectedCells(enemy.position, rain, wizard, state.entities, state.obstacles, state.terrain, state.keyOf, 12).length, 9);
  assert(cast(wizard, rain.id, enemy.position));
  assert.equal(wizard.ap, ap - 2); assert.equal(rain.cooldown, 3);
  assert.equal(enemy.states.find(s => s.id === 'wet').duration, 3);
});

test('expert heal/harm heals and damages for eight, with two uses and no cooldown', () => {
  const { ctx, state, create, spell, cast } = setup();
  const monk = create('monk', ['body-magic-2']), ally = create('warrior', [], { x: 2, y: 1 }),
    enemy = create('hill-giant', [], { x: 1, y: 6 });
  state.entities = [monk, ally, enemy];
  ally.hp -= 10; const allyHP = ally.hp, enemyHP = enemy.hp, ap = monk.ap;
  ctx.applyState(ally, { id: 'bleeding', duration: 2, casterId: enemy.id });
  assert(cast(monk, 'heal-harm', ally.position));
  assert.equal(ally.hp, allyHP + 8); assert(!ally.states.some(s => s.id === 'bleeding'));
  assert(cast(monk, 'heal-harm', enemy.position));
  assert.equal(enemy.hp, enemyHP - 8); assert.equal(enemy.states.find(s => s.id === 'bleeding').duration, 2);
  const heal = spell(monk, 'heal-harm');
  assert.equal(monk.ap, ap - 4); assert.equal(heal.cooldown, 0); assert.equal(heal.usesThisTurn, 2);
  assert(!ctx.canPrepareSpell(heal));
});

test('expert protection and enchantment values reach real defenses and sling damage/range', () => {
  const { ctx, state, create, spell, cast } = setup();
  const wizard = create('wizard', ['earth-magic-2', 'water-magic-2']), halfling = create('halfling', ['throwing-1'], { x: 2, y: 1 });
  state.entities = [wizard, halfling]; state.activeEntityId = wizard.id;
  wizard.ap = 20; wizard.level = 4;
  assert(cast(wizard, 'earth-shield', halfling.position));
  assert.equal(ctx.elementalBlockAmount(halfling, 'earth'), 6);
  assert.equal(spell(wizard, 'earth-shield').cooldown, 1);
  const evasion = ctx.getEffectiveStat(halfling, 'eva');
  assert(cast(wizard, 'liquid-membrane', halfling.position));
  assert.equal(ctx.getCurrentES(halfling), 9); assert.equal(ctx.getEffectiveStat(halfling, 'eva'), evasion + 10);
  // Enchant Stones is in the catalog, but the player adds it to a book manually.
  const enchant = ctx.getSpellDefinitionForCaster(vm.runInContext('SPELL_SCHOOLS.earth.find(s => s.id === "enchant-stones")', ctx), wizard);
  const shot = halfling.availableSpells[0], range = ctx.effectiveSpellRange(shot, halfling);
  ctx.applySpellEffect(enchant, halfling.position, wizard, { ...ctx, stateTypes: vm.runInContext('stateTypes', ctx) });
  assert.equal(ctx.getStoneEnchantment(shot, halfling).damage, 4);
  assert.equal(ctx.effectiveSpellRange(shot, halfling), range + 1);
});

test('expert sprint grants four MP and lake spirit summons at either one or two cells for two AP', () => {
  const { ctx, state, create, spell, cast } = setup();
  const monk = create('monk', ['body-magic-2']); state.entities = [monk];
  const mp = monk.mp;
  assert(cast(monk, 'sprint', monk.position)); assert.equal(monk.mp, mp + 4);
  for (const distance of [1, 2]) {
    const wizard = create('wizard', ['water-magic-2']); state.entities = [wizard];
    const ap = wizard.ap, target = { x: 1 + distance, y: 1 };
    assert(cast(wizard, 'lake-spirit', target));
    const spirit = state.entities.find(s => s.isSummon);
    assert.equal(spirit.position.x, target.x); assert.equal(spirit.summonDuration, 2);
    assert.equal(wizard.ap, ap - 2); assert.equal(spell(wizard, 'lake-spirit').cooldown, 2);
  }
});
