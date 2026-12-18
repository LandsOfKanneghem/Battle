// Terrain, spell-created ground cover and the independent web layer.
window.Surfaces = (() => {
  const state = window.gameState;
  const poison = { damageType: 'poison', damage: 3 };
  // Map cells have no timer. Only an actual transformation replaces a permanent cell.
  const duration = 2;
  const timers = new Map();
  const sources = new Map();
  const hints = {
    puddle: 'Лужа (2 хода), тушит Стену огня',
    mire: 'Топь (2 хода), −1 ОП',
    poison: 'Яд (2 хода), 3 урона при входе и в начале хода',
    frost: 'Замораживает лужи и Топь на 2 хода',
    heat: 'Испаряет лужи, превращает лёд в воду на 2 хода и сжигает Паутину',
    web: 'Паутина (2 хода)',
    wall: 'Стена огня (2 хода)'
  };
  function describe(spell) {
    const hint = hints[spell.surfaceAction];
    return hint && (spell.isShot ? hint + '. Только на клетке без существа' : hint);
  }

  function reset() {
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
    else if (changed) updateTitles();
  }

  const names = {
    puddle: 'Лужа', ice: 'Лёд · скольжение на 1 клетку',
    mire: 'Топь · −1 ОП', poison: 'Яд · 3 урона ядом при входе и в начале хода'
  };
  function updateTitles() {
    for (const cell of state.cells) {
      const key = cell.dataset.x + ',' + cell.dataset.y;
      const lines = [];
      function add(name, turns) {
        lines.push(name + ' · ' + (turns ? turns + (turns === 1 ? ' ход' : ' хода') : 'бессрочно'));
      }
      const type = state.surfaces.get(key);
      if (type) add(names[type], timers.get(key)?.remaining);
      const web = state.webs.get(key);
      if (web) add('Паутина · Путы', web.permanent ? null : Math.max(...web.turns.values()));
      const wall = window.FireWall.remaining(key);
      if (wall) add('Стена огня', wall);
      if (lines.length) cell.title = lines.join('\n');
      else if (cell.title) cell.removeAttribute('title');
    }
  }

  function refresh() {
    state.previewKey = null;
    state.terrainCanvas?.setSurfaces(state.surfaces, state.lighting);
    for (const unit of state.entities) {
      if (unit.hp > 0 && sync(unit)) window.recalculateStateStats(unit);
    }
    updateTitles();
  }

  // Undefined leaves the cell untouched. Null consumes its cover. Never feed
  // the result back through the same spell (ice melts without evaporating).
  function result(type, action) {
    switch (action) {
      case 'puddle': return type === 'ice' ? undefined : 'puddle';
      case 'mire': case 'poison': return action;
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
    else updateTitles();
  }

  const at = (unit, point) => {
    const type = point && state.surfaces.get(state.keyOf(point));
    if (!type || state.isFlying(unit) || window.hasActiveState(unit, 'levitation')) return null;
    return type;
  };

  function sync(unit) {
    const inMire = at(unit, unit.position) === 'mire';
    const old = unit.states.find(s => s.id === 'weak-slowness');
    if (!!old === inMire) return false;
    if (inMire) unit.states.push({ ...stateTypes.get('weak-slowness'), appliedOrder: ++state.effectOrder });
    else unit.states = unit.states.filter(s => s !== old);
    window.resolveStateSuppression(unit);
    return true;
  }

  function enter(unit) {
    if (unit.hp <= 0) return;
    if (sync(unit)) window.recalculateStateStats(unit);
    poisonDamage(unit);
  }

  function poisonDamage(unit) {
    if (at(unit, unit.position) === 'poison') window.applyDamage(poison, unit);
  }

  // The missing MP returns on leaving mire, but must be available before that step.
  function penalty(unit, point) {
    return at(unit, point) === 'mire' && !window.hasActiveState(unit, 'slowness') ? 1 : 0;
  }
  function pathCost(path, unit, paint) {
    let spent = 0, required = 0, from = unit.position;
    const initial = penalty(unit, from);
    for (const point of path) {
      spent += state.stepCost(from, point, unit);
      required = Math.max(required, spent + penalty(unit, from) - initial);
      paint?.(point, required);
      from = point;
    }
    return required;
  }

  // A free landing is never another source of momentum.
  function slide(unit, from, entry, canLand = p => state.canStop(p, unit)) {
    if (entry.freeSlide || at(unit, entry) !== 'ice' || window.Webs.has(entry) || window.isRooted(unit)) return null;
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
  return { reset, track, advance, react, describe, updateTitles, poisonDamage,
    sync, enter, penalty, pathCost, slide, checkSlide, previewPoison };
})();
