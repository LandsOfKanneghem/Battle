// Природа.
SPELL_SCHOOLS.nature = [{
  id: 'summon-wolf', name: 'Призыв волка', abilityType: 'spell', level: 1, magicSchool: 'nature', isShot: false,
  description: 'Призывает Волка.',
  stackable: false,
  apCost: 1, maxUsesPerTurn: 1, maxCooldown: 0,
  range: 2, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  target: 'none', isSummon: true, summonType: 'wolf', permanentSummon: true,
  requiresEmptyCell: true, maxUsesPerBattle: 1,
  iconPath: 'assets/homm2/spells/spell-summon-wolf.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-summon-wolf.png" width="64" height="64"/></svg>'
}, {
  id: 'summon-black-wolf', name: 'Призыв Чёрного волка', abilityType: 'spell', level: 2, magicSchool: 'nature', isShot: false,
  description: 'Призывает Чёрного волка.',
  stackable: false,
  apCost: 1, maxUsesPerTurn: 1, maxCooldown: 0,
  range: 2, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  target: 'none', isSummon: true, summonType: 'black-wolf', permanentSummon: true,
  requiresEmptyCell: true, maxUsesPerBattle: 1,
  iconPath: 'assets/homm2/spells/spell-summon-black-wolf.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-summon-black-wolf.png" width="64" height="64"/></svg>'
}, {
  surfaceAction: 'web',
  id: 'create-web', name: 'Создать Паутину', abilityType: 'spell', level: 2, magicSchool: 'nature', isShot: false,
  description: 'Создает Паутину в выбранной области.',
  effectDescription: 'Путы, пока цель в Паутине. Огонь сжигает Паутину, кроме прямого выстрела по существу.',
  durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 5,
  range: 6, minRange: 0, modifiable: false, noLOS: false, isAOE: true, aoeSize: 3,
  target: 'any', createsWeb: true, canCastOnAnyCell: true,
  iconPath: 'assets/homm2/spells/spell-create-web.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-create-web.png" width="64" height="64"/></svg>'
}, {
  id: 'summon-bear', name: 'Призыв Медведя', abilityType: 'spell', level: 3, magicSchool: 'nature', isShot: false,
  description: 'Призывает Медведя.',
  stackable: false,
  apCost: 1, maxUsesPerTurn: 1, maxCooldown: 0,
  range: 2, minRange: 1, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  target: 'none', isSummon: true, summonType: 'bear', permanentSummon: true,
  requiresEmptyCell: true, maxUsesPerBattle: 1,
  iconPath: 'assets/homm2/spells/spell-summon-bear.png',
  svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><image href="assets/homm2/spells/spell-summon-bear.png" width="64" height="64"/></svg>'
}];
