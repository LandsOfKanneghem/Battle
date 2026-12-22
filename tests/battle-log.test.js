const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const entries = {
    children: [], scrollTop: 0, clientHeight: 100,
    get scrollHeight() { return this.children.length * 30; },
    appendChild(line) { this.children.push(line); },
    replaceChildren() { this.children = []; this.scrollTop = 0; }
  };
  const wizard = { id: 'wizard', type: 'wizard', name: 'Волшебник', hp: 20 };
  const wolf = { id: 'wolf-1', type: 'wolf', name: 'Волк', hp: 16 };
  const context = { document: { getElementById: () => entries, createElement: () => ({}) },
    gameState: { entities: [wizard, wolf] } };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../battleLog.js'), 'utf8'), context);
  return { log: context.battleLog, entries, wizard, wolf, state: context.gameState,
    lines: () => entries.children.map(line => line.textContent) };
}

test('copy text includes all entries and queued turn events in order without changing the log', () => {
  const { log, wizard, wolf, lines } = setup();
  log.beginRound(1); log.beginTurn(wizard); log.damage(wolf, 4);
  assert.equal(log.getText(), 'Ход 1\nХодит: Волшебник\nВолк получил урон: 4.');
  assert.equal(lines().length, 2, 'taking a copy does not flush queued events');
  log.finishTurnStart();
  const text = log.getText();
  assert.equal(text, 'Ход 1\nХодит: Волшебник\nВолк получил урон: 4.');
  log.reset(); assert.equal(log.getText(), '');
});

test('round headings follow the scheduler rather than guessing from creature order', () => {
  const { log, wizard, wolf, lines } = setup();
  log.beginRound(1);
  log.beginTurn(wolf);
  log.beginTurn(wizard);
  log.beginRound(2);
  log.beginTurn(wizard);
  assert.deepEqual(lines(), ['Ход 1', 'Ходит: Волк', 'Ходит: Волшебник', 'Ход 2', 'Ходит: Волшебник']);
});

test('summoning and summon turns do not invent a new round', () => {
  const { log, wizard, state, lines } = setup();
  log.beginRound(1);
  log.beginTurn(wizard);
  const spirit = { id: 'spirit-1', type: 'lake-spirit', name: 'Дух озера', hp: 1 };
  state.entities.push(spirit);
  log.summoned(wizard, spirit);
  log.beginTurn(spirit);
  assert.equal(lines().filter(text => /^Ход [0-9]/.test(text)).length, 1);
  log.beginRound(2);
  log.beginTurn(wizard);
  assert.deepEqual(lines().slice(-2), ['Ход 2', 'Ходит: Волшебник']);
});

test('damage includes zero and ES; expired summons disappear while killed ones die', () => {
  const { log, wizard, wolf, lines } = setup();
  log.damage(wolf, 0, 4);
  log.removed(wolf);
  log.markDisappearance(wizard);
  log.removed(wizard);
  assert.deepEqual(lines(), ['Волк получил урон: 0 [-4 ES].', 'Волк погибает.', 'Волшебник исчезает.']);
});

test('turn opening lists bonuses before automatic effects, but flushes before a death', () => {
  const { log, wizard, lines } = setup();
  log.beginRound(1);
  log.beginTurn(wizard);
  log.applied(wizard, { name: 'Адреналиновый откат', casterName: wizard.name });
  log.bonus(wizard, 'ОД');
  log.finishTurnStart();
  assert.ok(lines()[2].includes('+1 ОД'));
  assert.ok(lines()[3].includes('Адреналиновый откат'));
  log.beginTurn(wizard);
  log.damage(wizard, 2);
  log.removed(wizard);
  assert.deepEqual(lines().slice(-2), ['Волшебник получил урон: 2.', 'Волшебник погибает.']);
});

test('scroll follows new entries only when the reader is near the bottom', () => {
  const { log, wizard, entries } = setup();
  for (let i = 0; i < 12; i++) log.bonus(wizard, 'ОД');
  assert.equal(entries.scrollTop, entries.scrollHeight);
  entries.scrollTop = 0;
  log.bonus(wizard, 'ОП');
  assert.equal(entries.scrollTop, 0);
});

test('loading a battle clears history and round/disappearance tracking; text stays plain', () => {
  const { log, wizard, entries, lines } = setup();
  log.markDisappearance(wizard);
  log.beginTurn(wizard);
  log.reset();
  log.beginRound(1);
  log.beginTurn(wizard);
  log.removed(wizard);
  log.cast(wizard, { name: '<img src=x>' });
  assert.deepEqual(lines().slice(0, 3), ['Ход 1', 'Ходит: Волшебник', 'Волшебник погибает.']);
  assert.equal(entries.children.at(-1).textContent, 'Волшебник применяет «<img src=x>».');
});

