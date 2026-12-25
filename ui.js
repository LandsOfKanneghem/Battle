// Интерфейс игры: панели, страницы заклинаний и тултипы. Обычный скрипт window.*.
// Расчёт характеристик доступен после combat.js; обработчики читают актуальный gameState.

// init.js создаёт стартовых существ раньше combat.js; теперь расчёт доступен,
// а первый ход и боевые эффекты ещё не начались. Призывы делают снимок в фабрике.
for (const creature of window.gameState.entities) { window.recalculateStateStats(creature); window.captureInitialStats(creature); }

// Текущие тултипы и ключ кэша панели эффектов принадлежат UI.
window.SUMMON_TIME_ICON = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#1a1e24" stroke="#a9b1bf" stroke-width="2"/><path d="M20 8 V20 L27 24" fill="none" stroke="#ffdc36" stroke-width="2.5" stroke-linecap="round"/><circle cx="20" cy="20" r="2" fill="#ffdc36"/></svg>`;

let spellTooltip = null;
window.spellTooltipIcon = null;
window.spellTooltipSpell = null;
window.shiftHeld = false;
window.altHeld = false;
let effectPanelKey = null;
let effectTooltip = null;
let nextRoundPanelKey = null;
let nextRoundHoveredEntityId = null;

window.renderNextRoundQueue = function() {
  const state = window.gameState;
  const container = document.getElementById('next-turn-order');
  const ids = state.roundNumber > 0 && document.getElementById('defeat-overlay')?.hidden !== false
    ? window.turnQueue.preview() : [];
  const entries = ids.map(id => {
    const cube = window.GelatinousCube?.bound.get(id);
    if (cube) return { id, name: cube.name, summon: cube.isSummon, automatic: true,
      portrait: window.CREATURE_TEMPLATES[cube.type].appearance.portrait };
    const effect = window.turnQueue.effect(id);
    if (effect) return { id, name: effect.name, summon: true, portrait: effect.portrait, automatic: true };
    const entity = state.entities.find(entity => entity.id === id);
    return { id, name: entity.name, summon: entity.isSummon === true,
      portrait: window.CREATURE_TEMPLATES[entity.type].appearance.portrait };
  });
  const key = JSON.stringify([state.roundNumber, entries]);
  if (key === nextRoundPanelKey) return;
  nextRoundPanelKey = key;
  nextRoundHoveredEntityId = null;
  container.hidden = entries.length === 0;
  container.setAttribute('aria-label', `Очередь следующего раунда (${state.roundNumber + 1})`);
  container.replaceChildren(...entries.map(entry => {
    const slot = document.createElement('div');
    slot.className = `turn-slot next-round-slot${entry.summon ? ' summon' : ''}`;
    slot.dataset.entityId = entry.id;
    slot.title = entry.name;
    const portrait = document.createElement('img');
    portrait.src = entry.portrait;
    portrait.alt = entry.name;
    portrait.draggable = false;
    slot.appendChild(portrait);
    if (entry.automatic) return slot;
    slot.addEventListener('mouseenter', () => {
      nextRoundHoveredEntityId = entry.id;
      window.updatePanel();
    });
    slot.addEventListener('mouseleave', () => {
      if (nextRoundHoveredEntityId !== entry.id) return;
      nextRoundHoveredEntityId = null;
      window.updatePanel();
    });
    return slot;
  }));
};

window.openActionBook = function(maneuvers) {
  const state = window.gameState;
  if (state.isMoving || state.isCasting || !window.activeMover()) return;
  state.selectedEntityId = state.preparedSpellId = state.pendingConsumable = null;
  state.maneuverBook = maneuvers;
  window.clearHighlight();
  window.hideEffectTooltip();
  window.renderSpellPanel();
  window.updatePanel();
};

window.getSpellPages = function(entity = window.gameState.activeEntity()) {
  if (window.gameState.maneuverBook) return [entity?.maneuvers ?? []];
  return entity?.spellPages ?? [entity?.availableSpells ?? []];
};

window.changeSpellPage = function(offset) {
  const pages = getSpellPages();
  if (window.gameState.isCasting || window.gameState.isMoving || window.gameState.selectedEntityId !== null || pages.length < 2) return;
  window.gameState.currentSpellPage = (window.gameState.currentSpellPage + offset + pages.length) % pages.length;
  // Подготовка и подсветка предыдущей страницы не должны оставаться после переключения.
  window.gameState.preparedSpellId = null;
  clearHighlight();
  renderSpellPanel(false);
  updatePanel();
};

window.hideSpellTooltip = function() {
  spellTooltip?.remove();
  window.spellTooltipIcon?.removeAttribute('aria-describedby');
  spellTooltip = null;
  window.spellTooltipIcon = null;
  window.spellTooltipSpell = null;
};

window.spellTurnLabel = function(n) {
  if (n === Infinity) return 'Неограниченно';
  // Для нулевого кулдауна используем принятый в книге вариант «0 хода».
  const word = n === 0 ? 'хода' : n % 10 === 1 && n % 100 !== 11 ? 'ход'
    : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 'хода' : 'ходов';
  return `${n} ${word}`;
};

