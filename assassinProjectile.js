// The bolt leaves during the firing pose; damage and recovery each complete once.
(() => {
  window.playCreatureCrossbowShot = function(caster, target, onImpact, onDone, spell) {
    const config = window.CREATURE_TEMPLATES[caster?.type]?.appearance?.animations;
    if (!config?.directions.right.shot) return false;
    const game = window.gameState, battle = game.battleVersion, turn = game.turnVersion;
    const valid = () => game.battleVersion === battle && game.turnVersion === turn;
    let released = false, arrived = false, recovered = false, finished = false;
    let recoveryTimer;
    function complete() {
      if (finished || !arrived || !recovered || game.battleVersion !== battle) return;
      finished = true;
      clearTimeout(recoveryTimer);
      onDone();
    }
    function release() {
      if (released || !valid()) return;
      released = true;
      const from = game.cells[caster.position.y * game.SIZE + caster.position.x];
      const to = game.cells[target.y * game.SIZE + target.x];
      window.playProjectileAnimation(from, to, 'arrow', () => {
        if (arrived || !valid()) return;
        arrived = true;
        onImpact();
        complete();
      }, spell);
    }
    const started = window.playCreatureAttack?.(caster, target, () => {
      recovered = true;
      release();
      complete();
    }, 'shot', {
      onFrame(frame) {
        const frames = config.directions[caster.svg.dataset.facing].shot;
        if (frames.indexOf(frame) === config.shotReleaseIndex) release();
      }
    });
    if (!started) return false;
    // Reflected damage can kill the shooter at impact and stop his sprite timers.
    // The paid cast must still release its lock after recovery, without a second hit.
    recoveryTimer = setTimeout(() => {
      if (game.battleVersion !== battle) return;
      recovered = true;
      complete();
    }, config.shotDuration + 50);
    return true;
  };
})();
