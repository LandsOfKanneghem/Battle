// Земля.
SPELL_SCHOOLS.earth = [{
  id: 'enchant-stones', name: 'Зачарование оружия: Зачаровать камни', abilityType: 'spell', level: 1, magicSchool: 'earth',
  description: 'Временно зачаровывает метательные камни в руках союзника, давая им дополнительный урон землей и увеличивая дальность метания. Нельзя применить на оружие, у которого уже есть зачарование.',
  restriction: 'действует только на союзную цель, у которой в руках есть оружие, метающее камни, без зачарования.',
  durationBase: 3, durationPerInt: 0.05, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 4, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 2, range: 5, stoneDamageBonus: 4, stoneRangeBonus: 1,
    effectDescription: '+4 урона землей и +1 дальности метательным снарядам' },
  target: 'ally', isEnchantStones: true, stoneDamageBonus: 2, stoneRangeBonus: 0,
  effectDescription: '+2 урона землей и +0 дальности метательным снарядам',
  iconPath: 'assets/homm2/spells/spell-enchant-stones.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-enchant-stones.png" width="64" height="64"/></svg>'
}, {
  id: 'slow', name: 'Замедление', abilityType: 'spell', level: 1, magicSchool: 'earth',
  description: 'Накладывает на вражескую цель Медлительность.',
  stateId: 'slowness', durationBase: 2, durationPerInt: 0.025, stackable: false,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 4, minRange: 0, modifiable: true, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 2, range: 5 },
  target: 'enemy', canCastOnAnyCell: true,
  effectDescription: 'Медлительность',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M3 24 Q0 17 12 17 Q17 9 25 17 Q39 15 37 25 Q40 35 21 35 Q4 38 3 24" fill="#78522f" stroke="#bc8c50"/><ellipse cx="20" cy="24" rx="10" ry="4" fill="none" stroke="#c49e68"/><circle cx="29" cy="11" r="3" fill="#916337"/></svg>`
}, {
  id: 'dead-weight', name: 'Мёртвый груз', abilityType: 'spell', level: 1, magicSchool: 'earth',
  description: 'Накладывает на одиночную цель Тяжесть.',
  stateId: 'heavy', durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 4, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 2, range: 5 },
  target: 'any', canCastOnAnyCell: true,
  effectDescription: 'Тяжесть',
  svg: HEAVY.icon
}, {
  id: 'stone-skin', name: 'Каменная кожа', abilityType: 'spell', level: 1, magicSchool: 'earth',
  description: 'Союзная цель блокирует часть физического урона.',
  damageType: 'physical',
  durationBase: 3, durationPerInt: 0.05, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 0, modifiable: true, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 1, range: 5, shieldAmount: 4 },
  isElementalShield: true, target: 'ally', shieldAmount: 2, effectValuePerLvl: 0.2,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 5 L20 2 L32 7 L35 21 L29 33 L20 38 L8 32 L4 18 Z" fill="#858e98" stroke="#cdd4db" stroke-width="2"/><path d="M20 3 L17 13 L23 20 L17 28 L20 37 M17 13 L5 17 M23 20 L34 16 M17 28 L9 32 M23 20 L29 32" fill="none" stroke="#434e5a" stroke-width="2"/><path d="M10 8 L14 7 M27 9 L29 12" stroke="#e3e7eb" stroke-width="2" stroke-linecap="round"/></svg>`
}, {
  id: 'earth-shield', name: "Защита от Земли", abilityType: 'spell', level: 1, magicSchool: 'earth',
  description: "Союзная цель блокирует часть урона от земли.",
  damageType: 'earth',
  durationBase: 3, durationPerInt: 0.05, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 0, modifiable: true, isAOE: false, aoeSize: 1,
  expert: { maxCooldown: 1, range: 5, shieldAmount: 5 },
  isElementalShield: true, target: 'ally', shieldAmount: 2, effectValuePerLvl: 0.25,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 10 L20 3 L33 10 L31 27 Q28 34 20 38 Q12 34 9 27 Z" fill="#775035" stroke="#dfbd7d" stroke-width="2"/><path d="M12 28 L18 16 L22 21 L25 18 L30 28 Z" fill="#d5b18a" stroke="#f3d9a3"/></svg>`
}, {
  surfaceAction: 'mire',
  id: 'clay-ball', name: 'Глиняный шар', abilityType: 'spell', level: 2, magicSchool: 'earth', isShot: false,
  description: 'Наносит урон землёй по области и создаёт Грязевую поверхность.',
  damageBase: 6, damagePerInt: 1.5, damageType: 'earth', stackable: false,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 1, modifiable: true, noLOS: false,
  isAOE: true, aoeSize: 3, target: 'any', canCastOnAnyCell: true,
  iconPath: 'assets/homm2/spells/spell-clay-ball.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-clay-ball.png" width="64" height="64"/></svg>`
}, {
  id: 'stone-to-flesh', name: 'Камень в плоть', abilityType: 'spell', level: 2, magicSchool: 'earth',
  description: 'Снимает с союзной цели Окаменение.',
  apCost: 3, maxCooldown: 4, maxUsesPerTurn: 1,
  minRange: 1, range: 4, modifiable: false, noLOS: false,
  target: 'ally', isAOE: false, aoeSize: 1, removesState: 'petrification',
  iconPath: 'assets/homm2/spells/spell-stone-to-flesh.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-stone-to-flesh.png" width="64" height="64"/></svg>`
}, {
  surfaceAction: 'puddle',
  id: 'geyser', name: 'Гейзер', abilityType: 'spell', level: 1, magicSchool: 'earth',
  description: 'Наносит урон землёй и водой всем целям в небольшой области, создает Водную поверхность.',
  damageBase: 2, damagePerInt: 0.5, damageType: 'earth', pairedDamageType: 'water',
  apCost: 3, maxCooldown: 1, maxUsesPerTurn: 1,
  minRange: 1, range: 4, modifiable: false, noLOS: true,
  target: 'any', isAOE: true, isDiamond: true, aoeSize: 3,
  expert: { damageBase: 4, range: 5 },
  iconPath: 'assets/homm2/spells/spell-geyser.png',
  svg: `<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-geyser.png" width="64" height="64"/></svg>`
}, {
  id: 'turn-to-mud', name: 'Обратить в грязь', abilityType: 'spell', level: 2, magicSchool: 'earth',
  description: 'Превращает в выбранной области Водную, Ледяную и Ядовитую поверхности в Грязевую поверхность.',
  surfaceAction: 'convert-to-mire', surfaceOnly: true,
  durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 2, maxCooldown: 3, maxUsesPerTurn: 1,
  minRange: 0, range: 6, modifiable: false, noLOS: true,
  target: 'none', isAOE: true, aoeSize: 3, canCastOnAnyCell: true,
  iconPath: 'assets/homm2/spells/spell-turn-to-mud.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-turn-to-mud.png?v=3" width="64" height="64"/></svg>'
}, {
  id: 'armor-corrosion', name: 'Коррозия', abilityType: 'spell', level: 2, magicSchool: 'earth',
  description: 'Каждый раз, когда броня цели поглощает урон, она теряет 2 дополнительные единицы прочности.',
  durationBase: 2, durationPerInt: 0.05, stackable: false,
  effectDescription: '+2 к износу при поглощении урона',
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  target: 'enemy',
  iconPath: 'assets/homm2/spells/spell-armor-corrosion.png?v=5',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-armor-corrosion.png?v=5" width="64" height="64"/></svg>'
}, {
  id: 'stone-wall', name: 'Стена', abilityType: 'spell', level: 2, magicSchool: 'earth',
  description: 'Временно создает в клетке непроходимое препятствие.',
  apCost: 2, maxCooldown: 2, maxUsesPerTurn: 1, durationBase: 1, durationPerInt: 0,
  minRange: 1, range: 2, modifiable: false, noLOS: true, target: 'none',
  isStoneWall: true, requiresEmptyCell: true, isAOE: false, aoeSize: 1,
  iconPath: 'assets/homm2/spells/spell-stone-wall.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-stone-wall.png" width="64" height="64"/></svg>'
}];
