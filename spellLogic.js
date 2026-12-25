// Обычный скрипт: глобальные точки входа; данные по-прежнему передаются аргументами.
// Чистая геометрия и выбор целей: все данные поля и существ передаются явно.
window.getConeCells = function(center, direction, SIZE, HEIGHT = SIZE) {
  const points = [];
  if (Math.abs(direction.x) + Math.abs(direction.y) !== 1) return points;
  for (let depth = 1; depth <= 3; depth++) {
    for (let offset = 1 - depth; offset < depth; offset++) {
      const x = center.x + direction.x * depth - direction.y * offset;
      const y = center.y + direction.y * depth + direction.x * offset;
      if (x >= 0 && x < SIZE && y >= 0 && y < HEIGHT) points.push({ x, y, depth });
    }
  }
  return points;
};

window.getBlockedConeCells = function(coneCells, direction, entities, obstacles, keyOf) {
  const blocked = new Set();
  const axis = coneCells.find(point => point.depth === 1);
  if (!axis) return blocked;
  const offsetOf = point => (point.x - axis.x) * -direction.y + (point.y - axis.y) * direction.x;
  const shadows = new Set();
  for (const point of coneCells) {
    const solid = obstacles.has(keyOf(point));
    const creature = entities.some(entity => entity.hp > 0 && !window.gameState.isInvisible(entity)
      && keyOf(entity.position) === keyOf(point));
    if (solid) blocked.add(keyOf(point)); // Ящики и стены не входят в подсветку.
    if ((!solid && !creature) || point.depth === 3) continue;
    if (point.depth === 1) {
      // Ближайшее препятствие закрывает весь конус за собой: второй и третий ряды.
      for (const behind of coneCells) {
        if (behind.depth > 1) blocked.add(keyOf(behind));
      }
      continue;
    }
    const offset = offsetOf(point);
    // Из второго ряда блокируется только соответствующий сектор третьего.
    const sector = offset === 0 ? [-1, 0, 1]
      : offset < 0 ? [-2, -1] : [1, 2];
    for (const side of sector) shadows.add(side);
  }
  for (const point of coneCells) {
    if (point.depth === 3 && shadows.has(offsetOf(point))) blocked.add(keyOf(point));
  }
  return blocked;
};

window.findSparkTargets = function(primaryTarget, radius, count, entities, caster = window.gameState.activeEntity?.()) {
  if (!primaryTarget) return [];
  // Манхэттенская дистанция, затем угол по часовой стрелке: право → вниз → лево → верх.
  // LOS для отскоков не проверяется; источник тоже может оказаться среди целей.
  // Невидимость исключает автоматический отскок, но не прямое попадание.
  return entities.filter(entity => entity.hp > 0 && entity.id !== primaryTarget.id
    && !window.gameState.isInvisible(entity) && !window.Fog?.obscures(caster?.position, entity.position))
    .map(entity => {
      const dx = entity.position.x - primaryTarget.position.x;
      const dy = entity.position.y - primaryTarget.position.y;
      return { entity, distance: Math.abs(dx) + Math.abs(dy), angle: (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2) };
    })
    .filter(candidate => candidate.distance <= radius)
    .sort((a, b) => a.distance - b.distance || a.angle - b.angle || a.entity.id.localeCompare(b.entity.id))
    .slice(0, count).map(candidate => candidate.entity);
};

window.affectedCells = function(center, spell, caster, entities, obstacles, terrain, keyOf, SIZE, HEIGHT = SIZE) {
  if (spell.isFireWall) return window.FireWall.area(center, caster, entities);
  if (spell.isWaveStep) return window.getWavePath(caster, center, spell);
  if (spell.isSparks) {
    const primary = entities.find(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(center));
    return primary ? [primary, ...findSparkTargets(primary, spell.sparkRadius, spell.sparkCount, entities, caster)].map(entity => entity.position) : [center];
  }
  if (spell.isCone) {
    if (!caster) return [];
    const direction = { x: center.x - caster.position.x, y: center.y - caster.position.y };
    const cone = getConeCells(caster.position, direction, SIZE, HEIGHT);
    const blocked = getBlockedConeCells(cone, direction, entities, obstacles, keyOf);
    return cone.filter(point => !blocked.has(keyOf(point)));
  }
  const points = [];
  if (spell.isGlobal) {
    for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < SIZE; x++) points.push({ x, y });
    return points;
  }
  const radius = Math.floor(spell.aoeSize / 2);
  if (spell.isDiamond) {
    // Ромб по манхэттенскому расстоянию. У D3 в зоне центр и четыре соседние клетки.
    for (let y = center.y - radius; y <= center.y + radius; y++) {
      for (let x = center.x - radius; x <= center.x + radius; x++) {
        if (Math.abs(x - center.x) + Math.abs(y - center.y) <= radius
          && x >= 0 && x < SIZE && y >= 0 && y < HEIGHT) points.push({ x, y });
      }
    }
    return points;
  }
  for (let y = center.y - radius; y <= center.y + radius; y++) {
    for (let x = center.x - radius; x <= center.x + radius; x++) {
      if (spell.isRing && x === center.x && y === center.y) continue;
      if (x >= 0 && x < SIZE && y >= 0 && y < HEIGHT) points.push({ x, y });
    }
  }
  if (spell.createsFog) return points.filter(p => terrain.get(keyOf(p)) !== 'void'
    && !obstacles.has(keyOf(p)) && !window.Cyclones?.covers(p));
  return spell.createsWeb ? points.filter(p => window.WebLayer.isGround(terrain.get(keyOf(p)))
    && !obstacles.has(keyOf(p)) && !window.FireWall?.remaining(keyOf(p))) : points;
};

// Shield Bash has immutable cardinal range 1; stop before every solid obstacle.
window.getShieldBashDestination = function(caster, target, entities = window.gameState.entities) {
  const state = window.gameState;
  if (window.isRooted(target) || window.hasActiveState(target, 'heavy')) return { ...target.position };
  const dx = target.position.x - caster.position.x, dy = target.position.y - caster.position.y;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return { ...target.position };
  const next = { x: target.position.x + dx, y: target.position.y + dy }, key = state.keyOf(next);
  if (next.x < 0 || next.x >= state.SIZE || next.y < 0 || next.y >= state.HEIGHT
    || state.obstacles.has(key) || state.terrain.get(key) === 'void' || state.isWater(state.terrain.get(key))
    || entities.some(unit => unit !== target && unit.hp > 0 && state.keyOf(unit.position) === key)) return { ...target.position };
  return next;
};

