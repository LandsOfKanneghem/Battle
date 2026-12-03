const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function setup(ambient = 100) {
  const canvas = () => {
    const ctx = { filter: 'none', draws: [], clears: [],
      drawImage(...args) { this.draws.push({ args, filter: this.filter }); },
      clearRect(...args) { this.clears.push(args); }, fillRect() {} };
    return { width: 0, height: 0, ctx, setAttribute() {}, getContext: () => ctx,
      cloneNode() { const clone = canvas(); clone.width = this.width; clone.height = this.height; return clone; } };
  };
  const context = { document: { createElement: canvas },
    Image: class { set src(value) { queueMicrotask(() => this.onload()); } } };
  context.window = context; vm.createContext(context);
  for (const file of ['lighting.js', 'terrain-renderer.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  }
  const tiles = Array.from({ length: 12 }, () => Array(12).fill('grass'));
  const lighting = context.BattleLighting.read(); lighting.ambient = ambient;
  const field = await context.createBattleTerrain(tiles, 'surface', null, lighting);
  const reset = () => { field.ctx.draws.length = 0; field.ctx.clears.length = 0; };
  return { context, tiles, lighting, field, reset };
}

test('walking through unchanged light performs no terrain repaint', async () => {
  const { lighting, field, reset } = await setup();
  assert.equal(field.ctx.draws.length, 144, 'initial full field');
  assert(field.ctx.draws.every(call => call.filter === 'none'), 'no expensive identity brightness filter');
  reset();
  for (let step = 0; step < 6; step++) field.repaintLighting({ ...lighting, torchCells: new Set() });
  assert.equal(field.ctx.draws.length, 0);
  assert.equal(field.ctx.clears.length, 0, 'unchanged terrain remains visible');
});

test('moving and extinguishing torch light redraw only the changed cells', async () => {
  const { lighting, field, reset } = await setup(60);
  reset(); lighting.torchCells = new Set(['1,1', '2,1']); field.repaintLighting(lighting);
  assert.equal(field.ctx.draws.length, 2);
  assert(field.ctx.draws.every(call => call.filter === 'none'));
  reset(); lighting.torchCells = new Set(['2,1', '3,1']); field.repaintLighting(lighting);
  assert.equal(field.ctx.draws.length, 2, 'old edge darkens, new edge lights up');
  assert.deepEqual(field.ctx.draws.map(call => [call.args[1], call.args[2], call.filter]),
    [[48, 48, 'brightness(0.6)'], [144, 48, 'none']]);
  assert(field.ctx.clears.every(args => args[2] === 48 && args[3] === 48));
  reset(); lighting.torchCells.clear(); field.repaintLighting(lighting);
  assert.equal(field.ctx.draws.length, 2);
  assert(field.ctx.draws.every(call => call.filter === 'brightness(0.6)'));
  reset(); field.repaintLighting(lighting); assert.equal(field.ctx.draws.length, 0);
});

test('in-place cell brightness changes and new maps invalidate the right lighting pixels', async () => {
  const { context, tiles, lighting, field, reset } = await setup(60);
  reset(); lighting.cells[4][5] = 120; field.repaintLighting(lighting);
  assert.equal(field.ctx.draws.length, 1);
  assert.equal(field.ctx.draws[0].filter, 'brightness(1.2)');
  reset(); field.repaintLighting({ ...lighting, cells: Array.from({ length: 12 }, () => Array(12).fill(null)) });
  assert.equal(field.ctx.draws.length, 1);
  assert.equal(field.ctx.draws[0].filter, 'brightness(0.6)');
  const nextMap = await context.createBattleTerrain(tiles, 'surface', null, lighting);
  assert.equal(nextMap.ctx.draws.length, 144, 'new terrain has its own paint cache');
});
