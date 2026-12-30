// Состояния, защиты и урон. Обычный скрипт с глобальными точками входа window.*.
// Данные читаются из window.gameState; UI обновляется только при вызове функций,
// через window.updatePanel?.(), после инициализации основного скрипта.

// Сторона задаётся картой; призывы сохраняют прежнюю принадлежность союзникам.
// При отдельной загрузке боевого модуля устанавливаем ту же проверку.
window.gameState.isAlly ??= entity => entity.isSummon === true || entity.team === 'ally'
  || (entity.team === undefined && ['wizard', 'monk', 'warrior', 'archer', 'halfling', 'druid'].includes(entity.type));

// Состояния: наложение, подавление, пересчёт характеристик и сроки источника.
window.hasActiveState = function(entity, id) {
  if (id === 'surrounded') return window.isSurrounded(entity);
  if (entity.tactics?.mode === 'limit' && (id === 'weakness' || id === 'exhaustion')) return false;
  return entity.states.some(state => state.id === id && !state.suppressed
    && (state.duration > 0 || state.permanent || state.innate));
};

// Пороги заменяют друг друга. Отдельные таймеры остаются у исходных состояний.
const chillTiers = [
  { count: 0, ap: 0, mp: 0, extra: 0 },
  { count: 2, ap: 1, mp: 0, extra: 0 },
  { count: 4, ap: 1, mp: 1, extra: 0 },
  { count: 6, ap: 2, mp: 1, extra: 0 },
  { count: 8, ap: 2, mp: 1, extra: 1 }
];
const activeChill = s => s.id === 'chill' && !s.suppressed && (s.duration > 0 || s.permanent || s.innate);
window.chillTierForCount = count => chillTiers[Math.min(Math.floor(count / 2), chillTiers.length - 1)];
window.chillTier = function(states = []) {
  const count = states.reduce((n, s) => n + Number(activeChill(s)), 0);
  return window.chillTierForCount(count);
};
window.shortestChill = entity => entity.states.reduce((best, s) =>
  activeChill(s) && !s.innate && !s.permanent && !s.unremovable
    && (!best || s.duration < best.duration) ? s : best, null);

const activeIcing = effect => effect.id === 'icing' && effect.duration > 0 && !effect.suppressed;
window.coldActionCost = function(entity, cost, attack = null) {
  const icing = attack?.abilityType === 'weapon-strike' && entity?.appliedEffects?.some(activeIcing);
  return cost + (cost > 0 ? window.chillTier(entity?.states).extra : 0) + (icing ? 1 : 0);
};

window.recalculateStateStats = function(entity) {
  const chill = window.chillTier(entity.states);
  // Heavy can suppress or restore flight while the unit is still on a web.
  if (window.gameState.entities.includes(entity)) {
    window.Webs?.sync(entity);
    window.Surfaces?.syncIcebound(entity);
  }
  const oldMaxAP = entity.maxAP;
  entity.maxAP = entity.type === 'gelatinous-cube' ? 0 : Math.max(1, entity.baseAP - chill.ap + entity.states.filter(state => !state.suppressed)
    .reduce((sum, state) => sum + (state.apBonus ?? 0), 0)
    + Math.floor(window.getEffectiveStat(entity, 'wis') / 20) + window.getEquipmentBonus(entity,'maxAP'));
  // Изменяется именно остаток AP: потраченные действия не возвращаем; долг AP допустим.
  entity.ap += entity.maxAP - oldMaxAP;
  const oldMaxMP = entity.maxMP;
  const tempMpBonus = (entity.mpBonuses ?? []).filter(bonus => bonus.turnsLeft > 0)
    .reduce((sum, bonus) => sum + bonus.amount, 0);
  entity.maxMP = entity.baseMP - chill.mp + entity.states.filter(state => !state.suppressed)
    .reduce((sum, state) => sum + state.mpBonus, 0) + tempMpBonus
    + Math.floor(Math.max(0, window.getEffectiveStat(entity, 'end')) / 20) + window.getEquipmentBonus(entity,'mp') + window.getEquipmentBonus(entity,'maxMP');
  entity.ini = entity.baseINI + entity.states.filter(state => !state.suppressed).reduce((sum, state) => sum + state.initiativeBonus, 0);
  // ОП и их максимум не ограничены снизу; сохраняем уже потраченные очки.
  // Перекрытие Скорости Медлительностью, например, даёт сразу -4 MP.
  const delta = entity.maxMP - oldMaxMP;
  if (delta !== 0) {
    const adjusted = Math.min(entity.maxMP, entity.mp + delta);
    entity.mp = adjusted;
  }
  const oldMaxHP = entity.maxHP;
  const previousLimit = entity.maxHitCount;
  entity.maxHitCount = Math.max(1, (window.BASE_HIT_COUNT ?? 10) + window.getEffectiveStat(entity, 'end'));
  // An END change can move existing fatigue across the threshold in either direction.
  if (previousLimit !== entity.maxHitCount && entity.hitCount > 0) {
    const fatigue = s => s.id === 'weakness' && s.permanent && !s.innate && s.casterId === entity.id;
    if (entity.hitCount >= entity.maxHitCount && !entity.states.some(fatigue)) {
      window.applyState(entity, { id: 'weakness', duration: 0, permanent: true,
        casterId: entity.id, casterName: entity.name });
    } else if (entity.hitCount < entity.maxHitCount && entity.states.some(fatigue)) {
      entity.states = entity.states.filter(s => !fatigue(s));
      resolveStateSuppression(entity);
    }
  }
  entity.maxHP = Math.floor(entity.baseHP + entity.hpPerLevel * entity.level + window.getEquipmentBonus(entity,'maxHP'));
  const hpDelta = entity.maxHP - oldMaxHP;
  // Сохраняем полученные ранения; снятие дебаффа не оживляет погибшее существо.
  if (hpDelta !== 0 && entity.hp > 0) {
    entity.hp = Math.max(0, entity.hp + hpDelta);
  }
  if (hasActiveState(entity, 'spirit')) {
    entity.wp = entity.maxWP = 0;
    return;
  }
  const oldMaxWP = entity.maxWP;
  entity.maxWP = Math.floor(entity.baseWP + entity.wpPerLevel * entity.level + window.getEquipmentBonus(entity,'maxWP'));
  const wpDelta = entity.maxWP - oldMaxWP;
  // Сохраняем потраченный WP; долг ресурса допустим и не означает смерть.
  if (wpDelta !== 0) entity.wp += wpDelta;
};

window.resolveStateSuppression = function(entity) {
  // При взаимном overrides побеждает последнее успешно наложенное состояние.
  // Одностороннее overrides имеет приоритет независимо от времени наложения.
  let pending = [...entity.states].sort((a, b) => b.appliedOrder - a.appliedOrder);
  for (const state of pending) state.suppressed = true;
  while (pending.length) {
    const winner = pending.find(candidate => !pending.some(other => other !== candidate
      && other.overrides.includes(candidate.id)
      && (!candidate.overrides.includes(other.id) || other.appliedOrder > candidate.appliedOrder))) ?? pending[0];
    winner.suppressed = false;
    // Подавленные остаются в entity.states, но сами ничего не подавляют.
    pending = pending.filter(state => state !== winner && !winner.overrides.includes(state.id));
  }
};

