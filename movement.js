// Движение, подсветка пути, смена ходов и удаление побеждённых.
// Состояние читается из window.gameState; боевые и UI-функции вызываются через window.*.
// При загрузке только объявляем функции: работа начинается после инициализации index.html.

window.scheduleBattleStep = function() {
  const version = window.gameState.battleVersion;
  setTimeout(() => {
    if (version === window.gameState.battleVersion) window.takeStep();
  }, window.gameState.STEP_MS);
};

window.buildPath = function(start, target, entity = window.gameState.activeEntity()) {
  if (window.isRooted(entity) || !window.gameState.canTraverse(start, entity, true) || !window.gameState.canStop(target, entity, true)) return null;
  const hasIce = window.gameState.surfaces?.size && [...window.gameState.surfaces.values()].includes('ice');
  const heuristic = point => Math.ceil((Math.abs(point.x - target.x) + Math.abs(point.y - target.y)) / (hasIce ? 2 : 1));
  const open = [{ ...start, g: 0, h: heuristic(start), parent: null, axis: null, turn: 0 }];
  const best = new Map([[window.gameState.keyOf(start), open[0]]]);
  const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  // A*: g учитывает вход на поверхность, на льду за 1 ОП можно пройти две клетки.
  // Чередование осей влияет только на выбор среди равных оценок,
  // поэтому не мешает находить кратчайшие обходные маршруты.
  while (open.length > 0) {
    open.sort((a, b) => (a.g + a.h) - (b.g + b.h) || a.h - b.h || a.turn - b.turn);
    const current = open.shift();
    if (current !== best.get(window.gameState.keyOf(current))) continue;
    if (current.x === target.x && current.y === target.y) {
      const path = [];
      for (let node = current; node.parent; node = node.parent) {
        if (node.slide) path.push(node.slide);
        path.push(node.entry);
      }
      return path.reverse();
    }
    for (const [dx, dy] of directions) {
      const entry = { x: current.x + dx, y: current.y + dy };
      if (!window.gameState.canTraverse(entry, entity, true)) continue;
      const slide = window.Surfaces?.slide(entity, current, entry, p => window.gameState.canStop(p, entity, true));
      // Clicking an ice tile requests entry there, including its forced landing.
      const next = slide && (entry.x !== target.x || entry.y !== target.y) ? slide : entry;
      const facing = current.parent ? window.directionTo(current.parent, current) : entity.facing;
      const g = current.g + window.gameState.stepCost(current, entry, entity, undefined, facing);
      const key = window.gameState.keyOf(next), previous = best.get(key);
      if (previous && previous.g <= g) continue;
      const axis = dx ? 'x' : 'y';
      const node = { ...next, entry, slide, g, h: heuristic(next), parent: current, axis,
        turn: axis === current.axis ? 1 : 0 };
      best.set(key, node);
      open.push(node);
    }
  }
  return null; // Свободная цель может быть отрезана препятствиями.
};

// Двигаться могут управляемые союзники.
// New control states can declare skipsTurn or blocksMovement on their template.
const turnSkippingStates = new Set(['freeze','sleep','fear','paralysis','petrification']);
window.mustSkipTurn = entity => entity.states.some(s => !s.suppressed
  && (s.duration > 0 || s.permanent || s.innate) && (s.skipsTurn || turnSkippingStates.has(s.id)));

window.activeMover = function() {
  if (window.gameState.isSkippingTurn) return undefined;
  return window.gameState.entities.find(entity => entity.id === window.gameState.activeEntityId && entity.hp > 0 && !window.isFrozen(entity) && !window.isFeared?.(entity)
    && window.gameState.isAlly(entity));
};

