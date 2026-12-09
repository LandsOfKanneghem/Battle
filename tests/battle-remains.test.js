const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

function setup() {
  let time = 0, serial = 0;
  const timers = new Map(), removed = [], queued = [], shadowCalls = [];
  const node = () => {
    const classes = new Set(), values = {};
    return { children: [], attrs: {}, dataset: {}, events: {}, innerHTML: '', hidden: true,
      style: { getPropertyValue: key => values[key] ?? '', setProperty: (key, value) => { values[key] = value; }, removeProperty: key => { delete values[key]; } },
      classList: { add: (...names) => names.forEach(n => classes.add(n)), remove: (...names) => names.forEach(n => classes.delete(n)), contains: name => classes.has(name) },
      get isConnected() { return this.connected === true || !!this.parent?.isConnected; },
      setAttribute(key, value) { this.attrs[key] = String(value); },
      getAttribute(key) { return this.attrs[key] ?? null; },
      addEventListener(key, callback) { this.events[key] = callback; },
      removeEventListener(key) { delete this.events[key]; },
      appendChild(child) { child.remove(); this.children.push(child); child.parent = this; },
      remove() { if (this.parent) { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; } },
      cloneNode() { const clone = node(); clone.attrs = { ...this.attrs }; clone.dataset = { ...this.dataset }; clone.innerHTML = this.innerHTML; classes.forEach(n => clone.classList.add(n)); return clone; }
    };
  };
  const ctx = { document: { getElementById: node, createElement: node, createElementNS: node },
    CREATURE_TEMPLATES: {}, INVISIBILITY: { icon: '' },
    setTimeout: (callback, delay) => { const id = ++serial; timers.set(id, { callback, at: time + delay }); return id; },
    clearTimeout: id => timers.delete(id), updatePanel() {}, removeCasterEffects() {},
    stopCreatureAnimation() {}, hasActiveState: (entity, id) => entity.states?.some(s => s.id === id),
    battleLog: { removed: entity => removed.push(entity.id) } };
  ctx.window = ctx; vm.createContext(ctx);
  for (const file of ['gameState.js', ...['wolf', 'black-wolf', 'dragon-turtle', 'hill-giant', 'giant-toad', 'shadow', 'ghost-monk', 'skeleton'].map(kind => `data/creatures/${kind}.js`), 'battleRemains.js', 'movement.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
  }
  const state = ctx.gameState, field = node(); field.connected = true;
  state.cells = Array.from({ length: 144 }, () => { const cell = node(); field.appendChild(cell); return cell; });
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) state.terrain.set(`${x},${y}`, 'grass');
  state.turnQueue = ctx.turnQueue = { remove: id => queued.push(id) };
  ctx.beginTurn = () => { state.turnVersion++; state.activeEntityId = 'hero'; };
  const create = (type = 'wolf', position = { x: 3, y: 3 }) => {
    const entity = { id: `${type}-${++serial}`, type, name: type, hp: 0, states: [], position, svg: node() };
    entity.svg.classList.add('battle-creature', type); entity.svg.dataset.facing = 'right';
    state.cells[position.y * 12 + position.x].appendChild(entity.svg);
    state.entities.push(entity); state.turnSlots.set(entity.id, node());
    return entity;
  };
  const hero = create('wizard', { x: 0, y: 0 }); hero.id = 'hero'; hero.hp = 100;
  state.activeEntityId = hero.id;
  ctx.playCreatureDisappear = (entity, done, options) => { shadowCalls.push(options); ctx.setTimeout(done, options.duration); return true; };
  function advance(ms) {
    const end = time + ms;
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      time = next[1].at; timers.delete(next[0]); next[1].callback();
    }
    time = end;
  }
  return { ctx, state, create, advance, removed, queued, shadowCalls, timers };
}

