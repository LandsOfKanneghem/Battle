const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');

async function setup({ failedImage = false, direction = 'right', targetX = 6 } = {}) {
  let time = 0, serial = 0, impacts = 0;
  const timers = new Map(), motions = [];
  const setTimeout = (fn, delay) => { const id = ++serial; timers.set(id, { fn, at: time + delay }); return id; };
  const node = () => ({ style: {}, dataset: {}, children: [],
    appendChild(child) { this.children.push(child); child.parent = this; },
    get firstElementChild() { return this.children[0]; },
    setAttribute() {},
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); },
    animate(frames, options) {
      const motion = { frames, options, phase: this.dataset.phase, cancelled: false,
        cancel() { this.cancelled = true; } };
      motions.push(motion); return motion;
    } });
  const battlefield = { ...node(), clientLeft: 3, clientTop: 3,
    getBoundingClientRect: () => ({ left: 30, top: 50 }) };
  const ctx = { CREATURE_TEMPLATES: {}, setTimeout, clearTimeout: id => timers.delete(id),
    document: { createElement: node },
    Image: class { set src(value) { failedImage ? this.onerror() : this.onload(); } } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'data/creatures/ghost-monk.js'), 'utf8'), ctx);
  const caster = { type: 'ghost-monk', hp: 43, position: { x: 2, y: 2 },
    svg: { dataset: { facing: direction, animation: 'idle' }, querySelector: () => ({}),
      getBoundingClientRect: () => ({ left: 75, top: 65, width: 90, height: 108 }) } };
  const victim = { hp: 100, position: { x: targetX, y: 2 },
    svg: { getBoundingClientRect: () => ({ left: targetX * 48 + 12, top: 65, width: 90, height: 108 }) } };
  ctx.gameState = { battlefield, SIZE: 12, battleVersion: 1, turnVersion: 1, entities: [caster, victim],
    cells: Array.from({ length: 144 }, () => ({ getBoundingClientRect: victim.svg.getBoundingClientRect })) };
  ctx.playCreatureAttack = (unit, target, done, action, options) => {
    assert.equal(action, 'cast'); unit.svg.dataset.animation = 'cast';
    const config = ctx.CREATURE_TEMPLATES['ghost-monk'].appearance.animations;
    config.directions[direction].cast.forEach((frame, i) => setTimeout(() => options.onFrame(frame), i * 90));
    setTimeout(() => { unit.svg.dataset.animation = 'idle'; done(); }, 720);
    return true;
  };
  vm.runInContext(fs.readFileSync(path.join(root, 'ghostMonkProjectile.js'), 'utf8'), ctx);
  const preloaded = await ctx.preloadCreatureProjectile('ghost-monk');
  function advance(ms) {
    const end = time + ms;
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      time = next[1].at; timers.delete(next[0]); next[1].fn();
    }
    time = end;
  }
  return { ctx, caster, victim, battlefield, motions, timers, preloaded, advance,
    cast: () => ctx.playCreatureProjectileCast(caster, victim.position, () => impacts++),
    impacts: () => impacts };
}

for (const direction of ['right', 'left', 'down', 'up']) {
  test(`${direction}: one exact-sized sphere follows the palms and applies one impact after flight`, async () => {
    const h = await setup({ direction }); assert.equal(h.preloaded, true); assert.equal(h.cast(), true);
    h.advance(359); assert.equal(h.battlefield.children.length, 0); assert.equal(h.impacts(), 0);
    h.advance(1);
    const orb = h.battlefield.children[0], size = [orb.style.width, orb.style.height];
    assert.equal(orb.dataset.phase, 'hands');
    assert.equal(orb.style.zIndex, direction === 'up' ? '2' : '4');
    assert.equal(orb.firstElementChild.style.transform, direction === 'left' ? 'scaleX(-1)' : 'none');
    const handMotion = h.motions[0];
    if (direction === 'right') assert(handMotion.frames[1].transform.startsWith('translate(19.375px,'));
    if (direction === 'left') assert(handMotion.frames[1].transform.startsWith('translate(-19.375px,'));
    h.advance(90);
    assert.equal(h.battlefield.children[0], orb); assert.equal(orb.dataset.phase, 'flight');
    assert.deepEqual([orb.style.width, orb.style.height], size); assert.equal(handMotion.cancelled, true);
    assert.equal(h.impacts(), 0);
    const flight = h.motions.find(motion => motion.phase === 'flight' && motion.options.iterations !== Infinity);
    h.advance(flight.options.duration - 1); assert.equal(h.impacts(), 0);
    h.advance(1); assert.equal(h.impacts(), 1); assert.equal(h.caster.svg.dataset.animation, 'idle');
    assert.equal(h.battlefield.children.length, 1); assert.equal(h.battlefield.children[0].dataset.phase, 'impact');
    flight.onfinish(); assert.equal(h.impacts(), 1, 'timer and animation finish cannot hit twice');
    h.advance(180); assert.equal(h.battlefield.children.length, 0); assert.equal(h.timers.size, 0);
  });
}

for (const phase of [400, 500, 730]) {
  for (const change of ['battle', 'turn', 'death', 'removed']) {
    test(`cancels at ${phase}ms on ${change}, removing the orb and preventing delayed damage`, async () => {
      const h = await setup(); h.cast(); h.advance(phase);
      if (change === 'battle') h.ctx.gameState.battleVersion++;
      if (change === 'turn') h.ctx.gameState.turnVersion++;
      if (change === 'death') h.caster.hp = 0;
      if (change === 'removed') h.ctx.gameState.entities = [h.victim];
      h.advance(2000);
      assert.equal(h.impacts(), 0); assert.equal(h.battlefield.children.length, 0); assert.equal(h.timers.size, 0);
    });
  }
}

test('missing optional artwork falls back and unrelated creatures do not opt in', async () => {
  const h = await setup({ failedImage: true });
  assert.equal(h.preloaded, false); assert.equal(h.cast(), false);
  assert.equal(h.ctx.playCreatureProjectileCast({ type: 'shadow' }, h.victim.position, () => assert.fail()), false);
  assert.equal(h.battlefield.children.length, 0);
});