// Неснимаемая Тяжесть блокирует и состояние, и значок наложенного заклинания.
function blocksWeightlessness(entity) {
  return entity.states.some(state => state.id === 'heavy' && state.unremovable);
}

function removeLatestStack(entity, stateId) {
  const latest = entity.states.filter(state => state.id === stateId && !state.unremovable && !state.permanent && !state.innate)
    .reduce((last, state) => !last || state.appliedOrder > last.appliedOrder ? state : last, null);
  entity.states = entity.states.filter(state => state !== latest);
}

const mindStates = new Set(['fear', 'sleep', 'paralysis', 'silence-mark', 'silence']);
window.blocksState = function(entity, id, casterId) {
  if (hasActiveState(entity, 'spirit') && (!casterId || casterId !== entity.id)) return true;
  if (id === 'light' && blocksWeightlessness(entity)) return true;
  if (mindStates.has(id) && window.isDamageImmune(entity, 'mind')) return true;
  if (stateTypes.get(id)?.damageType === 'poison' && window.isDamageImmune(entity, 'poison')) return true;
  return entity.states.some(state => !state.suppressed && state.blocks?.includes(id));
};

window.applyState = function(entity, stateOrId, duration, casterName) {
  // Поддерживаем объект состояния; форма с id удобна для ручной отладки.
  const input = typeof stateOrId === 'string' ? { id: stateOrId, duration, casterName } : stateOrId;
  const template = stateTypes.get(input.id);
  if (!template || template.positional || window.blocksState(entity, input.id, input.casterId)) return false;
  const stateDuration = input.duration ?? template.duration;
  // Перманентное состояние не тикает и может иметь нулевую длительность.
  const isPermanent = input.permanent ?? template.permanent;
  if (stateDuration < 0 || (stateDuration === 0 && !isPermanent)) return false;
  // Иммунитет Адреналина действует самостоятельно, без Бодрости.
  if (['weakness', 'exhaustion'].includes(input.id) && hasActiveState(entity, 'adrenaline') && !isPermanent) return false;
  if (input.id === 'weakness' && hasActiveState(entity, 'vigor') && !isPermanent) return false;
  if (input.id === 'adrenaline' && hasActiveState(entity, 'adrenaline-crash')) return false;
  const neutralizes = input.neutralizes ?? template.neutralizes;
  if (entity.states.some(state => neutralizes.includes(state.id))) {
    // A нейтрализует B: снимаем B, но A не появляется. Урон уже прошёл раньше.
    for (const id of neutralizes) {
      if (stateTypes.get(id)?.stackable) removeLatestStack(entity, id);
      else entity.states = entity.states.filter(state => state.id !== id);
    }
    resolveStateSuppression(entity);
    recalculateStateStats(entity);
    window.updatePanel?.();
    return false;
  }
  if (input.id === 'light') {
    // Поддерживаем постоянную Тяжесть, добавленную вручную без метки порядка.
    for (const state of entity.states) {
      if (state.id === 'heavy' && state.permanent && state.appliedOrder === undefined) state.appliedOrder = 0;
    }
  }
  // Повторное наложение обновляет приоритет постоянного экземпляра, сохраняя его источник и флаги.
  const permanentInstance = entity.states.find(state => state.id === input.id && state.permanent && !state.unremovable);
  if (permanentInstance) {
    permanentInstance.appliedOrder = ++window.gameState.effectOrder;
    permanentInstance.suppressed = false;
    resolveStateSuppression(entity);
    recalculateStateStats(entity);
    window.battleLog?.applied(entity, permanentInstance, 'состояние', true);
    window.updatePanel?.();
    return true;
  }
  // Стакающиеся состояния всегда создают отдельный экземпляр и собственный таймер.
  const sameInstance = state => template.stackable !== true && state.id === input.id;
  const existing = entity.states.find(sameInstance);
  if (existing && (existing.unremovable || existing.permanent || existing.innate || (!isPermanent && (existing.duration > stateDuration
    || (existing.duration === stateDuration && !['burning', 'disease'].includes(input.id)))))) return false;
  // При равном сроке Горение и Болезнь обновляют источник; меньшая длительность игнорируется.
  if (input.id === 'adrenaline' || input.id === 'vigor') {
    entity.states = entity.states.filter(state => {
      if (state.unremovable) return true;
      // Постоянное Истощение от SCC только подавляется Адреналином и вернётся после него.
      if (state.id === 'exhaustion' && input.id === 'adrenaline') return state.permanent;
      if (state.id !== 'weakness') return true;
      // Постоянная Слабость от HC остаётся на месте и только подавляется баффом.
      return state.permanent;
    });
  }
  entity.states = entity.states.filter(state => !sameInstance(state));
  entity.states.push({ ...template, ...input, duration: stateDuration, casterId: input.casterId ?? window.gameState.activeEntity()?.id,
    suppressed: false, appliedOrder: ++window.gameState.effectOrder,
    overrides: [...(input.overrides ?? template.overrides)],
    neutralizes: [...(input.neutralizes ?? template.neutralizes)], blocks: [...(input.blocks ?? template.blocks)] });
  resolveStateSuppression(entity);
  if (input.id === 'chill' && entity.states.filter(activeChill).length >= 10) {
    entity.states = entity.states.filter(s => s.id !== 'chill');
    resolveStateSuppression(entity);
    recalculateStateStats(entity);
    window.applyState(entity, { id: 'freeze', duration: 2, casterId: input.casterId, casterName: input.casterName });
    window.updatePanel?.();
    return true;
  }
  recalculateStateStats(entity);
  window.battleLog?.applied(entity, entity.states.find(state => state.appliedOrder === window.gameState.effectOrder));
  window.updatePanel?.();
  return true;
};

window.removeState = function(entity, stateId) {
  const removed = entity.states.find(state => state.id === stateId && !state.permanent && !state.innate && !state.unremovable);
  window.Mind?.released(entity, removed);
  if (stateTypes.get(stateId)?.stackable === true) {
    removeLatestStack(entity, stateId);
  } else {
    entity.states = entity.states.filter(state => state.id !== stateId || state.unremovable || state.permanent || state.innate);
  }
  resolveStateSuppression(entity);
  recalculateStateStats(entity);
  window.updatePanel?.();
};

// Болезнь снижает силу зелья или заклинания до ограничения по недостающим ОЗ.
window.treatmentAmount = (entity, amount) =>
  entity && hasActiveState(entity, 'disease') ? Math.floor(amount / 4) : amount;

window.spellHealAmount = (entity, spell) => hasActiveState(entity, 'undead') ? 0
  : Math.min(window.treatmentAmount(entity, spell.healAmount), Math.max(0, entity.maxHP - entity.hp));

