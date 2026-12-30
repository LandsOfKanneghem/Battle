// Проверки заклинаний и превью: общий gameState, геометрия и расчёт урона.
// DOM и зависимости используются только при вызове; clearHighlight остаётся в index.html.

window.isCasterSpell = function(caster,spell){
  if(caster?.availableSpells.includes(spell))return true;
  const pending=window.gameState.pendingConsumable;
  return !!(spell?.consumableCast&&pending?.spell===spell&&pending.ownerId===caster?.id
    &&caster.consumables?.[pending.slot]===pending.item&&window.canUseConsumable(caster,pending.slot));
};

window.canPrepareSpell = function(spell) {
  const caster = window.gameState.activeEntity();
  return !!spell && !!caster && window.Mind?.canCast(caster, spell) !== false && caster.hp > 0 && window.isCasterSpell(caster,spell) && !window.gameState.isMoving && !window.gameState.isCasting && !window.gameState.isSkippingTurn && !window.isFrozen(caster) && !window.isFeared?.(caster) && !window.isJumpBlocked(spell, caster)
    && !(spell.minRange > 1 && spell.minRange > window.effectiveSpellRange(spell, caster))
    && (!spell.requiresWeapon || !!caster.Equipment?.rightHand?.attack)
    && !window.isWeaponActionBlocked(spell, caster)
    && window.HeroSkillRules.canUseSpell(caster, spell)
    && (!(spell.fromEquipment || spell.requiresWeapon) || window.HeroSkillRules.canEquip(caster, caster.Equipment?.rightHand))
    && !['gear','withdraw'].includes(caster.tactics?.mode)
    && caster.ap >= (window.Maneuvers?.actionCost(caster,spell) ?? spell.apCost) && spell.usesThisTurn < spell.maxUsesPerTurn
    && (spell.maxUsesPerBattle === undefined || spell.usesTotal < spell.maxUsesPerBattle)
    && spell.cooldown === 0;
};

// Supercover от центра до центра с исключением для углов при 45°. Сравниваем моменты
// пересечения границ целыми числами, без погрешностей float.
window.clearGridLine = function(from, to, blocked) {
  const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y);
  const sx = Math.sign(to.x - from.x), sy = Math.sign(to.y - from.y);
  let x = from.x, y = from.y;
  let crossedX = 0, crossedY = 0;

  if (blocked(x, y)) return false;
  while (x !== to.x || y !== to.y) {
    const nextX = (2 * crossedX + 1) * dy;
    const nextY = (2 * crossedY + 1) * dx;
    if (nextX === nextY) {
      // Только при точных 45° разрешаем касание углов боковых клеток.
      // Диагональную клетку по-прежнему проверяем на препятствия.
      if (dx !== dy && (blocked(x + sx, y) || blocked(x, y + sy))) return false;
      x += sx;
      y += sy;
      crossedX++;
      crossedY++;
    } else if (nextX < nextY) {
      x += sx;
      crossedX++;
    } else {
      y += sy;
      crossedY++;
    }
    if (blocked(x, y)) return false;
  }
  return true;
};

window.checkLOS = function(from, to, ignoredEntityId = null, entities = window.gameState.entities) {
  if (window.Fog?.blocksLOS(from, to)) return false;
  function blocked(cx, cy) {
    const key = `${cx},${cy}`;
    if (window.gameState.obstacles.has(key) || window.gameState.terrain.get(key) === 'void') return true;
    // Существо в исходной или целевой клетке не закрывает выстрел.
    if ((cx === from.x && cy === from.y) || (cx === to.x && cy === to.y)) return false;
    return entities.some(entity => entity.id !== ignoredEntityId
      && !window.gameState.isInvisible(entity) && entity.position.x === cx && entity.position.y === cy);
  }
  return window.clearGridLine(from, to, blocked);
};

window.hasSkyShotBuff = function(entity) {
  return !!entity?.appliedEffects.some(effect => effect.isSkyShot && effect.duration > 0 && !effect.suppressed);
};