// Ось фиксируется по исходному положению; диагональ сдвигается на одну клетку.
window.getTonguePullDestination = function(caster, target, entities = window.gameState.entities) {
  if (window.isRooted(target) || window.hasActiveState(target, 'heavy')) return { ...target.position };
  const state = window.gameState;
  const dx = caster.position.x - target.position.x;
  const dy = caster.position.y - target.position.y;
  const diagonal = Math.abs(dx) === Math.abs(dy);
  const stepX = diagonal || Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0;
  const stepY = diagonal || Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;
  const blocked = point => {
    const key = state.keyOf(point);
    return point.x < 0 || point.x >= state.SIZE || point.y < 0 || point.y >= state.HEIGHT
      || state.obstacles.has(key) || state.terrain.get(key) === 'void' || state.isWater(state.terrain.get(key))
      || entities.some(entity => entity !== target && entity.hp > 0 && state.keyOf(entity.position) === key);
  };
  let point = { ...target.position };
  for (let step = 0; step < (diagonal ? 1 : 2); step++) {
    const next = { x: point.x + stepX, y: point.y + stepY };
    // Не перепрыгиваем через препятствия и существ, не занимаем клетку самого кастера.
    if (blocked(next)) break;
    // Диагональный шаг допускает обход одного препятствия, но не проход между двумя.
    if (diagonal && blocked({ x: next.x, y: point.y }) && blocked({ x: point.x, y: next.y })) break;
    point = next;
    if (window.Webs?.has(point, target)) break;
  }
  return point;
};