// Вампиризм не снимает яд и не зависит от модификаторов лечения.
window.lifeStealAmount = function(spell, attacker, target, lostHP) {
  if (!spell.lifeSteal || !attacker || attacker.hp <= 0 ||
      window.gameState.isAlly(attacker) === window.gameState.isAlly(target)) return 0;
  return Math.max(0, Math.min(lostHP, attacker.maxHP - attacker.hp));
};

// Общая точка лечения: даже лечение при полном HP снимает слабый яд.
window.healEntity = function(entity, amount, caster = null) {
  const before = entity.hp;
  entity.hp = Math.min(entity.maxHP ?? entity.hp, entity.hp + Math.max(0, amount));
  window.removeState(entity, 'weak-poison');
  window.battleLog?.heal(entity, entity.hp - before, caster);
  return entity.hp - before;
};

window.getCurrentES = function(entity) {
  // baseES — оставшаяся базовая часть: тратится последней и не восполняется.
  return entity.baseES + entity.esBonuses.reduce((sum, bonus) => sum + bonus.remaining, 0);
};

window.consumeES = function(entity, amount) {
  let left = amount;
  // Старые бонусы -> новые бонусы -> база. Нулевые бонусы сохраняются до истечения.
  for (const bonus of entity.esBonuses) {
    const spent = Math.min(bonus.remaining, left);
    bonus.remaining -= spent;
    left -= spent;
    if (left === 0) break;
  }
  entity.baseES = Math.max(0, entity.baseES - left);
};

window.removeSpellBonuses = function(entity, applied, recalculate = true) {
  // Удаление бонуса убирает только его remaining из суммы, не затрагивая базу.
  entity.esBonuses = entity.esBonuses.filter(bonus => bonus.instanceId !== applied.appliedOrder);
  // EVA остаётся отдельным нерасходуемым бонусом с тем же сроком заклинания.
  entity.evaBonuses = entity.evaBonuses.filter(bonus => bonus.instanceId !== applied.appliedOrder);
  const oldMpCount = (entity.mpBonuses ?? []).length;
  entity.mpBonuses = (entity.mpBonuses ?? []).filter(bonus => bonus.instanceId !== applied.appliedOrder);
  if (recalculate && entity.mpBonuses.length !== oldMpCount) recalculateStateStats(entity);
};

window.tickTemporaryBonuses = function(entity, casterId) {
  const oldMpCount = (entity.mpBonuses ?? []).length;
  entity.mpBonuses = (entity.mpBonuses ?? []).map(bonus => bonus.casterId === casterId
    ? { ...bonus, turnsLeft: bonus.turnsLeft - 1 } : bonus).filter(bonus => bonus.turnsLeft > 0);
  if (entity.mpBonuses.length !== oldMpCount) recalculateStateStats(entity);
  entity.esBonuses = entity.esBonuses.map(bonus => bonus.casterId === casterId
    ? { ...bonus, turnsLeft: bonus.turnsLeft - 1 } : bonus)
    .filter(bonus => bonus.turnsLeft > 0);
  entity.evaBonuses = entity.evaBonuses.map(bonus => bonus.casterId === casterId
    ? { ...bonus, turnsLeft: bonus.turnsLeft - 1 } : bonus)
    .filter(bonus => bonus.turnsLeft > 0);
};

function updateStoredEnchantments(casterId, remove = false) {
  for (const item of window.gameState.backpack ?? []) {
    const effect = item?.temporaryEnchantment;
    if (effect && effect.casterId === casterId && (remove || --effect.duration <= 0)) {
      delete item.temporaryEnchantment;
    }
  }
}

window.tickCasterEffects = function(casterId) {
  updateStoredEnchantments(casterId);
  window.Mind?.tick(casterId);
  window.GelatinousCube?.tickSummons(casterId);
  // Общая точка отсчёта: эффекты источника на всех целях и эффекты личного хода.
  for (const target of window.gameState.entities) {
    // Сначала тикают старые состояния. Новый откат не теряет ход в этом же проходе.
    if (target.id === casterId) {
      for (const effect of target.states) {
        if (effect.tickOnTargetTurn && !effect.permanent && !effect.innate && effect.duration === 1) window.Mind?.released(target, effect);
      }
    }
    const expiredAdrenaline = target.states.filter(state => state.id === 'adrenaline'
      && state.casterId === casterId && !state.permanent && !state.innate && state.duration <= 1);
    // Обычно состояния тикают у источника; tickOnTargetTurn — у получателя хода.
    // Подавленные состояния тоже тикают; врождённые и постоянные не истекают.
    target.states = target.states.map(state => (state.tickOnTargetTurn ? target.id === casterId : state.casterId === casterId) && !state.permanent && !state.innate
      ? { ...state, duration: state.duration - 1 } : state)
      .filter(state => state.permanent || state.innate || state.duration > 0);
    if (expiredAdrenaline.length) {
      for (const adrenaline of expiredAdrenaline) applyState(target, {
        id: 'adrenaline-crash', duration: 1, casterId: adrenaline.casterId, casterName: adrenaline.casterName
      });
    }
    resolveStateSuppression(target);
    // Срок заклинания независим от срока созданного им состояния.
    target.appliedEffects = target.appliedEffects.map(effect => effect.casterId === casterId
      ? { ...effect, duration: effect.duration - 1 } : effect)
      .filter(effect => effect.duration > 0);
    recalculateStateStats(target);
    // Единственный тик — у appliedEffect; поле для очереди лишь отражает его срок.
    if (target.isSummon && target.ownerId === casterId && !target.permanentSummon) {
      const timeEffect = target.appliedEffects.find(effect => effect.id === 'summon-time');
      target.summonDuration = timeEffect?.duration ?? 0;
      if (target.summonDuration <= 0) {
        window.battleLog?.markDisappearance(target);
        target.hp = 0;
      }
    }
    tickTemporaryBonuses(target, casterId);
    storeElementalShields(target, elementalShieldEffects(target)
      .map(effect => effect.casterId === casterId ? { ...effect, turnsLeft: effect.turnsLeft - 1 } : effect)
      .filter(effect => effect.turnsLeft > 0));
  }
  window.refreshTorchLighting?.();
};

window.removeCasterEffects = function(casterId) {
  updateStoredEnchantments(casterId, true);
  window.Mind?.tick(casterId, true);
  window.Cyclones.clear(casterId);
  for (const target of window.gameState.entities) {
    if (target.isSummon && target.ownerId === casterId && target.hp > 0) {
      window.battleLog?.markDisappearance(target);
      target.hp = 0;
    }
  }
  // Смерть источника снимает его эффекты сразу, даже если сейчас ход другой цели.
  for (const target of window.gameState.entities) {
    for (const effect of target.states) if (effect.casterId === casterId) window.Mind?.released(target, effect);
    target.states = target.states.filter(state => state.casterId !== casterId);
    resolveStateSuppression(target);
    target.appliedEffects = target.appliedEffects.filter(effect => effect.casterId !== casterId);
    recalculateStateStats(target);
    target.esBonuses = target.esBonuses.filter(bonus => bonus.casterId !== casterId);
    target.evaBonuses = target.evaBonuses.filter(bonus => bonus.casterId !== casterId);
    const oldMpCount = (target.mpBonuses ?? []).length;
    target.mpBonuses = (target.mpBonuses ?? []).filter(bonus => bonus.casterId !== casterId);
    if (target.mpBonuses.length !== oldMpCount) recalculateStateStats(target);
    storeElementalShields(target, elementalShieldEffects(target).filter(effect => effect.casterId !== casterId));
  }
  window.refreshTorchLighting?.();
};