window.effectiveSpellRange = function(spell, caster = window.gameState.activeEntity(), from = caster?.position) {
  // RANGE и бонус следующего выстрела меняют только модифицируемую верхнюю границу.
  const skyBonus = spell.isShot && window.hasSkyShotBuff(caster) ? 2 : 0;
  const maneuverBonus = window.Maneuvers?.range(caster,spell) ?? 0;
  const range = spell.modifiable
    ? Math.max(spell.minRange ?? 0, spell.range + window.getEffectiveStat(caster, 'ra') + skyBonus + maneuverBonus + window.getStoneEnchantment(spell, caster).range)
    : spell.range + maneuverBonus;
  // Туман ограничивает выбор центра после всех бонусов, включая заклинания без LOS.
  return spell.abilityType === 'spell' && from && window.Fog?.has(from) ? Math.min(1, range) : range;
};

window.spellDistance = function(spell, from, to) {
  const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y);
  return spell.rangeShape === 'square' ? Math.max(dx, dy) : dx + dy;
};

window.inSpellReach = function(target, spell) {
  const caster = window.gameState.activeEntity();
  if (!caster || !spell || !window.isCasterSpell(caster,spell) || window.isJumpBlocked(spell, caster)) return false;
  const distance = window.spellDistance(spell, caster.position, target);
  return target.x >= 0 && target.x < window.gameState.SIZE && target.y >= 0 && target.y < window.gameState.HEIGHT
    && window.gameState.terrain.get(window.gameState.keyOf(target)) !== 'void'
    // Даже без LOS ящик в самой целевой клетке остаётся недопустимым.
    && (spell.isHeal || !window.gameState.obstacles.has(window.gameState.keyOf(target)))
    && (!spell.isFireWall || target.x === caster.position.x || target.y === caster.position.y)
    && (!spell.createsWeb || window.WebLayer.isGround(window.gameState.terrain.get(window.gameState.keyOf(target))))
    && !((spell.isSummon || spell.isTeleport || spell.isWaveStep || spell.isStoneWall || spell.isRune)
      && window.gameState.isWater(window.gameState.terrain.get(window.gameState.keyOf(target))))
    && distance >= (spell.isHeal ? 0 : (spell.minRange ?? 1)) && distance <= window.effectiveSpellRange(spell, caster)
    && (!spell.isWaveStep || window.getWavePath(caster, target, spell).length > 0)
    // Aimed attacks still need sight even when they ignore obstacles (e.g. Lightning).
    && (spell.target === 'none' || spell.isWindRose || spell.isWaveStep || spell.isGlobal
      || (spell.isAOE && spell.aoeSize > 1) || !window.Fog?.obscures(caster.position, target))
    && (distance === 0 || spell.noLOS === true || (spell.isShot && window.hasSkyShotBuff(caster)) || window.checkLOS(caster.position, target));
};

// Рывок показывает всю доступную прямую; промежуточные клетки проверяются отдельно от LOS.
// entities позволяет превью и ИИ работать без знания о невидимых противниках.
window.getChargeRoute = function(caster, target, entities = window.gameState.entities) {
  const state = window.gameState;
  if (window.isRooted(caster)) return null;
  const dx = target.x - caster.position.x, dy = target.y - caster.position.y;
  if ((!dx && !dy) || (dx && dy)) return null;
  const sx = Math.sign(dx), sy = Math.sign(dy), path = [];
  for (let step = 1; step < Math.abs(dx) + Math.abs(dy); step++) {
    const point = { x: caster.position.x + sx * step, y: caster.position.y + sy * step };
    const key = state.keyOf(point);
    if (point.x < 0 || point.x >= state.SIZE || point.y < 0 || point.y >= state.HEIGHT
      || state.terrain.get(key) === 'void' || state.obstacles.has(key)
      || !Number.isFinite(state.entryCost(point, caster))
      || entities.some(unit => unit.id !== caster.id && unit.hp > 0 && state.keyOf(unit.position) === key)) {
      return { path, blocked: true };
    }
    path.push(point);
    if (window.Webs?.has(point, caster) && step < Math.abs(dx) + Math.abs(dy) - 1) return { path, blocked: true };
  }
  const end = path.at(-1) ?? caster.position;
  return { path, blocked: state.isWater(state.terrain.get(state.keyOf(end))) };
};

