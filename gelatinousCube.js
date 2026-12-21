// A bound cube keeps a queue slot, but no longer occupies a cell as a combatant.
window.GelatinousCube = (() => {
  const state = window.gameState;
  const bound = new Map();
  const cell = p => state.cells[p.y * state.SIZE + p.x];
  const duration = cube => Math.min(Math.ceil(cube.hp / 20), cube.summonDuration ?? Infinity);
  const holds = unit => [...bound.values()].some(cube => cube.engulfed === unit);

  function engulf(cube, target) {
    const index = state.entities.indexOf(cube);
    if (index < 0 || !target || target.hp <= 0 || state.isAlly(cube) === state.isAlly(target)
        || window.isRooted(cube)) return;
    cube.engulfed = target;
    cube.engulfTurns = duration(cube);
    cube.position = { ...target.position };
    state.entities.splice(index, 1);
    bound.set(cube.id, cube);
    window.Webs.sync(target);
    cube.svg.classList.remove('entity-hover', 'spell-target');
    Object.assign(cube.svg.style, { pointerEvents: 'none', zIndex: '5', opacity: '.72' });
    cell(target.position).append(cube.svg);
    const slot = document.createElement('div');
    slot.className = cube.isSummon ? 'turn-slot summon' : 'turn-slot';
    slot.setAttribute('aria-label', cube.name);
    slot.innerHTML = window.CREATURE_TEMPLATES[cube.type].spells[0].svg;
    const badge = document.createElement('span');
    badge.className = 'summon-badge';
    badge.textContent = cube.engulfTurns;
    slot.append(badge);
    state.turnSlots.set(cube.id, slot);
    for (const key of ['selectedEntityId', 'hoveredEntityId', 'fieldHoveredEntityId', 'queueHoveredEntityId']) {
      if (state[key] === cube.id) state[key] = null;
    }
    queueMicrotask(() => {
      if (bound.has(cube.id) && state.activeEntityId === cube.id) window.endTurn();
    });
  }

  function release(cube) {
    if (!bound.delete(cube.id)) return;
    window.Webs.sync(cube.engulfed);
    state.turnSlots.get(cube.id)?.remove();
    state.turnSlots.delete(cube.id);
    window.turnQueue.remove(cube.id);
    cube.hp = 0;
    window.battleLog?.removed(cube);
    window.removeCasterEffects(cube.id);
    melt(cube, window.Fog?.hidden(cube));
  }

  function skip(cube) {
    cube.engulfTurns--;
    const slot = state.turnSlots.get(cube.id);
    if (cube.engulfTurns > 0) slot.querySelector('.summon-badge').textContent = cube.engulfTurns;
    slot.classList.add('active');
  }

  function finishSkip(cube) {
    state.turnSlots.get(cube.id)?.classList.remove('active');
    if (cube.engulfTurns <= 0) release(cube);
  }

  function tickSummons(ownerId) {
    for (const cube of bound.values()) {
      if (cube.ownerId === ownerId && --cube.summonDuration <= 0) release(cube);
    }
  }

  function removeLinked(unit) {
    for (const cube of bound.values()) {
      if (cube.engulfed === unit || cube.ownerId === unit.id) release(cube);
    }
  }

  function reset() {
    for (const cube of bound.values()) cube.svg.remove();
    bound.clear();
  }

  // Roll around the leading bottom edge. A pair of perpendicular faces
  // exchanges places on a north/south step.
  function roll(cube, from, to, done) {
    const origin = cell(from), dest = cell(to);
    const dx = dest.offsetLeft - origin.offsetLeft, dy = dest.offsetTop - origin.offsetTop;
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;bottom:0;left:50%;width:48px;height:48px;pointer-events:none;z-index:6;transform-style:preserve-3d';
    const face = document.createElement('div');
    face.style.cssText = 'position:absolute;inset:0;background:center/contain no-repeat url(assets/map-editor/mobs/gelatinous-cube.png);image-rendering:pixelated;backface-visibility:hidden';
    face.style.transform = 'translateZ(24px)';
    box.append(face);
    const sign = Math.sign(dy || dx);
    if (dy) {
      const side = face.cloneNode();
      side.style.transform = 'rotateX(' + sign * 90 + 'deg) translateZ(24px)';
      box.append(side);
    }
    origin.append(box);
    cube.svg.style.visibility = 'hidden';
    const frames = Array.from({length: 11}, (_, i) => {
      const t = i / 10, angle = t * Math.PI / 2;
      const travel = (1 - Math.cos(angle) + Math.sin(angle)) / 2;
      const rise = 24 * (Math.cos(angle) + Math.sin(angle) - 1);
      const rotation = dy ? 'rotateX(' + (-sign * 90 * t) + 'deg)' : 'rotateZ(' + (sign * 90 * t) + 'deg)';
      return { transform: 'translate(' + (dx * travel - 24) + 'px,' + (dy * travel - rise) + 'px) ' + rotation };
    });
    const version = state.battleVersion;
    box.animate(frames, { duration: 360, easing: 'ease-in' }).onfinish = () => {
      box.remove();
      cube.svg.style.removeProperty('visibility');
      if (version === state.battleVersion && state.entities.includes(cube)) done();
    };
    return true;
  }

  function melt(cube, hidden = false) {
    cube.svg.remove();
    if (hidden) return true;
    const liquid = document.createElement('div');
    liquid.style.cssText = 'position:absolute;pointer-events:none;bottom:0;left:50%;width:48px;height:48px;z-index:5;transform-origin:bottom center;background:center/contain no-repeat url(assets/map-editor/mobs/gelatinous-cube.png);image-rendering:pixelated';
    cell(cube.deathPosition ?? cube.position).append(liquid);
    liquid.animate([
      {transform:'translateX(-50%)', opacity:1},
      {transform:'translateX(-50%) scale(1.25,.48)', borderRadius:'35%', opacity:1, offset:.35},
      {transform:'translateX(-50%) scale(1.75,.28)', borderRadius:'50%', backgroundColor:'#3be6be99', opacity:.85, offset:.6},
      {transform:'translateX(-50%) scale(2,.16)', borderRadius:'50%', opacity:0}
    ], 680).onfinish = () => liquid.remove();
    return true;
  }

  return { bound, duration, holds, engulf, skip, finishSkip, tickSummons, removeLinked, reset, roll, melt };
})();