window.applySpellOnEntity = function(entity, spellOnMe) {
  if (spellOnMe.stateId && window.blocksState(entity, spellOnMe.stateId, spellOnMe.casterId)) return;
  const hadMpBonus = (entity.mpBonuses ?? []).some(bonus => bonus.turnsLeft > 0);
  // Каждый наложенный бафф имеет собственный срок и источник.
  // Его истечение не снимает состояние: оба таймера живут независимо.
  // По умолчанию заменяем ВСЕ одноимённые заклинания, независимо от id и силы.
  // Отсутствующий stackable равнозначен false; правила состояний не меняем.
  if (spellOnMe.stackable !== true) {
    // Пересчитываем MP один раз после замены, чтобы не вернуть потраченные очки.
    for (const old of entity.appliedEffects.filter(effect => effect.name === spellOnMe.name)) removeSpellBonuses(entity, old, false);
    entity.appliedEffects = entity.appliedEffects.filter(effect => effect.name !== spellOnMe.name);
  }
  const applied = { ...spellOnMe, casterId: spellOnMe.casterId ?? window.gameState.activeEntity()?.id,
    stackable: spellOnMe.stackable === true,
    sourceId: spellOnMe.sourceId ?? spellOnMe.id, appliedOrder: ++window.gameState.effectOrder };
  entity.appliedEffects.push(applied);
  if (applied.id !== 'summon-time') window.battleLog?.applied(entity, applied, 'заклинание');
  const bonus = { sourceId: applied.sourceId, name: applied.name, turnsLeft: applied.duration,
    casterId: applied.casterId, casterName: applied.casterName, icon: applied.icon, instanceId: applied.appliedOrder };
  if (applied.esAmount) {
    if (!applied.stackable) {
      entity.esBonuses = entity.esBonuses.filter(old => old.sourceId !== applied.sourceId && old.name !== applied.name);
    }
    entity.esBonuses.push({ ...bonus, amount: applied.esAmount, remaining: applied.esAmount });
  }
  if (applied.evaAmount) entity.evaBonuses.push({ ...bonus, amount: applied.evaAmount });
  if (applied.mpAmount) {
    entity.mpBonuses ??= [];
    entity.mpBonuses.push({ ...bonus, amount: applied.mpAmount });
  }
  if (hadMpBonus || applied.mpAmount) recalculateStateStats(entity);
  if (applied.stateId) applyState(entity, {
    id: applied.stateId, duration: applied.duration,
    casterId: applied.casterId, casterName: applied.casterName
  });
  if (applied.modifiers?.end || applied.modifiers?.cha) recalculateStateStats(entity);
  window.updatePanel?.();
};

// The spell and the consumable share one mobile light effect and replacement rule.
window.applyTorchLight = function(entity, duration, caster = entity, icon = '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-torch.png" width="64" height="64"/></svg>') {
  window.applySpellOnEntity(entity, {
    id: 'torch', sourceId: 'torch', name: 'Факел', icon, isTorchLight: true,
    duration, casterId: caster.id, casterName: caster.name, stackable: false,
    description: 'Освещает область на расстоянии двух клеток от владельца.'
  });
  window.refreshTorchLighting?.();
};

// Защиты от стихий и физического урона.
window.elementalShieldEffects = function(entity, damageType) {
  // Без типа возвращаем все защиты для панели, тика и снятия при смерти.
  return entity.elementalShields.filter(effect => effect.turnsLeft > 0
    && (damageType === undefined || effect.damageType === damageType));
};

window.storeElementalShields = function(entity, effects) {
  entity.elementalShields = effects;
};

window.addElementalShield = function(entity, spell, caster = window.gameState.activeEntity(), duration = window.getSpellDuration(spell, caster)) {
  const effects = elementalShieldEffects(entity);
  const amount = Math.floor(spell.shieldAmount + (spell.effectValuePerLvl ?? 0) * (caster?.level ?? 1));
  const fresh = { damageType: spell.damageType, amount, baseAmount: spell.shieldAmount, turnsLeft: duration, sourceId: spell.id,
    casterId: caster?.id, casterName: caster?.name ?? 'Неизвестно', name: spell.name,
    svg: spell.svg, appliedOrder: ++window.gameState.effectOrder };
  const index = effects.findIndex(effect => effect.sourceId === spell.id);
  if (index === -1) effects.push(fresh);
  else effects[index] = fresh; // Тот же источник заменяется даже более слабой защитой.
  storeElementalShields(entity, effects);
  window.battleLog?.applied(entity, fresh, 'заклинание');
};

window.elementalBlockAmount = function(entity, damageType) {
  return elementalShieldEffects(entity, damageType).reduce((sum, effect) => sum + effect.amount, 0);
};

// Расчёт сопротивлений, ES, HP и попадания выстрела.
window.isMagicalDamage = function(damageType) {
  return !['physical', 'poison', 'pure'].includes(damageType);
};

// Базовый урон: INT для заклинаний, STR для атак/умений — до штрафов, сопротивлений и ES.
window.getWeaponProficiency = (spell, caster) => spell.weaponType
  ? window.HeroSkillRules.proficiency(caster, spell.weaponType) : { strength: true, accuracy: 0, crit: 0 };
window.isWeaponActionBlocked = (spell, caster) => !!(
  (spell.fromEquipment || spell.requiresWeapon) && window.HeroSkillRules?.isDisarmed(caster)
  || spell.requiresFencing && (window.HeroSkillRules?.fencingRank(caster) ?? 0) < 2
  || spell.isShieldBash && !window.HeroSkillRules.canShieldBash(caster)
  || spell.isRaiseShield && !window.canUseShieldBlock(caster));
window.getFencingDamageCoefficient = (spell, caster) => spell.abilityType === 'weapon-strike' && !spell.isShot
  && (spell.fromEquipment || spell.requiresWeapon) && (window.HeroSkillRules?.fencingRank(caster) ?? 0) >= 1 ? 0.5 : 0;
