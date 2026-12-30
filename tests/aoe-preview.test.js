const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ctx = {}; ctx.window = ctx;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../spellTargeting.js'), 'utf8'), ctx);
const edges = area => (ctx.getSpellAreaPaths(area).outline.match(/M/g) ?? []).length;
test('area contours omit internal edges and deduplicate cells', () => {
  const square = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3) }));
  assert.equal(edges(square), 12);
  assert.equal(edges([...square, ...square]), 12);
  assert.equal(edges([{ x: 0, y: 0 }]), 4);
  assert.equal(edges([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }]), 8);
});
test('disconnected areas and holes retain all outer boundaries', () => {
  assert.equal(edges([{ x: 0, y: 0 }, { x: 2, y: 0 }]), 8);
  const ring = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3) })).filter(p => p.x !== 1 || p.y !== 1);
  assert.equal(edges(ring), 16);
  assert.equal(edges([]), 0);
});

test('area preview checks every visible affected unit, excluding the ring center', () => {
  const ui = { document: { createElement: () => ({}) }, altHeld: true };
  ui.window = ui;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../spellTargeting.js'), 'utf8'), ui);
  const spell = { abilityType: 'spell', target: 'ally', isRing: true };
  const entities = Array.from({length: 6}, (_, x) => ({position: {x,y:0}, hp:1, ally:x===0}));
  const borders = [], badges = [];
  ui.gameState = {
    entities, SIZE:6, HEIGHT:1, activeEntity:()=>entities[0], keyOf:p=>p.x,
    isHiddenFromPlayer:e=>e===entities[4], isHiddenFrom:()=>false, isAlly:e=>e.ally,
    cells:entities.map((_,x)=>({classList:{add:name=>{if(name==='spell-invalid') borders.push(x);}},
      appendChild:b=>badges.push([x,b.textContent])})),
    effectBadges:[], highlightedCells:[], rangeHighlightedCells:[]
  };
  Object.assign(ui, {clearHighlight(){}, getPreparedSpell:()=>spell, inSpellReach:()=>true,
    canTarget:()=>true, affectedCells:()=>[0,1,3,4].map(x=>entities[x].position),
    drawSpellAreaOverlay(){}, layoutDetailedPreviews(){}});
  ui.highlightSpellRange(entities[2].position);
  assert.deepEqual(borders,[1,3]);
  assert.deepEqual(badges,[[1,'Требуемая цель: союзник'],[3,'Требуемая цель: союзник']]);
});
