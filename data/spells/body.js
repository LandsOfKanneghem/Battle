// Тело.
SPELL_SCHOOLS.body = [{
  id: 'heal-harm', name: 'Исцелить/ранить', abilityType: 'spell', level: 1, magicSchool: 'body',
  description: 'Исцеляет хп дружественной цели и снимает 1 стак кровотечения, либо наносит физический урон и накладывает 1 стак кровотечения.',
  damageBase: 4, damageType: 'physical',
  stateId: 'bleeding', stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 1,
  range: 4, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  expert: { damageBase: 8, healAmount: 8, maxCooldown: 0, maxUsesPerTurn: 2, range: 5,
    effectDescription: 'Исцеляет 8 HP и снимает 1 стак кровотечения [союзник] / Наносит 8 физ. урона и накладывает 1 стак кровотечения [враг]' },
  isHealHarm: true, target: 'any', healAmount: 4, bleedDuration: 2,
  effectDescription: 'Исцеляет 4 HP и снимает 1 стак кровотечения [союзник] / Наносит 4 физ. урона и накладывает 1 стак кровотечения [враг]',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M15 3 H20 V37 H15 V25 H3 V15 H15 Z" fill="#74ef9e"/><path d="M20 3 H25 V15 H37 V25 H25 V37 H20 Z" fill="#ed5d70"/><path d="M20 3 V37" stroke="#fff1d2" stroke-width="1.5"/></svg>`
}, {
  id: 'weakness-vigor', name: 'Наложить слабость / бодрость', abilityType: 'spell', level: 1, magicSchool: 'body',
  description: 'Накладывает Слабость на вражескую цель либо Бодрость на союзную цель.',
  durationBase: 2, durationPerInt: 0, stackable: false,
  apCost: 3, maxUsesPerTurn: 1, maxCooldown: 2,
  range: 4, minRange: 0, modifiable: false, noLOS: false, isAOE: false, aoeSize: 1,
  isWeaknessVigor: true, target: 'any',
  effectDescription: 'Слабость [враг] / Бодрость [союз]',
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M11 5 V33 M4 25 L11 33 L18 25" fill="none" stroke="#ef777f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M29 35 V7 M22 15 L29 7 L36 15" fill="none" stroke="#82e9a5" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}, {
  id: 'sprint', name: 'Спринт', abilityType: 'spell', level: 1, magicSchool: 'body',
  description: 'Добавляет заклинателю несколько ОП на 1 ход.',
  durationBase: 1, durationPerInt: 0, stackable: false,
  apCost: 2, maxUsesPerTurn: 1, maxCooldown: 4,
  range: 0, minRange: 0, modifiable: false, noLOS: true, isAOE: false, aoeSize: 1,
  expert: { mpAmount: 4 },
  isMpBuff: true, target: 'ally', mpAmount: 3,
  svg: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M3 10 H17 M1 20 H13 M3 30 H17" stroke="#a7eced" stroke-width="3" stroke-linecap="round"/><path d="M21 6 L35 20 L21 34 V25 H12 V15 H21 Z" fill="#74ef9e" stroke="#d9ffdf" stroke-width="2"/></svg>`
}];