window.getSpellDamage = function(spell, caster, movementCells = 0) {
  if (spell.isShieldBash) {
    const shield = caster?.Equipment?.leftHand;
    return shield?.equipmentType === 'shield' ? window.getArmorSourceAC(shield, caster) : 0;
  }
  if (spell.damageBase === undefined) return 0;
  const isNonSpell = spell.abilityType === 'ability' || spell.abilityType === 'weapon-strike';
  const stat = window.getEffectiveStat(caster, isNonSpell ? 'str' : 'int');
  const economy = caster?.tactics?.mode === 'economy' && spell.abilityType === 'weapon-strike';
  const per = isNonSpell ? (!economy && window.getWeaponProficiency(spell, caster).strength ? spell.damagePerStr ?? 0 : 0) : (spell.damagePerInt ?? 0);
  const damage = Math.floor(spell.damageBase + per * stat * (spell.isCharge ? 1 + movementCells : 1)
    + (spell.damagePerCha ?? 0) * window.getEffectiveStat(caster, 'cha')
    + window.getFencingDamageCoefficient(spell, caster) * window.getEffectiveStat(caster, 'att'));
  return spell.id === 'slashing-strike' ? Math.floor(damage * 1.25) : damage;
};

window.isRooted = entity => !!entity && (window.hasActiveState(entity, 'rooted') || window.hasActiveState(entity, 'icebound') || !!window.Webs?.has(entity.position, entity));
window.isJumpBlocked = (spell, caster) => !!caster && !!spell && (
  (spell.isJump && window.hasActiveState(caster, 'heavy'))
  || ((spell.isEngulf || spell.isTeleport || spell.isWaveStep || spell.isCharge || spell.isJump) && window.isRooted(caster)));

window.getSpellDuration = function(spell, caster) {
  if (spell.isEngulf && caster) return window.GelatinousCube.duration(caster);
  if (spell.durationBase !== undefined && caster) {
    return Math.floor(spell.durationBase + (spell.durationPerInt ?? 0) * window.getEffectiveStat(caster, 'int'));
  }
  return spell.durationBase ?? 0;
};

window.isArmorBroken = source => !source.indestructible && source.durability <= 0;
const intactAC = item => window.isArmorBroken(item) ? 0 : item.ac;

// Recompute the temporary penalty in slot order, even after breakage or a gear swap.
window.armorLayers = function(entity) {
  let penalty = (entity.appliedEffects ?? []).find(effect => effect.id === 'crushing-strike'
    && !effect.suppressed && effect.duration > 0)?.armorPenalty ?? 0;
  return window.equippedArmorSources(entity.Equipment).map(source => {
    const ac = intactAC(source);
    const lost = Math.min(ac, penalty);
    penalty -= lost;
    return { source, ac: ac - lost };
  });
};
window.getArmorSourceAC = (source, entity) => entity
  ? window.armorLayers(entity).find(layer => layer.source === source)?.ac ?? intactAC(source)
  : intactAC(source);
// Выбираем предмет до износа, чтобы один удар не перескочил на следующий слой.
window.armorBreakTarget = function(spell, entity) {
  if (!spell.armorBreakChance || isFrozen(entity)) return;
  return window.equippedArmorSources(entity.Equipment)
    .find(item => item.ac > 0 && !item.indestructible && !window.isArmorBroken(item));
};
window.breakArmor = function(entity, item) {
  item.durability = 0;
  if (item.modifiers) window.recalculateStateStats(entity);
};
window.wearArmor = function(entity, wear, firstLayer) {
  if (!wear?.length) return;
  for (const source of wear) {
    // У молота остальные слои изнашиваются, но не могут сломаться одновременно.
    const minimum = firstLayer && source !== firstLayer ? 1 : 0;
    if (!source.indestructible) source.durability = Math.max(minimum, source.durability - 1);
  }
  if (wear.some(source => source.modifiers)) window.recalculateStateStats(entity);
};

// Keep all protection and wear local to the hit until it has resolved.
// Preview and AI consume the same layers without touching the actual gear.
function physicalDefense(spell, target, attacker, blocked) {
  const ordinary = spell.abilityType === 'weapon-strike';
  const layers = ordinary ? window.armorLayers(target) : [];
  const equipmentAC = layers.reduce((sum, item) => sum + item.ac, 0);
  const additional = ordinary ? Math.max(0, window.getEffectiveStat(target, 'ac') - equipmentAC) : 0;
  const shield = layers.find(layer => layer.source.equipmentType === 'shield');
  if (shield && window.isExposedAttack(spell, attacker, target)) shield.ac = 0;
  let block = blocked ? 2 * (shield?.ac ?? 0) : 0;
  let blockUsed = false;
  layers.push({ ac: additional });
  if (spell.id === 'piercing-strike') {
    let bypass = Math.floor(layers.reduce((sum, item) => sum + item.ac, 0) / 2);
    for (const layer of layers) {
      const ignored = Math.min(layer.ac, bypass);
      layer.ac -= ignored;
      bypass -= ignored;
    }
  }
  // Только реально поглощённый урон. Удар щитом сам по себе тратит прежнюю 1 ед.
  const corroded = ordinary && target.appliedEffects?.some(effect =>
    effect.id === 'armor-corrosion' && effect.duration > 0 && !effect.suppressed);
  const wear = [];
  function recordWear(source) {
    wear.push(source);
    if (corroded) wear.push(source, source);
  }
  return { wear, absorb(amount) {
    const blockReduction = Math.min(amount, block);
    if (blockReduction > 0) {
      if (!blockUsed) recordWear(shield.source);
      blockUsed = true;
      block -= blockReduction;
    }
    let armor = 0;
    for (const layer of layers) {
      const absorbed = Math.min(amount - blockReduction - armor, layer.ac);
      if (absorbed <= 0) continue;
      armor += absorbed;
      layer.ac -= absorbed;
      if (layer.source && !layer.used) recordWear(layer.source);
      layer.used = true;
    }
    return { armor, blockReduction };
  }};
}

window.isWeaponEnchantment = effect => effect.id === 'fire-weapon' || effect.id === 'ghost-touch' || effect.isEnchantStones;
window.canEnchantWeapon = (unit, spell) => {
  const weapon = unit?.Equipment?.rightHand;
  return weapon?.attack?.abilityType === 'weapon-strike' && !weapon.enchantment
    && (!spell?.isEnchantStones || weapon.attack.projectileType === 'sling-stone')
    && !unit.appliedEffects?.some(window.isWeaponEnchantment);
};
window.weaponFireAmount = (spell, caster) => Math.max(0, Math.floor(
  spell.weaponFireBase + spell.effectValuePerLvl * (caster?.level ?? 1)));

// Врождённые удары тоже имеют тип weapon-strike. Нужна именно атака предметом.
window.weaponFireBonus = function(spell, attacker) {
  if (spell.abilityType !== 'weapon-strike' || !(spell.fromEquipment || spell.requiresWeapon)
      || spell.isShieldBash || !attacker?.Equipment?.rightHand?.attack) return 0;
  return attacker.appliedEffects?.find(effect => effect.id === 'fire-weapon'
    && effect.duration > 0 && !effect.suppressed)?.weaponFireDamage ?? 0;
};