// Волна проходит сквозь существ и над водой. На паутине можно только завершить путь.
window.getWavePath = function(caster, target, spell) {
  const state = window.gameState;
  const dx = target.x - caster.position.x, dy = target.y - caster.position.y;
  const length = Math.abs(dx) + Math.abs(dy);
  if ((dx && dy) || !length || length > spell.range || window.isRooted(caster)) return [];
  const path = [];
  for (let i = 1; i <= length; i++) {
    const point = { x: caster.position.x + Math.sign(dx) * i, y: caster.position.y + Math.sign(dy) * i };
    const key = state.keyOf(point);
    if (state.obstacles.has(key) || (i < length && window.Webs?.has(point, caster))
      || (!state.isWater(state.terrain.get(key)) && !Number.isFinite(state.entryCost(point, caster)))) return [];
    path.push(point);
  }
  return path;
};

window.canTarget = function(target, spell) {
  if (spell?.magicSchool === 'mind') return window.Mind.canTarget(target, spell);
  if (spell?.isCyclone) {
    return window.inSpellReach(target, spell) && window.Cyclones.canPlace(target, window.gameState.activeEntity(), true);
  }
  if (spell?.isRune) {
    return window.inSpellReach(target, spell) && window.BlazingRunes.canPlace(target);
  }
  if (spell?.isStoneWall) {
    return window.inSpellReach(target, spell)
      && window.Surfaces.canPlaceWall(target, window.gameState.activeEntity(), true);
  }
  if (spell?.isFireWall) {
    const state = window.gameState, caster = state.activeEntity();
    return window.inSpellReach(target, spell)
      && window.FireWall.area(target, caster, state.entities.filter(unit => !state.isHiddenFrom(unit, caster))).length > 0;
  }
  if (spell?.isEngulf || ['gelatinous-cube', 'ifrit'].includes(spell?.summonType)) {
    const state = window.gameState, caster = state.activeEntity();
    if (!window.inSpellReach(target, spell)) return false;
    if (!spell.isEngulf) return state.canStop(target, caster, true);
    return !window.isRooted(caster) && state.entities.some(unit => unit.hp > 0
      && state.isAlly(unit) !== state.isAlly(caster) && !state.isHiddenFrom(unit, caster)
      && state.keyOf(unit.position) === state.keyOf(target));
  }
  if (spell?.id === 'armor-corrosion' || spell?.costsChill || spell?.requiresIce) {
    const state = window.gameState, caster = state.activeEntity();
    return window.inSpellReach(target, spell) && state.entities.some(unit => unit.hp > 0
      && state.isAlly(unit) !== state.isAlly(caster) && !state.isHiddenFrom(unit, caster)
      && state.keyOf(unit.position) === state.keyOf(target)
      && (!spell.requiresIce || window.Surfaces.onIce(unit))
      && (!spell.costsChill || window.shortestChill(unit)));
  }
  if (spell?.removesState || spell?.id === 'ice-armor' || spell?.id === 'fire-weapon' || spell?.isEnchantStones || spell?.id === 'static-charge') {
    const state = window.gameState, caster = state.activeEntity();
    return window.inSpellReach(target, spell) && state.entities.some(unit => unit.hp > 0
      && state.isAlly(unit) === state.isAlly(caster) && state.keyOf(unit.position) === state.keyOf(target)
      && ((spell.id !== 'fire-weapon' && !spell.isEnchantStones) || window.canEnchantWeapon(unit, spell)));
  }
  if (spell?.isWaveStep) {
    const state = window.gameState, caster = state.activeEntity();
    return window.inSpellReach(target, spell) && state.canStop(target, caster, true);
  }
  if (spell?.maneuver) return window.Maneuvers.canTarget(window.gameState.activeEntity(),spell,target);
  if (spell?.expertAction) {
    const state = window.gameState, caster = state.activeEntity();
    if (!window.inSpellReach(target, spell)) return false;
    if (spell.isRaiseShield) return state.keyOf(target) === state.keyOf(caster.position);
    const victim = state.entities.find(e => e.hp > 0 && state.keyOf(e.position) === state.keyOf(target));
    return !!victim && !state.isHiddenFrom(victim,caster) && state.isAlly(victim) !== state.isAlly(caster)
      && (spell.id !== 'backstab' || window.isExposedAttack(spell, caster, victim));
  }
  if (spell?.isCharge) {
    const caster = window.gameState.activeEntity();
    if (!caster) return false;
    const visible = window.gameState.entities.filter(unit => !window.gameState.isHiddenFrom(unit, caster));
    const route = window.getChargeRoute(caster, target, visible);
    return !!route && !route.blocked && window.inSpellReach(target, spell);
  }
  if (spell?.isTonguePull && !window.gameState.entities.some(entity => entity.hp > 0
    && window.gameState.keyOf(entity.position) === window.gameState.keyOf(target))) return false;
  if (spell?.isGlobal) {
    const caster = window.gameState.activeEntity();
    return !!caster && caster.availableSpells.includes(spell) && window.gameState.keyOf(target) === window.gameState.keyOf(caster.position);
  }
  // Доступность клетки не зависит от наличия существа: эффект
  // определяется отдельно при касте (в том числе лечение в пустоту).
  return window.inSpellReach(target, spell);
};

