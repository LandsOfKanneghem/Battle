const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');

function setup() {
  let time = 0, serial = 0;
  const timers = new Map(), motions = [];
  const node = () => ({ attrs: {}, events: {}, dataset: {}, children: [],
    setAttribute(key, value) { this.attrs[key] = String(value); },
    getAttribute(key) { return this.attrs[key] ?? null; },
    removeAttribute(key) { delete this.attrs[key]; },
    appendChild(child) { this.children.push(child); child.parent = this; return child; },
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); },
    addEventListener(key, callback) { this.events[key] = callback; } });
  const ctx = { CREATURE_TEMPLATES: {}, INVISIBILITY: { icon: '' },
    document: { createElementNS: () => node() },
    setTimeout: (callback, delay) => { const id = ++serial; timers.set(id, { callback, at: time + delay }); return id; },
    clearTimeout: id => timers.delete(id),
    createCreatureSvg: () => ({ ...node(), innerHTML: '<image href="static.png"/>', image: node(), idleImage: node(), group: node(),
      querySelector(selector) { return selector === '[data-animation-atlas]' ? this.image : selector === '[data-animation-idle]' ? this.idleImage : this.group; },
      animate(frames, options) { const motion = { frames, options, cancelled: false, cancel() { this.cancelled = true; } }; motions.push(motion); return motion; } }),
    gameState: { battleVersion: 1, turnVersion: 1, SIZE: 12, entities: [],
      battlefield: { classList: { remove() {} } },
      cells: Array.from({ length: 144 }, (_, i) => ({ getBoundingClientRect: () => ({ left: i % 12 * 48, top: Math.floor(i / 12) * 48 }) })) } };
  ctx.window = ctx; ctx.hasActiveState=(unit,id)=>(unit.states??[]).some(s=>s.id===id&&!s.suppressed); vm.createContext(ctx);
  ctx.gameState.canTraverse = (...args) => ctx.gameState.isFree(...args);
  ctx.gameState.isFlying = () => false;
  for (const file of ['data/equipment.js', 'data/equipment/chest-armor.js', 'data/creatures/wolf.js', 'data/creatures/black-wolf.js', 'data/creatures/dragon-turtle.js',
    'data/creatures/hill-giant.js', 'data/creatures/giant-toad.js', 'data/creatures/lake-spirit.js', 'data/creatures/shadow.js', 'data/creatures/ghost-monk.js', 'data/creatures/rogue.js', 'data/creatures/skeleton.js', 'data/creatures/zombie.js', 'data/creatures/vampire.js', 'data/creatures/bat.js', 'creatureAnimations.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx);
  const create = (type = 'wolf') => {
    const entity = { id: type, type, hp: 30, mp: 5, states: type==='vampire'?[{id:'polymorph-bat',permanent:true}]:[], position: { x: 2, y: 2 }, svg: ctx.createCreatureSvg(type) };
    ctx.gameState.entities.push(entity); return entity;
  };
  function advance(ms) {
    const end = time + ms;
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      time = next[1].at; timers.delete(next[0]); next[1].callback();
    }
    time = end;
  }
  return { ctx, create, advance, timers, motions };
}

test('wolf atlas contains every declared frame at the expected resolution', () => {
  const { ctx } = setup(), config = ctx.CREATURE_TEMPLATES.wolf.appearance.animations;
  const png = fs.readFileSync(path.join(root, config.spriteSheet));
  assert.equal(png.readUInt32BE(16), config.columns * config.frameWidth);
  assert.equal(png.readUInt32BE(20), config.rows * config.frameHeight);
  for (const direction of Object.values(config.directions)) {
    for (const frame of [direction.idle, ...direction.walk, ...direction.attack]) assert(frame >= 0 && frame < config.columns * config.rows);
  }
});

test('Ghost Monk has eight walk/attack frames per direction and restores idle', () => {
  const { ctx, create, advance } = setup(), unit = create('ghost-monk');
  const c = ctx.CREATURE_TEMPLATES['ghost-monk'].appearance.animations;
  const png = fs.readFileSync(path.join(root, c.spriteSheet));
  assert.equal(png.readUInt32BE(16), c.frameWidth * c.columns);
  assert.equal(png.readUInt32BE(20), c.frameHeight * c.rows);
  for (const [direction, from] of [['up', { x: 2, y: 3 }], ['down', { x: 2, y: 1 }],
    ['right', { x: 1, y: 2 }], ['left', { x: 3, y: 2 }]]) {
    assert.equal(c.directions[direction].walk.length, 8);
    assert.equal(c.directions[direction].attack.length, 8);
    let completed = 0;
    assert(ctx.playCreatureWalk(unit, from, () => completed++)); advance(c.stepDuration);
    assert.equal(unit.svg.dataset.facing, direction);
    assert(ctx.playCreatureAttack(unit, { x: 4 - from.x, y: 4 - from.y }, () => completed++)); advance(c.attackDuration);
    assert.equal(completed, 2);
    assert.equal(unit.svg.dataset.animation, 'idle');
    assert.equal(unit.svg.dataset.animationFrame, c.directions[direction].idle);
  }
});

test('previously published Ghost Monk asset URLs keep working with cached creature definitions', () => {
  const aliases = {
    'assets/homm2/animations/ghost-monk-solid.png': ['assets/homm2/animations/ghost-monk.png', 'assets/homm2/animations/ghost-monk-opaque.png'],
    'assets/homm2/deaths/ghost-monk-opaque.png': ['assets/homm2/deaths/ghost-monk.png'],
    'assets/map-editor/mobs/ghost-monk-right-opaque.png': ['assets/map-editor/mobs/ghost-monk-right.png']
  };
  for (const [current, previous] of Object.entries(aliases)) {
    for (const url of previous) assert.deepEqual(fs.readFileSync(path.join(root, url)), fs.readFileSync(path.join(root, current)), url);
  }
});