window.showSpellTooltip = function(icon, spell) {
  hideSpellTooltip();
  const caster = window.gameState.activeEntity();
  const tooltip = document.createElement('div');
  tooltip.className = 'spell-tooltip';
  tooltip.id = 'spell-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  const title = document.createElement('strong');
  title.className = 'spell-title';
  title.textContent = window.HeroSkillRules.spellName(spell);
  tooltip.appendChild(title);
  if (spell.description) {
    const description = document.createElement('p');
    description.className = 'spell-description';
    description.textContent = spell.description;
    tooltip.appendChild(description);
  }
  if (spell.placeholder) return positionSpellTooltip(icon,spell,tooltip);
  const addLine = (label, value, color) => {
    const line = document.createElement('p');
    const caption = document.createElement('strong');
    caption.textContent = `${label}:`;
    if (color === undefined) line.append(caption, ` ${value}`);
    else {
      const span = document.createElement('span');
      span.textContent = value;
      span.style.color = color;
      line.append(caption, ' ', span);
    }
    tooltip.appendChild(line);
  };
  if (spell.maneuver) {
    const equipped = window.Maneuvers.weapon(caster);
    const weapon = equipped && (spell.id === 'watch' ? equipped.isShot : !equipped.isShot) ? equipped : null;
    const reach = spell.id === 'watch' && weapon?.isShot ? window.effectiveSpellRange(weapon,caster) : undefined;
    for (const [label,value] of window.ManeuverCatalog.fields(spell,weapon,reach)) {
      addLine(label, label === 'ОД' && typeof value === 'number' ? window.Maneuvers.cost(caster,spell) : value);
    }
    const reason = window.Maneuvers.reason(caster,spell);
    if (reason) addLine('Недоступно',reason,'#ffb28a');
    return positionSpellTooltip(icon,spell,tooltip);
  }
  const typeName = spell.abilityType === 'weapon-strike' ? 'Атака оружием'
    : spell.abilityType === 'ability' ? 'Способность' : 'Заклинание';
  addLine('Тип', `${typeName}${spell.isShot ? ' [Выстрел]' : ''}`);
  const skillRequirement = window.HeroSkillRules.spellRequirement(spell);
  if (skillRequirement && window.HeroSkillRules.isHero(caster)) addLine('Требуется', skillRequirement.name,
    window.HeroSkillRules.canUseSpell(caster, spell) ? undefined : '#ff4d4d');
  addLine('ОД', window.Maneuvers?.actionCost(caster,spell) ?? spell.apCost);
  if (spell.costsChill) addLine('Стоимость', '1 стак Охлаждения');
  if (spell.requiresShield) addLine('Требуется', window.shieldActionRequirement(spell, caster),
    !window.isWeaponActionBlocked(spell, caster) ? undefined : '#ff4d4d');
  if (spell.requiresFencing) addLine('Требуется', 'Фехтование [Эксперт], одноручное оружие ближнего боя и свободная вторая рука',
    window.HeroSkillRules.fencingRank(caster) >= 2 ? undefined : '#ff4d4d');
  if ((spell.fromEquipment || spell.requiresWeapon) && window.HeroSkillRules.isDisarmed(caster)) addLine('Состояние', 'Обезоружен', '#ff4d4d');
  const elements = { fire: 'огонь', water: 'вода', earth: 'земля', air: 'воздух', light: 'свет', dark: 'тьма', will: 'воля', physical: 'физический' };
  if (spell.damageBase !== undefined) {
    const damage = window.getSpellDamage(spell, caster);
    const isNonSpell = spell.abilityType === 'ability' || spell.abilityType === 'weapon-strike';
    const hasDebuff = caster && ((spell.abilityType === 'spell' && window.hasActiveState(caster, 'exhaustion'))
      || (isNonSpell && window.hasActiveState(caster, 'weakness')));
    const mult = hasDebuff && !spell.fixedDamage ? 0.8 : 1;
    const finalDamage = Math.floor(damage * mult);
    if (finalDamage >= 0) {
      const showFormula = window.shiftHeld && spell.damageBase !== undefined;
      const strCoefficient = caster?.tactics?.mode === 'economy' && spell.abilityType === 'weapon-strike' ? 0 : (spell.damagePerStr ?? 0);
      const fencingFormula = window.getFencingDamageCoefficient(spell, caster) ? ' + 0.5*ATT' : '';
      const damageText = showFormula && spell.isShieldBash ? 'AC щита'
        : showFormula && spell.id === 'slashing-strike' ? `125% × (${spell.damageBase} + ${strCoefficient}*STR${fencingFormula})`
        : showFormula && !spell.fixedDamage && !spell.isRune && !spell.isCyclone ? (isNonSpell ? `${spell.damageBase} + ${strCoefficient}*STR${fencingFormula}`
        : spell.damagePerCha !== undefined ? `${spell.damageBase} + ${spell.damagePerCha}*CHA` : `${spell.damageBase} + ${spell.damagePerInt ?? 0}*INT`)
        : spell.willTransfer ? String(finalDamage) : `${finalDamage} ${elements[spell.damageType] ?? spell.damageType}`;
      const isDamageModifiable = spell.damageBase !== undefined;
      const damageColor = showFormula || spell.fixedDamage ? '' : !isDamageModifiable ? '' : hasDebuff || isNonSpell && !window.getWeaponProficiency(spell,caster).strength ? '#ff4d4d' : '#4ade80';
      if (spell.pairedDamageType) {
        const amount = showFormula ? `(${damageText})` : finalDamage;
        addLine('Урон', [spell.damageType, spell.pairedDamageType].map(type => `${amount} ${elements[type]}`).join(' + '), damageColor);
      } else addLine(spell.willTransfer ? 'Урон / восстановление ОВ' : spell.charges ? 'Урон за заряд' : 'Урон', damageText, damageColor);
    }
  }
  if (spell.fearWPThreshold !== undefined) addLine('Эффект', `Страх на ${spell.durationBase} ход, если пройден порог после урона`);
  if (spell.threshold || spell.fearWPThreshold) addLine('Порог ОВ',
    `≤ ${spell.threshold ?? spell.fearWPThreshold}% от максимума, поправка за разницу CHA по 2 п.п. (до ±20 п.п.)`);
  if (spell.baseAccuracy !== undefined && (spell.abilityType === 'weapon-strike' || spell.isShot)) {
    const accuracy = window.shiftHeld ? spell.baseAccuracy : Math.max(0, window.getRawHitChance(spell, caster, null));
    const color = window.shiftHeld || accuracy === spell.baseAccuracy ? ''
      : accuracy > spell.baseAccuracy ? '#4ade80' : '#ff4d4d';
    addLine('Точность', `${accuracy}%`, color);
  }
  if ((spell.abilityType === 'weapon-strike' || spell.isShot) && (spell.baseCritChance ?? 0) > 0) {
    const baseCritChance = spell.id === 'backstab' ? 100 : spell.baseCritChance;
    // В книге нет конкретной цели: избыток точности против её уклонения не учитываем.
    const critChance = window.shiftHeld || !caster ? baseCritChance
      : Math.max(0, Math.min(100, baseCritChance + window.getWeaponProficiency(spell,caster).crit + window.getEffectiveStat(caster, 'cri')));
    const color = window.shiftHeld || critChance === baseCritChance ? ''
      : critChance > baseCritChance ? '#4ade80' : '#ff4d4d';
    addLine('Крит шанс', `${critChance}%`, color);
  }
  for (const part of spell.bonusDamage??[]) addLine('Дополнительный урон', `${part.damage} ${elements[part.damageType]??part.damageType}`, '#4ade80');
  const fireBonus = window.weaponFireBonus(spell, caster);
  if (!window.shiftHeld && fireBonus > 0) addLine('Дополнительный урон', `${fireBonus} огонь`, '#4ade80');
  const stoneBonus = window.getStoneEnchantment(spell, caster).damage;
  if (!window.shiftHeld && stoneBonus > 0) addLine('Дополнительный урон', `${stoneBonus} земля`, '#4ade80');
  if (spell.isHealHarm) addLine('Лечение', spell.healAmount);
  if (spell.isSummon) {
    addLine('Призыв', window.CREATURE_TEMPLATES[spell.summonType ?? 'lake-spirit'].name);
    addLine('Длительность', spell.permanentSummon ? 'Неограниченно' : spellTurnLabel(window.getSpellDuration(spell, caster)));
  }
  const effects = [];
  let effectColor;
  if (spell.isHealHarm) effects.push('Кровотечение [враг] / Снимает 1 стак кровотечения [союз]');
  else if (spell.effectDescription) effects.push(spell.effectDescription);
  else if (spell.stateId) effects.push(stateTypes.get(spell.stateId)?.name ?? spell.stateId);
  if (spell.appliesBurning) effects.push(stateTypes.get('burning').name);
  if (spell.id === 'fire-weapon') {
    const bonus = window.shiftHeld ? `${spell.weaponFireBase} + ${spell.effectValuePerLvl}*LVL` : window.weaponFireAmount(spell, caster);
    effects.push(`Дополнительный урон огнём при попадании — ${bonus}`);
  }
  if (spell.isElementalShield || spell.id === 'ice-armor') {
    const shieldAmount = Math.floor(spell.shieldAmount + (spell.effectValuePerLvl ?? 0) * (caster?.level ?? 1));
    const shieldText = window.shiftHeld ? `${spell.shieldAmount} + ${spell.effectValuePerLvl ?? 0}*LVL` : shieldAmount;
    if (spell.id === 'ice-armor') {
      effects.push(`+${shieldText} к физическому сопротивлению`, `+${shieldText} к сопротивлению воде`);
    } else effects.push(spell.damageType === 'physical' ? `Блокирует ${shieldText} ед. физического урона` : `Блокирует ${shieldText} ед. урона ${{ fire: 'огнём', water: 'водой', earth: 'землёй', air: 'воздухом' }[spell.damageType]}`);
    if (!window.shiftHeld && shieldAmount > spell.shieldAmount) effectColor = '#4ade80';
  }
  if (spell.isMembrane) {
    const esAmount = Math.floor(spell.esAmount + (spell.effectValuePerLvl ?? 0) * (caster?.level ?? 1));
    const esText = window.shiftHeld ? `${spell.esAmount} + ${spell.effectValuePerLvl ?? 0}*LVL` : esAmount;
    effects.push(`+${esText} ES, +${spell.evaAmount}% уклонения`);
    if (!window.shiftHeld && esAmount > spell.esAmount) effectColor = '#4ade80';
  }
  if (spell.isMpBuff) effects.push(`+${spell.mpAmount} MP`);
  if (effects.length) {
    effects.forEach((effect, index) => {
      if (index === 0) addLine('Эффекты', effect, effectColor);
      else { const line = document.createElement('p'); line.textContent = effect; tooltip.appendChild(line); }
    });
  }
  const surface = window.SurfaceLayer?.describe(spell);
  if (surface) addLine('Поверхность', surface);
  if (effects.length || spell.isStoneWall) {
    const duration = window.getSpellDuration(spell, caster);
    if (spell.isHealHarm) addLine('Длительность', `${spell.bleedDuration} [враг]`);
    else if (spell.isSkyShot) addLine('Длительность', '1 ход или до первого применения');
    else if (spell.durationBase !== undefined) {
      const showFormula = window.shiftHeld && (spell.durationPerInt ?? 0) !== 0;
      const durationText = showFormula ? `${spell.durationBase} + ${spell.durationPerInt ?? 0}*INT`
        : spellTurnLabel(duration);
      const baseDuration = spell.durationBase;
      const durationColor = window.shiftHeld ? '' : duration > baseDuration ? '#4ade80' : duration < baseDuration ? '#ff4d4d' : '';
      addLine(surface ? 'Длительность эффекта' : 'Длительность', durationText, durationColor);
    } else if (spell.bleedDuration !== undefined) addLine('Длительность', spellTurnLabel(spell.bleedDuration));
  }
  if (spell.charges) addLine('Количество зарядов', spell.charges);
  if (spell.cleanseCount) addLine('Количество снимаемых эффектов', spell.cleanseCount);
  addLine('КД', spell.maxCooldown === 0 ? 'отсутствует' : spellTurnLabel(spell.maxCooldown));
  if (spell.isRune) {
    addLine('Раз в ход', spell.maxUsesPerTurn);
    addLine('Запас', `${spell.maxUsesPerBattle} руны`);
  } else if (spell.maxUsesPerBattle !== undefined) {
    addLine('Раз за бой', spell.maxUsesPerBattle);
  } else if (spell.maxUsesPerTurn > 1) {
    addLine('Раз в ход', spell.maxUsesPerTurn);
  }
  const finalRange = caster ? window.effectiveSpellRange(spell, caster) : spell.range;
  // Минимальную границу сохраняем в обоих режимах; Shift использует базовый максимум.
  const baseRangeText = spell.minRange === undefined || spell.minRange === spell.range
    ? spell.range : `${spell.minRange}–${spell.range}`;
  const range = window.shiftHeld ? baseRangeText
    : spell.minRange > finalRange ? 'недоступно в Тумане'
    : spell.minRange === undefined || spell.minRange === finalRange ? finalRange : `${spell.minRange}–${finalRange}`;
  const rangeColor = window.shiftHeld ? ''
    : finalRange > spell.range ? '#4ade80' : finalRange < spell.range ? '#ff4d4d' : '';
  addLine('Дальность', `${range} [${spell.modifiable ? 'изменяемая' : 'неизменяемая'}]${spell.rangeShape === 'square' ? ' [включая диагональ]' : ''}${spell.isCharge || spell.isWaveStep || spell.isFireWall ? ' [прямая линия]' : ''}`, rangeColor);
  const areaLabel = spell.id === 'phantom' ? 'клетка суши' : spell.isStoneWall ? 'пустая проходимая клетка' : spell.isFireWall ? `перпендикулярная линия D${spell.aoeSize}` : spell.isCyclone || ['gelatinous-cube', 'ifrit'].includes(spell.summonType) ? 'пустая клетка' : spell.isRune ? 'проходимая клетка' : spell.isRing ? `кольцо D${spell.aoeSize}` : spell.isWaveStep ? 'пустая клетка'
    : spell.isGlobal ? 'вся карта' : spell.isCone ? `конус D${spell.aoeSize}` : spell.isDiamond ? `ромб D${spell.aoeSize}` : spell.aoeSize === 1 ? '1 клетка' : `квадрат D${spell.aoeSize}`;
  addLine('АОЕ', areaLabel);
  addLine('Цель', spell.id === 'cauterize' ? 'заклинатель' : spell.isWaveStep ? 'враги' : spell.id === 'lake-spirit' ? 'незанятая клетка суши'
    : { any: 'любая', ally: 'союзник', enemy: 'враг', none: 'нет' }[spell.target] ?? 'нет');
  addLine('LOS', spell.noLOS ? 'не требует' : 'требует');
  if (spell.restriction) addLine('Ограничение', spell.restriction);
  positionSpellTooltip(icon,spell,tooltip);
};