// Данные берём из общего gameState; функции эффектов, UI и анимаций — из deps.
// Только эффект: ресурсы уже оплачены в первой фазе каста.
window.applySpellEffect = function(spell, target, caster, deps, sparkTargets = null, shotHit = null) {
  const { entities, cells, SIZE, HEIGHT, keyOf, obstacles, terrain, isAlly } = window.gameState;
  if (terrain?.get(keyOf(target)) === 'void' || window.isJumpBlocked(spell, caster)) return;
  if (window.isWeaponActionBlocked(spell, caster)) return;
  // SFC has succeeded. Instant spells and projectiles that miss still count.
  if (spell.abilityType === 'spell') window.Mind?.onCast(caster, spell);
  const {
    stateTypes, applyState, applyDamage, applySpellOnEntity, hasActiveState, shotHits, playMissAnimation,
    renderPosition, findSparkTargets, affectedCells, addElementalShield,
    resolveStateSuppression, recalculateStateStats
  } = deps;
  let directTarget = entities.find(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(target));
  if (spell.isEngulf) {
    window.GelatinousCube.engulf(caster, directTarget);
    return;
  }
  if (spell.isRaiseShield) {
    applySpellOnEntity(caster, {id: spell.id, name: spell.name, icon: spell.svg, duration: 1,
      casterId: caster.id, casterName: caster.name, description: spell.effectDescription });
    return;
  }
  if (spell.expertAction && (!directTarget || isAlly(directTarget) === isAlly(caster))) return;
  if (spell.isDisarmingStrike && directTarget && isAlly(directTarget) === isAlly(caster)) return;
  const chargeRoute = spell.isCharge && caster ? window.getChargeRoute(caster, target) : null;
  if (spell.isCharge) {
    if (!chargeRoute || !directTarget) return;
    if (chargeRoute.path.length) {
      for (const point of chargeRoute.path) {
        caster.position = {...point};
        if (window.ManeuverReactions?.entered(caster)) return;
        if (caster.hp <= 0) return;
      }
      renderPosition();
    }
    if (chargeRoute.blocked) {
      window.battleLog?.blocked();
      window.playBarrierAnimation?.(cells[caster.position.y * SIZE + caster.position.x]);
      return;
    }
  }
  const recipient = window.ManeuverReactions?.intercept(caster,spell,directTarget);
  if (recipient && recipient !== directTarget) {
    directTarget = recipient;
    target = recipient.position;
    shotHit = null;
  }
  const baseDamage = window.getSpellDamage(spell, caster, chargeRoute?.path.length ?? 0);
  // Округляем штраф до защиты/ES, сохраняя исходные данные заклинания или атаки.
  const isNonSpell = spell.abilityType === 'ability' || spell.abilityType === 'weapon-strike';
  const damageMultiplier = !spell.fixedDamage && caster && ((spell.abilityType === 'spell' && hasActiveState(caster, 'exhaustion'))
    || (isNonSpell && hasActiveState(caster, 'weakness'))) ? 0.8 : 1;
  const adjustedSpell = { ...spell, damage: Math.floor((baseDamage ?? 0) * damageMultiplier),
    damageMultiplier, movementCells: chargeRoute?.path.length ?? 0 };
  // Фиксируем срок один раз до эффектов: собственный бафф INT от Часа силы его не меняет.
  const duration = window.getSpellDuration(spell, caster);
  const effectArea = affectedCells(target, spell, caster, entities, obstacles, terrain, keyOf, SIZE, HEIGHT);
  if (spell.isWaveStep && (!effectArea.length || !window.gameState.canStop(target, caster))) return;
  if (spell.id === 'cauterize') {
    applyDamage(adjustedSpell, caster, caster);
    for (let i = 0; i < spell.cleanseCount; i++) {
      const id = spell.cleanseOrder.find(id => caster.states.some(state => state.id === id
        && !state.permanent && !state.innate && !state.unremovable && state.duration > 0));
      if (!id) break;
      window.removeState(caster, id);
    }
    return;
  }
  if (spell.costsChill || spell.requiresIce || ['static-charge', 'armor-corrosion'].includes(spell.id)) {
    if (!directTarget || (isAlly(directTarget) === isAlly(caster)) !== (spell.target === 'ally')) return;
    if (spell.requiresIce && !window.Surfaces.onIce(directTarget)) return;
    if (spell.costsChill) {
      const stack = window.shortestChill(directTarget);
      if (!stack) return;
      directTarget.states = directTarget.states.filter(s => s !== stack);
      resolveStateSuppression(directTarget);
      recalculateStateStats(directTarget);
    }
    if (spell.stateId) {
      applyState(directTarget, { id: spell.stateId, duration, casterId: caster.id, casterName: caster.name });
    } else applySpellOnEntity(directTarget, {
      id: spell.id, name: spell.name, icon: spell.svg, description: spell.description,
      duration, casterId: caster.id, casterName: caster.name,
      ...(spell.charges ? { charges: spell.charges, damage: adjustedSpell.damage } : {})
    });
    window.ManeuverReactions?.counter(directTarget, caster, spell);
    return;
  }
  if (spell.createsFog) {
    window.Fog.create(effectArea, caster, duration);
    return;
  }
  if (spell.isStoneWall) {
    window.Surfaces.createWall(target, caster, duration);
    return;
  }
  if (spell.isFireWall) {
    window.FireWall.create(effectArea, caster, adjustedSpell, duration);
    return;
  }
  if (spell.isCyclone) {
    window.Cyclones.create(target, caster, adjustedSpell, duration);
    return;
  }
  if (spell.isRune) {
    window.BlazingRunes.place(target, caster, adjustedSpell);
    return;
  }
  // Real occupancy, including hidden targets, takes priority even on a miss.
  const targetsCreature = !!(spell.isShot && directTarget && spell.surfaceAction);
  if (spell.surfaceAction && !spell.createsWeb && !targetsCreature) {
    window.Surfaces?.react(spell.surfaceAction, effectArea, caster.id);
    // Occupants only experience the resulting terrain, never a direct attack.
    if (spell.surfaceOnly) return;
  }
  // На пустой клетке учитываем поверхность и факелы без броска уклонения.
  if (spell.isShot && !directTarget) {
    window.Webs?.burn(adjustedSpell, effectArea);
    window.applyTorchSpell?.(effectArea, spell, caster);
    return;
  }
  // Snapshot bash damage before spending the last point of shield durability.
  if (spell.isShieldBash) window.wearArmor(caster, [caster.Equipment.leftHand]);
  const discharge = window.consumeStaticCharge(spell, directTarget, caster);
  // Один бросок по основной цели; Искры передают уже полученный в анимации результат.
  if ((spell.isShot || spell.abilityType === 'weapon-strike') && directTarget
    && !window.isAlliedTonguePull(spell, caster, directTarget) && !(shotHit ?? shotHits(spell, caster, directTarget))) {
    // Общая точка промаха, включая готовый результат Искр: надпись появляется один раз.
    window.battleLog?.miss(caster, directTarget);
    playMissAnimation(cells[target.y * SIZE + target.x]);
    if (discharge) applyDamage(discharge, caster, directTarget);
    window.ManeuverReactions?.counter(directTarget,caster,spell);
    return;
  }
  window.applyTorchSpell?.(effectArea, spell, caster);
  if (!targetsCreature) window.Webs?.burn(adjustedSpell, effectArea);
  if (spell.magicSchool === 'mind') {
    window.Mind.apply(adjustedSpell, caster, directTarget, target, duration);
    if (spell.target !== 'none' && directTarget) window.ManeuverReactions?.counter(directTarget, caster, spell);
    return;
  }
  if (spell.isAOE && spell.damageBase !== undefined) window.Mind?.hitArea(caster, effectArea);
  if (spell.fearWPThreshold !== undefined) {
    if (directTarget && isAlly(directTarget) !== isAlly(caster)) {
      applyDamage(adjustedSpell, directTarget, caster);
      if (window.Mind.susceptible(caster, directTarget, spell.fearWPThreshold)) applyState(directTarget, {
        id: 'fear', duration, casterId: caster.id, casterName: caster.name
      });
    }
    window.ManeuverReactions?.counter(directTarget,caster,spell);
    return;
  }
  if (spell.createsWeb) {
    window.Webs.create(effectArea, caster.id, duration);
  } else if (spell.isSummon) {
    const creature = window.createCreature(spell.summonType ?? 'lake-spirit', target);
    // Призыв управляется владельцем и наследует его сторону.
    creature.isSummon = true;
    delete creature.ai;
    creature.ownerId = caster.id;
    creature.team = caster.team ?? (isAlly(caster) ? 'ally' : 'enemy');
    creature.permanentSummon = spell.permanentSummon === true;
    creature.summonDuration = creature.permanentSummon ? null : duration;
    entities.push(creature);
    window.battleLog?.summoned(caster, creature);
    window.Webs?.sync(creature);
    const gameState = window.gameState;
    const slot = document.createElement('div');
    slot.className = 'turn-slot';
    slot.classList.add('summon');
    slot.setAttribute('aria-label', creature.name);
    slot.appendChild(creature.svg.cloneNode(true));
    slot.addEventListener('contextmenu', event => {
      event.preventDefault();
      window.selectEntity(creature.id);
    });
    slot.addEventListener('mouseenter', () => {
      gameState.queueHoveredEntityId = creature.id;
      window.updatePanel();
    });
    slot.addEventListener('mouseleave', () => {
      gameState.queueHoveredEntityId = null;
      window.updatePanel();
    });
    gameState.turnSlots.set(creature.id, slot);
    window.turnQueue.addSummon(creature);
    window.enterSpellTile(creature);
    renderPosition();
    if (!creature.permanentSummon) applySpellOnEntity(creature, {
      id: 'summon-time', sourceId: 'summon-time', name: 'Время жизни',
      icon: window.SUMMON_TIME_ICON, stackable: false,
      duration, casterId: caster.id, casterName: caster.name
    });
    return;
  } else if (spell.isTeleport) {
    if (caster) {
      caster.position = { x: target.x, y: target.y };
      window.Webs?.sync(caster);
      if (spell.isJump) window.ManeuverReactions?.entered(caster);
      else window.enterSpellTile(caster);
      renderPosition(); // Мгновенное перемещение без шагов и расхода MP.
    }
  } else if (spell.isTonguePull) {
    if (directTarget && caster) {
      const landing = window.getTonguePullDestination(caster, directTarget);
      if (window.ManeuverReactions) window.ManeuverReactions.displace(directTarget,landing);
      else directTarget.position = landing;
      renderPosition();
      // Сторона определяется относительно кастера, включая умение вражеского ИИ.
      if (directTarget.hp > 0 && isAlly(directTarget) !== isAlly(caster)) applyDamage(adjustedSpell, directTarget, caster);
    }
  } else if (spell.isShieldBash) {
    if (directTarget) {
      applyDamage(adjustedSpell, directTarget, caster);
      if (directTarget.hp > 0) {
        const landing = window.getShieldBashDestination(caster, directTarget);
        if (window.ManeuverReactions) window.ManeuverReactions.displace(directTarget,landing);
        else directTarget.position = landing;
        renderPosition();
      }
    }
  } else if (spell.isPowerHour) {
    const area = new Set(affectedCells(target, spell, caster, entities, obstacles, terrain, keyOf, SIZE, HEIGHT).map(keyOf));
    for (const victim of entities) {
      if (victim.hp > 0 && isAlly(victim) && area.has(keyOf(victim.position))) {
        applySpellOnEntity(victim, {
          id: spell.id, name: spell.name, icon: spell.svg, stackable: spell.stackable,
          modifiers: { end: 3, str: 3, att: 3, int: 3, wis: 3, cha: 3, luc: 3 },
          duration, casterId: caster.id, casterName: caster.name,
          description: spell.effectDescription
        });
      }
    }
  } else if (spell.isWeaknessVigor) {
    // Общие правила иммунитета, снятия Слабости и обновления срока остаются в applyState.
    if (directTarget) applyState(directTarget, {
      id: isAlly(directTarget) ? 'vigor' : 'weakness', duration,
      casterId: caster.id, casterName: caster.name
    });
  } else if (spell.isTorchLight) {
    if (directTarget && isAlly(directTarget) === isAlly(caster)) {
      window.applyTorchLight(directTarget, duration, caster, spell.svg);
    }
  } else if (spell.id === 'fire-weapon') {
    if (!window.canEnchantWeapon(directTarget) || isAlly(directTarget) !== isAlly(caster)) return;
    const weaponFireDamage = window.weaponFireAmount(spell, caster);
    applySpellOnEntity(directTarget, {
      id: spell.id, name: spell.name, icon: spell.svg, duration, weaponFireDamage,
      casterId: caster.id, casterName: caster.name,
      description: `+${weaponFireDamage} урона огнём при попадании экипированным оружием.`
    });
  } else if (spell.isEnchantStones) {
    if (window.canEnchantWeapon(directTarget, spell) && isAlly(directTarget) === isAlly(caster)) applySpellOnEntity(directTarget, {
      id: spell.id, sourceId: spell.id, name: spell.name, icon: spell.svg, stackable: false,
      duration, casterId: caster.id, casterName: caster.name, description: spell.effectDescription,
      isEnchantStones: true, stoneDamageBonus: spell.stoneDamageBonus, stoneRangeBonus: spell.stoneRangeBonus
    });
  } else if (spell.isMpBuff) {
    if (directTarget && isAlly(directTarget)) applySpellOnEntity(directTarget, {
      id: spell.id, sourceId: spell.id, name: spell.name, icon: spell.svg, stackable: spell.stackable,
      duration, casterId: caster.id, casterName: caster.name,
      mpAmount: spell.mpAmount, description: `+${spell.mpAmount} MP`
    });
  } else if (spell.isSkyShot) {
    if (directTarget && isAlly(directTarget)) applySpellOnEntity(directTarget, {
      id: spell.id, name: spell.name, icon: spell.svg, isSkyShot: true,
      description: spell.effectDescription, duration,
      casterId: caster.id, casterName: caster.name
    });
  } else if (spell.isSparks) {
    if (directTarget) {
      // Выбираем отскоки до урона: смерть основной цели не меняет уже выбранную цепь.
      const targets = sparkTargets ?? findSparkTargets(directTarget, spell.sparkRadius, spell.sparkCount, entities, caster);
      applyDamage(adjustedSpell, directTarget, caster);
      for (const secondary of targets) {
        if (secondary.hp > 0) {
          if (window.consumeGuaranteedEvasion(spell, caster, secondary)) {
            window.battleLog?.miss(caster, secondary);
            playMissAnimation(cells[secondary.position.y * SIZE + secondary.position.x]);
          } else applyDamage({ ...adjustedSpell, damage: Math.floor(adjustedSpell.damage / 2) }, secondary, caster);
        }
      }
    }
  } else if (spell.id === 'ice-arrow') {
    if (directTarget) {
      // Сначала сопротивление → ES → HP, затем Охлаждение у выжившей цели.
      // Общая проверка попадания выше не допускает состояния при промахе.
      applyDamage(adjustedSpell, directTarget, caster);
      if (directTarget.hp > 0) applyState(directTarget, {
        id: spell.stateId, duration, casterId: caster.id, casterName: caster.name
      });
    }
  } else if (spell.isWindRose) {
    // Принудительное перемещение: не расходуем MP и не запускаем очередь шагов.
    for (const direction of [{ x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 }]) {
      const source = { x: target.x + direction.x, y: target.y + direction.y };
      const destination = { x: target.x + 2 * direction.x, y: target.y + 2 * direction.y };
      const victim = entities.find(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(source));
      // Тяжесть блокирует только толчок: обычная ходьба остаётся доступной.
      if (!victim || window.isRooted(victim) || victim.states.some(state => state.id === 'heavy' && !state.suppressed
        && (state.duration > 0 || state.permanent || state.innate)) || destination.x < 0 || destination.x >= SIZE || destination.y < 0 || destination.y >= HEIGHT
        || obstacles.has(keyOf(destination)) || terrain.get(keyOf(destination)) === 'void'
        || gameState.isWater(terrain.get(keyOf(destination)))
        || entities.some(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(destination))) continue;
      victim.position = destination;
      window.ManeuverReactions?.entered(victim);
    }
    renderPosition();
  } else if (spell.isRain) {
    // Влага действует на всех живых существ в квадрате, включая самого кастера.
    const area = new Set(effectArea.map(keyOf));
    for (const victim of entities) {
      if (victim.hp > 0 && area.has(keyOf(victim.position))) applyState(victim, {
        id: spell.stateId, duration, casterId: caster.id, casterName: caster.name
      });
    }
  } else if (spell.id === 'ice-armor') {
    if (directTarget && isAlly(directTarget) === isAlly(caster)) {
      const amount = Math.floor(spell.shieldAmount + spell.effectValuePerLvl * caster.level);
      applySpellOnEntity(directTarget, {
        id: spell.id, name: spell.name, icon: spell.svg, stackable: false,
        duration, casterId: caster.id, casterName: caster.name, chillDuration: spell.chillDuration,
        modifiers: { physical: amount, water: amount },
        description: `+${amount} к физическому сопротивлению и сопротивлению воде. Враг при попадании в ближнем бою получает Охлаждение на ${spell.chillDuration} хода.`
      });
    }
  } else if (spell.isMembrane) {
    if (directTarget && isAlly(directTarget)) {
      const esAmount = Math.floor(spell.esAmount + (spell.effectValuePerLvl ?? 0) * (caster?.level ?? 1));
      applySpellOnEntity(directTarget, {
        id: spell.id, sourceId: spell.id, name: spell.name, icon: spell.svg, stackable: spell.stackable,
        duration, casterId: caster.id, casterName: caster.name,
        esAmount, baseEsAmount: spell.esAmount, evaAmount: spell.evaAmount,
        description: `+${esAmount} ES, +${spell.evaAmount} EVA`
      });
    }
  } else if (spell.isHealHarm) {
    if (directTarget && isAlly(directTarget)) {
      window.healEntity(directTarget, window.spellHealAmount(directTarget, spell), caster);
      const last = directTarget.states.filter(state => state.id === 'bleeding' && !state.suppressed)
        .reduce((latest, state) => !latest || state.appliedOrder > latest.appliedOrder ? state : latest, null);
      directTarget.states = directTarget.states.filter(state => state !== last);
      resolveStateSuppression(directTarget);
      recalculateStateStats(directTarget);
    } else if (directTarget) {
      applyDamage(adjustedSpell, directTarget, caster);
      if (directTarget.hp > 0) applyState(directTarget, {
        id: spell.stateId, duration: spell.bleedDuration, casterId: caster.id, casterName: caster.name
      });
    }
  } else if (spell.id === 'bite') {
    if (directTarget) {
      applyDamage(adjustedSpell, directTarget, caster);
      if (directTarget.hp > 0 && Math.random() * 100 < spell.bleedChance) {
        applyState(directTarget, { id: spell.stateId, duration: spell.bleedDuration,
          casterId: caster.id, casterName: caster.name });
      }
    }
  } else if (spell.expertAction) {
    applyDamage(adjustedSpell, directTarget, caster);
    if (directTarget.hp > 0 && !window.isFrozen(directTarget)) {
      if (spell.id === 'slashing-strike') applyState(directTarget, {
        id: 'bleeding', duration, casterId: caster.id, casterName: caster.name
      });
      if (spell.id === 'crushing-strike') applySpellOnEntity(directTarget, {
        id: spell.id, name: spell.name, icon: spell.svg, description: spell.effectDescription,
        armorPenalty: spell.armorPenalty, duration, casterId: caster.id, casterName: caster.name
      });
    }
  } else if (spell.isMaimingStrike || spell.isDisarmingStrike) {
    if (directTarget) {
      applyDamage(adjustedSpell, directTarget, caster);
      if (directTarget.hp > 0 && isAlly(directTarget) !== isAlly(caster)) applyState(directTarget, {
        id: spell.stateId, duration, casterId: caster.id, casterName: caster.name
      });
    }
  } else if (spell.id === 'zombie-bite' || spell.id === 'poison-bite' || spell.id === 'ooze-strike' || spell.id === 'assassin-crossbow-shot') {
    if (directTarget) {
      applyDamage(adjustedSpell, directTarget, caster);
      if (directTarget.hp > 0) applyState(directTarget, {
        id: spell.stateId, duration, casterId: caster.id, casterName: caster.name
      });
    }
  } else if (spell.removesState) {
    if (directTarget && isAlly(directTarget) === isAlly(caster)) {
      window.removeState(directTarget, spell.removesState);
      if (!directTarget.states.some(s => s.id === spell.removesState)) {
        directTarget.appliedEffects = directTarget.appliedEffects.filter(e => e.stateId !== spell.removesState);
      }
    }
  } else if (spell.stateId && !spell.appliesAreaState) {
    const recipient = entities.find(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(target)
      && (spell.target !== 'ally' || isAlly(entity) === isAlly(caster)) && (spell.target !== 'enemy' || isAlly(entity) !== isAlly(caster)));
    if (recipient) applySpellOnEntity(recipient, {
      id: spell.id, sourceId: spell.id, name: spell.name, icon: spell.svg,
      description: stateTypes.get(spell.stateId).name,
      duration, casterId: caster.id, casterName: caster.name,
      stateId: spell.stateId, stackable: spell.stackable
    });
  } else if (spell.isElementalShield) {
    const ally = entities.find(entity => entity.hp > 0 && isAlly(entity) === isAlly(caster)
      && keyOf(entity.position) === keyOf(target));
    if (ally) addElementalShield(ally, spell, caster, duration);
  } else {
    const area = new Set(effectArea.map(keyOf));
    for (const victim of entities) {
      if (victim.hp > 0 && area.has(keyOf(victim.position)) && (spell.isAOE || victim.id !== caster.id)
        && (spell.target !== 'enemy' || isAlly(victim) !== isAlly(caster))) {
        if (victim !== directTarget && window.consumeGuaranteedEvasion(spell, caster, victim)) {
          window.battleLog?.miss(caster, victim);
          playMissAnimation(cells[victim.position.y * SIZE + victim.position.x]);
          continue;
        }
        applyDamage(adjustedSpell, victim, caster);
        if (spell.appliesAreaState && victim.hp > 0) applyState(victim, {
          id: spell.stateId, duration, casterId: caster.id, casterName: caster.name
        });
        // Горение использует общий срок заклинания (например, у Огненного куба).
        if (spell.appliesBurning && victim.hp > 0) applyState(victim, {
          id: 'burning', duration, casterId: caster.id, casterName: caster.name
        });
      }
    }
    if (spell.isWaveStep) {
      caster.position = { ...target };
      window.ManeuverReactions.entered(caster);
      renderPosition();
    }
  }
  if (discharge && caster.hp > 0) applyDamage(discharge, caster, directTarget);
  if (!spell.isRing) window.ManeuverReactions?.counter(directTarget,caster,spell);
};