// Зачарование действует только на пращевые камни, не на бросок булыжника.
window.getStoneEnchantment = function(spell, caster) {
  const result = { damage: 0, range: 0 };
  if (spell?.projectileType !== 'sling-stone') return result;
  for (const effect of caster?.appliedEffects ?? []) {
    if (!effect.isEnchantStones || effect.duration <= 0 || effect.suppressed) continue;
    result.damage += effect.stoneDamageBonus ?? 0;
    result.range += effect.stoneRangeBonus ?? 0;
  }
  return result;
};

// Immunity is independent of numeric resistance and applies per damage component.
window.isDamageImmune = function(entity, type, enchantment) {
  if (!entity) return false;
  // Потеря ОВ относится к Разуму, но сохраняет отдельный расчёт урона.
  const school = type === 'will' ? 'mind' : type;
  return !!entity.damageImmunities?.includes(school)
    || entity.states.some(state => state.damageImmunities?.includes(school) && hasActiveState(entity, state.id))
    || (enchantment !== 'spirit' && type !== 'ac' && !['light', 'dark', 'mind'].includes(school) && hasActiveState(entity, 'spirit'))
    || (type === 'water' && hasActiveState(entity, 'water-entity'))
    || (type === 'fire' && hasActiveState(entity, 'fire-entity'));
};

// Preview and combat share damage types, including temporary weapon enchantments.
window.attackParts = function(spell, entity, attacker) {
  const enchantment = window.getStoneEnchantment(spell, attacker);
  const hasModifier = spell.projectileType === 'sling-stone' && (attacker?.appliedEffects ?? [])
    .some(effect => effect.isEnchantStones && effect.duration > 0 && !effect.suppressed);
  const parts = [{ ...spell, kind: 'base' }, ...(spell.bonusDamage??[]).map(part=>({...part,kind:'modifier'}))];
  // Обе стихии получают одну и ту же формулу до раздельного расчёта сопротивлений.
  if (spell.pairedDamageType) parts.push({ damage: spell.damage, damageType: spell.pairedDamageType, kind: 'base' });
  const fireDamage = window.weaponFireBonus(spell, attacker);
  if (fireDamage) parts.push({ damage: fireDamage, damageType: 'fire', kind: 'modifier' });
  if (hasModifier) parts.push({ damage: enchantment.damage, damageType: 'earth', kind: 'modifier' });
  if (spell.enchantment === 'undead' && hasActiveState(entity, 'undead')) {
    parts.push({ damage: 3, damageType: 'pure', kind: 'modifier' });
  }
  const ghostTouch = spell.abilityType === 'weapon-strike' && (spell.fromEquipment || spell.requiresWeapon)
    && !spell.isShieldBash && attacker?.Equipment?.rightHand?.attack
    && attacker.appliedEffects.some(effect => effect.id === 'ghost-touch' && effect.duration > 0 && !effect.suppressed);
  if (ghostTouch) for (const part of parts) part.enchantment = 'spirit';
  return parts;
};

window.immuneToPart = (spell, entity, part) =>
  (spell.abilityType === 'weapon-strike' && part.damageType === 'physical' && hasActiveState(entity, 'amorphous'))
  || window.isDamageImmune(entity, part.damageType, part.enchantment ?? spell.enchantment);

window.damageBreakdown = function(spell, entity, attacker = null, detailed = false,
  block = window.getBlockChance(spell, attacker, entity) === 100) {
  // Здесь damage уже вычислен вызывающим кодом: INT и штрафы повторно не применяем.
  if (isFrozen(entity)) return { absorbed: 0, hpDamage: 0 };
  if (spell.damageType === 'water' && hasActiveState(entity, 'water-entity') && !spell.pairedDamageType && !spell.bonusDamage?.length && !window.weaponFireBonus(spell, attacker)) {
    return { absorbed: 0, hpDamage: 0 }; // Иммунитет сохраняет и HP, и ES.
  }
  const parts = window.attackParts(spell, entity, attacker);
  const contributions = [];
  const defense = physicalDefense(spell, entity, attacker, block);
  let remainingES = getCurrentES(entity), absorbed = 0, hpDamage = 0, wpDamage = 0;
  for (const part of parts) {
    const immune = window.immuneToPart(spell, entity, part);
    const { armor, blockReduction } = !immune && part.damageType === 'physical'
      ? defense.absorb(Math.max(0, part.damage)) : { armor: 0, blockReduction: 0 };
    const damageAfterBlock = part.damage - blockReduction;
    const resistance = immune ? damageAfterBlock : part.damageType === 'pure' ? 0 : getEffectiveStat(entity, part.damageType === 'will' ? 'mind' : part.damageType) + armor;
    const receivedMultiplier = part.damageType === 'light' && hasActiveState(entity, 'photophobia') ? 1.5 : 1;
    const resisted = Math.max(0, damageAfterBlock - resistance);
    const afterResistance = receivedMultiplier === 1 ? resisted : Math.floor(resisted * receivedMultiplier);
    const blocked = isMagicalDamage(part.damageType) ? Math.min(remainingES, afterResistance) : 0;
    remainingES -= blocked;
    absorbed += blocked;
    if (part.damageType === 'will' && !hasActiveState(entity, 'spirit')) wpDamage += afterResistance - blocked;
    else hpDamage += afterResistance - blocked;
    contributions.push({ amount: afterResistance - blocked, rawDamage: part.damage,
      resistance: Math.min(damageAfterBlock, resistance), absorbed: blocked, blockReduction,
      damageType: part.damageType, kind: part.kind,
      ...(receivedMultiplier === 1 ? {} : { receivedMultiplier }) });
  }
  const result = { absorbed, hpDamage, wear: defense.wear };
  if (parts.some(part => part.damageType === 'will')) result.wpDamage = wpDamage;
  if (detailed) result.parts = contributions;
  return result;
};

window.spellDamage = function(spell, entity, attacker = null) {
  // Превью не расходует ES и не бросает уклонение; will показывает потерю WP.
  const result = damageBreakdown(spell, entity, attacker);
  return result.hpDamage + (result.wpDamage ?? 0);
};

// Один раз за попытку удара, включая промах. ИИ вызывает это на копии цели.
window.consumeStaticCharge = function(spell, target, attacker) {
  if (spell.abilityType !== 'weapon-strike' || spell.isShot || !target || !attacker
      || attacker === target || window.isAlliedTonguePull(spell, attacker, target)) return;
  const charge = target.appliedEffects?.find(effect => effect.id === 'static-charge'
    && effect.duration > 0 && !effect.suppressed && effect.charges > 0);
  if (!charge) return;
  if (--charge.charges === 0) target.appliedEffects = target.appliedEffects.filter(effect => effect !== charge);
  return { damage: charge.damage, damageType: 'air' };
};