// Подходящая цель превью: сторона относительно кастера, без раскрытия невидимых врагов.
window.isSpellPreviewTarget = function(entity, spell, caster, center) {
  const state = window.gameState;
  if (!entity || entity.hp <= 0 || !caster || state.isHiddenFromPlayer(entity)
    || spell.isSummon || spell.isTeleport || (spell.target === 'none' && !spell.isCyclone)) return false;
  const sameTeam = state.isAlly(entity) === state.isAlly(caster);
  if ((spell.id === 'fire-weapon' || spell.isEnchantStones) && !window.canEnchantWeapon(entity, spell)) return false;
  if ((spell.target === 'ally' && !sameTeam) || (spell.target === 'enemy' && sameTeam)) return false;
  if (spell.isWindRose && Math.abs(entity.position.x - center.x) + Math.abs(entity.position.y - center.y) !== 1) return false;
  return true;
};

// Проверяем применимость эффекта, а не величину урона после защиты.
window.spellTargetReason = function(spell, caster, unit, legal, atCenter = true) {
  const state = window.gameState;
  const ally = state.isAlly(unit) === state.isAlly(caster);
  const active = id => window.hasActiveState(unit, id);
  const blocked = id => window.blocksState(unit, id, caster.id);
  if (atCenter && (spell.requiresEmptyCell || spell.isSummon || spell.isTeleport || spell.id === 'leap'))
    return 'Требуется пустая клетка';
  if (spell.target === 'ally' && !ally) return 'Требуемая цель: союзник';
  if (spell.target === 'enemy' && ally) return 'Требуемая цель: враг';
  if (spell.target === 'self' && caster !== unit) return 'Требуемая цель: заклинатель';
  if (spell.control && ally) return active(spell.control) ? null
    : spell.control === 'sleep' ? 'Цель не спит' : 'Нет Страха';
  if (spell.threshold && !ally) {
    if (spell.control && blocked(spell.control)) return 'Иммунитет';
    const reason = window.Mind.controlReason(caster, unit, spell.threshold);
    if (reason) return reason;
    if (spell.id === 'suggestion' && !legal) return 'Невозможно переместить';
  }
  if (spell.target === 'none' || spell.isWindRose) return null;
  if (spell.willTransfer && ally) return unit.maxWP ? null : 'Нет ОВ';
  if (spell.damageType === 'will' && !unit.maxWP && !active('spirit')) return 'Нет ОВ';
  if (spell.isHealHarm && ally) return active('undead') && !active('bleeding') ? 'Иммунитет' : null;
  if (spell.isWeaknessVigor && blocked(ally ? 'vigor' : 'weakness')) return 'Иммунитет';
  if (spell.removesState && !active(spell.removesState)) return 'Нет Окаменения';
  if (spell.requiresIce && !window.Surfaces.onIce(unit)) return 'Требуется Ледяная поверхность';
  if (spell.costsChill && !window.shortestChill(unit)) return 'Требуется Охлаждение';
  if ((spell.isEnchantStones || ['fire-weapon', 'ghost-touch'].includes(spell.id))
      && !window.canEnchantWeapon(unit, spell)) return 'Неподходящее оружие';
  if (spell.id === 'feeblemind' && (active('spirit') || window.isDamageImmune(unit,'mind'))) return 'Иммунитет';
  if (['silence-mark','second-wind'].includes(spell.id) && blocked(spell.id)) return 'Иммунитет';
  if (!legal) return spell.id === 'backstab' ? 'Требуется удар со спины' : 'Недопустимая цель';

  const effect = spell.stateId || (spell.appliesBurning && 'burning')
    || (spell.id === 'slashing-strike' && 'bleeding');
  const damage = spell.damageBase !== undefined || spell.damage > 0;
  if (effect && !blocked(effect)) return null;
  if (!damage) return effect ? 'Иммунитет' : null;
  // Перемещение и другие дополнительные эффекты работают независимо от урона.
  if (spell.isTonguePull || spell.isShieldBash || (spell.id === 'crushing-strike' && !window.isFrozen(unit))) return null;
  if (window.isFrozen(unit) || window.attackParts(spell, unit, caster)
    .every(part => window.immuneToPart(spell, unit, part))) return 'Иммунитет';
  return null;
};

