// Reactions resolve synchronously within the current action. Its owner handles deaths
// and advancing the queue, including when a reaction kills the active creature.
(() => {
  const state = window.gameState;
  const able = e => e?.hp > 0 && !window.mustSkipTurn(e);
  function intercept(attacker,spell,victim) {
    if (!attacker || !victim || spell.isAOE || spell.damageType !== 'physical'
      || state.isAlly(attacker) === state.isAlly(victim)) return victim;
    const guard = state.entities.find(e => e.tactics?.reaction?.id === 'cover'
      && e.tactics.reaction.targetId === victim.id && able(e)
      && window.spellDistance({},e.position,victim.position) === 1);
    if (!guard) return victim;
    guard.tactics.reaction = null;
    window.battleLog.cast(guard,window.ManeuverCatalog.byId.get('cover'),victim);
    return guard;
  }
  function respond(e,enemy) {
    const w = window.Maneuvers.weapon(e);
    if (!w || !able(e) || enemy.hp <= 0 || state.isHiddenFrom(enemy,e)
      || window.isWeaponActionBlocked(w,e)) return;
    const d = window.spellDistance(w,e.position,enemy.position);
    if (d < (w.minRange ?? 1) || d > window.effectiveSpellRange(w,e)
      || !(w.noLOS || w.isShot && window.hasSkyShotBuff(e) || window.checkLOS(e.position,enemy.position))) return;
    e.tactics.reaction = null;
    window.battleLog.cast(e,w,enemy);
    window.recordHitAttempt(w,e,window.spellDeps);
    const attack = {...window.Maneuvers.spend(e,w), isReaction:true};
    if (w.isShot) e.appliedEffects = e.appliedEffects.filter(effect => !effect.isSkyShot);
    const cell = state.cells[enemy.position.y * state.SIZE + enemy.position.x];
    if (w.isShot) {
      const from = state.cells[e.position.y * state.SIZE + e.position.x];
      window.playProjectileAnimation(from,cell,w.projectileType ?? w.equipmentAnimation ?? 'arrow',()=>{},w);
    } else window.playBiteAnimation(cell);
    window.applySpellEffect(attack,enemy.position,e,window.spellDeps);
  }
  function counter(victim,attacker,spell) {
    const r = victim?.tactics?.reaction;
    if (attacker && !spell.isReaction && r?.id === 'counter' && r.round === state.roundNumber
      && r.targetId === attacker.id && (spell.abilityType === 'spell' || spell.abilityType === 'weapon-strike'
        || spell.isShot || spell.damageBase !== undefined))
      respond(victim,attacker);
  }
  function entered(mover) {
    window.Webs?.sync(mover);
    const transported = window.enterSpellTile(mover);
    for (const e of state.entities) {
      if (mover.hp <= 0) break;
      const r = e.tactics?.reaction;
      if (r?.id === 'watch' && r.key === state.keyOf(mover.position) && state.isAlly(e) !== state.isAlly(mover))
        respond(e,mover);
    }
    return transported;
  }
  function displace(unit,landing) {
    // Forced moves are straight, or a single diagonal step. Resolve each crossed tile.
    const dx = Math.sign(landing.x-unit.position.x), dy = Math.sign(landing.y-unit.position.y);
    while (unit.hp > 0 && !window.isRooted(unit) && state.keyOf(landing) !== state.keyOf(unit.position)) {
      const from = unit.position;
      unit.position = {x:unit.position.x + (unit.position.x === landing.x ? 0 : dx),
        y:unit.position.y + (unit.position.y === landing.y ? 0 : dy)};
      if (entered(unit) || unit.hp <= 0) break;
      const slide = window.Surfaces?.slide(unit, from, unit.position);
      if (slide) {
        unit.position = { x: slide.x, y: slide.y };
        entered(unit);
        break;
      }
    }
  }
  window.ManeuverReactions = {intercept,counter,entered,displace};
})();
