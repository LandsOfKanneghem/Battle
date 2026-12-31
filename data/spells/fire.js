// Огонь.
SPELL_SCHOOLS.fire = [{
  id: 'torch', name: 'Факел', abilityType: 'spell', level: 1, magicSchool: 'fire',
  description: 'Освещает территорию вокруг заклинателя.',
  durationBase: 3, durationPerInt: 0, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 5,
  range: 0, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  isTorchLight: true, target: 'ally',
  effectDescription: 'Освещает область на расстоянии двух клеток от заклинателя.',
  iconPath: 'assets/homm2/spells/spell-torch.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-torch.png" width="64" height="64"/></svg>'
}, {
  surfaceAction: 'heat',
  id: 'fire-shot', name: 'Огненный выстрел', abilityType: 'spell', level: 1, magicSchool: 'fire', isShot: true,
  description: 'Наносит урон огнем по одиночной цели. Если на клетке нет цели - нагревает поверхность.',
  damageBase: 2, damagePerInt: 1, damageType: 'fire', baseAccuracy: 80, baseCritChance: 10,
  stackable: false,
  apCost: 3, maxUsesPerTurn: 2, maxCooldown: 0,
  range: 6, minRange: 1, modifiable: true, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { damageBase: 4, range: 7 },
  target: 'any',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 Q24 14 32 17 Q40 29 28 36 Q10 43 6 29 Q3 20 13 12 L12 24 Q22 19 20 2" fill="#f65a25"/><path d="M22 17 Q35 34 21 35 Q11 34 15 25 L19 28 Z" fill="#ffdc36"/></svg>`
}, {
  surfaceAction: 'heat',
  id: 'fire-cube', name: 'Огненный куб', abilityType: 'spell', level: 2, magicSchool: 'fire',
  description: 'Наносит урон огнем по области. Накладывает Горение на 2 хода. Нагревает поверхность.',
  damageBase: 8, damagePerInt: 2, damageType: 'fire',
  durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 5, minRange: 1, modifiable: true, isAOE: true, aoeSize: 3,
  appliesBurning: true, target: 'any',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 24 Q0 14 8 3 L12 12 L20 1 L25 12 L34 4 Q42 19 35 31" fill="#f65a25"/><path d="M8 17 L20 10 L33 17 L33 31 L20 38 L8 31 Z" fill="#ff9d28" stroke="#ffdc36" stroke-width="2"/><path d="M8 17 L20 24 L33 17 M20 24 V38" fill="none" stroke="#ffe995" stroke-width="2"/></svg>`
}, {
  surfaceAction: 'heat',
  id: 'armageddon', name: 'Армагеддон', abilityType: 'spell', level: 4, magicSchool: 'fire',
  damageBase: 5, damageType: 'fire',
  stackable: false,
  apCost: 6, maxUsesPerTurn: 1, maxCooldown: 8,
  range: 0, minRange: 0, isAOE: true, aoeSize: 16,
  target: 'any', maxUsesPerBattle: 1, isGlobal: true,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 16 Q0 10 8 8 Q10 1 17 6 Q24 0 28 7 Q37 5 38 12 Q40 18 32 18 H10 Z" fill="#f65a25"/><path d="M11 14 L14 8 L18 13 L23 6 L26 14" fill="#ffc04c"/><g stroke-linecap="round"><path d="M5 22 L10 29 M16 21 L22 30 M28 22 L34 31 M9 32 L13 38 M24 33 L28 38" stroke="#ff6425" stroke-width="4"/><path d="M9 27 L11 30 M21 28 L23 31 M33 29 L35 32 M12 36 L13 38 M27 36 L28 38" stroke="#ffdd75" stroke-width="2"/></g></svg>`
}, {
  surfaceAction: 'heat',
  id: 'burning-hands', name: 'Опаляющие руки', abilityType: 'spell', level: 1, magicSchool: 'fire',
  description: 'Наносит урон огнем в конусном АОЕ на близкой дистанции. Накладывает Горение на 2 хода. Нагревает поверхность.',
  damageBase: 4, damagePerInt: 1.5, damageType: 'fire',
  stackable: false,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 1,
  range: 1, minRange: 1, modifiable: false, noLOS: false, isAOE: true, aoeSize: 3,
  expert: { damageBase: 8 },
  isCone: true, target: 'any', appliesBurning: true, durationBase: 2, durationPerInt: 0,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 23 Q1 14 10 3 L14 13 L20 1 L25 13 L33 5 Q42 25 30 34 H11 Z" fill="#fa642b"/><path d="M12 34 L9 23 Q9 19 12 21 L16 25 V13 Q16 10 19 12 V22 V10 Q21 7 23 11 V23 V14 Q26 11 27 15 V25 L30 21 Q34 20 32 26 L28 35 Z" fill="#ffd18b" stroke="#a95429"/><path d="M16 38 H28" stroke="#ffe4ac" stroke-width="2"/></svg>`
}, {
  id: 'reckless', name: 'Сорвиголова', abilityType: 'spell', level: 1, magicSchool: 'fire',
  description: 'Накладывает на союзную цель состояние Адреналин.',
  stateId: 'adrenaline', durationBase: 2, durationPerInt: 0.025, stackable: false,
  apCost: 1, maxUsesPerTurn: 1, maxCooldown: 4,
  range: 4, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 3, range: 5 },
  target: 'ally',
  effectDescription: 'Адреналин',
  svg: ADRENALINE.icon
}, {
  id: 'fire-shield', name: "Защита от Огня", abilityType: 'spell', level: 1, magicSchool: 'fire',
  description: "Союзная цель блокирует часть урона от огня.",
  damageType: 'fire',
  durationBase: 3, durationPerInt: 0.05, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 0, modifiable: true, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 1, range: 5, shieldAmount: 5 },
  isElementalShield: true, target: 'ally', shieldAmount: 2, effectValuePerLvl: 0.25,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 19 Q1 10 12 2 L16 11 L25 1 L28 12 L36 7 Q41 25 26 35 H13 Z" fill="#f65a25"/><path d="M9 15 L20 10 L31 15 L29 28 Q26 34 20 37 Q14 34 11 28 Z" fill="#6d3f27" stroke="#ffce68" stroke-width="2"/><path d="M20 15 L17 23 H23 L20 31" fill="none" stroke="#ffe3a0" stroke-width="2"/></svg>`
}, {
  id: 'blazing-runes', name: 'Пылающие руны', abilityType: 'spell', level: 2, magicSchool: 'fire',
  description: '', isRune: true, target: 'none', isAOE: false, aoeSize: 1,
  damageBase: 8, fixedDamage: true, damageType: 'fire',
  apCost: 2, maxCooldown: 1, maxUsesPerTurn: 1, maxUsesPerBattle: 2,
  minRange: 1, range: 4, modifiable: false, noLOS: false,
  iconPath: 'assets/homm2/spells/spell-blazing-runes.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-blazing-runes.png" width="64" height="64"/></svg>`
}, {
  surfaceAction: 'wall',
  id: 'fire-wall', name: 'Стена огня', abilityType: 'spell', level: 2, magicSchool: 'fire',
  description: 'Создаёт Стену огня на свободных клетках. Нельзя создать на Водной и Ледяной поверхностях.',
  isFireWall: true, isAOE: true, aoeSize: 3, target: 'none', isShot: false, stackable: false,
  damageBase: 8, fixedDamage: true, damageType: 'fire',
  apCost: 3, maxCooldown: 2, maxUsesPerTurn: 1,
  minRange: 1, range: 4, modifiable: false, noLOS: false,
  iconPath: 'assets/homm2/spells/spell-fire-wall.png',
  svg: '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-fire-wall.png" width="64" height="64"/></svg>'
}, {
  id: 'summon-ifrit', name: 'Призыв ифрита', abilityType: 'spell', level: 2, magicSchool: 'fire',
  description: 'Призывает Ифрита.', isShot: false, stackable: false,
  apCost: 5, maxCooldown: 6, maxUsesPerTurn: 1, durationBase: 5, durationPerInt: 0,
  minRange: 1, range: 2, modifiable: false, noLOS: false,
  isAOE: false, aoeSize: 1, target: 'none', isSummon: true, summonType: 'ifrit', requiresEmptyCell: true,
  iconPath: 'assets/homm2/spells/spell-summon-ifrit.png',
  svg: '<svg viewBox="0 0 64 64"><image href="assets/homm2/spells/spell-summon-ifrit.png" width="64" height="64"/></svg>'
}, {
  id: 'cauterize', name: 'Прижигание', abilityType: 'spell', level: 1, magicSchool: 'fire',
  description: 'Наносит заклинателю небольшой урон огнём и снимает один эффект в порядке приоритета: Слабый яд, Болезнь или 1 стак Кровотечения.',
  damageBase: 3, damagePerInt: 0, damageType: 'fire', fixedDamage: true, noCrit: true,
  cleanseOrder: ['weak-poison', 'disease', 'bleeding'], cleanseCount: 1,
  apCost: 1, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 0, minRange: 0, modifiable: false, noLOS: true, isAOE: false, aoeSize: 1,
  target: 'ally',
  iconPath: 'assets/homm2/spells/spell-cauterize.png?v=7',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-cauterize.png?v=7" width="64" height="64"/></svg>'
}, {
  id: 'fire-weapon', name: 'Зачарование оружия: Огненное оружие', abilityType: 'spell', level: 2, magicSchool: 'fire',
  description: 'Временно зачаровывает оружие в руках союзника, давая ему дополнительный урон огнем. Нельзя применить на оружие, у которого уже есть зачарование.',
  restriction: 'действует только на союзную цель, у которой в руках есть оружие без зачарования.',
  weaponFireBase: 4, effectValuePerLvl: 0.25,
  apCost: 3, maxCooldown: 3, maxUsesPerTurn: 1, durationBase: 3, durationPerInt: 0.05, stackable: false,
  minRange: 0, range: 5, modifiable: true, noLOS: false,
  target: 'ally', isAOE: false, aoeSize: 1,
  iconPath: 'assets/homm2/spells/spell-fire-weapon.png?v=2',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-fire-weapon.png?v=2" width="64" height="64"/></svg>'
}];