function previewUnit(unit, spell, legal, atCenter) {
  const state = window.gameState, caster = state.activeEntity();
  const reason = window.spellTargetReason(spell, caster, unit, legal, atCenter);
  const cell = state.cells[unit.position.y * state.SIZE + unit.position.x];
  if (reason) {
    cell.classList.add('spell-invalid');
    state.highlightedCells.push(cell);
  }
  const base = spell.threshold ?? spell.fearWPThreshold;
  const required = base != null && state.isAlly(unit) !== state.isAlly(caster)
    ? 'Требуется ОВ: ' + window.Mind.limit(caster, unit, base) : '';
  if (window.altHeld && (reason || required)) {
    const badge = document.createElement('span');
    badge.className = 'effect-preview detailed-preview target-reason';
    badge.textContent = reason || required;
    cell.appendChild(badge);
    state.effectBadges.push(badge);
  }
  return !!reason;
}

window.highlightSpellRange = function(center = null) {
  window.clearHighlight();
  const spell = window.getPreparedSpell?.() ?? window.gameState.activeEntity()?.availableSpells.find(item => item.id === window.gameState.preparedSpellId);
  if (!spell) return;
  // Зелёный фон показывает дальность заклинания независимо от наличия подходящей
  // цели. Для превью области и самого каста нужна полная проверка canTarget.
  const stepping = spell.id === 'suggestion' && window.gameState.suggestionTarget;
  const inRange = !stepping && spell.abilityType === 'spell' ? window.inSpellReach : window.canTarget;
  for (let y = 0; y < window.gameState.HEIGHT; y++) for (let x = 0; x < window.gameState.SIZE; x++) {
    const point = {x,y};
    if (!inRange(point, spell) && !(spell.maneuver && window.Maneuvers.emptyInRange(window.gameState.activeEntity(),spell,point))) continue;
    const cell = window.gameState.cells[y * window.gameState.SIZE + x];
    cell.classList.add('spell-range');
    window.gameState.rangeHighlightedCells.push(cell);
  }
  if (!center) return;
  window.gameState.spellPreviewCenter = { ...center };
  const legal = window.canTarget(center, spell);
  const caster = window.gameState.activeEntity();
  const inReach = legal || (spell.maneuver
    ? window.spellDistance(spell, caster.position, center) <= spell.range
    : window.inSpellReach(center, spell));
  const state = window.gameState;
  const previewEntities = state.entities.filter(unit => unit.hp > 0 && !state.isHiddenFromPlayer(unit)
    && !state.isHiddenFrom(unit, caster));
  const centerKey = state.keyOf(center);
  if (!legal && inReach && !stepping) {
    const unit = previewEntities.find(unit => state.keyOf(unit.position) === centerKey);
    if (unit) previewUnit(unit, spell, false, true);
  }
  if (legal) {
    // Превью строится по видимым существам; настоящий каст использует полный список.
    const invalid = new Set();
    const area = window.affectedCells(center, spell, window.gameState.activeEntity(), previewEntities, window.gameState.obstacles, window.gameState.terrain, window.gameState.keyOf, window.gameState.SIZE, window.gameState.HEIGHT);
    for (const point of area) {
      const cell = window.gameState.cells[point.y * window.gameState.SIZE + point.x];
      cell.classList.add('spell-aoe');
      window.gameState.highlightedCells.push(cell);
    }
    window.drawSpellAreaOverlay(area, center);
    const keys = new Set(area.map(window.gameState.keyOf));
    for (const entity of previewEntities) {
      const key = state.keyOf(entity.position);
      if (!keys.has(key)) continue;
      // Ограничения на дальность и свободную клетку относятся только к точке каста.
      if (!stepping && previewUnit(entity, spell, true, key === centerKey)) {
        invalid.add(entity);
      } else if (window.isSpellPreviewTarget(entity, spell, caster, center)) {
        entity.svg?.classList?.add('spell-target');
      }
    }
    if (!spell.isRune) window.highlightTorchChanges?.(area, spell, window.gameState.activeEntity());
    window.showEffectPreview(area, spell, center, invalid);
  }
  if (window.altHeld && window.gameState.effectBadges.length) window.layoutDetailedPreviews();
};

