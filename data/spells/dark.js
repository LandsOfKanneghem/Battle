// Тьма.
SPELL_SCHOOLS.dark = [{
  id: 'apply-old-age', name: 'Наложить Старость', abilityType: 'spell', level: 3, magicSchool: 'dark',
  description: 'Накладывает Старость на вражескую цель.',
  stateId: 'old-age', durationBase: 2, durationPerInt: 0.025, stackable: false,
  apCost: 4, maxUsesPerTurn: 1, maxCooldown: 4,
  range: 6, minRange: 1, modifiable: false, noLOS: true, isAOE: false, aoeSize: 1,
  target: 'enemy', canCastOnAnyCell: true,
  effectDescription: 'Старость',
  svg: OLD_AGE.icon.replace('aria-hidden="true">', 'aria-hidden="true"><rect x="2" y="2" width="36" height="36" rx="3" fill="#101015"/>')
}];
