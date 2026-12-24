// One facing rule for combat, the route preview and simulated turns.
(() => {
  const directions = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] };
  const helpless = new Set(['sleep', 'paralysis', 'freeze', 'petrification', 'stun', 'unconscious']);
  window.isHelpless = unit => (unit.states ?? []).some(state =>
    (state.helpless || helpless.has(state.id)) && !state.suppressed
    && (state.duration > 0 || state.permanent || state.innate));

  window.isExposedAttack = function(spell, attacker, target) {
    if (spell.abilityType !== 'weapon-strike' || !target || attacker === target) return false;
    if (window.isHelpless(target)) return true;
    if (!attacker?.position || !target.position || window.hasActiveState(target, 'all-around-vision')) return false;
    const [fx, fy] = directions[target.facing] ?? directions.right;
    const dx = attacker.position.x - target.position.x, dy = attacker.position.y - target.position.y;
    // 90° rear sector, including both diagonals, at any distance.
    const behind = -(dx * fx + dy * fy);
    return behind > 0 && behind >= Math.abs(dx * fy - dy * fx);
  };

  window.directionTo = function(from, to, fallback) {
    const dx = to.x - from.x, dy = to.y - from.y;
    if (!dx && !dy) return fallback;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  };

  window.facePoint = function(entity, target) {
    const facing = window.directionTo(entity.position, target, entity.facing);
    if (entity.facing !== facing) window.setCreatureFacing(entity, facing);
  };

  // A positional state has no turn timer or caster. Use the same board snapshot as the caller.
  window.isSurrounded = function(unit, units = window.gameState.entities, from = unit?.position, facing = unit?.facing) {
    if (!from || unit.hp <= 0 || window.hasActiveState(unit, 'all-around-vision')) return false;
    const [fx, fy] = directions[facing] ?? directions.right;
    const board = window.gameState;
    const observer = from === unit.position ? unit : { ...unit, position: from };
    let front = false, back = false;
    for (const enemy of units) {
      if (enemy.hp <= 0 || board.isAlly(enemy) === board.isAlly(unit)) continue;
      const dx = enemy.position.x - from.x, dy = enemy.position.y - from.y;
      if (Math.abs(dx) !== Math.abs(fx) || Math.abs(dy) !== Math.abs(fy)
          || board.isHiddenFrom(enemy, observer)) continue;
      if (dx === fx && dy === fy) front = true;
      else back = true;
      if (front && back) return true;
    }
    return false;
  };

  window.gameState.stepCost = function(from, to, mover, units = this.entities, facing = mover.facing) {
    if (window.Webs?.has(from, mover) || window.isRooted(mover)) return Infinity;
    if (to.freeSlide) return 0;
    const terrain = this.entryCost(to, mover);
    const [axisX, axisY] = directions[facing] ?? directions.right;
    const sideways = axisX * (to.x - from.x) + axisY * (to.y - from.y) === 0;
    if (sideways && window.isSurrounded(mover, units, from, facing)) return terrain + 2;
    const controlled = units.some(enemy => {
      const dx = from.x - enemy.position.x, dy = from.y - enemy.position.y;
      if (Math.abs(dx) + Math.abs(dy) !== 1 || dx * (to.x - from.x) + dy * (to.y - from.y) !== 0
        || enemy.hp <= 0 || this.isAlly(enemy) === this.isAlly(mover) || this.isHiddenFrom(enemy, mover)
        || window.isHelpless(enemy)) return false;
      const [fx, fy] = directions[enemy.facing] ?? directions.right;
      return (dx === fx && dy === fy) || window.hasActiveState(enemy, 'all-around-vision');
    });
    return terrain + Number(controlled);
  };
})();
