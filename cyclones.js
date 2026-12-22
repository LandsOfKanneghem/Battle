// Cyclones occupy a visual layer only. They never enter collision or turn queues.
window.Cyclones = (() => {
  const state = window.gameState;
  const storms = new Set();
  let serial = 0;

  function draw(point) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;pointer-events:none;width:48px;height:48px;image-rendering:pixelated;z-index:5;opacity:.82;transition:left .2s,top .2s';
    const ctx = canvas.getContext('2d');
    const move = p => {
      canvas.style.left = `${48 * p.x}px`;
      canvas.style.top = `${48 * p.y}px`;
    };
    move(point);
    state.battlefield.appendChild(canvas);
    // Pixel-sized wind streaks form a tapered spiral with a moving tail.
    let frame = 0;
    function spin() {
      ctx.clearRect(0, 0, 32, 32);
      for (let i = 0; i < 80; i++) {
        const height = i / 80, radius = 2 + height * 12;
        const angle = frame * .4 + height * 26;
        const x = 15 + Math.cos(angle) * radius + (1 - height) * 3 * Math.sin(frame * .25);
        const y = 28 - height * 22 + Math.sin(angle) * radius * .28;
        ctx.fillStyle = Math.sin(angle) < 0 ? '#057da999' : '#12ddff';
        ctx.fillRect(Math.round(x), Math.round(y), 3, 2);
        if (Math.sin(angle) > .3) {
          ctx.fillStyle = '#deffff';
          ctx.fillRect(Math.round(x), Math.round(y), 2, 1);
        }
      }
      frame++;
    }
    spin();
    const timer = setInterval(spin, 75);
    return { move, remove() { clearInterval(timer); canvas.remove(); } };
  }

  function passable(p) {
    const key = state.keyOf(p);
    return p.x >= 0 && p.x < state.SIZE && p.y >= 0 && p.y < state.HEIGHT
      && state.terrain.get(key) !== 'void' && !state.obstacles.has(key);
  }

  function canPlace(p, caster, ignoreHidden = false) {
    const key = state.keyOf(p);
    return passable(p)
      && !state.entities.some(e => e.hp > 0 && state.keyOf(e.position) === key
        && !(ignoreHidden && state.isHiddenFrom(e, caster)));
  }

  // Breadth-first search measures distance around walls. Units and water don't block wind.
  function nextStep({ point, caster }) {
    const enemies = new Set(state.entities.filter(e => e.hp > 0
      && state.isAlly(e) !== state.isAlly(caster) && !state.isHiddenFrom(e, caster))
      .map(e => state.keyOf(e.position)));
    if (!enemies.size) return point;
    const queue = [{ p: point }], seen = new Set([state.keyOf(point)]);
    for (let i = 0; i < queue.length; i++) {
      const { p, first } = queue[i];
      if (enemies.has(state.keyOf(p))) return first ?? point;
      for (const [dx, dy] of [[1,0], [0,1], [-1,0], [0,-1]]) {
        const neighbor = { x: p.x + dx, y: p.y + dy }, key = state.keyOf(neighbor);
        if (seen.has(key) || !passable(neighbor)) continue;
        seen.add(key);
        queue.push({ p: neighbor, first: first ?? neighbor });
      }
    }
    return point;
  }

  const inRange = (point, p) => Math.abs(p.x - point.x) <= 1 && Math.abs(p.y - point.y) <= 1;
  const covers = p => Array.from(storms).some(storm => inRange(storm.point, p));

  function touch({ point, caster, spell, hits }, unit) {
    if (unit.hp <= 0 || hits.has(unit.id) || !inRange(point, unit.position)) return;
    hits.add(unit.id);
    window.applyDamage(spell, unit, caster);
    if (unit.hp > 0) window.applySpellOnEntity(unit, {
      id: spell.id, name: spell.name, icon: spell.svg, description: spell.effectDescription,
      casterId: caster.id, casterName: caster.name, duration: 1, accuracyBonus: spell.accuracyPenalty
    });
  }

  function create(point, caster, spell, duration) {
    if (!canPlace(point, caster)) return;
    const storm = { point: { ...point }, caster, spell, hits: new Set(), sprite: draw(point) };
    storms.add(storm);
    window.Fog?.disperse(point);
    storm.turn = {
      id: 'cyclone-' + (++serial), ownerId: caster.id, name: spell.name,
      icon: spell.svg, portrait: spell.iconPath,
      automatic: true, remaining: duration,
      act() {
        storm.point = nextStep(storm);
        storm.sprite.move(storm.point);
        window.Fog?.disperse(storm.point);
        for (const unit of state.entities) touch(storm, unit);
      }
    };
    window.turnQueue.addEffect(storm.turn);
    for (const unit of state.entities) touch(storm, unit);
  }

  function remove(storm) {
    window.turnQueue.removeEffect(storm.turn.id);
    storm.sprite.remove();
    storms.delete(storm);
  }

  function tick(casterId) {
    for (const storm of storms) {
      if (storm.caster.id !== casterId) continue;
      if (storm.turn.remaining <= 0 || storm.caster.hp <= 0) {
        remove(storm);
        continue;
      }
      // Contacts reset with the caster, not on the automatic step after casting.
      storm.hits.clear();
    }
  }

  function enter(unit) {
    for (const storm of storms) touch(storm, unit);
  }
  function clear(casterId) {
    for (const storm of storms) if (casterId === undefined || storm.caster.id === casterId) remove(storm);
  }
  return { canPlace, covers, create, enter, tick, clear };
})();

// Resolve contact at the entry tile and, for linked runes, at the exit as well.
window.enterSpellTile = function(unit) {
  // Charges and forced moves may cross several tiles between panel updates.
  window.syncAISight?.();
  window.Surfaces?.enter(unit);
  if (unit.hp <= 0) return false;
  window.FireWall?.enter(unit);
  if (unit.hp <= 0) return false;
  window.Cyclones.enter(unit);
  return window.BlazingRunes.enter(unit);
};