test('a projectile cast switches its sheet and delivers frame callbacks before restoring the original idle', () => {
  const { ctx, create, advance } = setup(), unit = create('ghost-monk'), frames = [];
  const config = ctx.CREATURE_TEMPLATES['ghost-monk'].appearance.animations;
  assert(ctx.playCreatureAttack(unit, { x: 4, y: 2 }, () => {}, 'cast', {
    spriteSheet: config.projectileCast.spriteSheet,
    onFrame: frame => frames.push(frame)
  }));
  assert.equal(unit.svg.image.attrs.href, config.projectileCast.spriteSheet);
  advance(449); assert.deepEqual(frames, [24, 25, 26, 27, 28]);
  advance(1); assert.deepEqual(frames, [24, 25, 26, 27, 28, 29]);
  advance(270);
  assert.deepEqual(frames, [24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(unit.svg.image.attrs.href, config.spriteSheet);
  assert.equal(unit.svg.dataset.animation, 'idle');
});

test('standing wolves use dedicated idle poses rather than frozen walk or attack frames', () => {
  const { ctx, create, advance } = setup(), wolf = create();
  const directions = ctx.CREATURE_TEMPLATES.wolf.appearance.animations.directions;
  assert.equal(directions.right.idle, 24, 'frame 24 preserves the original standing sprite');
  assert.equal(directions.left.idle, directions.right.idle);
  assert.equal(wolf.svg.dataset.animation, 'idle');
  assert.equal(wolf.svg.dataset.animationFrame, directions.right.idle);
  for (const [direction, from] of [['up', { x: 2, y: 3 }], ['down', { x: 2, y: 1 }],
    ['right', { x: 1, y: 2 }], ['left', { x: 3, y: 2 }]]) {
    const poses = directions[direction];
    assert(!poses.walk.includes(poses.idle));
    assert(!poses.attack.includes(poses.idle));
    ctx.playCreatureWalk(wolf, from, () => {}); advance(280);
    assert.equal(wolf.svg.dataset.animationFrame, poses.idle);
    const target = { x: 4 - from.x, y: 4 - from.y };
    ctx.playCreatureAttack(wolf, target, () => {}); advance(400);
    assert.equal(wolf.svg.dataset.animationFrame, poses.idle);
  }
});

test('only the front resting pose uses a 2x source; movement and attacks use the original atlas', () => {
  const { ctx, create, advance } = setup(), wolf = create();
  const direction = ctx.CREATURE_TEMPLATES.wolf.appearance.animations.directions.down;
  const png = fs.readFileSync(path.join(root, direction.idleSprite));
  assert.equal(png.readUInt32BE(16), 144); assert.equal(png.readUInt32BE(20), 172);
  assert.equal(wolf.svg.idleImage.attrs.visibility, 'hidden');
  ctx.playCreatureWalk(wolf, { x: 2, y: 1 }, () => {});
  assert.equal(wolf.svg.image.attrs.visibility, 'visible');
  advance(280);
  assert.equal(wolf.svg.idleImage.attrs.visibility, 'visible');
  assert.equal(wolf.svg.idleImage.attrs.href, direction.idleSprite);
  assert.equal(wolf.svg.image.attrs.visibility, 'hidden');
  ctx.playCreatureAttack(wolf, { x: 2, y: 3 }, () => {});
  assert.equal(wolf.svg.idleImage.attrs.visibility, 'hidden');
  assert.equal(wolf.svg.image.attrs.visibility, 'visible');
  advance(400);
  assert.equal(wolf.svg.idleImage.attrs.visibility, 'visible');
  wolf.svg.idleImage.events.error();
  assert.equal(wolf.svg.idleImage.attrs.visibility, 'hidden');
  assert.equal(wolf.svg.image.attrs.visibility, 'visible');
  ctx.playCreatureWalk(wolf, { x: 2, y: 1 }, () => {}); advance(280);
  assert.equal(wolf.svg.idleImage.attrs.visibility, 'hidden');
  assert.equal(wolf.svg.image.attrs.visibility, 'visible');
});

test('four movement directions select matching frames; only left is mirrored', () => {
  const { ctx, create, advance, motions } = setup(), wolf = create();
  for (const [direction, from] of [['up', { x: 2, y: 3 }], ['down', { x: 2, y: 1 }],
    ['right', { x: 1, y: 2 }], ['left', { x: 3, y: 2 }]]) {
    let done = 0;
    assert(ctx.playCreatureWalk(wolf, from, () => done++));
    assert.equal(wolf.svg.dataset.facing, direction);
    assert.equal(wolf.svg.group.attrs.transform.includes('scale(-1 1)'), direction === 'left');
    const first = wolf.svg.dataset.animationFrame;
    advance(70); assert.notEqual(wolf.svg.dataset.animationFrame, first);
    advance(209); assert.equal(done, 0);
    advance(1); assert.equal(done, 1); assert.equal(wolf.svg.dataset.animation, 'idle');
    assert.equal(wolf.mp, 5); assert.deepEqual(wolf.position, { x: 2, y: 2 });
    assert(motions.at(-1).cancelled);
  }
});

test('attack turns toward its target, plays once and calls completion exactly once', () => {
  const { ctx, create, advance } = setup(), wolf = create();
  let hits = 0;
  assert(ctx.playCreatureAttack(wolf, { x: 2, y: 1 }, () => hits++));
  assert.equal(wolf.svg.dataset.facing, 'up');
  assert.equal(wolf.svg.dataset.animation, 'attack');
  advance(200); assert.equal(wolf.svg.dataset.animationFrame, 22); assert.equal(hits, 0);
  advance(200); assert.equal(hits, 1); assert.equal(wolf.svg.dataset.animation, 'idle');
  advance(1000); assert.equal(hits, 1);
});

test('static creatures keep their artwork and return control to the existing code', () => {
  const { ctx, create, timers } = setup();
  for (const type of ['hound', 'lake-spirit', 'nymph', 'wizard']) {
    const unit = create(type), original = unit.svg.innerHTML;
    const unexpected = () => assert.fail('static units must use the existing callback');
    assert.equal(ctx.playCreatureWalk(unit, { x: 1, y: 2 }, unexpected), false);
    assert.equal(ctx.playCreatureAttack(unit, { x: 1, y: 2 }, unexpected), false);
    assert.equal(ctx.playCreatureJump(unit, { x: 1, y: 2 }, unexpected), false);
    assert.equal(unit.svg.innerHTML, original);
  }
  assert.equal(timers.size, 0);
});

test('giant toad plays eight frames in each direction without changing combat state', () => {
  const { ctx, create, advance, motions } = setup(), toad = create('giant-toad');
  const appearance = ctx.CREATURE_TEMPLATES['giant-toad'].appearance, config = appearance.animations;
  assert.equal(appearance.displaySize.width, 90); assert.equal(appearance.displaySize.height, 108);
  const png = fs.readFileSync(path.join(root, config.spriteSheet));
  assert.equal(png.readUInt32BE(16), config.columns * config.frameWidth);
  assert.equal(png.readUInt32BE(20), config.rows * config.frameHeight);
  let releases = 0;
  for (const [direction, from] of [['up', { x: 2, y: 3 }], ['down', { x: 2, y: 1 }],
    ['right', { x: 1, y: 2 }], ['left', { x: 3, y: 2 }]]) {
    const poses = config.directions[direction];
    assert.equal(poses.walk.length, 8);
    assert(ctx.playCreatureWalk(toad, from, () => releases++));
    advance(config.stepDuration);
    assert.equal(toad.svg.dataset.facing, direction);
    for (const action of ['attack', 'tongue', 'jump']) {
      assert.equal(new Set(poses[action]).size, 8);
      const target = { x: 4 - from.x, y: 4 - from.y };
      const before = releases;
      assert(action === 'jump' ? ctx.playCreatureJump(toad, target, () => releases++)
        : ctx.playCreatureAttack(toad, target, () => releases++, action));
      const duration = config[`${action}Duration`];
      assert.equal(toad.svg.dataset.animation, action);
      assert.equal(toad.svg.dataset.animationFrame, poses[action][0]);
      for (const frame of poses[action].slice(1)) {
        advance(duration / 8);
        assert.equal(toad.svg.dataset.animationFrame, frame);
        assert.equal(releases, before);
      }
      advance(duration / 8);
      assert.equal(releases, before + 1);
      assert.equal(toad.svg.dataset.animationFrame, poses.idle);
      advance(1000); assert.equal(releases, before + 1);
      assert(motions.at(-1).cancelled);
    }
    assert.equal(toad.svg.group.attrs.transform, direction === 'left' ? 'translate(144 0) scale(-1 1)' : '');
  }
  assert.equal(toad.hp, 30); assert.equal(toad.mp, 5);
  assert.deepEqual(toad.position, { x: 2, y: 2 });
});

test('toad jump translates during flight, commits once on landing and cancels on reset', () => {
  const { ctx, create, advance, motions } = setup(), toad = create('giant-toad');
  let landings = 0;
  const target = { x: 4, y: 2 };
  assert(ctx.playCreatureJump(toad, target, () => { toad.position = target; landings++; }));
  const motion = motions.at(-1);
  assert.equal(motion.frames[1].offset, .25);
  assert.equal(motion.frames[2].offset, .75);
  assert.equal(motion.frames[2].transform, 'translate(calc(-50% + 96px), 0px)');
  advance(799); assert.deepEqual(toad.position, { x: 2, y: 2 });
  advance(1); assert.equal(toad.position, target); assert.equal(landings, 1);
  assert(ctx.playCreatureJump(toad, { x: 6, y: 2 }, () => landings++));
  advance(400); ctx.resetCreatureAnimations(); advance(1000);
  assert.equal(landings, 1);
  assert.equal(toad.position, target);
  assert.equal(ctx.playCreatureJump(create('wolf'), target, () => landings++), false);
});

test('animated creatures keep the same logical viewport and four directions at either source resolution', () => {
  const { ctx, create, advance } = setup();
  const paths = new Set();
  for (const type of ['dragon-turtle', 'hill-giant']) {
    const config = ctx.CREATURE_TEMPLATES[type].appearance.animations, unit = create(type);
    paths.add(config.spriteSheet);
    const png = fs.readFileSync(path.join(root, config.spriteSheet));
    assert.equal(png.readUInt32BE(16), config.frameWidth * 4); assert.equal(png.readUInt32BE(20), config.frameHeight * 7);
    assert(unit.svg.innerHTML.includes(`width="72" height="86" viewBox="0 0 ${config.frameWidth} ${config.frameHeight}"`));
    assert.equal(unit.svg.dataset.animationFrame, 24);
    for (const [direction, from] of [['up', { x: 2, y: 3 }], ['down', { x: 2, y: 1 }],
      ['right', { x: 1, y: 2 }], ['left', { x: 3, y: 2 }]]) {
      let completed = 0;
      assert(ctx.playCreatureWalk(unit, from, () => completed++));
      assert.equal(unit.svg.dataset.facing, direction);
      advance(config.stepDuration);
      assert.equal(completed, 1);
      assert.equal(unit.svg.dataset.animationFrame, config.directions[direction].idle);
      if (direction === 'left') assert.equal(unit.svg.group.attrs.transform, 'translate(72 0) scale(-1 1)');
      const target = { x: 4 - from.x, y: 4 - from.y };
      assert(ctx.playCreatureAttack(unit, target, () => completed++));
      advance(config.attackDuration);
      assert.equal(completed, 2);
      assert.equal(unit.svg.dataset.animation, 'idle');
      assert.equal(unit.hp, 30); assert.equal(unit.mp, 5);
    }
  }
  assert.equal(paths.size, 2);
});

test('Black Wolf plays seven running phases and eight biting phases without palette filters or a second lunge', () => {
  const { ctx, create, advance, motions } = setup(), black = create('black-wolf');
  const appearance = ctx.CREATURE_TEMPLATES['black-wolf'].appearance;
  const config = appearance.animations;
  const png = fs.readFileSync(path.join(root, config.spriteSheet));
  assert.equal(png.readUInt32BE(16), 8 * 288);
  assert.equal(png.readUInt32BE(20), 7 * 224);
  assert.equal(appearance.sourceSize.width, 144);
  assert.equal(appearance.sourceSize.height, 172);
  assert.equal(appearance.displaySize.width, 90);
  assert.equal(appearance.displaySize.height, 108);
  assert.equal(config.imageFilter, undefined);
  assert.equal(config.attackLunge, false);
  assert.equal(black.svg.dataset.animationOverflow, 'true');
  for (const [direction, from] of [['up', { x: 2, y: 3 }], ['down', { x: 2, y: 1 }],
    ['right', { x: 1, y: 2 }], ['left', { x: 3, y: 2 }]]) {
    const pose = config.directions[direction];
    assert.equal(pose.walk.length, 7);
    assert.equal(pose.attack.length, 8);
    assert.equal(pose.idleSprite, undefined);
    let completed = 0;
    assert(ctx.playCreatureWalk(black, from, () => completed++));
    for (const frame of pose.walk) {
      assert.equal(black.svg.dataset.animationFrame, frame);
      assert.equal(black.svg.image.attrs.filter, 'none');
      advance(config.stepDuration / pose.walk.length);
    }
    assert.equal(completed, 1);
    assert.equal(black.svg.dataset.animationFrame, pose.idle);
    if (direction === 'left') assert.equal(black.svg.group.attrs.transform, 'translate(144 0) scale(-1 1)');
    const before = motions.length;
    assert(ctx.playCreatureAttack(black, { x: 4 - from.x, y: 4 - from.y }, () => completed++));
    for (const frame of pose.attack) {
      assert.equal(black.svg.dataset.animationFrame, frame);
      advance(config.attackDuration / pose.attack.length);
    }
    assert.equal(completed, 2);
    assert.equal(motions.length, before, 'the authored leap must not get a second renderer lunge');
    assert.equal(black.svg.dataset.animationFrame, pose.idle);
    assert.equal(black.hp, 30); assert.equal(black.mp, 5);
  }
  assert.equal(ctx.CREATURE_TEMPLATES.wolf.appearance.animations.directions.right.walk.length, 4);
  assert.equal(create('wolf').svg.image.attrs.filter, 'none');
});

test('giant throwing winds up in the target direction and releases only once', () => {
  const { ctx, create, advance } = setup(), giant = create('hill-giant');
  let throws = 0;
  assert(ctx.playCreatureAttack(giant, { x: 2, y: 6 }, () => throws++, 'throw'));
  assert.equal(giant.svg.dataset.animation, 'throw');
  assert.equal(giant.svg.dataset.facing, 'down');
  advance(260); assert.equal(giant.svg.dataset.animationFrame, 13); assert.equal(throws, 0);
  advance(260); assert.equal(throws, 1);
  advance(1000); assert.equal(throws, 1);
  assert.equal(ctx.playCreatureAttack(create('hound'), { x: 2, y: 6 }, () => throws++, 'throw'), false);
});

test('lake spirit retains its original static sprite and no casting wind-up', () => {
  const { ctx, create, timers } = setup(), spirit = create('lake-spirit');
  const appearance = ctx.CREATURE_TEMPLATES['lake-spirit'].appearance;
  assert.equal(appearance.animations, undefined);
  assert.equal(appearance.sprite, 'assets/map-editor/mobs/lake-spirit.png');
  assert.equal(appearance.displaySize.width, 60); assert.equal(appearance.displaySize.height, 72);
  const unexpected = () => assert.fail('lake spirit should use the existing static path');
  assert.equal(ctx.playCreatureWalk(spirit, { x: 1, y: 2 }, unexpected), false);
  assert.equal(ctx.playCreatureAttack(spirit, { x: 2, y: 6 }, unexpected, 'shot'), false);
  assert.equal(timers.size, 0);
});

test('waist-deep Shadow uses its selected silhouette, four gliding directions and stationary casting', () => {
  const { ctx, create, advance, motions } = setup(), shadow = create('shadow');
  const appearance = ctx.CREATURE_TEMPLATES.shadow.appearance, config = appearance.animations;
  assert.equal(appearance.sourceSize.width, 200); assert.equal(appearance.sourceSize.height, 172);
  assert.equal(appearance.displaySize.width, 100); assert.equal(appearance.displaySize.height, 86);
  assert.equal(appearance.sprite, 'assets/map-editor/mobs/shadow-waist-070.png');
  assert.equal(config.spriteSheet, 'assets/homm2/animations/shadow-waist-red-070-8.png');
  assert.equal(config.imageFilter, undefined, 'the approved opacity is baked into PNG alpha');
  assert.equal(appearance.portrait, 'assets/homm2/portraits/portrait-shadow-waist.png');
  assert(fs.existsSync(path.join(root, appearance.sprite)));
  const png = fs.readFileSync(path.join(root, config.spriteSheet));
  assert.equal(png.readUInt32BE(16), 1280); assert.equal(png.readUInt32BE(20), 2560);
  assert.equal(config.attackDuration, 700);
  for (const poses of Object.values(config.directions)) {
    assert.equal(poses.attack.length, 8);
    assert.equal(new Set(poses.attack).size, 8, 'in-betweens use distinct frames');
    assert.deepEqual(poses.cast, poses.attack);
  }
  assert.match(shadow.svg.innerHTML, /x="-60" y="-42" width="320" height="256" viewBox="0 0 320 256" overflow="hidden"/);
  assert.equal(shadow.svg.dataset.animationOverflow, 'true');
  for (const [direction, from] of [['up', { x: 2, y: 3 }], ['down', { x: 2, y: 1 }],
    ['right', { x: 1, y: 2 }], ['left', { x: 3, y: 2 }]]) {
    ctx.playCreatureWalk(shadow, from, () => {}); advance(320);
    assert.equal(shadow.svg.dataset.facing, direction);
    assert.equal(shadow.svg.dataset.animationFrame, config.directions[direction].idle);
    if (direction === 'left') assert.equal(shadow.svg.group.attrs.transform, 'translate(200 0) scale(-1 1)');
  }
  let releases = 0;
  assert(ctx.playCreatureAttack(shadow, { x: 2, y: 4 }, () => releases++, 'cast'));
  assert.equal(shadow.svg.dataset.animation, 'cast');
  assert(motions.at(-1).frames.every(frame => !frame.transform.includes('9px') && !frame.transform.includes('7px')));
  const castFrames = config.directions.down.cast;
  const phaseDuration = config.attackDuration / castFrames.length;
  assert.equal(shadow.svg.dataset.animationFrame, castFrames[0]);
  for (const frame of castFrames.slice(1)) {
    advance(phaseDuration);
    assert.equal(shadow.svg.dataset.animationFrame, frame);
    assert.equal(releases, 0, 'damage must wait for the full eight-frame gesture');
  }
  advance(phaseDuration - 1); assert.equal(releases, 0);
  advance(1); assert.equal(releases, 1);
  assert.equal(shadow.svg.dataset.animation, 'idle');
});

test('Shadow disappears in pixel blocks and releases invisibility only after the empty mask', () => {
  const { ctx, create, advance } = setup(), shadow = create('shadow');
  vm.runInContext('Math.random = () => { throw new Error("visual effect must not consume combat rolls"); }', ctx);
  let releases = 0;
  const config = ctx.CREATURE_TEMPLATES.shadow.appearance.animations;
  assert(ctx.playCreatureDisappear(shadow, () => releases++));
  assert.equal(shadow.svg.dataset.animation, 'disappear');
  assert.equal(shadow.svg.dataset.animationFrame, config.directions.right.idle);
  const mask = shadow.svg.children[0].children[0], count = mask.children.length;
  assert.equal(count, 12, 'fine pixels use only one path per existing animation step');
  assert(mask.children.every(path => path.attrs.d.includes('h2v2h-2z')),
    'two source pixels equal one displayed pixel at the Shadow sprite scale');
  assert.match(shadow.svg.group.attrs.mask, /^url\(#creature-pixel-dissolve-/);
  assert.equal(mask.attrs.x, '-60'); assert.equal(mask.attrs.y, '-42');
  let elapsed = 0;
  for (let step = 1; step <= 12; step++) {
    const at = Math.ceil(config.disappearDuration * step / 13);
    advance(at - elapsed); elapsed = at;
    assert.equal(shadow.svg.dataset.dissolveStep, String(step));
    assert.equal(mask.children.length, count - Math.floor(count * step / 12));
    assert.equal(releases, 0);
    assert.equal(shadow.svg.attrs.opacity, undefined, 'blocks disappear without fading the whole sprite');
  }
  assert.equal(mask.children.length, 0);
  advance(config.disappearDuration - elapsed - 1); assert.equal(releases, 0);
  advance(1); assert.equal(releases, 1);
  assert.equal(shadow.svg.children.length, 0);
  assert.equal(shadow.svg.group.attrs.mask, undefined);
  assert.equal(shadow.svg.dataset.dissolveStep, undefined);
  assert.equal(shadow.svg.dataset.animation, 'idle');
  advance(1000); assert.equal(releases, 1);
  for (const kind of ['wolf', 'giant-toad']) {
    assert.equal(ctx.playCreatureDisappear(create(kind), () => releases++), false);
  }
});

test('pixel disappearance cleans up on cancellation, stale turns and missing artwork', () => {
  for (const reason of ['reset', 'turn', 'atlas']) {
    const { ctx, create, advance } = setup(), shadow = create('shadow');
    let releases = 0;
    assert(ctx.playCreatureDisappear(shadow, () => releases++));
    advance(400);
    if (reason === 'reset') ctx.resetCreatureAnimations();
    else if (reason === 'turn') ctx.gameState.turnVersion++;
    else shadow.svg.image.events.error();
    advance(1500);
    assert.equal(releases, reason === 'atlas' ? 1 : 0);
    assert.equal(shadow.svg.children.length, 0);
    assert.equal(shadow.svg.group.attrs.mask, undefined);
    assert.equal(shadow.svg.dataset.dissolveStep, undefined);
  }
});

test('Shadow death dissolves in 450 ms after removal and survives a turn change', () => {
  const { ctx, create, advance } = setup(), shadow = create('shadow');
  shadow.hp = 0;
  let finished = 0;
  assert(ctx.playCreatureDisappear(shadow, () => finished++, { afterDeath: true, duration: 450 }));
  ctx.gameState.entities = [];
  ctx.gameState.turnVersion++;
  advance(449); assert.equal(finished, 0);
  advance(1); assert.equal(finished, 1);
  assert.equal(shadow.svg.children.length, 0);
  assert.equal(ctx.CREATURE_TEMPLATES.shadow.appearance.animations.disappearDuration, 900);
});

test('map resets and turn changes cannot deliver delayed attacks into another battle or turn', () => {
  for (const cancel of ['reset', 'battleVersion', 'turnVersion', 'death']) {
    const { ctx, create, advance, timers, motions } = setup(), wolf = create();
    let hits = 0;
    ctx.playCreatureAttack(wolf, { x: 2, y: 3 }, () => hits++);
    if (cancel === 'reset') ctx.resetCreatureAnimations();
    else if (cancel === 'death') { wolf.hp = 0; ctx.stopCreatureAnimation(wolf); }
    else ctx.gameState[cancel]++;
    advance(1000);
    assert.equal(hits, 0); assert.equal(timers.size, 0); assert(motions.at(-1).cancelled);
  }
});

test('an atlas load error falls back to the static sprite and releases the pending movement', () => {
  const { ctx, create, advance } = setup(), wolf = create();
  let done = 0;
  ctx.playCreatureWalk(wolf, { x: 2, y: 1 }, () => done++);
  wolf.svg.image.events.error();
  assert.equal(wolf.svg.innerHTML, '<image href="static.png"/>'); assert.equal(done, 1);
  advance(1000); assert.equal(done, 1);
  assert.equal(ctx.playCreatureWalk(wolf, { x: 2, y: 1 }, () => done++), false);
});

test('a player-controlled wolf stays movement-locked until the final frame and pays MP once per cell', () => {
  const { ctx, create, advance } = setup(), wolf = create(), state = ctx.gameState;
  Object.assign(state, { isAlly: () => true, activeEntityId: wolf.id, isMoving: true,
    entryCost: () => 1, isFree: () => true, stepQueue: [{ x: 2, y: 3 }, { x: 3, y: 3 }] });
  ctx.isFrozen = () => false; ctx.updatePanel = () => {}; ctx.renderPosition = () => {};
  vm.runInContext(fs.readFileSync(path.join(root, 'movement.js'), 'utf8'), ctx);
  ctx.takeStep(); assert.equal(wolf.mp, 4); assert.equal(state.isMoving, true);
  assert.equal(wolf.svg.dataset.facing, 'down');
  advance(280); assert.equal(wolf.mp, 3); assert.equal(state.isMoving, true);
  assert.equal(wolf.svg.dataset.facing, 'right');
  advance(280); assert.equal(state.isMoving, false); assert.equal(wolf.mp, 3);
});

test('Rogue walks and plays eight-frame attacks in every direction', () => {
  const { ctx, create, advance } = setup(), unit = create('rogue');
  const c = ctx.CREATURE_TEMPLATES.rogue.appearance.animations;
  const png = fs.readFileSync(path.join(root,c.spriteSheet));
  assert.equal(png.readUInt32BE(16),c.frameWidth*c.columns);
  assert.equal(png.readUInt32BE(20),c.frameHeight*c.rows);
  for (const [direction, from] of [['up',{x:2,y:3}],['down',{x:2,y:1}],['right',{x:1,y:2}],['left',{x:3,y:2}]]) {
    assert(ctx.playCreatureWalk(unit,from,()=>{})); advance(c.stepDuration);
    assert.equal(unit.svg.dataset.facing,direction);
    let completed=0;
    assert(ctx.playCreatureAttack(unit,{x:4-from.x,y:4-from.y},()=>completed++));
    advance(c.attackDuration/2);
    assert.equal(unit.svg.dataset.animationFrame,c.directions[direction].attack[4]);
    advance(c.attackDuration/2);
    assert.equal(completed,1); assert.equal(unit.svg.dataset.animation,'idle');
    assert.equal(unit.svg.dataset.animationFrame,c.directions[direction].idle);
  }
});

test('Skeleton walks, swings through eight frames and restores its directional idle', () => {
  const { ctx, create, advance, motions } = setup(), unit = create('skeleton');
  const c = ctx.CREATURE_TEMPLATES.skeleton.appearance.animations;
  const png = fs.readFileSync(path.join(root, c.spriteSheet));
  assert.equal(png.readUInt32BE(16), c.frameWidth * c.columns);
  assert.equal(png.readUInt32BE(20), c.frameHeight * c.rows);
  for (const [direction, from] of [['up',{x:2,y:3}],['down',{x:2,y:1}],['right',{x:1,y:2}],['left',{x:3,y:2}]]) {
    let walked = 0;
    assert(ctx.playCreatureWalk(unit, from, () => walked++));
    assert.equal(c.directions[direction].walk.length, 8);
    for (let frame = 0; frame < 8; frame++) {
      assert.equal(unit.svg.dataset.animation, 'walk');
      assert.equal(unit.svg.dataset.animationFrame, c.directions[direction].walk[frame]);
      advance(c.stepDuration / 8);
    }
    assert.equal(walked, 1); assert.equal(unit.svg.dataset.animation, 'idle');
    assert.equal(unit.svg.dataset.facing, direction);
    let completed = 0;
    const motionCount = motions.length;
    assert(ctx.playCreatureAttack(unit, {x:4-from.x,y:4-from.y}, () => completed++));
    for (let frame = 0; frame < 8; frame++) {
      assert.equal(unit.svg.dataset.animationFrame, c.directions[direction].attack[frame]);
      advance(c.attackDuration / 8);
    }
    assert.equal(completed, 1); assert.equal(motions.length, motionCount);
    assert.equal(unit.svg.dataset.animation, 'idle');
    assert.equal(unit.svg.dataset.animationFrame, c.directions[direction].idle);
  }
});

test('Skeleton sword strike waits for its swing and retains the static fallback', () => {
  const { ctx, create, advance } = setup();
  vm.runInContext(fs.readFileSync(path.join(root, 'spellLogic.js'), 'utf8'), ctx);
  const handler = vm.runInContext("spellAnimationHandlers['skeleton-sword-strike']", ctx);
  let hits = 0, staticEffects = 0;
  ctx.playSwordStrikeAnimation = () => staticEffects++;
  const context = { caster: create('skeleton'), target: { x: 3, y: 2 }, targetCell: {},
    finishCast: () => hits++, setTimeout: ctx.setTimeout };
  handler(context); advance(719); assert.equal(hits, 0);
  advance(1); assert.equal(hits, 1); assert.equal(staticEffects, 0);
  handler({...context, caster: create('hound')});
  assert.equal(staticEffects, 1); advance(400); assert.equal(hits, 2);
});

test('dagger strike handler plays the Rogue atlas before applying damage and falls back without an atlas', () => {
  const { ctx, create, advance } = setup(), rogue = create('rogue');
  vm.runInContext(fs.readFileSync(path.join(root, 'spellLogic.js'), 'utf8'), ctx);
  const handler = vm.runInContext("spellAnimationHandlers['daggers-strike']", ctx);
  let hits = 0, impacts = 0;
  handler({ caster: rogue, target: { x: 3, y: 2 }, targetCell: {},
    deps: { playBiteAnimation: () => impacts++ }, finishCast: () => hits++,
    setTimeout: ctx.setTimeout });
  assert.equal(rogue.svg.dataset.animation, 'attack');
  advance(919); assert.equal(hits, 0); assert.equal(impacts, 0);
  advance(1); assert.equal(hits, 1); assert.equal(impacts, 1);
  assert.equal(rogue.svg.dataset.animation, 'idle');
  handler({ caster: create('hound'), target: { x: 3, y: 2 }, targetCell: {},
    deps: { playBiteAnimation: () => impacts++ }, finishCast: () => hits++,
    setTimeout: ctx.setTimeout });
  advance(500); assert.equal(hits, 2); assert.equal(impacts, 2);
});

test('planted Rogue attacks keep their SVG position while other creatures retain their lunge', () => {
  const { ctx, create, advance, motions } = setup(), rogue = create('rogue');
  for (const target of [{ x: 3, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 3 }, { x: 2, y: 1 }]) {
    const count = motions.length;
    assert(ctx.playCreatureAttack(rogue, target, () => {}));
    assert.equal(motions.length, count, 'no translation of the entire Rogue');
    advance(920);
  }
  const wolf = create('wolf');
  assert(ctx.playCreatureAttack(wolf, { x: 3, y: 2 }, () => {}));
  assert.equal(motions.at(-1).frames[1].transform, 'translate(calc(-50% + 9px), 0px)');
});

test('Rogue walks multiple cells without displaying guard frames and idles only on stopping', () => {
  const { ctx, create, advance, motions } = setup(), rogue = create('rogue'), state = ctx.gameState;
  Object.assign(state, { isAlly: () => true, activeEntityId: rogue.id, isMoving: true,
    entryCost: () => 1, isFree: () => true,
    stepQueue: [{ x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 }] });
  ctx.isFrozen = () => false; ctx.updatePanel = () => {}; ctx.renderPosition = () => {};
  vm.runInContext(fs.readFileSync(path.join(root, 'movement.js'), 'utf8'), ctx);
  ctx.takeStep();
  const guard = new Set([0,7,8,15,16,23,48,49,50]);
  for (let elapsed = 0; elapsed < 1080; elapsed += 15) {
    assert.equal(state.isMoving, true);
    assert.equal(rogue.svg.dataset.animation, 'walk');
    assert(!guard.has(Number(rogue.svg.dataset.animationFrame)), `guard frame at ${elapsed}ms`);
    assert.equal(rogue.mp, 4-Math.floor(elapsed/360), 'one MP payment per cell');
    advance(15);
  }
  assert.equal(rogue.position.x, 5); assert.equal(rogue.mp, 2);
  assert.equal(state.isMoving, false);
  assert.equal(rogue.svg.dataset.animation, 'idle');
  assert.equal(rogue.svg.dataset.animationFrame, 48);
  assert.equal(motions.length, 3);
  for (const motion of motions) assert.equal(motion.options.duration, 360);
  for (const direction of Object.values(ctx.CREATURE_TEMPLATES.rogue.appearance.animations.directions)) {
    assert(direction.walk.every(frame => !guard.has(frame)));
  }
});

test('saved facing selects its idle before any movement and keeps subsequent action directions current', () => {
  const { ctx, create, advance }=setup(),rogue=create('rogue');
  for(const direction of ['up','down','left','right']){
    assert(ctx.setCreatureFacing(rogue,direction));
    assert.equal(rogue.facing,direction);assert.equal(rogue.svg.dataset.facing,direction);
    assert.equal(rogue.svg.dataset.animation,'idle');
    assert.equal(rogue.svg.dataset.animationFrame,ctx.CREATURE_TEMPLATES.rogue.appearance.animations.directions[direction].idle);
  }
  assert.equal(ctx.setCreatureFacing(rogue,'north'),false);assert.equal(rogue.facing,'right');
  ctx.playCreatureAttack(rogue,{x:2,y:1},()=>{});advance(920);
  assert.equal(rogue.facing,'up');assert.equal(rogue.svg.dataset.facing,'up');
});

test('Bat alone animates its idle with the flying frames, pauses it for attacks and cancels it on death/reset',()=>{
  const {ctx,create,advance}=setup(),bat=create('bat'),wolf=create('wolf');
  const c=ctx.CREATURE_TEMPLATES.bat.appearance.animations;
  assert.equal(wolf.svg.image.children.length,0);
  for(const direction of ['right','left','down','up']){
    ctx.setCreatureFacing(bat,direction);
    assert.equal(bat.svg.image.children.length,2);
    assert.equal(bat.svg.image.children[0].attrs.repeatCount,'indefinite');
    assert.equal(bat.svg.image.children[0].attrs.calcMode,'discrete');
    assert.equal(bat.svg.image.children[0].attrs.dur,'360ms');
    assert.deepEqual(c.directions[direction].idleFrames,c.directions[direction].walk);
    let hits=0;assert(ctx.playCreatureAttack(bat,{x:4,y:2},()=>hits++));assert.equal(bat.svg.image.children.length,0);
    advance(420);assert.equal(hits,1);assert.equal(bat.svg.image.children.length,2);
  }
  ctx.stopCreatureAnimation(bat);assert.equal(bat.svg.image.children.length,0);
  ctx.setCreatureFacing(bat,'down');assert.equal(bat.svg.image.children.length,2);
  ctx.resetCreatureAnimations();assert.equal(bat.svg.image.children.length,0);
  const image=fs.readFileSync(path.join(root,c.spriteSheet));assert.equal(image.readUInt32BE(16),c.frameWidth*c.columns);assert.equal(image.readUInt32BE(20),c.frameHeight*c.rows);
});

test('Vampire transforms once per route, flies two cells and returns before unlocking controls', () => {
  const {ctx,create,advance}=setup(),unit=create('vampire');
  vm.runInContext(fs.readFileSync(path.join(root,'movement.js'),'utf8'),ctx);
  ctx.activeMover=()=>unit;ctx.updatePanel=()=>{};ctx.renderPosition=()=>{};
  Object.assign(ctx.gameState,{isMoving:true,stepQueue:[{x:3,y:2},{x:4,y:2}],canTraverse:()=>true,entryCost:()=>1});
  ctx.takeStep();assert.equal(unit.svg.dataset.animation,'travelStart');assert.equal(unit.mp,5);assert.equal(unit.position.x,2);
  advance(720);assert.equal(unit.svg.dataset.animation,'walk');assert.equal(unit.position.x,3);assert.equal(unit.mp,4);
  advance(360);assert.equal(unit.svg.dataset.animation,'walk');assert.equal(unit.position.x,4);assert.equal(unit.mp,3);
  advance(360);assert.equal(unit.svg.dataset.animation,'travelEnd');assert(ctx.gameState.isMoving);
  advance(720);assert.equal(unit.svg.dataset.animation,'idle');assert(!ctx.gameState.isMoving);
  assert.equal(unit.mp,3);assert.equal(unit.position.x,4);
});

test('Vampire returns to human form on a blocked route without paying for blocked cells',()=>{
  const {ctx,create,advance}=setup(),unit=create('vampire');
  vm.runInContext(fs.readFileSync(path.join(root,'movement.js'),'utf8'),ctx);
  ctx.activeMover=()=>unit;ctx.updatePanel=()=>{};ctx.renderPosition=()=>{};ctx.clearHighlight=()=>{};
  ctx.gameState.keyOf=p=>`${p.x},${p.y}`;
  Object.assign(ctx.gameState,{isMoving:true,stepQueue:[{x:3,y:2},{x:4,y:2}],canTraverse:()=>true,entryCost:()=>1});
  ctx.takeStep();advance(720);ctx.gameState.canTraverse=()=>false;advance(360);
  assert.equal(unit.svg.dataset.animation,'travelEnd');assert.equal(unit.position.x,3);assert.equal(unit.mp,4);
  advance(720);assert(!ctx.gameState.isMoving);assert.equal(unit.svg.dataset.animation,'idle');
});

test('Vampire transformation callbacks cannot survive death, reset or a changed turn',()=>{
  for(const reason of ['death','reset','turn']){
    const {ctx,create,advance}=setup(),unit=create('vampire');let called=0;
    assert(ctx.playCreatureTravelStart(unit,{x:3,y:2},()=>called++));
    if(reason==='death'){unit.hp=0;ctx.stopCreatureAnimation(unit);}
    if(reason==='reset')ctx.resetCreatureAnimations();
    if(reason==='turn')ctx.gameState.turnVersion++;
    advance(1000);assert.equal(called,0,reason);assert.equal(unit.svg.dataset.animation,'idle');
    unit.hp=30;assert(ctx.playCreatureTravelStart(unit,{x:3,y:2},()=>called++),reason);advance(720);assert.equal(called,1);
    // Even a completed transform waiting between steps is cleared by reset.
    ctx.resetCreatureAnimations();assert(ctx.playCreatureTravelStart(unit,{x:3,y:2},()=>{}));
  }
});

test('Heavy suppresses flight rules without disabling Vampire bat transformation or its visual flight',()=>{
 const {ctx,create,advance}=setup(),unit=create('vampire');unit.states[0].suppressed=true;
 let done=0;assert(ctx.playCreatureTravelStart(unit,{x:3,y:2},()=>done++));advance(720);assert.equal(done,1);
 unit.position={x:3,y:2};assert(ctx.playCreatureWalk(unit,{x:2,y:2},()=>done++));
 assert.equal(unit.svg.dataset.animation,'walk');assert.equal(unit.svg.dataset.animationFrame,0);advance(360);assert.equal(done,2);
 assert(ctx.playCreatureTravelEnd(unit,()=>done++));advance(720);assert.equal(done,3);assert.equal(unit.svg.dataset.animation,'idle');
});