test('hidden obstacle message does not identify the concealed creature', () => {
  const { log, lines } = setup();
  log.blocked();
  assert.deepEqual(lines(), ['Что-то преграждает дорогу!']);
});

test('critical damage uses the requested prefix and damage color', () => {
  const { log, wolf, lines, entries } = setup();
  log.damage(wolf, 4, 0, true);
  assert.deepEqual(lines(), ['Критический удар!\nВолк получил урон: 4 + 0 [крит] = 4.']);
  assert.equal(entries.children[0].className, 'battle-log-damage');
});

test('casts with no target omit target text, including AI destination objects', () => {
  const { log, wizard, wolf, lines } = setup();
  const toad = { name: 'Гигантская жаба' };
  log.cast(toad, { name: 'Прыжок', target: 'none' }, { position: { x: 1, y: 2 } });
  log.cast(wizard, { name: 'Призыв', target: 'none' }, wolf);
  log.cast(wizard, { name: 'Огненный выстрел', target: 'any' }, wolf);
  log.cast(wizard, { name: 'Телепорт', target: 'none' });
  assert.deepEqual(lines(), [
    'Гигантская жаба применяет «Прыжок».',
    'Волшебник применяет «Призыв».',
    'Волшебник применяет «Огненный выстрел» — цель: Волк.',
    'Волшебник применяет «Телепорт».'
  ]);
});

test('damage terms retain zero critical and modifier contributions when queued or copied', () => {
  const {log,wizard,wolf,lines}=setup();
  log.beginTurn(wizard);
  log.damage(wolf,4,0,true,[{amount:4,damageType:'physical',kind:'base'},
    {amount:0,damageType:'earth',kind:'modifier'}]);
  const expected='Критический удар!\nВолк получил урон: 4 + 0 [крит] + 0 [модификаторы] = 4.';
  assert(log.getText().endsWith(expected));
  log.finishTurnStart(); assert.equal(lines().at(-1),expected);
});

test('damage formula shows protection, vulnerability and omits the redundant single-term total', () => {
  const {log,wolf,lines}=setup();
  log.damage(wolf,2,0,false,[{amount:2,rawDamage:6,resistance:4,damageType:'physical',kind:'base'},
    {amount:0,rawDamage:2,resistance:2,damageType:'earth',kind:'modifier'}]);
  assert.equal(lines().at(-1),'Волк получил урон: (6 - 4) + (2 - 2) [модификаторы] = 2.');
  log.damage(wolf,3,0,false,[{amount:3,rawDamage:2,resistance:-1,damageType:'earth',kind:'base'}]);
  assert.equal(lines().at(-1),'Волк получил урон: (2 + 1).');
  log.damage(wolf,2,0,false,[{amount:2,rawDamage:2,resistance:0,damageType:'earth',kind:'base'}]);
  assert.equal(lines().at(-1),'Волк получил урон: 2.');
});


test('ES suffix is displayed only for a positive actual absorption', () => {
  const {log,wolf,lines}=setup();
  log.damage(wolf,2,0);
  assert.equal(lines().at(-1),'Волк получил урон: 2.');
  log.damage(wolf,0,2);
  assert.equal(lines().at(-1),'Волк получил урон: 0 [-2 ES].');
});

test('Light vulnerability shows its multiplier before ES and integer rounding', () => {
  const { log, wolf, lines } = setup();
  log.damage(wolf, 6, 4, false, [{ amount: 6, rawDamage: 9, resistance: 2,
    receivedMultiplier: 1.5, absorbed: 4, damageType: 'light', kind: 'base' }]);
  assert(lines().at(-1).includes('⌊(9 - 2) × 1,5⌋ [Спектральная сущность] - 4 [ES]'));
});

test('block logs distinguish blocked physical damage from armor and elemental modifiers',()=>{
  const {log,wizard,wolf,lines}=setup();
  log.block(wizard,wolf);
  log.damage(wolf,10,0,false,[{rawDamage:16,amount:8,blockReduction:5,resistance:3,damageType:'physical',kind:'base'},
    {rawDamage:2,amount:2,resistance:0,damageType:'earth',kind:'modifier'}]);
  assert.deepEqual(lines(),['Волк блокирует атаку: Волшебник.',
    'Волк получил урон: (16 - 5 [блок] - 3) + 2 [модификаторы] = 10.']);
});