window.applyDamage = function(spell, entity, attacker = null) {
  if (!(spell.isShot && spell.surfaceAction)) {
    const fireDamage = window.weaponFireBonus(spell, attacker);
    window.Webs?.burn(fireDamage ? { damageType: 'fire', damage: fireDamage } : spell, [entity.position]);
  }
  if (isFrozen(entity)) return; // Не расходуем ни HP, ни ES, ни бонусы защиты.
  if (spell.damageType === 'water' && hasActiveState(entity, 'water-entity') && !spell.pairedDamageType && !spell.bonusDamage?.length && !window.weaponFireBonus(spell, attacker)) return;
  const wasAlive = entity.hp > 0;
  if (wasAlive && attacker?.hp > 0 && spell.abilityType === 'weapon-strike' && !spell.isShot
      && window.gameState.isAlly(attacker) !== window.gameState.isAlly(entity)) {
    if (hasActiveState(entity, 'corrosive-gel')) {
      window.applyState(attacker, { id: 'corrosion', duration: 2, casterId: entity.id, casterName: entity.name });
    }
    const armor = entity.appliedEffects.find(effect => effect.id === 'ice-armor' && effect.duration > 0 && !effect.suppressed);
    if (armor) window.applyState(attacker, {
      id: 'chill', duration: armor.chillDuration, casterId: armor.casterId, casterName: armor.casterName
    });
  }
  const firstLayer = wasAlive && window.armorBreakTarget(spell, entity);
  const reflectsMelee = entity.hp > 0 && attacker && attacker !== entity && attacker.hp > 0
    && spell.abilityType === 'weapon-strike' && !spell.isShot
    && hasActiveState(entity, 'sharp-shell');
  const blocked = window.rollBlock(spell, attacker, entity);
  const { absorbed, hpDamage, wpDamage = 0, parts, wear } = damageBreakdown(spell, entity, attacker, true, blocked);
  if (blocked) {
    window.battleLog?.block?.(attacker, entity);
    window.playBonusAnimation?.(window.gameState.cells[entity.position.y * window.gameState.SIZE + entity.position.x], 'Блок!');
  }
  const critChance = window.getCritChance(spell, attacker, entity);
  const critical = critChance > 0 && Math.random() * 100 < critChance;
  consumeES(entity, absorbed);
  const hpBefore = entity.hp;
  entity.hp = Math.max(0, hpBefore - hpDamage);
  const stolen = window.lifeStealAmount(spell, attacker, entity, hpBefore - entity.hp);
  if (hpBefore > entity.hp) window.Mind?.wake(entity);
  if (wpDamage) entity.wp = Math.max(0, entity.wp - wpDamage);
  if (wasAlive && entity.hp === 0 && entity.position) entity.deathPosition = { ...entity.position };
  // Этот удар использует защиту до износа. Ломается только источник, его запись остаётся.
  window.wearArmor(entity, wear, firstLayer);
  if (firstLayer && !window.isArmorBroken(firstLayer) && Math.random() * 100 < spell.armorBreakChance) {
    window.breakArmor(entity, firstLayer);
  }
  window.battleLog?.damage(entity, hpDamage + wpDamage, absorbed, critical, parts ?? [{ amount: hpDamage, damageType: spell.damageType, kind: 'base' }]);
  if (firstLayer && window.isArmorBroken(firstLayer)) window.battleLog?.armorBroken?.(entity, firstLayer);
  // Показываем и поглощение ES, и нулевой урон после сопротивления; иммунитеты выше.
  const cell = window.gameState.cells[entity.position.y * window.gameState.SIZE + entity.position.x];
  if (wpDamage) window.playBonusAnimation?.(cell, `-${wpDamage} WP`);
  if (hpDamage || absorbed || !wpDamage) window.playDamageAnimation?.(cell, absorbed + hpDamage);
  if (critical) window.playCritAnimation?.(cell);
  if (stolen > 0) {
    attacker.hp += stolen;
    window.battleLog?.heal(attacker, stolen, attacker);
    const origin = window.gameState.cells[attacker.position.y * window.gameState.SIZE + attacker.position.x];
    window.playBonusAnimation?.(origin, `+${stolen} ОЗ`);
  }
  if (reflectsMelee && parts.some(part => part.rawDamage > 0)) {
    // Контакт с панцирем уже произошёл: броня/сопротивление могут обнулить урон,
    // но не отменяют отражение успешно попавшего ближнего удара.
    // Отдельный физический урон: без броска попадания, штрафов атак и ответного отражения.
    // Смертельный удар тоже задевает панцирь; удаление погибших выполнит вызывающий код.
    window.applyDamage({ damage: 3, damageType: 'physical' }, attacker, entity);
  }
};

function surroundedEvasion(unit, units) {
  return window.isSurrounded?.(unit, units) ? stateTypes.get('surrounded').evaBonus : 0;
}

window.getRawHitChance = function(spell, caster, target, units) {
  const exposed = window.isExposedAttack(spell, caster, target);
  const evasion = exposed ? (target.baseEVA ?? 0) + (target.states ?? [])
    .reduce((sum, state) => sum + (state.innate && !state.suppressed ? state.evaBonus ?? 0 : 0), 0)
    + surroundedEvasion(target, units)
    : getEffectiveStat(target, 'eva', units);
  // База принадлежит атаке; ATT и бонусы действуют на оружие и выстрелы.
  const negativeLuck = Math.max(0, -getEffectiveStat(caster, 'luc'));
  return (spell.baseAccuracy ?? 0) + (spell.maneuverAccuracy ?? window.Maneuvers?.accuracy(caster,spell) ?? 0)
    + window.getWeaponProficiency(spell, caster).accuracy + getEffectiveStat(caster, 'att')
    + getEffectiveStat(caster, 'accuracyBonus') + (exposed ? 25 : 0) - evasion - 5 * negativeLuck;
};

window.isAlliedTonguePull = function(spell, caster, target) {
  return !!spell.isTonguePull && !!caster && !!target && typeof window.gameState.isAlly === 'function'
    && window.gameState.isAlly(caster) === window.gameState.isAlly(target);
};

// Capacity may come from the creature, equipment or active effects; spent charges
// survive equipment changes and round boundaries until this creature's next turn.
window.getGuaranteedEvasions = entity => !entity ? 0 : Math.max(0,
  Math.floor(window.getEffectiveStat(entity, 'guaranteedEvasions')) - (entity.guaranteedEvasionsUsed ?? 0));
const raisedShield = entity => entity.appliedEffects?.find(effect => effect.id === 'raise-shield' && effect.duration > 0);
window.getGuaranteedBlocks = entity => !entity ? 0 : Number(!!raisedShield(entity)) + Math.max(0,
  Math.floor(window.getEffectiveStat(entity, 'guaranteedBlocks')) - (entity.guaranteedBlocksUsed ?? 0));
window.canUseShieldBlock = target => window.HeroSkillRules.canBlock(target)
  && !window.isHelpless(target) && !window.hasActiveState(target, 'blind') && !window.hasActiveState(target, 'blindness');
window.canBlockAttack = (spell, attacker, target) => !!target && spell.abilityType === 'weapon-strike'
  && window.canUseShieldBlock(target) && !window.isExposedAttack(spell, attacker, target)
  && (spell.damageType === 'physical' || (spell.bonusDamage ?? []).some(part => part.damageType === 'physical'));
