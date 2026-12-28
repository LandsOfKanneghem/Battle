// Mind magic shares its thresholds with the preview, Specter's gaze and enemy decisions.
window.Mind = (() => {
  const board = window.gameState;
  const active = (unit, id) => window.hasActiveState(unit, id);
  const sameSide = (a, b) => board.isAlly(a) === board.isAlly(b);
  const at = point => board.entities.find(unit => unit.hp > 0 && board.keyOf(unit.position) === board.keyOf(point));
  const cha = unit => window.getEffectiveStat(unit, 'cha');
  const mindImmune = unit => window.isDamageImmune(unit, 'mind') || active(unit, 'spirit');
  const controls = ['sleep', 'fear', 'paralysis'];
  const recovery = { sleep: 30, fear: 40 };
  function limit(caster, target, base) {
    const shift = Math.min(20, Math.max(-20, (cha(caster) - cha(target)) * 2));
    return Math.floor(target.maxWP * (base + shift) / 100);
  }
  function susceptible(caster, target, base) {
    return target.hp > 0 && !mindImmune(target)
      && target.wp <= limit(caster, target, base) && !controls.some(id => active(target, id));
  }
  function restore(target, amount) {
    if (target.hp <= 0 || !target.maxWP) return;
    const gain = Math.max(0, Math.min(amount, target.maxWP - target.wp));
    target.wp += gain;
    if (gain && !board.isHiddenFromPlayer(target)) {
      window.playBonusAnimation?.(board.cells[target.position.y * board.SIZE + target.position.x], '+' + gain + ' ОВ');
    }
  }
  function released(target, effect) {
    if (!effect || !recovery[effect.id]) return;
    const pct = recovery[effect.id] + Math.max(0, cha(target));
    restore(target, Math.floor(target.maxWP * pct / 100));
  }
  function wake(target) {
    if (active(target, 'sleep')) window.removeState(target, 'sleep');
  }
  function canCast(unit, spell) {
    return !spell.placeholder && !(spell.abilityType === 'spell' && active(unit, 'silence'));
  }
  function onCast(unit, spell) {
    if (spell.abilityType !== 'spell' || !unit || !active(unit, 'silence-mark')) return;
    const mark = unit.states.find(e => e.id === 'silence-mark');
    if (--mark.remaining > 0) {
      mark.description = 'До Безмолвия осталось заклинаний: ' + mark.remaining;
      return;
    }
    window.removeState(unit, mark.id);
    window.applyState(unit, { id: 'silence', duration: mark.silenceTurns,
      casterId: mark.casterId, casterName: mark.casterName });
  }

  // Suggestion uses two clicks. Only the second commits AP, cooldown and SFC.
  const neighbors = p => [[1,0],[-1,0],[0,1],[0,-1]].map(([x,y]) => ({x:p.x+x,y:p.y+y}));
  function canStep(unit, p) {
    return !window.isRooted(unit) && !window.mustSkipTurn(unit)
      && Math.abs(unit.position.x-p.x) + Math.abs(unit.position.y-p.y) === 1 && board.canStop(p, unit);
  }
  function canTarget(p, spell) {
    const caster = board.activeEntity();
    if (spell.placeholder || !caster) return false;
    const selected = spell.id === 'suggestion' && board.suggestionTarget;
    if (selected) return canStep(selected, p) && susceptible(caster, selected, spell.threshold);
    if (!window.inSpellReach(p, spell)) return false;
    if (spell.id === 'phantom') return !board.isWater(board.terrain.get(board.keyOf(p)))
      && !phantoms.some(f => board.keyOf(f.position) === board.keyOf(p));
    const unit = at(p);
    if (!unit || board.isHiddenFrom(unit, caster)) return false;
    const ally = sameSide(unit, caster);
    if (spell.willTransfer) return !ally || unit.maxWP > 0;
    if (spell.control) return ally ? active(unit, spell.control)
      : !window.blocksState(unit, spell.control, caster.id) && susceptible(caster, unit, spell.threshold);
    if (spell.id === 'suggestion') return !ally && susceptible(caster, unit, spell.threshold)
      && neighbors(unit.position).some(point => canStep(unit, point));
    if (spell.id === 'ghost-touch') return ally && window.canEnchantWeapon(unit, spell);
    if (spell.id === 'feeblemind') return !ally && !mindImmune(unit);
    return ally === (spell.target === 'ally') && !window.blocksState(unit, spell.id, caster.id);
  }
  function preview(p, spell) {
    if (!spell.threshold || spell.id === 'phantom') return;
    const caster = board.activeEntity(), unit = at(p);
    if (!unit || board.isHiddenFrom(unit, caster)
        || board.suggestionTarget || sameSide(unit, caster) || !window.inSpellReach(p, spell)) return;
    const badge = document.createElement('span');
    badge.className = 'effect-preview detailed-preview';
    badge.style.color = canTarget(p, spell) ? '#86fa8d' : '#ff8585';
    badge.textContent = mindImmune(unit)
      ? 'Иммунитет' : `ОВ: ${unit.wp}\nПорог: ${limit(caster, unit, spell.threshold)}`;
    board.cells[p.y * board.SIZE + p.x].append(badge);
    board.effectBadges.push(badge);
  }

  // No entity, occupancy or initiative slot for an illusion.
  const phantoms = [];
  function vanish(f) {
    const i = phantoms.indexOf(f);
    if (i < 0) return;
    f.element.remove();
    phantoms.splice(i, 1);
  }
  function project(caster, p, duration) {
    const element = document.createElement('img');
    element.src = 'assets/homm2/spells/spell-phantom.png';
    element.className = 'mind-phantom';
    element.alt = 'Фантом';
    board.cells[p.y * board.SIZE + p.x].append(element);
    phantoms.push({ name:'Фантом', id:'phantom-' + board.keyOf(p), position: {...p}, caster,
      element, duration, illusion:true, team:caster.team, states:[], hp:1 });
  }
  function tick(id, remove = false) {
    for (const f of [...phantoms]) if (f.caster.id === id && (remove || --f.duration <= 0)) vanish(f);
  }
  function lure(unit) {
    return phantoms.find(f => !sameSide(unit, f.caster) && !window.Fog?.obscures(unit.position, f.position)
      && susceptible(f.caster, unit, SPELL_SCHOOLS.mind.find(s => s.id === 'phantom').threshold));
  }
  function hitArea(caster, area) {
    for (const f of [...phantoms]) if (!sameSide(caster, f.caster)
      && area.some(p => board.keyOf(p) === board.keyOf(f.position))) vanish(f);
  }
  function apply(spell, caster, unit, p, duration) {
    if (spell.id === 'phantom') return project(caster, p, duration);
    if (!unit || unit.hp <= 0) return;
    const source = {casterId: caster.id, casterName: caster.name, duration};
    if (spell.control) {
      if (sameSide(caster, unit)) window.removeState(unit, spell.control);
      else if (susceptible(caster, unit, spell.threshold)) window.applyState(unit, {...source, id:spell.control});
    } else if (spell.willTransfer) {
      if (sameSide(caster, unit)) restore(unit, spell.damage);
      else window.applyDamage(spell, unit, caster);
    } else if (spell.id === 'suggestion') {
      const dest = p.destination;
      if (!dest || !canStep(unit, dest)) return;
      window.facePoint(unit, dest);
      window.ManeuverReactions.displace(unit, dest);
      window.renderPosition();
    } else if (spell.id === 'ghost-touch') {
      if (window.canEnchantWeapon(unit, spell)) window.applySpellOnEntity(unit, {...source,
        id:spell.id, name:spell.name, icon:spell.svg, description:spell.effectDescription});
    } else if (spell.id === 'feeblemind') {
      if (!sameSide(caster, unit) && !mindImmune(unit)) window.applySpellOnEntity(unit, {
        ...source, id: spell.id, name: spell.name, icon: spell.svg,
        description: spell.effectDescription, modifiers: { int: -spell.intPenalty }
      });
    } else if (spell.id === 'silence-mark') {
      window.applyState(unit, {...source, id:spell.id, remaining:spell.casts, silenceTurns:spell.silenceTurns});
    } else if (spell.id === 'second-wind') window.applyState(unit, {...source, id:spell.id});
  }
  return { limit, susceptible, released, wake, canCast, onCast, canTarget, preview, apply,
    at, tick, lure, vanish, hitArea, reset() { phantoms.slice().forEach(vanish); board.suggestionTarget = null; } };
})();