for (const kind of ['wolf', 'black-wolf', 'dragon-turtle', 'hill-giant', 'giant-toad', 'skeleton']) {
  test(`${kind}: removed from combat immediately, corpse after 450 ms even on the next turn`, () => {
    const h = setup(), dead = h.create(kind); h.state.activeEntityId = dead.id;
    h.ctx.removeDefeatedEntities();
    assert(!h.state.entities.includes(dead));
    assert.deepEqual(h.queued, [dead.id]); assert.deepEqual(h.removed, [dead.id]);
    assert.equal(h.state.corpses.length, 0); assert.equal(h.state.activeEntityId, 'hero');
    h.advance(449); assert.equal(h.state.corpses.length, 0);
    h.advance(1); assert.equal(h.state.corpses.length, 1);
    const corpse = h.state.corpses[0];
    assert.equal(corpse.type, kind); assert.equal(corpse.position.x, 3); assert.equal(corpse.position.y, 3);
    assert(corpse.element.classList.contains('battle-corpse'));
    assert(!corpse.element.classList.contains('battle-creature'));
    assert.equal(h.state.isFree({ x: 3, y: 3 }), true);
    assert.equal(h.state.obstacles.size, 0);
    assert.equal(corpse.element.innerHTML.includes('black-wolf-palette'), false);
    if (kind === 'black-wolf') assert.match(corpse.element.innerHTML, /corpses\/black-wolf-closed-eyes-right\.png/);
    h.ctx.removeDefeatedEntities(); h.advance(1000); assert.equal(h.state.corpses.length, 1);
  });
}

test('all configured deaths and corpses have packed assets and the requested short duration', () => {
  const { ctx } = setup();
  for (const kind of ['wolf', 'black-wolf', 'dragon-turtle', 'hill-giant', 'giant-toad', 'skeleton']) {
    const config = ctx.CREATURE_TEMPLATES[kind].appearance.death;
    assert.equal(config.duration, 450);
    const atlas = fs.readFileSync(path.join(root, config.spriteSheet));
    assert.equal(atlas.readUInt32BE(16), 2304); assert.equal(atlas.readUInt32BE(20), 672);
    for (const sprite of Object.values(config.corpseSprites)) {
      const png = fs.readFileSync(path.join(root, sprite));
      assert.equal(png.readUInt32BE(16), 288); assert.equal(png.readUInt32BE(20), 224);
    }
  }
  assert.equal(ctx.CREATURE_TEMPLATES.shadow.appearance.death.mode, 'dissolve');
  assert.equal(ctx.CREATURE_TEMPLATES.shadow.appearance.death.corpseSprites, undefined);
});

test('Skeleton starts crumbling immediately in every facing and keeps the pile on the death tile', () => {
  for (const facing of ['right', 'left', 'down', 'up']) {
    const h = setup(), dead = h.create('skeleton', {x:4,y:3}); dead.svg.dataset.facing = facing;
    h.ctx.removeDefeatedEntities();
    const visual = h.state.cells[3*12+4].children[0];
    assert.equal(visual.dataset.deathFrame, '0');
    assert.match(visual.innerHTML, /deaths\/skeleton-white\.png/);
    assert.equal(visual.dataset.animationOverflow, 'true');
    dead.position = {x:9,y:9}; h.advance(450);
    const corpse = h.state.corpses[0];
    assert.equal(corpse.position.x, 4); assert.equal(corpse.position.y, 3);
    assert.equal(corpse.element, visual);
    assert.match(corpse.element.innerHTML, new RegExp(`corpses/skeleton-white-${facing === 'left' ? 'right' : facing}\\.png`));
  }
});

test('death position and mirrored facing are fixed independently from later entity movement', () => {
  const h = setup(), dead = h.create('wolf', { x: 8, y: 8 });
  dead.deathPosition = { x: 2, y: 3 }; dead.svg.dataset.facing = 'left';
  h.ctx.removeDefeatedEntities(); h.advance(450);
  const corpse = h.state.corpses[0];
  assert.equal(corpse.position.x, 2); assert.equal(corpse.position.y, 3);
  assert.equal(corpse.element.parent, h.state.cells[3 * 12 + 2]);
  assert.match(corpse.element.innerHTML, /translate\(144 0\) scale\(-1 1\)/);
});

