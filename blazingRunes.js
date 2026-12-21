// A rune fires only on entry or placement. Arrival at the linked exit is not another entry.
window.BlazingRunes = (() => {
  const state = window.gameState;
  const tiles = new Map();
  const cell = p => state.cells[p.y * state.SIZE + p.x];
  function canPlace(p) {
    const key = state.keyOf(p);
    return !tiles.has(key) && !state.obstacles.has(key)
      && !state.isWater(state.terrain.get(key)) && Number.isFinite(state.entryCost(p));
  }
  function mark(rune) {
    const glyph = document.createElement('span');
    glyph.style.cssText = 'position:absolute;inset:2px;pointer-events:none;filter:drop-shadow(0 1px 2px #480500)';
    glyph.setAttribute('aria-hidden', 'true');
    glyph.innerHTML = `<svg viewBox="0 0 44 44" width="100%" height="100%" fill="none" shape-rendering="crispEdges">
      <path d="M22 4V41M22 9L10 23L22 36L34 23Z" stroke="#c62700" stroke-width="6"/>
      <path d="M22 4V41M22 9L10 23L22 36L34 23Z" stroke="#ffdf36" stroke-width="3"/>
      <path d="M22 6V39" stroke="#fffacc" stroke-width="2"/>
    </svg>`;
    glyph.style.opacity = '.6';
    cell(rune.point).appendChild(glyph);
    return glyph;
  }
  // Read-only prediction for both AI searches. Only the snapshot spends ES.
  // The caller supplies occupancy so hidden units and simulated positions stay consistent.
  function preview(point, unit, canLand) {
    if (!tiles.size) return null;
    const rune = tiles.get(state.keyOf(point));
    if (!rune?.exit) return null;
    const after = { ...unit, position: point, esBonuses: unit.esBonuses.map(b => ({ ...b })) };
    const damage = window.damageBreakdown(rune.spell, after, rune.caster);
    window.consumeES(after, damage.absorbed);
    after.hp -= damage.hpDamage;
    if (after.hp > 0 && canLand(rune.exit)) after.position = rune.exit;
    return after;
  }
  function enter(unit) {
    const rune = tiles.get(state.keyOf(unit.position));
    if (!rune?.exit || unit.hp <= 0) return false;
    const { point, exit, spell, caster } = rune;
    const hidden = window.Fog?.hidden(unit);
    window.applyTorchSpell?.([point], spell, caster);
    window.applyDamage(spell, unit, caster);
    if (unit.hp <= 0 || window.isRooted(unit) || !state.canStop(exit, unit)) return false;
    unit.position = { ...exit };
    window.Webs.sync(unit);
    window.Surfaces?.enter(unit);
    if (unit.hp > 0) window.FireWall?.enter(unit);
    if (unit.hp > 0) window.Cyclones.enter(unit);
    if (!hidden) window.playTeleportAnimation(cell(point));
    if (!window.Fog?.hidden(unit)) window.playTeleportAnimation(cell(exit));
    window.renderPosition();
    return true;
  }
  function place(point, caster, spell) {
    if (!canPlace(point)) return;
    const owned = [...tiles.values()].filter(r => r.caster.id === caster.id);
    if (owned.length >= spell.maxUsesPerBattle) return;
    const rune = { point: { ...point }, caster, spell };
    rune.glyph = mark(rune);
    tiles.set(state.keyOf(point), rune);
    state.previewKey = null;
    const first = owned[0];
    if (!first) return;
    first.exit = rune.point;
    rune.exit = first.point;
    first.glyph.style.opacity = rune.glyph.style.opacity = '1';
    const occupant = state.entities.find(e => e.hp > 0 && state.keyOf(e.position) === state.keyOf(point));
    if (occupant) enter(occupant);
  }
  return { has: p => tiles.has(state.keyOf(p)), canPlace, place, enter, preview, reset: () => tiles.clear() };
})();