function positionSpellTooltip(icon,spell,tooltip) {
  document.body.appendChild(tooltip);
  // Предпочитаем свободную сторону; на узком экране — место сверху или снизу.
  const r = icon.getBoundingClientRect();
  let t = tooltip.getBoundingClientRect(), left, top;
  if (r.left >= t.width + 16) { left = r.left - t.width - 8; top = r.top; }
  else if (innerWidth - r.right >= t.width + 16) { left = r.right + 8; top = r.top; }
  else {
    const below = innerHeight - r.bottom - 16, above = r.top - 16;
    const useBelow = below >= above;
    tooltip.style.maxHeight = `${Math.max(0, useBelow ? below : above)}px`;
    t = tooltip.getBoundingClientRect();
    left = r.left;
    top = useBelow ? r.bottom + 8 : r.top - t.height - 8;
  }
  tooltip.style.left = `${Math.max(8, Math.min(left, innerWidth - t.width - 8))}px`;
  tooltip.style.top = `${Math.max(8, Math.min(top, innerHeight - t.height - 8))}px`;
  icon.setAttribute('aria-describedby', tooltip.id);
  spellTooltip = tooltip;
  window.spellTooltipIcon = icon;
  window.spellTooltipSpell = spell;
};

// Обновляем только бейдж, сохраняя сам слот, фокус и обработчики тултипа.
function updateCooldownBadge(slot, spell) {
  let badge = slot.querySelector('.cooldown-badge');
  if (!(spell.cooldown > 0)) {
    badge?.remove();
    return;
  }
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'cooldown-badge';
    badge.setAttribute('aria-hidden', 'true');
    slot.appendChild(badge);
  }
  badge.textContent = String(spell.cooldown);
}

