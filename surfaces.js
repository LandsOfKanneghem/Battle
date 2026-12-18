// Permanent ground cover. Only entry deals damage; mire tracks current occupancy.
window.Surfaces = (() => {
  const state = window.gameState;
  const poison = { damageType: 'poison', damage: 3 };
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
  return { sync, enter, penalty, pathCost, slide, checkSlide, previewPoison };
})();