window.showEffectPreview = function(area, spell, center = area[0], invalid = null) {
  if (!window.altHeld || spell.isRune || spell.isFireWall || spell.id === 'static-charge') return;
  // Бейдж нужен только для урона; дальность и зона подсвечиваются отдельно.
  if (spell.damageBase === undefined && !(spell.damage > 0)) return;
  const caster = window.gameState.activeEntity();
  const chargeRoute = spell.isCharge && caster ? window.getChargeRoute(caster, center,
    window.gameState.entities.filter(unit => !window.gameState.isHiddenFrom(unit, caster))) : null;
  const baseDamage = window.getSpellDamage(spell, caster, chargeRoute?.path.length ?? 0);
  const isNonSpell = spell.abilityType === 'ability' || spell.abilityType === 'weapon-strike';
  const mult = !spell.fixedDamage && caster && ((spell.abilityType === 'spell' && window.hasActiveState(caster, 'exhaustion'))
    || (isNonSpell && window.hasActiveState(caster, 'weakness'))) ? 0.8 : 1;
  const dmgSpell = { ...spell, damage: Math.floor(baseDamage * mult), damageMultiplier: mult, movementCells: chargeRoute?.path.length ?? 0 };
  const keys = new Set(area.map(window.gameState.keyOf));
  const primary = spell.isSparks ? window.gameState.entities.find(entity => window.gameState.keyOf(entity.position) === window.gameState.keyOf(center)) : null;
  for (const entity of window.gameState.entities) {
    if (invalid?.has(entity) || entity.hp <= 0 || window.gameState.isHiddenFromPlayer(entity) || !keys.has(window.gameState.keyOf(entity.position))) continue;
    if (spell.isTonguePull && caster && window.gameState.isAlly(entity) === window.gameState.isAlly(caster)) continue;
    if (spell.target === 'enemy' && window.gameState.isAlly(entity) === window.gameState.isAlly(caster)) continue;
    const badge = document.createElement('span');
    if (spell.willTransfer && window.gameState.isAlly(entity)) {
      badge.className = 'effect-preview heal';
      badge.textContent = '+' + Math.max(0, Math.min(entity.maxWP - entity.wp, dmgSpell.damage)) + ' ОВ';
    } else if (spell.isHealHarm && window.gameState.isAlly(entity)) {
      // Показываем только недостающее HP, включая +0 при полном здоровье.
      badge.className = 'effect-preview heal';
      badge.textContent = `+${window.spellHealAmount(entity, spell)}`;
    } else {
      // Защита учитывается как в настоящем уроне; текущий HP не ограничивает превью.
      badge.className = 'effect-preview damage';
      // Отскок — половина уже уменьшенного урона, как и в applySpellEffect.
      const previewSpell = spell.isSparks && entity !== primary ? { ...dmgSpell, damage: Math.floor(dmgSpell.damage / 2) } : dmgSpell;
      const damage = window.spellDamage(previewSpell, entity, caster);
      if (window.altHeld) {
        const hitChance = spell.isShot || spell.abilityType === 'weapon-strike' ? window.getHitChance(spell, caster, entity) : 100;
        const critChance = window.getCritChance(spell, caster, entity);
        badge.classList.add('detailed-preview');
        // Крит пока не меняет урон: показываем то же итоговое значение после защит и ES.
        const exposed = window.isExposedAttack(spell, caster, entity);
        const direction = exposed ? (window.isHelpless(entity) ? 'Беспомощность' : 'Со спины') + '\n' : '';
        badge.textContent = `${direction}Урон: ${damage} [Крит: ${damage}]
Попадание: ${hitChance}%
Крит: ${critChance}%`;
      } else badge.textContent = `-${damage}${spell.damageType === 'will' && !window.hasActiveState(entity, 'spirit') ? ' WP' : ''}`;
    }
    window.gameState.cells[entity.position.y * window.gameState.SIZE + entity.position.x].appendChild(badge);
    window.gameState.effectBadges.push(badge);
  }

};