// Показываем лимит за бой или несколько применений за ход; одиночный лимит скрываем.
function updateUsesBadge(slot, spell) {
  const perBattle = spell.maxUsesPerBattle > 0;
  const maximum = perBattle ? spell.maxUsesPerBattle : spell.maxUsesPerTurn;
  let badge = slot.querySelector('.uses-badge');
  if (!perBattle && !(spell.maxUsesPerTurn > 1)) {
    badge?.remove();
    return;
  }
  const used = perBattle ? (spell.usesTotal ?? 0) : (spell.usesThisTurn ?? 0);
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'uses-badge';
    badge.setAttribute('aria-hidden', 'true');
    slot.appendChild(badge);
  }
  badge.textContent = `${maximum - used}/${maximum}`;
}

// Ключ — объект, поэтому одноимённые кубы разных владельцев не пересекаются.
window.renderSpellPanel = function(resetPage = true) {
  if (resetPage) window.gameState.currentSpellPage = 0;
  hideSpellTooltip();
  document.getElementById('spells').replaceChildren();
  window.gameState.spellSlots.clear();
  const pages = getSpellPages();
  if (window.gameState.currentSpellPage >= pages.length) window.gameState.currentSpellPage = 0;
  const currentSpells = pages[window.gameState.currentSpellPage] ?? [];
  const grid = document.getElementById('spells');
  const emptyBook = window.gameState.maneuverBook && !currentSpells.length;
  grid.classList.toggle('empty-book',!!emptyBook);
  grid.setAttribute('aria-label',window.gameState.maneuverBook ? 'Маневры' : 'Заклинания');
  if (emptyBook) return;
  for (let i = 0; i < 20; i++) {
    const spell = currentSpells[i] ?? null;
    if (!spell) {
      const slot = document.createElement('div');
      slot.className = 'spell-slot';
      document.getElementById('spells').appendChild(slot);
      continue;
    }
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'spell-slot';
    if (spell.magicSchool) slot.classList.add(`school-${spell.magicSchool}`);
    slot.innerHTML = spell.svg;
    updateCooldownBadge(slot, spell);
    updateUsesBadge(slot, spell);
    slot.setAttribute('aria-label', window.HeroSkillRules.spellName(spell));
    slot.addEventListener('mouseenter', () => showSpellTooltip(slot, spell));
    slot.addEventListener('mouseleave', hideSpellTooltip);
    slot.addEventListener('focus', () => showSpellTooltip(slot, spell));
    slot.addEventListener('blur', hideSpellTooltip);
    slot.addEventListener('click', () => {
      if (window.gameState.isCasting) return;
      if (spell.maneuver) return window.Maneuvers.select(spell);
      if (!canPrepareSpell(spell)) return;
      hideSpellTooltip();
      window.gameState.suggestionTarget = null;
      window.gameState.preparedSpellId = spell.id;
      highlightSpellRange();
      updatePanel();
    });
    window.gameState.spellSlots.set(spell, slot);
    document.getElementById('spells').appendChild(slot);
  }


};

