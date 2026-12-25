// Единый контейнер состояния: изменяемые значения хранятся только в его свойствах.
// Карта и существа заполняются загрузчиком init.js; подключение идёт после разметки DOM.
window.gameState = {
  SIZE: 12, // Ширина поля и шаг строки в массиве cells.
  HEIGHT: 12,
  STEP_MS: 90,
  entities: [],
  corpses: [],
  cells: [],
  terrain: new Map(),
  webs: new Map(),
  surfaces: new Map(),
  terrainCanvas: null,
  mapType: 'surface',
  lighting: null,
  battleMap: null,
  mapObjects: [],
  obstacles: new Map(),
  turnOrderIds: [],
  roundNumber: 0,
  attackingTeam: 'ally', // По умолчанию атакует команда игрока.
  activeEntityId: null,
  isMoving: false,
  isCasting: false, // Блокировка действий до завершения визуального эффекта.
  isSkippingTurn: false, // В том числе последний ход самоналоженной Заморозки.
  preparedSpellId: null,
  selectedEntityId: null,
  hoveredEntityId: null,
  // Источники наведения разделены: очередь имеет приоритет над полем.
  fieldHoveredEntityId: null,
  queueHoveredEntityId: null,
  currentSpellPage: 0,
  effectOrder: 0, // Порядок наложения, независимый от номера хода.
  stepQueue: [],
  turnVersion: 0, // Защита от таймеров предыдущего хода.
  battleVersion: 0, // Загрузка карты отменяет действия предыдущего боя.
  highlightedCells: [],
  rangeHighlightedCells: [],
  effectBadges: [],
  suggestionTarget: null,
  previewKey: null,
  spellPreviewCenter: null,
  aoeOverlay: null,

  // DOM-ссылки и коллекции элементов интерфейса.
  battlefield: document.getElementById('battlefield'),
  turnOrder: document.getElementById('turn-order'),
  turnSlots: new Map(),
  endTurnButton: document.getElementById('end-turn'),
  spellPageControls: document.getElementById('spell-pages'),
  previousSpellPageButton: document.getElementById('spell-page-prev'),
  nextSpellPageButton: document.getElementById('spell-page-next'),
  spellSlots: new Map(),
  costLabel: document.createElement('span'),

  // Утилиты читают актуальные свойства контейнера, а не снимки при загрузке скрипта.
  keyOf: ({ x, y }) => `${x},${y}`,
  isWater: terrain => terrain === 'deep-water' || terrain === 'shallow-water',
  isFlying: entity => !!entity?.states && (!!window.hasActiveState?.(entity, 'flight')
    || !!window.hasActiveState?.(entity, 'polymorph-bat')),
  entryCost(point, entity = gameState.activeEntity()) {
    // Even flying units cannot cross a solid wall.
    if (gameState.obstacles.get(gameState.keyOf(point)) === 'stone-wall') return Infinity;
    const terrain = gameState.terrain.get(gameState.keyOf(point));
    if (gameState.isWater(terrain)) {
      return entity && (window.hasActiveState?.(entity, 'levitation') || gameState.isFlying(entity)) ? 1 : Infinity;
    }
    const base = { grass: 1, dirt: 1, 'monastery-floor': 1, 'cave-earth': 1, 'wooden-floor': 1, sand: 2, swamp: 2 }[terrain] ?? Infinity;
    if (gameState.surfaces.get(gameState.keyOf(point)) !== 'mire') return base;
    return gameState.isFlying(entity) ? base : base + 1;
  },
  pathStepCost(path, index, entity) {
    const from = path[index - 1] ?? entity.position;
    const facing = index ? window.directionTo(path[index - 2] ?? entity.position, from, entity.facing) : entity.facing;
    return gameState.stepCost(from, path[index], entity, gameState.entities, facing);
  },
  pathCost: (path, entity = gameState.activeEntity()) => window.Surfaces?.pathCost(path, entity) ?? path.reduce((cost, point, index) =>
    cost + gameState.pathStepCost(path, index, entity), 0),
  isFullyLit(point) {
    return (window.BattleLighting?.at(gameState.lighting, point.x, point.y) ?? 1) >= 1;
  },
  isInvisible(entity) {
    return !!entity?.states && (!!window.hasActiveState?.(entity, 'invisibility')
      || (!!window.hasActiveState?.(entity, 'shadow-invisibility') && !gameState.isFullyLit(entity.position)));
  },
  isHiddenFrom(entity, observer) {
    return !!entity && !!observer && gameState.isAlly(entity) !== gameState.isAlly(observer)
      && (gameState.isInvisible(entity) || !!window.Fog?.obscures(observer.position, entity.position));
  },
  isHiddenFromPlayer(entity) {
    return !!entity && !gameState.isAlly(entity)
      && (gameState.isInvisible(entity) || !!window.Fog?.hidden(entity));
  },
  // Планирование игнорирует скрытых противников; физическая занятость клетки — никогда.
  isFree: ({ x, y }, entity = gameState.activeEntity(), ignoreHidden = false) => x >= 0 && x < gameState.SIZE && y >= 0 && y < gameState.HEIGHT
    && Number.isFinite(gameState.entryCost({ x, y }, entity)) && gameState.obstacles.get(`${x},${y}`) !== 'crate'
    && !gameState.entities.some(other => other.id !== (entity?.id ?? gameState.activeEntityId)
      && !(ignoreHidden && gameState.isHiddenFrom(other, entity))
      && other.position.x === x && other.position.y === y),
  // Flight bypasses occupants, never terrain walls, void or map bounds.
  canTraverse(point, entity = gameState.activeEntity(), ignoreHidden = false) {
    return gameState.isFree(point, entity, ignoreHidden) || (gameState.isFlying(entity)
      && point.x >= 0 && point.x < gameState.SIZE && point.y >= 0 && point.y < gameState.HEIGHT
      && Number.isFinite(gameState.entryCost(point, entity)));
  },
  canStop(point, entity = gameState.activeEntity(), ignoreHidden = false) {
    return !gameState.isWater(gameState.terrain.get(gameState.keyOf(point)))
      && gameState.isFree(point, entity, ignoreHidden);
  },
  // Before entering a non-stopping stretch, reserve enough MP to get out.
  // This also handles a hidden occupant at the planned landing cell.
  canFinishCrossing(path, entity) {
    let cost = 0;
    for (const [index, point] of path.entries()) {
      if (!gameState.canTraverse(point, entity)) return false;
      cost += gameState.pathStepCost(path, index, entity);
      if (cost > entity.mp) return false;
      if (gameState.canStop(point, entity)) return true;
    }
    return false;
  },
  activeEntity() {
    return gameState.entities.find(entity => entity.id === gameState.activeEntityId);
  },
  isAlly: entity => entity.isSummon === true || entity.team === 'ally'
    || (entity.team === undefined && ['wizard', 'monk', 'warrior', 'archer', 'halfling', 'druid'].includes(entity.type)),
};