window.takeStep = function() {
  if (window.gameState.isCasting) return;
  const mover = window.activeMover();
  if (!window.gameState.isMoving || !mover || window.gameState.stepQueue.length === 0) return;
  const next = window.gameState.stepQueue[0];
  function finishMovement() {
    const done = () => {
      window.gameState.isMoving = false;
      window.gameState.battlefield.classList.remove('moving');
      window.updatePanel();
    };
    if (!window.playCreatureTravelEnd?.(mover, done)) done();
  }
  // Маршрут строился по известным препятствиям; перед шагом проверяем настоящую занятость.
  if (!window.gameState.canTraverse(next, mover) || (window.gameState.isFlying(mover)
      && !window.gameState.canFinishCrossing(window.gameState.stepQueue, mover))) {
    const blocker = window.gameState.entities.find(entity => entity.hp > 0
      && window.gameState.keyOf(entity.position) === window.gameState.keyOf(next)
      && window.gameState.isHiddenFrom(entity, mover));
    window.gameState.stepQueue = [];
    window.clearHighlight();
    if (blocker) {
      window.battleLog?.blocked();
      const cell = window.gameState.cells[mover.position.y * window.gameState.SIZE + mover.position.x];
      window.playBarrierAnimation?.(cell);
    }
    finishMovement();
    return;
  }
  const stepCost = window.gameState.stepCost(mover.position, next, mover);
  if (!next.freeSlide && stepCost > mover.mp) {
    window.gameState.stepQueue = [];
    finishMovement();
    return;
  }
  if (window.playCreatureTravelStart?.(mover, next, () => window.takeStep())) {
    window.updatePanel();
    return;
  }
  const previous = { ...mover.position };
  if (!window.CREATURE_TEMPLATES[mover.type]?.appearance?.animations) window.facePoint(mover, next);
  window.gameState.stepQueue.shift();
  mover.position = { x: next.x, y: next.y };
  mover.mp -= stepCost;
  window.Webs?.sync(mover);
  if (window.isRooted(mover)) window.gameState.stepQueue = [];
  if (mover.tactics) mover.tactics.spentMP = true;
  window.renderPosition();
  function finishStep(animated) {
    if (window.enterSpellTile(mover)) window.gameState.stepQueue = [];
    else if (mover.hp > 0) window.Surfaces?.checkSlide(mover, previous, next, window.gameState.stepQueue, 0);
    if (mover.hp <= 0) {
      window.removeDefeatedEntities();
      return;
    }
    if (window.gameState.stepQueue.length > 0) {
      if (animated) window.takeStep();
      else window.scheduleBattleStep();
    } else {
      finishMovement();
    }
    window.updatePanel();
  }
  if (window.playCreatureWalk?.(mover, previous, () => finishStep(true))) window.updatePanel();
  else finishStep(false);
};

window.endTurn = function() {
  if (document.getElementById('defeat-overlay')?.hidden === false) return;
  window.turnQueue.finishTurn();
  window.beginTurn();
};