window.hideEffectTooltip = function() {
  effectTooltip?.remove();
  effectTooltip = null;
};

window.appendStateInteractionNotes = function(container, id) {
  const notes = window.getStateInteractionNotes?.(id) ?? [];
  if (!notes.length) return;
  const section = document.createElement('section');
  section.className = 'state-interactions';
  const title = document.createElement('strong');
  title.textContent = 'Взаимодействия';
  const list = document.createElement('ul');
  for (const note of notes) {
    const item = document.createElement('li');
    item.textContent = note;
    list.appendChild(item);
  }
  section.append(title, list);
  container.appendChild(section);
};

// Группируем только в интерфейсе. В бою у каждого стака свой источник и таймер.
function groupedStates(states) {
  const groups = new Map(), result = [];
  for (const state of states) {
    if (!stateTypes.get(state.id)?.stackable) {
      result.push(state);
      continue;
    }
    if (!groups.has(state.id)) {
      const group = { ...state, stacks: [] };
      groups.set(state.id, group);
      result.push(group);
    }
    groups.get(state.id).stacks.push(state);
  }
  for (const group of groups.values()) {
    group.stacks.sort((a,b) => (a.permanent ? Infinity : a.duration) - (b.permanent ? Infinity : b.duration));
    group.suppressed = group.stacks.every(s => s.suppressed);
  }
  return result;
}

function chillPenalty(tier) {
  if (!tier.ap) return 'Без эффекта';
  return [`−${tier.ap} ОД`, tier.mp && `−${tier.mp} ОП`,
    tier.extra && '+1 ОД за каждое платное действие, кроме манёвров за все ОД'].filter(Boolean).join(', ');
}

function stackTooltipLines(stacks) {
  const lines = ['Эффекты:'];
  if (stacks[0].id === 'chill') {
    lines.push(chillPenalty(window.chillTier(stacks)));
  } else {
    stacks.forEach((s,i) => lines.push(`${i+1}. ${s.description}`));
  }
  lines.push('Длительность:');
  stacks.forEach((s,i) => lines.push(`${i+1}. ${s.permanent ? 'Постоянно' : spellTurnLabel(s.duration)}`));
  return lines;
}

window.showEffectTooltip = function(icon, effect, kind = 'spell') {
  hideEffectTooltip();
  const tooltip = document.createElement('div');
  tooltip.className = 'effect-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  const title = document.createElement('strong');
  title.className = 'effect-title';
  title.textContent = effect.name ?? icon.getAttribute('aria-label') ?? 'Эффект';
  tooltip.appendChild(title);
  const n = kind === 'state' ? effect.duration : (effect.duration ?? effect.turnsLeft);
  // Для защиты выводим силу именно наложенного эффекта, а не шаблона заклинания.
  const spellDescription = effect.amount !== undefined
    ? effect.damageType === 'physical' ? `Блокирует ${effect.amount} ед. физического урона`
      : `Блокирует ${effect.amount} ед. урона стихии ${{ fire: 'огня', water: 'воды', earth: 'земли', air: 'воздуха' }[effect.damageType]}` : effect.description;
  if (effect.stacks) tooltip.classList.add('stack-tooltip');
  const lines = effect.stacks ? stackTooltipLines(effect.stacks) : kind === 'maneuver' ? [effect.description] : kind === 'state'
    ? [...(effect.description === undefined ? [] : [effect.description]),
      ...(effect.permanent || effect.positional ? [] : [`Длительность: ${spellTurnLabel(n)}`]),
      ...(effect.innate ? ['Врождённое'] : []), ...(effect.permanent ? ['Перманентное'] : []), ...(effect.unremovable ? [effect.id === 'weakness' ? 'Неснимаемая' : 'Неснимаемое'] : [])]
    : [...(spellDescription === undefined ? [] : [spellDescription]), `Длительность: ${spellTurnLabel(n)}${effect.isSkyShot ? ' или до первого применения' : ''}`,
      ...(effect.charges ? [`Осталось зарядов: ${effect.charges}`, `Урон за заряд: ${effect.damage} воздухом`] : []),
      `Источник: ${effect.casterName ?? 'Неизвестно'}`];
  for (const text of lines) {
    const line = document.createElement('p');
    line.textContent = text;
    if (effect.stacks && (text === 'Эффекты:' || text === 'Длительность:')) line.className = 'stack-heading';
    tooltip.appendChild(line);
  }
  if (kind === 'state' && effect.id !== 'chill') window.appendStateInteractionNotes(tooltip, effect.id);
  if (effect.suppressed) {
    const line = document.createElement('p');
    line.textContent = 'Неактивно';
    line.style.color = '#ff6b6b';
    line.style.marginTop = '6px';
    tooltip.appendChild(line);
  }
  document.body.appendChild(tooltip);
  // Сначала пробуем сбоку от иконки, на узком экране — снизу или сверху.
  const r = icon.getBoundingClientRect(), t = tooltip.getBoundingClientRect();
  let left, top;
  if (r.left - t.width >= 16) { left = r.left - t.width - 8; top = r.top; }
  else if (r.right + t.width + 16 <= innerWidth) { left = r.right + 8; top = r.top; }
  else { left = r.left; top = r.bottom + 8 + t.height <= innerHeight - 8 ? r.bottom + 8 : r.top - t.height - 8; }
  tooltip.style.left = `${scrollX + Math.max(8, Math.min(left, innerWidth - t.width - 8))}px`;
  tooltip.style.top = `${scrollY + Math.max(8, Math.min(top, innerHeight - t.height - 8))}px`;
  effectTooltip = tooltip;
};