window.layoutDetailedPreviews = function() {
  const field = window.gameState.battlefield?.getBoundingClientRect?.();
  if (!field) return;
  const placed = [];
  for (const badge of window.gameState.effectBadges) {
    if (!badge.classList.contains('detailed-preview')) continue;
    const rect = badge.getBoundingClientRect();
    const clampX = x => Math.max(field.left + 2, Math.min(x, field.right - rect.width - 2));
    const clampY = y => Math.max(field.top + 2, Math.min(y, field.bottom - rect.height - 2));
    const xs = [rect.left, ...placed.flatMap(r => [r.left - rect.width - 4, r.right + 4])].map(clampX);
    const ys = [rect.top, ...placed.flatMap(r => [r.top - rect.height - 4, r.bottom + 4])].map(clampY);
    const candidates = xs.flatMap(x => ys.map(y => ({ left: x, top: y, right: x + rect.width, bottom: y + rect.height })));
    candidates.sort((a, b) => Math.hypot(a.left - rect.left, a.top - rect.top) - Math.hypot(b.left - rect.left, b.top - rect.top));
    const position = candidates.find(r => placed.every(p => r.right + 3 <= p.left || r.left >= p.right + 3 || r.bottom + 3 <= p.top || r.top >= p.bottom + 3)) ?? candidates[0];
    badge.style.transform = `translate(${position.left - rect.left}px, ${position.top - rect.top}px)`;
    placed.push(position);
  }
};

// Обводим только открытые стороны клеток: соседние клетки не создают внутренних линий.
window.getSpellAreaPaths = function(area, size = 48) {
  const cells = new Map(area.map(point => [`${point.x},${point.y}`, point]));
  const fill = [], outline = [];
  for (const { x, y } of cells.values()) {
    const left = x * size, top = y * size, right = left + size, bottom = top + size;
    fill.push(`M${left} ${top}H${right}V${bottom}H${left}Z`);
    if (!cells.has(`${x},${y - 1}`)) outline.push(`M${left} ${top}H${right}`);
    if (!cells.has(`${x + 1},${y}`)) outline.push(`M${right} ${top}V${bottom}`);
    if (!cells.has(`${x},${y + 1}`)) outline.push(`M${right} ${bottom}H${left}`);
    if (!cells.has(`${x - 1},${y}`)) outline.push(`M${left} ${bottom}V${top}`);
  }
  return { fill: fill.join(''), outline: outline.join('') };
};

window.drawSpellAreaOverlay = function(area, center) {
  if (!area.length) return;
  const state = window.gameState;
  const size = 48;
  const paths = window.getSpellAreaPaths(area, size);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'spell-area-overlay');
  svg.setAttribute('viewBox', `0 0 ${state.SIZE * size} ${state.HEIGHT * size}`);
  svg.setAttribute('aria-hidden', 'true');
  const x = center.x * size + 6, y = center.y * size + 6, endX = x + size - 12, endY = y + size - 12;
  const marker = `M${x} ${y + 8}V${y}H${x + 8}M${endX - 8} ${y}H${endX}V${y + 8}`
    + `M${endX} ${endY - 8}V${endY}H${endX - 8}M${x + 8} ${endY}H${x}V${endY - 8}`;
  svg.innerHTML = `<path class="spell-area-fill" d="${paths.fill}"/>`
    + `<path class="spell-area-underlay" d="${paths.outline}"/>`
    + `<path class="spell-area-contour" d="${paths.outline}"/>`
    + `<path class="spell-area-marker-underlay" d="${marker}"/>`
    + `<path class="spell-area-marker" d="${marker}"/>`;
  state.aoeOverlay = svg;
  state.battlefield.appendChild(svg);
};