// Каждый id имеет явный обработчик; обработчики только запускают анимацию и завершают каст.
const spellAnimationHandlers = {
  engulf: ctx => window.GelatinousCube.roll(ctx.caster, ctx.caster.position, ctx.target, ctx.finishCast),
  'sword-strike': ctx => {
    window.playSwordStrikeAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 400);
  },
  'skeleton-sword-strike': ctx => {
    if (window.playCreatureAttack?.(ctx.caster, ctx.target, ctx.finishCast)) return;
    window.playSwordStrikeAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 400);
  },
  'dwarf-hammer': ctx => spellAnimationHandlers['skeleton-sword-strike'](ctx),
  'ooze-strike': ctx => spellAnimationHandlers['skeleton-sword-strike'](ctx),
  'thorvald-hammer': ctx => spellAnimationHandlers['skeleton-sword-strike'](ctx),
  'assassin-dagger-strike': ctx => spellAnimationHandlers['skeleton-sword-strike'](ctx),
  'assassin-crossbow-shot': ctx => {
    if (window.playCreatureCrossbowShot?.(ctx.caster, ctx.target, ctx.applyEffect, ctx.finishCast, ctx.spell)) return;
    ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'arrow',
      () => ctx.setTimeout(ctx.finishCast, 0), ctx.spell);
  },
  'torch': ctx => ctx.setTimeout(ctx.finishCast, 0),
  'terrifying-gaze': ctx => {
    ctx.setTimeout(ctx.applyEffect, 480);
    if (!window.playCreatureAttack?.(ctx.caster, ctx.target, ctx.finishCast, 'gaze')) ctx.setTimeout(ctx.finishCast, 960);
  },
  'spectral-strike': ctx => {
    if (window.playCreatureProjectileCast?.(ctx.caster, ctx.target, ctx.finishCast)) return;
    const release = () => {
      ctx.deps.playSpectralStrikeAnimation(ctx.targetCell, ctx.spell);
      ctx.setTimeout(ctx.finishCast, 500);
    };
    if (!window.playCreatureAttack?.(ctx.caster, ctx.target, release, 'cast')) release();
  },
  'turn-invisible': ctx => {
    if (window.playCreatureDisappear?.(ctx.caster, ctx.finishCast)) return;
    const release = () => {
      ctx.deps.playStateAnimation(ctx.targetCell, ctx.spell.stateId);
      ctx.setTimeout(ctx.finishCast, 500);
    };
    if (!window.playCreatureAttack?.(ctx.caster, ctx.target, release, 'cast')) release();
  },
  'tongue-pull': ctx => {
    const animated = window.playCreatureAttack?.(ctx.caster, ctx.target, ctx.finishCast, 'tongue');
    ctx.deps.playTonguePullAnimation(ctx.fromCell, ctx.targetCell, animated ? {
      caster: ctx.caster, duration: window.CREATURE_TEMPLATES[ctx.caster.type].appearance.animations.tongueDuration
    } : undefined);
    if (!animated) ctx.setTimeout(ctx.finishCast, 500);
  },
  'power-hour': ctx => {
    const { entities, obstacles, terrain, keyOf, SIZE, HEIGHT, cells, isAlly } = window.gameState;
    const area = new Set(ctx.deps.affectedCells(ctx.target, ctx.spell, ctx.caster,
      entities, obstacles, terrain, keyOf, SIZE, HEIGHT).map(keyOf));
    for (const victim of entities) {
      if (victim.hp > 0 && isAlly(victim) && area.has(keyOf(victim.position))) {
        ctx.deps.playPowerHourAnimation(cells[victim.position.y * SIZE + victim.position.x]);
      }
    }
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'apply-old-age': ctx => {
    ctx.deps.playOldAgeAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'charge': ctx => {
    const route = window.getChargeRoute(ctx.caster, ctx.target);
    const point = route?.path.at(-1) ?? ctx.caster.position;
    ctx.deps.playChargeAnimation?.(ctx.caster, ctx.fromCell,
      window.gameState.cells[point.y * window.gameState.SIZE + point.x]);
    ctx.setTimeout(() => {
      if (route && !route.blocked) ctx.deps.playBiteAnimation(ctx.targetCell);
      ctx.finishCast();
    }, 300);
  },
  'jump': ctx => {
    if (window.playCreatureJump?.(ctx.caster, ctx.target, ctx.finishCast)) return;
    ctx.deps.playJumpAnimation?.(ctx.caster, ctx.fromCell, ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 350);
  },
  'teleport': ctx => {
    ctx.deps.playTeleportAnimation(ctx.fromCell);
    ctx.deps.playTeleportAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'sprint': ctx => {
    ctx.deps.playSprintAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'fire-shot': ctx => {
    ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'fire', () => ctx.setTimeout(ctx.finishCast, 0));
  },
  'sling-shot': ctx => {
    ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'sling-stone', () => ctx.setTimeout(ctx.finishCast, 0));
  },
  'enchant-stones': ctx => {
    ctx.deps.playSkyShotAnimation(ctx.targetCell, ctx.spell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'bow-shot': ctx => {
    ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'arrow', () => ctx.setTimeout(ctx.finishCast, 0));
  },
  'water-shot': ctx => {
    ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'water', () => ctx.setTimeout(ctx.finishCast, 0), ctx.spell);
  },
  'maiming-strike': ctx => {
    ctx.deps.playBiteAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'poison-bite': ctx => {
    if (window.playCreatureAttack?.(ctx.caster, ctx.target, () => {
      ctx.deps.playBiteAnimation(ctx.targetCell); ctx.finishCast();
    })) return;
    ctx.deps.playBiteAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'ghostly-grasp': ctx => {
    let finished = false;
    const finish = () => { if (!finished) { finished = true; ctx.finishCast(); } };
    ctx.setTimeout(ctx.applyEffect, 400);
    window.playCreatureAttack?.(ctx.caster, ctx.target, finish);
    // Reflection/death may cancel the visual before its callback runs.
    ctx.setTimeout(finish, 800);
  },
  'vampire-bite': ctx => {
    let finished = false;
    const finish = () => { if (!finished) { finished = true; ctx.finishCast(); } };
    ctx.setTimeout(() => { ctx.deps.playBiteAnimation(ctx.targetCell); ctx.applyEffect(); }, 400);
    window.playCreatureAttack?.(ctx.caster, ctx.target, finish);
    // Also release the cast lock if reflection kills the caster at impact.
    ctx.setTimeout(finish, 800);
  },
  'zombie-bite': ctx => spellAnimationHandlers.bite(ctx),
  'bite': ctx => {
    if (window.playCreatureAttack?.(ctx.caster, ctx.target, () => {
      ctx.deps.playBiteAnimation(ctx.targetCell); ctx.finishCast();
    })) return;
    ctx.deps.playBiteAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'daggers-strike': ctx => {
    if (window.playCreatureAttack?.(ctx.caster, ctx.target, () => {
      ctx.deps.playBiteAnimation(ctx.targetCell); ctx.finishCast();
    })) return;
    ctx.deps.playBiteAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'axe-strike': ctx => {
    if (window.playCreatureAttack?.(ctx.caster, ctx.target, () => {
      ctx.deps.playBiteAnimation(ctx.targetCell); ctx.finishCast();
    })) return;
    ctx.deps.playBiteAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'axe-throw': ctx => {
    if (window.playCreatureAxeThrow?.(ctx.caster, ctx.target, ctx.applyEffect, ctx.finishCast)) return;
    ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'rock',
      () => ctx.setTimeout(ctx.finishCast, 0), ctx.spell);
  },
  'boulder-smash': ctx => {
    if (window.playCreatureAttack?.(ctx.caster, ctx.target, () => {
      ctx.deps.playBiteAnimation(ctx.targetCell); ctx.finishCast();
    })) return;
    ctx.deps.playBiteAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'boulder-throw': ctx => {
    const release = () => ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'rock',
      () => ctx.setTimeout(ctx.finishCast, 0), ctx.spell);
    if (!window.playCreatureAttack?.(ctx.caster, ctx.target, release, 'throw')) release();
  },
  'stone-to-flesh': ctx => window.playElementalCast(ctx),
  'geyser': ctx => window.playElementalCast(ctx),
  'lightning-bolt': ctx => window.playElementalCast(ctx),
  'clay-ball': ctx => window.playElementalCast(ctx),
  'turn-to-mud': ctx => window.playElementalCast(ctx),
  'frost-ring': ctx => window.playElementalCast(ctx),
  'wave-step': ctx => window.playElementalCast(ctx),
  'ice-arrow': ctx => {
    ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'ice', () => ctx.setTimeout(ctx.finishCast, 0));
  },
  'sparks': ctx => {
    const { cells, SIZE } = window.gameState;
    const { playSparksAnimation, shotHits } = ctx.deps;
    const sparkCells = ctx.sparkTargets.map(entity => cells[entity.position.y * SIZE + entity.position.x]);
    playSparksAnimation(ctx.fromCell, ctx.targetCell, sparkCells, () => ctx.setTimeout(ctx.finishCast, 0), () => {
      if (!ctx.primaryTarget) return false;
      // Один результат живёт в контексте и затем читается finishCast, без повторного броска.
      ctx.shotHit = shotHits(ctx.spell, ctx.caster, ctx.primaryTarget);
      return ctx.shotHit;
    });
  },
  'weakness-vigor': ctx => {
    const { entities, keyOf, isAlly } = window.gameState;
    const { playWeaknessVigorAnimation } = ctx.deps;
    const recipient = entities.find(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(ctx.target));
    playWeaknessVigorAnimation(ctx.targetCell, isAlly(recipient));
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'fire-cube': ctx => {
    ctx.deps.playProjectileAnimation(ctx.fromCell, ctx.targetCell, 'fire-cube', () => {
      ctx.deps.playCubeExplosion(ctx.targetCell, ctx.spell);
      // Отсчёт после прибытия: сохраняем снаряд 350 мс + взрыв 400 мс.
      ctx.setTimeout(ctx.finishCast, 400);
    });
  },
  'heal-harm': ctx => {
    const { entities, keyOf, isAlly } = window.gameState;
    const target = entities.find(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(ctx.target));
    ctx.deps.playHealHarmAnimation(ctx.targetCell, target, isAlly(target) ? 'ally' : 'enemy');
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'light-flash': ctx => {
    ctx.deps.playLightFlashAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 400);
  },
  'weightlessness': ctx => spellAnimationHandlers.haste(ctx),
  'haste': ctx => {
    ctx.deps.playStateAnimation(ctx.targetCell, ctx.spell.stateId);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'slow': ctx => {
    ctx.deps.playStateAnimation(ctx.targetCell, ctx.spell.stateId);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'deep-freeze': ctx => {
    ctx.deps.playStateAnimation(ctx.targetCell, ctx.spell.stateId);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'liquid-membrane': ctx => {
    ctx.deps.playMembraneAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'rain': ctx => {
    ctx.deps.playRainAnimation(ctx.target, ctx.spell);
    ctx.setTimeout(ctx.finishCast, 900);
  },
  'wind-rose': ctx => {
    ctx.deps.playWindRoseAnimation(ctx.targetCell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'dead-weight': ctx => {
    ctx.deps.playStateAnimation(ctx.targetCell, ctx.spell.stateId);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'burning-hands': ctx => {
    ctx.deps.playBurningHandsAnimation(ctx.fromCell, {
      x: ctx.target.x - ctx.caster.position.x, y: ctx.target.y - ctx.caster.position.y
    });
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'reckless': ctx => {
    ctx.deps.playStateAnimation(ctx.targetCell, ctx.spell.stateId);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'sky-shot': ctx => {
    ctx.deps.playSkyShotAnimation(ctx.targetCell, ctx.spell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'armageddon': ctx => {
    ctx.deps.playArmageddonAnimation();
    ctx.setTimeout(ctx.finishCast, 900);
  },
  'fire-shield': ctx => {
    ctx.deps.playElementalShieldAnimation(ctx.targetCell, ctx.spell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'water-shield': ctx => {
    ctx.deps.playElementalShieldAnimation(ctx.targetCell, ctx.spell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'earth-shield': ctx => {
    ctx.deps.playElementalShieldAnimation(ctx.targetCell, ctx.spell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'air-shield': ctx => {
    ctx.deps.playElementalShieldAnimation(ctx.targetCell, ctx.spell);
    ctx.setTimeout(ctx.finishCast, 500);
  },
  'fire-weapon': ctx => spellAnimationHandlers['fire-shield'](ctx),
  'cauterize': ctx => spellAnimationHandlers['fire-shield'](ctx),
  'static-charge': ctx => spellAnimationHandlers['air-shield'](ctx),
  'armor-corrosion': ctx => spellAnimationHandlers['earth-shield'](ctx),
  'frozen-ground': ctx => spellAnimationHandlers['water-shield'](ctx),
  'icing': ctx => spellAnimationHandlers['water-shield'](ctx),
  'ice-armor': ctx => spellAnimationHandlers['water-shield'](ctx),
  'stone-skin': ctx => {
    ctx.deps.playElementalShieldAnimation(ctx.targetCell, ctx.spell);
    ctx.setTimeout(ctx.finishCast, 500);
  }
};

// Общий учёт оплаченных заклинаний игрока и ИИ, включая провалы.
window.recordSpellAttempt = function(spell, caster, deps) {
  if(spell.consumableCast)return;
  if (spell.abilityType === 'spell' && (caster.spellCastCount ?? 0) < caster.maxSpellCasts) {
    caster.spellCastCount = Math.min(caster.maxSpellCasts, (caster.spellCastCount ?? 0)
      + (window.Maneuvers?.fatigue(caster,spell) ?? 1));
    if (caster.spellCastCount >= caster.maxSpellCasts && !caster.states?.some(state => state.id === 'exhaustion' && state.permanent)) {
      deps.applyState(caster, {
        id: 'exhaustion', duration: 0, permanent: true,
        casterId: caster.id, casterName: caster.name
      });
    }
  }
};

// Общий учёт оплаченных попыток атаки игрока и ИИ, включая промахи.
window.recordHitAttempt = function(spell, caster, deps) {
  if(spell.consumableCast)return;
  if ((spell.abilityType === 'ability' || spell.abilityType === 'weapon-strike')
    && (caster.hitCount ?? 0) < caster.maxHitCount) {
    caster.hitCount = Math.min(caster.maxHitCount, (caster.hitCount ?? 0)
      + (window.Maneuvers?.fatigue(caster,spell) ?? 1));
    if (caster.hitCount >= caster.maxHitCount && !caster.states?.some(state => state.id === 'weakness' && state.permanent)) {
      deps.applyState(caster, {
        id: 'weakness', duration: 0, permanent: true,
        casterId: caster.id, casterName: caster.name
      });
    }
  }
};

window.castSpell = function(targetCell, deps) {
  const gameState = window.gameState;
  const battleVersion = gameState.battleVersion;
  const { entities, cells, SIZE, keyOf, activeEntity, isAlly } = gameState;
  const {
    canPrepareSpell, canTarget,
    findSparkTargets, applySpellEffect, updatePanel, removeDefeatedEntities,
    cancelSpell, getEffectiveStat, hasActiveState, applyState, playFailureAnimation, setTimeout, queueMicrotask
  } = deps;
  if (gameState.isCasting) return false;
  let target = { x: Number(targetCell.dataset.x), y: Number(targetCell.dataset.y) };
  const caster = activeEntity();
  let spell = window.getPreparedSpell?.(caster) ?? caster?.availableSpells.find(item => item.id === gameState.preparedSpellId);
  if (spell?.maneuver) return window.Maneuvers.use(spell,target);
  if (!canPrepareSpell(spell) || !canTarget(target, spell)) return false;
  if (spell.id === 'suggestion') {
    if (!gameState.suggestionTarget) {
      gameState.suggestionTarget = window.Mind.at(target);
      window.highlightSpellRange();
      return true;
    }
    // Preserve the actual target for facing, logging, reactions and resistance checks.
    target = { ...gameState.suggestionTarget.position, destination: target };
  }
  // Единое правило: новые заклинания с требованием пустой клетки помечаются requiresEmptyCell.
  const requiresEmptyCell = spell.requiresEmptyCell || spell.isSummon || spell.isTeleport;
  const occupant = requiresEmptyCell && entities.find(entity => entity.hp > 0
    && keyOf(entity.position) === keyOf(target));
  const hiddenObstacle = occupant && gameState.isHiddenFrom(occupant, caster);
  // Видимую занятую клетку отклоняем до оплаты; скрытое препятствие обнаруживается только при касте.
  if (occupant && !hiddenObstacle) return false;
  // Лечение и защита требуют живого союзника до оплаты.
  if ((spell.isElementalShield || spell.isMembrane || spell.isSkyShot || spell.isMpBuff) && !entities.some(entity => entity.hp > 0 && isAlly(entity)
    && keyOf(entity.position) === keyOf(target))) return false;
  if (spell.stateId && !spell.canCastOnAnyCell && !spell.isRain && !spell.isShot && !window.isTorchSpellTarget?.(target, spell, caster) && !entities.some(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(target)
    && (spell.target !== 'ally' || isAlly(entity)) && (spell.target !== 'enemy' || !isAlly(entity)))) return false;
  if (spell.target === 'enemy' && !spell.canCastOnAnyCell && !window.isTorchSpellTarget?.(target, spell, caster) && !entities.some(entity => entity.hp > 0 && !isAlly(entity)
    && keyOf(entity.position) === keyOf(target))) return false;
  if (spell.isWeaknessVigor && !entities.some(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(target))) return false;
  // Отдельный бросок до оплаты: при SFC = 0 последовательность бросков выстрелов не меняется.
  const sfc = getEffectiveStat(caster, 'sfc');
  const missingChargeTarget = spell.isCharge && !entities.some(entity => entity.hp > 0
    && keyOf(entity.position) === keyOf(target));
  const failed = missingChargeTarget || hiddenObstacle || (spell.abilityType === 'spell' && sfc > 0 && Math.random() * 100 < sfc);
  const primaryTarget = spell.isSparks ? entities.find(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(target)) : null;
  // Этот же снимок целей используется для анимации и последующего урона.
  const sparkTargets = spell.isSparks ? findSparkTargets(primaryTarget, spell.sparkRadius, spell.sparkCount, entities, caster) : null;
  const fromCell = cells[caster.position.y * SIZE + caster.position.x];

  window.facePoint(caster, target);
  // Фаза 1: фиксируем цель и оплачиваем попытку каста независимо от результата SFC.
  const cost = window.Maneuvers?.actionCost(caster,spell) ?? spell.apCost;
  caster.ap -= cost;
  if (cost > 0 && caster.tactics) caster.tactics.spentAP = true;
  if(spell.consumableCast){
    caster.consumables[gameState.pendingConsumable.slot]=null;
    gameState.pendingConsumable=null;
  }
  window.battleLog?.cast(caster, spell, spell.isRing || spell.isFireWall || spell.surfaceOnly ? null : entities.find(entity => entity.hp > 0 && keyOf(entity.position) === keyOf(target)));
  // Считаем оплаченные заклинания до лимита, включая провалы SFC; способности не учитываем.
  window.recordSpellAttempt(spell, caster, deps);
  spell.usesThisTurn++;
  if (spell.maxUsesPerBattle !== undefined && !(spell.isRune && failed)) spell.usesTotal++;
  spell.cooldown = spell.maxCooldown;
  window.recordHitAttempt(spell, caster, deps);
  spell = window.Maneuvers?.spend(caster,spell) ?? spell;
  // Расходуем бафф после проверки цели и оплаты, даже при промахе или провале SFC.
  // Срок и смерть источника обслуживаются общим механизмом spellsOnMe.
  if (spell.isShot) caster.appliedEffects = caster.appliedEffects.filter(effect => !effect.isSkyShot);
  if (failed) {
    window.battleLog?.failure(caster, spell);
    // Оплата общая с успешным кастом; провал не запускает эффект, уклонение и блокировку действий.
    playFailureAnimation(targetCell);
    cancelSpell();
    return true;
  }
  gameState.isCasting = true;
  cancelSpell(); // Также очищает превью и обновляет disabled у кнопок.

  let effectApplied = false;
  const ctx = { spell, target, caster, targetCell, fromCell, sparkTargets, primaryTarget,
    shotHit: null, applyEffect: applyCastEffect, finishCast, deps,
    // Обёртка сохраняет обычный вызов браузерного таймера без привязки this к ctx.
    setTimeout: (callback, delay) => setTimeout(() => {
      if (battleVersion === gameState.battleVersion) callback();
    }, delay) };

  function applyCastEffect() {
    if (battleVersion !== gameState.battleVersion || effectApplied) return;
    effectApplied = true;
    // A projectile can hit while its caster is still recovering the weapon.
    applySpellEffect(spell, target, caster, deps, sparkTargets, ctx.shotHit);
    removeDefeatedEntities();
    queueMicrotask(updatePanel);
  }

  function finishCast() {
    if (battleVersion !== gameState.battleVersion) return;
    applyCastEffect();
    // Обновление UI выполнится сразу после callback, уже со снятой блокировкой.
    queueMicrotask(updatePanel);
    gameState.isCasting = false;
    // Ледяная броня может заморозить самого атакующего прямо в его ход.
    if (caster.hp > 0 && activeEntity() === caster && window.isFrozen(caster)) window.endTurn();
  }

  const handler = spellAnimationHandlers[spell.id];
  if (handler) {
    if (caster.type === 'dwarf-mage' && spell.magicSchool === 'earth'
      && window.playCreatureAttack?.(caster, target, () => handler(ctx))) return true;
    handler(ctx);
  } else if (spell.magicSchool === 'mind') {
    const flash = document.createElement('span');
    flash.className = 'mind-flash';
    flash.innerHTML = spell.svg;
    targetCell.append(flash);
    setTimeout(() => { flash.remove(); finishCast(); }, 320);
  } else if (spell.isRaiseShield || spell.createsFog || spell.createsWeb || spell.isRune || spell.isFireWall || spell.isStoneWall || spell.isCyclone) {
    setTimeout(finishCast, 0);
  } else if (spell.consumableCast) {
    spellAnimationHandlers['fire-cube'](ctx);
  } else if (spell.equipmentAnimation) {
    if (spell.equipmentAnimation === 'melee') {
      deps.playBiteAnimation(targetCell);setTimeout(finishCast,500);
    } else deps.playProjectileAnimation(fromCell,targetCell,spell.equipmentAnimation,()=>setTimeout(finishCast,0),spell);
  } else if (spell.isSummon) {
    // До реализации анимации призыва завершаем оплаченный каст без снаряда.
    setTimeout(finishCast, 0);
  } else {
    // Защитный fallback для ещё не зарегистрированного заклинания.
    deps.playProjectileAnimation(fromCell, targetCell, 'fire', () => setTimeout(finishCast, 0));
  }
  return true;
};