window.renderEffectPanel = function() {
  const entity = window.gameState.entities.find(item => item.id === window.gameState.selectedEntityId);
  if (!entity) return;
  const effects = [...window.elementalShieldEffects(entity), ...entity.appliedEffects]
    .sort((a, b) => (a.appliedOrder ?? 0) - (b.appliedOrder ?? 0));
  const t = entity.tactics;
  const tactics = t ? [...t.pending,t.mode,t.reaction?.id,t.saved ? 'save' : null]
    .filter(id => id && !['gear','withdraw'].includes(id))
    .map(id => window.ManeuverCatalog.byId.get(id)) : [];
  const states = window.hasActiveState(entity, 'surrounded')
    ? [...entity.states, stateTypes.get('surrounded')] : entity.states;
  const key = JSON.stringify([entity.id, effects, states, tactics.map(m => m.id)]);
  // Не пересоздаём иконки на каждом mousemove: тултип остаётся стабильным.
  if (effectPanelKey === key) return;
  effectPanelKey = key;
  hideEffectTooltip();
  const spellEffects = document.getElementById('spell-effects');
  spellEffects.replaceChildren();
  const stateEffects = document.getElementById('state-effects');
  stateEffects.replaceChildren();
  for (const { effect, kind } of [
    ...effects.filter(item => item.sourceId).map(effect => ({ effect, kind: 'spell' })),
    ...groupedStates(states).map(effect => ({ effect, kind: 'state' })),
    ...tactics.map(effect => ({ effect, kind: 'maneuver' }))
  ]) {
    const icon = document.createElement('button');
    icon.type = 'button';
    icon.className = 'spell-slot effect-icon';
    if (kind === 'state' && (effect.suppressed || t?.mode === 'limit' && ['weakness','exhaustion'].includes(effect.id))) icon.classList.add('suppressed');
    const sourceSpell = window.gameState.entities.flatMap(item => item.availableSpells).find(item => item.id === effect.sourceId);
    const svg = effect.icon ?? effect.svg ?? sourceSpell?.svg;
    if (svg) icon.innerHTML = svg;
    else icon.textContent = '?';
    const label = effect.name ?? sourceSpell?.name ?? effect.sourceId;
    if (effect.stacks) {
      const badge = document.createElement('span');
      badge.className = 'stack-count';
      badge.textContent = effect.stacks.length;
      icon.appendChild(badge);
    }
    icon.setAttribute('aria-label', effect.stacks ? `${label} × ${effect.stacks.length}` : label);
    icon.addEventListener('mouseenter', () => showEffectTooltip(icon, effect, kind));
    icon.addEventListener('mouseleave', hideEffectTooltip);
    icon.addEventListener('focus', () => showEffectTooltip(icon, effect, kind));
    icon.addEventListener('blur', hideEffectTooltip);
    (kind === 'spell' ? spellEffects : stateEffects).appendChild(icon);
  }

};

window.selectEntity = function(id) {
  if (!window.gameState.entities.some(entity => entity.id === id && entity.hp > 0 && !window.Fog?.hidden(entity))) return;
  window.gameState.selectedEntityId = id;
  updatePanel();
};

window.showDefeatOverlay = function() {
  const overlay = document.getElementById('defeat-overlay');
  if (overlay?.hidden) window.gameState.turnVersion++; // Старые таймеры ИИ/пропуска больше не действуют.
  if (overlay) overlay.hidden = false;
  window.gameState.isCasting = true;
  window.gameState.isMoving = false;
  window.gameState.stepQueue = [];
  window.gameState.preparedSpellId = null;
  window.gameState.activeEntityId = null;
  window.gameState.battlefield.classList.remove('moving');
  window.clearHighlight?.();
  hideSpellTooltip();
  hideEffectTooltip();
  window.updatePanel();
};