window.beginTurn = function() {
  if (document.getElementById('defeat-overlay')?.hidden === false) return;
  window.gameState.isSkippingTurn = false;
  const entity = window.turnQueue.activate();
  window.gameState.suggestionTarget = null;
  window.gameState.maneuverBook = false;
  window.gameState.pendingConsumable = null;
  if (entity && !entity.automatic && !entity.engulfed) window.Maneuvers?.begin(entity);
  const version = ++window.gameState.turnVersion;
  window.gameState.preparedSpellId = null;
  if (!entity) {
    window.gameState.activeEntityId = null;
    window.renderSpellPanel();
    window.clearHighlight();
    window.updatePanel();
    return;
  }
  if (entity.engulfed) {
    const state = window.gameState;
    state.activeEntityId = entity.id;
    state.isSkippingTurn = true;
    window.clearHighlight();
    window.GelatinousCube.skip(entity);
    window.updatePanel();
    setTimeout(() => {
      if (version !== state.turnVersion || state.activeEntityId !== entity.id) return;
      window.GelatinousCube.finishSkip(entity);
      window.endTurn();
    }, 350);
    return;
  }
  if (entity.automatic) {
    const state = window.gameState;
    state.activeEntityId = entity.id;
    state.isSkippingTurn = true;
    window.clearHighlight();
    window.battleLog?.beginTurn(entity);
    entity.act();
    window.battleLog?.finishTurnStart();
    if (state.entities.some(unit => unit.hp <= 0)) window.removeDefeatedEntities();
    window.updatePanel();
    // Keep the active portrait visible through the slide, even if its owner dies.
    setTimeout(() => {
      if (version === state.turnVersion && state.activeEntityId === entity.id) window.endTurn();
    }, 450);
    return;
  }
  // Периодический урон Горения и Слабого яда срабатывает у цели, без отсчёта длительности.
  // При самоналожении сохраняем урон до истечения защит/ES и самого Горения.
  // Активируем получателя хода заранее, чтобы его смерть сразу передала ход после него.
  window.gameState.activeEntityId = entity.id;
  window.battleLog?.beginTurn(entity);
  window.Surfaces?.poisonDamage(entity);
  window.FireWall?.damage(entity);
  if (entity.hp <= 0) {
    window.removeDefeatedEntities();
    return;
  }
  for (const id of ['burning', 'weak-poison']) {
    const damageState = entity.states.find(state => state.id === id && !state.suppressed
      && (state.duration > 0 || state.permanent || state.innate));
    if (!damageState) continue;
    window.applyDamage({ damage: damageState.tickDamage, damageType: damageState.damageType }, entity);
    if (entity.hp <= 0) {
      window.removeDefeatedEntities();
      return;
    }
  }
  // Каждый активный стак обходит защиты и ES, но Заморозка сохраняет иммунитет к урону.
  if (!window.isFrozen(entity) && !window.isDamageImmune(entity, 'pure')) {
    for (const bleed of entity.states.filter(state => state.id === 'bleeding' && !state.suppressed
      && (state.duration > 0 || state.permanent || state.innate))) {
      entity.hp = Math.max(0, entity.hp - 2);
      window.Mind?.wake(entity);
      window.battleLog?.damage(entity, 2);
      const bleedCell = window.gameState.cells[entity.position.y * window.gameState.SIZE + entity.position.x];
      window.playDamageAnimation?.(bleedCell, 2);
      if (entity.hp <= 0) {
        window.removeDefeatedEntities();
        return;
      }
    }
  }
  // Проверяем ДО тика: последний ход Заморозки и Страха тоже пропускается.
  const fear = entity.states.find(effect => effect.id === 'fear' && !effect.suppressed);
  const fearSource = fear && window.gameState.entities.find(unit => unit.id === fear.casterId);
  window.gameState.isSkippingTurn = window.mustSkipTurn(entity);
  // Обычно тикают эффекты источника; Страх истекает в личный ход цели.
  window.tickCasterEffects(entity.id);
  window.Cyclones.tick(entity.id);
  if (window.gameState.entities.some(target => target.hp <= 0)) {
    window.removeDefeatedEntities();
    // Если ход сменился, beginTurn уже вызван удалением. Живой владелец продолжает без повторного тика.
    if (!window.gameState.entities.includes(entity) || window.gameState.turnVersion !== version) return;
  }
  // Начало личного хода обновляет только заклинания этого участника.
  if(entity._weaponSpellState && !entity.availableSpells.includes(entity._weaponSpellState)) { entity._weaponSpellState.usesThisTurn=0;entity._weaponSpellState.cooldown=Math.max(0,entity._weaponSpellState.cooldown-1); }
  for (const id of Object.keys(entity.expertCooldowns ?? {})) {
    entity.expertCooldowns[id] = Math.max(0, entity.expertCooldowns[id] - 1);
  }
  for (const spell of entity.availableSpells) {
    spell.usesThisTurn = 0;
    spell.cooldown = Math.max(0, spell.cooldown - 1);
  }
  window.gameState.activeEntityId = entity.id;
  window.renderSpellPanel();
  entity.ap = entity.maxAP;
  entity.mp = entity.maxMP;
  if (entity.tactics?.saved) {
    entity.ap++;
    entity.tactics.saved = false;
    window.battleLog?.bonus(entity, 'ОД');
  }
  entity.guaranteedEvasionsUsed = 0;
  entity.guaranteedBlocksUsed = 0;
  // Каждые 20 WIS или END уже дают +1 к maxAP или maxMP соответственно.
  // Остаток даёт по 5 единиц прогресса за очко в начале каждого личного хода.
  for (const [resource, stat, bonus] of [['ap', 'wis', 'bonusAP'], ['mp', 'end', 'bonusMP']]) {
    const key = resource + 'Progress';
    const remainder = Math.max(0, window.getEffectiveStat(entity, stat)) % 20;
    const total = (entity[key] ?? 0) + remainder * 5;
    entity[key] = total % 100;
    entity[bonus] = Math.floor(total / 100);
    entity[resource] += entity[bonus];
  }
  if (entity.bonusAP || entity.bonusMP) {
    if (entity.bonusAP) window.battleLog?.bonus(entity, 'ОД');
    if (entity.bonusMP) window.battleLog?.bonus(entity, 'ОП');
    const cell = window.gameState.cells[entity.position.y * window.gameState.SIZE + entity.position.x];
    if (entity.bonusAP) window.playBonusAnimation?.(cell, '+1 ОД', 0);
    if (entity.bonusMP) window.playBonusAnimation?.(cell, '+1 ОП', entity.bonusAP ? 1 : 0);
  }
  window.battleLog?.finishTurnStart();
  window.clearHighlight();
  window.updatePanel(); // HP не является ресурсом хода.
  if (fearSource && fearSource.hp > 0 && !window.mustSkipTurn(entity) && !window.isRooted(entity) && entity.mp > 0) {
    window.fleeFrom(entity, fearSource, version);
    return;
  }
  if (entity.ai && !window.gameState.isSkippingTurn) {
    window.runAI(entity);
    return;
  }
  if (window.gameState.isSkippingTurn) {
    // Участник с пропуском хода виден 100 мс, но действовать не может.

    setTimeout(() => {
      // Смерть или новая передача уже завершили этот ход: старый таймер не действует.
      if (version !== window.gameState.turnVersion) return;
      const index = window.gameState.entities.indexOf(entity);
      if (index === -1) {
        window.endTurn();
        return;
      }
      entity.ap = entity.maxAP;
      entity.mp = entity.maxMP;
      window.endTurn();
    }, 100);
  }
};

