// Вода.
SPELL_SCHOOLS.water = [{
  id: 'lake-spirit', name: 'Дух озера', abilityType: 'spell', level: 1, magicSchool: 'water',
  description: 'Призывает левитирующий шар воды. Дух озера наносит слабый урон водой на небольшой дистанции. Исчезает, получив 1 атаку.',
  durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 4,
  range: 1, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { apCost: 2, maxCooldown: 2, range: 2 },
  isSummon: true, requiresEmptyCell: true, target: 'none',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="22" r="12" fill="#2a7fff" stroke="#a0d4ff" stroke-width="2"/><ellipse cx="15" cy="17" rx="3" ry="2" fill="#d0f4ff" opacity=".7"/><path d="M8 14 Q14 8 22 10" fill="none" stroke="#a0d4ff" stroke-width="1.5" opacity=".6"/><path d="M20 6 V2 M14 4 L20 2 L26 4" fill="none" stroke="#c3ffff" stroke-width="2" stroke-linecap="round"/></svg>`
}, {
  surfaceAction: 'frost',
  id: 'deep-freeze', name: 'Глубокая заморозка', abilityType: 'spell', level: 3, magicSchool: 'water',
  stateId: 'freeze', durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 4,
  range: 5, minRange: 1, modifiable: true, isAOE: false, aoeSize: 1,
  target: 'enemy', canCastOnAnyCell: true,
  effectDescription: 'Заморозка',
  svg: FREEZE.icon
}, {
  id: 'liquid-membrane', name: 'Жидкая мембрана', abilityType: 'spell', level: 1, magicSchool: 'water',
  description: 'Дает союзной цели бонусное уклонение и энергощит.',
  durationBase: 2, durationPerInt: 0.05, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 0, modifiable: true, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 1, range: 5, esAmount: 8 },
  isMembrane: true, target: 'ally', esAmount: 4, effectValuePerLvl: 0.25, evaAmount: 10,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><radialGradient id="membrane-glow"><stop offset="0" stop-color="#e8ffff" stop-opacity=".25"/><stop offset=".75" stop-color="#70d4eb" stop-opacity=".5"/><stop offset="1" stop-color="#d3b4ff" stop-opacity=".8"/></radialGradient></defs><circle cx="20" cy="20" r="17" fill="url(#membrane-glow)" stroke="#a7f4ed" stroke-width="2"/><path d="M9 16 Q10 8 18 7 M24 33 Q32 31 33 24" fill="none" stroke="#ffdfae" stroke-width="2" stroke-linecap="round"/></svg>`
}, {
  surfaceAction: 'puddle',
  id: 'rain', name: 'Дождь', abilityType: 'spell', level: 1, magicSchool: 'water',
  description: 'Накладывает на все цели в области действия Влагу. Создает Водную поверхность.',
  stateId: 'wet', durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 4, minRange: 0, modifiable: false, noLOS: true, isAOE: true, aoeSize: 3,
  expert: { apCost: 2, range: 6 },
  isRain: true, target: 'any',
  effectDescription: 'Влага',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 22 Q1 21 4 14 Q6 9 12 11 Q13 2 22 5 Q29 4 31 12 Q39 11 37 19 Q36 23 30 22 Z" fill="#427fb6" stroke="#a0d4ff" stroke-width="2"/><path d="M11 27 L8 33 M21 27 L18 36 M31 27 L28 33" fill="none" stroke="#58b5ff" stroke-width="3" stroke-linecap="round"/></svg>`
}, {
  surfaceAction: 'frost',
  id: 'ice-arrow', name: 'Ледяная стрела', abilityType: 'spell', level: 1, magicSchool: 'water', isShot: true,
  description: 'Наносит водой по одиночной цели и накладывает на нее Охлаждение. Если на клетке нет цели - замораживает поверхность.',
  damageBase: 2, damagePerInt: 1, damageType: 'water', baseAccuracy: 80, baseCritChance: 10,
  stateId: 'chill', durationBase: 2, durationPerInt: 0, stackable: true,
  apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
  range: 5, minRange: 1, modifiable: true, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { damageBase: 4, range: 6 },
  target: 'any',
  effectDescription: 'Охлаждение',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 34 L29 12" stroke="#bcefff" stroke-width="4"/><path d="M19 11 L36 4 L29 21 L27 13 Z" fill="#80dcff" stroke="#e3faff" stroke-width="2"/><path d="M4 26 L12 28 L14 36 M7 22 L15 24 L18 33" fill="none" stroke="#5aaad6" stroke-width="3"/><path d="M28 4 V14 M23 9 H33" stroke="#f0fdff" stroke-width="1.5"/></svg>`
}, {
  id: 'water-shield', name: "Защита от Воды", abilityType: 'spell', level: 1, magicSchool: 'water',
  description: "Союзная цель блокирует часть урона от воды.",
  damageType: 'water',
  durationBase: 3, durationPerInt: 0.05, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 0, modifiable: true, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 1, range: 5, shieldAmount: 5 },
  isElementalShield: true, target: 'ally', shieldAmount: 2, effectValuePerLvl: 0.25,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 10 L20 3 L33 10 L31 27 Q28 34 20 38 Q12 34 9 27 Z" fill="#2465a5" stroke="#90ddff" stroke-width="2"/><path d="M20 12 Q10 25 16 28 Q20 32 24 28 Q30 25 20 12 Z" fill="#9ce7ff"/></svg>`
}, {
  surfaceAction: 'frost',
  id: 'frost-ring', name: 'Кольцо Холода', abilityType: 'spell', level: 2, magicSchool: 'water', isShot: false,
  description: 'Наносит урон водой в кольце и накладывает Охлаждение. Замораживает поверхности.',
  damageBase: 4, damagePerInt: 1, damageType: 'water', stackable: true,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 1,
  range: 5, minRange: 0, modifiable: true, noLOS: true,
  isAOE: true, aoeSize: 3, target: 'any', isRing: true, canCastOnAnyCell: true,
  stateId: 'chill', durationBase: 2, durationPerInt: 0, appliesAreaState: true,
  iconPath: 'assets/homm2/spells/spell-frost-ring.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-frost-ring.png" width="64" height="64"/></svg>`
}, {
  id: 'wave-step', name: 'Волновой Шаг', abilityType: 'spell', level: 2, magicSchool: 'water', isShot: false,
  description: 'Заклинатель принимает форму волны и перемещается по прямой линии на небольшое расстояние, нанося урон всем вражеским существам на пути.',
  damageBase: 8, damagePerInt: 1, damageType: 'water', stackable: false,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 4, minRange: 1, modifiable: false, noLOS: true,
  isAOE: true, aoeSize: 1, target: 'enemy',
  isWaveStep: true, requiresEmptyCell: true, canCastOnAnyCell: true,
  iconPath: 'assets/homm2/spells/spell-wave-step.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-wave-step.png" width="64" height="64"/></svg>`
}, {
  id: 'summon-gelatinous-cube', name: 'Призвать желатиновый куб', abilityType: 'spell',
  level: 2, magicSchool: 'water', description: 'Призывает Желатиновый куб.',
  isShot: false, stackable: false, apCost: 4, maxCooldown: 5, maxUsesPerTurn: 1,
  durationBase: 3, durationPerInt: 0, minRange: 1, range: 3, modifiable: false, noLOS: false,
  isAOE: false, aoeSize: 1, target: 'none', isSummon: true, summonType: 'gelatinous-cube',
  requiresEmptyCell: true, iconPath: 'assets/homm2/spells/spell-summon-gelatinous-cube.png',
  svg: '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-summon-gelatinous-cube.png" width="64" height="64"/></svg>'
}, {
  id: 'ice-armor', name: 'Ледяная броня', abilityType: 'spell', level: 2, magicSchool: 'water',
  description: 'Повышает сопротивление союзника физическому урону и воде. При попадании в ближнем бою враг получает 1 стак Охлаждения на 2 хода.',
  apCost: 3, maxCooldown: 2, maxUsesPerTurn: 1, durationBase: 3, durationPerInt: 0, stackable: false,
  range: 4, minRange: 1, modifiable: true, noLOS: false, target: 'ally', isShot: false, isAOE: false, aoeSize: 1,
  shieldAmount: 2, effectValuePerLvl: 0.25, chillDuration: 2,
  iconPath: 'assets/homm2/spells/spell-ice-armor.png',
  svg: '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-ice-armor.png" width="64" height="64"/></svg>'
}, {
  id: 'icing', costsChill: true, name: 'Обледенение', abilityType: 'spell', level: 1, magicSchool: 'water',
  description: 'Покрывает оружие противника льдом. Атаки оружием требуют на 1 ОД больше.',
  effectDescription: '+1 ОД к стоимости атаки оружием',
  apCost: 2, maxCooldown: 2, maxUsesPerTurn: 1, durationBase: 1, durationPerInt: 0, stackable: false,
  range: 6, minRange: 1, modifiable: false, noLOS: false, target: 'enemy', isShot: false, isAOE: false, aoeSize: 1,
  iconPath: 'assets/homm2/spells/spell-icing.png',
  svg: '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-icing.png" width="64" height="64"/></svg>'
}, {
  id: 'frozen-ground', name: 'Стылая земля', abilityType: 'spell', level: 2, magicSchool: 'water',
  description: 'Накладывает на оппонента Примерзание, пока он стоит на Ледяной поверхности.',
  stateId: 'icebound', effectDescription: 'Примерзание', costsChill: true, requiresIce: true,
  apCost: 3, maxCooldown: 3, maxUsesPerTurn: 1, durationBase: 1, durationPerInt: 0.025, stackable: false,
  range: 4, minRange: 1, modifiable: false, noLOS: true, target: 'enemy', isShot: false, isAOE: false, aoeSize: 1,
  iconPath: 'assets/homm2/spells/spell-frozen-ground.png',
  svg: '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-frozen-ground.png" width="64" height="64"/></svg>'
}];
