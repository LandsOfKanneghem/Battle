const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');

async function setup({ direction = 'right', far = false, missing = false } = {}) {
  let time = 0, serial = 0, hits = 0, completions = 0;
  const timers = new Map(), motions = [];
  const setTimeout = (fn, delay) => {
    const id = ++serial; timers.set(id, { fn, at: time + delay }); return id;
  };
  const node = () => ({ style: {}, dataset: {}, children: [],
    setAttribute() {},
    appendChild(child) { this.children.push(child); child.parent = this; },
    get firstElementChild() { return this.children[0]; },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); },
    animate(frames, options) {
      const motion = { frames, options, cancelled: false, cancel() { this.cancelled = true; } };
      motions.push(motion); return motion;
    }
  });
  const battlefield = { ...node(), clientLeft: 3, clientTop: 3,
    getBoundingClientRect: () => ({ left: 30, top: 50 }) };
  const ctx = { CREATURE_TEMPLATES: {}, setTimeout, clearTimeout: id => timers.delete(id),
    document: { createElement: node },
    preloadCreatureProjectile: async kind => kind !== 'other-broken-projectile',
    Image: class { set src(value) { missing ? this.onerror() : this.onload(); } }
  };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'data/creatures/bandit.js'), 'utf8'), ctx);
  const caster = { type: 'bandit', hp: 40, position: { x: 2, y: 2 },
    svg: { dataset: { facing: direction, animation: 'idle' }, querySelector: () => ({}),
      getBoundingClientRect: () => ({ left: 75, top: 65, width: 90, height: 108 }) } };
  const victim = { hp: 100, position: { x: 6, y: 2 },
    svg: { getBoundingClientRect: () => ({ left: far ? 1500 : 240, top: 65, width: 90, height: 108 }) } };
  ctx.gameState = { battlefield, SIZE: 12, battleVersion: 1, turnVersion: 1, entities: [caster, victim],
    cells: Array.from({ length: 144 }, () => ({ getBoundingClientRect: victim.svg.getBoundingClientRect })) };
  ctx.playCreatureAttack = (unit, target, done, action, options) => {
    assert.equal(action, 'throw'); unit.svg.dataset.animation = 'throw';
    const animation = ctx.CREATURE_TEMPLATES.bandit.appearance.animations;
    animation.directions[direction].throw.forEach((frame, i) => setTimeout(() => options.onFrame(frame), i * 100));
    setTimeout(() => { unit.svg.dataset.animation = 'idle'; done(); }, 1200);
    return true;
  };
  vm.runInContext(fs.readFileSync(path.join(root, 'banditProjectile.js'), 'utf8'), ctx);
  const preloaded = await ctx.preloadCreatureProjectile('bandit');
  function advance(ms) {
    const end = time + ms;
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= end)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      time = next[1].at; timers.delete(next[0]); next[1].fn();
    }
    time = end;
  }
  return { ctx, caster, victim, battlefield, motions, timers, preloaded, advance,
    cast: () => ctx.playCreatureAxeThrow(caster, victim.position, () => hits++, () => completions++),
    hits: () => hits, completions: () => completions };
}

for (const direction of ['right', 'left', 'down', 'up']) {
  test(`${direction}: release uses the actual throw-frame index across atlas rows; impact once, wait for reload`, async () => {
    const h = await setup({ direction });
    assert.equal(h.preloaded, true); assert.equal(h.cast(), true);
    h.advance(299); assert.equal(h.battlefield.children.length, 0); assert.equal(h.hits(), 0);
    h.advance(1); assert.equal(h.battlefield.children.length, 1);
    assert.equal(h.battlefield.children[0].dataset.type, 'bandit-axe');
    const spin = h.motions.find(m => m.options.iterations === Infinity);
    assert.equal(spin.options.easing, 'steps(8)');
    const flight = h.motions.find(m => m.options.iterations !== Infinity);
    h.advance(flight.options.duration - 1); assert.equal(h.hits(), 0);
    h.advance(1); assert.equal(h.hits(), 1); assert.equal(h.completions(), 0);
    assert.equal(h.battlefield.children.length, 0);
    flight.onfinish(); assert.equal(h.hits(), 1, 'timer and WAAPI cannot impact twice');
    h.advance(1200); assert.equal(h.completions(), 1); assert.equal(h.hits(), 1);
    assert.equal(h.caster.svg.dataset.animation, 'idle'); assert.equal(h.timers.size, 0);
  });
}

test('a long flight may outlast reload; completion still waits for the one impact', async () => {
  const h = await setup({ far: true }); h.cast(); h.advance(1200);
  assert.equal(h.caster.svg.dataset.animation, 'idle');
  assert.equal(h.hits(), 0); assert.equal(h.completions(), 0);
  h.advance(3000); assert.equal(h.hits(), 1); assert.equal(h.completions(), 1);
  assert.equal(h.battlefield.children.length, 0); assert.equal(h.timers.size, 0);
});

for (const phase of [200, 320, 900]) for (const change of ['battle', 'turn', 'death', 'removed']) {
  test(`cancels ${phase}ms/${change} without a delayed hit/completion or a lingering projectile`, async () => {
    const h = await setup({ far: true }); h.cast(); h.advance(phase);
    if (change === 'battle') h.ctx.gameState.battleVersion++;
    if (change === 'turn') h.ctx.gameState.turnVersion++;
    if (change === 'death') h.caster.hp = 0;
    if (change === 'removed') h.ctx.gameState.entities = [h.victim];
    h.advance(4000);
    assert.equal(h.hits(), 0); assert.equal(h.completions(), 0);
    assert.equal(h.battlefield.children.length, 0); assert.equal(h.timers.size, 0);
  });
}

test('missing optional atlas/projectile falls back, preserving other creatures\' preload behavior', async () => {
  const h = await setup({ missing: true });
  assert.equal(h.preloaded, false); assert.equal(h.cast(), false);
  assert.equal(await h.ctx.preloadCreatureProjectile('other-broken-projectile'), false);
  assert.equal(await h.ctx.preloadCreatureProjectile('wolf'), true);
  assert.equal(h.ctx.playCreatureAxeThrow({ type: 'wolf' }, h.victim.position, () => {}, () => {}), false);
});