window.removeDefeatedEntities = function() {
  const activeIndex = window.gameState.entities.findIndex(entity => entity.id === window.gameState.activeEntityId);
  const activeBefore = window.gameState.entities[activeIndex];
  // Удаляем именно сущность по ID: одинаковые имена не связывают врагов.
  for (let i = window.gameState.entities.length - 1; i >= 0; i--) {
    const entity = window.gameState.entities[i];
    if (entity.hp > 0) continue;
    const hidden = window.gameState.isHiddenFromPlayer?.(entity) ?? false;
    window.GelatinousCube?.removeLinked(entity);
    window.battleLog?.removed(entity);
    window.stopCreatureAnimation?.(entity);
    window.removeCasterEffects(entity.id);
    if (!window.playCreatureDeath?.(entity, { hidden })) entity.svg.remove();
    window.gameState.turnSlots.get(entity.id).remove();
    window.gameState.turnSlots.delete(entity.id);
    window.turnQueue.remove(entity.id);
    if (window.gameState.selectedEntityId === entity.id) window.gameState.selectedEntityId = null;
    if (window.gameState.hoveredEntityId === entity.id) window.gameState.hoveredEntityId = null;
    if (window.gameState.fieldHoveredEntityId === entity.id) window.gameState.fieldHoveredEntityId = null;
    if (window.gameState.queueHoveredEntityId === entity.id) window.gameState.queueHoveredEntityId = null;
    window.gameState.entities.splice(i, 1);
    // Смерть владельца могла пометить духа в уже пройденной части массива.
    i = window.gameState.entities.length;
  }
  const activeDied = !!activeBefore && !window.gameState.entities.includes(activeBefore);
  const alliesAlive = window.gameState.entities.some(entity => entity.hp > 0 && window.gameState.isAlly(entity));
  if (!alliesAlive) {
    window.showDefeatOverlay?.();
    return;
  }
  if (activeDied || window.gameState.entities.length === 0) {
    window.gameState.isMoving = false;
    window.gameState.stepQueue = [];
    window.gameState.battlefield.classList.remove('moving');
    window.beginTurn(); // Смена активного участника происходит сразу, без повторного удаления из очереди.
  } else {
    window.updatePanel();
  }
};

window.highlightPath = function(path, mp, entity = window.gameState.activeEntity()) {
  window.clearHighlight();
  window.Surfaces.pathCost(path, entity, (point, cost) => {
    const cell = window.gameState.cells[point.y * window.gameState.SIZE + point.x];
    cell.classList.add(cost <= mp ? 'path-reachable' : 'path-over-budget');
    if (point.freeSlide) cell.classList.add('path-slide');
    window.gameState.highlightedCells.push(cell);
  });
};

window.clearHighlight = function() {
  window.gameState.aoeOverlay?.remove();
  window.gameState.aoeOverlay = null;
  for (const entity of window.gameState.entities) entity.svg?.classList?.remove('spell-target');
  window.clearTorchHighlight?.();
  for (const badge of window.gameState.effectBadges) badge.remove();
  window.gameState.effectBadges = [];
  for (const cell of window.gameState.highlightedCells) {
    cell.classList.remove('path-reachable', 'path-over-budget', 'path-slide', 'spell-aoe', 'spell-invalid');
  }
  window.gameState.highlightedCells = [];
  for (const cell of window.gameState.rangeHighlightedCells) cell.classList.remove('spell-range');
  window.gameState.rangeHighlightedCells = [];
  window.gameState.previewKey = null;
  window.gameState.spellPreviewCenter = null;
  window.gameState.costLabel.remove();
};

window.cancelSpell = function() {
  window.gameState.suggestionTarget = null;
  window.gameState.pendingConsumable = null;
  window.gameState.preparedSpellId = null;
  window.clearHighlight();
  window.updatePanel();
};
