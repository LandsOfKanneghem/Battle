// Воздух.
SPELL_SCHOOLS.air = [{
  id: 'teleport', name: 'Перемещение', abilityType: 'spell', level: 3, magicSchool: 'air',
  description: 'Заклинатель телепортируется в указанную клетку.',
  stackable: false,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 5, minRange: 1, modifiable: false, noLOS: true, isAOE: false, aoeSize: 1,
  isTeleport: true, requiresEmptyCell: true, target: 'none',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="14" fill="none" stroke="#a7eced" stroke-width="2" stroke-dasharray="4 3"/><path d="M20 6 V14 M14 10 L20 16 L26 10" fill="none" stroke="#c3ffff" stroke-width="2.5" stroke-linecap="round"/><path d="M20 34 V26 M14 30 L20 24 L26 30" fill="none" stroke="#c3ffff" stroke-width="2.5" stroke-linecap="round"/><circle cx="20" cy="20" r="3" fill="#86e8ff"/></svg>`
}, {
  id: 'water-walk', name: 'Хождение по воде', abilityType: 'spell', level: 2, magicSchool: 'air',
  description: 'Накладывает Левитацию на союзную цель.',
  stateId: 'levitation', durationBase: 1, durationPerInt: 0, stackable: false,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 4,
  range: 0, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  target: 'ally',
  effectDescription: 'Левитация',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 24 Q10 18 20 20 Q30 22 36 18 M4 30 Q10 24 20 26 Q30 28 36 24" fill="none" stroke="#6fbaff" stroke-width="2"/><path d="M20 4 Q22 10 26 12 Q32 15 30 20 Q28 26 20 26 Q12 26 10 20 Q8 15 14 12 Q18 10 20 4 Z" fill="#d5edf6" stroke="#829ea9" stroke-width="2"/></svg>`
}, {
  id: 'haste', name: 'Ускорение', abilityType: 'spell', level: 1, magicSchool: 'air',
  description: 'Накладывает на союзную цель Скорость.',
  stateId: 'speed', durationBase: 2, durationPerInt: 0.025, stackable: false,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 4, minRange: 0, modifiable: true, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 2, range: 5 },
  target: 'ally',
  effectDescription: 'Скорость',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M3 12 H26 Q36 12 33 6 Q30 2 27 6 M4 20 H32 Q40 20 36 27 Q32 31 29 26 M6 29 H20 Q28 29 23 35" fill="none" stroke="#a7eced" stroke-width="3" stroke-linecap="round"/></svg>`
}, {
  id: 'wind-rose', name: 'Роза ветров', abilityType: 'spell', level: 1, magicSchool: 'air',
  description: 'Отталкивает существ, стоящих на соседних клетках от целевой клетки, на расстояние 1 клетки, если это возможно.',
  stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 3,
  // Подсвечиваем только центр; толчок проверяет четыре соседние клетки отдельно.
  range: 4, minRange: 0, modifiable: false, noLOS: true, isAOE: true, aoeSize: 1,
  expert: { maxCooldown: 2, range: 5 },
  isWindRose: true, target: 'any',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="13" fill="none" stroke="#70aebc" stroke-width="2"/><path d="M20 2 L24 16 L38 20 L24 24 L20 38 L16 24 L2 20 L16 16 Z" fill="#b8f3f5" stroke="#498998"/><path d="M20 8 V32 M8 20 H32" stroke="#fff" stroke-width="2"/><circle cx="20" cy="20" r="3" fill="#447d99"/></svg>`
}, {
  id: 'sparks', name: 'Искры', abilityType: 'spell', level: 1, magicSchool: 'air', isShot: true,
  description: 'Наносит урон воздухом по одиночной цели, от нее отскакивает 2 искры в ближайшие цели на расстоянии 3 клеток, наносящие половину урона (несколько искр в одну цель отлететь не могут).',
  damageBase: 2, damagePerInt: 1, damageType: 'air', baseAccuracy: 80, baseCritChance: 10,
  stackable: false,
  apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
  range: 5, minRange: 1, modifiable: true, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { damageBase: 4, range: 6 },
  isSparks: true, target: 'any', sparkRadius: 3, sparkCount: 2,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M23 2 L9 22 H19 L15 38 L33 15 H23 Z" fill="#ffe36b" stroke="#fff5be" stroke-width="1.5"/><path d="M7 5 L3 12 L9 11 M34 28 L38 23 M32 35 L37 37 M8 30 L3 34" fill="none" stroke="#83eaff" stroke-width="2.5" stroke-linecap="round"/></svg>`
}, {
  id: 'sky-shot', name: 'Выстрел в небо', abilityType: 'spell', level: 1, magicSchool: 'air',
  description: 'Следующая дальнобойная атака цели или заклинание с типом Выстрел не требует LOS, а дальность применения увеличивается (если дальность атаки или заклинания модифицируема).',
  durationBase: 1, durationPerInt: 0, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 1, range: 5 },
  isSkyShot: true, target: 'ally',
  effectDescription: 'Следующая дальнобойная атака цели или заклинание с типом Выстрел не требует LOS, а ее дальность увеличивается на 2 клетки.',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 29 Q0 27 4 23 Q7 20 11 22 Q12 16 18 18 Q24 16 27 22 Q35 20 36 27 Q35 31 29 30 Z" fill="#729cbf" stroke="#c4e7ff"/><path d="M20 35 V6 M11 15 L20 5 L29 15" fill="none" stroke="#ffe7a0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 3 V11 M28 7 H36" stroke="#d5f8ff" stroke-width="2"/></svg>`
}, {
  id: 'air-shield', name: "Защита от Воздуха", abilityType: 'spell', level: 1, magicSchool: 'air',
  description: "Союзная цель блокирует часть урона от воздуха.",
  damageType: 'air',
  durationBase: 3, durationPerInt: 0.05, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 0, modifiable: true, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 1, range: 5, shieldAmount: 5 },
  isElementalShield: true, target: 'ally', shieldAmount: 2, effectValuePerLvl: 0.25,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 10 L20 3 L33 10 L31 27 Q28 34 20 38 Q12 34 9 27 Z" fill="#72aebc" stroke="#d3ffff" stroke-width="2"/><path d="M12 18 H24 Q30 18 27 14 Q25 11 23 14 M11 23 H28 Q33 23 29 27 M15 28 H21" fill="none" stroke="#e3ffff" stroke-width="2" stroke-linecap="round"/></svg>`
}, {
  id: 'lightning-bolt', name: 'Молния', abilityType: 'spell', level: 2, magicSchool: 'air', isShot: false,
  description: 'Наносит высокий урон воздухом по одиночной цели.',
  damageBase: 8, damagePerInt: 1.5, damageType: 'air', stackable: false,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 1,
  range: 5, minRange: 1, modifiable: false, noLOS: true,
  isAOE: false, aoeSize: 1, target: 'any',
  iconPath: 'assets/homm2/spells/spell-lightning-bolt.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-lightning-bolt.png" width="64" height="64"/></svg>`
}, {
  id: 'cyclone', name: 'Циклон', abilityType: 'spell', level: 2, magicSchool: 'air',
  description: 'Создаёт вихрь, который медленно движется к ближайшему врагу, поражает все цели в радиусе 1 клетки и снижает их точность.',
  damageBase: 8, fixedDamage: true, damageType: 'air', accuracyPenalty: -20,
  effectDescription: '−20% к точности на 1 ход', durationBase: 3, durationPerInt: 0,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 5,
  minRange: 2, range: 4, modifiable: false, noLOS: true,
  target: 'none', isCyclone: true, requiresEmptyCell: true, isAOE: true, aoeSize: 3,
  iconPath: 'assets/homm2/spells/spell-cyclone.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-cyclone.png" width="64" height="64"/></svg>`
}, {
  id: 'weightlessness', name: 'Наложить невесомость', abilityType: 'spell', level: 2, magicSchool: 'air',
  description: 'Накладывает на цель Невесомость.',
  stateId: 'light', durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 5, minRange: 0, modifiable: false, noLOS: true, isAOE: false, aoeSize: 1,
  target: 'any',
  iconPath: 'assets/homm2/spells/spell-weightlessness.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-weightlessness.png" width="64" height="64"/></svg>`
}, {
  id: 'static-charge', name: 'Статический заряд', abilityType: 'spell', level: 1, magicSchool: 'air',
  description: 'Каждый раз, когда по союзной цели совершают атаку ближнего боя, атакующий получает урон воздухом от одного заряда. Количество зарядов ограничено.',
  durationBase: 2, durationPerInt: 0, stackable: false,
  damageBase: 3, damagePerInt: 0.5, damageType: 'air', charges: 2,
  effectDescription: 'Ответный урон воздухом при атаке ближнего боя',
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 5, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  target: 'ally',
  iconPath: 'assets/homm2/spells/spell-static-charge.png?v=2',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-static-charge.png?v=2" width="64" height="64"/></svg>'
}, {
  id: 'fog', name: 'Туман', abilityType: 'spell', level: 2, magicSchool: 'air',
  description: 'Создаёт Туман. Снаружи видно сквозь Туман, но противники внутри него скрыты. Изнутри видны только соседние клетки по вертикали и горизонтали. Циклон рассеивает Туман.',
  effectDescription: 'В Тумане дальность всех заклинаний ограничена 1 клеткой, включая заклинания по области и без LOS. Скрытую цель выбрать нельзя.',
  durationBase: 2, durationPerInt: 0, apCost: 3, maxCooldown: 4, maxUsesPerTurn: 1,
  minRange: 0, range: 5, modifiable: false, noLOS: true,
  target: 'none', createsFog: true, isAOE: true, aoeSize: 3,
  iconPath: 'assets/homm2/spells/spell-fog.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-fog.png" width="64" height="64"/></svg>'
}];
