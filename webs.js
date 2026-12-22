// Each tile has an independent set of sources. A map web never expires on a turn.
window.Webs = (() => {
  const state = window.gameState;
  const has = (point, unit) => !!point && state.webs.has(state.keyOf(point)) && !state.isFlying(unit)
    && !window.hasActiveState?.(unit, 'spirit');
  function sync(unit) {
    if (!unit || unit.hp <= 0) return;
    const rooted = unit.states.find(s => s.id === 'rooted');
    if (has(unit.position, unit) || (window.GelatinousCube?.holds(unit) && !window.hasActiveState(unit, 'spirit'))) {
      if (rooted) return;
      // Webs and engulf share a single root until the last source disappears.
      const effect = { ...stateTypes.get('rooted'), appliedOrder: ++state.effectOrder };
      unit.states.push(effect);
      window.battleLog?.applied(unit, effect);
    } else if (rooted) {
      unit.states = unit.states.filter(s => s !== rooted);
    }
  }
  function refresh() {
    state.previewKey = null;
    state.terrainCanvas?.setWebs(state.webs, state.lighting);
    for (const entity of state.entities) sync(entity);
    window.SurfaceUI?.refresh();
  }
  function reset(permanent, terrainCanvas) {
    state.terrainCanvas = terrainCanvas;
    state.webs.clear();
    for (const key of permanent) state.webs.set(key, { permanent: true, turns: new Map() });
    refresh();
  }
  function create(area, casterId, duration) {
    for (const point of area) {
      const key = state.keyOf(point);
      if (!window.WebLayer.isGround(state.terrain.get(key)) || state.obstacles.has(key) || window.FireWall?.remaining(key)) continue;
      const web = state.webs.get(key) ?? { permanent: false, turns: new Map() };
      web.turns.set(casterId, Math.max(duration, web.turns.get(casterId) ?? 0));
      state.webs.set(key, web);
    }
    if (area.length) window.Surfaces.track(casterId);
    refresh();
  }
  function tick(casterId) {
    let changed = false;
    for (const [key, web] of state.webs) {
      if (!web.turns.has(casterId)) continue;
      const remaining = web.turns.get(casterId) - 1;
      if (remaining > 0) web.turns.set(casterId, remaining);
      else web.turns.delete(casterId);
      if (!web.permanent && !web.turns.size) {
        state.webs.delete(key);
        changed = true;
      }
    }
    if (changed) refresh();
  }
  // Fire reaches the ground before resistance and elemental shields absorb damage.
  const fire = part => part.damageType === 'fire' && part.damage > 0;
  function burn(spell, area) {
    if (!state.webs.size || !(fire(spell) || spell.bonusDamage?.some(fire))) return;
    let changed = false;
    for (const point of area) if (state.webs.delete(state.keyOf(point))) changed = true;
    if (changed) refresh();
  }
  return { has, reset, create, sync, tick, burn };
})();