window.getBlockChance = function(spell, attacker, target) {
  if (!window.canBlockAttack(spell, attacker, target)) return 0;
  return window.getGuaranteedBlocks(target) > 0 ? 100 : Math.max(0, Math.min(100, window.getEffectiveStat(target, 'blo')));
};
window.consumeGuaranteedBlock = function(spell, attacker, target) {
  if (!window.canBlockAttack(spell, attacker, target) || window.getGuaranteedBlocks(target) <= 0) return false;
  const raised = raisedShield(target);
  if (raised) target.appliedEffects = target.appliedEffects.filter(effect => effect !== raised);
  else target.guaranteedBlocksUsed = (target.guaranteedBlocksUsed ?? 0) + 1;
  return true;
};
window.rollBlock = function(spell, attacker, target) {
  if (window.consumeGuaranteedBlock(spell, attacker, target)) return true;
  const chance = window.getBlockChance(spell, attacker, target);
  return chance >= 100 || chance > 0 && Math.random() * 100 < chance;
};
window.canEvadeAttack = (spell, caster, target) => !!target
  && !window.isExposedAttack(spell, caster, target)
  && (spell.abilityType === 'weapon-strike' || !!spell.isShot) && !window.isAlliedTonguePull(spell, caster, target);
window.consumeGuaranteedEvasion = function(spell, caster, target) {
  if (!window.canEvadeAttack(spell, caster, target) || window.getGuaranteedEvasions(target) <= 0) return false;
  target.guaranteedEvasionsUsed = (target.guaranteedEvasionsUsed ?? 0) + 1;
  return true;
};

window.getHitChance = function(spell, caster, target, units) {
  if (window.isAlliedTonguePull(spell, caster, target)) return 100;
  if (window.canEvadeAttack(spell, caster, target) && window.getGuaranteedEvasions(target) > 0) return 0;
  return Math.max(0, Math.min(100, window.getRawHitChance(spell, caster, target, units)));
};

window.getCritChance = function(spell, caster, target) {
  if(spell.noCrit)return 0;
  if (spell.id === 'backstab' && window.isExposedAttack(spell, caster, target)) return 100;
  if (!caster || !['spell', 'ability', 'weapon-strike'].includes(spell.abilityType)) return 0;
  const base = spell.abilityType === 'weapon-strike' || spell.isShot ? (spell.baseCritChance ?? 0) : 0;
  const overflow = spell.abilityType !== 'spell' || spell.isShot
    ? Math.max(0, window.getRawHitChance(spell, caster, target) - 100) : 0;
  return Math.max(0, Math.min(100, base + window.getWeaponProficiency(spell, caster).crit + getEffectiveStat(caster, 'cri') + overflow));
};

window.shotHits = function(spell, caster, target) {
  if (window.isAlliedTonguePull(spell, caster, target)) return true;
  if (window.consumeGuaranteedEvasion(spell, caster, target)) return false;
  return Math.random() * 100 < window.getHitChance(spell, caster, target);
};

window.isFrozen = function(entity) {
  return !!entity && entity.states.some(state => state.id === 'freeze' && !state.suppressed
    && (state.duration > 0 || state.permanent || state.innate));
};

window.isFeared = entity => !!entity && window.hasActiveState(entity, 'fear');

window.getEffectiveStat = function(entity, statName, units) {
  if (!entity) return 0;
  if (statName === 'es') return getCurrentES(entity);
  const valueAt = object => statName.split('.').reduce((value, key) => value?.[key], object);
  const innate = ['end', 'str', 'att', 'int', 'wis', 'cha', 'luc'];
  const protectionStats = ['ac', 'physical', 'fire', 'water', 'air', 'earth', 'mind', 'poison'];
  const base = ((innate.includes(statName) ? entity.attributes?.[statName] : entity[statName]) ?? 0)
    + (statName === 'ac' ? window.armorLayers(entity).reduce((sum, layer) => sum + layer.ac, 0) : 0);
  const effects = [
    ...entity.states.filter(state => !(entity.tactics?.mode === 'limit' && ['weakness','exhaustion'].includes(state.id))
      && !state.suppressed && (state.duration > 0 || state.permanent || state.innate)),
    ...entity.appliedEffects.filter(effect => effect.duration > 0 && !effect.suppressed),
    ...elementalShieldEffects(entity)
  ];
  // Физическая и стихийные защиты добавляются только к своей характеристике.
  const elementalProtection = protectionStats.includes(statName)
    ? elementalBlockAmount(entity, statName) : 0;
  const temporaryEvasion = statName === 'eva'
    ? entity.evaBonuses.filter(bonus => bonus.turnsLeft > 0).reduce((sum, bonus) => sum + bonus.amount, 0) : 0;
  const equipmentBonus = ['maxHP','maxWP','maxAP','maxMP','mp'].includes(statName) ? 0 : window.getEquipmentBonus(entity,statName);
  const total = base + (window.Maneuvers?.stat(entity,statName) ?? 0) + equipmentBonus + elementalProtection + temporaryEvasion + effects.reduce((sum, effect) => sum + (valueAt(effect.modifiers)
    // Данные состояний сохраняют прежний формат вложенных модификаторов защиты.
    ?? (protectionStats.includes(statName) ? effect.modifiers?.resistances?.[statName] : undefined)
    // ini уже включает initiativeBonus состояний после recalculateStateStats.
    ?? (statName === 'ini' ? (entity.states.includes(effect) ? 0 : effect.initiativeBonus ?? 0) : statName === 'eva' ? effect.evaBonus ?? 0
      : statName === 'accuracyBonus' ? effect.accuracyBonus ?? 0 : statName === 'sfc' ? effect.sfcBonus ?? 0 : 0)), 0);
  if (statName === 'blo' && !window.canUseShieldBlock(entity)) return 0;
  if (statName === 'sfc' && entity.tactics?.pending.includes('perfect')) return 0;
  if (statName === 'sfc' && entity.tactics?.pending.includes('focus')) return Math.max(0,total);
  // Каждые 10 эффективных ATT дают единицу дальности.
  if (statName === 'ra') return total + Math.floor(getEffectiveStat(entity, 'att') / 10);
  // Инициатива зависит от максимума ОП, а не остатка или накопленного +1 ОП на ход.
  if (statName === 'ini') return total + (entity.maxMP ?? 0) + getEffectiveStat(entity, 'cha');
  // Удача дополняет существующие модификаторы CRI и все бонусы уклонения.
  if (statName === 'cri') return total + getEffectiveStat(entity, 'luc') * 2;
  if (statName === 'eva') return total + getEffectiveStat(entity, 'luc') + surroundedEvasion(entity, units);
  if (statName === 'guaranteedEvasions') return total + ((window.HeroSkillRules?.fencingRank(entity) ?? 0) >= 2 ? 1 : 0);
  return total;
};