window.updatePanel = function() {
  window.syncAISight?.();
  window.Fog?.syncView();
  window.turnQueue.sync();
  window.renderNextRoundQueue();
  // Завершение ранее начатого каста может сбросить isCasting; экран поражения сохраняет блокировку.
  if (document.getElementById('defeat-overlay')?.hidden === false) window.gameState.isCasting = true;
  const fieldHovered = window.gameState.entities.find(entity => entity.id === window.gameState.fieldHoveredEntityId);
  if (window.gameState.isHiddenFromPlayer(fieldHovered)) window.gameState.fieldHoveredEntityId = null;
  const queueHoveredId = window.gameState.queueHoveredEntityId ?? nextRoundHoveredEntityId;
  window.gameState.hoveredEntityId = queueHoveredId ?? window.gameState.fieldHoveredEntityId;
  if (window.gameState.selectedEntityId !== null && !window.gameState.entities.some(entity => entity.id === window.gameState.selectedEntityId && !window.Fog?.hidden(entity))) window.gameState.selectedEntityId = null;
  const displayedId = window.gameState.selectedEntityId ?? window.gameState.hoveredEntityId ?? window.gameState.activeEntityId;
  const displayed = window.gameState.entities.find(entity => entity.id === displayedId && !window.Fog?.hidden(entity));
  const viewingEffects = window.gameState.selectedEntityId !== null;
  if (viewingEffects) hideSpellTooltip();
  const pages = getSpellPages();
  const active = window.gameState.activeEntity();
  // Сохраняем даже пустые страницы, если раскладка задана на карте.
  const hasSpells = window.gameState.maneuverBook || !!active?.bookLayout ||
    pages.some(page => page.some(Boolean) || (active?.isSummon && page.length > 0));
  const canShowSpells = !!active && window.gameState.isAlly(active);
  document.getElementById('spells').hidden = viewingEffects || !hasSpells || !canShowSpells;
  window.gameState.spellPageControls.hidden = viewingEffects || !hasSpells || !canShowSpells || pages.length < 2;
  document.getElementById('spell-page-number').textContent = `${window.gameState.currentSpellPage + 1} / ${pages.length}`;
  window.gameState.previousSpellPageButton.disabled = window.gameState.nextSpellPageButton.disabled = pages.length < 2 || window.gameState.isCasting || window.gameState.isMoving;
  document.getElementById('effects-panel').hidden = !viewingEffects;
  if (viewingEffects) renderEffectPanel();
  else { effectPanelKey = null; hideEffectTooltip(); }
  const statColor = (current, key) => {
    const initial = displayed?.initialStats?.[key];
    if (initial === undefined) return undefined;
    if (key === 'sfc') {
      return current > initial ? '#ff4d4d' : current < initial ? '#166534' : undefined;
    }
    return current > initial ? '#166534' : current < initial ? '#ff4d4d' : undefined;
  };
  window.renderEquipment?.(active?.tactics?.mode === 'gear' ? active : displayed);
  const facingArrow = {up:'↑', down:'↓', right:'→', left:'←'}[displayed?.facing] ?? '';
  document.getElementById('character-name').textContent = displayed ? `${displayed.name} ${displayed.level} ур. ${facingArrow}` : (window.turnQueue.effect(window.gameState.activeEntityId)?.name
    ?? window.GelatinousCube?.bound.get(window.gameState.activeEntityId)?.name ?? '—');
  // Максимумы сравниваем со стартовыми; текущие AP/MP сохраняют подсветку бонуса хода.
  function statLabel(label) {
    const span = document.createElement('span');
    span.className = 'stat-label';
    span.textContent = label + ': ';
    return span;
  }
  for (const [stat, label, bonus] of [['hp', 'HP'], ['wp', 'WP'], ['ap', 'AP', 'bonusAP'], ['mp', 'MP', 'bonusMP']]) {
    const element = document.getElementById(stat);
    element.textContent = '';
    if (displayed) {
      const maxKey = `max${label}`;
      const maxValue = stat === 'wp' ? window.getEffectiveStat(displayed, maxKey) : displayed[maxKey];
      const current = document.createElement('span');
      current.textContent = `${stat === 'wp' ? window.getEffectiveStat(displayed, stat) : displayed[stat]}`;
      if (bonus && displayed[bonus] > 0) current.style.color = '#166534';
      const maximum = document.createElement('span');
      maximum.textContent = String(maxValue);
      maximum.style.color = statColor(maxValue, maxKey) ?? '';
      element.append(statLabel(label), current, document.createTextNode(' / '), maximum);
      if (bonus) element.append(' (' + (displayed[stat + 'Progress'] ?? 0) + '%)');
    } else element.textContent = '—';
  }
  const attributes = displayed?.attributes;
  const writeAttribute = (id, text, color) => {
    const element = document.getElementById(id);
    if (attributes && !id.startsWith('res-')) element.replaceChildren(statLabel(id.toUpperCase()), String(text));
    else element.textContent = attributes ? text : '—';
    // Сбрасываем прежний цвет при возврате к норме, смене цели или пустой панели.
    element.style.color = attributes ? color ?? '' : '';
  };
  for (const key of ['ra', 'vs', 'es', 'end', 'str', 'att', 'int', 'wis', 'cha', 'luc', 'ini']) {
    const value = window.getEffectiveStat(displayed, key);
    writeAttribute(key, `${value}`, statColor(value, key));
  }
  for (const key of ['cri', 'sfc', 'eva', 'blo']) {
    const value = window.getEffectiveStat(displayed, key);
    const base = key === 'eva' ? ` / ${window.getGuaranteedEvasions(displayed)}`
      : key === 'blo' ? ` / ${window.getGuaranteedBlocks(displayed)}` : '';
    writeAttribute(key, `${value}%${base}`, statColor(value, key));
  }
  const sccEl = document.getElementById('scc');
  const spellCastCount = displayed?.spellCastCount ?? 0;
  const maxSpellCasts = displayed?.maxSpellCasts ?? 0;
  writeAttribute('scc', `${spellCastCount} / ${maxSpellCasts}`);
  sccEl.style.color = displayed && spellCastCount >= maxSpellCasts ? '#ff4d4d' : '';
  const hcEl = document.getElementById('hc');
  const hitCount = displayed?.hitCount ?? 0;
  const maxHitCount = displayed?.maxHitCount ?? 0;
  writeAttribute('hc', `${hitCount} / ${maxHitCount}`);
  hcEl.style.color = displayed && hitCount >= maxHitCount ? '#ff4d4d' : '';
  for (const [key, label] of Object.entries({ ac: 'Броня', physical: 'Физика', fire: 'Огонь', water: 'Вода', air: 'Воздух', earth: 'Земля', mind: 'Разум', poison: 'Яд' })) {
    const id = `res-${key}`;
    const immune = window.isDamageImmune(displayed, key);
    const value = immune ? null : window.getEffectiveStat(displayed, key);
    let text = immune ? '∞' : String(value);
    if (key === 'ac' && attributes) {
      const sources = displayed.armorSources ?? [];
      const durability = sources.length ? ` [Пр.: ${sources.map(source => source.indestructible ? '∞' : source.durability).join(' | ')}]` : '';
      const element = document.getElementById(id);
      element.textContent = '';
      element.style.color = '';
      const number = document.createElement('span');
      number.textContent = String(value);
      if (sources.some(window.isArmorBroken)) number.style.color = '#ff4d4d';
      element.append(number, document.createTextNode(durability));
      text += durability;
    } else writeAttribute(id, text, immune ? undefined : statColor(value, key));
    document.getElementById(id).parentElement.setAttribute('aria-label', attributes ? `${label}: ${immune ? 'иммунитет' : text}` : `${label}: —`);
  }
  window.gameState.endTurnButton.disabled = !displayed || window.gameState.isMoving || window.gameState.isCasting || window.gameState.isSkippingTurn || window.isFrozen(window.gameState.activeEntity()) || window.isFeared?.(window.gameState.activeEntity()) || !window.activeMover();
  // Характеристики учитывают наведение, заклинания — только активного участника.
  for (const [id,book] of [['open-maneuvers',true],['open-spells',false]]) {
    const button = document.getElementById(id);
    button.disabled = window.gameState.endTurnButton.disabled || active?.tactics?.mode === 'gear';
    button.setAttribute('aria-pressed',String(!viewingEffects && !!window.gameState.maneuverBook === book));
  }
  for (const spell of window.gameState.maneuverBook ? (active?.maneuvers ?? []) : (active?.availableSpells ?? [])) {
    const slot = window.gameState.spellSlots.get(spell);
    if (!slot) continue; // Доступность обновляем только у слотов открытой страницы.
    updateCooldownBadge(slot, spell);
    updateUsesBadge(slot, spell);
    if (spell.maneuver) {
      const selected = window.gameState.preparedSpellId === spell.id;
      updateCooldownBadge(slot, {cooldown: active.tactics.used === spell.id && !spell.once ? spell.maxCooldown : 0});
      const t = active.tactics;
      slot.setAttribute('aria-disabled',String(!window.Maneuvers.available(active,spell)));
      slot.classList.toggle('prepared',selected);
      slot.classList.toggle('maneuver-active',t.pending.includes(spell.id) || t.mode === spell.id || t.reaction?.id === spell.id);
      slot.setAttribute('aria-pressed',String(selected));
      continue;
    }
    slot.disabled = !displayed || window.gameState.isCasting || !canPrepareSpell(spell);
    slot.classList.toggle('prepared', window.gameState.activeEntity()?.availableSpells.includes(spell) && window.gameState.preparedSpellId === spell.id);
    slot.setAttribute('aria-pressed', window.gameState.activeEntity()?.availableSpells.includes(spell) && window.gameState.preparedSpellId === spell.id ? 'true' : 'false');
  }
  for (const cube of window.GelatinousCube?.bound.values() ?? []) {
    cube.svg.style.visibility = window.Fog?.hidden(cube) ? 'hidden' : '';
  }
  for (const corpse of window.gameState.corpses ?? []) {
    corpse.element.style.visibility = window.Fog?.hidden(corpse) ? 'hidden' : '';
  }
  for (const entity of window.gameState.entities) {
    const hidden = window.gameState.isHiddenFromPlayer(entity);
    if (hidden !== entity.svg.classList.contains('entity-invisible')) window.clearHighlight();
    entity.svg.classList.toggle('entity-invisible', hidden);
    entity.svg.setAttribute('aria-hidden', String(hidden));
    entity.svg.classList.toggle('entity-hover', !hidden && (queueHoveredId === entity.id
      || (!window.gameState.preparedSpellId && window.gameState.fieldHoveredEntityId === entity.id)));
    const active = entity.id === window.gameState.activeEntityId;
    window.gameState.turnSlots.get(entity.id).classList.toggle('active', active);
    window.gameState.turnSlots.get(entity.id).setAttribute('aria-current', active ? 'true' : 'false');
    if (entity.isSummon && !entity.permanentSummon) {
      const slot = window.gameState.turnSlots.get(entity.id);
      if (slot) {
        let badge = slot.querySelector('.summon-badge');
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'summon-badge';
          slot.appendChild(badge);
        }
        badge.textContent = String(entity.summonDuration ?? 0);
      }
    }
  }
};

// Наведение учитывает видимую часть большого спрайта, выступающую за его клетку.
window.getFieldEntityAtPointer = function(x, y) {
  const entities = [...window.gameState.entities].sort((a, b) => b.position.y - a.position.y);
  return entities.find(entity => {
    if (entity.hp <= 0 || window.gameState.isHiddenFromPlayer(entity)) return false;
    const rect = entity.svg.getBoundingClientRect();
    const appearance = window.CREATURE_TEMPLATES[entity.type].appearance;
    const source = appearance.sourceSize ?? window.DEFAULT_CREATURE_SOURCE_SIZE;
    const pad = appearance.padding;
    return x >= rect.left + pad.left * rect.width / source.width
      && x <= rect.right - pad.right * rect.width / source.width
      && y >= rect.top + pad.top * rect.height / source.height
      && y <= rect.bottom - pad.bottom * rect.height / source.height;
  });
};
