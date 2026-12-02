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
