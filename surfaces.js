// Terrain, spell-created ground cover and the independent web layer.
window.Surfaces = (() => {
  const state = window.gameState;
  const poison = { damageType: 'poison', damage: 3 };
  // Map cells have no timer. Only an actual transformation replaces a permanent cell.
  const duration = 2;
  const timers = new Map();
  const sources = new Map();
  // The wall occupies the obstacle layer. Ground cover underneath keeps its own timer.
  const walls = new Map();
  function canPlaceWall(point, caster, ignoreHidden = false) {
    return state.canStop(point, caster, ignoreHidden)
      && !state.mapObjects.some(obj => state.keyOf(obj) === state.keyOf(point));
  }
  function createWall(point, caster, remaining) {
    if (!canPlaceWall(point, caster)) return;
    const key = state.keyOf(point);
    const cell = state.cells[point.y * state.SIZE + point.x];
    const image = document.createElement('img');
    image.className = 'obstacle';
    image.src = 'assets/homm2/objects/stone-wall.png';
    image.alt = 'Стена';
    image.draggable = false;
    image.style.setProperty('--entity-lighting', window.BattleLighting.at(state.lighting, point.x, point.y));
    cell.appendChild(image);
    cell.classList.add('blocked');
    cell.dataset.wall = 'true';
    state.obstacles.set(key, 'stone-wall');
    walls.set(key, { source: caster.id, remaining, cell, image });
    track(caster.id);
    state.previewKey = null;
    window.SurfaceUI?.refresh();
  }
  function removeWall(key, wall) {
    wall.image.remove();
    wall.cell.classList.remove('blocked');
    delete wall.cell.dataset.wall;
    state.obstacles.delete(key);
    walls.delete(key);
    state.previewKey = null;
  }
  function reset() {
    for (const [key, wall] of walls) removeWall(key, wall);
    window.Fog?.reset();
    timers.clear();
    sources.clear();
  }

  // Keep the caster's slot even after death. When it vanishes, use the next
  // surviving participant from that part of the queue, or the end of the round.
  function track(id) {
    sources.set(id, { round: state.roundNumber, following: new Set(state.turnOrderIds), remaining: duration });
  }
  function advance(activeId) {
    let repaint = false, changed = false;
    for (const [id, source] of sources) {
      if (source.round >= state.roundNumber) continue;
      if (activeId !== null && activeId !== id &&
          (state.entities.some(e => e.id === id && e.hp > 0) || !source.following.has(activeId))) continue;
      source.round = state.roundNumber;
      if (activeId === id) source.following = new Set(state.turnOrderIds);
      window.Webs.tick(id);
      window.FireWall.tick(id);
      window.Fog?.tick(id);
      for (const [key, wall] of walls) {
        if (wall.source === id && --wall.remaining <= 0) removeWall(key, wall);
      }
      for (const [key, timer] of timers) {
        if (timer.source !== id || --timer.remaining > 0) continue;
        timers.delete(key);
        state.surfaces.delete(key);
        repaint = true;
      }
      if (--source.remaining === 0) sources.delete(id);
      changed = true;
    }
    if (repaint) refresh();
    else if (changed) window.SurfaceUI?.refresh();
  }

  function layersAt(key) {
    const layers = [];
    const add = (type, turns) => layers.push({ type, turns: turns ?? Infinity });
    const type = state.surfaces.get(key);
    if (type) add(type, timers.get(key)?.remaining);
    const web = state.webs.get(key);
    if (web) add('web', web.permanent ? Infinity : Math.max(...web.turns.values()));
    const wall = window.FireWall.remaining(key);
    if (wall) add('wall', wall);
    return layers;
  }

  const onIce = unit => at(unit, unit.position) === 'ice';
  function syncIcebound(unit) {
    if (unit.states?.some(s => s.id === 'icebound') && !onIce(unit)) {
      unit.states = unit.states.filter(s => s.id !== 'icebound');
    }
  }

  function refresh() {
    for (const unit of state.entities) syncIcebound(unit);
    state.previewKey = null;
    state.terrainCanvas?.setSurfaces(state.surfaces, state.lighting);
    window.SurfaceUI?.refresh();
  }

  // Undefined leaves the cell untouched. Null consumes its cover. Never feed
  // the result back through the same spell (ice melts without evaporating).
  function result(type, action) {
    switch (action) {
      case 'puddle': return type === 'ice' ? undefined : 'puddle';
      case 'mire': case 'poison': return action;
      case 'convert-to-mire': return ['puddle', 'ice', 'poison'].includes(type) ? 'mire' : undefined;
      case 'frost': return type === 'puddle' || type === 'mire' ? 'ice' : undefined;
      case 'heat': return type === 'ice' ? 'puddle' : type === 'puddle' ? null : undefined;
      case 'wall': return type === 'mire' || type === 'poison' ? null : undefined;
    }
  }

  function react(action, points, casterId) {
    let changed = false, timed = action === 'wall';
    for (const p of points) {
      const key = state.keyOf(p);
      if (!window.WebLayer.isGround(state.terrain.get(key)) || state.obstacles.has(key)) continue;
      if (action !== 'wall' && window.FireWall.remaining(key)) {
        // Water is spent extinguishing the fire. No puddle on this segment.
        if (action === 'puddle') window.FireWall.remove(key);
        continue;
      }
      const type = state.surfaces.get(key);
      const next = result(type, action);
      if (next === undefined || (next === type && !timers.has(key))) continue;
      if (next === null) {
        timers.delete(key);
        state.surfaces.delete(key);
      } else {
        state.surfaces.set(key, next);
        timers.set(key, { source: casterId, remaining: duration });
        timed = true;
      }
      changed = true;
    }
    if (timed) track(casterId);
    if (changed) refresh();
    else window.SurfaceUI?.refresh();
  }

  const at = (unit, point) => {
    const type = point && state.surfaces.get(state.keyOf(point));
    if (!type || state.isFlying(unit)) return null;
    return type;
  };

  function poisonDamage(unit) {
    if (unit.hp > 0 && at(unit, unit.position) === 'poison') window.applyDamage(poison, unit);
  }

  function pathCost(path, unit, paint) {
    let spent = 0, from = unit.position;
    for (const point of path) {
      spent += state.stepCost(from, point, unit);
      paint?.(point, spent);
      from = point;
    }
    return spent;
  }

  // A free landing is never another source of momentum.
  function slide(unit, from, entry, canLand = p => state.canStop(p, unit)) {
    if (entry.freeSlide || at(unit, entry) !== 'ice' || window.Webs.has(entry, unit) || window.isRooted(unit)) return null;
    const dx = Math.sign(entry.x - from.x), dy = Math.sign(entry.y - from.y);
    const p = { x: entry.x + dx, y: entry.y + dy };
    return (dx || dy) && canLand(p) ? { ...p, freeSlide: true } : null;
  }

  // Recheck the predicted landing against actual occupants after entry effects.
  function checkSlide(unit, from, entry, path, index) {
    const landing = slide(unit, from, entry);
    const planned = path[index];
    if (planned?.freeSlide && (!landing || state.keyOf(planned) !== state.keyOf(landing))) path.length = index;
    if (landing && !path[index]?.freeSlide) {
      path.length = index;
      path.push(landing);
    }
  }

  function previewPoison(unit, point) {
    if (at(unit, point) !== 'poison') return null;
    const copy = { ...unit, position: point, esBonuses: unit.esBonuses.map(b => ({ ...b })) };
    const damage = window.damageBreakdown(poison, copy);
    copy.hp -= damage.hpDamage;
    window.consumeES(copy, damage.absorbed);
    return copy;
  }
  return { canPlaceWall, createWall, wallTurns: key => walls.get(key)?.remaining,
    onIce, syncIcebound, reset, track, advance, result, react, layersAt, poisonDamage,
    enter: poisonDamage, pathCost, slide, checkSlide, previewPoison };
})();