test('multiple corpses share a cell without becoming occupants; Shadow leaves none', () => {
  const h = setup(); h.create('wolf'); h.create('dragon-turtle'); h.create('shadow');
  h.ctx.removeDefeatedEntities(); h.state.turnVersion++; h.advance(450);
  assert.equal(h.state.corpses.length, 2);
  assert.equal(h.shadowCalls.length, 1); assert.equal(h.shadowCalls[0].afterDeath, true); assert.equal(h.shadowCalls[0].duration, 450);
  assert.equal(h.state.isFree({ x: 3, y: 3 }), true);
});

test('a dying invisible Shadow is revealed for its dissolve, while a living Shadow stays hidden', () => {
  const h = setup(), dead = h.create('shadow'), alive = h.create('shadow', { x: 4, y: 3 });
  alive.hp = 10;
  for (const entity of [dead, alive]) {
    entity.states.push({ id: 'invisibility' });
    entity.svg.classList.add('entity-invisible');
    entity.svg.style.setProperty('opacity', '0');
    assert.equal(h.state.isHiddenFromPlayer(entity), true);
  }
  h.ctx.removeDefeatedEntities();
  assert.equal(dead.svg.classList.contains('entity-invisible'), false);
  assert.equal(dead.svg.style.getPropertyValue('opacity'), '');
  assert.equal(h.shadowCalls.length, 1);
  assert.equal(alive.svg.classList.contains('entity-invisible'), true);
  assert.equal(h.state.isHiddenFromPlayer(alive), true);
  h.state.turnVersion++;
  h.advance(449); assert.equal(dead.svg.isConnected, true);
  h.advance(1); assert.equal(dead.svg.isConnected, false);
  assert.equal(h.state.corpses.length, 0);
});

test('new battle resets pending deaths and completed corpses, with no late body appearing', () => {
  const h = setup(); h.create('wolf'); h.ctx.removeDefeatedEntities(); h.advance(450);
  const corpse = h.state.corpses[0]; h.create('giant-toad'); h.ctx.removeDefeatedEntities(); h.advance(200);
  h.state.battleVersion++; h.ctx.resetBattleRemains(); h.advance(1000);
  assert.equal(h.state.corpses.length, 0); assert.equal(corpse.element.isConnected, false);
  assert.equal(h.timers.size, 0);
});

test('unsupported creatures disappear normally; missing death art falls back to one corpse', () => {
  const h = setup(), other = h.create('nymph'); h.ctx.removeDefeatedEntities();
  assert.equal(other.svg.isConnected, false); assert.equal(h.state.corpses.length, 0);
  h.create('wolf'); h.ctx.removeDefeatedEntities();
  const visual = h.state.cells[3 * 12 + 3].children[0]; visual.events.error(); h.advance(1000);
  assert.equal(h.state.corpses.length, 1); assert.equal(h.timers.size, 0);
});

test('Ghost Monk plays its sheet after removal and leaves no corpse', async () => {
  const h = setup(), ghost = h.create('ghost-monk');
  const loaded = [];
  h.ctx.Image = class { set src(value) { loaded.push(value); this.onload(); } };
  await h.ctx.preloadCreatureDeath('ghost-monk');
  assert.deepEqual(loaded, ['assets/homm2/deaths/ghost-monk-opaque.png']);
  ghost.svg.classList.add('entity-invisible');
  h.ctx.removeDefeatedEntities();
  const visual = h.state.cells[3 * 12 + 3].children[0];
  assert(!visual.classList.contains('entity-invisible'));
  assert(!h.state.entities.includes(ghost));
  h.state.turnVersion++;
  h.advance(449);
  assert.equal(visual.dataset.deathFrame, '7');
  assert.match(visual.innerHTML, /deaths\/ghost-monk-opaque\.png/);
  assert.equal(visual.isConnected, true);
  h.advance(1);
  assert.equal(visual.isConnected, false);
  assert.equal(h.state.corpses.length, 0);
  assert.equal(h.shadowCalls.length, 0);
});
