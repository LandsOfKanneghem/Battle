// Военное дело.
// Приёмы наследуют параметры текущего оружия; здесь исходные значения.
const WARRIOR_SWORD_STRIKE = window.EQUIPMENT_ITEMS['warrior-weapon'].attack;
SPELL_SCHOOLS.war = [{
  id: 'maiming-strike', name: 'Калечащий удар', abilityType: 'weapon-strike', level: 1, magicSchool: 'war', isShot: WARRIOR_SWORD_STRIKE.isShot,
  description: 'Атака наносит урон оружием только от бонуса Силы, накладывает Увечье на вражескую цель.',
  damageBase: 0, damagePerStr: WARRIOR_SWORD_STRIKE.damagePerStr, damageType: WARRIOR_SWORD_STRIKE.damageType, baseAccuracy: WARRIOR_SWORD_STRIKE.baseAccuracy, baseCritChance: WARRIOR_SWORD_STRIKE.baseCritChance,
  stateId: 'maimed', durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: WARRIOR_SWORD_STRIKE.apCost, maxUsesPerTurn: 1, maxCooldown: 3,
  range: WARRIOR_SWORD_STRIKE.range, minRange: WARRIOR_SWORD_STRIKE.minRange, modifiable: WARRIOR_SWORD_STRIKE.modifiable, noLOS: false, isAOE: false, aoeSize: 1,
  target: 'any', isMaimingStrike: true, canCastOnAnyCell: true,
  effectDescription: 'Увечье [враг]',
  iconPath: 'assets/homm2/spells/spell-maiming-strike.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-maiming-strike.png" width="64" height="64"/></svg>'
}, {
  id: 'charge', name: 'Рывок', abilityType: 'weapon-strike', level: 1, magicSchool: 'war', isShot: false,
  description: 'Заклинатель перемещается по прямой линии на несколько клеток к выбранной цели и наносит бонусный урон от силы за каждую клетку движения.',
  damageBase: WARRIOR_SWORD_STRIKE.damageBase, damagePerStr: WARRIOR_SWORD_STRIKE.damagePerStr, damageType: WARRIOR_SWORD_STRIKE.damageType, baseAccuracy: WARRIOR_SWORD_STRIKE.baseAccuracy, baseCritChance: WARRIOR_SWORD_STRIKE.baseCritChance,
  stackable: false,
  apCost: WARRIOR_SWORD_STRIKE.apCost + 1, maxUsesPerTurn: 1, maxCooldown: 3,
  range: 3, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  target: 'any', isCharge: true,
  effectDescription: `За каждую пройденную клетку: +${WARRIOR_SWORD_STRIKE.damagePerStr}*STR к урону`,
  iconPath: 'assets/homm2/spells/spell-charge.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-charge.png" width="64" height="64"/></svg>'
}];
